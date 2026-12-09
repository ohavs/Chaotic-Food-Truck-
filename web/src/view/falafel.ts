// The falafel corner, designed (no pack has falafel): bumpy fried balls, a soft pita with toasted spots, the
// fillings (hummus, chopped salad, sauces), a round countertop falafel fryer with a spider strainer, the scoop and a
// bowl of green mix, and the wrapped pita. Local space like equip.ts: the cook stands on +z, y = 0 is the counter.
import * as THREE from 'three';
import { pitaPaper } from './wraps';
import { LAYERS, type Layer } from '../data/menu';
import { canvasTex } from './canvas';
import { EM, rbox, sauceLayer } from './equip';

const mat = (c: string, o: Partial<THREE.MeshStandardMaterialParameters> = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.75, ...o });
const shadow = <T extends THREE.Object3D>(o: T) => { o.traverse((c) => { if ((c as THREE.Mesh).isMesh) c.castShadow = c.receiveShadow = true; }); return o; };
function rnd(seed: number) { return () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }; }

// ------------------------------------------------------------ the food
let ballGeo: THREE.BufferGeometry | null = null;
const ballMats = new Map<string, THREE.Material>();
/** Fried falafel: a bumpy, crusty ball. done = 0 (raw green mix) … 1 (golden brown) … 2 (burnt). */
export function falafelBall(r = 0.017, done = 1) {
  if (!ballGeo) {
    const g = new THREE.IcosahedronGeometry(1, 2), p = g.attributes.position, R = rnd(7);
    const seen = new Map<string, number>();
    for (let i = 0; i < p.count; i++) { // same jitter for shared corners, so the crust doesn't crack open
      const k = `${p.getX(i).toFixed(3)},${p.getY(i).toFixed(3)},${p.getZ(i).toFixed(3)}`;
      let j = seen.get(k); if (j === undefined) { j = 0.88 + R() * 0.2; seen.set(k, j); }
      p.setXYZ(i, p.getX(i) * j, p.getY(i) * j * 0.92, p.getZ(i) * j);
    }
    g.computeVertexNormals();
    ballGeo = g;
  }
  const col = done < 1 ? new THREE.Color('#7c9a4a').lerp(new THREE.Color('#a8742e'), done) : new THREE.Color('#8a5520').lerp(new THREE.Color('#2a1a0e'), Math.min(1, done - 1));
  const key = col.getHexString();
  let m = ballMats.get(key);
  if (!m) { m = new THREE.MeshStandardMaterial({ color: col, roughness: 0.92, flatShading: true }); ballMats.set(key, m); }
  const o = new THREE.Mesh(ballGeo, m);
  o.scale.setScalar(r); o.castShadow = true;
  return o;
}

// sabich + shawarma pieces (shared geometry, so pans full of them stay cheap)
const PIECE: Record<string, THREE.BufferGeometry> = {};
const PMAT: Record<string, THREE.Material> = {};
const pm = (k: string, c: string, o: Partial<THREE.MeshStandardMaterialParameters> = {}) => (PMAT[k] ??= mat(c, o));
/** A round slice of fried eggplant: golden flesh, the dark purple skin around it. */
export function eggplantSlice(r = 0.022) {
  const geo = (PIECE.egp ??= new THREE.CylinderGeometry(1, 0.96, 0.28, 18));
  const o = new THREE.Mesh(geo, [pm('egpSkin', '#3b1838', { roughness: 0.4 }), pm('egpTop', '#b8823e', { roughness: 0.6 }), pm('egpTop2', '#9a6a30')]);
  o.scale.set(r, r, r); o.castShadow = true;
  return o;
}
/** A slice of hard-boiled egg: white round, yellow yolk on top. */
export function eggSlice(r = 0.016) {
  const g = new THREE.Group();
  const w = new THREE.Mesh((PIECE.eggW ??= new THREE.CylinderGeometry(1, 1, 0.4, 16)), pm('eggW', '#f8f5ec', { roughness: 0.35 }));
  w.scale.set(r, r, r * 1.25); g.add(w);
  const y = new THREE.Mesh((PIECE.eggY ??= new THREE.CylinderGeometry(1, 1, 0.1, 14)), pm('eggY', '#f2b21c', { roughness: 0.55 }));
  y.scale.set(r * 0.52, r, r * 0.6); y.position.y = r * 0.2; g.add(y);
  return shadow(g);
}
/** A strip of shaved shawarma (q = 0 roasted … 1 charred). */
export function shawarmaStrip(q = 0, R = Math.random) {
  const k = q > 0.5 ? 'shwB' : R() < 0.5 ? 'shwA' : 'shwC';
  const m = pm(k, k === 'shwB' ? '#2c1a0e' : k === 'shwA' ? '#9a5326' : '#7a3c18', { roughness: 0.8 });
  const o = new THREE.Mesh((PIECE.shw ??= new THREE.BoxGeometry(0.03, 0.005, 0.01)), m);
  o.castShadow = true;
  return o;
}

let pitaTex: THREE.Texture | null = null;
const pitaMat = () => new THREE.MeshStandardMaterial({
  color: '#f2d7a2', roughness: 0.85,
  map: (pitaTex ??= canvasTex(256, 256, (c, w, h) => {
    c.fillStyle = '#f4dcaa'; c.fillRect(0, 0, w, h);
    const R = rnd(11);
    for (let i = 0; i < 60; i++) { // toasted blisters
      const x = R() * w, y = R() * h, r = 4 + R() * 16;
      const g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, `rgba(170,105,40,${0.35 + R() * 0.4})`); g.addColorStop(1, 'rgba(170,105,40,0)');
      c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2);
    }
    for (let i = 0; i < 400; i++) { c.fillStyle = `rgba(255,250,235,${R() * 0.25})`; c.fillRect(R() * w, R() * h, 2, 2); } // flour
  })),
});
/** A round pita lying flat (r ≈ 8.5 cm), puffy at the rim. */
export function pitaDisc(r = 0.085) {
  const pts: THREE.Vector2[] = [];
  for (let i = 0; i <= 10; i++) { const a = (i / 10) * Math.PI; pts.push(new THREE.Vector2(r - 0.006 + Math.sin(a) * 0.006, 0.006 - Math.cos(a) * 0.006)); }
  pts.unshift(new THREE.Vector2(0, 0)); pts.push(new THREE.Vector2(0, 0.012));
  const g = new THREE.Group();
  g.add(shadow(new THREE.Mesh(new THREE.LatheGeometry(pts, 32), pitaMat())));
  g.userData.height = 0.012;
  return g;
}
/** A stack of pitas (the pita pile by the board). */
export function pitaStack(n = 5) {
  const g = new THREE.Group();
  for (let i = 0; i < n; i++) { const p = pitaDisc(); p.position.set(Math.sin(i * 2.3) * 0.004, i * 0.011, Math.cos(i * 1.7) * 0.004); p.rotation.y = i; g.add(p); }
  return g;
}

/** A filling as it sits in an open pita (bottom → top). */
export function pitaLayer(l: Layer): THREE.Object3D {
  const g = new THREE.Group(), R = rnd(l.length * 31 + l.charCodeAt(0));
  switch (l) {
    case 'hummus': {
      const s = new THREE.Mesh(new THREE.SphereGeometry(0.05, 20, 8, 0, Math.PI * 2, 0, Math.PI / 2), mat('#dcbf8f', { roughness: 0.55 }));
      s.scale.y = 0.16; g.add(s);
      const oil = new THREE.Mesh(new THREE.CircleGeometry(0.016, 14), mat('#b8b020', { roughness: 0.05, transparent: true, opacity: 0.8 }));
      oil.rotation.x = -Math.PI / 2; oil.position.y = 0.0082; g.add(oil);
      for (let i = 0; i < 6; i++) { const d = new THREE.Mesh(new THREE.SphereGeometry(0.0025, 5, 4), mat('#c0391c')); d.position.set((R() - 0.5) * 0.05, 0.0078, (R() - 0.5) * 0.05); g.add(d); } // paprika
      g.userData.height = 0.008;
      break;
    }
    case 'falafel':
      for (let i = 0; i < 4; i++) { const b = falafelBall(0.017); b.position.set(Math.cos(i * 1.57 + 0.4) * 0.028, 0.014, Math.sin(i * 1.57 + 0.4) * 0.028); b.rotation.set(R() * 6, R() * 6, 0); g.add(b); }
      g.userData.height = 0.02;
      break;
    case 'salad': {
      const cols = ['#e23b2a', '#e23b2a', '#5aa83a', '#7cc04a', '#f2efe6'];
      for (let i = 0; i < 18; i++) {
        const c = new THREE.Mesh(new THREE.BoxGeometry(0.011, 0.009, 0.011), mat(cols[i % cols.length], { roughness: 0.5 }));
        const a = R() * Math.PI * 2, rr = Math.sqrt(R()) * 0.045;
        c.position.set(Math.cos(a) * rr, 0.005 + R() * 0.007, Math.sin(a) * rr); c.rotation.set(R() * 3, R() * 3, R() * 3); g.add(c);
      }
      g.userData.height = 0.012;
      break;
    }
    case 'eggplant':
      for (let i = 0; i < 5; i++) { const e = eggplantSlice(0.02); e.position.set(Math.cos(i * 1.26) * 0.03, 0.004 + (i % 2) * 0.003, Math.sin(i * 1.26) * 0.03); e.rotation.set((R() - 0.5) * 0.4, 0, (R() - 0.5) * 0.4); g.add(e); }
      g.userData.height = 0.01;
      break;
    case 'egg':
      for (let i = 0; i < 4; i++) { const e = eggSlice(0.015); e.position.set(Math.cos(i * 1.57 + 0.7) * 0.026, 0.005, Math.sin(i * 1.57 + 0.7) * 0.026); e.rotation.set((R() - 0.5) * 0.3, 0, (R() - 0.5) * 0.3); g.add(e); }
      g.userData.height = 0.012;
      break;
    case 'shawarma':
      for (let i = 0; i < 16; i++) { const st = shawarmaStrip(0, R); const a = R() * 6.28, rr = Math.sqrt(R()) * 0.045; st.position.set(Math.cos(a) * rr, 0.004 + R() * 0.01, Math.sin(a) * rr); st.rotation.set((R() - 0.5) * 0.8, R() * 6, (R() - 0.5) * 0.8); g.add(st); }
      g.userData.height = 0.014;
      break;
    default: { const s = sauceLayer(LAYERS[l].color); g.add(s); g.userData.height = 0.006; }
  }
  return shadow(g);
}
/** The open pita on the board, filled in order. */
export function pitaOpen(layers: Layer[]) {
  const g = new THREE.Group(), base = pitaDisc();
  g.add(base);
  let y = 0.011;
  for (const l of layers) { const o = pitaLayer(l); o.position.y = y; g.add(o); y += (o.userData.height as number) * 0.7; }
  return g;
}
/** A wrapped pita: the pocket standing in a paper cone, the filling peeking out on top. */
export function pitaWrapped(layers: Layer[], name: string | null = null) {
  const g = new THREE.Group();
  // the pocket: half a pita, folded (a flattened half-cylinder), standing on its round edge
  const pocket = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.05, 24, 1, false, -Math.PI / 2, Math.PI), pitaMat());
  pocket.rotation.x = Math.PI / 2; pocket.rotation.z = Math.PI; pocket.scale.set(1, 1, 1);
  pocket.position.y = 0.0; g.add(pocket);
  // the filling on top of the opening
  const R = rnd(5);
  if (layers.includes('falafel')) for (let i = 0; i < 3; i++) { const b = falafelBall(0.016); b.position.set(-0.035 + i * 0.035, 0.004 + R() * 0.006, (R() - 0.5) * 0.01); g.add(b); }
  if (layers.includes('shawarma')) for (let i = 0; i < 9; i++) { const st = shawarmaStrip(0, R); st.position.set((R() - 0.5) * 0.09, 0.008 + R() * 0.008, (R() - 0.5) * 0.02); st.rotation.set(R() * 0.8, R() * 6, R() * 0.8); g.add(st); }
  if (layers.includes('eggplant')) for (let i = 0; i < 2; i++) { const e = eggplantSlice(0.019); e.position.set(-0.03 + i * 0.05, 0.012, 0); e.rotation.x = Math.PI / 2 - 0.3; g.add(e); }
  if (layers.includes('egg')) { const e = eggSlice(0.014); e.position.set(0.005, 0.018, 0.004); e.rotation.x = Math.PI / 2 - 0.4; g.add(e); }
  if (layers.includes('salad')) for (let i = 0; i < 8; i++) { const c = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.009, 0.01), mat(['#e23b2a', '#5aa83a', '#7cc04a'][i % 3])); c.position.set((R() - 0.5) * 0.09, 0.012 + R() * 0.006, (R() - 0.5) * 0.02); c.rotation.set(R() * 3, R() * 3, 0); g.add(c); }
  const sauce = layers.find((l) => l === 'amba' || l === 'schug') ?? (layers.includes('tahini') ? 'tahini' : null);
  if (sauce) { const s = sauceLayer(LAYERS[sauce].color); s.position.y = 0.016; s.scale.set(0.9, 1, 0.5); g.add(s); }
  // the paper around the lower part, with the dish's sticker (wraps.ts)
  const paper = pitaPaper(name); paper.position.y = -0.04; g.add(paper);
  const wrap = new THREE.Group(); wrap.add(g); g.position.y = 0.075; wrap.userData.height = 0.12;
  return shadow(wrap);
}
/** The falafel fryer's spider strainer, carried (user s40): n portions of balls in it (0 = empty, it goes back on the
 *  fryer's rim). The handle points back at the one holding it (−z). */
export function ballsStrainer(n: number, burnt: boolean) {
  const g = new THREE.Group(), s = new THREE.Group(), E = EM();
  const bowl = new THREE.Mesh(new THREE.SphereGeometry(0.075, 18, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), E.wire);
  bowl.position.y = 0.065; s.add(bowl);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.004, 6, 24), E.chrome); ring.rotation.x = Math.PI / 2; ring.position.y = 0.065; s.add(ring);
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.22, 8), E.chrome);
  handle.rotation.z = Math.PI / 2 - 0.25; handle.position.set(0.18, 0.095, 0); s.add(handle);
  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.09, 10), mat('#5a3a1e')); grip.rotation.z = Math.PI / 2 - 0.25; grip.position.set(0.28, 0.12, 0); s.add(grip);
  const R = rnd(3);
  for (let i = 0; i < n * 4; i++) { const b = falafelBall(0.017, burnt ? 2 : 1); const a = R() * 6.28, rr = R() * 0.045; b.position.set(Math.cos(a) * rr, 0.022 + R() * 0.012 + Math.floor(i / 7) * 0.016, Math.sin(a) * rr); s.add(b); }
  s.rotation.y = Math.PI / 2; s.position.z = 0.05; g.add(s); // handle (+x) → −z, towards the holder
  g.userData.height = 0.1;
  return shadow(g);
}

// ------------------------------------------------------------ pans (what fills each pan in the corner's rack)
/** Pieces for a filling pan (w × d), shown by stock. Sauces: squeeze bottles tinted to the sauce. */
export function pitaPanFill(l: Layer, w: number, d: number): THREE.Object3D[] {
  const R = rnd(l.length * 13 + 5), out: THREE.Object3D[] = [];
  const sq = (o: THREE.Object3D) => { out.push(o); return o; };
  if (l === 'tahini' || l === 'amba' || l === 'schug') {
    for (let i = 0; i < 3; i++) { const b = squeezeBottle(LAYERS[l].color); b.position.set(0, 0.01, (i - 1) * (d / 3.3)); b.rotation.y = R() * 6; sq(b); }
    return out;
  }
  if (l === 'hummus') { // overlapping scoops filling the pan, olive oil + paprika on each
    const hm = mat('#dcbf8f', { roughness: 0.55 }), oilM = mat('#b8b020', { roughness: 0.05, transparent: true, opacity: 0.75 }), pap = mat('#c0391c');
    for (let i = 0; i < 5; i++) {
      const sc = new THREE.Group(), r = w / 2 - 0.006;
      const dome = new THREE.Mesh(new THREE.SphereGeometry(r, 18, 8, 0, Math.PI * 2, 0, Math.PI / 2), hm); dome.scale.y = 0.45; sc.add(dome);
      const oil = new THREE.Mesh(new THREE.CircleGeometry(r * 0.35, 12), oilM); oil.rotation.x = -Math.PI / 2; oil.position.y = r * 0.45 + 0.0008; sc.add(oil);
      for (let k = 0; k < 4; k++) { const dd = new THREE.Mesh(new THREE.SphereGeometry(0.0028, 5, 4), pap); dd.position.set((R() - 0.5) * r, r * 0.43, (R() - 0.5) * r); sc.add(dd); }
      sc.position.set(0, 0.03, -d / 2 + r * 0.8 + (i / 4) * (d - r * 1.6)); sq(sc);
    }
    return out.map(shadow);
  }
  if (l === 'eggplant' || l === 'egg' || l === 'shawarma') {
    const n = l === 'shawarma' ? 9 : 10;
    for (let k = 0; k < n; k++) {
      const grp = new THREE.Group();
      if (l === 'shawarma') for (let i = 0; i < 7; i++) { const st = shawarmaStrip(0, R); st.position.set((R() - 0.5) * 0.05, R() * 0.012, (R() - 0.5) * 0.05); st.rotation.set((R() - 0.5), R() * 6, (R() - 0.5)); grp.add(st); }
      else if (l === 'eggplant') for (let i = 0; i < 2; i++) { const e = eggplantSlice(0.02); e.position.set((R() - 0.5) * 0.03, i * 0.008, (R() - 0.5) * 0.02); e.rotation.set((R() - 0.5) * 0.6, 0, (R() - 0.5) * 0.6); grp.add(e); }
      else for (let i = 0; i < 2; i++) { const e = eggSlice(0.015); e.position.set((R() - 0.5) * 0.03, i * 0.008, (R() - 0.5) * 0.02); e.rotation.set((R() - 0.5) * 0.5, 0, (R() - 0.5) * 0.5); grp.add(e); }
      grp.position.set((R() - 0.5) * (w - 0.06), 0.015 + (k / n) * 0.022, -d / 2 + 0.035 + (k / (n - 1)) * (d - 0.07)); sq(grp);
    }
    return out;
  }
  if (l === 'falafel') {
    for (let i = 0; i < 18; i++) { const b = falafelBall(0.017); b.position.set((R() - 0.5) * (w - 0.05), 0.02 + (i / 18) * 0.03, (R() - 0.5) * (d - 0.05)); b.rotation.set(R() * 6, R() * 6, 0); sq(b); }
    return out;
  }
  // salad: a heap of cubes in groups (each group = some stock)
  const cols = ['#e23b2a', '#5aa83a', '#7cc04a', '#f2efe6', '#e23b2a'];
  for (let k = 0; k < 8; k++) {
    const grp = new THREE.Group();
    for (let i = 0; i < 7; i++) { const c = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.012, 0.014), mat(cols[(i + k) % cols.length], { roughness: 0.5 })); c.position.set((R() - 0.5) * 0.04, R() * 0.01, (R() - 0.5) * 0.04); c.rotation.set(R() * 3, R() * 3, R() * 3); grp.add(c); }
    grp.position.set((R() - 0.5) * (w - 0.06), 0.015 + (k / 8) * 0.025, -d / 2 + 0.04 + (k / 7) * (d - 0.08)); sq(grp);
  }
  return out.map(shadow);
}

/** A squeeze bottle of sauce (tahini / amba / schug): coloured body, white cap with a red tip. */
export function squeezeBottle(col: string) {
  const g = new THREE.Group();
  const pts = [new THREE.Vector2(0, 0), new THREE.Vector2(0.022, 0), new THREE.Vector2(0.025, 0.01), new THREE.Vector2(0.025, 0.1), new THREE.Vector2(0.02, 0.115), new THREE.Vector2(0.012, 0.122), new THREE.Vector2(0, 0.122)];
  g.add(new THREE.Mesh(new THREE.LatheGeometry(pts, 20), mat(col, { roughness: 0.3 })));
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.014, 0.035, 14), mat('#f4f4f0', { roughness: 0.35 })); cap.position.y = 0.14; g.add(cap);
  const tip = new THREE.Mesh(new THREE.SphereGeometry(0.0045, 8, 6), mat('#d8322a')); tip.position.y = 0.159; g.add(tip);
  const lab = new THREE.Mesh(new THREE.CylinderGeometry(0.0255, 0.0255, 0.045, 20, 1, true), mat('#fffaf0', { roughness: 0.6 })); lab.position.y = 0.055; g.add(lab);
  return shadow(g);
}

// ------------------------------------------------------------ the round falafel fryer
export interface FalafelFryerView { group: THREE.Group; balls: THREE.Group; setBalls: (n: number, done: number) => void; oil: THREE.Mesh; spider: THREE.Group }
/** A round countertop fryer (steel pot on a base, temperature knob, red pilot light), a spider strainer hanging on
 *  the rim, the falafel scoop and a bowl of green mix beside it. */
export function falafelFryer(): FalafelFryerView {
  const g = new THREE.Group(), E = EM();
  const R0 = 0.17, H = 0.2;
  rbox(0.42, 0.05, 0.4, 0.012, E.steelDark, 0, 0, 0, g); // base
  const pot = new THREE.Mesh(new THREE.CylinderGeometry(R0, R0 * 0.94, H, 32, 1, true), E.steel); pot.position.y = 0.05 + H / 2; g.add(shadow(pot));
  const inner = new THREE.Mesh(new THREE.CylinderGeometry(R0 - 0.008, R0 * 0.94 - 0.008, H, 32, 1, true), E.steelDark); inner.material = E.steelDark.clone(); (inner.material as THREE.MeshStandardMaterial).side = THREE.BackSide; inner.position.y = pot.position.y; g.add(inner);
  const lip = new THREE.Mesh(new THREE.TorusGeometry(R0, 0.009, 8, 40), E.chrome); lip.rotation.x = Math.PI / 2; lip.position.y = 0.05 + H; g.add(lip);
  const oil = new THREE.Mesh(new THREE.CircleGeometry(R0 - 0.01, 32), E.oil); oil.rotation.x = -Math.PI / 2; oil.position.y = 0.05 + H - 0.04; g.add(oil);
  // control panel on the front of the base: knob + pilot light
  const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.018, 16), E.black); knob.rotation.x = Math.PI / 2; knob.position.set(-0.08, 0.026, 0.205); g.add(knob);
  const pilot = new THREE.Mesh(new THREE.SphereGeometry(0.008, 10, 8), E.glow); pilot.position.set(0.08, 0.026, 0.202); g.add(pilot);
  // balls frying (shown while cooking)
  const balls = new THREE.Group(); balls.position.y = oil.position.y; g.add(balls);
  const R = rnd(9), ballObjs: THREE.Mesh[] = [];
  let shownDone = -1;
  const setBalls = (n: number, done: number) => {
    balls.visible = n > 0;
    if (!n) return;
    const q = Math.round(done * 10) / 10;
    if (q === shownDone && ballObjs.length) return;
    shownDone = q;
    for (const b of ballObjs) balls.remove(b);
    ballObjs.length = 0;
    for (let i = 0; i < 12; i++) { const b = falafelBall(0.017, q); const a = R() * 6.28, rr = 0.03 + R() * 0.1; b.position.set(Math.cos(a) * rr, 0.004, Math.sin(a) * rr); b.userData.ph = R() * 6; balls.add(b); ballObjs.push(b); }
  };
  // the spider (wire strainer) hanging on the back rim
  const spider = new THREE.Group();
  const web = new THREE.Mesh(new THREE.SphereGeometry(0.065, 16, 6, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), E.wire); spider.add(web);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.065, 0.004, 6, 24), E.chrome); ring.rotation.x = Math.PI / 2; spider.add(ring);
  const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.22, 8), E.chrome); stick.position.set(0, 0.11, -0.065); stick.rotation.x = -0.25; spider.add(stick);
  spider.position.set(0.05, 0.05 + H + 0.02, -R0 - 0.02); spider.rotation.x = -1.2; g.add(shadow(spider));
  // falafel scoop + a bowl of green mix beside the fryer
  const bowl = new THREE.Mesh(new THREE.SphereGeometry(0.07, 20, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), mat('#e9e5dc', { side: THREE.DoubleSide, roughness: 0.4 }));
  bowl.position.set(-0.29, 0.07, 0.02); g.add(shadow(bowl));
  const mix = new THREE.Mesh(new THREE.CircleGeometry(0.062, 20), mat('#7c9a4a', { roughness: 0.95 })); mix.rotation.x = -Math.PI / 2; mix.position.set(-0.29, 0.055, 0.02); g.add(mix);
  const sc = new THREE.Group();
  const cup = new THREE.Mesh(new THREE.SphereGeometry(0.018, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), E.chrome); cup.rotation.x = Math.PI; sc.add(cup);
  const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.12, 6), E.chrome); arm.rotation.z = Math.PI / 2; arm.position.x = 0.07; sc.add(arm);
  sc.position.set(-0.3, 0.085, 0.05); sc.rotation.y = 0.6; sc.rotation.z = -0.25; g.add(sc);
  return { group: g, balls, setBalls, oil, spider };
}

// ------------------------------------------------------------ the shawarma spit
/** The spit's steel pan (user s40): sits on the spit's base, shaved into, carried to the shawarma pan with n portions
 *  (0 = empty, it goes back on the spit). */
export function shavedTray(n: number, burnt: boolean) {
  const g = new THREE.Group(), E = EM(), R = rnd(17);
  rbox(0.2, 0.025, 0.13, 0.006, E.steel, 0, 0, 0, g);
  for (let i = 0; i < (n ? 6 + n * 5 : 0); i++) { const st = shawarmaStrip(burnt ? 1 : 0, R); st.position.set((R() - 0.5) * 0.15, 0.03 + R() * 0.015, (R() - 0.5) * 0.09); st.rotation.set((R() - 0.5), R() * 6, (R() - 0.5)); g.add(st); }
  return shadow(g);
}
let spitTex: THREE.Texture | null = null;
export interface SpitView { group: THREE.Group; cone: THREE.Mesh; meatMat: THREE.MeshStandardMaterial; heat: THREE.MeshStandardMaterial; pan: THREE.Object3D; set: (frac: number, done: number) => void }
/** A vertical shawarma spit: steel base with a drip tray, a gas burner wall glowing orange behind the meat, the cone
 *  of stacked meat on a vertical skewer (turns slowly; shrinks as it's shaved), a cap on top and the long knife.
 *  The cook stands on +z (the burner is at -z). */
export function shawarmaSpit(): SpitView {
  const g = new THREE.Group(), E = EM();
  rbox(0.4, 0.05, 0.36, 0.012, E.steelDark, 0, 0, 0, g); // base
  rbox(0.3, 0.015, 0.26, 0.004, E.steel, 0, 0.05, 0.01, g); // drip tray
  const grease = new THREE.Mesh(new THREE.PlaneGeometry(0.26, 0.2), mat('#7a4a1a', { roughness: 0.1, metalness: 0.2 })); grease.rotation.x = -Math.PI / 2; grease.position.set(0, 0.066, 0.01); g.add(grease);
  // the burner wall: steel frame, a glowing ceramic grid facing the meat
  rbox(0.34, 0.5, 0.05, 0.01, E.steel, 0, 0.05, -0.16, g);
  const heat = new THREE.MeshStandardMaterial({ color: '#ff7a2a', emissive: '#ff5a10', emissiveIntensity: 1.4, roughness: 0.6 });
  const grid = new THREE.Mesh(new THREE.PlaneGeometry(0.26, 0.4), heat); grid.position.set(0, 0.3, -0.133); g.add(grid);
  for (let i = 1; i < 6; i++) { const bar = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.004, 0.004), E.steelDark); bar.position.set(0, 0.1 + i * 0.066, -0.131); g.add(bar); }
  // the skewer + the meat
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.62, 8), E.chrome); rod.position.set(0, 0.36, 0.02); g.add(rod);
  const pts: THREE.Vector2[] = [];
  const H = 0.38;
  for (let i = 0; i <= 12; i++) { const y = (i / 12) * H; pts.push(new THREE.Vector2(0.055 + 0.055 * (i / 12) ** 1.3 + Math.sin(i * 2.1) * 0.004, y)); }
  pts.unshift(new THREE.Vector2(0, 0)); pts.push(new THREE.Vector2(0, H));
  const meatMat = new THREE.MeshStandardMaterial({
    color: '#ffffff', roughness: 0.75,
    map: (spitTex ??= canvasTex(256, 256, (c, w, h) => {
      c.fillStyle = '#a65a2c'; c.fillRect(0, 0, w, h);
      const R = rnd(21);
      for (let y = 0; y < h; y += 3) { c.fillStyle = `rgba(${90 + R() * 80},${40 + R() * 30},${15 + R() * 15},0.55)`; c.fillRect(0, y, w, 1 + R() * 2); } // stacked slices
      for (let i = 0; i < 160; i++) { const x = R() * w, y = R() * h, r = 1 + R() * 3; c.fillStyle = `rgba(50,24,8,${0.25 + R() * 0.35})`; c.fillRect(x, y, r * 6 + R() * 14, r * 0.7); } // crisp, charred slice edges
      for (let i = 0; i < 60; i++) { c.fillStyle = `rgba(240,200,150,${R() * 0.35})`; c.fillRect(R() * w, R() * h, 6, 1); } // fat
    })),
  });
  const cone = new THREE.Mesh(new THREE.LatheGeometry(pts, 28), meatMat);
  cone.position.set(0, 0.09, 0.02); g.add(shadow(cone));
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.02, 20), E.chrome); cap.position.set(0, 0.62, 0.02); g.add(cap);
  // the long knife resting on the base's side
  const blade = new THREE.Mesh(new THREE.BoxGeometry(0.003, 0.03, 0.26), E.chrome); blade.position.set(0.19, 0.08, 0.06); blade.rotation.x = 0.1; g.add(blade);
  const handle = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.022, 0.1), E.black); handle.position.set(0.19, 0.095, -0.12); g.add(handle);
  // its own steel pan on the front of the base (the strips are shaved into it; it's carried to the shawarma pan)
  const pan = shavedTray(0, false); pan.position.set(0, 0.05, 0.215); g.add(pan);
  const raw = new THREE.Color('#d28a6a'), done = new THREE.Color('#ffffff'), burnt = new THREE.Color('#3a2a20');
  const set = (frac: number, d: number) => {
    cone.visible = frac > 0;
    const k = 0.45 + 0.55 * frac;
    cone.scale.set(k, 1, k);
    meatMat.color.copy(d < 1 ? raw.clone().lerp(done, d) : done.clone().lerp(burnt, Math.min(1, d - 1)));
  };
  return { group: g, cone, meatMat, heat, pan, set };
}
