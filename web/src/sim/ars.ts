// Rowdy customers, "ערסים" (user s27; numbers in tuning ARS). From ARS.level a few customers a shift come as an ars:
// he cuts the line, spits sunflower seed shells on the promenade, and as his patience runs down he bangs on the hatch
// and shouts, then throws stuff through the hatch (a flip-flop, a can, an egg) at the chefs, or at a chef who comes
// out to him. Fed fast he tips double; fed very late he throws the food back and pays nothing; gone angry he kicks a
// table on the way out. Calming: any dancing chef in range gives customers patience back (an ars twice as much, and
// he dances along), or walk out and slap him: his head spins round, he lands on his butt, curses, then apologises
// and stays a gentleman. A chef's middle finger makes the customers around angrier (an ars starts throwing).
// Pure rules over the State (the host runs them), like the rest of the sim.
import { CUSTOMER_SPOTS as CS, FLOOR, TRUCK, insideTruck } from '../data/layout';
import { EMOTE_BY_ID } from '../data/emotes';
import { HE } from '../data/strings';
import { ARS, STAFF } from '../data/tuning';
import { addSpill, badge, ev, review, say, toast } from './sim';
import type { Customer, Player, Shot, State, Throwable } from './types';
import { score } from './score';

const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const pick = <X>(a: readonly X[]) => a[Math.floor(Math.random() * a.length)];
const waiting = (c: Customer) => c.phase === 'arrive' || c.phase === 'queue' || c.phase === 'wait';

/** How many ars may come in this shift (by level). */
export function arsCap(S: State) {
  let n = 0;
  for (const [lv, k] of ARS.perShift) if (S.save.level >= lv) n = k;
  return n;
}
/** Called for every new customer: does this one come as an ars? (a few a shift, one at a time, a gap between) */
export function rollArs(S: State): boolean {
  if (S.phase !== 'open' || S.save.level < ARS.level) return false;
  const sh = S.shift;
  if ((sh.ars ?? 0) >= arsCap(S) || sh.served < ARS.afterServed) return false;
  if (sh.arsAt !== undefined && S.time - sh.arsAt < ARS.gap) return false;
  if (S.customers.some((c) => c.ars && waiting(c))) return false;
  return Math.random() < ARS.chance;
}
/** He arrives: cuts in at the front of the line (the people he cut in front of lose some patience). */
export function arsArrive(S: State, c: Customer) {
  S.shift.ars = (S.shift.ars ?? 0) + 1; S.shift.arsAt = S.time;
  c.ars = { st: 0, next: S.time + rnd(...ARS.bangEvery), seeds: 0, seedAt: S.time + ARS.seedsEvery * 0.5, thrown: 0 };
  toast(S, HE.ars.come, 'info');
  ev(S, { e: 'ars', what: 'come', id: c.id, x: c.x, z: c.z });
}
/** The queue order: an ars goes right behind whoever is ordering at the register now (or first). line = sorted
 *  by arrival; returns it with him moved up. The first time he jumps people they lose some patience. */
export function arsLine(S: State, line: Customer[]): Customer[] {
  const a = line.find((c) => c.ars);
  if (!a) return line;
  const rest = line.filter((c) => c !== a);
  const at = rest.length && rest[0].phase === 'queue' && Math.hypot(rest[0].x - CS.register.x, rest[0].z - CS.register.z) < 0.4 ? 1 : 0;
  if (!a.ars!.cut) {
    a.ars!.cut = true;
    if (line.indexOf(a) > at) {
      for (const c of rest.slice(at)) c.patience = Math.max(1, c.patience - c.max * ARS.cutCost);
      say(S, a, pick(HE.ars.cut), 'bad');
      toast(S, HE.ars.cutNote, 'info');
      ev(S, { e: 'ars', what: 'cut', id: a.id, x: a.x, z: a.z });
    }
  }
  rest.splice(at, 0, a);
  return rest;
}

// ------------------------------------------------------------------ every step
export function stepArs(S: State, dt: number) {
  if (S.phase !== 'open' && S.phase !== 'closing') return;
  const dancers = S.players.filter((p) => !p.dead && p.emote && EMOTE_BY_ID[p.emote.id]?.dance && !p.moving);
  const fingers = S.players.filter((p) => !p.dead && p.emote?.id === 'finger' && p.emote.t <= dt + 1e-6);
  for (const c of S.customers) {
    if (!waiting(c)) continue;
    // a chef flipping the bird: everyone in range gets angrier
    for (const p of fingers) {
      if (Math.hypot(p.x - c.x, p.z - c.z) > ARS.calmR) continue;
      c.patience = Math.max(1, c.patience - c.max * ARS.fingerCost);
      if (c.ars && c.ars.st !== 3) {
        c.patience = Math.min(c.patience, c.max * (ARS.throwAt - 0.02));
        c.ars.next = Math.min(c.ars.next, S.time + 0.6);
        say(S, c, HE.ars.fingerArs, 'bad');
        ev(S, { e: 'ars', what: 'finger', id: c.id, pid: p.id, x: c.x, z: c.z });
      } else if (!c.ars && c === S.customers.find((q) => waiting(q) && !q.ars && Math.hypot(p.x - q.x, p.z - q.z) <= ARS.calmR)) toast(S, HE.ars.fingerCust, 'info');
    }
    // a dancing chef in range calms them down (up to a cap each)
    const k = c.patience / c.max;
    if (dancers.length && k < ARS.calmBelow && (c.calmed ?? 0) < c.max * ARS.calmCap && dancers.some((p) => Math.hypot(p.x - c.x, p.z - c.z) <= ARS.calmR)) {
      const add = Math.min(c.max * ARS.calmCap - (c.calmed ?? 0), c.max * ARS.calmRate * (c.ars ? 2 : 1) * dt);
      c.patience = Math.min(c.max, c.patience + add);
      c.calmed = (c.calmed ?? 0) + add;
      if (c.ars && (c.calmAt === undefined || S.time - c.calmAt > 4)) { toast(S, HE.ars.dance, 'good'); ev(S, { e: 'ars', what: 'dance', id: c.id, x: c.x, z: c.z }); }
      c.calmAt = S.time;
    }
    if (c.ars) stepOne(S, c);
  }
}

function stepOne(S: State, c: Customer) {
  const a = c.ars!, k = c.patience / c.max;
  // slapped: on his butt, a curse, then the apology
  if (a.slap !== undefined) {
    const t = S.time - a.slap;
    if (t >= ARS.slapCurse && (a.said ?? 0) < a.slap + ARS.slapCurse) { a.said = S.time; say(S, c, pick(HE.ars.curses), 'bad'); ev(S, { e: 'ars', what: 'curse', id: c.id, x: c.x, z: c.z }); }
    if (t >= ARS.slapDown && (a.said ?? 0) < a.slap + ARS.slapDown) { a.said = S.time; say(S, c, pick(HE.ars.sorry), 'good'); ev(S, { e: 'ars', what: 'sorry', id: c.id, x: c.x, z: c.z }); }
  }
  // seed shells at his feet (outside, now and then)
  if (a.st !== 3 && S.time >= a.seedAt && a.seeds < ARS.seedsMax && c.phase !== 'arrive' && (S.spills?.length ?? 0) < 14) {
    a.seeds++; a.seedAt = S.time + ARS.seedsEvery;
    addSpill(S, c.x + rnd(-0.3, 0.3), c.z + rnd(0.1, 0.45), false, 'seeds');
  }
  if (a.st === 3) return;
  const st = k < ARS.throwAt ? 2 : k < ARS.loudAt ? 1 : 0;
  if (st !== a.st) { a.st = st as 0 | 1 | 2; if (st) a.next = Math.min(a.next, S.time + 0.8); }
  if (!st || S.time < a.next || c.phase === 'arrive') return;
  // dancing along with a chef: no trouble for now
  if (c.calmAt !== undefined && S.time - c.calmAt < 0.5) { a.next = S.time + 1; return; }
  if (st === 2 && a.thrown < ARS.throwMax) {
    a.next = S.time + rnd(...ARS.throwEvery);
    throwFrom(S, c, pick(['flipflop', 'can', 'egg', 'can'] as Throwable[]));
    if (a.thrown === 1 || Math.random() < 0.35) say(S, c, pick(HE.ars.throws), 'bad');
    return;
  }
  a.next = S.time + rnd(...ARS.bangEvery);
  a.bang = S.time;
  ev(S, { e: 'ars', what: 'bang', id: c.id, x: c.x, z: c.z });
  if (Math.random() < 0.5) say(S, c, pick(HE.ars.shouts), 'bad');
}

/** The chef he aims at: the nearest one in range (inside the kitchen or out on the promenade). */
function targetOf(S: State, c: Customer): Player | undefined {
  let best: Player | undefined, bd = ARS.throwRange;
  for (const p of S.players) {
    if (p.dead || p.meal) continue;
    const d = Math.hypot(p.x - c.x, p.z - c.z);
    if (d < bd) { bd = d; best = p; }
  }
  return best;
}
/** A thrown thing from the customer's hand at a chef (or into the kitchen through the hatch): a lob that lands
 *  on the target (give or take), flown by the same shot code as the staff meal's pranks. */
export function throwFrom(S: State, c: Customer, what: Throwable, at?: Player) {
  const p = at ?? targetOf(S, c), T = TRUCK;
  const tx = (p ? p.x : Math.min(T.hatch.x1 - 0.3, Math.max(T.hatch.x0 + 0.3, c.x))) + rnd(-ARS.aimErr, ARS.aimErr);
  const tz = (p ? p.z : T.maxZ - 1.2) + rnd(-ARS.aimErr, ARS.aimErr);
  const ty = (p && insideTruck(p.x, p.z) ? FLOOR : 0) + (p ? 1.35 : FLOOR + 1.1);
  const ox = c.x + Math.sin(c.yaw) * 0.3, oz = c.z + Math.cos(c.yaw) * 0.3, oy = 1.45;
  const d = Math.hypot(tx - ox, tz - oz), tt = d / 9 + 0.22, g = STAFF.gravity;
  const sh: Shot = { id: S.nextId++, what, x: ox, y: oy, z: oz, vx: (tx - ox) / tt, vy: (ty - oy + g * tt * tt / 2) / tt, vz: (tz - oz) / tt, t0: S.time, by: `c${c.id}` };
  (S.shots ??= []).push(sh);
  if (c.ars) c.ars.thrown++;
  c.yaw = Math.atan2(tx - c.x, tz - c.z);
  ev(S, { e: 'ars', what: 'throw', id: c.id, pid: p?.id, x: c.x, z: c.z });
}

// ------------------------------------------------------------------ the slap
export const custOf = (S: State, id: string) => (id[0] === 'C' ? S.customers.find((c) => c.id === +id.slice(1)) : undefined);
/** An ars a chef can walk up to and slap: outside, close, on his feet. */
export function canSlap(p: Player, c: Customer, now?: number) {
  if (now !== undefined && c.ars?.slap !== undefined && now - c.ars.slap < ARS.slapDown) return false; // he's still on the floor
  return !!c.ars && !p.dead && !p.penance && !insideTruck(p.x, p.z) && waiting(c) && c.phase !== 'arrive' && Math.hypot(p.x - c.x, p.z - c.z) <= ARS.slapReach;
}
export function slap(S: State, p: Player, c: Customer) {
  if (!canSlap(p, c, S.time) || p.held) return;
  const a = c.ars!;
  const first = a.slap === undefined;
  a.slap = S.time; a.by = p.id; a.st = 3;
  c.patience = Math.max(c.patience, c.max * ARS.slapPatience);
  p.act = S.time; p.emote = null; p.yaw = Math.atan2(c.x - p.x, c.z - p.z);
  c.yaw = Math.atan2(p.x - c.x, p.z - c.z); // turns to the chef: the slap lands on his face
  ev(S, { e: 'ars', what: 'slap', id: c.id, pid: p.id, x: c.x, z: c.z, k: Math.floor(Math.random() * 3) });
  if (first) score(S, p.id, 'calm');
  if (first) badge(S, 'slap');
}

// ------------------------------------------------------------------ getting the food / leaving
/** He got his food (frac = patience left): what he pays. tipK = the tip ×, refuse = throws it back, pays nothing. */
export function arsServed(S: State, c: Customer, frac: number, food: boolean): { tipK: number; refuse: boolean } {
  const a = c.ars!;
  if (a.st !== 3 && frac < ARS.backAt) {
    if (food) throwFrom(S, c, 'burger');
    say(S, c, pick(HE.ars.back), 'bad');
    toast(S, HE.ars.noPay, 'bad');
    ev(S, { e: 'ars', what: 'back', id: c.id, x: c.x, z: c.z });
    review(S, 0.5, 'ars');
    return { tipK: 0, refuse: true };
  }
  if (frac >= ARS.happyAt || a.st === 3) {
    say(S, c, pick(HE.ars.happy), 'good');
    ev(S, { e: 'ars', what: 'happy', id: c.id, x: c.x, z: c.z });
    return { tipK: ARS.tipK, refuse: false };
  }
  return { tipK: 1, refuse: false };
}
/** Gone without his food: kicks the nearest clean table over on the way (dirty, food on the ground). */
export function arsStormOff(S: State, c: Customer) {
  say(S, c, pick(HE.ars.leave), 'bad');
  const i = CS.tables.map((t, j) => ({ j, d: Math.hypot(t.x - c.x, t.z - c.z) })).filter((q) => !S.tables[q.j]?.dirty && !S.customers.some((o) => o.phase === 'eat' && o.spot === q.j)).sort((u, v) => u.d - v.d)[0]?.j;
  if (i !== undefined && S.tables[i]) {
    S.tables[i].dirty = true;
    const t = CS.tables[i];
    addSpill(S, t.x + rnd(-0.5, 0.5), t.z + rnd(0.3, 0.7), false, 'food');
    toast(S, HE.ars.kick, 'bad');
    ev(S, { e: 'ars', what: 'kick', id: c.id, x: t.x, z: t.z });
  }
}
