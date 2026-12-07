// The staff meal's shooting range (user s23): a table of guns on the promenade by the sea wall (pistol, revolver,
// shotgun, uzi), targets on the beach (bottles on a plank, cans on a log, two cardboard customers, a bullseye on a
// hay bale) and a big button that launches a flock of seagulls into the air to shoot. Bottles / cans / cutouts fall
// and stand up again after a moment; the bullseye keeps its holes. Hits pay coins from the pranks' capped pot. A gun
// shot still hits real customers (and the hunting rules apply) and the gulls (shared with sim/gulls.ts).
import { LAUNCHER, RANGE_GUNS, RANGE_TARGETS, type GunKind } from '../data/layout';
import { GULLS, RANGE as R } from '../data/tuning';
import { custShot, gullDown, rifleRay, type RifleHit } from './gulls';
import { ev, staffCoins } from './sim';
import type { Gull, Player, State } from './types';

type V3 = { x: number; y: number; z: number };
const rnd = (a: number, b: number) => a + Math.random() * (b - a);

export const rangeOn = (S: State) => S.phase === 'staff' && S.staff?.sub === 'cook';
export const isGun = (g: string | undefined): g is GunKind => RANGE_GUNS.includes(g as GunKind);

/** The gun station: take that gun, put it back, or swap the one in the hands for it. */
export function useGunTable(S: State, p: Player, g: string) {
  if (!rangeOn(S) || !isGun(g) || p.meal || p.dead) return;
  const h = p.held;
  if (h && h.t !== 'gun') return;
  p.held = h?.t === 'gun' && h.g === g ? null : { t: 'gun', g };
  p.emote = null; p.act = S.time;
}

/** Where on the range a ray from o along d (unit) first meets a target, up to maxT metres. */
function targetRay(S: State, o: V3, d: V3, maxT: number): { i: number; t: number; x: number; y: number; z: number } | null {
  const down = S.range?.down ?? {};
  let best: { i: number; t: number; x: number; y: number; z: number } | null = null;
  RANGE_TARGETS.forEach((tg, i) => {
    if (down[i] !== undefined) return;
    let t: number | null = null;
    if (tg.kind === 'cutout') { // a board facing the shooters (a plane at z, width 2r, 0.15 … 1.75 m)
      if (Math.abs(d.z) < 1e-4) return;
      const tt = (tg.z - o.z) / d.z, x = o.x + d.x * tt, y = o.y + d.y * tt;
      if (tt > 0 && Math.abs(x - tg.x) < tg.r && y > 0.15 && y < 1.75) t = tt;
    } else if (tg.kind === 'bull') { // a round board facing the shooters
      if (Math.abs(d.z) < 1e-4) return;
      const tt = (tg.z - o.z) / d.z, x = o.x + d.x * tt, y = o.y + d.y * tt;
      if (tt > 0 && Math.hypot(x - tg.x, y - tg.y) < tg.r) t = tt;
    } else { // bottles / cans: a sphere
      const ox = o.x - tg.x, oy = o.y - tg.y, oz = o.z - tg.z, b = ox * d.x + oy * d.y + oz * d.z, c = ox * ox + oy * oy + oz * oz - tg.r * tg.r, disc = b * b - c;
      if (disc >= 0) { const tt = -b - Math.sqrt(disc); if (tt > 0) t = tt; }
    }
    if (t !== null && t < maxT && (!best || t < best.t)) best = { i, t, x: o.x + d.x * t, y: o.y + d.y * t, z: o.z + d.z * t };
  });
  return best;
}

/** A gun shot from the eye (o) along the aim: `pellets` rays with a little spread. */
export function gunShoot(S: State, p: Player, o: V3, d: V3) {
  const h = p.held;
  if (h?.t !== 'gun' || !rangeOn(S)) return;
  const G = R.guns[h.g];
  if (p.shotAt !== undefined && S.time - p.shotAt < G.gap * 0.9) return;
  p.shotAt = S.time; p.act = S.time; p.emote = null; p.yaw = Math.atan2(d.x, d.z);
  let custHit = false;
  for (let k = 0; k < G.pellets; k++) {
    // spread: a random tilt off the aim, up to G.spread
    const a = Math.random() * Math.PI * 2, s = G.spread * Math.sqrt(Math.random());
    const ux = Math.abs(d.y) < 0.9 ? { x: 0, y: 1, z: 0 } : { x: 1, y: 0, z: 0 };
    const r1 = norm(cross(d, ux)), r2 = cross(d, r1);
    const dd = norm({ x: d.x + (r1.x * Math.cos(a) + r2.x * Math.sin(a)) * s, y: d.y + (r1.y * Math.cos(a) + r2.y * Math.sin(a)) * s, z: d.z + (r1.z * Math.cos(a) + r2.z * Math.sin(a)) * s });
    const hit: RifleHit = rifleRay(S, o, dd, R.range);
    const far = Math.hypot(hit.x - o.x, hit.y - o.y, hit.z - o.z);
    const tg = targetRay(S, o, dd, far);
    if (tg) { ev(S, { e: 'shot', pid: p.id, ox: o.x, oy: o.y, oz: o.z, x: tg.x, y: tg.y, z: tg.z, hit: 'target', gun: h.g, k }); hitTarget(S, p, tg.i, tg); continue; }
    ev(S, { e: 'shot', pid: p.id, ox: o.x, oy: o.y, oz: o.z, x: hit.x, y: hit.y, z: hit.z, hit: hit.kind, gun: h.g, k });
    if (hit.gull) gullDown(S, hit.gull, dd, p);
    if (hit.cust && !custHit) { custHit = true; custShot(S, p, hit.cust); } // one hit per customer per shot (the shotgun's pellets)
  }
}

function hitTarget(S: State, p: Player, i: number, at: V3) {
  const tg = RANGE_TARGETS[i], rg = (S.range ??= { down: {}, holes: [] });
  let pay = R.pay[tg.kind] ?? 1, ring: number | undefined;
  if (tg.kind === 'bull') {
    const d = Math.hypot(at.x - tg.x, at.y - tg.y);
    ring = d < R.bullRings[2] ? 3 : d < R.bullRings[1] ? 2 : 1;
    pay = R.bullPay[ring - 1];
    rg.holes.push({ x: at.x, y: at.y, z: tg.z - 0.06 });
    if (rg.holes.length > R.holesMax) rg.holes.shift();
  } else rg.down[i] = S.time;
  ev(S, { e: 'target', pid: p.id, i, x: at.x, y: at.y, z: at.z, ring });
  rangePay(S, p, pay);
}

/** Coins for a range hit (not for the cook; the pranks' gap and cap). */
export function rangePay(S: State, p: Player, n: number) {
  const sf = S.staff;
  if (!sf || p.id === sf.cook) return;
  const lg = (sf.log[p.id] ??= { dishes: 0, tips: 0, fines: 0, pranks: 0 });
  lg.range = (lg.range ?? 0) + 1;
  const at = (sf.prankAt ??= {});
  if (S.time - (at[`r:${p.id}`] ?? -99) < 0.5) return; // the uzi can't print money
  at[`r:${p.id}`] = S.time;
  staffCoins(S, p.id, n, 'range');
}

/** The big button: a flock of gulls flung up from the launcher on the sand, arcing over the beach. */
export function launchGulls(S: State, p: Player) {
  if (!rangeOn(S) || p.dead) return;
  const rg = (S.range ??= { down: {}, holes: [] });
  if (rg.launchAt !== undefined && S.time - rg.launchAt < R.launchGap) return;
  rg.launchAt = S.time; p.act = S.time; p.emote = null;
  for (let i = 0; i < R.flock; i++) {
    const side = Math.random() < 0.5 ? -1 : 1, x0 = LAUNCHER.x, z0 = LAUNCHER.z;
    const pth = [x0, 0.9, z0, x0 + side * rnd(0.5, 2), rnd(7, 10), z0 + rnd(0, 2), x0 + side * rnd(6, 9), rnd(9, 12), z0 + rnd(4, 8), x0 + side * rnd(15, 22), rnd(5, 9), z0 + rnd(10, 18)];
    let L = 0; for (let j = 3; j < 12; j += 3) L += Math.hypot(pth[j] - pth[j - 3], pth[j + 1] - pth[j - 2], pth[j + 2] - pth[j - 1]);
    const g: Gull = { id: S.nextId++, ph: 'away', t0: S.time + i * R.flockGap, dur: L * 0.85 / (GULLS.speed * 0.8), p: pth, at: { k: 'pass', i: -1 }, skeet: true };
    (S.gulls ??= []).push(g);
  }
  ev(S, { e: 'launch', pid: p.id });
}

/** Knocked-down targets stand up again. */
export function stepRange(S: State) {
  const rg = S.range;
  if (!rg) return;
  for (const k of Object.keys(rg.down)) if (S.time - rg.down[+k] >= R.respawn) delete rg.down[+k];
}

const cross = (a: V3, b: V3) => ({ x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x });
const norm = (a: V3) => { const l = Math.hypot(a.x, a.y, a.z) || 1; return { x: a.x / l, y: a.y / l, z: a.z / l }; };
