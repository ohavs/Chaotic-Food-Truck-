// The register screen (user s45: "a regular register screen"). A customer at the register has a bubble over their
// head with what they want; a click on the register (only with a customer there) opens this screen: what they asked
// for on the side, the shift's menu as big picture keys, here / to go, and "send". It only goes through when the
// order typed in is exactly what they asked for; then the kitchen printer prints the receipt.
import { MENU_BY_ID, type MenuItem } from '../data/menu';
import { HE, LTR } from '../data/strings';
import { activeMenu, customerAtRegister } from '../sim/sim';
import type { Action, State } from '../sim/types';
import { menuThumb } from '../view/thumbs';

const $ = (s: string) => document.querySelector(s) as HTMLElement;
const esc = (t: string) => t.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
/** The menu's groups on the register's keys, in this order. */
const GROUPS: { id: string; kinds: MenuItem['kind'][] }[] = [
  { id: 'burger', kinds: ['burger'] }, { id: 'pita', kinds: ['pita'] }, { id: 'fries', kinds: ['fries'] }, { id: 'drink', kinds: ['drink'] }, { id: 'icecream', kinds: ['icecream'] },
];
/** ids grouped: [id, count] in order of first appearance. */
const lines = (ids: string[]) => { const out: [string, number][] = []; for (const id of ids) { const l = out.find((q) => q[0] === id); if (l) l[1]++; else out.push([id, 1]); } return out; };

export class RegisterScreen {
  open = false;
  private cid = -1; // the customer it was opened for
  private pick: string[] = [];
  private go = false;
  private want: string[] = [];
  private wantGo = false;

  constructor(root: HTMLElement, private send: (a: Action) => void, private onClose: () => void) {
    const P = HE.pos;
    root.insertAdjacentHTML('beforeend', `
      <div class="overlay" id="pos"><div class="poscard">
        <header><div class="ptitle"><span class="plogo"></span><h2>${P.title}</h2></div><span class="pnum"></span><button class="btn ghost round click" data-pclose aria-label="x"><span class="xmark"></span></button></header>
        <div class="pbody">
          <aside class="pwant"><h3>${P.wants}</h3><div class="wl"></div><div class="wgo"></div></aside>
          <main class="pmenu"></main>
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
    this.open = true; this.cid = c.id; this.want = [...c.want]; this.wantGo = !!c.togo; this.pick = []; this.go = false;
    $('#pos .pnum').innerHTML = `${HE.pos.order} <b dir="ltr">#${S.ticketNum}</b>`;
    $('#pos .wl').innerHTML = lines(this.want).map(([id, n]) => `<div class="wrow"><span class="wpic"><img src="${menuThumb(id)}" alt=""></span><b>${esc(MENU_BY_ID[id]?.he ?? id)}</b>${n > 1 ? `<span class="wn">${LTR(`×${n}`)}</span>` : ''}</div>`).join('');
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
    if (customerAtRegister(S)?.id !== this.cid) this.onClose();
  }

  private add(id: string, el: HTMLElement) {
    if (this.pick.length >= 12) { this.shake(el); return; }
    this.pick.push(id);
    el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop');
    this.note('');
    this.render();
  }
  private removeOne(id: string) {
    const i = this.pick.lastIndexOf(id);
    if (i >= 0) this.pick.splice(i, 1);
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
  /** The keys' counts, the order so far (a chip per dish: a click takes one off), here / to go. `check` marks what
   *  doesn't match what the customer asked for in red. */
  private render(check = false) {
    document.querySelectorAll<HTMLElement>('#pos .pkey').forEach((el) => {
      const n = this.pick.filter((x) => x === el.dataset.id).length;
      el.classList.toggle('on', n > 0);
      (el.querySelector('.kn') as HTMLElement).textContent = n ? `×${n}` : '';
    });
    const cur = $('#pos .pcur');
    cur.innerHTML = this.pick.length ? lines(this.pick).map(([id, n]) => {
      const bad = check && n !== this.want.filter((x) => x === id).length;
      return `<button class="pchip click${bad ? ' bad' : ''}" data-id="${id}"><img src="${menuThumb(id)}" alt=""><b>${esc(MENU_BY_ID[id]?.he ?? id)}</b>${n > 1 ? `<span dir="ltr">×${n}</span>` : ''}<i class="minus"></i></button>`;
    }).join('') : `<span class="pempty">${HE.pos.none}</span>`;
    cur.querySelectorAll<HTMLElement>('.pchip').forEach((b) => b.addEventListener('click', () => this.removeOne(b.dataset.id!)));
    document.querySelectorAll<HTMLElement>('#pos [data-go]').forEach((b) => b.classList.toggle('on', (b.dataset.go === '1') === this.go));
  }
}
