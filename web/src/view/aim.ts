// Aiming at whole things (user s51: "the doors work badly: let the click be anywhere on the whole element instead of
// looking for a point to grab"). The crosshair's ray is tested against the real shapes: a door leaf wherever it has
// swung to, the opening behind it, every carton on a shelf, the shelf boards themselves, cartons put down anywhere.
// So a click anywhere on a shut door opens it, anywhere on the open leaf (or, empty-handed, on an empty bit of the
// inside) shuts it, and a carton in the hands goes to the place on the shelf that's nearest to the crosshair.
import * as THREE from 'three';
import { CAB_BY_ID, CARTON, DOORS, FLOOR, STATIONS, STATION_BY_ID, kitsAt, type Cab, type Door } from '../data/layout';
import { cabAim, cabFits, canReach, prompt, shelfH, stationOn, type Prompt } from '../sim/sim';
import type { Item, Player, State } from '../sim/types';
import type { Cabinet } from './fridges';

export interface Aim {
  id: string; p: Prompt; t: number;
  /** What to outline: a thing standing at x, y (world), z; `put` = the held thing would go there (a see-through block). */
  box?: { x: number; y: number; z: number; w: number; h: number; d: number; yaw: number; put?: boolean };
  /** … or a door's leaf. */
  leaf?: { o: THREE.Object3D; w: number; h: number };
}

/** Distance along the ray (o, d) to a box min…max (−1 = missed; inside it = 0). */
function slabs(o: THREE.Vector3, d: THREE.Vector3, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number) {
  let a = 0, b = 1e9;
  for (const [p, v, lo, hi] of [[o.x, d.x, x0, x1], [o.y, d.y, y0, y1], [o.z, d.z, z0, z1]] as const) {
    if (Math.abs(v) < 1e-9) { if (p < lo || p > hi) return -1; continue; }
    const t0 = (lo - p) / v, t1 = (hi - p) / v;
    a = Math.max(a, Math.min(t0, t1)); b = Math.min(b, Math.max(t0, t1));
  }
  return a <= b ? a : -1;
}
/** … to a box standing at x, y, z (its middle at the bottom), turned by yaw. */
export function rayBox(o: THREE.Vector3, d: THREE.Vector3, x: number, y: number, z: number, w: number, h: number, dp: number, yaw = 0) {
  const c = Math.cos(yaw), s = Math.sin(yaw), rx = o.x - x, rz = o.z - z;
  const lo = new THREE.Vector3(rx * c - rz * s, o.y - y, rx * s + rz * c), ld = new THREE.Vector3(d.x * c - d.z * s, d.y, d.x * s + d.z * c);
  return slabs(lo, ld, -w / 2, 0, -dp / 2, w / 2, h, dp / 2);
}
/** The room a thing takes on a shelf. */
export function sizeOf(it: Item): { w: number; h: number; d: number } {
  if (it.t === 'box') return { ...CARTON };
  return { w: 0.17, h: Math.max(0.05, shelfH(it) ?? 0.1), d: 0.17 };
}
const inv = new THREE.Matrix4(), lo = new THREE.Vector3(), ld = new THREE.Vector3();
function leafHit(cb: Cabinet, o: THREE.Vector3, d: THREE.Vector3) {
  cb.leaf.updateWorldMatrix(true, false);
  inv.copy(cb.leaf.matrixWorld).invert();
  lo.copy(o).applyMatrix4(inv); ld.copy(d).transformDirection(inv);
  return slabs(lo, ld, -cb.w / 2, -0.01, -0.02, cb.w / 2, cb.h, 0.055);
}

/** The door / shelf under the crosshair. `open(id)` = is it (about to be) open, `k(id)` = how far it has swung. */
export function aimDoors(S: State, me: Player, o: THREE.Vector3, d: THREE.Vector3, cabs: Map<string, Cabinet>, open: (id: string) => boolean, k: (id: string) => number): Aim | null {
  let best: Aim | null = null;
  const take = (a: Aim | null) => { if (a && a.t >= 0 && (!best || a.t < best.t)) best = a; };
  for (const st of STATIONS) {
    if (st.kind !== 'door' || !stationOn(S, st) || !canReach(S, me, st)) continue;
    const id = st.arg!, D = DOORS[id], cb = cabs.get(id);
    if (!cb || !cb.w || Math.sign(o.z - D.z) !== (D.side === 'back' ? 1 : -1)) continue; // (only from the aisle)
    const leaf = { o: cb.leaf, w: cb.w, h: cb.h }, tl = leafHit(cb, o, d);
    const tf = d.z ? (D.z - o.z) / d.z : -1, fx = o.x + d.x * tf, fy = o.y + d.y * tf - FLOOR;
    const front = tf > 0 && Math.abs(fx - D.x) <= D.w / 2 && fy >= D.y0 - 0.02 && fy <= D.y1 ? tf : -1;
    const door = (t: number): Aim => ({ id: st.id, p: prompt(S, me.id, st.id) ?? {}, t, leaf });
    if (!open(id)) { const t = tl >= 0 && front >= 0 ? Math.min(tl, front) : Math.max(tl, front); if (t >= 0) take(door(t)); continue; }
    if (tl >= 0 && k(id) > 0.9) take(door(tl)); // (still swinging = not in the way of the next click)
    if (front >= 0 && (best === null || front < (best as Aim).t)) take(inside(S, me, id, D, o, d, front, door));
  }
  return best;
}

/** Past an open door: what's on the shelf there, else the bit of the shelf the ray lands on. */
function inside(S: State, me: Player, door: string, D: Door, o: THREE.Vector3, d: THREE.Vector3, tf: number, shut: (t: number) => Aim): Aim {
  const cab = CAB_BY_ID[door === 'fridge' ? 'cabF' : door] as Cab | undefined, into = D.side === 'back' ? -1 : 1, held = me.held;
  // a thing standing there
  let ti = 1e9, spot = -1, on: Aim['box'];
  cab?.spots.forEach((sp, i) => {
    let y = sp.y;
    for (const it of S.save.cabs?.[cab.id]?.[i] ?? []) {
      const z = sizeOf(it), t = rayBox(o, d, sp.x, FLOOR + y, sp.z, z.w, z.h, z.d);
      if (t >= 0 && t < ti) { ti = t; spot = i; }
      y += z.h;
    }
  });
  if (cab && spot >= 0) { // (a click always takes the top one: that's what is outlined)
    const sp = cab.spots[spot], stack = S.save.cabs![cab.id][spot], z = sizeOf(stack[stack.length - 1]);
    on = { x: sp.x, y: FLOOR + topOf(S, cab, spot) - z.h, z: sp.z, ...z, yaw: 0 };
  }
  // … or where the ray lands: a shelf board, else the back / side wall over one
  const levels = door === 'fridge' ? [0.026, 0.5] : cab ? [...new Set(cab.spots.map((s) => s.y))] : [0.02, 0.45];
  const depth = cab?.d ?? 0.5, x0 = D.x - D.w / 2, x1 = D.x + D.w / 2, zb = D.z + into * (depth - 0.02);
  let tw = d.z * into > 1e-6 ? (zb - o.z) / d.z : 1e9;
  if (Math.abs(d.x) > 1e-6) { const s = ((d.x > 0 ? x1 : x0) - o.x) / d.x; if (s > tf) tw = Math.min(tw, s); }
  let t = tw, level = -1;
  for (let i = levels.length - 1; i >= 0 && level < 0; i--) {
    const ts = d.y < 0 ? (FLOOR + levels[i] - o.y) / d.y : -1;
    if (ts >= tf && ts <= tw) { t = ts; level = i; }
  }
  const x = Math.max(x0, Math.min(x1, o.x + d.x * t)), z = o.z + d.z * t, y = o.y + d.y * t - FLOOR;
  if (level < 0) { level = 0; levels.forEach((ly, i) => { if (y >= ly - 0.01) level = i; }); }

  const put = (cid: string): Aim => { // the held thing goes on that place
    const i = +cid.slice(cid.lastIndexOf('_') + 1), sp = cab!.spots[i];
    return { id: cid, p: prompt(S, me.id, cid) ?? {}, t: spot >= 0 ? ti : t, box: { x: sp.x, y: FLOOR + topOf(S, cab!, i), z: sp.z, ...sizeOf(held!), yaw: 0, put: true } };
  };
  if (cab && spot >= 0) {
    const cid = `${cab.id}_${spot}`, p = prompt(S, me.id, cid) ?? {}, here: Aim = { id: cid, p, t: ti, box: on };
    if (!held) return here;
    if (cabFits(S, cid, held)) return put(cid);
    if (held.t !== 'box' && p.main) return here; // (a piece back into its carton)
    const next = cabAim(S, held, cab.id, cab.spots[spot].shelf, o.x + d.x * ti, o.z + d.z * ti);
    return next ? put(next) : here;
  }
  const kits = kitsAt(door, x, levels[level] + 0.02);
  for (const q of kits) { const p = prompt(S, me.id, q.id); if (p && (p.main || p.alt)) return { id: q.id, p, t }; }
  if (held && shelfH(held) !== undefined && cab) {
    const next = cabAim(S, held, cab.id, kits.length ? 0 : level, x, z);
    return next ? put(next) : { id: `${cab.id}_0`, p: {}, t };
  }
  return held && kits.length ? { id: kits[0].id, p: {}, t } : shut(t); // an empty bit of it: the door shuts
}
/** The top of what stands on a place in a cabinet (over the kitchen floor). */
function topOf(S: State, cab: Cab, i: number) {
  return (S.save.cabs?.[cab.id]?.[i] ?? []).reduce((a, it) => a + sizeOf(it).h, cab.spots[i].y);
}
/** Stations that stand in the aisle itself (not in / on a counter): they can hide a door. */
export const inAisle = (id: string) => { const s = STATION_BY_ID[id]; return !!s && Object.values(DOORS).every((D) => (D.side === 'back' ? s.z > D.z : s.z < D.z)); };

// ------------------------------------------------------------------ the outline of what's aimed at
const M = { solid: null as THREE.MeshBasicMaterial | null, line: null as THREE.MeshBasicMaterial | null, fill: null as THREE.MeshBasicMaterial | null };
/** A yellow wire box around a thing (thin bars: GL lines are a pixel wide), or a see-through block where it would go. */
export class Outline {
  group = new THREE.Group();
  private bars: THREE.Mesh[] = [];
  private fill: THREE.Mesh;
  constructor() {
    M.line ??= new THREE.MeshBasicMaterial({ color: '#ffd23f', transparent: true, opacity: 0.95, depthTest: false, toneMapped: false });
    M.solid ??= new THREE.MeshBasicMaterial({ color: '#ffd23f', toneMapped: false }); // (around a real thing: its own faces hide the far edges)
    M.fill ??= new THREE.MeshBasicMaterial({ color: '#ffd23f', transparent: true, opacity: 0.22, depthWrite: false, toneMapped: false });
    const g = new THREE.BoxGeometry(1, 1, 1);
    for (let i = 0; i < 12; i++) { const b = new THREE.Mesh(g, M.line); b.renderOrder = 11; this.bars.push(b); this.group.add(b); }
    this.fill = new THREE.Mesh(g, M.fill); this.fill.renderOrder = 10; this.group.add(this.fill);
    this.group.matrixAutoUpdate = false; this.group.visible = false;
  }
  hide() { this.group.visible = false; }
  /** Around a w × h × d box standing at the origin of `m` (from z = z0 … z0 + d). */
  show(m: THREE.Matrix4, w: number, h: number, d: number, put: boolean, z0 = -d / 2) {
    this.group.visible = true;
    this.group.matrix.copy(m); this.group.matrixWorldNeedsUpdate = true;
    const k = put ? 0.005 : 0.007, y = h / 2, z = z0 + d / 2;
    let i = 0;
    for (const a of [-1, 1]) for (const b of [-1, 1]) {
      const X = this.bars[i++], Y = this.bars[i++], Z = this.bars[i++];
      X.position.set(0, y + (a * h) / 2, z + (b * d) / 2); X.scale.set(w + k, k, k);
      Y.position.set((a * w) / 2, y, z + (b * d) / 2); Y.scale.set(k, h + k, k);
      Z.position.set((a * w) / 2, y + (b * h) / 2, z); Z.scale.set(k, k, d + k);
    }
    for (const b of this.bars) b.material = put ? M.line! : M.solid!;
    this.fill.visible = put; this.fill.position.set(0, y, z); this.fill.scale.set(w, h, d);
  }
}
