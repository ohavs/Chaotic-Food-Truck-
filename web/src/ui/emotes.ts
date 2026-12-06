// The emote wheel (hold G): a ring of picture tiles — your own chef frozen in each gesture / dance — around a centre
// that names the one under the cursor. Pick with the mouse (the pointer stays locked: mouse moves steer a virtual
// cursor), release G to play it; a quick tap keeps the wheel open until a click. Number keys 1-9 pick directly.
import { EMOTES, POCKET_CIGS, POCKET_JOINTS, type Emote, type EmoteId, type GestureId } from '../data/emotes';
import { HE, LTR } from '../data/strings';
import type { Look } from '../data/looks';
import { thumb, type ThumbPose } from './lookThumbs';
import { jointThumb, productThumb } from '../view/thumbs';
import { TUNING } from '../data/tuning';
import type { jointBlock, smokeBlock } from '../sim/sim';

/** block = why a cigarette can't be lit now (smokeBlock in the sim), smoked = lit this shift; joints / jBlock = the same for joints. */
export interface WheelState { held: boolean; cigs: number; playing: EmoteId | null; block?: ReturnType<typeof smokeBlock>; smoked?: number; joints?: number; jBlock?: ReturnType<typeof jointBlock> }

const R = 212; // tile ring radius (px): 10 tiles fit without their names touching
const pose = (e: Emote): ThumbPose =>
  e.dance ? { clip: 'Dance', t: e.shot, dance: e.id, yaw: 0.35 }
    : { clip: 'Idle', t: e.shot, gesture: e.id as GestureId, yaw: e.id === 'wave' ? -0.35 : 0.3 };

export class EmoteWheel {
  open = false;
  private el: HTMLElement;
  private tiles: HTMLElement[] = [];
  private hover = -1;
  private cx = 0; private cy = 0; // virtual cursor (relative to the centre)
  private openedAt = 0;
  private sticky = false;
  private st: WheelState = { held: false, cigs: 0, playing: null };
  private lookSig = '';

  constructor(parent: HTMLElement, private pick: (id: EmoteId | null) => void) {
    this.el = document.createElement('div');
    this.el.id = 'wheel';
    this.el.innerHTML = `<div class="ring"><div class="wedge"></div><div class="hub"><b></b><small></small></div><i class="cursor"></i></div>`;
    parent.appendChild(this.el);
    const ring = this.el.querySelector('.ring') as HTMLElement;
    const n = EMOTES.length;
    EMOTES.forEach((e, i) => {
      const a = this.angle(i, n);
      const t = document.createElement('button');
      t.className = 'etile' + (e.dance ? ' dance' : '');
      t.style.left = `calc(50% + ${Math.sin(a) * R}px)`; t.style.top = `calc(50% - ${Math.cos(a) * R}px)`;
      t.innerHTML = `<span class="pic"><img alt=""></span><span class="nm">${e.he}</span><span class="badge"></span><span class="n">${LTR(String((i + 1) % 10))}</span>`;
      t.addEventListener('mouseenter', () => this.setHover(i));
      t.addEventListener('click', (ev) => { ev.stopPropagation(); this.setHover(i); this.choose(); });
      ring.appendChild(t);
      this.tiles.push(t);
    });
    this.el.addEventListener('mousemove', (ev) => {
      if (document.pointerLockElement) return;
      const r = ring.getBoundingClientRect();
      this.aim(ev.clientX - (r.left + r.width / 2), ev.clientY - (r.top + r.height / 2));
    });
    this.el.addEventListener('click', () => this.choose());
  }

  /** Tiles clockwise from the top (the first one at 12 o'clock). */
  private angle(i: number, n: number) { return (i / n) * Math.PI * 2; }

  /** Fresh pictures of the player's own chef in every pose (rendered once per look). */
  setLook(look: Look) {
    const sig = JSON.stringify(look);
    if (sig === this.lookSig) return;
    this.lookSig = sig;
    EMOTES.forEach((e, i) => {
      const img = this.tiles[i].querySelector('img')!;
      const set = (u: string) => { if (this.lookSig === sig) img.src = u; };
      const u = thumb(look, 'pose', set, true, pose(e));
      if (u) img.src = u;
    });
  }

  show(st: WheelState) {
    this.st = st;
    this.open = true; this.sticky = false; this.openedAt = performance.now();
    this.cx = this.cy = 0; this.setHover(-1);
    this.el.classList.add('show'); this.el.parentElement?.classList.add('wheelOpen');
    this.refresh();
  }
  close() { this.open = false; this.el.classList.remove('show'); this.el.parentElement?.classList.remove('wheelOpen'); }
  /** G released: a quick tap keeps the wheel open (pick with a click); after a hold the hovered tile plays. */
  release() {
    if (!this.open) return;
    if (performance.now() - this.openedAt < 220 && this.hover < 0) { this.sticky = true; return; }
    if (this.sticky && this.hover < 0) return;
    if (this.hover >= 0) this.choose(); else this.close();
  }
  /** Pointer locked: mouse moves steer the virtual cursor. */
  move(dx: number, dy: number) { this.aim(this.cx + dx, this.cy + dy); }
  key(code: string) {
    const m = /^(?:Digit|Numpad)([0-9])$/.exec(code);
    if (!m) return false;
    const i = (+m[1] + 9) % 10; // 1-9, then 0 = the 10th
    if (i < this.tiles.length) { this.setHover(i); this.choose(); }
    return true;
  }
  /** Left click while open (pointer locked). */
  click() { this.choose(); }

  private aim(x: number, y: number) {
    const d = Math.hypot(x, y), max = R + 40;
    if (d > max) { x *= max / d; y *= max / d; }
    this.cx = x; this.cy = y;
    const cur = this.el.querySelector('.cursor') as HTMLElement;
    cur.style.transform = `translate(${x}px, ${y}px)`;
    if (Math.hypot(x, y) < 56) { this.setHover(-1); return; }
    const n = this.tiles.length;
    let a = Math.atan2(x, -y); if (a < 0) a += Math.PI * 2;
    this.setHover(Math.round(a / ((Math.PI * 2) / n)) % n);
  }

  private usable(e: Emote) {
    if (this.st.held) return false;
    if (e.id === 'smoke') return !this.st.block || this.st.playing === 'smoke';
    if (e.id === 'joint') return !this.st.jBlock || this.st.playing === 'joint';
    return true;
  }

  private setHover(i: number) {
    if (i === this.hover) return;
    this.hover = i;
    this.tiles.forEach((t, j) => t.classList.toggle('on', j === i));
    const n = this.tiles.length, wedge = this.el.querySelector('.wedge') as HTMLElement;
    wedge.style.opacity = i < 0 ? '0' : '1';
    if (i >= 0) wedge.style.transform = `rotate(${(i / n) * 360}deg)`;
    this.refreshHub();
  }

  private refresh() {
    EMOTES.forEach((e, i) => {
      const t = this.tiles[i];
      t.classList.toggle('off', !this.usable(e));
      t.classList.toggle('now', this.st.playing === e.id);
      const b = t.querySelector('.badge') as HTMLElement;
      if (e.id === 'smoke') b.innerHTML = `<img src="${productThumb('cigs')}" alt=""><span dir="ltr">${this.st.cigs}/${POCKET_CIGS}</span>`;
      if (e.id === 'joint') b.innerHTML = `<img src="${jointThumb()}" alt=""><span dir="ltr">${this.st.joints ?? 0}/${POCKET_JOINTS}</span>`;
      b.style.display = e.id === 'smoke' || e.id === 'joint' ? 'flex' : 'none';
    });
    this.refreshHub();
  }

  private refreshHub() {
    const E = HE.emote, hub = this.el.querySelector('.hub') as HTMLElement;
    const b = hub.querySelector('b')!, sm = hub.querySelector('small')!;
    const e = this.hover >= 0 ? EMOTES[this.hover] : null;
    hub.classList.toggle('stop', !e && !!this.st.playing);
    if (this.st.held) { b.textContent = E.handsFull; sm.textContent = E.title; return; }
    if (!e) { b.textContent = this.st.playing ? E.stop : E.title; sm.textContent = E.hint; return; }
    b.textContent = e.he;
    const bl = this.st.block, S = HE.smoke, J = HE.joint, jb = this.st.jBlock;
    if (e.id === 'joint') { sm.textContent = this.st.playing === 'joint' || !jb ? J.today : jb.why === 'none' ? `${J.none}. ${J.hint}` : S.banned; return; }
    sm.textContent = e.id !== 'smoke' ? (e.dance ? E.dances : '')
      : this.st.playing === 'smoke' || !bl ? S.today(this.st.smoked ?? 0, TUNING.smokesPerShift)
      : bl.why === 'none' ? `${E.noCigs}. ${E.cigsHint}` : bl.why === 'cap' ? S.cap(TUNING.smokesPerShift) : bl.why === 'wait' ? S.wait(bl.secs) : S.banned;
  }

  private choose() {
    const e = this.hover >= 0 ? EMOTES[this.hover] : null;
    if (e && !this.usable(e)) { this.el.classList.remove('shake'); void this.el.offsetWidth; this.el.classList.add('shake'); return; }
    this.close();
    if (!e) { if (this.st.playing) this.pick(null); return; }
    this.pick(e.id);
  }
}
