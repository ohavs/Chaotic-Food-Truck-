// The leaderboard (from the title screen; loaded only when opened): every chef from the stages this device / account
// played to the end. Table (places) → a chef (totals, what they did, their stages) → one stage (the team, its
// ranking, every count and its points) with a side-by-side comparison against another chef of that stage.
import { HE, LTR } from '../data/strings';
import { SCORE } from '../data/tuning';
import { SCORE_KEYS } from '../sim/score';
import type { ResRow, ScoreKey, StageResult } from '../sim/types';
import { coinIco, trophy } from './staff';

const L = HE.lb;
const esc = (t: string) => t.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const key = (n: string) => n.trim().toLowerCase();
const hex = (c: number) => `#${(c >>> 0).toString(16).padStart(6, '0').slice(-6)}`;
const N = (n: number) => `<b dir="ltr">${Math.round(n)}</b>`;
const date = (at: number) => { const d = new Date(at); return LTR(`${d.getDate()}/${d.getMonth() + 1} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`); };
const avatar = (n: string, c: number) => `<span class="lbav" style="--c:${hex(c)}">${esc([...n.trim()][0] ?? '?')}</span>`;
const medal = (place: number) => `<span class="lbmed m${Math.min(4, place)}">${place}</span>`;
const shiftName = (sh: string) => (HE.tablet.shiftNames[sh] ?? HE.tablet.shiftNames.evening)[0];
const MEAL_KEYS = ['coins', 'dishes', 'tips', 'fines', 'pranks', 'range', 'hits', 'goals', 'graffiti', 'swings', 'joints', 'noise', 'slips'] as const;
type MealKey = typeof MEAL_KEYS[number];
const mealVal = (r: ResRow, k: MealKey) => (r.m ? (r.m[k] as number | undefined) ?? 0 : 0);

interface Agg { id: string; n: string; c: number; stages: number; wins: number; pods: number; total: number; best: number; avg: number; recs: { R: StageResult; r: ResRow }[] }

function aggregate(B: StageResult[], truck: string | null): Agg[] {
  const by = new Map<string, Agg>();
  for (const R of B) {
    if (truck !== null && (R.truck ?? '') !== truck) continue;
    for (const r of R.rows) {
      const id = key(r.n);
      let a = by.get(id);
      if (!a) { a = { id, n: r.n, c: r.c, stages: 0, wins: 0, pods: 0, total: 0, best: -Infinity, avg: 0, recs: [] }; by.set(id, a); }
      a.n = r.n; a.c = r.c; // the latest name / colour
      a.stages++; a.total += r.pts; a.best = Math.max(a.best, r.pts);
      if (r.place === 1 && R.rows.length > 1) a.wins++;
      if (r.place <= 3 && R.rows.length > 1) a.pods++;
      a.recs.push({ R, r });
    }
  }
  for (const a of by.values()) a.avg = a.total / Math.max(1, a.stages);
  return [...by.values()];
}

type View = { v: 'table' } | { v: 'player'; id: string } | { v: 'stage'; id: string; rec: number; cmp: string | null };

class Board {
  private el: HTMLElement;
  private view: View = { v: 'table' };
  private stack: View[] = [];
  private sort: 'total' | 'avg' | 'wins' | 'best' = 'total';
  private truck: string | null = null;
  private onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); this.back(); } };

  constructor(private B: StageResult[], private me: string) {
    this.el = document.createElement('div');
    this.el.id = 'lb';
    this.el.innerHTML = `<div class="lbcard"><header><button class="btn ghost round lbBack" aria-label="${L.back}"><span class="lbarrow"></span></button><h2></h2><button class="btn ghost round lbX" aria-label="${L.close}"><span class="xmark"></span></button></header><div class="lbbody"></div></div>`;
    document.body.appendChild(this.el);
    this.el.addEventListener('click', (e) => this.click(e));
    this.el.querySelector('.lbBack')!.addEventListener('click', () => this.back());
    this.el.querySelector('.lbX')!.addEventListener('click', () => this.close());
    addEventListener('keydown', this.onKey);
    requestAnimationFrame(() => this.el.classList.add('show'));
    this.render();
  }

  private go(v: View) { this.stack.push(this.view); this.view = v; this.render(); (this.el.querySelector('.lbbody') as HTMLElement).scrollTop = 0; }
  private back() { const v = this.stack.pop(); if (!v) { this.close(); return; } this.view = v; this.render(); }
  private close() { removeEventListener('keydown', this.onKey); this.el.classList.remove('show'); setTimeout(() => this.el.remove(), 250); }

  private click(e: Event) {
    const t = (e.target as HTMLElement).closest<HTMLElement>('[data-go],[data-sort],[data-truck],[data-cmp]');
    if (!t) return;
    const d = t.dataset;
    if (d.sort) { this.sort = d.sort as Board['sort']; this.render(); return; }
    if (d.truck !== undefined) { this.truck = d.truck === '*' ? null : d.truck; this.render(); return; }
    if (d.cmp !== undefined && this.view.v === 'stage') { this.view = { ...this.view, cmp: d.cmp || null }; this.render(); return; }
    const [kind, a, b] = (d.go ?? '').split('|');
    if (kind === 'player') this.go({ v: 'player', id: a });
    if (kind === 'stage') this.go({ v: 'stage', id: a, rec: +b, cmp: null });
    if (kind === 'focus' && this.view.v === 'stage') { this.view = { ...this.view, id: a, cmp: this.view.id === a ? this.view.cmp : this.view.id }; this.render(); }
  }

  private render() {
    const body = this.el.querySelector('.lbbody') as HTMLElement, h2 = this.el.querySelector('h2') as HTMLElement;
    this.el.querySelector('.lbBack')!.classList.toggle('hide', this.view.v === 'table');
    if (this.view.v === 'table') { h2.innerHTML = `${trophy('#ffd23f')}${L.title}`; body.innerHTML = this.table(); return; }
    const all = aggregate(this.B, null), a = all.find((x) => x.id === (this.view as { id: string }).id);
    if (!a) { this.view = { v: 'table' }; this.render(); return; }
    if (this.view.v === 'player') { h2.innerHTML = `${avatar(a.n, a.c)}${esc(a.n)}`; body.innerHTML = this.player(a); return; }
    const R = this.B.find((x) => x.id === (this.view as { rec: number }).rec);
    if (!R) { this.back(); return; }
    h2.innerHTML = `${L.stage(R.day)} <small>${date(R.at)}</small>`;
    body.innerHTML = this.stage(R, a.id, this.view.cmp);
  }

  // ---------------------------------------------------------------- the table
  private table() {
    if (!this.B.length) return `<div class="lbempty">${trophy('#cfd8e6')}<p>${L.empty}</p></div>`;
    const trucks = [...new Set(this.B.map((R) => R.truck ?? '').filter(Boolean))];
    const rows = aggregate(this.B, this.truck);
    const val = (a: Agg) => (this.sort === 'total' ? a.total : this.sort === 'avg' ? a.avg : this.sort === 'wins' ? a.wins : a.best);
    rows.sort((x, y) => val(y) - val(x) || y.total - x.total || x.n.localeCompare(y.n));
    const chips = (trucks.length > 1 ? `<div class="lbchips">${[['*', L.all], ...trucks.map((t) => [t, t])].map(([v, txt]) => `<button class="lbchip${(this.truck ?? '*') === v ? ' on' : ''}" data-truck="${esc(v)}">${esc(txt)}</button>`).join('')}</div>` : '')
      + `<div class="lbchips sort">${(['total', 'avg', 'wins', 'best'] as const).map((s) => `<button class="lbchip${this.sort === s ? ' on' : ''}" data-sort="${s}">${L.sort[s]}</button>`).join('')}</div>`;
    const C = L.cols;
    const head = `<div class="lbrow head"><span class="pl">#</span><span class="nm">${C.player}</span><span>${C.stages}</span><span>${C.wins}</span><span>${C.avg}</span><span>${C.best}</span><span class="tot">${C.total}</span></div>`;
    const list = rows.map((a, i) => `<button class="lbrow${key(this.me) === a.id ? ' mine' : ''}${i < 3 ? ` top${i + 1}` : ''}" data-go="player|${esc(a.id)}">
      <span class="pl">${medal(i + 1)}</span><span class="nm">${avatar(a.n, a.c)}<b>${esc(a.n)}</b>${key(this.me) === a.id ? `<i class="lbyou">${L.you}</i>` : ''}</span>
      <span>${N(a.stages)}</span><span>${N(a.wins)}</span><span>${N(a.avg)}</span><span>${N(a.best)}</span><span class="tot">${N(a.total)}</span></button>`).join('');
    return chips + `<div class="lbtable">${head}${list}</div>`;
  }

  // ---------------------------------------------------------------- a chef
  private player(a: Agg) {
    const tiles = [[L.sort.total, a.total], [L.cols.stages, a.stages], [L.cols.wins, a.wins], [L.podiums, a.pods], [L.cols.avg, a.avg], [L.cols.best, a.best]] as const;
    const sum: Partial<Record<ScoreKey, number>> = {};
    let cookN = 0, coins = 0, aw = 0;
    for (const { r } of a.recs) {
      for (const k of SCORE_KEYS) if (r.k[k]) sum[k] = (sum[k] ?? 0) + r.k[k]!;
      if (r.m?.cook) cookN++;
      coins += r.mp; aw += r.m?.aw?.length ?? 0;
    }
    const lines = SCORE_KEYS.filter((k) => sum[k]).map((k) => ({ k, n: sum[k]!, p: sum[k]! * SCORE[k] })).sort((x, y) => y.p - x.p);
    const top = Math.max(1, ...lines.map((l) => Math.abs(l.p)));
    const bars = lines.map((l) => `<div class="lbbar${l.p < 0 ? ' neg' : ''}"><span class="lbl">${HE.score.k[l.k]}</span><span class="cnt">${N(l.n)}</span><span class="track"><i style="width:${(Math.abs(l.p) / top * 100).toFixed(1)}%"></i></span><span class="pts">${N(l.p)}</span></div>`).join('');
    const meal = `<div class="lbmeal"><span>${L.mealTitle}</span><span>${HE.score.cook} ${N(cookN)}</span><span>${coinIco}${N(coins)}</span><span>${HE.staff.awardsTitle} ${N(aw)}</span></div>`;
    const stages = [...a.recs].sort((x, y) => y.R.at - x.R.at).map(({ R, r }) => `<button class="lbstage" data-go="stage|${esc(a.id)}|${R.id}">
      ${medal(r.place)}<span class="sd"><b>${L.stage(R.day)}</b><small>${date(R.at)}${R.truck ? ` · ${esc(R.truck)}` : ''}${R.adm ? ` · <em>${L.adm}</em>` : ''}</small></span>
      <span class="of">${L.place(r.place)} <small>${L.of(r.place, R.rows.length)}</small></span><span class="pts">${N(r.pts)}<small>${HE.score.pts}</small></span></button>`).join('');
    return `<div class="lbtiles">${tiles.map(([t, v]) => `<div><small>${t}</small>${N(v)}</div>`).join('')}</div>
      <h3>${L.totalsTitle}</h3><div class="lbbars">${bars || `<p class="lbnone">—</p>`}</div>${meal}
      <h3>${L.stagesTitle}</h3><div class="lbstages">${stages}</div>`;
  }

  // ---------------------------------------------------------------- one stage (+ a comparison)
  private stage(R: StageResult, id: string, cmp: string | null) {
    const A = R.rows.find((r) => key(r.n) === id), Bq = cmp ? R.rows.find((r) => key(r.n) === cmp) : undefined;
    if (!A) return '';
    const T = R.team;
    const team = `<div class="lbteam"><span>${esc(shiftName(R.sh))}${R.truck ? ` · ${esc(R.truck)}` : ''}</span>
      ${(['served', 'lost', 'income', 'tips', 'stars'] as const).map((k) => `<span><small>${L.team[k]}</small>${k === 'income' || k === 'tips' ? `<b dir="ltr">$${T[k]}</b>` : k === 'stars' ? `<b dir="ltr">${T.stars.toFixed(1)}★</b>` : N(T[k])}</span>`).join('')}</div>`;
    const rank = `<div class="lbrank">${R.rows.map((r) => { const k = key(r.n); return `<button class="lbrk${k === id ? ' a' : k === cmp ? ' b' : ''}" data-go="focus|${esc(k)}">${medal(r.place)}${avatar(r.n, r.c)}<b>${esc(r.n)}</b>${r.gone ? `<small>${L.left}</small>` : ''}<span class="pts">${N(r.pts)}</span></button>`; }).join('')}</div>`;
    const others = R.rows.filter((r) => key(r.n) !== id);
    const pick = others.length
      ? `<div class="lbchips cmp"><span>${L.compare}</span>${others.map((r) => `<button class="lbchip${key(r.n) === cmp ? ' on' : ''}" data-cmp="${esc(key(r.n))}">${esc(r.n)}</button>`).join('')}${cmp ? `<button class="lbchip off" data-cmp="">${L.stopCompare}</button>` : ''}</div>`
      : `<p class="lbnone">${L.compareNone}</p>`;
    // the lines: every score count either of them has, then the meal
    const line = (label: string, a: number, b: number | null, w: number, better: 1 | -1 | 0) => {
      const max = Math.max(1, Math.abs(a), Math.abs(b ?? 0));
      const win = b === null || !better || a === b ? '' : (a - b) * better > 0 ? 'a' : 'b';
      const cell = (v: number, side: 'a' | 'b') => `<span class="c ${side}${win === side ? ' win' : ''}${w < 0 ? ' neg' : ''}"><span class="track"><i style="width:${(Math.abs(v) / max * 100).toFixed(1)}%"></i></span>${N(v)}${w ? `<small dir="ltr">${v * w > 0 ? '+' : ''}${Math.round(v * w)}</small>` : ''}</span>`;
      return `<div class="lbcmp${b === null ? ' one' : ''}"><span class="lbl">${label}</span>${cell(a, 'a')}${b === null ? '' : cell(b, 'b')}</div>`;
    };
    const two = !!Bq;
    const ks = SCORE_KEYS.filter((k) => A.k[k] || Bq?.k[k]);
    const shift = ks.map((k) => line(HE.score.k[k], A.k[k] ?? 0, two ? Bq!.k[k] ?? 0 : null, SCORE[k], SCORE[k] > 0 ? 1 : -1)).join('')
      + (A.cash || Bq?.cash ? line(HE.score.cash, A.cash, two ? Bq!.cash : null, 0, 1) : '');
    const mk = MEAL_KEYS.filter((k) => mealVal(A, k) || (Bq && mealVal(Bq, k)));
    const better = (k: MealKey): 1 | -1 | 0 => (k === 'fines' ? -1 : k === 'coins' || k === 'dishes' || k === 'tips' ? 1 : 0);
    const meal = mk.map((k) => line(HE.score.meal[k], mealVal(A, k), two ? mealVal(Bq!, k) : null, 0, better(k))).join('')
      + ((A.m?.aw?.length || Bq?.m?.aw?.length) ? `<div class="lbcmp aw${two ? '' : ' one'}"><span class="lbl">${HE.staff.awardsTitle}</span><span class="c a">${(A.m?.aw ?? []).map((s) => `<i>${HE.staff.award[s]}</i>`).join('')}</span>${two ? `<span class="c b">${(Bq!.m?.aw ?? []).map((s) => `<i>${HE.staff.award[s]}</i>`).join('')}</span>` : ''}</div>` : '');
    const heads = `<div class="lbcmp head${two ? '' : ' one'}"><span class="lbl">${L.what}</span><span class="c a">${avatar(A.n, A.c)}<b>${esc(A.n)}</b></span>${two ? `<span class="c b">${avatar(Bq!.n, Bq!.c)}<b>${esc(Bq!.n)}</b></span>` : ''}</div>`;
    const totals = line(HE.score.shift, A.sp, two ? Bq!.sp : null, 0, 1) + line(HE.score.meal_, A.mp, two ? Bq!.mp : null, 0, 1)
      + line(L.cols.total, A.pts, two ? Bq!.pts : null, 0, 1).replace('lbcmp', 'lbcmp total');
    return `${team}<h3>${L.rankTitle}</h3>${rank}<h3>${L.breakdown}</h3>${pick}
      <div class="lbcmps">${heads}<h4>${L.shiftTitle}</h4>${shift || `<p class="lbnone">—</p>`}${meal ? `<h4>${L.mealTitle}</h4>${meal}` : ''}<h4>${HE.score.pts}</h4>${totals}</div>`;
  }
}

let open: Board | null = null;
/** Opens the leaderboard over the title screen (me = the name typed there: "you"). */
export function openBoard(B: StageResult[], me: string) {
  if (open && document.getElementById('lb')) return;
  open = new Board(B, me);
}
