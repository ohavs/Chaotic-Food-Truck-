// The kitchen's containers (user s39: nothing goes into a machine by itself): the patty / bacon trays on the fridge,
// the crate of frozen fries bags by the fryer, the falafel mix tubs, the frozen shawarma cones. Each shows what it
// holds (= the truck's stock). Plus the fries' own things: a fry tray (a lifted basket emptied onto a tray), the
// loose fries under the heat lamp, the stack of empty fries boxes. Bottom-centred, the cook on +z.
import * as THREE from 'three';
import type { KitSupply } from '../data/menu';
import { HE } from '../data/strings';
import { model } from './assets';
import { canvasTex, roundRect, rtlText } from './canvas';
import { EM, rbox } from './equip';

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
/** A fryer basket lifted and emptied onto a steel tray: n portions of fries (burnt = black). */
export function fryTrayMesh(n: number, burnt: boolean): THREE.Object3D {
  const g = new THREE.Group(), E = EM();
  rbox(0.26, 0.022, 0.18, 0.008, E.steel, 0, 0, 0, g);
  const f = fries(10 + n * 9, 0.2, 0.13, burnt, 5 + n, 0.025); f.position.y = 0.016; g.add(f);
  g.userData.height = 0.05;
  return shadow(g);
}
/** Fries cooking in a fryer basket. */
export function basketFries(burnt: boolean): THREE.Object3D { const g = new THREE.Group(); g.add(fries(46, 0.12, 0.1, burnt, 3, 0.03)); return g; }
/** The loose fries under the heat lamp (n portions in the w × d holding tray). */
export function friesHold(n: number, w: number, d: number): THREE.Object3D {
  const g = new THREE.Group();
  if (n > 0) g.add(fries(Math.min(240, 14 + n * 16), w * (0.5 + 0.5 * Math.min(1, n / 8)), d * (0.5 + 0.5 * Math.min(1, n / 8)), false, 11, 0.02 + n * 0.004));
  return g;
}
/** A stack of empty fries boxes (n of them, nested). */
export function fryboxStack(n: number): THREE.Object3D {
  const g = new THREE.Group();
  for (let i = 0; i < n; i++) { const b = model('friesEmpty', 0.11); b.position.y = i * 0.022; b.rotation.y = (i % 3 - 1) * 0.08; g.add(b); }
  return g;
}

// ------------------------------------------------------------ what the containers hold
let bagTex: THREE.Texture | null = null;
/** A frozen fries bag: a soft blue plastic pillow with a printed label. */
export function friesBag(): THREE.Object3D {
  bagTex ??= canvasTex(256, 384, (c, w, h) => {
    const gr = c.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#2a7fd6'); gr.addColorStop(1, '#1a5aa8');
    c.fillStyle = gr; c.fillRect(0, 0, w, h);
    c.fillStyle = 'rgba(255,255,255,.18)'; for (let i = 0; i < 40; i++) c.fillRect(Math.random() * w, Math.random() * h, 2, 2); // frost
    roundRect(c, 24, h * 0.3, w - 48, h * 0.42, 30); c.fillStyle = '#ffd23f'; c.fill();
    c.fillStyle = '#e8a21c'; for (let i = 0; i < 9; i++) { c.save(); c.translate(w / 2 + (i - 4) * 18, h * 0.5); c.rotate((i - 4) * 0.12); c.fillRect(-6, -44, 12, 88); c.restore(); }
    rtlText(c, "צ'יפס", w / 2, h * 0.16, 64, '#fff', { weight: 900, stroke: '#0e3d73' });
    rtlText(c, HE.truck.frozen, w / 2, h * 0.86, 42, '#dff0ff', { weight: 800 });
  });
  const g = new THREE.Group();
  const geo = new THREE.SphereGeometry(1, 20, 12); geo.scale(0.07, 0.022, 0.1);
  const m = new THREE.MeshStandardMaterial({ map: bagTex, roughness: 0.35, color: '#ffffff' });
  const body = new THREE.Mesh(geo, m); body.position.y = 0.022; body.rotation.x = 0; g.add(body);
  // the sealed ends
  for (const z of [-1, 1]) { const s = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.006, 0.02), mat('#1a5aa8', { roughness: 0.4 })); s.position.set(0, 0.022, z * 0.098); g.add(s); }
  g.userData.height = 0.045;
  return shadow(g);
}
/** A tub of falafel mix (green, a scoop mark on top). */
export function mixTub(): THREE.Object3D {
  const g = new THREE.Group();
  const tub = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.044, 0.07, 20, 1, true), mat('#f4f4f0', { roughness: 0.4, side: THREE.DoubleSide })); tub.position.y = 0.035; g.add(tub);
  const base = new THREE.Mesh(new THREE.CircleGeometry(0.044, 20), mat('#e8e8e2')); base.rotation.x = -Math.PI / 2; base.position.y = 0.002; g.add(base);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.052, 0.004, 6, 24), mat('#e3e3dc')); rim.rotation.x = Math.PI / 2; rim.position.y = 0.07; g.add(rim);
  const mix = new THREE.Mesh(new THREE.CircleGeometry(0.049, 20), mat('#6f8f3c', { roughness: 0.95 })); mix.rotation.x = -Math.PI / 2; mix.position.y = 0.062; g.add(mix);
  const lump = new THREE.Mesh(new THREE.SphereGeometry(0.022, 10, 6), mat('#7c9a4a', { roughness: 1 })); lump.scale.y = 0.4; lump.position.set(0.012, 0.064, -0.01); g.add(lump);
  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.0505, 0.047, 0.03, 20, 1, true), mat('#2f7a3a')); band.position.y = 0.035; g.add(band);
  g.userData.height = 0.075;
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
    case 'fries': { // a blue crate of frozen bags, standing in rows
      crate(0.3, 0.12, 0.24, '#2a6fc4', g);
      tag(HE.p.kit.fries, '#1f6fc4', 0.2, 0.05, g, 0.04, 0.122);
      place(() => { const b = friesBag(); b.rotation.x = -1.2; return b; }, 4, 2, 1, 0.068, 0.1, 0, 0.05);
      g.userData.height = 0.13;
      break;
    }
    case 'falafelmix': { // a green crate of tubs
      crate(0.3, 0.09, 0.2, '#3b8a4a', g);
      tag(HE.p.kit.falafelmix, '#2f7a3a', 0.2, 0.045, g, 0.03, 0.102);
      place(mixTub, 3, 2, 2, 0.095, 0.09, 0.074, 0.01);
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
