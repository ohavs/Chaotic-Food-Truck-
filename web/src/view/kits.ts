// The kitchen's containers (user s39: nothing goes into a machine by itself): the patty / bacon trays on the fridge,
// the crate of frozen fries bags by the fryer, the falafel mix tubs, the frozen shawarma cones. Each shows what it
// holds (= the truck's stock). Plus the fries' own things: a fry tray (a lifted basket emptied onto a tray), the
// loose fries under the heat lamp, the stack of empty fries boxes. Bottom-centred, the cook on +z.
import * as THREE from 'three';
import type { FryKind, KitSupply } from '../data/menu';
import { HE } from '../data/strings';
import { model } from './assets';
import { canvasTex, roundRect, rtlText } from './canvas';
import { EM, fryBasket, rbox } from './equip';

const mat = (c: string, o: Partial<THREE.MeshStandardMaterialParameters> = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.7, ...o });
const shadow = <T extends THREE.Object3D>(o: T) => { o.traverse((c) => { if ((c as THREE.Mesh).isMesh) c.castShadow = c.receiveShadow = true; }); return o; };
function rnd(seed: number) { return () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }; }

// ------------------------------------------------------------ fries
let stickGeo: THREE.BufferGeometry | null = null;
const stickMats: Record<string, THREE.Material> = {};
/** n fries sticks scattered over a w × d area (one InstancedMesh). */
function fries(n: number, w: number, d: number, burnt: boolean, seed: number, heap = 0.02): THREE.Object3D {
  stickGeo ??= new THREE.BoxGeometry(0.008, 0.008, 0.062);
  const m = (stickMats[burnt ? 'b' : 'g'] ??= mat(burnt ? '#4a2e16' : '#f0b945', { roughness: 0.55 }));
  const im = new THREE.InstancedMesh(stickGeo, m, Math.max(1, n));
  const R = rnd(seed), q = new THREE.Quaternion(), e = new THREE.Euler(), o = new THREE.Matrix4(), s = new THREE.Vector3(1, 1, 1);
  for (let i = 0; i < n; i++) {
    const x = (R() - 0.5) * w, z = (R() - 0.5) * d;
    const mid = 1 - Math.min(1, Math.hypot(x / (w / 2), z / (d / 2))); // a heap: higher in the middle
    e.set((R() - 0.5) * 0.5, R() * Math.PI, (R() - 0.5) * 0.4);
    q.setFromEuler(e);
    o.compose(new THREE.Vector3(x, 0.005 + R() * 0.012 + mid * heap * (0.5 + R() * 0.5), z), q, s);
    im.setMatrixAt(i, o);
  }
  im.count = n;
  im.castShadow = true;
  return im;
}
// ------------------------------------------------------------ nuggets / onion rings (user s48)
let nugGeo: THREE.BufferGeometry | null = null, ringGeo: THREE.BufferGeometry | null = null;
const pieceMats: Record<string, THREE.Material> = {};
/** A nugget: a lumpy flattened blob of golden crumb. */
function nuggetGeo() {
  if (nugGeo) return nugGeo;
  const g = new THREE.SphereGeometry(0.016, 10, 7), pos = g.attributes.position as THREE.BufferAttribute, R = rnd(21);
  for (let i = 0; i < pos.count; i++) { const k = 0.85 + R() * 0.3; pos.setXYZ(i, pos.getX(i) * k * 1.25, pos.getY(i) * 0.55, pos.getZ(i) * k); }
  g.computeVertexNormals();
  return (nugGeo = g);
}
/** An onion ring: a battered torus. */
const ringGeom = () => (ringGeo ??= new THREE.TorusGeometry(0.019, 0.0075, 8, 18).rotateX(Math.PI / 2));
/** n fried pieces of f scattered in a heap over w × d (fries = sticks; one InstancedMesh). */
function fried(f: FryKind, n: number, w: number, d: number, burnt: boolean, seed: number, heap = 0.02): THREE.Object3D {
  if (f === 'fries') return fries(n, w, d, burnt, seed, heap);
  const geo = f === 'nuggets' ? nuggetGeo() : ringGeom(), k = Math.max(1, Math.round(n / (f === 'nuggets' ? 3 : 4)));
  const m = (pieceMats[`${f}${burnt ? 'b' : ''}`] ??= mat(burnt ? '#3d2512' : f === 'nuggets' ? '#c98935' : '#dca54a', { roughness: 0.75 }));
  const im = new THREE.InstancedMesh(geo, m, k);
  const R = rnd(seed), q = new THREE.Quaternion(), e = new THREE.Euler(), o = new THREE.Matrix4(), s = new THREE.Vector3(1, 1, 1);
  for (let i = 0; i < k; i++) {
    const x = (R() - 0.5) * w, z = (R() - 0.5) * d, mid = 1 - Math.min(1, Math.hypot(x / (w / 2), z / (d / 2)));
    e.set((R() - 0.5) * 0.9, R() * Math.PI, (R() - 0.5) * 0.9); q.setFromEuler(e);
    o.compose(new THREE.Vector3(x, 0.008 + R() * 0.01 + mid * heap * (0.5 + R() * 0.5), z), q, s);
    im.setMatrixAt(i, o);
  }
  im.castShadow = true;
  return im;
}
/** A fryer's own wire basket lifted out and carried (user s40): n portions heaped in it (0 = empty, it goes back on
 *  its fryer; burnt = black; f = what's in it). The handle points back at the one holding it (−z), the basket is centred. */
export function basketCarried(n: number, burnt: boolean, f: FryKind = 'fries'): THREE.Object3D {
  const g = new THREE.Group();
  const b = fryBasket(); b.rotation.y = Math.PI; b.position.z = 0.1; g.add(b); // (the handle reaches 0.35 m out behind)
  if (n > 0) { const p = fried(f, 18 + n * 16, 0.22, 0.25, burnt, 5 + n, 0.03 + n * 0.012); p.position.set(0, 0.012, 0.1); g.add(p); }
  g.userData.height = 0.14;
  return shadow(g);
}
/** What's cooking in a fryer basket. */
export function basketFries(burnt: boolean, f: FryKind = 'fries'): THREE.Object3D { const g = new THREE.Group(); g.add(fried(f, 46, 0.12, 0.1, burnt, 3, 0.03)); return g; }
/** A paper box of fries / nuggets / onion rings (the served side). */
export function friedBox(f: FryKind): THREE.Object3D {
  const g = new THREE.Group();
  if (f === 'fries') { g.add(model('fries', 0.11)); return g; }
  const box = model('friesEmpty', 0.11); g.add(box);
  const top = new THREE.Box3().setFromObject(box).max.y;
  const p = fried(f, f === 'nuggets' ? 18 : 20, 0.05, 0.035, false, f === 'nuggets' ? 7 : 9, 0.02); p.position.y = top - 0.022; g.add(p);
  return shadow(g);
}
/** What's under the heat lamp in one well (n portions in its w × d tray): one little heap per portion, in rows of 3
 *  from the back (user s43: the count is seen, not written). Fries = sticks, else nuggets / onion rings. */
export function friesHold(n: number, w: number, d: number, f: FryKind = 'fries'): THREE.Object3D {
  const g = new THREE.Group();
  if (n <= 0) return g;
  if (f !== 'fries') {
    const cols = 2, rows = Math.max(4, Math.ceil(n / cols)), cw = w / cols, rd = d / rows;
    for (let k = 0; k < n; k++) {
      const h = fried(f, f === 'nuggets' ? 15 : 12, cw * 0.7, rd * 0.75, false, 31 + k, 0.012);
      h.position.set(-w / 2 + cw * (k % cols + 0.5), 0, -d / 2 + rd * (Math.floor(k / cols) + 0.5)); g.add(h);
    }
    return g;
  }
  stickGeo ??= new THREE.BoxGeometry(0.008, 0.008, 0.062);
  const per = 14, cols = 3, rows = Math.max(4, Math.ceil(n / cols)), cw = w / cols, rd = d / rows;
  const im = new THREE.InstancedMesh(stickGeo, (stickMats.g ??= mat('#f0b945', { roughness: 0.55 })), n * per);
  const R = rnd(11), q = new THREE.Quaternion(), e = new THREE.Euler(), o = new THREE.Matrix4(), sc = new THREE.Vector3(1, 1, 0.55); // shorter sticks: each heap stands apart
  for (let k = 0; k < n; k++) {
    const cx = -w / 2 + cw * (k % cols + 0.5), cz = -d / 2 + rd * (Math.floor(k / cols) + 0.5);
    for (let i = 0; i < per; i++) {
      const a = R() * Math.PI * 2, r = Math.sqrt(R()) * 0.5, x = Math.cos(a) * r * cw * 0.42, z = Math.sin(a) * r * rd * 0.42;
      e.set((R() - 0.5) * 1.1, R() * Math.PI, (R() - 0.5) * 0.9); q.setFromEuler(e);
      o.compose(new THREE.Vector3(cx + x, 0.006 + R() * 0.008 + (1 - r * 2) * 0.022, cz + z), q, sc);
      im.setMatrixAt(k * per + i, o);
    }
  }
  im.castShadow = true;
  g.add(im);
  return g;
}
/** A stack of empty fries boxes (n of them, nested). */
export function fryboxStack(n: number): THREE.Object3D {
  const g = new THREE.Group();
  for (let i = 0; i < n; i++) { const b = model('friesEmpty', 0.11); b.position.y = i * 0.022; b.rotation.y = (i % 3 - 1) * 0.08; g.add(b); }
  return g;
}

// ------------------------------------------------------------ what the containers hold
let bagGeo: THREE.BufferGeometry[] | null = null;
/** The frozen fries bag's size (user s40: a big square bag, one bag = a whole basket = a tray of portions). */
export const BAG = { w: 0.2, l: 0.27, t: 0.06, seal: 0.022 };
/** One face of a square pillow: flat in the middle, falling off only near the edges (a full plastic bag). */
function pillowFace(w: number, l: number, t: number, up: 1 | -1): THREE.BufferGeometry {
  const geo = new THREE.PlaneGeometry(w, l, 16, 20);
  geo.rotateX(up > 0 ? -Math.PI / 2 : Math.PI / 2);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const puff = (a: number) => Math.pow(Math.max(0, 1 - Math.pow(Math.abs(a), 6)), 0.32);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i), u = x / (w / 2), v = z / (l / 2);
    const k = puff(u) * puff(v);
    pos.setY(i, up * (0.004 + (t / 2 - 0.004) * k));
    pos.setX(i, x * (1 + 0.025 * puff(v))); // the sides bulge a little
  }
  geo.computeVertexNormals();
  return geo;
}
/** How a printed bag looks (user s51: the frozen fries bag's design is the line for every product: a big square pillow,
 *  the name in white, a light window with what's inside, a pill that says how it's kept, crimped seals). */
export interface PackLook {
  c0: string; c1: string; ink: string; win: string; name: string; pill: string; frozen?: boolean;
  /** Draws what's inside, clipped to the window (its rectangle). */
  art: (c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, R: () => number) => void;
}
const packTexs = new Map<string, THREE.Texture>(), sealMats = new Map<string, THREE.MeshStandardMaterial>();
/** A product's bag: lies flat, bottom at y = 0, the label read from +z (its top at −z). */
export function packBag(key: string, look: () => PackLook): THREE.Object3D {
  let tex = packTexs.get(key), col = tex?.userData.c1 as string | undefined;
  if (!tex) {
    const L = look(); col = L.c1;
    tex = canvasTex(320, 432, (c, w, h) => {
      const gr = c.createLinearGradient(0, 0, w, h); gr.addColorStop(0, L.c0); gr.addColorStop(1, L.c1);
      c.fillStyle = gr; c.fillRect(0, 0, w, h);
      const R = rnd(9), x = 26, y = h * 0.26, ww = w - 52, wh = h * 0.47;
      if (L.frozen) {
        c.fillStyle = 'rgba(255,255,255,.22)'; for (let i = 0; i < 70; i++) c.fillRect(R() * w, R() * h, 2 + R() * 2, 2 + R() * 2); // frost
        c.save(); c.translate(w - 40, 46); c.strokeStyle = '#ffffff'; c.lineWidth = 4; c.lineCap = 'round'; // a snowflake in the corner
        for (let i = 0; i < 3; i++) { c.rotate(Math.PI / 3); c.beginPath(); c.moveTo(-19, 0); c.lineTo(19, 0); c.stroke(); }
        c.restore();
      }
      rtlText(c, L.name, w / 2 - (L.frozen ? 16 : 0), h * 0.13, 72, '#fff', { weight: 900, stroke: L.ink, fit: w - (L.frozen ? 90 : 44) });
      // the window: what's inside, on a light ground
      roundRect(c, x, y, ww, wh, 34); c.fillStyle = L.win; c.fill();
      c.lineWidth = 6; c.strokeStyle = '#fff4c2'; c.stroke();
      c.save(); roundRect(c, x, y, ww, wh, 34); c.clip(); L.art(c, x, y, ww, wh, R); c.restore();
      roundRect(c, w / 2 - 92, h * 0.79, 184, 58, 29); c.fillStyle = L.frozen ? '#e8f4ff' : '#fffaf0'; c.fill();
      rtlText(c, L.pill, w / 2, h * 0.79 + 31, 40, L.c1, { weight: 900, fit: 160 });
    });
    tex.userData.c1 = L.c1;
    packTexs.set(key, tex);
  }
  let sm = sealMats.get(col!);
  if (!sm) {
    sm = new THREE.MeshStandardMaterial({ map: canvasTex(128, 16, (c, w, h) => {
      c.fillStyle = col!; c.fillRect(0, 0, w, h);
      for (let q = 0; q < w; q += 6) { c.fillStyle = 'rgba(255,255,255,.28)'; c.fillRect(q, 0, 2, h); }
    }), roughness: 0.4 });
    sealMats.set(col!, sm);
  }
  const { w, l, t, seal } = BAG;
  bagGeo ??= [pillowFace(w, l, t, 1), pillowFace(w, l, t, -1)];
  const g = new THREE.Group();
  const m = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.32, metalness: 0.02 });
  for (const geo of bagGeo) { const f = new THREE.Mesh(geo, m); f.position.y = t / 2; g.add(f); }
  // the crimped seals at both short ends
  for (const z of [-1, 1]) { const q = new THREE.Mesh(new THREE.BoxGeometry(w * 1.02, 0.005, seal), sm); q.position.set(0, t / 2, z * (l / 2 + seal / 2 - 0.002)); g.add(q); }
  g.userData.height = t;
  return shadow(g);
}
/** The bags' colours / names (user s48: nuggets orange, onion rings purple, fries blue). */
const BAG_LOOK: Record<FryKind, Omit<PackLook, 'art' | 'pill'>> = {
  fries: { c0: '#2f8ae0', c1: '#174f9c', ink: '#0e3d73', win: '#ffd23f', name: "צ'יפס" },
  nuggets: { c0: '#ff9a2e', c1: '#c4520c', ink: '#7a2e04', win: '#fff1c9', name: 'נאגטס' },
  rings: { c0: '#9b5fd6', c1: '#5b2a94', ink: '#36145e', win: '#fff1c9', name: 'טבעות בצל' },
};
/** A frozen bag for the fryer (fries / nuggets / onion rings). */
export function friesBag(f: FryKind = 'fries'): THREE.Object3D {
  return packBag(f, () => ({ ...BAG_LOOK[f], frozen: true, pill: HE.truck.frozen, art: (c, x, y, w, h, R) => {
    for (let i = 0; i < (f === 'fries' ? 26 : 14); i++) {
      c.save(); c.translate(x + 22 + R() * (w - 44), y + h * 0.08 + R() * h * 0.85); c.rotate((R() - 0.5) * 1.6);
      if (f === 'fries') {
        c.fillStyle = R() < 0.5 ? '#e8a21c' : '#f3bd3c'; c.fillRect(-7, -46, 14, 92);
        c.fillStyle = 'rgba(120,70,10,.35)'; c.fillRect(-7, 36, 14, 10);
      } else if (f === 'nuggets') { // lumpy golden nuggets
        c.fillStyle = R() < 0.5 ? '#c98935' : '#dc9c43'; c.beginPath(); c.ellipse(0, 0, 30, 21, 0, 0, Math.PI * 2); c.fill();
        c.fillStyle = 'rgba(255,230,170,.45)'; c.beginPath(); c.ellipse(-8, -6, 12, 7, 0, 0, Math.PI * 2); c.fill();
      } else { // golden rings
        c.strokeStyle = R() < 0.5 ? '#d9a04a' : '#e8b45c'; c.lineWidth = 12; c.beginPath(); c.ellipse(0, 0, 26, 20, 0, 0, Math.PI * 2); c.stroke();
      }
      c.restore();
    }
  } }));
}
let tubTex: THREE.Texture | null = null;
/** The falafel mix tub's size (s40, like the fries bag: one big tub = one batch = TUNING.falafelBatch portions). */
export const TUB = { r: 0.068, h: 0.11 };
/** A big tub of falafel mix: white plastic, a printed green label all round, a green lid with a pull tab. */
export function mixTub(): THREE.Object3D {
  tubTex ??= canvasTex(512, 128, (c, w, h) => {
    c.fillStyle = '#f6f4ee'; c.fillRect(0, 0, w, h);
    c.fillStyle = '#2f7a3a'; c.fillRect(0, 14, w, h - 28);
    for (let k = 0; k < 2; k++) { // the label twice round the tub: three drawn balls + the name
      const x0 = k * w / 2;
      for (let i = 0; i < 3; i++) {
        const x = x0 + 34 + i * 26, y = h / 2 + (i === 1 ? -8 : 6), r = 15;
        const gr = c.createRadialGradient(x - 4, y - 4, 2, x, y, r); gr.addColorStop(0, '#c98a3a'); gr.addColorStop(1, '#6b3d14');
        c.fillStyle = gr; c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill();
      }
      rtlText(c, 'פלאפל', x0 + 170, h / 2 + 2, 46, '#fff', { weight: 900, stroke: '#1d4f26' });
    }
  });
  const { r, h } = TUB;
  const g = new THREE.Group();
  const side = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 0.88, h, 28, 1, true), new THREE.MeshStandardMaterial({ map: tubTex, roughness: 0.4 }));
  side.position.y = h / 2; g.add(side);
  const base = new THREE.Mesh(new THREE.CircleGeometry(r * 0.88, 24), mat('#e8e8e2')); base.rotation.x = -Math.PI / 2; base.position.y = 0.002; g.add(base);
  const lidM = mat('#3b9a4a', { roughness: 0.45 });
  const lid = new THREE.Mesh(new THREE.CylinderGeometry(r + 0.004, r + 0.004, 0.012, 28), lidM); lid.position.y = h + 0.004; g.add(lid);
  const tab = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.006, 0.016), lidM); tab.position.set(r + 0.01, h + 0.001, 0); g.add(tab);
  g.userData.height = h + 0.012;
  return shadow(g);
}
let coneTex: THREE.Texture | null = null;
/** A frozen shawarma cone on its skewer (pale, frosted), ready for the spit. */
export function frozenCone(): THREE.Object3D {
  const pts: THREE.Vector2[] = [new THREE.Vector2(0, 0)], H = 0.2;
  for (let i = 0; i <= 10; i++) pts.push(new THREE.Vector2(0.03 + 0.03 * (i / 10) ** 1.3 + Math.sin(i * 2.1) * 0.002, (i / 10) * H));
  pts.push(new THREE.Vector2(0, H));
  coneTex ??= canvasTex(128, 128, (c, w, h) => {
    c.fillStyle = '#d99a86'; c.fillRect(0, 0, w, h);
    const R = rnd(4);
    for (let y = 0; y < h; y += 3) { c.fillStyle = `rgba(${170 + R() * 60},${90 + R() * 40},${80 + R() * 30},.5)`; c.fillRect(0, y, w, 2); }
    for (let i = 0; i < 160; i++) { c.fillStyle = `rgba(255,255,255,${0.3 + R() * 0.5})`; c.fillRect(R() * w, R() * h, 2, 2); } // frost
  });
  const g = new THREE.Group();
  const cone = new THREE.Mesh(new THREE.LatheGeometry(pts, 20), new THREE.MeshStandardMaterial({ map: coneTex, roughness: 0.5 })); cone.position.y = 0.02; g.add(cone);
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.27, 8), EM().chrome); rod.position.y = 0.135; g.add(rod);
  g.userData.height = 0.27;
  return shadow(g);
}

// ------------------------------------------------------------ the containers
const crate = (w: number, h: number, d: number, col: string, g: THREE.Group) => {
  const m = mat(col, { roughness: 0.5 }), t = 0.008;
  rbox(w, 0.01, d, 0.004, m, 0, 0, 0, g);
  rbox(w, h, t, 0.003, m, 0, 0, -d / 2 + t / 2, g); rbox(w, h * 0.6, t, 0.003, m, 0, 0, d / 2 - t / 2, g); // the front lower (see in)
  rbox(t, h, d, 0.003, m, -w / 2 + t / 2, 0, 0, g); rbox(t, h, d, 0.003, m, w / 2 - t / 2, 0, 0, g);
  for (const sx of [-1, 1]) { const hole = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.018, 0.05), mat('#1d2a38')); hole.position.set(sx * (w / 2 + 0.001), h - 0.02, 0); g.add(hole); } // hand holds
};
const tagCache = new Map<string, THREE.Texture>();
/** A little label on the container's front: its name. */
function tag(name: string, col: string, w: number, h: number, g: THREE.Group, y: number, z: number) {
  const tex = tagCache.get(name) ?? canvasTex(256, 64, (c, cw, ch) => {
    roundRect(c, 3, 3, cw - 6, ch - 6, 14); c.fillStyle = '#fffdf6'; c.fill(); c.lineWidth = 5; c.strokeStyle = col; c.stroke();
    rtlText(c, name, cw / 2, ch / 2 + 2, 34, '#2a2420', { weight: 900, fit: cw - 24 });
  });
  tagCache.set(name, tex);
  const p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: tex, transparent: true, roughness: 0.5, polygonOffset: true, polygonOffsetFactor: -2 }));
  p.position.set(0, y, z); g.add(p);
}

/** The kitchen's container of s holding n units (the pieces shown up to what it can hold). */
export function kitMesh(s: KitSupply, n: number): THREE.Object3D {
  const g = new THREE.Group(), E = EM();
  const place = (piece: () => THREE.Object3D, cols: number, rows: number, layers: number, dx: number, dz: number, dy: number, y0: number) => {
    const max = cols * rows * layers, k = Math.min(n, max);
    for (let i = 0; i < k; i++) {
      const l = Math.floor(i / (cols * rows)), j = i % (cols * rows), c = j % cols, r = Math.floor(j / cols);
      const o = piece(); o.position.set((c - (cols - 1) / 2) * dx + (l % 2) * dx * 0.15, y0 + l * dy, (r - (rows - 1) / 2) * dz); o.rotation.y = ((i * 1.37) % 0.5) - 0.25; g.add(o);
    }
  };
  switch (s) {
    case 'patties': case 'bacon': { // a steel sheet pan with wax paper
      rbox(0.36, 0.024, 0.27, 0.008, E.steel, 0, 0, 0, g);
      const paper = new THREE.Mesh(new THREE.PlaneGeometry(0.33, 0.24), mat('#f5efe0', { roughness: 0.9 })); paper.rotation.x = -Math.PI / 2; paper.position.y = 0.0245; g.add(paper);
      if (s === 'patties') place(() => model('pattyRaw', 0.1), 3, 2, 4, 0.11, 0.115, 0.016, 0.025);
      else place(() => { const b = model('kBaconRaw', 0.1); b.rotation.y = Math.PI / 2; return b; }, 4, 2, 3, 0.08, 0.11, 0.008, 0.025);
      g.userData.height = 0.05;
      break;
    }
    case 'fries': case 'nuggets': case 'rings': { // a deep crate of big frozen bags standing like files, the front one's label to the cook
      const cw = BAG.w + 0.05, cd = 0.42, ch = 0.15, col = s === 'fries' ? '#2a6fc4' : s === 'nuggets' ? '#e0741a' : '#7a45b8';
      crate(cw, ch, cd, col, g);
      tag(HE.p.kit[s], col, cw * 0.8, 0.05, g, 0.035, cd / 2 + 0.002);
      const k = Math.min(n, 8), dz = 0.046, back = -cd / 2 + 0.035;
      for (let i = 0; i < k; i++) { // packed against the back wall, the last one in front
        const b = friesBag(s); b.position.set(0, -BAG.t / 2, 0);
        const w = new THREE.Group(); w.add(b);
        w.rotation.set(Math.PI / 2 - 0.16 - (i === k - 1 && k < 8 ? 0.22 : 0), 0, ((i * 1.37) % 0.1) - 0.05);
        w.position.set(((i * 0.71) % 0.02) - 0.01, BAG.l / 2 + 0.012, back + i * dz + BAG.t / 2);
        g.add(w);
      }
      g.userData.height = ch;
      break;
    }
    case 'falafelmix': { // a green crate of big tubs, two layers
      const cw = TUB.r * 4 + 0.05, cd = TUB.r * 2 + 0.06;
      crate(cw, 0.07, cd, '#3b8a4a', g);
      tag(HE.p.kit.falafelmix, '#2f7a3a', 0.2, 0.045, g, 0.025, cd / 2 + 0.002);
      place(mixTub, 2, 1, 3, TUB.r * 2 + 0.012, 0, TUB.h + 0.013, 0.01);
      g.userData.height = 0.1;
      break;
    }
    case 'shawarma': { // a frosty steel tray of cones lying down
      rbox(0.32, 0.03, 0.24, 0.008, E.steelDark, 0, 0, 0, g);
      for (let i = 0; i < Math.min(n, 4); i++) { // lying along x, base to the right
        const c = frozenCone(); c.rotation.z = Math.PI / 2;
        c.position.set(0.12, 0.085 + Math.floor(i / 2) * 0.1, ((i % 2) - 0.5) * 0.12 + Math.floor(i / 2) * 0.03); g.add(c);
      }
      g.userData.height = 0.12;
      break;
    }
  }
  return shadow(g);
}
