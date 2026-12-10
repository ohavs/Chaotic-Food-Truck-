// The register screen (user s45: "a regular register screen"). A customer at the register has a bubble over their
// head with what they want; a click on the register (only with a customer there) opens this screen: what they asked
// for on the side, the shift's menu as big picture keys, here / to go, and "send". It only goes through when the
// order typed in is exactly what they asked for; then the kitchen printer prints the receipt.
// s46 (user: "changes: both, changing a dish and adding to it"): a dish picked in the order opens a changes panel:
// "without" tiles (what's in it) and "add" tiles (an extra of what's in it / an add-on), at most 2 per dish.
import { ADD_PRICE, LAYERS, baseId, lineId, lineMenu, lineOk, modOptions, modsOf, type Layer, type MenuItem, type ModL } from '../data/menu';
import { HE, LTR } from '../data/strings';
import { activeMenu, customerAtRegister, layerOn } from '../sim/sim';
import type { Action, State } from '../sim/types';
import { menuThumb, modThumb } from '../view/thumbs';
import { modsText } from './mods';

const $ = (s: string) => document.querySelector(s) as HTMLElement;
const esc = (t: string) => t.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
/** The menu's groups on the register's keys, in this order. */
const GROUPS: { id: string; kinds: MenuItem['kind'][] }[] = [
  { id: 'burger', kinds: ['burger'] }, { id: 'pita', kinds: ['pita'] }, { id: 'fries', kinds: ['fries'] }, { id: 'drink', kinds: ['drink'] }, { id: 'icecream', kinds: ['icecream', 'shake'] },
];
/** ids grouped: [id, count] in order of first appearance. */
const lines = (ids: string[]) => { const out: [string, number][] = []; for (const id of ids) { const l = out.find((q) => q[0] === id); if (l) l[1]++; else out.push([id, 1]); } return out; };

export class RegisterScreen {
  open = false;
  private cid = -1; // the customer it was opened for
  private pick: string[] = []; // order lines (a menu id, with its changes after a colon)
  private sel = -1; // the entry of `pick` the changes panel works on (-1: closed)
  private go = false;
  private want: string[] = [];
  private wantGo = false;
  private S: State | null = null;

  constructor(root: HTMLElement, private send: (a: Action) => void, private onClose: () => void) {
    const P = HE.pos;
    root.insertAdjacentHTML('beforeend', `
      <div class="overlay" id="pos"><div class="poscard">
        <header><div class="ptitle"><span class="plogo"></span><h2>${P.title}</h2></div><span class="pnum"></span><button class="btn ghost round click" data-pclose aria-label="x"><span class="xmark"></span></button></header>
        <div class="pbody">
          <aside class="pwant"><h3>${P.wants}</h3><div class="wl"></div><div class="wgo"></div></aside>
          <main class="pmenu"></main>
          <section class="pmods"></section>
        </div>
        <footer>
          <div class="pcur"></div>
          <div class="pgo"><button class="click" data-go="0"><i class="gi here"></i>${P.here}</button><button class="click" data-go="1"><i class="gi bag"></i>${P.togo}</button></div>
          <button class="btn go big click" id="pSend">${P.send}</button>
        </footer>
        <div class="pnote"></div>
      </div></div>`);
    $('#pos [data-pclose]').addEventListener('click', () => this.onClose());
    $('#pos').addEventListener('mousedown', (e) => { if (e.target === $('#pos')) this.onClose(); });
    document.querySelectorAll<HTMLElement>('#pos [data-go]').forEach((b) => b.addEventListener('click', () => { this.go = b.dataset.go === '1'; this.note(''); this.render(); }));
    $('#pSend').addEventListener('click', () => this.submit());
  }

  /** Opens for the customer at the register (none = nothing to do). */
  show(S: State) {
    const c = customerAtRegister(S);
    if (!c?.want) return false;
    this.S = S; this.open = true; this.cid = c.id; this.want = [...c.want]; this.wantGo = !!c.togo; this.pick = []; this.sel = -1; this.go = false;
    $('#pos .pnum').innerHTML = `${HE.pos.order} <b dir="ltr">#${S.ticketNum}</b>`;
    $('#pos .wl').innerHTML = lines(this.want).map(([id, n]) => `<div class="wrow"><span class="wpic"><img src="${menuThumb(id)}" alt=""></span><div class="wtx"><b>${esc(lineMenu(id)?.he ?? id)}</b>${modsText(id)}</div>${n > 1 ? `<span class="wn">${LTR(`×${n}`)}</span>` : ''}</div>`).join('');
    $('#pos .wgo').innerHTML = `<i class="gi ${this.wantGo ? 'bag' : 'here'}"></i>${this.wantGo ? HE.pos.wantTogo : HE.pos.wantHere}`;
    $('#pos .wgo').classList.toggle('bag', this.wantGo);
    const menu = activeMenu(S.save), el = $('#pos .pmenu');
    el.innerHTML = GROUPS.map((g) => {
      const ms = menu.filter((m) => g.kinds.includes(m.kind));
      if (!ms.length) return '';
      return `<section><h4>${HE.pos.groups[g.id]}</h4><div class="keys">${ms.map((m) => `<button class="pkey click" data-id="${m.id}"><span class="kpic"><img src="${menuThumb(m.id)}" alt=""></span><b>${esc(m.he)}</b><span class="kn" dir="ltr"></span></button>`).join('')}</div></section>`;
    }).join('');
    el.querySelectorAll<HTMLElement>('.pkey').forEach((b) => b.addEventListener('click', () => this.add(b.dataset.id!, b)));
    this.note('');
    this.render();
    $('#pos').classList.add('show');
    document.exitPointerLock?.();
    return true;
  }
  close() { this.open = false; $('#pos').classList.remove('show'); }
  /** Every frame while open: closes itself when that customer is no longer at the register (served by another chef,
   *  walked off). */
  update(S: State) {
    if (!this.open) return;
    this.S = S;
    if (customerAtRegister(S)?.id !== this.cid) this.onClose();
  }

  /** What a dish can be changed with on this truck (nothing for fries / ice cream). */
  private options(line: string) {
    const m = lineMenu(line), S = this.S;
    if (!m || !S) return { without: [] as ModL[], add: [] as Layer[] };
    const kind = m.kind === 'pita' ? 'pita' : 'burger';
    return modOptions(m, (l) => layerOn(S, kind, l));
  }
  /** Can this line be changed (a burger / pita / drink with options on this truck)? */
  private canChange(line: string) { const o = this.options(line); return o.without.length > 0 || o.add.length > 0; }
  private add(id: string, el: HTMLElement) {
    if (this.pick.length >= 12) { this.shake(el); return; }
    this.pick.push(id);
    el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop');
    this.note('');
    this.render();
  }
  private removeOne(line: string) {
    const i = this.pick.lastIndexOf(line);
    if (i >= 0) { this.pick.splice(i, 1); if (this.sel === i) this.sel = -1; else if (this.sel > i) this.sel--; }
    this.note('');
    this.render();
  }
  /** A change tile: on → off, off → on (an ingredient is either "without" or "add", never both). */
  private toggle(l: ModL, add: boolean, el: HTMLElement) {
    const line = this.pick[this.sel];
    if (line === undefined) return;
    const mods = modsOf(line), had = mods.find((x) => x.l === l);
    const next = mods.filter((x) => x.l !== l);
    if (!had || had.add !== add) next.push({ l, add });
    const nl = lineId(baseId(line), next), S = this.S, m = lineMenu(line)!;
    if (!lineOk(nl, (q) => !!S && layerOn(S, m.kind === 'pita' ? 'pita' : 'burger', q))) { this.note(HE.pos.maxMods); this.shake(el); return; }
    this.pick[this.sel] = nl;
    this.note('');
    this.render();
  }
  private submit() {
    const P = HE.pos, a = [...this.pick].sort().join(), b = [...this.want].sort().join();
    if (!this.pick.length) { this.note(P.empty); return; }
    if (a !== b) { this.note(P.wrong); this.shake($('#pSend')); this.render(true); return; }
    if (this.go !== this.wantGo) { this.note(this.wantGo ? P.wrongTogo : P.wrongHere); this.shake($('#pos .pgo')); return; }
    this.send({ a: 'order', items: [...this.pick], go: this.go });
    this.onClose();
  }
  private shake(el: HTMLElement) { el.classList.remove('no'); void el.offsetWidth; el.classList.add('no'); }
  private note(t: string) { const n = $('#pos .pnote'); n.textContent = t; n.classList.toggle('on', !!t); }
  /** The keys' counts, the order so far (a chip per line: a click opens its changes, the minus takes one off), the
   *  changes panel, here / to go. `check` marks what doesn't match what the customer asked for in red. */
  private render(check = false) {
    const P = HE.pos;
    document.querySelectorAll<HTMLElement>('#pos .pkey').forEach((el) => {
      const n = this.pick.filter((x) => baseId(x) === el.dataset.id).length;
      el.classList.toggle('on', n > 0);
      (el.querySelector('.kn') as HTMLElement).textContent = n ? `×${n}` : '';
    });
    const cur = $('#pos .pcur'), selLine = this.pick[this.sel];
    cur.innerHTML = this.pick.length ? lines(this.pick).map(([id, n]) => {
      const bad = check && n !== this.want.filter((x) => x === id).length;
      return `<div class="pchip click${bad ? ' bad' : ''}${id === selLine ? ' sel' : ''}" data-id="${id}"><img src="${menuThumb(id)}" alt=""><span class="ctx"><b>${esc(lineMenu(id)?.he ?? id)}</b>${modsText(id)}</span>${n > 1 ? `<span class="cn" dir="ltr">×${n}</span>` : ''}${this.canChange(id) ? `<button class="pedit click">${P.changes}</button>` : ''}<button class="minus click" aria-label="-"></button></div>`;
    }).join('') : `<span class="pempty">${P.none}</span>`;
    cur.querySelectorAll<HTMLElement>('.pchip').forEach((b) => {
      b.addEventListener('click', () => { if (!this.canChange(b.dataset.id!)) return; this.sel = this.pick.lastIndexOf(b.dataset.id!); this.note(''); this.render(); });
      b.querySelector('.minus')!.addEventListener('click', (e) => { e.stopPropagation(); this.removeOne(b.dataset.id!); });
    });
    document.querySelectorAll<HTMLElement>('#pos [data-go]').forEach((b) => b.classList.toggle('on', (b.dataset.go === '1') === this.go));
    // the changes panel for the selected line
    // the changes panel for the selected line (in place of the menu keys; "done" brings them back)
    const pm = $('#pos .pmods'), o = selLine !== undefined ? this.options(selLine) : null;
    const open = !!selLine && !!o && (o.without.length > 0 || o.add.length > 0);
    $('#pos .pbody').classList.toggle('modding', open);
    if (!open) { pm.innerHTML = ''; return; }
    const m = lineMenu(selLine)!, mods = modsOf(selLine), on = (l: ModL, add: boolean) => mods.some((x) => x.l === l && x.add === add);
    const name = (l: ModL) => (l === 'ice' ? P.ice : LAYERS[l].he);
    const tile = (l: ModL, add: boolean) => {
      const price = add ? ADD_PRICE[l as Layer] ?? 0 : 0;
      const detail = add ? `${m.layers?.includes(l as Layer) ? P.extra : P.addOn}${price ? ` ${LTR(`+${price}`)}` : ''}` : P.without;
      return `<button class="mtile click ${add ? 'ad' : 'wo'}${on(l, add) ? ' on' : ''}" data-l="${l}" data-add="${add ? 1 : 0}"><span class="mpic"><img src="${modThumb(l)}" alt=""></span><b>${esc(name(l))}</b><small>${detail}</small></button>`;
    };
    pm.innerHTML = `<div class="mhead"><img src="${menuThumb(selLine)}" alt=""><b>${P.changes} · ${esc(m.he)}</b><button class="btn mdone click">${P.done}</button></div>
      <div class="mgroups">${o.without.length ? `<div class="mg wo"><h5>${P.without}</h5><div class="mtiles">${o.without.map((l) => tile(l, false)).join('')}</div></div>` : ''}${o.add.length ? `<div class="mg ad"><h5>${P.add}</h5><div class="mtiles">${o.add.map((l) => tile(l, true)).join('')}</div></div>` : ''}</div>`;
    pm.querySelectorAll<HTMLElement>('.mtile').forEach((b) => b.addEventListener('click', () => this.toggle(b.dataset.l as ModL, b.dataset.add === '1', b)));
    pm.querySelector('.mdone')!.addEventListener('click', () => { this.sel = -1; this.render(); });
  }
}
