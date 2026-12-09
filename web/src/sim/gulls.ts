// Seagulls (backlog 12) and the sniper rifle. From GULLS.level on, gulls fly in from the sea during the shift to food:
// something finished on the pass (they land on the hatch counter) or a customer eating at a table. They peck for a
// few seconds (a warning ring over them), then grab it and fly off: the pass loses the item, the customer storms off
// and writes a review. On the way in some drop a cartoon poop on the promenade (a stain to mop) or on a table
// (dirty). Counter: walk up and shoo it (click), or the sniper rifle (upgrade) from its rack by the back door —
// right mouse = scope, left = shoot. A hit gull tumbles down in a puff of feathers; a hit customer jumps and walks
// off angry. Pure rules over the State like the rest of the sim (the host runs them); a gull's position is a pure
// function of the sim time, so every browser draws the same smooth flight.
import { CUSTOMER_SPOTS as CS, FLOOR, STATION_BY_ID, TRUCK, insideTruck, inRestroom } from '../data/layout';
import { HE } from '../data/strings';
import { GULLS, RANGE, REVENGE as R, TUNING as T } from '../data/tuning';
import { gunShoot, rangePay } from './range';
import { addSpill, badge, dropHeld, ev, gainXp, inBox, inCabin, inOpening, leave, review, shotBoxes, surfaceAt, toast } from './sim';
import type { Customer, Gull, Item, Player, State } from './types';
import { score } from './score';

type V3 = { x: number; y: number; z: number };
/** What a gull takes: finished food (not drinks, not raw things). */
const LOOT: Item['t'][] = ['burger', 'fries', 'pita', 'cone'];
const isLoot = (it: Item | null | undefined) => !!it && LOOT.includes(it.t);
const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;

/** 0 at GULLS.level → 1 at level 14: more and more gulls. */
const gullK = (S: State) => Math.max(0, Math.min(1, (S.save.level - GULLS.level) / (14 - GULLS.level)));
export const gullsOn = (S: State) => S.save.level >= GULLS.level && (S.phase === 'open' || S.phase === 'closing');

// ------------------------------------------------------------------ the flight: pure functions of time
function bez(p: number[], u: number): V3 {
  const a = (1 - u) ** 3, b = 3 * u * (1 - u) ** 2, c = 3 * u * u * (1 - u), d = u ** 3;
  return { x: a * p[0] + b * p[3] + c * p[6] + d * p[9], y: a * p[1] + b * p[4] + c * p[7] + d * p[10], z: a * p[2] + b * p[5] + c * p[8] + d * p[11] };
}
/** Progress along the curve: flying in slows down to land, flying away speeds up from the perch. */
const ease = (ph: Gull['ph'], k: number) => (ph === 'in' ? 0.35 * k + 0.65 * k * (2 - k) : 0.35 * k + 0.65 * k * k);

/** Where gull g is at sim time t (its feet), which way it faces, and whether it is flying / falling. */
export function gullAt(g: Gull, t: number): V3 & { yaw: number; fly: boolean; roll: number } {
  const k = Math.max(0, Math.min(1, (t - g.t0) / Math.max(0.01, g.dur)));
  if (g.ph === 'in' || g.ph === 'away') {
    const u = ease(g.ph, k), q = bez(g.p, u), r = bez(g.p, Math.min(1, u + 0.02)), s = u + 0.02 > 1 ? bez(g.p, u - 0.02) : q;
    const dx = u + 0.02 > 1 ? q.x - s.x : r.x - q.x, dz = u + 0.02 > 1 ? q.z - s.z : r.z - q.z;
    return { ...q, yaw: Math.atan2(dx, dz), fly: g.ph === 'away' || k < 0.97, roll: 0 };
  }
  if (g.ph === 'down') {
    const dt = Math.min(t - g.t0, g.dur), [x, y, z, vx, vy, vz] = g.p;
    return { x: x + vx * dt, y: Math.max(g.p[6], y + vy * dt - 4.9 * dt * dt), z: z + vz * dt, yaw: Math.atan2(vx, vz), fly: false, roll: dt * 11 };
  }
  return { x: g.p[0], y: g.p[1], z: g.p[2], yaw: g.p[3], fly: false, roll: g.ph === 'dead' ? Math.PI / 2 : 0 };
}
/** The middle of its body (for hits and the warning ring). */
export const gullBody = (g: Gull, t: number) => { const q = gullAt(g, t); return { x: q.x, y: q.y + 0.2, z: q.z }; };

const dist3 = (a: V3, b: V3) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
function polyLen(p: number[]) { let L = 0; for (let i = 3; i < 12; i += 3) L += Math.hypot(p[i] - p[i - 3], p[i + 1] - p[i - 2], p[i + 2] - p[i - 1]); return L; }

/** Where a gull stands for target `at` (feet), and the curve in from the sea. */
function perchOf(S: State, at: Gull['at']): V3 & { yaw: number } {
  if (at.k === 'pass') {
    const st = STATION_BY_ID[`pass${at.i}`];
    return { x: st.x + 0.04, y: FLOOR + TRUCK.counterH, z: st.z + 0.15, yaw: Math.PI }; // on the hatch counter, facing the food
  }
  const t = CS.tables[at.i];
  return { x: t.x + 0.22, y: 0.77, z: t.z - 0.82, yaw: -Math.PI / 2 + 0.4 };
}
function pathIn(S: State, at: Gull['at'], to: V3): number[] {
  const s = { x: rnd(-18, 18), y: rnd(8, 11), z: 42 };
  if (at.k === 'pass') return [s.x, s.y, s.z, to.x + rnd(-3, 3), 5, TRUCK.maxZ + 9, to.x, FLOOR + 2.05, TRUCK.maxZ + 1.6, to.x, to.y, to.z];
  return [s.x, s.y, s.z, to.x + rnd(-3, 3), 6, to.z + 8, to.x + 1.1, 1.7, to.z + 0.5, to.x, to.y, to.z];
}
function pathAway(from: V3, inside: boolean): number[] {
  const s = Math.random() < 0.5 ? -1 : 1;
  const p1 = inside ? { x: from.x, y: FLOOR + 1.95, z: TRUCK.maxZ + 0.9 } : { x: from.x, y: from.y + 1.3, z: from.z + 0.3 };
  return [from.x, from.y, from.z, p1.x, p1.y, p1.z, from.x + s * 4, 6, Math.max(from.z, TRUCK.maxZ) + 8, from.x + s * 14, 11, 44];
}

// ------------------------------------------------------------------ targets
/** The pass slot still has something a gull would take. */
function passLoot(S: State, i: number) {
  const it = S.pass[i];
  if (it?.t === 'order') return it.items.some(isLoot);
  return isLoot(it);
}
const eater = (S: State, at: Gull['at']) => (at.k === 'table' ? S.customers.find((c) => c.id === at.c && c.phase === 'eat' && c.spot === at.i) : undefined);
const targetOk = (S: State, at: Gull['at']) => (at.k === 'pass' ? passLoot(S, at.i) : !!eater(S, at));
const sameTarget = (a: Gull['at'], b: Gull['at']) => a.k === b.k && a.i === b.i;

export function pickTarget(S: State): Gull['at'] | null {
  const taken = (S.gulls ?? []).filter((g) => g.ph === 'in' || g.ph === 'perch').map((g) => g.at);
  const free = (at: Gull['at']) => !taken.some((x) => sameTarget(x, at));
  const out: Gull['at'][] = [];
  S.pass.forEach((_, i) => { const at = { k: 'pass' as const, i }; if (passLoot(S, i) && free(at)) out.push(at); });
  for (const c of S.customers) {
    if (c.phase !== 'eat' || c.t < 2 || c.t > 15) continue; // seated, and still eating when it gets there
    const at = { k: 'table' as const, i: c.spot, c: c.id };
    if (free(at)) out.push(at);
  }
  return out.length ? out[Math.floor(Math.random() * out.length)] : null;
}

export function spawnGull(S: State, at: Gull['at']): Gull {
  const to = perchOf(S, at), p = pathIn(S, at, to);
  const g: Gull = { id: S.nextId++, ph: 'in', t0: S.time, dur: polyLen(p) * 0.85 / GULLS.speed, p, at, inside: at.k === 'pass' };
  if (Math.random() < GULLS.poopChance) g.poop = rnd(0.45, 0.85);
  (S.gulls ??= []).push(g);
  return g;
}

function flyAway(S: State, g: Gull, loot: Item | null = null) {
  const q = gullAt(g, S.time);
  g.ph = 'away'; g.t0 = S.time; g.p = pathAway(q, !!g.inside && insideTruck(q.x, q.z)); g.dur = polyLen(g.p) * 0.85 / GULLS.speed; g.loot = loot;
  g.inside = false; delete g.poop;
}

/** The gull grabs the food: off the pass (the last thing put on a tray), or out of a customer's hands. */
function steal(S: State, g: Gull) {
  const q = gullAt(g, S.time);
  let loot: Item | null = null;
  if (g.at.k === 'pass') {
    const it = S.pass[g.at.i];
    if (it?.t === 'order') {
      for (let j = it.items.length - 1; j >= 0; j--) if (isLoot(it.items[j])) { loot = it.items.splice(j, 1)[0]; break; }
    } else if (isLoot(it)) { loot = it; S.pass[g.at.i] = null; }
    if (loot) toast(S, HE.gull.stolePass(HE.gull.loot[loot.t] ?? ''), 'bad');
  } else {
    const c = eater(S, g.at);
    if (c) {
      loot = { t: 'burger', layers: [], toasted: false };
      walkOff(S, c, GULLS.angry, 'gull');
      toast(S, HE.gull.stoleTable, 'bad');
    }
  }
  ev(S, { e: 'gull', what: 'steal', id: g.id, x: q.x, y: q.y, z: q.z, where: g.at.k, loot: loot?.t });
  flyAway(S, g, loot);
}

/** A customer storms off (a gull took their food / they were shot): the table is left a mess, a bad review. */
function walkOff(S: State, c: Customer, stars: number, why: 'gull' | 'shot') {
  if (c.phase === 'eat') { const tb = S.tables[c.spot]; if (tb) tb.dirty = true; }
  c.phase = 'angry'; c.t = 0; c.joint = false;
  const sp = CS.spawns.reduce((a, b) => (Math.hypot(b.x - c.x, b.z - c.z) < Math.hypot(a.x - c.x, a.z - c.z) ? b : a));
  c.tx = sp.x; c.tz = sp.z;
  review(S, stars, why);
  ev(S, { e: 'fx', fx: 'angry' });
}

// ------------------------------------------------------------------ step
export function stepGulls(S: State, dt: number) {
  const on = gullsOn(S);
  if (on) {
    S.gullIn = (S.gullIn ?? rnd(15, 30)) - dt;
    const live = (S.gulls ?? []).filter((g) => g.ph === 'in' || g.ph === 'perch').length, k = gullK(S);
    if (S.gullIn <= 0) {
      const at = live < Math.round(lerp(GULLS.max[0], GULLS.max[1], k)) ? pickTarget(S) : null;
      if (at) { spawnGull(S, at); S.gullIn = lerp(GULLS.every[0], GULLS.every[1], k) * rnd(0.7, 1.3); }
      else S.gullIn = GULLS.retry;
    }
  }
  if (!S.gulls?.length) return;
  for (const g of [...S.gulls]) {
    const end = S.time - g.t0 >= g.dur;
    switch (g.ph) {
      case 'in': {
        if (!on || !targetOk(S, g.at)) { flyAway(S, g); break; } // the food is gone (served / taken back) or the shift ended
        if (g.poop !== undefined && (S.time - g.t0) / g.dur >= g.poop) { poop(S, g); delete g.poop; }
        if (end) {
          const to = perchOf(S, g.at);
          g.ph = 'perch'; g.t0 = S.time; g.dur = GULLS.pecks[g.at.k]; g.p = [to.x, to.y, to.z, to.yaw];
          ev(S, { e: 'gull', what: 'land', id: g.id, x: to.x, y: to.y, z: to.z, where: g.at.k });
        }
        break;
      }
      case 'perch':
        if (!on || !targetOk(S, g.at)) { flyAway(S, g); break; }
        if (end) steal(S, g);
        break;
      case 'away':
        if (end) S.gulls = S.gulls.filter((x) => x !== g);
        break;
      case 'down':
        if (end) {
          const q = gullAt(g, S.time);
          if (g.loot && !insideTruck(q.x, q.z) && countPoop(S) < 14) addSpill(S, q.x, q.z, false, 'food'); // the food it carried: on the ground
          g.ph = 'dead'; g.t0 = S.time; g.dur = GULLS.deadFor; g.p = [q.x, q.y, q.z, q.yaw]; g.loot = null;
        }
        break;
      case 'dead':
        if (end) {
          S.gulls = S.gulls.filter((x) => x !== g);
          ev(S, { e: 'gull', what: 'gone', id: g.id, x: g.p[0], y: g.p[1], z: g.p[2] });
        }
        break;
    }
  }
}
const countPoop = (S: State) => (S.spills ?? []).filter((q) => !q.inside).length;

/** A dropping on the way in: on a table (dirty) or the promenade (a stain to mop). Never inside the truck. */
function poop(S: State, g: Gull) {
  const q = gullAt(g, S.time);
  if (insideTruck(q.x, q.z) || Math.abs(q.x) > 22 || q.z > 21 || q.z < -8) return;
  const ti = CS.tables.findIndex((t) => Math.hypot(t.x - q.x, t.z - 0.75 - q.z) < 0.75);
  if (ti >= 0) { if (S.tables[ti]) S.tables[ti].dirty = true; }
  else {
    if ((S.spills ?? []).filter((s) => s.what === 'poop').length >= GULLS.poopsMax) return;
    addSpill(S, q.x, q.z, false, 'poop');
  }
  ev(S, { e: 'gull', what: 'poop', id: g.id, x: q.x, y: q.y, z: q.z });
}

// ------------------------------------------------------------------ shooing
export const gullOf = (S: State, id: string) => (id[0] === 'G' ? (S.gulls ?? []).find((g) => g.id === +id.slice(1)) : undefined);
/** A perched gull is in reach (from the same side of the truck wall). */
export function canReachGull(S: State, p: Player, g: Gull) {
  if (p.penance || p.dead || g.ph !== 'perch') return false;
  const q = gullAt(g, S.time);
  return insideTruck(p.x, p.z) === !!g.inside && Math.hypot(q.x - p.x, q.z - p.z) <= T.reach + 0.5;
}
export function shoo(S: State, p: Player, g: Gull) {
  if (!canReachGull(S, p, g)) return;
  const q = gullAt(g, S.time);
  p.act = S.time; p.emote = null;
  ev(S, { e: 'gull', what: 'shoo', id: g.id, x: q.x, y: q.y, z: q.z, pid: p.id });
  score(S, p.id, 'gulls');
  flyAway(S, g);
}

// ------------------------------------------------------------------ the rifle
export interface RifleHit { kind: 'gull' | 'cust' | 'wall' | 'ground' | 'none'; x: number; y: number; z: number; gull?: Gull; cust?: Customer }
/** A shot from o along d (unit): the first gull / customer / wall / the ground it meets (the truck's walls stop it,
 *  except through the hatch and the back door). */
export function rifleRay(S: State, o: V3, d: V3, range = GULLS.range): RifleHit {
  const B = shotBoxes(), TR = TRUCK, step = 0.04;
  let inside = insideTruck(o.x, o.z) && o.y > FLOOR && o.y < FLOOR + TR.height;
  const gs = (S.gulls ?? []).filter((g) => g.ph !== 'dead').map((g) => ({ g, b: gullBody(g, S.time) }));
  const cs = S.customers.filter((c) => (c.phase !== 'leave' || Math.hypot(c.tx - c.x, c.tz - c.z) > 0.5) && !inCabin(c) && !inRestroom(c.x, c.z)); // (the restroom's walls stop a bullet)
  for (let t = 0.15; t < range; t += step) {
    const q = { x: o.x + d.x * t, y: o.y + d.y * t, z: o.z + d.z * t };
    for (const { g, b } of gs) if (dist3(q, b) < GULLS.hitR) return { kind: 'gull', ...q, gull: g };
    if (!inside) for (const c of cs) {
      const sit = c.phase === 'eat' && Math.hypot(c.tx - c.x, c.tz - c.z) < 0.1;
      if (Math.hypot(q.x - c.x, q.z - c.z) < 0.27 && q.y > 0.1 && q.y < (sit ? 1.35 : 1.75)) return { kind: 'cust', ...q, cust: c };
    }
    if (inside) {
      if (q.y <= FLOOR) return { kind: 'wall', ...q };
      const sf = surfaceAt(q.x, q.z);
      if (sf !== null && sf > 0 && q.y <= FLOOR + sf) return { kind: 'wall', ...q };
      if (!insideTruck(q.x, q.z) || q.y > FLOOR + TR.height) {
        if (inOpening(q.x, q.y, q.z)) inside = false;
        else return { kind: 'wall', ...q };
      }
    } else {
      if (inBox(B.body, q.x, q.y, q.z)) {
        if (inOpening(q.x, q.y, q.z) && q.y > FLOOR + (q.z > 0 ? TR.hatch.y0 : 0)) { inside = true; continue; }
        return { kind: 'wall', ...q };
      }
      if (inBox(B.cab, q.x, q.y, q.z)) return { kind: 'wall', ...q };
      if (q.y <= 0) return { kind: 'ground', ...q, y: 0 };
    }
  }
  return { kind: 'none', x: o.x + d.x * range, y: o.y + d.y * range, z: o.z + d.z * range };
}

/** Pull the trigger: the shot comes from the shooter's eye (the client's camera; kept near the chef). */
export function shoot(S: State, p: Player, ox: number, oy: number, oz: number, dx: number, dy: number, dz: number) {
  if (p.meal || p.dead || p.gunBan) return;
  if (![ox, oy, oz, dx, dy, dz].every(Number.isFinite)) return;
  const l = Math.hypot(dx, dy, dz);
  if (l < 1e-6) return;
  const eye = { x: p.x, y: (insideTruck(p.x, p.z) ? FLOOR : 0) + 1.55, z: p.z };
  const o = Math.hypot(ox - p.x, oz - p.z) < 8 && Math.abs(oy - eye.y) < 4 ? { x: ox, y: oy, z: oz } : eye; // a third-person camera is a few m back
  const d = { x: dx / l, y: dy / l, z: dz / l };
  if (p.held?.t === 'gun') { gunShoot(S, p, o, d); return; } // the staff meal's shooting range
  if (p.held?.t !== 'rifle' || S.phase === 'staff') return;
  if (p.shotAt !== undefined && S.time - p.shotAt < GULLS.reload) return;
  p.shotAt = S.time; p.act = S.time; p.emote = null; p.yaw = Math.atan2(d.x, d.z);
  const h = rifleRay(S, o, d);
  ev(S, { e: 'shot', pid: p.id, ox: o.x, oy: o.y, oz: o.z, x: h.x, y: h.y, z: h.z, hit: h.kind });
  if (h.gull) gullDown(S, h.gull, d, p);
  if (h.cust) custShot(S, p, h.cust);
}

/** A shot hit customer c: the first one a shift is an accident, after that they shoot back. */
export function custShot(S: State, p: Player, c: Customer) {
  c.hit = S.time;
  p.custHits = (p.custHits ?? 0) + 1;
  const hunt = p.custHits > R.accidents && !c.gun; // not an accident any more: they shoot back
  ev(S, { e: 'custHit', pid: p.id, id: c.id, hunt, warn: p.custHits === R.accidents });
  score(S, p.id, 'custShot');
  if (c.phase === 'eat' || c.phase === 'served') walkOff(S, c, GULLS.custStars, 'shot');
  else if (c.phase === 'arrive' || c.phase === 'queue' || c.phase === 'wait') {
    c.patience = 0;
    leave(S, c, true); // the order is lost too (leave writes the angry review)
  }
  if (hunt) drawGun(S, c, p);
}

// ------------------------------------------------------------------ hunting customers: they shoot back
/** Hit on purpose (not the shift's accident): a flesh wound, then the pistol comes out of the pocket. The customer
 *  stands still facing the chef (keeping the way out for later). */
function drawGun(S: State, c: Customer, p: Player) {
  c.gun = { pid: p.id, t0: S.time, n: 0, tx: c.tx, tz: c.tz };
  c.phase = 'angry'; c.t = 0; c.joint = false;
  c.tx = c.x; c.tz = c.z;
}

/** Where a customer's shot ends on chef p: the chest, or the body on the floor. */
const chestOf = (p: Player) => {
  const y0 = insideTruck(p.x, p.z) ? FLOOR : 0;
  return { x: p.x, y: y0 + (p.dead ? 0.2 : 1.0), z: p.z };
};

/** Customers with a pistol out: turn to the chef, fire on the beat, put it away and walk off. Dead chefs get up
 *  again after REVENGE.deadFor. */
export function stepRevenge(S: State, _dt: number) {
  for (const c of S.customers) {
    const g = c.gun;
    if (!g) continue;
    const p = S.players.find((q) => q.id === g.pid), k = S.time - g.t0;
    c.tx = c.x; c.tz = c.z; c.t = 0; // standing their ground
    if (p) c.yaw = Math.atan2(p.x - c.x, p.z - c.z);
    if (g.n < R.shots.length && k >= R.shots[g.n]) {
      g.n++;
      if (p) {
        const to = chestOf(p);
        ev(S, { e: 'gunshot', id: c.id, pid: p.id, x: c.x + Math.sin(c.yaw) * 0.5, y: 1.05, z: c.z + Math.cos(c.yaw) * 0.5, tx: to.x, ty: to.y, tz: to.z });
        if (!p.dead) kill(S, p, c);
      }
    }
    if (k >= R.holster) { c.tx = g.tx; c.tz = g.tz; delete c.gun; c.t = 0; } // walks off (flipping the bird)
  }
  for (const p of S.players) if (p.dead && S.time - p.dead.t >= R.deadFor) {
    p.dead = null;
    ev(S, { e: 'respawn', pid: p.id });
  }
}

/** The chef drops dead (falls back, away from the shooter) in a pool of blood; the rifle goes back on its rack,
 *  some money is gone and the rifle is off limits for them until the shift ends. */
function kill(S: State, p: Player, c: Customer) {
  dropHeld(S, p);
  p.emote = null; p.giggle = 0; p.act = S.time;
  p.dead = { t: S.time, by: c.id, x: c.x, z: c.z };
  p.gunBan = true;
  const fine = Math.min(R.fine, Math.max(0, Math.floor(S.save.money)));
  S.save.money -= fine;
  // the blood: where the body lands, a little behind the feet (away from the shooter)
  const d = Math.hypot(p.x - c.x, p.z - c.z) || 1, inT = insideTruck(p.x, p.z);
  let bx = p.x + (p.x - c.x) / d * 0.55, bz = p.z + (p.z - c.z) / d * 0.55;
  if (inT !== insideTruck(bx, bz)) { bx = p.x; bz = p.z; }
  addSpill(S, bx, bz, inT, 'blood');
  ev(S, { e: 'killed', pid: p.id, by: c.id, fine });
  score(S, p.id, 'dead');
}

export function gullDown(S: State, g: Gull, d: V3, p: Player) {
  const q = gullAt(g, S.time), inT = insideTruck(q.x, q.z);
  let vx = d.x * 2.2, vz = d.z * 2.2;
  if (inT) { vx *= 0.15; vz *= 0.15; }
  const floor = inT ? FLOOR + (surfaceAt(q.x, q.z) ?? 0) : 0, vy = 2.2;
  // lands when y0 + vy t − 4.9 t² = floor
  const tl = (vy + Math.sqrt(vy * vy + 19.6 * Math.max(0, q.y - floor))) / 9.8;
  // don't fall into the truck from outside
  if (!inT && insideTruck(q.x + vx * tl, q.z + vz * tl)) { vx = 0; vz = 0; }
  ev(S, { e: 'gull', what: 'hit', id: g.id, x: q.x, y: q.y + 0.2, z: q.z, pid: p.id });
  g.ph = 'down'; g.t0 = S.time; g.dur = tl; g.p = [q.x, q.y, q.z, vx, vy, vz, floor]; g.inside = inT; delete g.poop;
  if (g.skeet) { rangePay(S, p, RANGE.pay.gull); return; } // the range's launcher: coins, not the sniper badge
  score(S, p.id, 'gulls');
  const sv = S.save;
  sv.totals.gulls = (sv.totals.gulls ?? 0) + 1;
  gainXp(S, GULLS.xp);
  if (sv.totals.gulls >= GULLS.sniperBadge) badge(S, 'sniper');
}
