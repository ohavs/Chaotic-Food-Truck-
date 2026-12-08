// The podium's cards: the title, then a card under each chef as they land (place medal, name, a line, points
// counting up, shift / meal split, the best thing they did, the 1st's prize). Four small DOM nodes moved with a
// transform each frame: nothing else runs.
import { HE, LTR } from '../data/strings';
import { SCORE } from '../data/tuning';
import type { ResRow, StageResult } from '../sim/types';
import { SCORE_KEYS } from '../sim/score';
import { coinIco } from './staff';

const esc = (t: string) => t.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

/** The thing that gave a chef the most points this shift ("12 המבורגרים"). */
export function bestThing(r: ResRow): string {
  let best = '', top = 0;
  for (const k of SCORE_KEYS) { const n = r.k[k] ?? 0, v = n * SCORE[k]; if (v > top) { top = v; best = `${LTR(String(n))} ${HE.score.k[k]}`; } }
  if (!best && r.m?.cook && r.m.dishes) best = `${LTR(String(r.m.dishes))} ${HE.score.meal.dishes}`;
  return best;
}

export class PodiumUI {
  private el: HTMLElement;
  private head: HTMLElement;
  private cards: { el: HTMLElement; num: HTMLElement; pts: number; from: number; at: number; shown: boolean; w: number }[] = [];
  private on = false;

  constructor(root: HTMLElement) {
    root.insertAdjacentHTML('beforeend', '<div id="podium"><div class="ptitle"><h3></h3><small></small></div><div class="pcards"></div><div class="pnote"></div></div>');
    this.el = root.querySelector('#podium') as HTMLElement;
    this.head = this.el.querySelector('.ptitle') as HTMLElement;
  }

  /** The podium starts: one card per chef on it (rows in spot order), each shown from its landing time. */
  show(R: StageResult, rows: ResRow[], me: string, lands: number[], solo: boolean) {
    const P = HE.podium;
    this.el.querySelector('h3')!.textContent = P.title;
    this.el.querySelector('.ptitle small')!.textContent = P.day(R.day);
    (this.el.querySelector('.pnote') as HTMLElement).textContent = solo ? P.noPrize : '';
    const box = this.el.querySelector('.pcards') as HTMLElement;
    box.innerHTML = '';
    this.cards = rows.map((r, i) => {
      const c = document.createElement('div');
      const line = P.lines[i][R.id % P.lines[i].length];
      c.className = `pcard p${i + 1}${r.pid === me ? ' mine' : ''}`;
      c.innerHTML = `<div class="pmedal"><b>${i + 1}</b></div>
        <b class="pname">${esc(r.n)}${r.bot ? ` <small>${P.bot}</small>` : ''}</b>
        <small class="pline">${line}</small>
        <div class="ppts"><b class="num" dir="ltr"></b><small>${HE.score.pts}</small></div>
        <small class="psplit">${P.split(r.sp, r.mp)}</small>
        ${bestThing(r) ? `<small class="pbest">${bestThing(r)}</small>` : ''}
        ${r.prize ? `<div class="pprize">${coinIco}<b dir="ltr">+${r.prize}</b><span>${P.coins}</span></div>` : ''}`;
      box.appendChild(c);
      // counts up from the score of the place below (already on screen), so a card never shows less than it
      const from = Math.min(r.pts, rows[i + 1]?.pts ?? 0);
      return { el: c, num: c.querySelector('.num') as HTMLElement, pts: r.pts, from, at: lands[i], shown: false, w: 0 };
    });
    this.on = true;
    this.el.classList.add('show');
    for (const c of this.cards) c.w = c.el.offsetWidth || 190; // (hidden, still laid out)
  }

  /** Every frame: xs = each card's screen x (px from the left), t = the podium's time. */
  tick(t: number, xs0: number[], fade: number) {
    if (!this.on) return;
    // under their chef, but never on top of each other (pushed apart, kept on the screen)
    const xs = [...xs0], W = innerWidth, gap = 12, order = xs.map((_, i) => i).sort((a, b) => xs[a] - xs[b]);
    for (let pass = 0; pass < 6; pass++) {
      for (let j = 1; j < order.length; j++) {
        const a = order[j - 1], b = order[j], need = (this.cards[a].w + this.cards[b].w) / 2 + gap - (xs[b] - xs[a]);
        if (need > 0) { xs[a] -= need / 2; xs[b] += need / 2; }
      }
      const lo = order[0], hi = order[order.length - 1];
      const shift = Math.max(0, this.cards[lo].w / 2 + 8 - xs[lo]) - Math.max(0, xs[hi] + this.cards[hi].w / 2 + 8 - W);
      if (shift) for (const i of order) xs[i] += shift;
    }
    this.el.style.opacity = (1 - fade).toFixed(2);
    if (this.head.classList.contains('in') !== t > 0.9) this.head.classList.toggle('in', t > 0.9);
    this.cards.forEach((c, i) => {
      const k = t - c.at - 0.15;
      if (k < 0) { if (c.shown) { c.shown = false; c.el.classList.remove('in'); } return; }
      if (!c.shown) { c.shown = true; c.el.classList.add('in'); }
      c.el.style.transform = `translateX(${Math.round(xs[i] ?? 0)}px) translateX(-50%)`;
      if (k < 1.1) c.num.textContent = String(Math.round(c.from + (c.pts - c.from) * Math.min(1, k ** 0.6)));
      else if (c.num.textContent !== String(c.pts)) c.num.textContent = String(c.pts);
    });
  }

  hide() {
    if (!this.on) return;
    this.on = false;
    this.el.classList.remove('show');
    (this.el.querySelector('.pcards') as HTMLElement).innerHTML = '';
    this.cards = [];
  }
}
