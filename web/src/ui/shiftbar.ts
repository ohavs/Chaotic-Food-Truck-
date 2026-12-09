// The shift panel, top right (user s38: the clock moved here from the top centre, where level + money used to be;
// those two are in the stats window now, Q). Top row: the sky dial, the time, the phase, a rush tag, the day and the
// stats button. Under it the shift's timeline: the whole shift from opening (right: Hebrew reads right to left) to
// closing, the customer rush curve with its peaks marked (the same rush() curve that spawns the customers, so the
// peaks are real), the hours, the last-order zone at the end, and the time gone filled in with a marker for now.
import { HE, LTR } from '../data/strings';
import { rush, shiftOf } from '../sim/sim';
import type { State } from '../sim/types';

const W = 300, BASE = 42, TOP = 19, H = 64; // svg units: width, curve baseline, highest peak, height (≈ px)
const NS = 'http://www.w3.org/2000/svg';
const clock = (hr: number) => { const hh = Math.floor(hr) % 24, mm = Math.floor((hr % 1) * 60); return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`; };
/** A small flame (a rush peak), centred on 0,0, about 9 units tall. */
const FLAME = 'M0-5.2C2.6-2.6 3.8-.4 3.4 1.6A3.5 3.5 0 0 1-3.4 1.6C-3.6-.3-2.6-1.6-1.4-2.8-1.1-1.4-.5-.8.4-1.2.9-2.4.6-3.8 0-5.2Z';
/** Bar chart (the stats button). */
export const CHART_SVG = '<svg viewBox="0 0 24 24"><path d="M4 20h16"/><rect x="5.5" y="11" width="3.4" height="7" rx="1"/><rect x="10.3" y="6" width="3.4" height="12" rx="1"/><rect x="15.1" y="13.5" width="3.4" height="4.5" rx="1"/></svg>';

/** Sky colour of the clock dial at a game hour. */
function dial(hrIn: number) {
  const hr = ((hrIn % 24) + 24) % 24;
  const day = hr >= 6 && hr < 19.3, dusk = (hr >= 18.3 && hr < 20.2) || (hr >= 5.2 && hr < 6.8);
  const sky = dusk ? 'linear-gradient(180deg,#ff9a5a,#6c4aa0)' : day ? 'linear-gradient(180deg,#6fc3ff,#bfe6ff)' : 'linear-gradient(180deg,#141c3d,#2c3768)';
  const orb = day ? 'radial-gradient(circle,#fff6b0,#ffc93c)' : 'radial-gradient(circle at 35% 35%,#ffffff,#d9dff5)';
  return { sky, orb };
}

export class ShiftBar {
  readonly el: HTMLElement;
  private svg: SVGSVGElement;
  private past: SVGRectElement; // the clip of the bright (gone) part
  private fill: SVGRectElement; // the track's fill
  private now: SVGGElement; // the marker
  private shape = ''; // which shift the timeline is drawn for
  private last = { x: -1, row: '', sky: '' };

  constructor(parent: HTMLElement, onStats: () => void) {
    this.el = document.createElement('div');
    this.el.id = 'shiftBox';
    this.el.className = 'glass';
    this.el.innerHTML = `<div class="sbrow"><div id="dial"><i></i></div><div class="t"><span id="clockT" class="txt"></span><span id="clockS"></span></div>
      <button class="sbstats click" title="${HE.hud.stats}"><i>${CHART_SVG}</i><small>${HE.hud.stats}</small><kbd class="kc">Q</kbd></button></div>
      <svg class="tl" viewBox="0 0 ${W} ${H}" aria-hidden="true"></svg><div id="cashPops"></div>`;
    parent.appendChild(this.el);
    this.svg = this.el.querySelector('svg.tl')!;
    this.el.querySelector<HTMLElement>('.sbstats')!.onclick = onStats;
    this.past = document.createElementNS(NS, 'rect');
    this.fill = document.createElementNS(NS, 'rect');
    this.now = document.createElementNS(NS, 'g');
  }

  update(S: State) {
    const sh = shiftOf(S), span = sh.end - sh.start, h = S.hour;
    // the timeline: drawn once per shift type, then only the fill + marker move
    const line = S.phase === 'prep' || S.phase === 'open' || S.phase === 'closing';
    this.svg.style.display = line ? 'block' : 'none';
    this.el.classList.toggle('noline', !line);
    const shape = `${sh.start}|${sh.end}|${sh.lastOrder}|${JSON.stringify(sh.rushes)}`;
    if (line && shape !== this.shape) { this.shape = shape; this.draw(S); this.last.x = -1; }
    const k = S.phase === 'prep' ? 0 : S.phase === 'closing' ? 1 : Math.max(0, Math.min(1, (h - sh.start) / span));
    const x = W * (1 - k);
    if (line && Math.abs(x - this.last.x) > 0.05) {
      this.last.x = x;
      for (const r of [this.past, this.fill]) { r.setAttribute('x', x.toFixed(2)); r.setAttribute('width', (W - x).toFixed(2)); }
      this.now.setAttribute('transform', `translate(${x.toFixed(2)} 0)`);
    }
    // the top row: time, phase, a rush tag while the shift is open, the day
    (this.el.querySelector('#clockT') as HTMLElement).textContent = clock(h);
    const r = rush(h, sh.rushes), soon = rush(h + 0.5, sh.rushes);
    const tag = S.phase !== 'open' ? '' : r >= 0.6 ? `<span class="phase rush">${HE.hud.rushNow}</span>` : soon >= 0.6 && h + 0.5 < sh.lastOrder ? `<span class="phase rush soon">${HE.hud.rushSoon}</span>` : '';
    const row = `<span class="phase ${S.phase}">${HE.hud[S.phase]}</span>${tag}<span class="day">${HE.hud.day} ${LTR(String(S.save.day))}</span>`;
    if (row !== this.last.row) { this.last.row = row; (this.el.querySelector('#clockS') as HTMLElement).innerHTML = row; }
    const d = dial(h);
    if (d.sky !== this.last.sky) {
      this.last.sky = d.sky;
      const di = this.el.querySelector('#dial') as HTMLElement;
      di.style.background = d.sky; (di.firstElementChild as HTMLElement).style.background = d.orb;
    }
  }

  /** A money pop beside the panel (+ green / − red), floating up. */
  cash(n: number) {
    const box = this.el.querySelector('#cashPops')!;
    const e = document.createElement('span');
    e.className = `cpop ${n > 0 ? 'up' : 'down'}`;
    e.innerHTML = `<span class="coin">$</span><b dir="ltr">${n > 0 ? '+' : '−'}${Math.abs(n)}</b>`;
    box.appendChild(e);
    while (box.children.length > 4) box.firstElementChild!.remove();
    setTimeout(() => e.remove(), 1600);
  }

  private draw(S: State) {
    const sh = shiftOf(S), span = sh.end - sh.start;
    const X = (hr: number) => W * (1 - (hr - sh.start) / span);
    const Y = (hr: number) => BASE - (0.1 + 0.9 * rush(hr, sh.rushes)) * (BASE - TOP);
    const n = 72, pts: string[] = [];
    for (let i = 0; i <= n; i++) { const hr = sh.start + (span * i) / n; pts.push(`${X(hr).toFixed(1)},${Y(hr).toFixed(1)}`); }
    const area = `M${W},${BASE} L${pts.join(' L')} L0,${BASE} Z`;
    // hours: a tick every hour (every 2 on a long shift), a number every 2 (every 6)
    const long = span > 12, tickEvery = long ? 2 : 1, labelEvery = long ? 6 : 2;
    let ticks = '', labels = '';
    for (let hr = Math.ceil(sh.start); hr <= sh.end; hr += tickEvery) {
      const x = X(hr), lab = (hr - sh.start) % labelEvery === 0;
      ticks += `<rect x="${(x - 0.7).toFixed(1)}" y="${BASE + 6}" width="1.4" height="${lab ? 5 : 3}" rx=".7" class="tk${lab ? ' big' : ''}"/>`;
      if (!lab) continue;
      const txt = hr === sh.end && hr === 24 ? '24' : String(hr % 24).padStart(2, '0');
      const anchor = hr === sh.start ? 'end' : hr === sh.end ? 'start' : 'middle';
      labels += `<text x="${x.toFixed(1)}" y="${H - 1}" text-anchor="${anchor}" class="hl">${txt}:00</text>`;
    }
    // the peaks: a flame over each on the top row (+ the word "rush" where it fits), a dotted guide down to the curve
    let peaks = '';
    const placed: number[] = [];
    for (const [c] of [...sh.rushes].sort((a, b) => b[2] - a[2])) {
      if (c <= sh.start || c >= sh.end) continue;
      const x = X(c), y = Y(c), word = !placed.some((p) => Math.abs(p - x) < 46) && x > 22 && x < W - 22;
      peaks += `<path d="M${x.toFixed(1)} 15V${(y - 3).toFixed(1)}" class="pg"/><circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="2.6" class="pd"/>`;
      if (word) {
        placed.push(x);
        peaks += `<path d="${FLAME}" transform="translate(${(x + 15).toFixed(1)} 7.2) scale(1.25)" class="fl"/><text x="${(x - 3).toFixed(1)}" y="11.5" text-anchor="middle" class="pk">${HE.hud.rush}</text>`;
      } else peaks += `<path d="${FLAME}" transform="translate(${x.toFixed(1)} 7.2) scale(1.25)" class="fl"/>`;
    }
    const lo = X(sh.lastOrder);
    this.svg.innerHTML = `<defs>
        <linearGradient id="sbGrad" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffb347"/><stop offset="1" stop-color="#ff6b4a" stop-opacity=".55"/></linearGradient>
        <pattern id="sbHatch" width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="1.6" height="4" fill="rgba(255,255,255,.28)"/></pattern>
        <clipPath id="sbPast"></clipPath></defs>
      <path d="${area}" fill="url(#sbGrad)" opacity=".3"/>
      <path d="${area}" fill="url(#sbGrad)" clip-path="url(#sbPast)"/>
      <rect x="0" y="${TOP - 2}" width="${lo.toFixed(1)}" height="${BASE - TOP + 5}" fill="url(#sbHatch)"><title>${HE.hud.lastOrder}</title></rect>
      <rect x="0" y="${BASE}" width="${W}" height="4" rx="2" class="trk"/>
      <g class="fillg"></g>${peaks}${ticks}${labels}<g class="nowg"></g>`;
    this.past = document.createElementNS(NS, 'rect');
    this.past.setAttribute('y', '0'); this.past.setAttribute('height', String(BASE));
    this.svg.querySelector('#sbPast')!.appendChild(this.past);
    this.fill = document.createElementNS(NS, 'rect');
    this.fill.setAttribute('y', String(BASE)); this.fill.setAttribute('height', '4'); this.fill.setAttribute('rx', '2'); this.fill.setAttribute('class', 'trf');
    this.svg.querySelector('.fillg')!.appendChild(this.fill);
    this.now = this.svg.querySelector('.nowg') as SVGGElement;
    this.now.innerHTML = `<rect x="-1" y="${TOP - 4}" width="2" height="${BASE - TOP + 6}" rx="1" class="nl"/><circle cx="0" cy="${BASE + 2}" r="5" class="nk"/>`;
  }
}
