// The pocket (user s34): what a chef carries besides the hands — cigarettes and joints for now, more later
// (add a line to SLOTS). A small hotbar in the bottom corner shows only what you have: picture, count, its number
// key. 1 / 2 light it straight away (again = put it out); Tab opens the whole pocket: big tiles with what each
// thing does, why it can't be used now and where to get more. Not on the emote wheel any more.
import { POCKET_CIGS, POCKET_JOINTS, smoking, type EmoteId } from '../data/emotes';
import { HE, LTR } from '../data/strings';
import { TUNING } from '../data/tuning';
import { jointBlock, smokeBlock } from '../sim/sim';
import type { Action, Player, State } from '../sim/types';
import { jointThumb, productThumb } from '../view/thumbs';

interface Slot { id: 'cig' | 'joint'; emote: EmoteId; cap: number; n: (p: Player) => number; pic: () => string }
const SLOTS: Slot[] = [
  { id: 'cig', emote: 'smoke', cap: POCKET_CIGS, n: (p) => p.cigs ?? 0, pic: () => productThumb('cigs') },
  { id: 'joint', emote: 'joint', cap: POCKET_JOINTS, n: (p) => p.joints ?? 0, pic: jointThumb },
];

/** What a slot can do right now: ready, lit (pressing again puts it out) or off with the reason. */
function stateOf(S: State, p: Player, s: Slot): { st: 'ready' | 'lit' | 'off'; why: string; wait?: number } {
  const P = HE.pocket, SM = HE.smoke;
  if (p.emote?.id === s.emote) return { st: 'lit', why: P.lit };
  const bl = s.id === 'cig' ? smokeBlock(S, p) : jointBlock(p);
  if (bl?.why === 'none') return { st: 'off', why: P.empty };
  if (bl?.why === 'banned') return { st: 'off', why: SM.banned };
  if (bl?.why === 'cap') return { st: 'off', why: SM.cap(TUNING.smokesPerShift) };
  if (bl?.why === 'wait') return { st: 'off', why: SM.wait(bl.secs), wait: bl.secs / TUNING.smokeGap };
  if (smoking(p.emote?.id)) return { st: 'off', why: P.busy };
  if (p.held || p.hold) return { st: 'off', why: P.hands };
  return { st: 'ready', why: s.id === 'cig' ? SM.today(p.smoked ?? 0, TUNING.smokesPerShift) : HE.joint.today };
}

const POCKET_SVG = '<svg viewBox="0 0 24 24"><path d="M5 4h14v9a7 7 0 0 1-14 0z"/><path d="M5 8h14M9 4v4M15 4v4"/></svg>';

export class Pocket {
  open = false;
  private bar: HTMLElement;
  private panel: HTMLElement;
  private last: number[] = SLOTS.map(() => -1);
  private sig = '';
  private psig = '';
  private S: State | null = null;
  private p: Player | null = null;

  constructor(parent: HTMLElement, private send: (a: Action) => void, private onClose: () => void) {
    this.bar = document.createElement('div');
    this.bar.id = 'pocket';
    this.bar.className = 'click';
    this.bar.innerHTML = SLOTS.map((s, i) => `<button class="ps" data-i="${i}" data-s="${s.id}"><img alt=""><i class="wait"></i><b class="pn" dir="ltr"></b><kbd class="kc">${i + 1}</kbd></button>`).join('')
      + `<span class="ptab"><kbd class="kc wide">Tab</kbd></span>`;
    parent.appendChild(this.bar);
    this.bar.querySelectorAll<HTMLElement>('.ps').forEach((b) => (b.onclick = () => this.use(+b.dataset.i!)));
    this.bar.querySelector<HTMLElement>('.ptab')!.onclick = () => this.toggle();

    const P = HE.pocket;
    this.panel = document.createElement('div');
    this.panel.className = 'overlay click';
    this.panel.id = 'pocketP';
    this.panel.innerHTML = `<div class="sheet glass pocketsheet"><h2><span class="pth"><i class="hgi">${POCKET_SVG}</i>${P.title}</span><button class="btn ghost round" data-x><i class="ico" style="--i:url(${new URL('./assets/icons/cross.png', document.baseURI).href})"></i></button></h2>
      <div class="ptiles">${SLOTS.map((s, i) => `<button class="pt" data-i="${i}" data-s="${s.id}"><span class="pic"><img alt=""><kbd class="kc">${i + 1}</kbd></span>
        <span class="ptx"><b>${P.items[s.id].he}</b><span class="cnt"><i></i></span><small class="st"></small><small class="rule">${P.items[s.id].rule}</small><small class="how">${P.items[s.id].how}</small></span></button>`).join('')}</div>
      <p class="phint">${P.hint}</p></div>`;
    parent.appendChild(this.panel);
    this.panel.querySelector<HTMLElement>('[data-x]')!.onclick = () => this.close(true);
    this.panel.addEventListener('mousedown', (e) => { if (e.target === this.panel) this.close(true); });
    this.panel.querySelectorAll<HTMLElement>('.pt').forEach((b) => (b.onclick = () => { this.use(+b.dataset.i!); }));
  }

  toggle() { if (this.open) this.close(true); else this.show(); }
  show() {
    this.open = true; this.psig = '';
    this.panel.classList.add('show');
    document.exitPointerLock();
    this.renderPanel();
  }
  close(relock = false) {
    if (!this.open) return;
    this.open = false;
    this.panel.classList.remove('show');
    if (relock) this.onClose();
  }

  /** A number key (1 = the first slot). Returns true if it was one. */
  key(code: string) {
    const m = /^(?:Digit|Numpad)([1-9])$/.exec(code);
    if (!m || +m[1] > SLOTS.length) return false;
    this.use(+m[1] - 1);
    return true;
  }

  /** Light it, or put it out if it is the one burning now. Can't = a little shake + the reason on the slot. */
  use(i: number) {
    const s = SLOTS[i], S = this.S, p = this.p;
    if (!s || !S || !p) return;
    const k = stateOf(S, p, s);
    if (k.st === 'off') { this.shake(i, k.why); return; }
    this.send({ a: 'emote', id: k.st === 'lit' ? null : s.emote });
    if (this.open) this.close(true);
  }

  private shake(i: number, why: string) {
    for (const el of [this.bar, this.panel]) {
      const b = el.querySelector<HTMLElement>(`[data-i="${i}"]`);
      if (!b) continue;
      b.classList.remove('no'); void b.offsetWidth; b.classList.add('no');
    }
    const b = this.bar.querySelector<HTMLElement>(`.ps[data-i="${i}"]`);
    if (b && !this.open) { b.dataset.why = why; b.classList.add('tip'); clearTimeout((b as unknown as { _t: number })._t); (b as unknown as { _t: number })._t = window.setTimeout(() => b.classList.remove('tip'), 1800); }
  }

  /** Every HUD frame: show what is in the pocket (cheap: the DOM is touched only when something changed). */
  update(S: State, p: Player | undefined, hidden: boolean) {
    this.S = S; this.p = p ?? null;
    if (!p) { this.bar.style.display = 'none'; return; }
    const ns = SLOTS.map((s) => s.n(p)), any = ns.some((n) => n > 0);
    const states = SLOTS.map((s) => stateOf(S, p, s));
    const sig = `${hidden}|${ns.join(',')}|${states.map((k) => k.st + (k.wait ? Math.ceil(k.wait * 20) : '')).join(',')}`;
    if (sig !== this.sig) {
      this.sig = sig;
      this.bar.style.display = any && !hidden ? 'flex' : 'none';
      SLOTS.forEach((s, i) => {
        const b = this.bar.querySelector<HTMLElement>(`.ps[data-i="${i}"]`)!, n = ns[i], k = states[i];
        b.style.display = n > 0 || k.st === 'lit' ? 'grid' : 'none';
        const im = b.querySelector('img')!;
        if (!im.getAttribute('src')) im.src = s.pic();
        b.querySelector('.pn')!.textContent = String(n);
        b.classList.toggle('lit', k.st === 'lit');
        b.classList.toggle('off', k.st === 'off');
        b.style.setProperty('--w', String(k.wait ?? 0));
        if (this.last[i] >= 0 && n > this.last[i]) { b.classList.remove('pop'); void b.offsetWidth; b.classList.add('pop'); }
        this.last[i] = n;
      });
    }
    if (this.open) this.renderPanel();
  }

  private renderPanel() {
    const S = this.S, p = this.p;
    if (!S || !p) return;
    const rows = SLOTS.map((s) => ({ n: s.n(p), k: stateOf(S, p, s) }));
    const sig = JSON.stringify(rows);
    if (sig === this.psig) return;
    this.psig = sig;
    SLOTS.forEach((s, i) => {
      const t = this.panel.querySelector<HTMLElement>(`.pt[data-i="${i}"]`)!, { n, k } = rows[i];
      const im = t.querySelector('img')!;
      if (!im.getAttribute('src')) im.src = s.pic();
      t.classList.toggle('lit', k.st === 'lit');
      t.classList.toggle('off', k.st === 'off');
      t.classList.toggle('none', n <= 0);
      (t.querySelector('.cnt') as HTMLElement).innerHTML = `<i style="--k:${n / s.cap}"></i><b>${LTR(`${n}/${s.cap}`)}</b>`;
      t.querySelector('.st')!.textContent = k.why;
    });
  }
}
