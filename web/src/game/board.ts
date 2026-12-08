// The leaderboard's data: every stage (a shift + its staff meal) this browser played to the end, with each chef's
// row. Kept on the device (localStorage, written once per stage) and in the cloud doc saves/{uid} (field `board`,
// merged by stage id), so it follows the Google account. Real chefs only (the NPC crew is left out).
import { SCORE_KEYS } from '../sim/score';
import type { ResRow, StageResult } from '../sim/types';

const KEY = 'cft-board-v1';
export const BOARD_MAX = 120; // stages kept (the oldest go)

const num = (x: unknown, d = 0) => (typeof x === 'number' && Number.isFinite(x) ? x : d);
const str = (x: unknown, n = 24) => (typeof x === 'string' ? x.slice(0, n) : '');

function normRow(x: unknown): ResRow | null {
  const r = (x ?? {}) as Partial<ResRow>;
  if (!str(r.n) || r.bot) return null;
  const k: ResRow['k'] = {};
  for (const key of SCORE_KEYS) { const v = num(r.k?.[key]); if (v) k[key] = v; }
  const m = r.m && typeof r.m === 'object' ? { ...r.m, cook: !!r.m.cook, coins: num(r.m.coins) } : undefined;
  return {
    pid: str(r.pid, 12), n: str(r.n), c: num(r.c), ...(r.o ? { o: str(r.o, 12) } : {}), ...(r.gone ? { gone: true } : {}),
    place: num(r.place, 1), pts: num(r.pts), sp: num(r.sp), mp: num(r.mp), k, cash: num(r.cash), ...(m ? { m } : {}), ...(r.prize ? { prize: num(r.prize) } : {}),
  };
}
function normRec(x: unknown): StageResult | null {
  const R = (x ?? {}) as Partial<StageResult>;
  if (typeof R.id !== 'number' || !Array.isArray(R.rows)) return null;
  const rows = R.rows.map(normRow).filter((r): r is ResRow => !!r);
  if (!rows.length) return null;
  const t = (R.team ?? {}) as Partial<StageResult['team']>;
  return {
    id: R.id, at: num(R.at), day: num(R.day, 1), lvl: num(R.lvl, 1), sh: R.sh === 'morning' || R.sh === 'allday' ? R.sh : 'evening',
    ...(R.truck ? { truck: str(R.truck) } : {}), ...(R.adm ? { adm: true } : {}),
    team: { served: num(t.served), lost: num(t.lost), income: num(t.income), tips: num(t.tips), stars: num(t.stars) }, rows,
  };
}
export function normBoard(x: unknown): StageResult[] {
  return (Array.isArray(x) ? x : []).map(normRec).filter((r): r is StageResult => !!r).sort((a, b) => a.at - b.at).slice(-BOARD_MAX);
}

export function loadBoard(): StageResult[] {
  try { return normBoard(JSON.parse(localStorage.getItem(KEY) ?? '[]')); } catch { return []; }
}
export function writeBoard(B: StageResult[]) { try { localStorage.setItem(KEY, JSON.stringify(B)); } catch { /* private mode */ } }

/** Two lists → one (same stage on both sides: kept once), oldest first, at most BOARD_MAX. */
export function mergeBoard(a: StageResult[], b: StageResult[]): StageResult[] {
  const by = new Map<number, StageResult>();
  for (const r of [...a, ...b]) if (!by.has(r.id)) by.set(r.id, r);
  return [...by.values()].sort((x, y) => x.at - y.at).slice(-BOARD_MAX);
}

/** A stage just ended (the podium's ranking): onto the board (without the NPC crew). */
export function addStage(B: StageResult[], R: StageResult, truck?: string): StageResult[] {
  const rec = normRec({ ...R, truck: R.truck || truck || undefined, rows: R.rows.filter((r) => !r.bot) });
  return rec ? mergeBoard(B, [rec]) : B;
}
