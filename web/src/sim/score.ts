// Each chef's own score. The shift counts what every chef did (pure counters in S.pstats, a few bytes per chef), the
// staff meal already counts their coins; when the podium starts both become the stage's ranking (S.result), which
// the summary shows and every browser keeps for the leaderboard.
import { TRUCK } from '../data/layout';
import { PODIUM, SCORE } from '../data/tuning';
import type { PStat, ResRow, ScoreKey, StageResult, State } from './types';

export const SCORE_KEYS = Object.keys(SCORE) as ScoreKey[];

/** Count one more of k for chef pid (only during the shift: prep / open / closing; never for the NPC crew). */
export function score(S: State, pid: string | undefined, k: ScoreKey, n = 1) {
  if (!pid || (S.phase !== 'prep' && S.phase !== 'open' && S.phase !== 'closing')) return;
  const p = S.players.find((q) => q.id === pid);
  if (!p || p.bot) return;
  const ps = ((S.pstats ??= {})[pid] ??= { n: p.name, c: p.color });
  ps[k] = (ps[k] ?? 0) + n;
}
/** Money a chef took at the pass (shown, not scored). */
export function scoreCash(S: State, pid: string, n: number) {
  if (S.phase === 'staff' || S.phase === 'summary') return;
  const p = S.players.find((q) => q.id === pid);
  if (!p || p.bot) return;
  const ps = ((S.pstats ??= {})[pid] ??= { n: p.name, c: p.color });
  ps.cash = (ps.cash ?? 0) + n;
}

/** A chef's points for the shift. */
export function pointsOf(k: { [K in ScoreKey]?: number }) {
  let n = 0;
  for (const key of SCORE_KEYS) n += (k[key] ?? 0) * SCORE[key];
  return n;
}

/** The stage's ranking: every chef who played (also ones who left), best first. Made when the podium starts. */
export function stageResult(S: State, id: number): StageResult {
  const sf = S.staff, ps = S.pstats ?? {}, rows: ResRow[] = [];
  const ids = [...new Set([...S.players.map((p) => p.id), ...Object.keys(ps)])];
  for (const pid of ids) {
    const p = S.players.find((q) => q.id === pid), st: PStat | undefined = ps[pid];
    if (!p && !st) continue;
    const k: ResRow['k'] = {};
    for (const key of SCORE_KEYS) if (st?.[key]) k[key] = st[key];
    const sp = pointsOf(k), lg = sf?.log[pid], coins = sf?.coins[pid] ?? 0;
    const aw = (sf?.awards ?? []).filter((a) => a.pid === pid).map((a) => a.stat);
    const meal = sf && p ? { cook: sf.cook === pid, coins, ...(aw.length ? { aw } : {}), ...(lg ?? {}) } : undefined;
    rows.push({
      pid, n: p?.name ?? st!.n, c: p?.color ?? st!.c, ...(p?.look?.origin ? { o: p.look.origin } : st?.o ? { o: st.o } : {}),
      ...(p?.bot ? { bot: true } : {}), ...(p ? {} : { gone: true }),
      place: 0, pts: sp + coins, sp, mp: coins, k, cash: Math.round(st?.cash ?? 0), ...(meal ? { m: meal } : {}),
    });
  }
  // best first; a tie: more shift points, then the real chef before the NPC crew, then by name
  rows.sort((a, b) => b.pts - a.pts || b.sp - a.sp || Number(!!a.bot) - Number(!!b.bot) || a.n.localeCompare(b.n));
  rows.forEach((r, i) => (r.place = i + 1));
  const sh = S.shift, st = sh.stars;
  return {
    id, at: Date.now(), day: S.save.day, lvl: S.save.level, sh: S.save.shiftType ?? 'evening', ...(S.tname ? { truck: S.tname } : {}), ...(S.admin ? { adm: true } : {}),
    team: { served: sh.served, lost: sh.lost, income: sh.income, tips: sh.tips, stars: st.length ? Math.round((st.reduce((a, b) => a + b, 0) / st.length) * 10) / 10 : 0 },
    rows,
  };
}

/** Who stands where on the podium: the chefs still here (at most 4), in their order (0 = the 1st). */
export const podiumRows = (R: StageResult | null | undefined) => (R?.rows ?? []).filter((r) => !r.gone).slice(0, 4);

/** The podium's middle: in front of the hatch, a step further out than the ending's line-up. */
export const podiumAt = () => ({ hx: (TRUCK.hatch.x0 + TRUCK.hatch.x1) / 2, z0: TRUCK.maxZ + 3.1 });

/** The podium's spot i (0 = the 1st, in the middle; 1 = the 2nd on the camera's left; 2 = the 3rd on its right;
 *  3 = the 4th, on the ground beside them), in front of the hatch, facing the sea (and the camera). hx / z0 = the
 *  podium's middle. */
export function podiumSpot(i: number, hx: number, z0: number) {
  const X = [0, -1.45, 1.45, 3.0], Z = [0, 0.05, 0.05, 0.45];
  return { x: hx + X[i], z: z0 + Z[i], y: PODIUM.heights[i], yaw: i === 3 ? -0.35 : 0 };
}
