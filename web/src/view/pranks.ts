// Staff meal, stage 2: the prank baskets outside (tomatoes, eggs, junk, joints) and what flies / splats.
import * as THREE from 'three';
import type { BasketKind } from '../data/layout';
import type { Throwable } from '../sim/types';
import { canvasTex, roundRect, rtlText } from './canvas';
import { jointMesh, rbox, splatMesh } from './equip';
import { sprayCan, throwMesh } from './items';
import { model } from './assets';

const M = (c: string, o: Partial<THREE.MeshStandardMaterialParameters> = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.75, ...o });
const shadows = <T extends THREE.Object3D>(o: T) => { o.traverse((m) => { if ((m as THREE.Mesh).isMesh) m.castShadow = m.receiveShadow = true; }); return o; };
function rng(a: number) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

let _wicker: THREE.Texture | null = null;
/** Woven straw: alternating over / under strips with a darker gap. */
function wicker() {
  return (_wicker ??= canvasTex(256, 128, (c, w, h) => {
    c.fillStyle = '#6e4a22'; c.fillRect(0, 0, w, h);
    const rows = 8, cols = 16, rh = h / rows, cw = w / cols;
    for (let r = 0; r < rows; r++) for (let k = 0; k < cols; k++) {
      const x = k * cw, y = r * rh, light = (r + k) % 2 === 0;
      const gr = c.createLinearGradient(x, y, x, y + rh);
      gr.addColorStop(0, light ? '#e2b66a' : '#c99a4e'); gr.addColorStop(0.5, light ? '#d7a656' : '#b8873f'); gr.addColorStop(1, light ? '#a97a35' : '#8e6428');
      c.fillStyle = gr; roundRect(c, x + 1.5, y + 1.5, cw - 3, rh - 3, 5); c.fill();
    }
  }, [3, 1]));
}

/** A round wicker basket (open top), radius r, height h, standing on y = 0. */
function basket(r: number, h: number) {
  const g = new THREE.Group(), m = M('#ffffff', { map: wicker(), roughness: 0.95, side: THREE.DoubleSide });
  const wall = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 0.82, h, 28, 1, true), m); wall.position.y = h / 2; g.add(wall);
  const bottom = new THREE.Mesh(new THREE.CircleGeometry(r * 0.82, 24), m); bottom.rotation.x = -Math.PI / 2; bottom.position.y = 0.01; g.add(bottom);
  const lip = new THREE.Mesh(new THREE.TorusGeometry(r, 0.018, 8, 32), M('#a8783a', { roughness: 0.9 })); lip.rotation.x = Math.PI / 2; lip.position.y = h; g.add(lip);
  // two side handles
  for (const s of [-1, 1]) { const hd = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.012, 6, 16, Math.PI), M('#a8783a')); hd.position.set(s * (r + 0.005), h - 0.01, 0); hd.rotation.y = Math.PI / 2; g.add(hd); }
  return shadows(g);
}

/** A heap of things filling a basket of radius r up to y = top (in rings, the top one domed). */
function heap(make: () => THREE.Object3D, r: number, top: number, size: number, seed: number) {
  const g = new THREE.Group(), rnd = rng(seed);
  for (let ring = 0; ring < 3; ring++) {
    const rr = (r - size * 0.6) * (1 - ring * 0.42), n = ring === 2 ? 1 : Math.max(3, Math.floor((Math.PI * 2 * rr) / size));
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + ring, o = make();
      o.position.set(Math.cos(a) * rr, top - size * 0.55 + ring * size * 0.33, Math.sin(a) * rr);
      o.rotation.set((rnd() - 0.5) * 0.6, rnd() * 6.28, (rnd() - 0.5) * 0.6);
      g.add(o);
    }
  }
  return g;
}

/** The little sign on a stick: picture + name. */
function signBoard(name: string, color: string) {
  const tex = canvasTex(384, 160, (c, w, h) => {
    c.fillStyle = '#2b2f3a'; roundRect(c, 0, 0, w, h, 26); c.fill();
    c.fillStyle = color; roundRect(c, 8, 8, w - 16, h - 16, 20); c.fill();
    rtlText(c, name, w / 2, h / 2 + 4, h * 0.42, '#ffffff', { weight: 900, stroke: '#2b2f3a', fit: w - 40 });
  });
  const g = new THREE.Group();
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.5, 8), M('#8a5a2b')); post.position.y = 0.25; g.add(post);
  // two faces back to back, so the name reads right from both sides
  for (const back of [false, true]) {
    const board = new THREE.Mesh(new THREE.PlaneGeometry(0.48, 0.2), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.5 }));
    board.position.set(0, 0.55, back ? -0.004 : 0.004); if (back) board.rotation.y = Math.PI; g.add(board);
  }
  const edge = new THREE.Mesh(new THREE.BoxGeometry(0.49, 0.21, 0.006), M('#2b2f3a')); edge.position.y = 0.55; g.add(edge);
  return shadows(g);
}

const SIGN_COL: Record<BasketKind, string> = { tomato: '#e0392b', egg: '#f0a81c', junk: '#4a8cff', joint: '#3aa655', spray: '#a24bd6' };

/** One prank basket on a little wooden stand (the stand's front faces +z, towards the sea / the players). */
export function prankBasket(kind: BasketKind, name: string) {
  const g = new THREE.Group();
  // a wooden crate stand
  const wood = M('#b98549', { roughness: 0.85 }), dark = M('#8a5f31', { roughness: 0.9 });
  rbox(0.62, 0.5, 0.62, 0.02, wood, 0, 0, 0, g);
  for (const y of [0.12, 0.3]) for (const z of [-0.315, 0.315]) rbox(0.64, 0.035, 0.012, 0.004, dark, 0, y, z, g); // slats
  const top = 0.5;
  if (kind === 'tomato') {
    const crate = model('crateTomatoes', 0.56); crate.position.y = top; g.add(crate);
    const pile = heap(() => throwMesh('tomato'), 0.22, 0.2, 0.09, 3); pile.position.y = top; g.add(pile);
  } else if (kind === 'egg') {
    const b = basket(0.25, 0.2); b.position.y = top; g.add(b);
    // straw bedding + eggs
    const straw = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.02, 24), M('#e8c46a', { roughness: 1 })); straw.position.y = top + 0.14; g.add(straw);
    const pile = heap(() => throwMesh('egg'), 0.24, 0.2, 0.075, 5); pile.position.y = top; g.add(pile);
  } else if (kind === 'junk') {
    const b = basket(0.27, 0.24); b.position.y = top; g.add(b);
    const list: Throwable[] = ['chicken', 'roll', 'flipflop', 'balloon', 'roll', 'balloon', 'chicken'];
    const rnd = rng(9);
    list.forEach((w, i) => {
      const o = throwMesh(w), a = (i / list.length) * Math.PI * 2, rr = i === list.length - 1 ? 0 : 0.14;
      o.position.set(Math.cos(a) * rr, top + 0.17 + (i === list.length - 1 ? 0.08 : 0), Math.sin(a) * rr);
      o.rotation.set((rnd() - 0.5) * 1.2, rnd() * 6.28, (rnd() - 0.5) * 1.2);
      g.add(o);
    });
    // a rubber chicken hanging over the rim
    const ch = throwMesh('chicken'); ch.position.set(0.22, top + 0.2, 0.12); ch.rotation.set(0, -0.6, -1.0); g.add(ch);
  } else if (kind === 'spray') {
    // spray cans standing in a paint-splattered wooden tray
    const tray = new THREE.Group(); tray.position.y = top; g.add(tray);
    rbox(0.46, 0.07, 0.34, 0.01, M('#c9a56a', { roughness: 0.9 }), 0, 0, 0, tray);
    const cols = ['#e8352b', '#2f7bff', '#ffd23f', '#38c35a', '#ff5fb0', '#9b59ff', '#ff8a1f', '#20c4c8'];
    cols.forEach((c, i) => { const o = sprayCan(c); o.position.set(-0.15 + (i % 4) * 0.1, 0.02, -0.07 + Math.floor(i / 4) * 0.14); o.rotation.y = i; tray.add(o); });
    for (let i = 0; i < 9; i++) { const d = new THREE.Mesh(new THREE.CircleGeometry(0.015 + (i % 3) * 0.008, 10), M(cols[i % cols.length])); d.rotation.x = -Math.PI / 2; d.position.set(-0.2 + ((i * 37) % 40) / 100, 0.071, -0.15 + ((i * 53) % 30) / 100); tray.add(d); }
  } else {
    // joints: a small wooden cigar box, lid open, a row of fat joints in it
    const box = new THREE.Group(); box.position.y = top; g.add(box);
    rbox(0.36, 0.08, 0.24, 0.01, M('#6b3a1e', { roughness: 0.5 }), 0, 0, 0, box);
    rbox(0.33, 0.01, 0.21, 0.004, M('#3a2414'), 0, 0.072, 0, box);
    const lid = new THREE.Group(); lid.position.set(0, 0.08, -0.12); lid.rotation.x = -1.9; box.add(lid);
    rbox(0.36, 0.015, 0.24, 0.006, M('#7a4424', { roughness: 0.5 }), 0, 0, 0.12, lid);
    const lab = canvasTex(256, 160, (c, w, h) => { c.fillStyle = '#f3e3b5'; roundRect(c, 6, 6, w - 12, h - 12, 18); c.fill(); c.fillStyle = '#3aa655'; for (let i = 0; i < 7; i++) { c.save(); c.translate(w / 2, h / 2 + 10); c.rotate((i - 3) * 0.42); c.beginPath(); c.ellipse(0, -34, 10, 36, 0, 0, Math.PI * 2); c.fill(); c.restore(); } });
    const lp = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.125), new THREE.MeshStandardMaterial({ map: lab, roughness: 0.6 })); lp.position.set(0, -0.009, 0.12); lp.rotation.x = Math.PI / 2; lid.add(lp);
    for (let i = 0; i < 6; i++) { const j = jointMesh(); j.scale.setScalar(1.5); j.children[j.children.length - 1].visible = false; j.position.set(-0.12 + i * 0.048, 0.08, 0.01); j.rotation.y = Math.PI / 2 + (i % 2 ? 0.08 : -0.06); box.add(j); }
  }
  const sign = signBoard(name, SIGN_COL[kind]); sign.position.set(0, top, -0.36); g.add(sign);
  return shadows(g);
}

// ------------------------------------------------------------------ splats on the truck / promenade
/** A splat decal turned to face along its surface normal ('y' = lying on the ground / a counter / the roof), with a
 *  few drips running down when it is on a wall. Position the result at the hit point. */
export function splatDecal(what: 'tomato' | 'egg' | 'balloon', n: 'x' | '-x' | 'z' | '-z' | 'y', rot: number, seed: number) {
  const s = splatMesh(what, seed, n === 'y' ? 1.15 : 0.95);
  const root = new THREE.Group(), holder = new THREE.Group(), spin = new THREE.Group();
  spin.rotation.y = rot; spin.add(s); holder.add(spin); root.add(holder);
  // splatMesh lies in xz (normal +y): turn +y to the face normal
  if (n === 'z') holder.rotation.x = Math.PI / 2;
  else if (n === '-z') holder.rotation.x = -Math.PI / 2;
  else if (n === 'x') holder.rotation.z = -Math.PI / 2;
  else if (n === '-x') holder.rotation.z = Math.PI / 2;
  if (n !== 'y') {
    const rnd = rng(seed), col = what === 'tomato' ? '#c41f14' : what === 'egg' ? '#f7efd9' : '#8fd0f0';
    const mat = new THREE.MeshStandardMaterial({ color: col, roughness: 0.2, transparent: true, opacity: what === 'balloon' ? 0.5 : 0.92, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
    const yaw = n === 'z' ? 0 : n === '-z' ? Math.PI : n === 'x' ? Math.PI / 2 : -Math.PI / 2;
    for (let i = 0; i < 3; i++) {
      const len = 0.08 + rnd() * 0.2, d = new THREE.Mesh(new THREE.PlaneGeometry(0.016 + rnd() * 0.01, len), mat);
      const side = new THREE.Group(); side.rotation.y = yaw; root.add(side);
      d.position.set((rnd() - 0.5) * 0.16, -len / 2 - 0.03, 0.001); side.add(d);
      const tip = new THREE.Mesh(new THREE.CircleGeometry(0.013, 10), mat); tip.position.set(d.position.x, -len - 0.03, 0.001); side.add(tip);
    }
  }
  return root;
}

// ------------------------------------------------------------------ stage 3: rocking the truck
/** One cartoon hand print (palm + four fingers + thumb), centre cx, cy, size s; flip = a left hand. */
function hand(c: CanvasRenderingContext2D, cx: number, cy: number, s: number, flip: boolean, tilt: number) {
  c.save(); c.translate(cx, cy); c.rotate(tilt); if (flip) c.scale(-1, 1);
  c.beginPath(); c.ellipse(0, s * 0.18, s * 0.34, s * 0.36, 0, 0, Math.PI * 2);
  const fingers: [number, number, number][] = [[-0.24, -0.38, 0.5], [-0.08, -0.46, 0.58], [0.08, -0.45, 0.55], [0.23, -0.36, 0.44]];
  for (const [fx, fy, l] of fingers) { c.moveTo(fx * s, fy * s); c.roundRect((fx - 0.065) * s, (fy - l * 0.5) * s, 0.13 * s, l * s, 0.065 * s); }
  c.save(); c.translate(-0.36 * s, 0.12 * s); c.rotate(-0.75); c.moveTo(0, 0); c.roundRect(-0.07 * s, -0.24 * s, 0.14 * s, 0.4 * s, 0.07 * s); c.restore();
  c.fillStyle = '#ffd23f'; c.strokeStyle = '#2b2f3a'; c.lineWidth = s * 0.045; c.lineJoin = 'round';
  c.stroke(); c.fill();
  c.restore();
}
let _push: THREE.CanvasTexture | null = null;
/** Two yellow hand prints + "push!" sprayed on the truck's side: where the crew rocks it from. */
export function pushMark(text: string) {
  const tex = (_push ??= canvasTex(512, 384, (c, w, h) => {
    hand(c, w * 0.32, h * 0.4, 150, true, -0.18);
    hand(c, w * 0.68, h * 0.4, 150, false, 0.18);
    rtlText(c, text, w / 2, h * 0.86, 88, '#ffffff', { weight: 900, stroke: '#d8342a', fit: w - 40 });
  }));
  const m = new THREE.Mesh(new THREE.PlaneGeometry(0.78, 0.585), new THREE.MeshStandardMaterial({ map: tex, transparent: true, roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -2 }));
  return m;
}

// ------------------------------------------------------------------ stage 3: football, horn, bell, graffiti
let _ballTex: THREE.CanvasTexture | null = null;
/** A football (radius r): white with black pentagon patches (equirectangular texture). */
export function ballMesh(r: number) {
  const tex = (_ballTex ??= canvasTex(512, 256, (c, w, h) => {
    c.fillStyle = '#fbfbf7'; c.fillRect(0, 0, w, h);
    const pent = (x: number, y: number, s: number, sx: number) => {
      c.beginPath();
      for (let i = 0; i < 5; i++) { const a = -Math.PI / 2 + (i / 5) * Math.PI * 2; c.lineTo(x + Math.cos(a) * s * sx, y + Math.sin(a) * s); }
      c.closePath(); c.fillStyle = '#1d1f24'; c.fill();
    };
    // a cap on each pole (stretched flat near the edges) + two staggered rings
    c.fillStyle = '#1d1f24'; c.fillRect(0, 0, w, 14); c.fillRect(0, h - 14, w, 14);
    for (let i = 0; i < 5; i++) { pent((i + 0.5) * w / 5, h * 0.3, 26, 1.25); pent(i * w / 5, h * 0.7, 26, 1.25); }
    c.strokeStyle = 'rgba(0,0,0,0.25)'; c.lineWidth = 2;
    for (let i = 0; i < 10; i++) { c.beginPath(); c.moveTo((i + 0.25) * w / 10, h * 0.3); c.lineTo(i * w / 10, h * 0.7); c.stroke(); }
  }));
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, 24, 16), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.45 }));
  m.castShadow = true;
  return m;
}

let _netTex: THREE.CanvasTexture | null = null;
const netTex = () => (_netTex ??= canvasTex(128, 128, (c, w, h) => {
  c.clearRect(0, 0, w, h); c.strokeStyle = 'rgba(255,255,255,0.95)'; c.lineWidth = 3;
  for (let i = 0; i <= 8; i++) { const k = (i / 8) * w; c.beginPath(); c.moveTo(k, 0); c.lineTo(k, h); c.stroke(); c.beginPath(); c.moveTo(0, k); c.lineTo(w, k); c.stroke(); }
}, [6, 3]));
/** A small football goal: mouth (w × h) on x = 0, the net going out to +x by d (turn it for the other side). */
export function goalFrame(w: number, h: number, d: number) {
  const g = new THREE.Group(), post = M('#ffffff', { roughness: 0.4 }), r = 0.045;
  const bar = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number) => {
    const a = new THREE.Vector3(x0, y0, z0), b = new THREE.Vector3(x1, y1, z1), len = a.distanceTo(b);
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 10), post);
    m.position.copy(a).add(b).multiplyScalar(0.5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize()); g.add(m);
  };
  for (const z of [-w / 2, w / 2]) { bar(0, 0, z, 0, h, z); bar(0, h, z, d * 0.55, h * 0.75, z); bar(d * 0.55, h * 0.75, z, d, 0, z); bar(0, 0.02, z, d, 0.02, z); }
  bar(0, h, -w / 2, 0, h, w / 2); bar(d, 0.02, -w / 2, d, 0.02, w / 2); bar(d * 0.55, h * 0.75, -w / 2, d * 0.55, h * 0.75, w / 2);
  const nm = new THREE.MeshStandardMaterial({ map: netTex(), transparent: true, side: THREE.DoubleSide, roughness: 1, depthWrite: false });
  const roofN = new THREE.Mesh(new THREE.PlaneGeometry(Math.hypot(d * 0.55, h * 0.25), w), nm); roofN.position.set(d * 0.275, h * 0.875, 0); roofN.rotation.set(0, 0, 0); roofN.rotation.x = -Math.PI / 2; roofN.rotateY(-Math.atan2(h * 0.25, d * 0.55)); g.add(roofN);
  const backN = new THREE.Mesh(new THREE.PlaneGeometry(Math.hypot(d * 0.45, h * 0.75), w), nm); backN.position.set(d * 0.775, h * 0.375, 0); backN.rotation.x = -Math.PI / 2; backN.rotateY(-Math.atan2(h * 0.75, -d * 0.45)); g.add(backN);
  for (const s of [-1, 1]) {
    const shape = new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(0, h), new THREE.Vector2(d * 0.55, h * 0.75), new THREE.Vector2(d, 0)]);
    const side = new THREE.Mesh(new THREE.ShapeGeometry(shape), nm); side.position.z = s * w / 2; g.add(side);
  }
  g.traverse((m) => { if ((m as THREE.Mesh).isMesh && (m as THREE.Mesh).material === post) m.castShadow = true; });
  g.userData.net = { back: backN, roof: roofN, bx: backN.position.x, rx: roofN.position.x }; // a goal shakes the net (game.ts)
  return g;
}

/** The order bell on the hatch sill (a brass dome on a black base, a plunger on top). */
export function serviceBell() {
  const g = new THREE.Group(), brass = M('#d9a93a', { roughness: 0.22, metalness: 0.9 });
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.065, 0.022, 24), M('#1d1f24', { roughness: 0.4 })); base.position.y = 0.011; g.add(base);
  const dome = new THREE.Mesh(new THREE.SphereGeometry(0.052, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), brass); dome.position.y = 0.022; g.add(dome);
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.02, 8), brass); stem.position.y = 0.082; g.add(stem);
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.011, 12, 8), brass); knob.position.y = 0.094; g.add(knob);
  return shadows(g);
}

/** The horn button outside the cab (the driver's window is open): a yellow plate, a big red mushroom button, a label. */
export function hornButton(label: string) {
  const g = new THREE.Group();
  const tex = canvasTex(256, 320, (c, w, h) => {
    c.fillStyle = '#2b2f3a'; roundRect(c, 0, 0, w, h, 30); c.fill();
    c.fillStyle = '#ffd23f'; roundRect(c, 10, 10, w - 20, h - 20, 24); c.fill();
    // a horn: bell + mouthpiece + sound waves
    c.fillStyle = '#2b2f3a'; c.beginPath(); c.moveTo(70, 60); c.lineTo(150, 30); c.lineTo(150, 110); c.lineTo(70, 80); c.closePath(); c.fill();
    c.fillRect(40, 62, 34, 16);
    c.strokeStyle = '#2b2f3a'; c.lineWidth = 8; c.lineCap = 'round';
    for (const k of [0, 1, 2]) { c.beginPath(); c.arc(150, 70, 26 + k * 20, -0.7, 0.7); c.stroke(); }
    rtlText(c, label, w / 2, h - 52, 56, '#2b2f3a', { weight: 900, fit: w - 40 });
  });
  const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 0.275), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6 })); g.add(plate);
  const btn = new THREE.Mesh(new THREE.SphereGeometry(0.045, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), M('#e0392b', { roughness: 0.3 })); btn.rotation.x = Math.PI / 2; btn.position.set(0, 0.005, 0.01); g.add(btn);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.047, 0.008, 8, 24), M('#2b2f3a')); ring.position.set(0, 0.005, 0.008); g.add(ring);
  g.userData.btn = btn;
  return shadows(g);
}

// graffiti stencils (sprayed: soft edges, drips, overspray specks)
const gTex = new Map<string, THREE.CanvasTexture>();
function sprayPath(c: CanvasRenderingContext2D, col: string, draw: () => void) {
  c.save(); c.fillStyle = col; c.strokeStyle = col; c.shadowColor = col; c.shadowBlur = 14; draw(); c.restore();
}
export function graffitiTex(stencil: string, color: string, name: string, stinks: string) {
  const key = `${stencil}|${color}|${name}`;
  let t = gTex.get(key);
  if (t) return t;
  t = canvasTex(512, 352, (c, w, h) => {
    c.clearRect(0, 0, w, h);
    const cx = w / 2, cy = h * 0.45, rnd = rng(stencil.length * 97 + color.length + name.length);
    sprayPath(c, color, () => {
      c.lineWidth = 22; c.lineCap = 'round'; c.lineJoin = 'round';
      switch (stencil) {
        case 'mustache':
          for (const s of [-1, 1]) {
            c.beginPath(); c.moveTo(cx, cy - 10);
            c.bezierCurveTo(cx + s * 60, cy - 70, cx + s * 150, cy - 40, cx + s * 170, cy + 10);
            c.bezierCurveTo(cx + s * 200, cy + 50, cx + s * 240, cy - 10, cx + s * 215, cy - 40);
            c.bezierCurveTo(cx + s * 250, cy + 40, cx + s * 170, cy + 70, cx + s * 120, cy + 35);
            c.bezierCurveTo(cx + s * 80, cy + 20, cx + s * 40, cy + 30, cx, cy + 20);
            c.closePath(); c.fill();
          }
          break;
        case 'heart':
          c.beginPath(); c.moveTo(cx, cy + 120);
          c.bezierCurveTo(cx - 190, cy - 10, cx - 110, cy - 150, cx, cy - 60);
          c.bezierCurveTo(cx + 110, cy - 150, cx + 190, cy - 10, cx, cy + 120); c.fill();
          break;
        case 'crown':
          c.beginPath(); c.moveTo(cx - 170, cy + 80); c.lineTo(cx - 180, cy - 80); c.lineTo(cx - 90, cy); c.lineTo(cx, cy - 110); c.lineTo(cx + 90, cy); c.lineTo(cx + 180, cy - 80); c.lineTo(cx + 170, cy + 80); c.closePath(); c.fill();
          for (const x of [-180, 0, 180]) { c.beginPath(); c.arc(cx + x, cy + (x ? -95 : -125), 18, 0, Math.PI * 2); c.fill(); }
          break;
        case 'skull':
          c.beginPath(); c.arc(cx, cy - 20, 110, 0, Math.PI * 2); c.fill();
          c.fillRect(cx - 60, cy + 50, 120, 70);
          c.globalCompositeOperation = 'destination-out'; c.shadowBlur = 4;
          for (const s of [-1, 1]) { c.beginPath(); c.ellipse(cx + s * 45, cy - 25, 30, 36, 0, 0, Math.PI * 2); c.fill(); }
          c.beginPath(); c.moveTo(cx, cy + 15); c.lineTo(cx - 14, cy + 45); c.lineTo(cx + 14, cy + 45); c.closePath(); c.fill();
          for (const x of [-30, 0, 30]) c.fillRect(cx + x - 5, cy + 80, 10, 40);
          c.globalCompositeOperation = 'source-over';
          break;
        case 'stinks':
          rtlText(c, stinks, cx, cy + 10, 96, color, { weight: 900, fit: w - 60 });
          c.lineWidth = 10;
          for (const x of [-120, 0, 120]) { c.beginPath(); for (let k = 0; k <= 12; k++) { const yy = cy - 70 - k * 8; c.lineTo(cx + x + Math.sin(k * 0.9) * 14, yy); } c.stroke(); }
          break;
        default: // the sprayer's name (+ "was here")
          rtlText(c, name, cx, cy - 20, 110, color, { weight: 900, fit: w - 60 });
          c.lineWidth = 12; c.beginPath(); c.moveTo(cx - 190, cy + 60); c.quadraticCurveTo(cx, cy + 100, cx + 190, cy + 50); c.stroke();
      }
    });
    // drips + overspray
    c.fillStyle = color;
    for (let i = 0; i < 5; i++) {
      const x = cx - 150 + rnd() * 300, y0 = cy + 20 + rnd() * 60, len = 30 + rnd() * 90;
      c.globalAlpha = 0.85; c.fillRect(x - 3, y0, 6, len); c.beginPath(); c.arc(x, y0 + len, 6, 0, Math.PI * 2); c.fill();
    }
    for (let i = 0; i < 120; i++) { c.globalAlpha = 0.3 + rnd() * 0.5; c.beginPath(); c.arc(cx + (rnd() - 0.5) * 460, cy + (rnd() - 0.5) * 300, 1 + rnd() * 2.5, 0, Math.PI * 2); c.fill(); }
    c.globalAlpha = 1;
  });
  gTex.set(key, t);
  return t;
}
/** A graffiti on the truck's face n (outward normal axis). */
export function graffitiDecal(tex: THREE.Texture, n: 'x' | '-x' | 'z' | '-z', opacity = 1) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 0.79), new THREE.MeshStandardMaterial({ map: tex, transparent: true, opacity, roughness: 0.55, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
  m.rotation.y = n === 'z' ? 0 : n === '-z' ? Math.PI : n === 'x' ? Math.PI / 2 : -Math.PI / 2;
  m.renderOrder = 2;
  return m;
}

/** A comic sound word in a starburst ("HONK!", "DING!", "GOAL!"): a sprite that pops up and fades (Game animates it). */
const burstTex = new Map<string, THREE.CanvasTexture>();
export function burstSprite(text: string, fill: string) {
  const key = text + fill;
  let t = burstTex.get(key);
  if (!t) {
    t = canvasTex(512, 320, (c, w, h) => {
      c.beginPath();
      const n = 14;
      for (let i = 0; i < n * 2; i++) { const a = (i / (n * 2)) * Math.PI * 2, r = i % 2 ? 0.36 : 0.5; c.lineTo(w / 2 + Math.cos(a) * w * r, h / 2 + Math.sin(a) * h * r); }
      c.closePath(); c.fillStyle = fill; c.fill(); c.lineWidth = 10; c.strokeStyle = '#2b2f3a'; c.stroke();
      rtlText(c, text, w / 2, h / 2 + 6, 92, '#ffffff', { weight: 900, stroke: '#2b2f3a', fit: w * 0.62 });
    });
    burstTex.set(key, t);
  }
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthTest: false }));
  s.renderOrder = 12;
  s.scale.set(1.0, 0.625, 1);
  return s;
}
