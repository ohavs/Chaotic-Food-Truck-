// The caravan radio's focus panel (user s34): click the radio → the camera moves in close and this faceplate comes
// up: an LCD with the station (FM number, name, tagline), the song on air with its progress and what's next, a tuning
// dial with every station on it, power / previous / next / like, the stations you liked (saved on this device,
// one click tunes in) and the radio's own volume. ← / → or the mouse wheel over the dial tune; E or Esc closes.
import { HE, LTR } from '../data/strings';
import type { Station } from '../data/radio';

export interface RadioInfo {
  on: boolean;
  idx: number; // where on the dial (the device's own station is the last one, when there is one)
  st: Station;
  song: string | null; next: string | null;
  t: number; len: number; // seconds into the song, its length
}
export interface RadioHooks {
  dial: () => Station[];
  info: () => RadioInfo | null;
  power: () => void;
  step: (d: 1 | -1) => void;
  tune: (idx: number) => void;
  vol: (v?: number) => number;
}

const R = HE.radio, LIKES = 'cft-radio-likes';
const svg = (p: string) => `<svg viewBox="0 0 24 24" aria-hidden="true">${p}</svg>`;
const ICON = {
  power: svg('<path d="M12 3v8" stroke-linecap="round"/><path d="M6.6 6.6a7.5 7.5 0 1 0 10.8 0" fill="none" stroke-linecap="round"/>'),
  prev: svg('<path d="M11 6 4 12l7 6V6Zm9 0-7 6 7 6V6Z" stroke="none"/>'),
  next: svg('<path d="M13 6l7 6-7 6V6ZM4 6l7 6-7 6V6Z" stroke="none"/>'),
  heart: svg('<path d="M12 20s-7.5-4.6-7.5-10.1A4.3 4.3 0 0 1 12 7.4a4.3 4.3 0 0 1 7.5 2.5C19.5 15.4 12 20 12 20Z"/>'),
  x: svg('<path d="M6 6l12 12M18 6 6 18" stroke-linecap="round"/>'),
};
const mmss = (s: number) => { s = Math.max(0, Math.floor(s)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
const FM0 = 87.5, FM1 = 108;
const fmX = (fm: string) => `${((+fm - FM0) / (FM1 - FM0)) * 100}%`;

export class RadioPanel {
  el: HTMLElement;
  open = false;
  private k: RadioHooks | null = null;
  private raf = 0;
  private sig = '';
  private likes: string[];
  constructor(private onClose: () => void) {
    try { this.likes = JSON.parse(localStorage.getItem(LIKES) ?? '[]'); if (!Array.isArray(this.likes)) this.likes = []; } catch { this.likes = []; }
    const el = (this.el = document.createElement('div'));
    el.id = 'radioP';
    el.className = 'overlay';
    let ticks = '';
    for (let f = 88; f <= 108; f += 1) ticks += `<i class="${f % 4 === 0 ? 'big' : ''}" style="left:${((f - FM0) / (FM1 - FM0)) * 100}%">${f % 4 === 0 ? `<b>${f}</b>` : ''}</i>`;
    el.innerHTML = `<div class="rcard">
      <header><span class="rled"></span><h3>${R.title}</h3><button class="rx" data-x title="${R.close}">${ICON.x}</button></header>
      <div class="lcd">
        <div class="lfm" dir="ltr"><small>FM</small><b class="fm"></b></div>
        <div class="lst"><b class="stn"></b><small class="tag"></small></div>
        <div class="lnow"><div class="eq"><i></i><i></i><i></i><i></i><i></i></div><div><small>${R.now}</small><b class="song"></b></div></div>
        <div class="lprog"><div class="bar"><i></i></div><span class="tm" dir="ltr"></span></div>
        <div class="lnext"></div>
        <div class="loff">${R.off}</div>
      </div>
      <div class="dial" dir="ltr" title="${R.dialTip}"><div class="scale">${ticks}</div><div class="marks"></div><div class="needle"></div></div>
      <div class="rbtns" dir="ltr">
        <button class="rb" data-r="prev"><span class="ic">${ICON.prev}</span><small>${R.prev}</small></button>
        <button class="rb pw" data-r="power"><span class="ic">${ICON.power}</span><small class="pwl"></small></button>
        <button class="rb" data-r="next"><span class="ic">${ICON.next}</span><small>${R.next}</small></button>
        <button class="rb like" data-r="like"><span class="ic">${ICON.heart}</span><small class="likel"></small></button>
      </div>
      <div class="saved"><h5>${R.saved}</h5><div class="chips"></div></div>
      <label class="rvol"><span>${R.vol}</span><input type="range" min="0" max="1" step="0.05" dir="ltr"></label>
    </div>`;
    document.getElementById('ui')!.appendChild(el);
    const q = <T extends HTMLElement = HTMLElement>(s: string) => el.querySelector(s) as T;
    q('[data-x]').onclick = () => this.close(true);
    el.querySelectorAll<HTMLElement>('[data-r]').forEach((b) => (b.onclick = () => this.press(b.dataset.r!)));
    const dial = q('.dial');
    dial.addEventListener('wheel', (e) => { e.preventDefault(); this.k?.step(e.deltaY > 0 ? 1 : -1); this.bump(); }, { passive: false });
    const vol = q<HTMLInputElement>('.rvol input');
    vol.oninput = () => this.k?.vol(+vol.value);
    el.addEventListener('click', (e) => { if (e.target === el) this.close(true); }); // a click outside the faceplate
    addEventListener('keydown', (e) => {
      if (!this.open || e.repeat || (e.target as HTMLElement)?.closest?.('input')) return;
      if (e.code === 'ArrowRight') { this.k?.step(1); this.bump(); }
      else if (e.code === 'ArrowLeft') { this.k?.step(-1); this.bump(); }
      else if (e.code === 'KeyE' || e.code === 'KeyQ') this.close(true);
    });
  }

  private press(r: string) {
    const k = this.k;
    if (!k) return;
    if (r === 'power') k.power();
    else if (r === 'prev') k.step(-1);
    else if (r === 'next') k.step(1);
    else if (r === 'like') {
      const id = k.info()?.st.id;
      if (!id) return;
      this.likes = this.likes.includes(id) ? this.likes.filter((x) => x !== id) : [...this.likes, id];
      localStorage.setItem(LIKES, JSON.stringify(this.likes));
      this.el.querySelector('.like')!.classList.remove('pop'); void (this.el.querySelector('.like') as HTMLElement).offsetWidth;
      this.el.querySelector('.like')!.classList.add('pop');
    }
    this.bump();
  }
  /** The LCD flickers a moment when the station changes (like a real tuner). */
  private bump() { const l = this.el.querySelector('.lcd')!; l.classList.remove('tune'); void (l as HTMLElement).offsetWidth; l.classList.add('tune'); this.sig = ''; }

  show(k: RadioHooks) {
    this.k = k; this.open = true; this.sig = '';
    this.el.classList.add('show');
    (this.el.querySelector('.rvol input') as HTMLInputElement).value = String(k.vol());
    const loop = () => { if (!this.open) return; this.render(); this.raf = requestAnimationFrame(loop); };
    cancelAnimationFrame(this.raf); loop();
  }
  close(user = false) {
    if (!this.open) return;
    this.open = false; cancelAnimationFrame(this.raf);
    this.el.classList.remove('show');
    if (user) this.onClose();
  }

  private render() {
    const k = this.k!, I = k.info(), el = this.el;
    if (!I) { this.close(true); return; }
    const dial = k.dial(), liked = this.likes.includes(I.st.id);
    const sig = [I.on, I.idx, I.st.id, I.song, I.next, liked, this.likes.join(), dial.length].join('|');
    if (sig !== this.sig) {
      this.sig = sig;
      const card = el.querySelector('.rcard') as HTMLElement;
      card.style.setProperty('--st', I.st.color);
      card.classList.toggle('on', I.on);
      const txt = (s: string, v: string) => { (el.querySelector(s) as HTMLElement).textContent = v; };
      txt('.fm', I.st.fm); txt('.stn', I.st.he); txt('.tag', I.st.tag);
      txt('.song', I.song ?? '—');
      (el.querySelector('.lnext') as HTMLElement).innerHTML = I.next ? `${R.upNext}: <b></b>` : '';
      if (I.next) (el.querySelector('.lnext b') as HTMLElement).textContent = I.next;
      txt('.pwl', I.on ? R.turnOff : R.turnOn);
      txt('.likel', liked ? R.liked : R.like);
      el.querySelector('.like')!.classList.toggle('on', liked);
      // the dial: a mark for every station, the needle on the one tuned in
      const marks = el.querySelector('.marks') as HTMLElement;
      marks.innerHTML = dial.map((s, i) => `<button class="mk${i === I.idx ? ' cur' : ''}${this.likes.includes(s.id) ? ' fav' : ''}" style="left:${fmX(s.fm)};--c:${s.color}" data-i="${i}" title="${s.he} ${s.fm}"></button>`).join('');
      marks.querySelectorAll<HTMLElement>('[data-i]').forEach((b) => (b.onclick = () => { k.tune(+b.dataset.i!); this.bump(); }));
      (el.querySelector('.needle') as HTMLElement).style.left = `calc(14px + (100% - 28px) * ${(+I.st.fm - FM0) / (FM1 - FM0)})`; // (the scale is inset 14 px)
      // the saved stations: a chip each (one click tunes in); none yet → how to save one
      const chips = el.querySelector('.saved .chips') as HTMLElement;
      const fav = dial.map((s, i) => ({ s, i })).filter(({ s }) => this.likes.includes(s.id));
      chips.innerHTML = fav.length
        ? fav.map(({ s, i }) => `<button class="sv${i === I.idx ? ' cur' : ''}" style="--c:${s.color}" data-i="${i}"><span class="ic">${ICON.heart}</span><b></b><small>${LTR(s.fm)}</small></button>`).join('')
        : `<p class="none">${R.noneSaved}</p>`;
      chips.querySelectorAll<HTMLElement>('.sv').forEach((b, j) => { b.querySelector('b')!.textContent = fav[j].s.he; b.onclick = () => { k.tune(+b.dataset.i!); this.bump(); }; });
    }
    const len = I.len || 0, t = Math.min(I.t, len || I.t);
    (el.querySelector('.lprog .bar i') as HTMLElement).style.width = len ? `${(t / len) * 100}%` : '0';
    (el.querySelector('.tm') as HTMLElement).textContent = len ? `${mmss(t)} / ${mmss(len)}` : mmss(t);
  }
}
