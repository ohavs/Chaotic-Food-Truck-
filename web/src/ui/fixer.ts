// Fixing a wrong burger / pita on its tray (user s35, backlog 26). A wrong dish on a tray gets a red "!" badge;
// F (or a click on the badge with the mouse free) opens it up: the paper opens, the layers lift and spread above the
// tray, each with its name. Red = doesn't belong (more than the recipe has, raw / burnt meat): a click pulls it out
// (sim action `fix`): a topping flies back to its pan, a sauce is gone, a good patty comes into your hand, a bad one
// goes to the trash. Dashed = missing (that is added on a board). No red left → it folds back and wraps itself.
// Only the one who opened it sees it (local); everybody sees the dish change.
import * as THREE from 'three';
import { LAYERS, MENU_BY_ID, SAUCES, type Layer } from '../data/menu';
import { STATION_BY_ID, insideTruck } from '../data/layout';
import { HE } from '../data/strings';
import { canReach, dishFix, isDish, wrongDishes } from '../sim/sim';
import type { Action, Item, Player, SimEvent, State } from '../sim/types';
import { heightOf } from '../view/assets';
import { pitaDisc } from '../view/falafel';
import { layerMesh, trayItemAt } from '../view/items';
import { trash } from '../view/trash';
import type { SfxName } from '../view/sfx';

type Order = Extract<Item, { t: 'order' }>;
type Dish = Extract<Item, { t: 'burger' | 'pita' }>;
type FixEv = Extract<SimEvent, { e: 'fix' }>;

export interface FixHooks {
  send(A: Action): void;
  /** A station's point in the world (the pans, the trash). */
  anchor(id: string): THREE.Vector3;
  /** The 3D object showing pass slot i (the tray / bag), to hide the dish that is open. */
  passObj(i: number): THREE.Object3D | undefined;
  puff(at: THREE.Vector3, color: string, n?: number, size?: number): void;
  sound(name: SfxName, at: THREE.Vector3 | null, vol?: number, pitch?: number): void;
  /** It opened (true: let the mouse go, so the layers can be clicked) / is folding back (false: take the mouse back). */
  opened(on: boolean): void;
}

/** How big the parts get when spread out, the gap between them, how high above the tray the column starts. */
const BIG = 0.95, GAP = 0.042, LIFT = 0.07, TRAY = 0.75;
const OPEN_S = 0.38, CLOSE_S = 0.3;
const PAPER = '#f3e2b8';

interface Part {
  key: string; // identity across rebuilds: bun / top / pita / L<layer index> / G<layer><n>
  kind: 'bun' | 'top' | 'pita' | 'layer' | 'ghost';
  l?: Layer; i: number; // the layer and its index in the dish (layers only)
  red: boolean; why?: 'extra' | 'bad' | 'burnt';
  o: THREE.Object3D; mats: THREE.MeshStandardMaterial[]; h: number;
  yC: number; // where it sits in the closed stack (local, unscaled)
  yE: number; // its spot in the spread column (smoothed towards yT)
  yT: number;
  grow: number; // 0..1: a new part (a ghost that just appeared) grows in
  el: HTMLElement; sx: number; sy: number; ly: number; lh: number;
}
interface Open {
  slot: number; k: number; id: string; go: boolean; tk: number; key: string;
  root: THREE.Group; paper: THREE.Mesh; parts: Part[];
  t: number; mode: 'open' | 'done' | 'close'; away: number;
  fit: number; // < 1: the whole column shrinks so its top stays under the HUD's top bar
  title: HTMLElement; foot: HTMLElement; done?: HTMLElement;
}
interface Flyer { o: THREE.Object3D; from: THREE.Vector3; to: THREE.Vector3; t: number; dur: number; s0: number; spin: number; end?: () => void }

const easeOutBack = (x: number) => { const c = 1.5; return 1 + (c + 1) * Math.pow(x - 1, 3) + c * Math.pow(x - 1, 2); };
const smooth = (x: number) => x * x * (3 - 2 * x);
const el = (cls: string, html = '') => { const e = document.createElement('div'); e.className = cls; e.innerHTML = html; return e; };
const esc = (s: string) => s.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]!);
const name = (l: Layer) => LAYERS[l].he;
const meat = (l?: Layer) => l === 'patty' || l === 'bacon';

export class DishFixer {
  private box: HTMLElement;
  private badges = new Map<string, HTMLElement>();
  private cur: Open | null = null;
  private flyers: Flyer[] = [];
  /** The wrong dish F would open now (in reach, nearest the crosshair / the mouse). */
  private focus: { slot: number; k: number } | null = null;
  private hot: Part | null = null;
  /** The layer index the last `fix` event took out of the open dish (to keep the other parts in place). */
  private removedI: number | null = null;
  private held = false;

  constructor(private scene: THREE.Scene, private hk: FixHooks) {
    this.box = el('', '');
    this.box.id = 'fixv';
    document.getElementById('ui')!.appendChild(this.box);
  }

  get isOpen() { return !!this.cur && this.cur.mode === 'open'; }

  /** F: open the wrong dish in focus, or close the open one. */
  key() {
    if (this.cur) { this.close(); return true; }
    if (!this.focus) return false;
    this.pendingOpen = this.focus;
    return true;
  }
  private pendingOpen: { slot: number; k: number } | null = null;

  /** Close (a quick fold back; the dish stays as it is). */
  close() { this.fold('close'); }
  /** Start folding back (closed, or fixed); the mouse goes back to the game now (inside the key / click that did it). */
  private fold(mode: 'close' | 'done') {
    if (!this.cur || this.cur.mode !== 'open') return;
    this.cur.mode = mode;
    this.hk.opened(false);
  }

  /** A left click while it's open: pull out the red layer under the crosshair / the mouse. true = handled. */
  click(): boolean {
    const c = this.cur, p = this.hot;
    if (!c || c.mode !== 'open' || !p) return false;
    if (!p.red || p.kind !== 'layer') return true; // (a burnt bun: nothing to pull out)
    if (meat(p.l) && p.why !== 'bad' && this.held) { // a good patty needs a free hand
      p.el.classList.remove('shake'); void p.el.offsetWidth; p.el.classList.add('shake');
      this.hk.sound('click', null, 0.5);
      return true;
    }
    this.hk.send({ a: 'fix', slot: c.slot, k: c.k, i: p.i });
    return true;
  }

  /** A layer was pulled out (by anyone): fly it to where it goes, with its sound. */
  onFix(e: FixEv, S: State, eye: THREE.Vector3) {
    const c = this.cur, mine = !!c && c.slot === e.slot && c.k === e.k;
    const part = mine ? c!.parts.find((q) => q.kind === 'layer' && q.i === e.i && q.l === e.l) : undefined;
    const at = part ? part.o.getWorldPosition(new THREE.Vector3()) : this.dishAt(S, e.slot, e.k) ?? new THREE.Vector3();
    const col = LAYERS[e.l].color;
    if (mine) this.removedI = e.i;
    if (e.to === 'poof') { this.hk.puff(at, col, 8, 0.12); this.hk.sound('splat1', at, 0.45, 1.35); }
    else this.hk.sound('whoosh1', at, 0.3, 1.5);
    if (part && c) {
      c.parts = c.parts.filter((q) => q !== part);
      part.el.remove();
      this.scene.attach(part.o);
      const o = part.o, s0 = o.scale.x;
      if (e.to === 'poof') { this.flyers.push({ o, from: at, to: at.clone().add(new THREE.Vector3(0, 0.05, 0)), t: 0, dur: 0.22, s0, spin: 0 }); }
      else {
        const pan = (S.pass[e.slot] as Order | null)?.items?.[e.k]?.t === 'pita' ? `pbin_${e.l}` : `bin_${e.l}`;
        const ok = e.to === 'pan' ? (STATION_BY_ID[pan] ? this.hk.anchor(pan) : at.clone().add(new THREE.Vector3(0, -0.3, 0)))
          : e.to === 'trash' ? this.hk.anchor('trash') : eye.clone().add(new THREE.Vector3(0, -0.35, 0));
        this.flyers.push({ o, from: at, to: ok, t: 0, dur: e.to === 'hand' ? 0.28 : 0.55, s0, spin: e.to === 'trash' ? 9 : 4, end: () => {
          if (e.to === 'pan') { this.hk.puff(ok, col, 4, 0.08); this.hk.sound('thump', ok, 0.3, 1.6); }
          if (e.to === 'trash') { this.hk.puff(ok, '#777777', 5); this.hk.sound('thump', ok, 0.6, 1.1); }
          if (e.to === 'hand') this.hk.sound('thump', null, 0.35, 1.3);
        } });
      }
    } else if (e.to !== 'poof') this.hk.puff(at, col, 4, 0.08); // somebody else's fix: a little puff at the tray
    if (e.ok && mine && c) this.fold('done');
  }

  /** Where dish k on pass slot `slot` sits (its middle), or null. */
  private dishAt(S: State, slot: number, k: number): THREE.Vector3 | null {
    const o = S.pass[slot];
    if (o?.t !== 'order') return null;
    const q = trayItemAt(o.items.length, k, !!o.go), a = this.hk.anchor(`pass${slot}`);
    return a.clone().add(new THREE.Vector3(q.x, 0.002 + q.y + 0.04, q.z));
  }

  /** Every frame: the badges, the open view, the flying layers. ptr = the mouse (null: the crosshair). */
  update(S: State, me: Player | undefined, dt: number, cam: THREE.Camera, ptr: { x: number; y: number } | null, blocked: boolean) {
    const W = innerWidth, H = innerHeight, px = ptr?.x ?? W / 2, py = ptr?.y ?? H / 2;
    this.held = !!me?.held;
    cam.updateMatrixWorld();
    this.flyTick(dt);
    // ---- the badges over wrong dishes (only for chefs in the kitchen)
    const seen = new Set<string>();
    let best: { slot: number; k: number; d: number } | null = null;
    const inside = !!me && insideTruck(me.x, me.z) && !blocked && S.phase !== 'staff';
    if (inside) for (let slot = 0; slot < S.pass.length; slot++) {
      const o = S.pass[slot];
      if (o?.t !== 'order') continue;
      const st = STATION_BY_ID[`pass${slot}`], reach = !!st && canReach(S, me!, st);
      for (const w of wrongDishes(o)) {
        if (this.cur && this.cur.slot === slot && this.cur.k === w.k) continue;
        const at = this.dishAt(S, slot, w.k)!.add(new THREE.Vector3(0, 0.1, 0));
        if (at.distanceTo(cam.position) > 4) continue;
        const q = at.clone().project(cam);
        if (q.z > 1 || Math.abs(q.x) > 1 || Math.abs(q.y) > 1) continue;
        const x = (q.x * 0.5 + 0.5) * W, y = (-q.y * 0.5 + 0.5) * H, id = `${slot}:${w.k}`;
        seen.add(id);
        let b = this.badges.get(id);
        if (!b) {
          b = el('fxBadge', `<b><svg viewBox="-10 -10 20 20" aria-hidden="true"><rect x="-1.9" y="-7.2" width="3.8" height="9.6" rx="1.9"/><circle cx="0" cy="5.6" r="2.1"/></svg></b><span class="kc">F</span>`);
          b.title = HE.fix.badge;
          const at2 = { slot, k: w.k };
        b.onclick = (ev) => { ev.stopPropagation(); this.pendingOpen = at2; };
          this.box.appendChild(b); this.badges.set(id, b);
        }
        b.dataset.slot = String(slot); b.dataset.k = String(w.k);
        b.style.transform = `translate(${x.toFixed(0)}px, ${y.toFixed(0)}px) translate(-50%, -50%)`;
        b.classList.toggle('far', !reach);
        if (reach) { const d = Math.hypot(x - px, y - py); if (!best || d < best.d) best = { slot, k: w.k, d }; }
      }
    }
    for (const [id, b] of this.badges) if (!seen.has(id)) { b.remove(); this.badges.delete(id); }
    this.focus = best ? { slot: best.slot, k: best.k } : null;
    for (const [id, b] of this.badges) b.classList.toggle('focus', !!best && !this.cur && id === `${best.slot}:${best.k}`);
    // ---- open one?
    if (this.pendingOpen) {
      const po = this.pendingOpen; this.pendingOpen = null;
      const st = STATION_BY_ID[`pass${po.slot}`];
      if (me && st && canReach(S, me, st) && !this.cur) this.openView(S, po.slot, po.k);
    }
    if (this.cur) this.tick(S, me, dt, cam, px, py);
  }

  private openView(S: State, slot: number, k: number) {
    const o = S.pass[slot];
    if (o?.t !== 'order') return;
    const w = wrongDishes(o).find((x) => x.k === k);
    if (!w) return;
    const root = new THREE.Group();
    root.position.copy(this.dishAt(S, slot, k)!.add(new THREE.Vector3(0, -0.04, 0)));
    this.scene.add(root);
    const paper = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.07, 0.065, 24, 1, true), new THREE.MeshStandardMaterial({ color: PAPER, side: THREE.DoubleSide, roughness: 0.9, transparent: true }));
    paper.position.y = 0.033 * TRAY; paper.scale.setScalar(TRAY);
    root.add(paper);
    const title = el('fxTitle', `<small>${esc(HE.fix.title)} · ${esc(HE.fix.order(o.tk))}</small><b>${esc(MENU_BY_ID[w.id].he)}</b>`);
    const foot = el('fxFoot');
    this.box.append(title, foot);
    this.cur = { slot, k, id: w.id, go: !!o.go, tk: o.tk, key: '', root, paper, parts: [], t: 0, mode: 'open', away: 0, fit: 1, title, foot };
    this.removedI = null;
    this.sync(o.items[k] as Dish);
    this.hk.sound('paper', root.position, 0.8, 1.15);
    this.hk.opened(true);
  }

  /** (Re)builds the parts for the dish as it is now, keeping the ones that are still there where they are. */
  private sync(it: Dish) {
    const c = this.cur!, want = MENU_BY_ID[c.id].layers!, fix = dishFix(it, want);
    const key = `${it.layers.join()}|${it.t === 'burger' ? `${it.bad?.join() ?? ''}|${it.burnt ?? ''}` : ''}`;
    if (key === c.key) return fix;
    c.key = key;
    const old = new Map(c.parts.map((p) => [p.key, p]));
    const ri = this.removedI; this.removedI = null;
    const oldKey = (i: number) => `L${ri === null || i < ri ? i : i + 1}`; // the same layer before the last pull
    const want2: { key: string; old?: string; kind: Part['kind']; l?: Layer; i: number; red: boolean; why?: Part['why'] }[] = [];
    const toast = it.t === 'burger' && it.toasted;
    if (it.t === 'burger') want2.push({ key: 'bun', kind: 'bun', i: -1, red: fix.burnt, why: fix.burnt ? 'burnt' : undefined });
    else want2.push({ key: 'pita', kind: 'pita', i: -1, red: false });
    it.layers.forEach((l, i) => want2.push({ key: `L${i}`, old: oldKey(i), kind: 'layer', l, i, red: fix.red[i], why: fix.red[i] ? (it.t === 'burger' && it.bad?.includes(i) ? 'bad' : 'extra') : undefined }));
    const seenG = new Map<Layer, number>();
    for (const l of fix.missing) { const n = seenG.get(l) ?? 0; seenG.set(l, n + 1); want2.push({ key: `G${l}${n}`, kind: 'ghost', l, i: -1, red: false }); }
    if (it.t === 'burger') want2.push({ key: 'top', kind: 'top', i: -1, red: fix.burnt, why: fix.burnt ? 'burnt' : undefined });
    const parts: Part[] = [];
    let yC = 0, yE = 0;
    for (const d of want2) {
      let p = old.get(d.old ?? d.key);
      if (p && (p.kind !== d.kind || p.l !== d.l)) p = undefined;
      const fresh = !p;
      if (p) old.delete(d.old ?? d.key);
      else p = this.makePart(d.kind, d.l, toast, it.t === 'burger' ? !!it.burnt : false);
      Object.assign(p, { key: d.key, i: d.i, red: d.red, why: d.why });
      const squash = d.kind === 'bun' || d.kind === 'top' ? 0.85 : d.l === 'lettuce' || d.l === 'onion' ? 0.5 : 0.8;
      p.yC = yC; yC += p.h * (d.kind === 'ghost' ? 0 : squash);
      p.yT = yE; yE += p.h * BIG + GAP;
      if (!c.parts.length) p.grow = 1; // the first build: everything is there already
      if (fresh) p.yE = p.yT;
      this.paint(p);
      parts.push(p);
    }
    for (const p of old.values()) { c.root.remove(p.o); trash(p.o); p.el.remove(); }
    c.parts = parts;
    // the hint under the tray: what to do now
    const red = parts.some((p) => p.red && p.kind === 'layer'), miss = fix.missing.length > 0 || fix.burnt;
    c.foot.innerHTML = `${red ? `<b>${esc(HE.fix.footRed)}</b>` : ''}${miss ? `<span>${esc(HE.fix.footBoard)}</span>` : ''}<small>${HE.fix.keys}</small>`;
    return fix;
  }

  private makePart(kind: Part['kind'], l: Layer | undefined, toast: boolean, burnt: boolean): Part {
    const tc = burnt ? '#2a1a10' : toast ? '#b8742a' : null;
    const mesh = kind === 'bun' ? layerMesh('bunBottom', tc) : kind === 'top' ? layerMesh('bunTop', tc) : kind === 'pita' ? pitaDisc() : layerMesh(l!, null);
    const h = Math.max(0.006, heightOf(mesh));
    const holder = new THREE.Group();
    holder.add(mesh);
    const mats: THREE.MeshStandardMaterial[] = [];
    mesh.traverse((m) => {
      const ms = m as THREE.Mesh;
      if (!ms.isMesh) return;
      const cl = (x: THREE.Material) => { const k = (x as THREE.MeshStandardMaterial).clone(); if (kind === 'ghost') { k.transparent = true; k.opacity = 0.32; k.depthWrite = false; } mats.push(k); return k; };
      ms.material = Array.isArray(ms.material) ? ms.material.map(cl) : cl(ms.material);
      ms.castShadow = false;
    });
    if (kind === 'ghost') { // a dashed ring around the empty spot
      const pts: THREE.Vector3[] = [];
      for (let i = 0; i <= 48; i++) { const a = (i / 48) * Math.PI * 2; pts.push(new THREE.Vector3(Math.cos(a) * 0.07, h / 2, Math.sin(a) * 0.07)); }
      const ring = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineDashedMaterial({ color: '#ffffff', dashSize: 0.012, gapSize: 0.009, transparent: true, opacity: 0.9, depthTest: false }));
      ring.computeLineDistances(); ring.renderOrder = 5;
      holder.add(ring);
    }
    this.cur!.root.add(holder);
    const e = el('fxL');
    e.dataset.full = HE.fix.handsFull;
    e.onclick = (ev) => { ev.stopPropagation(); this.hot = this.cur?.parts.find((q) => q.el === e) ?? null; this.click(); };
    this.box.appendChild(e);
    return { key: '', kind, l, i: -1, red: false, o: holder, mats, h, yC: 0, yE: 0, yT: 0, grow: 0, el: e, sx: 0, sy: 0, ly: 0, lh: 30 };
  }

  /** A part's label + colours for what it is now. */
  private paint(p: Part) {
    const H = HE.fix;
    let t = '', sub = '';
    if (p.kind === 'bun') t = H.bun;
    else if (p.kind === 'top') t = H.topBun;
    else if (p.kind === 'pita') t = H.pita;
    else if (p.kind === 'ghost') { t = H.missing(name(p.l!)); sub = H.missingSub; }
    else t = name(p.l!);
    if (p.red) {
      if (p.why === 'burnt') { t = H.burntBun; sub = H.burntBunSub; }
      else {
        const what = p.why === 'bad' ? (p.l === 'bacon' ? H.badBacon : H.badPatty) : H.extra;
        const how = meat(p.l) ? (p.why === 'bad' ? H.toTrash : H.toHand) : SAUCES.includes(p.l!) ? H.toPoof : H.toPan;
        sub = `${what} · ${how}`;
      }
    }
    p.el.className = `fxL ${p.kind === 'ghost' ? 'ghost' : p.red ? (p.why === 'burnt' ? 'red dead' : 'red') : 'ok'}`;
    p.el.innerHTML = `<b>${esc(t)}</b>${sub ? `<small>${esc(sub)}</small>` : ''}`;
    p.lh = sub ? 44 : 28;
  }

  private tick(S: State, me: Player | undefined, dt: number, cam: THREE.Camera, px: number, py: number) {
    const c = this.cur!, o = S.pass[c.slot];
    const it = o?.t === 'order' ? o.items[c.k] : undefined;
    const wrong = o?.t === 'order' && it && isDish(it) && wrongDishes(o).some((w) => w.k === c.k);
    const st = STATION_BY_ID[`pass${c.slot}`];
    if (c.mode === 'open') {
      if (!it || !isDish(it) || o?.t !== 'order' || o.tk !== c.tk) { this.dispose(); return; } // taken off / served / gone
      if (!wrong) this.fold('done');
      c.away = me && st && canReach(S, me, st) ? 0 : c.away + dt;
      if (c.away > 0.3) this.fold('close');
    }
    if (c.mode === 'open' && isDish(it)) this.sync(it);
    // the open / fold animation
    c.t = c.mode === 'open' ? Math.min(1, c.t + dt / OPEN_S) : Math.max(0, c.t - dt / CLOSE_S);
    const e = c.mode === 'open' ? easeOutBack(c.t) : smooth(c.t);
    c.paper.scale.set(TRAY * (1 + 1.6 * Math.min(1, e)), TRAY * (1 - 0.5 * Math.min(1, e)), TRAY * (1 + 1.6 * Math.min(1, e)));
    (c.paper.material as THREE.MeshStandardMaterial).opacity = Math.max(0, 1 - e * 1.8);
    c.paper.visible = (c.paper.material as THREE.MeshStandardMaterial).opacity > 0.02;
    // hide the wrapped dish on the tray while it's open here
    const obj = this.hk.passObj(c.slot);
    obj?.traverse((m) => { if (m.userData.dishK === c.k) m.visible = c.t <= 0.001 && c.mode !== 'open'; });
    const now = performance.now() / 1000, W = innerWidth, H = innerHeight;
    // fit the column on the screen: its top at least TOP px down (else everything shrinks, down to 45%)
    const TOP = 200, tall = c.parts.reduce((m, p) => Math.max(m, p.yT + p.h * BIG), 0);
    const yb = c.root.localToWorld(new THREE.Vector3(0, LIFT, 0)).project(cam), yt = c.root.localToWorld(new THREE.Vector3(0, LIFT + tall, 0)).project(cam);
    const pb = (-yb.y * 0.5 + 0.5) * H, pt = (-yt.y * 0.5 + 0.5) * H;
    const fitT = pt >= TOP || pb <= pt ? 1 : Math.max(0.45, Math.min(1, (pb - TOP) / (pb - pt)));
    c.fit += (fitT - c.fit) * Math.min(1, dt * 6);
    // hover: the part nearest the pointer (its middle or its label)
    let hot: Part | null = null, hd = 1e9;
    for (const p of c.parts) {
      p.yE += (p.yT - p.yE) * Math.min(1, dt * 12);
      p.grow = Math.min(1, p.grow + dt * 4);
      const s = (TRAY + (BIG * c.fit - TRAY) * Math.min(1, Math.max(0, e))) * (p === this.hot ? 1.14 : 1) * (p.kind === 'ghost' ? p.grow : 1);
      const bob = p.red && c.mode === 'open' ? Math.sin(now * 5 + p.i) * 0.004 : 0;
      p.o.position.y = p.yC * TRAY * (1 - e) + (LIFT + p.yE * c.fit) * e + bob;
      p.o.scale.setScalar(Math.max(0.001, s));
      p.o.rotation.y = c.mode === 'open' ? Math.sin(now * 0.8 + p.i) * 0.15 : 0;
      const glow = p.red ? (p === this.hot ? 0.9 : 0.45 + 0.25 * Math.sin(now * 6)) : p === this.hot ? 0.15 : 0;
      for (const m of p.mats) { m.emissive?.set(p.red ? '#ff2a1a' : '#ffffff'); m.emissiveIntensity = glow * e; }
      const mid = p.o.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0, p.h * s * 0.5, 0)).project(cam);
      p.sx = (mid.x * 0.5 + 0.5) * W; p.sy = (-mid.y * 0.5 + 0.5) * H;
      if (mid.z > 1) p.sy = -999;
      if (c.mode === 'open' && c.t > 0.6 && p.red && p.kind === 'layer') {
        const r = p.el.getBoundingClientRect(), inLabel = px >= r.left - 6 && px <= r.right + 6 && py >= r.top - 4 && py <= r.bottom + 4;
        const d = inLabel ? 0 : Math.hypot((p.sx - px) * 0.7, p.sy - py);
        if (d < 46 && d < hd) { hd = d; hot = p; }
      }
    }
    this.hot = hot;
    // labels: to the left of the column, top to bottom without overlapping
    const vis = c.mode === 'open' && c.t > 0.35;
    const order = [...c.parts].sort((a, b) => a.sy - b.sy);
    let last = -1e9;
    const colX = order.length ? Math.min(...order.map((p) => p.sx)) : W / 2;
    // the column's half width on the screen (a part is ~7.5 cm round), so the labels stand clear of it
    const mid = c.root.getWorldPosition(new THREE.Vector3()), right = new THREE.Vector3(1, 0, 0).applyQuaternion(cam.quaternion);
    const a0 = mid.clone().project(cam), a1 = mid.clone().addScaledVector(right, 0.075 * BIG).project(cam);
    const half = Math.min(160, Math.abs(a1.x - a0.x) * 0.5 * W), lx = colX - half - 22;
    for (const p of order) {
      p.ly = Math.max(p.sy, last + p.lh / 2 + 4);
      last = p.ly + p.lh / 2;
      p.el.style.transform = `translate(${lx.toFixed(0)}px, ${p.ly.toFixed(0)}px) translate(-100%, -50%)`;
      p.el.style.setProperty('--lead', `${(p.ly === p.sy ? 16 : 10).toFixed(0)}px`);
      p.el.classList.toggle('show', vis);
      p.el.classList.toggle('hot', p === hot);
      p.el.classList.toggle('full', meat(p.l) && p.why === 'extra' && this.held);
    }
    // the title over the column (kept under the HUD's top bar), the hint to its right, level with the tray
    const top = order[0], bottom = c.root.position.clone().project(cam), by = (-bottom.y * 0.5 + 0.5) * H;
    if (top) c.title.style.transform = `translate(${top.sx.toFixed(0)}px, ${Math.max(150, top.ly - top.lh / 2 - 10).toFixed(0)}px) translate(-50%, -100%)`;
    c.foot.style.transform = `translate(${(colX + half + 26).toFixed(0)}px, ${Math.min(H - 60, by).toFixed(0)}px) translate(0, -100%)`;
    c.title.classList.toggle('show', vis); c.foot.classList.toggle('show', vis);
    // folded back up: done (a green tick, the paper wraps it) / closed
    if (c.mode !== 'open' && c.t <= 0) {
      if (c.mode === 'done') {
        const at = c.root.position.clone().add(new THREE.Vector3(0, 0.08, 0));
        this.hk.sound('paper', at, 0.9, 1.1); this.hk.sound('badge', at, 0.35);
        const q = at.project(cam), d = el('fxDone', `<i></i><b>${esc(HE.fix.fixed)}</b>`);
        d.style.transform = `translate(${((q.x * 0.5 + 0.5) * W).toFixed(0)}px, ${((-q.y * 0.5 + 0.5) * H).toFixed(0)}px) translate(-50%, -100%)`;
        d.addEventListener('animationend', () => d.remove());
        this.box.appendChild(d); setTimeout(() => d.remove(), 4000);
      }
      this.dispose();
    }
  }

  private flyTick(dt: number) {
    this.flyers = this.flyers.filter((f) => {
      f.t += dt / f.dur;
      const k = Math.min(1, f.t), e = smooth(k);
      f.o.position.lerpVectors(f.from, f.to, e).add(new THREE.Vector3(0, Math.sin(Math.PI * k) * (f.spin ? 0.22 : 0), 0));
      f.o.rotation.y += f.spin * dt; f.o.rotation.z += f.spin * 0.4 * dt;
      f.o.scale.setScalar(Math.max(0.001, f.s0 * (f.spin ? 1 - 0.55 * e : 1 + 0.6 * k) * (f.spin ? 1 : 1 - k)));
      if (k < 1) return true;
      f.end?.();
      this.scene.remove(f.o); trash(f.o);
      return false;
    });
  }

  private dispose() {
    const c = this.cur;
    if (!c) return;
    if (c.mode === 'open') this.hk.opened(false);
    this.hk.passObj(c.slot)?.traverse((m) => { if (m.userData.dishK === c.k) m.visible = true; });
    this.scene.remove(c.root); trash(c.root);
    for (const p of c.parts) p.el.remove();
    c.title.remove(); c.foot.remove();
    this.cur = null; this.hot = null;
  }
}
