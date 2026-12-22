// Designed kitchen equipment. No pack has commercial kitchen machines (griddle, fryer, soda fountain, POS, soft-serve,
// ingredient rail), so they are modelled here from rounded / lathed / extruded shapes with brushed-steel, chrome,
// plastic and printed-label textures. Every builder works in local space: the operator stands on +z ("front"),
// y = 0 is the counter top. Real food models from the packs fill the pans.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { LAYERS, type Layer } from '../data/menu';
import { HE } from '../data/strings';
import { model, type ModelName } from './assets';
import { canvasTex, redraw, roundRect, rtlText } from './canvas';

// ------------------------------------------------------------ materials
const noiseTex = (base: string, streak: [number, number], horizontal = true, size = 256) =>
  canvasTex(size, size, (g, w, h) => {
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 900; i++) {
      const a = streak[0] + Math.random() * (streak[1] - streak[0]);
      g.fillStyle = Math.random() < 0.5 ? `rgba(255,255,255,${a})` : `rgba(0,0,0,${a})`;
      const y = Math.random() * h, len = 20 + Math.random() * 160;
      if (horizontal) g.fillRect(Math.random() * w, y, len, 1); else g.fillRect(y, Math.random() * h, 1, len);
    }
  }, [1, 1]);

let _m: ReturnType<typeof makeMats> | null = null;
function makeMats() {
  const brushed = noiseTex('#c8ced5', [0.03, 0.09]);
  const seasoned = canvasTex(512, 256, (g, w, h) => {
    // a well-used griddle: dark steel, darker rings where patties sit, a lighter worn middle
    const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#3a3d42'); gr.addColorStop(1, '#2a2c30');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 26; i++) {
      const x = Math.random() * w, y = Math.random() * h, r = 20 + Math.random() * 40;
      const rg = g.createRadialGradient(x, y, 0, x, y, r); rg.addColorStop(0, 'rgba(20,12,6,.35)'); rg.addColorStop(1, 'rgba(20,12,6,0)');
      g.fillStyle = rg; g.fillRect(x - r, y - r, r * 2, r * 2);
    }
    for (let i = 0; i < 1400; i++) { g.fillStyle = `rgba(255,255,255,${Math.random() * 0.05})`; g.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 6, 1); }
  });
  const grate = canvasTex(128, 128, (g, w, h) => {
    g.fillStyle = '#2b2e33'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#8d949c'; for (let x = 0; x < w; x += 16) g.fillRect(x + 2, 0, 9, h);
  }, [3, 1]);
  const wire = canvasTex(128, 128, (g, w, h) => {
    g.clearRect(0, 0, w, h); g.strokeStyle = '#e4e8ec'; g.lineWidth = 6;
    for (let x = 4; x < w; x += 21) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); }
    for (let y = 4; y < h; y += 21) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
  }, [2, 1]);
  const wood = canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#c28a52'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 70; i++) {
      g.strokeStyle = `rgba(${90 + Math.random() * 40},${50 + Math.random() * 20},20,${0.08 + Math.random() * 0.18})`;
      g.lineWidth = 1 + Math.random() * 3; g.beginPath();
      const y = Math.random() * h; g.moveTo(0, y);
      for (let x = 0; x <= w; x += 32) g.lineTo(x, y + Math.sin(x * 0.03 + i) * 4);
      g.stroke();
    }
  });
  // user s46: "no grey, I don't like it": the kitchen is painted enamel instead of steel: turquoise cabinets / racks /
  // holders (`steel` keeps its name), red machines (the fountain's red), cream porcelain pans; chrome stays for trim
  const enamel = noiseTex('#ffffff', [0.01, 0.035]);
  void brushed;
  return {
    steel: new THREE.MeshStandardMaterial({ color: '#3bb3a6', map: enamel, metalness: 0.12, roughness: 0.34 }),
    steelDark: new THREE.MeshStandardMaterial({ color: '#1f7f7a', map: enamel, metalness: 0.12, roughness: 0.38 }),
    machine: new THREE.MeshStandardMaterial({ color: '#d93a2b', map: enamel, metalness: 0.15, roughness: 0.3 }),
    machineDark: new THREE.MeshStandardMaterial({ color: '#8f1f18', map: enamel, metalness: 0.15, roughness: 0.36 }),
    pan: new THREE.MeshStandardMaterial({ color: '#fbf5e8', metalness: 0.05, roughness: 0.22 }), // cream porcelain
    inner: new THREE.MeshStandardMaterial({ color: '#3a3533', metalness: 0.5, roughness: 0.4 }), // fryer tanks: dark, oily
    chrome: new THREE.MeshStandardMaterial({ color: '#f4f6f8', metalness: 1, roughness: 0.12 }),
    plate: new THREE.MeshStandardMaterial({ map: seasoned, metalness: 0.65, roughness: 0.42 }),
    black: new THREE.MeshStandardMaterial({ color: '#1c1e22', roughness: 0.55 }),
    rubber: new THREE.MeshStandardMaterial({ color: '#2a2c30', roughness: 0.9 }),
    red: new THREE.MeshStandardMaterial({ color: '#d8322a', roughness: 0.35 }),
    white: new THREE.MeshStandardMaterial({ color: '#f7f7f4', roughness: 0.3 }),
    grate: new THREE.MeshStandardMaterial({ map: grate, metalness: 0.7, roughness: 0.4 }),
    wire: new THREE.MeshStandardMaterial({ map: wire, alphaTest: 0.5, side: THREE.DoubleSide, metalness: 0.9, roughness: 0.25 }),
    oil: new THREE.MeshStandardMaterial({ color: '#e0a431', roughness: 0.08, metalness: 0.1, emissive: '#4a2c00', emissiveIntensity: 0.6 }),
    glass: new THREE.MeshPhysicalMaterial({ color: '#d8eef8', roughness: 0.05, transmission: 0, transparent: true, opacity: 0.3, metalness: 0 }),
    wood: new THREE.MeshStandardMaterial({ map: wood, roughness: 0.6 }),
    glow: new THREE.MeshStandardMaterial({ color: '#ff8a2a', emissive: '#ff5a00', emissiveIntensity: 2.2 }),
    lampWarm: new THREE.MeshStandardMaterial({ color: '#ffb36a', emissive: '#ff7a1a', emissiveIntensity: 1.8 }),
  };
}
export const EM = () => (_m ??= makeMats());

// ------------------------------------------------------------ shape helpers
const shadows = <T extends THREE.Object3D>(o: T) => { o.traverse((c) => { if ((c as THREE.Mesh).isMesh) c.castShadow = c.receiveShadow = true; }); return o; };
/** Rounded box, bottom-centred at (x, y, z). */
export function rbox(w: number, h: number, d: number, r: number, m: THREE.Material | THREE.Material[], x = 0, y = 0, z = 0, parent?: THREE.Object3D) {
  const o = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2 - 1e-4, h / 2 - 1e-4, d / 2 - 1e-4)), m);
  o.position.set(x, y + h / 2, z);
  shadows(o); parent?.add(o);
  return o;
}
function cylY(r0: number, r1: number, h: number, m: THREE.Material, x: number, y: number, z: number, parent: THREE.Object3D, seg = 24) {
  const o = new THREE.Mesh(new THREE.CylinderGeometry(r1, r0, h, seg), m);
  o.position.set(x, y + h / 2, z); shadows(o); parent.add(o); return o;
}
function cylZ(r: number, len: number, m: THREE.Material, x: number, y: number, z: number, parent: THREE.Object3D, seg = 20) {
  const o = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, seg), m);
  o.rotation.x = Math.PI / 2; o.position.set(x, y, z); shadows(o); parent.add(o); return o;
}
function cylX(r: number, len: number, m: THREE.Material, x: number, y: number, z: number, parent: THREE.Object3D, seg = 16) {
  const o = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, seg), m);
  o.rotation.z = Math.PI / 2; o.position.set(x, y, z); shadows(o); parent.add(o); return o;
}
/** Plane with a texture, facing +z. */
function decal(w: number, h: number, tex: THREE.Texture, x: number, y: number, z: number, parent: THREE.Object3D, glow = 0) {
  const m = new THREE.MeshStandardMaterial({ map: tex, transparent: true, roughness: 0.4, emissive: glow ? '#ffffff' : '#000000', emissiveMap: glow ? tex : null, emissiveIntensity: glow });
  const o = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m);
  o.position.set(x, y, z); parent.add(o); return o;
}
/** Control knob with a pointer, on a front panel (faces +z). */
function knob(x: number, y: number, z: number, parent: THREE.Object3D, col = '#1c1e22') {
  const pts = [new THREE.Vector2(0, 0), new THREE.Vector2(0.026, 0), new THREE.Vector2(0.024, 0.012), new THREE.Vector2(0.018, 0.026), new THREE.Vector2(0, 0.028)];
  const k = new THREE.Mesh(new THREE.LatheGeometry(pts, 20), new THREE.MeshStandardMaterial({ color: col, roughness: 0.4 }));
  k.rotation.x = Math.PI / 2; k.position.set(x, y, z); parent.add(shadows(k));
  const ptr = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.022, 0.006), EM().white);
  ptr.position.set(x, y + 0.008, z + 0.026); ptr.rotation.z = -0.6; parent.add(ptr);
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.03, 0.036, 24), EM().chrome);
  ring.position.set(x, y, z + 0.001); parent.add(ring);
  return k;
}
/** An open box (no top): walls of thickness t. Used for pans, wells, baskets. */
function openBox(w: number, h: number, d: number, t: number, m: THREE.Material, parent: THREE.Object3D, y = 0) {
  const g = new THREE.Group();
  const add = (bw: number, bh: number, bd: number, x: number, yy: number, z: number) => { const b = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), m); b.position.set(x, yy, z); g.add(shadows(b)); };
  add(w, t, d, 0, t / 2, 0);
  add(w, h, t, 0, h / 2, d / 2 - t / 2); add(w, h, t, 0, h / 2, -d / 2 + t / 2);
  add(t, h, d, w / 2 - t / 2, h / 2, 0); add(t, h, d, -w / 2 + t / 2, h / 2, 0);
  g.position.y = y; parent.add(g); return g;
}
/** A rolled rim around an opening (chrome lip). */
function rim(w: number, d: number, r: number, m: THREE.Material, y: number, parent: THREE.Object3D) {
  cylX(r, w + r * 2, m, 0, y, d / 2, parent, 8); cylX(r, w + r * 2, m, 0, y, -d / 2, parent, 8);
  const a = new THREE.Mesh(new THREE.CylinderGeometry(r, r, d, 8), m); a.rotation.x = Math.PI / 2; a.position.set(w / 2, y, 0); parent.add(a);
  const b = a.clone(); b.position.x = -w / 2; parent.add(b);
}

function label(w: number, h: number, draw: (g: CanvasRenderingContext2D, cw: number, ch: number) => void, px = 256) {
  return canvasTex(px, Math.round(px * h / w), draw);
}

// ------------------------------------------------------------ griddle (flat-top)
/** Flat-top griddle: plate w × d at y = plateY (local), splash guards, grease trough, knobs. */
export function griddle(w: number, d: number, plateY: number) {
  const g = new THREE.Group(), E = EM();
  rbox(w + 0.04, plateY - 0.012, d + 0.1, 0.012, E.machine, 0, 0, 0.02, g); // body
  const plate = new THREE.Mesh(new THREE.BoxGeometry(w - 0.04, 0.012, d - 0.04), E.plate);
  plate.position.set(0, plateY - 0.006, -0.01); plate.receiveShadow = true; g.add(plate);
  // splash guards: back + sides
  rbox(w + 0.04, 0.17, 0.02, 0.006, E.machine, 0, plateY - 0.01, -d / 2 - 0.02, g);
  for (const s of [-1, 1]) {
    const side = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.1, d + 0.04), E.machine);
    side.position.set(s * (w / 2 + 0.012), plateY + 0.035, -0.01); g.add(shadows(side));
  }
  // grease trough along the front
  openBox(w - 0.04, 0.025, 0.05, 0.004, E.machineDark, g, plateY - 0.03).position.z = d / 2 + 0.005;
  // front control panel (hangs over the cabinet) with knobs, pilot light and a badge
  const fz = d / 2 + 0.07;
  rbox(w + 0.04, 0.2, 0.03, 0.01, E.machine, 0, -0.2, fz - 0.015, g);
  const n = 4;
  for (let i = 0; i < n; i++) knob(-w / 2 + (i + 0.5) * (w / n), -0.11, fz + 0.002, g, '#d8322a');
  const pilot = new THREE.Mesh(new THREE.SphereGeometry(0.008, 10, 8), new THREE.MeshStandardMaterial({ color: '#ff7a2a', emissive: '#ff5a00', emissiveIntensity: 2 }));
  pilot.position.set(w / 2 - 0.03, -0.04, fz + 0.002); g.add(pilot);
  return g;
}

// ------------------------------------------------------------ fryer
export interface FryerView { group: THREE.Group; oil: THREE.Mesh[]; baskets: THREE.Group[] }
/** Twin-well fryer. wells = local x of each well. Basket groups are positioned by the caller (in truck space). */
export function fryer(wells: number[], h: number) {
  const g = new THREE.Group(), E = EM(), oil: THREE.Mesh[] = [];
  const x0 = Math.min(...wells) - 0.24, x1 = Math.max(...wells) + 0.24, cx = (x0 + x1) / 2, w = x1 - x0;
  // body: z from -0.29 (wall) to +0.27 (flush with the cabinet fronts); the top band is a frame around open wells
  const zb = -0.29, zf = 0.27, well = { w: 0.32, d: 0.38, z: -0.04 }, band = 0.17;
  rbox(w, h - band, zf - zb, 0.012, E.machine, cx, 0, (zb + zf) / 2, g);
  const slabY = (xa: number, xb: number, za: number, zz: number) => { const m = new THREE.Mesh(new THREE.BoxGeometry(xb - xa, band, zz - za), E.machine); m.position.set((xa + xb) / 2, h - band / 2, (za + zz) / 2); g.add(shadows(m)); };
  const wz0 = well.z - well.d / 2, wz1 = well.z + well.d / 2;
  slabY(x0, x1, wz1, zf); slabY(x0, x1, zb, wz0);
  const xs = [...wells].sort((p, q) => p - q);
  let prev = x0;
  for (const x of xs) { slabY(prev, x - well.w / 2, wz0, wz1); prev = x + well.w / 2; }
  slabY(prev, x1, wz0, wz1);
  // back riser with controls + timer display
  rbox(w, 0.2, 0.06, 0.01, E.machine, cx, h, zb + 0.03, g);
  for (const x of wells) {
    // the well: a dark deep tank, chrome rim, oil surface
    const tank = openBox(well.w, band, well.d, 0.006, E.inner, g, h - band);
    tank.position.x = x; tank.position.z = well.z;
    const r = new THREE.Group(); rim(well.w, well.d, 0.007, E.chrome, h + 0.002, r); r.position.set(x, 0, well.z); g.add(r);
    const o = new THREE.Mesh(new THREE.BoxGeometry(well.w - 0.014, 0.01, well.d - 0.014), E.oil);
    o.position.set(x, h - 0.04, well.z); g.add(o); oil.push(o);
    const disp = label(0.09, 0.04, (c, cw, ch) => { roundRect(c, 0, 0, cw, ch, 12); c.fillStyle = '#0d1a10'; c.fill(); c.font = `900 ${ch * 0.7}px monospace`; c.fillStyle = '#5dff7a'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('3:00', cw / 2, ch / 2 + 2); });
    decal(0.09, 0.04, disp, x - 0.05, h + 0.13, zb + 0.061, g, 0.8);
    knob(x + 0.07, h + 0.12, zb + 0.06, g);
  }
  // front: one plain steel body with air vents at the foot (user s43: no doors / drawers that look like storage, no label)
  const vents = label(0.5, 0.08, (c, cw, ch) => { c.fillStyle = '#1c2026'; for (let i = 0; i < 9; i++) { roundRect(c, cw * (0.06 + i * 0.1), ch * 0.2, cw * 0.06, ch * 0.6, 6); c.fill(); } });
  for (const x of wells) decal(0.3, 0.05, vents, x, 0.14, zf + 0.002, g, 0.9);
  return { group: g, oil, baskets: [] as THREE.Group[] };
}
/** Wire fry basket with a long black handle (pointing +z). Origin = basket centre bottom. */
export function fryBasket() {
  const b = new THREE.Group(), E = EM();
  const w = 0.26, h = 0.13, d = 0.3;
  const sides = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), [E.wire, E.wire, E.wire, E.wire, E.wire, E.wire]);
  (sides.geometry as THREE.BoxGeometry).groups.splice(2, 1); // no top face
  sides.position.y = h / 2; b.add(sides);
  const fr = new THREE.Group(); rim(w, d, 0.006, E.chrome, h, fr); b.add(fr);
  // handle
  const bar = cylZ(0.006, 0.2, E.chrome, 0, h + 0.02, d / 2 + 0.09, b);
  bar.rotation.x = Math.PI / 2 - 0.35;
  const grip = cylZ(0.016, 0.12, E.black, 0, h + 0.06, d / 2 + 0.2, b);
  grip.rotation.x = Math.PI / 2 - 0.35;
  return b;
}

// ------------------------------------------------------------ ingredient rail (open hotel pans with real food)
export interface PanView { group: THREE.Group; pieces: THREE.Object3D[]; tag: THREE.CanvasTexture }
const PAN_FOOD: Partial<Record<Layer | 'bun', { m: ModelName | 'pickle'; size: number; n: number; stack?: boolean }>> = {
  bun: { m: 'bunTop', size: 0.11, n: 6, stack: true },
  cheese: { m: 'cheese', size: 0.1, n: 8, stack: true },
  lettuce: { m: 'lettuce', size: 0.1, n: 7 },
  tomato: { m: 'tomato', size: 0.08, n: 9 },
  onion: { m: 'onion', size: 0.08, n: 9 },
  pickles: { m: 'pickle', size: 0.04, n: 14 },
};
/** One open steel hotel pan sunk into a rail, filled with the ingredient. Squeeze bottles for sauces. */
export function ingredientPan(l: Layer | 'bun', w: number, d: number, lipTag = true, fill?: (l: Layer, w: number, d: number) => THREE.Object3D[]): PanView {
  const g = new THREE.Group(), E = EM(), depth = 0.07, pieces: THREE.Object3D[] = [];
  const sauce = l === 'ketchup' || l === 'mustard';
  // pan standing in the rail housing (the housing is open on top, so the food is visible)
  openBox(w, depth, d, 0.004, E.pan, g, 0.004);
  rim(w, d, 0.005, E.chrome, depth + 0.006, g);
  const rnd = mulberry(l.length * 97 + l.charCodeAt(0));
  if (fill && l !== 'bun') for (const o of fill(l, w, d)) { g.add(o); pieces.push(o); }
  else if (sauce) {
    for (let i = 0; i < 3; i++) {
      const b = model(l === 'ketchup' ? 'ketchup' : 'mustard', 0.16, 'y');
      b.position.set(0, 0.01, (i - 1) * (d / 3.3) + (rnd() - 0.5) * 0.01); b.rotation.y = rnd() * 6;
      g.add(b); pieces.push(b);
    }
  } else {
    const f = PAN_FOOD[l]!;
    for (let i = 0; i < f.n; i++) {
      const o = f.m === 'pickle' ? pickleChip() : model(f.m as ModelName, f.size);
      if (f.stack) {
        // neat overlapping row, like a prep pan
        const k = f.n > 1 ? i / (f.n - 1) : 0.5;
        o.position.set(0, 0.012 + i * 0.006, -d / 2 + 0.05 + k * (d - 0.1));
        o.rotation.set(-0.35, (rnd() - 0.5) * 0.3, 0);
      } else {
        o.position.set((rnd() - 0.5) * (w - 0.07), 0.012 + (i / f.n) * 0.035 + rnd() * 0.012, (rnd() - 0.5) * (d - 0.07));
        o.rotation.set((rnd() - 0.5) * 0.8, rnd() * 6, (rnd() - 0.5) * 0.8);
      }
      g.add(o); pieces.push(o);
    }
  }
  // printed tag on the pan's front lip
  const tag = lipTag ? label(0.16, 0.053, () => {}) : label(0.2, 0.24, () => {});
  if (lipTag) decal(Math.min(0.16, w - 0.012), 0.053, tag, 0, depth / 2 + 0.006, d / 2 + 0.017, g, 0.2);
  return { group: g, pieces, tag };
}
/** The pan's sign: icon of the ingredient, its name, how many are left (red when empty). Portrait tiles get the
 *  icon on top; the small lip tags get name + count only. */
export function drawPanTag(tag: THREE.CanvasTexture, l: Layer | 'bun', n: number, icon?: HTMLImageElement | null) {
  redraw(tag, (c, cw, ch) => {
    const col = l === 'bun' ? '#e0a050' : LAYERS[l].color, name = l === 'bun' ? HE.layers.bun : HE.layers[l];
    const empty = n <= 0;
    if (ch < cw) {
      roundRect(c, 3, 3, cw - 6, ch - 6, 16);
      c.fillStyle = '#fffdf6'; c.fill();
      c.lineWidth = 4; c.strokeStyle = col; c.stroke();
      rtlText(c, name, cw * 0.62, ch / 2 + 2, ch * 0.42, empty ? '#9a9a9a' : '#2b2b2b', { weight: 800 });
      if (!empty) rtlText(c, String(n), cw * 0.17, ch / 2 + 2, ch * 0.5, '#1f9d55', { weight: 900 });
      return;
    }
    const r = cw * 0.1;
    c.save(); c.shadowColor = 'rgba(0,0,0,.3)'; c.shadowBlur = 10; c.shadowOffsetY = 4;
    roundRect(c, 8, 8, cw - 16, ch - 18, r); c.fillStyle = '#fffdf6'; c.fill(); c.restore();
    // coloured header band behind the icon
    c.save(); roundRect(c, 8, 8, cw - 16, ch - 18, r); c.clip();
    const gr = c.createLinearGradient(0, 0, 0, ch * 0.62); gr.addColorStop(0, col); gr.addColorStop(1, shade(col, -0.25));
    c.fillStyle = gr; c.fillRect(0, 0, cw, ch * 0.62);
    c.restore();
    // white plate behind the icon
    c.save(); c.shadowColor = 'rgba(0,0,0,.25)'; c.shadowBlur = 8; c.shadowOffsetY = 3;
    c.beginPath(); c.arc(cw / 2, ch * 0.33, cw * 0.36, 0, Math.PI * 2); c.fillStyle = '#ffffff'; c.fill(); c.restore();
    c.lineWidth = 6; c.strokeStyle = shade(col, -0.35); roundRect(c, 8, 8, cw - 16, ch - 18, r); c.stroke();
    if (icon?.complete && icon.naturalWidth) {
      const s = cw * 0.86; c.save(); if (empty) { c.globalAlpha = 0.3; c.filter = 'grayscale(1)'; } // empty: the picture fades (user s43: no "empty!" text)
      c.drawImage(icon, (cw - s) / 2, ch * 0.33 - s / 2, s, s); c.restore();
    }
    rtlText(c, name, cw / 2, ch * 0.735, Math.min(ch * 0.15, (cw * 1.6) / Math.max(3, name.length)), '#2b2b2b', { weight: 900 });
    // count pill at the bottom (none when out: the faded picture and the empty pan say it)
    if (empty) return;
    const pw = cw * 0.5, ph = ch * 0.13, py = ch * 0.81;
    roundRect(c, (cw - pw) / 2, py, pw, ph, ph / 2); c.fillStyle = '#1f9d55'; c.fill();
    rtlText(c, String(n), cw / 2, py + ph / 2 + 2, ph * 0.8, '#fff', { weight: 900 });
  });
}
function shade(hex: string, k: number) {
  const n = parseInt(hex.slice(1), 16), f = (v: number) => Math.round(Math.max(0, Math.min(255, k < 0 ? v * (1 + k) : v + (255 - v) * k)));
  return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`;
}
/** Pickle chip: a ridged green disc with seeds. */
function pickleChip() {
  const tex = canvasTex(64, 64, (c, w, h) => {
    c.fillStyle = '#6f8f22'; c.fillRect(0, 0, w, h);
    const rg = c.createRadialGradient(w / 2, h / 2, 2, w / 2, h / 2, w / 2); rg.addColorStop(0, '#c9d978'); rg.addColorStop(0.75, '#9bb446'); rg.addColorStop(1, '#4d6a12');
    c.fillStyle = rg; c.beginPath(); c.arc(w / 2, h / 2, w / 2, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#eef2c4'; for (let i = 0; i < 6; i++) { const a = i * 1.05; c.beginPath(); c.ellipse(w / 2 + Math.cos(a) * 11, h / 2 + Math.sin(a) * 11, 3, 2, a, 0, Math.PI * 2); c.fill(); }
  });
  const geo = new THREE.CylinderGeometry(0.02, 0.02, 0.006, 14);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) { const a = Math.atan2(pos.getZ(i), pos.getX(i)); const r = Math.hypot(pos.getX(i), pos.getZ(i)); if (r > 0.015) { const k = 1 + Math.sin(a * 7) * 0.06; pos.setX(i, pos.getX(i) * k); pos.setZ(i, pos.getZ(i) * k); } }
  geo.computeVertexNormals();
  const side = new THREE.MeshStandardMaterial({ color: '#4d6a12', roughness: 0.5 });
  const face = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.35 });
  const o = new THREE.Mesh(geo, [side, face, face]);
  o.castShadow = true;
  o.userData.height = 0.006;
  return o;
}
/** Exported for the burger stack + thumbnails. */
export function pickleLayer() {
  const g = new THREE.Group();
  for (let i = 0; i < 3; i++) { const p = pickleChip(); p.position.set(Math.cos(i * 2.1) * 0.03, 0.003, Math.sin(i * 2.1) * 0.03); p.rotation.y = i; g.add(p); }
  g.userData.height = 0.007;
  return g;
}
/** A zig-zag of sauce (ketchup / mustard) for the burger stack. */
export function sauceLayer(color: string) {
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= 40; i++) { const t = i / 40; pts.push(new THREE.Vector3((t - 0.5) * 0.09, 0.004, Math.sin(t * Math.PI * 5) * 0.025)); }
  const m = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 80, 0.0045, 6), new THREE.MeshStandardMaterial({ color, roughness: 0.25 }));
  const g = new THREE.Group(); g.add(m); g.userData.height = 0.006;
  return g;
}

/** Steel rail (frame) holding a row of pans; x0..x1 along the counter, depth d, centred at z. */
export function panRail(x0: number, x1: number, d: number) {
  const g = new THREE.Group(), E = EM();
  // open housing the pans stand in, with a raised back lip
  const hs = openBox(x1 - x0 + 0.03, 0.082, d + 0.03, 0.006, E.steel, g, 0); hs.position.x = (x0 + x1) / 2;
  rbox(x1 - x0 + 0.03, 0.14, 0.015, 0.005, E.steel, (x0 + x1) / 2, 0, -d / 2 - 0.01, g);
  return g;
}

// ------------------------------------------------------------ soda fountain (+ ice bin)
/** Countertop drink fountain. valves = local x of each valve (with its flavor colour + name), front at +z. */
export function sodaFountain(x0: number, x1: number, d: number, h: number, valves: { x: number; col: string; name: string }[]) {
  const g = new THREE.Group(), E = EM(), cx = (x0 + x1) / 2, w = x1 - x0;
  rbox(w, h, d, 0.03, E.steelDark, cx, 0, 0, g);
  // backlit merchandising panel
  const merch = label(w, 0.2, (c, cw, ch) => {
    const gr = c.createLinearGradient(0, 0, cw, 0); gr.addColorStop(0, '#0e2a4a'); gr.addColorStop(1, '#16466e');
    roundRect(c, 0, 0, cw, ch, 24); c.fillStyle = gr; c.fill();
    valves.forEach((v) => {
      const x = ((v.x - x0) / w) * cw;
      c.fillStyle = v.col; c.beginPath(); c.arc(x, ch * 0.42, ch * 0.26, 0, Math.PI * 2); c.fill();
      c.lineWidth = 6; c.strokeStyle = '#fff'; c.stroke();
      rtlText(c, v.name, x, ch * 0.85, ch * 0.17, '#fff', { weight: 800 });
    });
  }, 512);
  decal(w - 0.04, 0.2, merch, cx, h - 0.14, d / 2 + 0.002, g, 0.9);
  const heads: THREE.Group[] = []; // one per valve (g.userData.valves: a flavor not unlocked yet has none)
  for (const v of valves) {
    const vg = new THREE.Group(); g.add(vg); heads.push(vg);
    rbox(0.1, 0.09, 0.08, 0.02, E.chrome, v.x, h - 0.38, d / 2 + 0.02, vg);
    const lever = rbox(0.02, 0.09, 0.015, 0.006, E.black, v.x, h - 0.46, d / 2 + 0.07, vg); lever.rotation.x = 0.25;
    const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.016, 0.03, 12), E.chrome);
    tip.position.set(v.x, h - 0.4, d / 2 + 0.035); vg.add(tip);
    // colour button
    const b = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.01, 16), new THREE.MeshStandardMaterial({ color: v.col, emissive: v.col, emissiveIntensity: 0.5 }));
    b.rotation.x = Math.PI / 2; b.position.set(v.x, h - 0.3, d / 2 + 0.065); vg.add(b);
  }
  g.userData.valves = heads;
  // drip tray with grate
  rbox(w - 0.06, 0.03, 0.18, 0.008, E.steel, cx, 0, d / 2 + 0.08, g);
  const gr = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.1, 0.15), E.grate);
  gr.rotation.x = -Math.PI / 2; gr.position.set(cx, 0.031, d / 2 + 0.08); g.add(gr);
  return g;
}
/** A drawn snowflake (icons are paths, never font glyphs). */
function snowflake(c: CanvasRenderingContext2D, x: number, y: number, s: number, col: string) {
  c.save(); c.translate(x, y); c.strokeStyle = col; c.lineWidth = s * 0.14; c.lineCap = 'round';
  for (let i = 0; i < 3; i++) { c.save(); c.rotate((i * Math.PI) / 3); c.beginPath(); c.moveTo(0, -s / 2); c.lineTo(0, s / 2); c.moveTo(-s * 0.15, -s * 0.36); c.lineTo(0, -s * 0.22); c.lineTo(s * 0.15, -s * 0.36); c.moveTo(-s * 0.15, s * 0.36); c.lineTo(0, s * 0.22); c.lineTo(s * 0.15, s * 0.36); c.stroke(); c.restore(); }
  c.restore();
}
/** The drinks fountain (user s42): a vintage red soda machine, 1950s style. Cream header with a badge over every
 *  tap, chrome bands, lever taps with ball knobs; the first tap (ice: true) is the ice chute. Origin = the bottom
 *  middle of its back; faces +z. userData.valves = one group per tap (gated by the view). */
export function vintageFountain(x0: number, x1: number, d: number, h: number, taps: { x: number; col: string; name: string; ice?: boolean }[]) {
  const g = new THREE.Group(), E = EM(), cx = (x0 + x1) / 2, w = x1 - x0;
  const red = new THREE.MeshPhysicalMaterial({ color: '#c3141c', roughness: 0.28, clearcoat: 1, clearcoatRoughness: 0.12 });
  const cream = new THREE.MeshStandardMaterial({ color: '#fbf0d8', roughness: 0.5 });
  rbox(w, h, d, 0.05, red, cx, 0, 0, g);
  rbox(w + 0.02, 0.03, d + 0.02, 0.012, E.chrome, cx, h - 0.015, 0, g); // the chrome crown
  rbox(w + 0.02, 0.025, d + 0.02, 0.01, E.chrome, cx, 0.02, 0, g); // the chrome foot band
  rbox(w - 0.02, 0.012, 0.02, 0.005, E.chrome, cx, h - 0.27, d / 2, g); // a chrome strip under the header
  // the cream header: a red script band on top, a round badge over each tap with its name
  const head = label(w, 0.22, (c, cw, ch) => {
    roundRect(c, 0, 0, cw, ch, 30); c.fillStyle = '#fbf0d8'; c.fill();
    c.fillStyle = '#c3141c'; c.fillRect(0, 0, cw, ch * 0.08); c.fillRect(0, ch * 0.92, cw, ch * 0.08);
    for (const t of taps) {
      const x = ((t.x - x0) / w) * cw, y = ch * 0.4, r = ch * 0.24;
      c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fillStyle = t.ice ? '#e4f4ff' : t.col; c.fill();
      c.lineWidth = 8; c.strokeStyle = '#c3141c'; c.stroke();
      c.lineWidth = 3; c.strokeStyle = '#fff'; c.beginPath(); c.arc(x, y, r - 9, 0, Math.PI * 2); c.stroke();
      if (t.ice) snowflake(c, x, y, r * 1.2, '#2b8fd6');
      rtlText(c, t.name, x, ch * 0.8, ch * 0.15, '#7a0c10', { weight: 900 });
    }
  }, 768);
  decal(w - 0.06, 0.22, head, cx, h - 0.15, d / 2 + 0.003, g, 0.25);
  const heads: THREE.Group[] = [];
  const knob = new THREE.MeshPhysicalMaterial({ color: '#f6efe2', roughness: 0.2, clearcoat: 1 });
  for (const t of taps) {
    const vg = new THREE.Group(); g.add(vg); heads.push(vg);
    const ty = h - 0.42;
    if (t.ice) { // the ice chute: a wide chrome mouth, a blue push plate
      rbox(0.11, 0.1, 0.09, 0.02, E.chrome, t.x, ty - 0.02, d / 2 + 0.02, vg);
      rbox(0.07, 0.03, 0.06, 0.01, E.black, t.x, ty - 0.035, d / 2 + 0.05, vg);
      const plate = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.07, 0.012), new THREE.MeshStandardMaterial({ color: '#2b8fd6', roughness: 0.4 }));
      plate.position.set(t.x, ty + 0.1, d / 2 + 0.01); vg.add(plate);
    } else { // a lever tap: chrome body, spout, a tall lever with a cream ball knob, a colour button
      rbox(0.07, 0.08, 0.07, 0.02, E.chrome, t.x, ty, d / 2 + 0.03, vg);
      const sp = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.014, 0.045, 12), E.chrome); sp.position.set(t.x, ty - 0.02, d / 2 + 0.05); vg.add(sp);
      const lever = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.009, 0.1, 10), E.chrome); // (ends under the header: the names stay readable)
      lever.position.set(t.x, ty + 0.1, d / 2 + 0.07); lever.rotation.x = -0.25; vg.add(lever);
      const ball = new THREE.Mesh(new THREE.SphereGeometry(0.019, 16, 12), knob); ball.position.set(t.x, ty + 0.15, d / 2 + 0.083); vg.add(ball);
      const b = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.01, 16), new THREE.MeshStandardMaterial({ color: t.col, emissive: t.col, emissiveIntensity: 0.4 }));
      b.rotation.x = Math.PI / 2; b.position.set(t.x, ty + 0.035, d / 2 + 0.068); vg.add(b);
    }
  }
  g.userData.valves = heads;
  // the chrome drip tray with its grate
  rbox(w - 0.04, 0.03, 0.18, 0.008, E.chrome, cx, 0, d / 2 + 0.08, g);
  const gr = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.08, 0.15), E.grate);
  gr.rotation.x = -Math.PI / 2; gr.position.set(cx, 0.031, d / 2 + 0.08); g.add(gr);
  void cream;
  return g;
}
/** Tall plastic cups nested in a stack on a chrome ring (user s42), n of them (the stock): the stack gets shorter. */
const CUP = { h: 0.15, r0: 0.028, r1: 0.041, nest: 0.012 };
export function cupStack(n: number) {
  const g = new THREE.Group(), E = EM();
  const plastic = new THREE.MeshPhysicalMaterial({ color: '#f3f7f9', roughness: 0.25, transparent: true, opacity: 0.72, side: THREE.DoubleSide });
  cylY(0.05, 0.05, 0.012, E.chrome, 0, 0, 0, g);
  const k = Math.max(0, Math.min(16, n));
  if (!k) return g;
  const wall = new THREE.Mesh(new THREE.CylinderGeometry(CUP.r1, CUP.r0, CUP.h, 24, 1, true), plastic); wall.position.y = 0.012 + CUP.h / 2; g.add(wall);
  const rimG = new THREE.TorusGeometry(CUP.r1, 0.0025, 6, 24);
  for (let i = 0; i < k; i++) { const r = new THREE.Mesh(rimG, plastic); r.rotation.x = Math.PI / 2; r.position.y = 0.012 + CUP.h + i * CUP.nest; g.add(r); }
  if (k > 1) { const top = new THREE.Mesh(new THREE.CylinderGeometry(CUP.r1, CUP.r1 * 0.99, (k - 1) * CUP.nest, 24, 1, true), plastic); top.position.y = 0.012 + CUP.h + ((k - 1) * CUP.nest) / 2; g.add(top); }
  const band = new THREE.Mesh(new THREE.CylinderGeometry(CUP.r0 + 0.006, CUP.r0 + 0.002, 0.04, 24, 1, true), new THREE.MeshStandardMaterial({ color: '#c3141c', roughness: 0.5 }));
  band.position.y = 0.012 + 0.05; g.add(band);
  return g;
}
/** Holders that stay when they run empty (user s43: no "0" pills; an empty holder says it). A steel caddy for the
 *  stack of empty fries boxes: base, a tall back, low sides, open towards the cook (+z). Origin = its floor. */
export function boxCaddy(w = 0.17, d = 0.17, h = 0.2) {
  const g = new THREE.Group(), E = EM(), t = 0.006;
  rbox(w, t, d, 0.002, E.machine, 0, 0, 0, g);
  rbox(w, h, t, 0.002, E.machine, 0, 0, -d / 2 + t / 2, g);
  for (const sx of [-1, 1]) rbox(t, 0.06, d, 0.002, E.machine, sx * (w / 2 - t / 2), 0, 0, g);
  rbox(w, 0.012, t, 0.003, E.chrome, 0, h - 0.012, -d / 2 + t, g); // a rolled top edge
  return g;
}
/** A shallow steel tray with a lip, for a pack of wrapping paper (w × w). Origin = its floor. */
export function paperTray(w = 0.27) {
  // user s46: an empty flat tray read as "a grey board": now a red holder with a back and side cheeks, like a
  // napkin / paper dispenser, so it reads as "the paper lives here" even when it's empty
  const g = new THREE.Group(), E = EM(), t = 0.008;
  rbox(w, t, w, 0.003, E.machine, 0, 0, 0, g);
  rbox(w, 0.11, t, 0.003, E.machine, 0, 0, -w / 2 + t / 2, g);
  for (const sx of [-1, 1]) {
    const cheek = new THREE.Shape(); cheek.moveTo(-w / 2, 0); cheek.lineTo(w / 2, 0); cheek.lineTo(w / 2, 0.025); cheek.lineTo(-w / 2, 0.11); cheek.lineTo(-w / 2, 0);
    const geo = new THREE.ExtrudeGeometry(cheek, { depth: t, bevelEnabled: false }); geo.rotateY(Math.PI / 2);
    const m = new THREE.Mesh(geo, E.machine); m.position.set(sx * (w / 2) - (sx > 0 ? t : 0), 0, 0); g.add(shadows(m));
  }
  cylX(0.006, w - 0.03, E.chrome, 0, 0.115, -w / 2 + 0.006, g);
  return g;
}
/** A round steel tray for the pile of pitas. Origin = its floor. */
export function roundTray(r = 0.12) {
  const g = new THREE.Group(), E = EM();
  cylY(r, r, 0.004, E.steel, 0, 0, 0, g, 32);
  const lip = new THREE.Mesh(new THREE.TorusGeometry(r, 0.004, 6, 40), E.chrome); lip.rotation.x = Math.PI / 2; lip.position.y = 0.006; g.add(lip);
  return g;
}
/** The fries holding station (user s42): a steel dump unit with two wells under a heat-lamp canopy on two chrome
 *  posts (glowing heat rods, an orange glow on the wells). Origin = the middle of its base; faces +z. userData:
 *  lid2 = the cover on the second well (shown until the upgrade), rods = the glowing rods. */
/** The heat-lamp holding station (user s42; s48: n wells side by side, `pitch` apart, one per fried side + the upgrade).
 *  Origin = its middle, bottom; the cook on +z. */
export function fryHolder(n = 2, pitch = 0.3, d = 0.42) {
  const g = new THREE.Group(), E = EM(), w = n * pitch + 0.04;
  rbox(w, 0.05, d, 0.012, E.machine, 0, 0, 0, g);
  for (let i = 0; i < n; i++) { // the wells
    const wl = new THREE.Group(); wl.position.set(-w / 2 + 0.02 + pitch * (i + 0.5), 0.03, 0.02); g.add(wl);
    openBox(pitch - 0.04, 0.06, d - 0.1, 0.005, E.machine, wl, 0);
    const grate = new THREE.Mesh(new THREE.PlaneGeometry(pitch - 0.06, d - 0.12), E.grate); grate.rotation.x = -Math.PI / 2; grate.position.y = 0.008; wl.add(grate);
  }
  // the canopy: posts at the back, a hood leaning forward, two heat rods under it
  for (const sx of [-1, 1]) cylY(0.01, 0.01, 0.5, E.chrome, (sx * (w - 0.04)) / 2, 0.05, -d / 2 + 0.03, g, 12);
  const hood = new THREE.Group(); hood.position.set(0, 0.55, -d / 2 + 0.03); hood.rotation.x = 0.18; g.add(hood);
  rbox(w + 0.02, 0.05, d * 0.85, 0.012, E.machineDark, 0, 0, d * 0.42, hood);
  const rods: THREE.Mesh[] = [];
  for (const z of [0.2, 0.3]) {
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, w - 0.08, 10), E.lampWarm);
    rod.rotation.z = Math.PI / 2; rod.position.set(0, -0.008, z); hood.add(rod); rods.push(rod);
  }
  const sw = Math.min(0.26, w - 0.06);
  const sign = label(sw, 0.05, (c, cw, ch) => { roundRect(c, 0, 0, cw, ch, 14); c.fillStyle = '#c3141c'; c.fill(); rtlText(c, 'חימום', cw / 2, ch / 2 + 2, ch * 0.62, '#fff', { weight: 900 }); });
  decal(sw, 0.05, sign, 0, 0.025, d * 0.85 + 0.007, hood, 0.4);
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.06, d - 0.12), new THREE.MeshBasicMaterial({ color: '#ff8a2a', transparent: true, opacity: 0.12, blending: THREE.AdditiveBlending, depthWrite: false }));
  glow.rotation.x = -Math.PI / 2; glow.position.set(0, 0.075, 0.02); g.add(glow);
  g.userData.rods = rods;
  return g;
}
export function iceBin(w: number, h: number, d: number) {
  const g = new THREE.Group(), E = EM();
  rbox(w, h, d, 0.025, E.machine, 0, 0, 0, g);
  const lid = rbox(w - 0.02, 0.03, d * 0.6, 0.012, E.white, 0, h, -d * 0.15, g); void lid;
  // dispenser chute + push plate + "ICE" badge
  rbox(0.08, 0.07, 0.05, 0.015, E.chrome, 0, h * 0.48, d / 2 + 0.02, g);
  rbox(0.1, 0.06, 0.01, 0.005, E.black, 0, h * 0.62, d / 2 + 0.005, g);
  const badge = label(0.12, 0.05, (c, cw, ch) => { roundRect(c, 2, 2, cw - 4, ch - 4, 14); c.fillStyle = '#2b8fd6'; c.fill(); rtlText(c, 'קרח ❄', cw / 2, ch / 2 + 2, ch * 0.55, '#fff', { weight: 900 }); });
  decal(0.12, 0.05, badge, 0, h * 0.82, d / 2 + 0.003, g, 0.4);
  return g;
}
/** Inverted cup stacks in chrome tubes. */
export function cupDispenser(cup: () => THREE.Object3D) {
  const g = new THREE.Group(), E = EM();
  rbox(0.24, 0.02, 0.14, 0.006, E.machine, 0, 0, 0, g);
  for (const x of [-0.06, 0.06]) {
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.18, 20, 1, true), new THREE.MeshStandardMaterial({ color: '#cfe8f3', transparent: true, opacity: 0.35, side: THREE.DoubleSide, roughness: 0.1 }));
    tube.position.set(x, 0.11, 0); g.add(tube);
    cylY(0.05, 0.05, 0.012, E.chrome, x, 0.2, 0, g);
    for (let i = 0; i < 4; i++) { const c = cup(); c.rotation.x = Math.PI; c.position.set(x, 0.17 - i * 0.03 + 0.09, 0); g.add(c); }
  }
  return g;
}

// ------------------------------------------------------------ soft serve
export function softServe() {
  const g = new THREE.Group(), E = EM();
  rbox(0.46, 0.62, 0.36, 0.04, E.white, 0, 0, 0, g);
  rbox(0.46, 0.1, 0.36, 0.04, new THREE.MeshStandardMaterial({ color: '#ff8cc6', roughness: 0.35 }), 0, 0.62, 0, g);
  // hopper lids on top
  for (const x of [-0.11, 0.11]) cylY(0.07, 0.07, 0.02, E.chrome, x, 0.72, -0.03, g);
  // freezing door with two flavour heads + a twist head
  rbox(0.38, 0.16, 0.04, 0.02, E.chrome, 0, 0.3, 0.19, g);
  for (const [x, col] of [[-0.11, '#fff3d6'], [0, '#f5e6c8'], [0.11, '#6b3b1f']] as [number, string][]) {
    const spout = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.014, 0.06, 12), E.chrome);
    spout.position.set(x, 0.27, 0.23); g.add(spout);
    const handle = rbox(0.018, 0.12, 0.016, 0.006, E.black, x, 0.36, 0.235, g); handle.rotation.x = 0.4;
    const dot = new THREE.Mesh(new THREE.SphereGeometry(0.012, 10, 8), new THREE.MeshStandardMaterial({ color: col, roughness: 0.4 }));
    dot.position.set(x, 0.43, 0.265); g.add(dot);
  }
  // control panel + drip tray
  decal(0.3, 0.07, label(0.3, 0.07, (c, cw, ch) => {
    roundRect(c, 0, 0, cw, ch, 18); c.fillStyle = '#1b1f2a'; c.fill();
    rtlText(c, 'גלידה אמריקאית', cw * 0.62, ch / 2 + 2, ch * 0.36, '#ffd6ec', { weight: 800 });
    c.fillStyle = '#5dff7a'; c.beginPath(); c.arc(cw * 0.12, ch / 2, ch * 0.14, 0, Math.PI * 2); c.fill();
  }, 512), 0, 0.53, 0.182, g, 0.6);
  rbox(0.4, 0.03, 0.14, 0.01, E.machine, 0, 0.08, 0.24, g);
  const gr = new THREE.Mesh(new THREE.PlaneGeometry(0.36, 0.11), E.grate); gr.rotation.x = -Math.PI / 2; gr.position.set(0, 0.111, 0.24); g.add(gr);
  return g;
}

// ------------------------------------------------------------ POS register + manager tablet
/** The kitchen order printer (a small thermal receipt printer): the slips come out of the slot on top. */
export function slipPrinter() {
  const g = new THREE.Group(), E = EM();
  const body = new THREE.MeshStandardMaterial({ color: '#e9eaee', roughness: 0.45 });
  rbox(0.15, 0.09, 0.19, 0.02, body, 0, 0, 0, g);
  rbox(0.14, 0.02, 0.11, 0.012, new THREE.MeshStandardMaterial({ color: '#3b3f49', roughness: 0.4 }), 0, 0.085, 0.03, g); // the lid
  rbox(0.1, 0.006, 0.012, 0.002, E.black, 0, 0.09, -0.03, g); // the paper slot
  const led = new THREE.Mesh(new THREE.SphereGeometry(0.006, 8, 6), new THREE.MeshStandardMaterial({ color: '#39d26b', emissive: '#39d26b', emissiveIntensity: 1.5 }));
  led.position.set(0.05, 0.06, -0.096); g.add(led);
  return g;
}

export function posTerminal() {
  const g = new THREE.Group(), E = EM();
  // cash drawer base
  rbox(0.4, 0.09, 0.36, 0.015, E.black, 0, 0, 0, g);
  cylX(0.006, 0.12, E.chrome, 0, 0.045, 0.185, g);
  // swivel stand + customer-facing touch screen
  cylY(0.03, 0.025, 0.12, E.steelDark, 0, 0.09, 0, g);
  const scr = new THREE.Group(); scr.position.set(0, 0.25, 0.02); scr.rotation.x = 0.35; g.add(scr);
  rbox(0.34, 0.24, 0.025, 0.015, E.black, 0, -0.12, 0, scr);
  const ui = label(0.3, 0.2, (c, cw, ch) => {
    c.fillStyle = '#f3f5fa'; c.fillRect(0, 0, cw, ch);
    c.fillStyle = '#ff6a3d'; c.fillRect(0, 0, cw, ch * 0.16);
    rtlText(c, 'הזמנה חדשה', cw - 12, ch * 0.08, ch * 0.09, '#fff', { weight: 800, align: 'right' });
    const cols = ['#ffd23f', '#3bc45a', '#4a8cff', '#ff8a1c', '#e5372b', '#8a6cff'];
    for (let i = 0; i < 6; i++) { const x = 12 + (i % 3) * (cw - 24) / 3, y = ch * 0.22 + Math.floor(i / 3) * ch * 0.3; roundRect(c, x + 4, y, (cw - 24) / 3 - 8, ch * 0.26, 10); c.fillStyle = cols[i]; c.fill(); }
    roundRect(c, 12, ch * 0.84, cw - 24, ch * 0.12, 10); c.fillStyle = '#1f9d55'; c.fill();
    rtlText(c, 'לתשלום ✓', cw / 2, ch * 0.9, ch * 0.08, '#fff', { weight: 900 });
  }, 384);
  decal(0.31, 0.21, ui, 0, 0, 0.014, scr, 0.85);
  // receipt printer with a curl of paper
  rbox(0.1, 0.08, 0.12, 0.02, E.white, 0.16, 0.09, -0.08, g);
  const paper = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.07, 16, 1, true, 0, Math.PI * 1.3), new THREE.MeshStandardMaterial({ color: '#ffffff', side: THREE.DoubleSide, roughness: 0.9 }));
  paper.rotation.z = Math.PI / 2; paper.position.set(0.16, 0.19, -0.05); g.add(paper);
  return g;
}
/** The staff-meal order kiosk (outside by the hatch, only during the meal): a standing totem with a big portrait
 *  touch screen facing +z, a coral body with a cream stripe, a little roof sign on top. */
export function orderKiosk(title: string, sub: string, cta: string) {
  const g = new THREE.Group(), E = EM();
  const coral = new THREE.MeshStandardMaterial({ color: '#ff6a3d', roughness: 0.4 });
  const cream = new THREE.MeshStandardMaterial({ color: '#fff3dc', roughness: 0.5 });
  rbox(0.62, 0.06, 0.48, 0.02, E.steelDark, 0, 0, 0, g); // floor plate
  rbox(0.5, 1.5, 0.3, 0.06, coral, 0, 0.06, -0.02, g); // body
  rbox(0.52, 0.12, 0.32, 0.03, cream, 0, 0.42, -0.02, g); // stripe
  rbox(0.3, 0.05, 0.06, 0.02, E.black, 0, 0.75, 0.13, g); // receipt slot
  const scr = new THREE.Group(); scr.position.set(0, 0.92, 0.15); g.add(scr); // flush on the front, above the stripe
  rbox(0.46, 0.6, 0.04, 0.03, E.black, 0, 0, 0, scr);
  const ui = label(0.4, 0.54, (c, cw, ch) => {
    const gr = c.createLinearGradient(0, 0, 0, ch); gr.addColorStop(0, '#fff8ec'); gr.addColorStop(1, '#ffe7c7');
    c.fillStyle = gr; c.fillRect(0, 0, cw, ch);
    c.fillStyle = '#ff6a3d'; c.fillRect(0, 0, cw, ch * 0.15);
    rtlText(c, title, cw / 2, ch * 0.075, ch * 0.062, '#fff', { weight: 900 });
    rtlText(c, sub, cw / 2, ch * 0.2, ch * 0.034, '#7a4a2a', { weight: 700 });
    const cols = ['#ffd23f', '#3bc45a', '#4a8cff', '#ff8a1c', '#e5372b', '#8a6cff'];
    for (let i = 0; i < 6; i++) {
      const x = cw * 0.08 + (i % 2) * cw * 0.44, y = ch * 0.27 + Math.floor(i / 2) * ch * 0.17;
      roundRect(c, x, y, cw * 0.4, ch * 0.14, 14); c.fillStyle = '#ffffff'; c.fill();
      c.beginPath(); c.arc(x + cw * 0.2, y + ch * 0.07, ch * 0.045, 0, Math.PI * 2); c.fillStyle = cols[i]; c.fill();
    }
    roundRect(c, cw * 0.1, ch * 0.8, cw * 0.8, ch * 0.12, 18); c.fillStyle = '#1f9d55'; c.fill();
    rtlText(c, cta, cw / 2, ch * 0.86, ch * 0.055, '#fff', { weight: 900 });
  }, 384);
  decal(0.4, 0.54, ui, 0, 0.3, 0.022, scr, 0.9);
  // a little sign on top
  const top = label(0.56, 0.16, (c, cw, ch) => {
    c.fillStyle = '#2b2f3a'; roundRect(c, 0, 0, cw, ch, 16); c.fill();
    rtlText(c, title, cw / 2, ch / 2, ch * 0.5, '#ffd23f', { weight: 900 });
  }, 384);
  rbox(0.58, 0.18, 0.06, 0.03, E.black, 0, 1.6, -0.02, g);
  decal(0.56, 0.16, top, 0, 1.69, 0.015, g, 1.2);
  return g;
}
export function managerTablet() {
  const g = new THREE.Group(), E = EM();
  rbox(0.16, 0.012, 0.12, 0.006, E.steelDark, 0, 0, 0, g);
  const arm = rbox(0.03, 0.14, 0.02, 0.008, E.steelDark, 0, 0, -0.03, g); arm.rotation.x = -0.25;
  const pad = new THREE.Group(); pad.position.set(0, 0.2, 0); pad.rotation.x = -0.45; g.add(pad);
  rbox(0.34, 0.24, 0.014, 0.018, E.black, 0, -0.12, 0, pad);
  const ui = label(0.31, 0.21, (c, cw, ch) => {
    const gr = c.createLinearGradient(0, 0, 0, ch); gr.addColorStop(0, '#ff8a4c'); gr.addColorStop(1, '#ff5a6a');
    c.fillStyle = gr; c.fillRect(0, 0, cw, ch);
    const cols = ['#18b5a4', '#4a8cff', '#ff6a3d', '#f5a623'];
    for (let i = 0; i < 4; i++) { const x = cw * 0.1 + (i % 2) * cw * 0.42, y = ch * 0.18 + Math.floor(i / 2) * ch * 0.42; roundRect(c, x, y, cw * 0.36, ch * 0.34, 18); c.fillStyle = '#ffffff'; c.fill(); roundRect(c, x + cw * 0.12, y + ch * 0.06, cw * 0.12, ch * 0.14, 10); c.fillStyle = cols[i]; c.fill(); }
  }, 384);
  decal(0.31, 0.21, ui, 0, 0, 0.008, pad, 0.9);
  return g;
}

// ------------------------------------------------------------ misc
/** Heat lamp: a steel hood with a glowing strip underneath. */
export function heatLamp(len: number) {
  const g = new THREE.Group(), E = EM();
  rbox(len, 0.05, 0.16, 0.02, E.machineDark, 0, 0, 0, g);
  const strip = new THREE.Mesh(new THREE.PlaneGeometry(len - 0.06, 0.08), E.lampWarm);
  strip.rotation.x = Math.PI / 2; strip.position.y = -0.001; g.add(strip);
  return { group: g, strip };
}
/** Wooden cutting board with rounded corners, grain and a hang hole. */
export function cuttingBoard(w: number, d: number) {
  const s = new THREE.Shape(), r = 0.03, x = -w / 2, z = -d / 2;
  s.moveTo(x + r, z); s.lineTo(x + w - r, z); s.quadraticCurveTo(x + w, z, x + w, z + r); s.lineTo(x + w, z + d - r);
  s.quadraticCurveTo(x + w, z + d, x + w - r, z + d); s.lineTo(x + r, z + d); s.quadraticCurveTo(x, z + d, x, z + d - r);
  s.lineTo(x, z + r); s.quadraticCurveTo(x, z, x + r, z);
  const hole = new THREE.Path(); hole.absarc(x + w - 0.04, 0, 0.012, 0, Math.PI * 2, true); s.holes.push(hole);
  const geo = new THREE.ExtrudeGeometry(s, { depth: 0.022, bevelEnabled: true, bevelThickness: 0.003, bevelSize: 0.004, bevelSegments: 2 });
  geo.rotateX(Math.PI / 2); geo.translate(0, 0.025, 0);
  const uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 2.2, uv.getY(i) * 2.2);
  return shadows(new THREE.Mesh(geo, EM().wood));
}
/** Under-counter fridge door: brushed steel, gasket, bar handle, temperature display. */
export function fridgeDoor(w: number, h: number, temp = '3°C') {
  const g = new THREE.Group(), E = EM();
  rbox(w + 0.02, h + 0.02, 0.02, 0.006, E.rubber, 0, -0.01, -0.005, g);
  rbox(w, h, 0.035, 0.01, E.steel, 0, 0, 0, g);
  cylX(0.012, w * 0.7, E.chrome, 0, h - 0.07, 0.05, g);
  for (const s of [-1, 1]) { const p = cylZ(0.008, 0.035, E.chrome, s * w * 0.33, h - 0.07, 0.032, g); void p; }
  const disp = label(0.1, 0.04, (c, cw, ch) => { roundRect(c, 0, 0, cw, ch, 10); c.fillStyle = '#0b1420'; c.fill(); c.font = `800 ${ch * 0.62}px monospace`; c.fillStyle = '#6cc8ff'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(temp, cw / 2, ch / 2 + 2); });
  decal(0.1, 0.04, disp, w * 0.3, h - 0.14, 0.019, g, 0.9);
  return g;
}
/** An under-counter cold unit (user s41: what's kept cold lives inside): a steel shell w × h × d with a white liner, a
 *  wire shelf at `shelf` (height over its floor; none = no shelf), a cool light under the top, and a glass door in a
 *  steel frame with a bar handle and the temperature display, so what's inside shows. Faces +z; origin = the middle
 *  of its front face, at the bottom. */
export function coldUnit(w: number, h: number, d: number, temp: string, shelf?: number) {
  const g = new THREE.Group(), E = EM(), t = 0.02;
  const liner = new THREE.MeshStandardMaterial({ color: '#eef3f6', roughness: 0.35, metalness: 0.05, emissive: '#e8f4ff', emissiveIntensity: 0.28 }); // lit from the lamp strip
  const add = (bw: number, bh: number, bd: number, x: number, y: number, z: number, m: THREE.Material) => { const b = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), m); b.position.set(x, y, z); g.add(shadows(b)); return b; };
  // the shell (steel outside: sides, floor, top, back) and the white liner inside it
  add(t, h, d, -w / 2 + t / 2, h / 2, -d / 2, E.steel); add(t, h, d, w / 2 - t / 2, h / 2, -d / 2, E.steel);
  add(w, t, d, 0, t / 2, -d / 2, E.steel); add(w, t, d, 0, h - t / 2, -d / 2, E.steel);
  add(w, h, t, 0, h / 2, -d + t / 2, E.steel);
  add(0.004, h - 2 * t, d - t, -w / 2 + t + 0.002, h / 2, -d / 2 + t / 2, liner); add(0.004, h - 2 * t, d - t, w / 2 - t - 0.002, h / 2, -d / 2 + t / 2, liner);
  add(w - 2 * t, 0.004, d - t, 0, t + 0.002, -d / 2 + t / 2, liner); add(w - 2 * t, 0.004, d - t, 0, h - t - 0.002, -d / 2 + t / 2, liner);
  add(w - 2 * t, h - 2 * t, 0.004, 0, h / 2, -d + t + 0.002, liner);
  if (shelf !== undefined) { // a wire shelf: a frame + rods front to back
    const wire = E.chrome;
    for (const z of [-d + t + 0.02, -0.03]) cylX(0.004, w - 2 * t, wire, 0, shelf, z, g, 6);
    for (let x = -w / 2 + t + 0.03; x < w / 2 - t; x += 0.035) cylZ(0.0025, d - t - 0.05, wire, x, shelf + 0.004, -d / 2 + t / 2 - 0.005, g, 5);
  }
  const lamp = new THREE.Mesh(new THREE.BoxGeometry(w * 0.6, 0.01, 0.025), new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: '#dff2ff', emissiveIntensity: 1.2 }));
  lamp.position.set(0, h - t - 0.008, -0.06); g.add(lamp);
  // the door: a steel frame round a pane of glass, gasket, a bar handle, the display
  // (user s50: it opens on a click: hinged on its left edge as you face it, `g.userData.setOpen(0…1)`)
  const fw = 0.035, hinge = new THREE.Group(), door = new THREE.Group(); hinge.position.set(-w / 2, 0, 0.012); door.position.x = w / 2; hinge.add(door); g.add(hinge);
  g.userData.leaf = door;
  g.userData.setOpen = (k: number) => { hinge.rotation.y = -k * 1.75; };
  const gk = 0.012; // the gasket: a rubber ring round the door's edge (not a solid panel, the glass shows the inside)
  rbox(w + 0.01, gk, 0.012, 0.004, E.rubber, 0, -0.005, -0.006, door); rbox(w + 0.01, gk, 0.012, 0.004, E.rubber, 0, h - gk + 0.005, -0.006, door);
  rbox(gk, h + 0.01, 0.012, 0.004, E.rubber, -w / 2 + gk / 2 - 0.005, -0.005, -0.006, door); rbox(gk, h + 0.01, 0.012, 0.004, E.rubber, w / 2 - gk / 2 + 0.005, -0.005, -0.006, door);
  rbox(w, fw, 0.03, 0.006, E.steel, 0, 0, 0, door); rbox(w, fw * 1.6, 0.03, 0.006, E.steel, 0, h - fw * 1.6, 0, door);
  rbox(fw, h, 0.03, 0.006, E.steel, -w / 2 + fw / 2, 0, 0, door); rbox(fw, h, 0.03, 0.006, E.steel, w / 2 - fw / 2, 0, 0, door);
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(w - fw * 2, h - fw * 2.6), new THREE.MeshStandardMaterial({ color: '#cfe8f5', metalness: 0.2, roughness: 0.04, transparent: true, opacity: 0.22, depthWrite: false }));
  glass.position.set(0, fw + (h - fw * 2.6) / 2, 0.006); door.add(glass);
  const frost = new THREE.Mesh(new THREE.PlaneGeometry(w - fw * 2, 0.05), new THREE.MeshStandardMaterial({ color: '#ffffff', transparent: true, opacity: temp.startsWith('-') ? 0.35 : 0.12, depthWrite: false }));
  frost.position.set(0, fw + 0.025, 0.007); door.add(frost); // a frosty band at the bottom of the pane
  cylX(0.011, w * 0.62, E.chrome, 0, h - fw * 0.8, 0.048, door);
  for (const sx of [-1, 1]) cylZ(0.007, 0.034, E.chrome, sx * w * 0.29, h - fw * 0.8, 0.031, door);
  const disp = label(0.1, 0.035, (c, cw, ch) => { roundRect(c, 0, 0, cw, ch, 10); c.fillStyle = '#0b1420'; c.fill(); c.font = `800 ${ch * 0.62}px monospace`; c.fillStyle = '#6cc8ff'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(temp, cw / 2, ch / 2 + 2); });
  decal(0.09, 0.03, disp, w / 2 - fw - 0.06, h - fw * 0.8, 0.017, door, 0.9);
  return g;
}
/** Butcher-block wood (user s41b: the counters and trays are wood, not grey steel): oak strips running along x with
 *  grain and staggered joints. One tile = 0.6 m; `len` / `depth` in metres set the repeat. */
let bbTex: THREE.CanvasTexture | null = null;
export function butcherBlock(len: number, depth = 0.6) {
  bbTex ??= canvasTex(512, 512, (g, w, h) => {
    const rnd = mulberry(11), n = 13, sh = h / n;
    for (let i = 0; i < n; i++) {
      const y = i * sh, tone = 0.86 + rnd() * 0.22, r = Math.round(196 * tone), gg = Math.round(146 * tone), b = Math.round(92 * tone);
      g.fillStyle = `rgb(${r},${gg},${b})`; g.fillRect(0, y, w, sh);
      for (let k = 0; k < 7; k++) { // grain
        g.strokeStyle = `rgba(${90 + rnd() * 40},${52 + rnd() * 20},22,${0.1 + rnd() * 0.18})`; g.lineWidth = 0.8 + rnd() * 1.8; g.beginPath();
        const yy = y + rnd() * sh; g.moveTo(0, yy);
        for (let x = 0; x <= w; x += 24) g.lineTo(x, yy + Math.sin(x * 0.02 + k + i) * 1.6);
        g.stroke();
      }
      const j = rnd() * w; g.fillStyle = 'rgba(70,40,15,.35)'; g.fillRect(j, y, 2, sh); // a joint, staggered per strip
      g.fillStyle = 'rgba(60,34,12,.28)'; g.fillRect(0, y, w, 1.5); // the glue line between strips
    }
  });
  const t = bbTex.clone(); t.needsUpdate = true; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(len / 0.6, depth / 0.6);
  return new THREE.MeshStandardMaterial({ map: t, roughness: 0.55, metalness: 0 });
}
/** Cabinet door with a bar handle (faces +z). */
export function cabinetDoor(w: number, h: number) {
  const g = new THREE.Group(), E = EM();
  rbox(w, h, 0.02, 0.008, new THREE.MeshStandardMaterial({ color: '#f6f2ea', roughness: 0.45 }), 0, 0, 0, g);
  cylX(0.008, w * 0.35, E.chrome, 0, h - 0.06, 0.03, g);
  for (const s of [-1, 1]) cylZ(0.006, 0.025, E.chrome, s * w * 0.16, h - 0.06, 0.018, g);
  return g;
}

function mulberry(a: number) {
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// ------------------------------------------------------------ cleaning
/** Wet mop: aluminium handle, blue grip, a head of cotton strands. Origin = bottom of the strands. */
export function mopMesh() {
  const g = new THREE.Group(), E = EM();
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 1.25, 10), E.chrome);
  handle.position.y = 0.68; g.add(shadows(handle));
  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.16, 10), new THREE.MeshStandardMaterial({ color: '#2b7bd6', roughness: 0.5 }));
  grip.position.y = 1.22; g.add(grip);
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 0.05, 14), new THREE.MeshStandardMaterial({ color: '#2b7bd6', roughness: 0.5 }));
  cap.position.y = 0.075; g.add(shadows(cap));
  const strand = new THREE.MeshStandardMaterial({ color: '#efe9da', roughness: 0.95 });
  const rnd = mulberry(7);
  for (let i = 0; i < 26; i++) {
    const a = rnd() * Math.PI * 2, r = 0.015 + rnd() * 0.035, len = 0.1 + rnd() * 0.04;
    const s = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.008, len, 5), strand);
    s.position.set(Math.cos(a) * r, len / 2, Math.sin(a) * r);
    s.rotation.set(Math.sin(a) * 0.5, 0, -Math.cos(a) * 0.5);
    g.add(s);
  }
  g.userData.height = 1.3;
  return g;
}
/** Yellow mop bucket with a wringer (the mop's home). */
export function mopBucket() {
  const g = new THREE.Group();
  const yel = new THREE.MeshStandardMaterial({ color: '#f5c518', roughness: 0.45 });
  const pts = [new THREE.Vector2(0, 0.03), new THREE.Vector2(0.15, 0.03), new THREE.Vector2(0.17, 0.3), new THREE.Vector2(0.165, 0.3), new THREE.Vector2(0.145, 0.04), new THREE.Vector2(0, 0.04)];
  const b = new THREE.Mesh(new THREE.LatheGeometry(pts, 28), yel); b.scale.set(1.25, 1, 0.9); g.add(shadows(b));
  const water = new THREE.Mesh(new THREE.CircleGeometry(0.15, 24), new THREE.MeshStandardMaterial({ color: '#8fb8c9', roughness: 0.1, transparent: true, opacity: 0.85 }));
  water.rotation.x = -Math.PI / 2; water.position.y = 0.2; water.scale.set(1.2, 0.86, 1); g.add(water);
  rbox(0.16, 0.12, 0.2, 0.02, new THREE.MeshStandardMaterial({ color: '#555b63', roughness: 0.5 }), 0.1, 0.26, 0, g);
  for (const s of [-1, 1]) { const w = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.025, 12), EM().rubber); w.rotation.x = Math.PI / 2; w.position.set(s * 0.15, 0.03, 0.12); g.add(w); }
  return g;
}
/** A stain on the floor (soda / ketchup / oil / food / a sprinkler puddle). */
export function spillMesh(what: import('../sim/types').SpillKind, seed: number) {
  if (what === 'tomato' || what === 'egg') return splatMesh(what, seed, 1.25);
  if (what === 'poop') return birdPoop(seed);
  if (what === 'blood') return bloodPool(seed);
  if (what === 'seeds') return seedShells(seed);
  const col = what === 'water' ? '#9fd4f2' : what === 'soda' ? '#5a2a14' : what === 'ketchup' ? '#c4231b' : what === 'oil' ? '#d9a032' : '#8a6a3a';
  const rnd = mulberry(seed);
  const shape = new THREE.Shape();
  const n = 14;
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * Math.PI * 2, r = 0.16 + rnd() * 0.12;
    if (i === 0) shape.moveTo(Math.cos(a) * r, Math.sin(a) * r); else shape.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  const m = new THREE.Mesh(new THREE.ShapeGeometry(shape), new THREE.MeshStandardMaterial({ color: col, roughness: what === 'food' ? 0.8 : 0.08, metalness: what === 'water' ? 0.3 : 0, transparent: true, opacity: what === 'water' ? 0.55 : 0.85, polygonOffset: true, polygonOffsetFactor: -2 }));
  m.rotation.x = -Math.PI / 2;
  const g = new THREE.Group(); g.add(m);
  if (what === 'food') for (let i = 0; i < 4; i++) { const c = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.015, 0.03), new THREE.MeshStandardMaterial({ color: i % 2 ? '#e8b04a' : '#5fbf3a' })); c.position.set((rnd() - 0.5) * 0.25, 0.008, (rnd() - 0.5) * 0.25); c.rotation.y = rnd() * 3; g.add(c); }
  return g;
}
/** Sunflower seed shells an ars spat on the promenade: a scatter of little black-and-white striped halves. */
export function seedShells(seed: number) {
  const rnd = mulberry(seed * 13 + 5), g = new THREE.Group();
  const geo = new THREE.SphereGeometry(0.011, 8, 6, 0, Math.PI * 2, 0, Math.PI / 2);
  const mats = [new THREE.MeshStandardMaterial({ color: '#1d1b1a', roughness: 0.5 }), new THREE.MeshStandardMaterial({ color: '#ece6d6', roughness: 0.6 }), new THREE.MeshStandardMaterial({ color: '#4a4440', roughness: 0.5 })];
  for (let i = 0; i < 34; i++) {
    const a = rnd() * Math.PI * 2, d = Math.sqrt(rnd()) * 0.3;
    const m = new THREE.Mesh(geo, mats[i % 5 === 0 ? 1 : i % 2 ? 0 : 2]);
    m.scale.set(1, 0.5, 2); m.position.set(Math.cos(a) * d, 0.002, Math.sin(a) * d); m.rotation.set(rnd() < 0.5 ? Math.PI : 0, rnd() * 6.28, 0);
    g.add(m);
  }
  return g;
}
/** A pool of blood (a chef a customer shot): a big glossy dark-red puddle with a lighter rim and a few drops
 *  around it. The game grows it in from the middle while the chef lies in it. */
export function bloodPool(seed: number) {
  const rnd = mulberry(seed * 7 + 3), g = new THREE.Group();
  const blob = (r0: number, jag: number, n = 22) => {
    const sh = new THREE.Shape();
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * Math.PI * 2, r = r0 * (1 + (rnd() - 0.5) * jag);
      if (i === 0) sh.moveTo(Math.cos(a) * r, Math.sin(a) * r); else sh.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    return new THREE.ShapeGeometry(sh);
  };
  const flat = (geo: THREE.BufferGeometry, col: string, x: number, z: number, y: number, rough: number) => {
    const o = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: col, roughness: rough, metalness: 0.1, polygonOffset: true, polygonOffsetFactor: -2 - y * 1000 }));
    o.rotation.x = -Math.PI / 2; o.position.set(x, y, z); g.add(o); return o;
  };
  flat(blob(0.5, 0.35), '#8e0d0d', 0, 0, 0, 0.12).scale.set(1.15, 0.85, 1);
  flat(blob(0.36, 0.3), '#6a0606', 0.03, -0.02, 0.0015, 0.05).scale.set(1.1, 0.8, 1); // the deep middle
  const hl = flat(new THREE.CircleGeometry(0.07, 14), '#ff8a80', -0.12, -0.1, 0.003, 0.05); hl.scale.set(1.6, 0.6, 1); // a shine
  (hl.material as THREE.MeshStandardMaterial).transparent = true; (hl.material as THREE.MeshStandardMaterial).opacity = 0.35;
  for (let i = 0; i < 7; i++) { const a = rnd() * Math.PI * 2, d = 0.58 + rnd() * 0.3; flat(new THREE.CircleGeometry(0.025 + rnd() * 0.035, 10), '#8e0d0d', Math.cos(a) * d * 1.1, Math.sin(a) * d * 0.85, 0.0005, 0.15); }
  return g;
}
/** A seagull's dropping on the promenade (cartoon): a big white splash with runny arms and droplets, a grey-green
 *  middle and dark specks, a little glossy dome on top. */
export function birdPoop(seed: number) {
  const rnd = mulberry(seed * 13 + 5), g = new THREE.Group();
  const flat = (geo: THREE.BufferGeometry, mt: THREE.Material, x: number, z: number, y: number) => { const o = new THREE.Mesh(geo, mt); o.rotation.x = -Math.PI / 2; o.position.set(x, y, z); g.add(o); return o; };
  const blob = (r0: number, jag: number, n = 20) => {
    const s = new THREE.Shape();
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * Math.PI * 2, r = r0 * (1 - jag / 2 + rnd() * jag) * (i % 4 === 0 ? 1.25 + rnd() * 0.5 : 1);
      if (i === 0) s.moveTo(Math.cos(a) * r, Math.sin(a) * r); else s.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    return new THREE.ShapeGeometry(s);
  };
  const outline = blob(0.2, 0.5); // (the same random shape, a little bigger: a grey rim so it reads on pale tiles)
  flat(outline, sMat('#a9a597', 0.4, 0.9), 0, 0, -0.0005);
  flat(blob(0.18, 0.5), sMat('#fbfaf4', 0.25, 0.97), 0, 0, 0);
  flat(blob(0.085, 0.6, 14), sMat('#8d9a78', 0.3, 0.95), (rnd() - 0.5) * 0.04, (rnd() - 0.5) * 0.04, 0.001);
  flat(blob(0.035, 0.5, 10), sMat('#5d6450', 0.3, 0.95), (rnd() - 0.5) * 0.03, (rnd() - 0.5) * 0.03, 0.002);
  for (let i = 0; i < 9; i++) {
    const a = rnd() * Math.PI * 2, d = 0.2 + rnd() * 0.12;
    flat(new THREE.CircleGeometry(0.01 + rnd() * 0.018, 8), sMat('#fbfaf4', 0.25, 0.95), Math.cos(a) * d, Math.sin(a) * d, 0);
  }
  for (let i = 0; i < 5; i++) flat(new THREE.CircleGeometry(0.006, 6), sMat('#2e2a22', 0.5, 0.9), (rnd() - 0.5) * 0.14, (rnd() - 0.5) * 0.14, 0.003);
  const dome = new THREE.Mesh(new THREE.SphereGeometry(0.035, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#f3f1e6', roughness: 0.15 }));
  dome.scale.y = 0.5; dome.position.set(0.01, 0, -0.01); g.add(dome);
  return g;
}
/** A thrown tomato / egg / water balloon burst flat (lies in the xz plane, y up; k = size): a splashy blob with
 *  droplets around it, tomato skin + seeds, or egg white with the yolk and bits of shell. */
const splatMats = new Map<string, THREE.Material>();
const sMat = (c: string, rough: number, op = 0.95) => {
  const k = `${c}|${rough}|${op}`;
  let m = splatMats.get(k);
  if (!m) { m = new THREE.MeshStandardMaterial({ color: c, roughness: rough, transparent: op < 1, opacity: op, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }); splatMats.set(k, m); }
  return m;
};
export function splatMesh(what: 'tomato' | 'egg' | 'balloon', seed: number, k = 1) {
  const rnd = mulberry(seed * 7 + 3), g = new THREE.Group();
  const blob = (r0: number, jag: number, n = 18) => {
    const s = new THREE.Shape();
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * Math.PI * 2, r = r0 * (1 - jag / 2 + rnd() * jag) * (i % 3 === 0 ? 1 + rnd() * jag : 1);
      if (i === 0) s.moveTo(Math.cos(a) * r, Math.sin(a) * r); else s.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    return new THREE.ShapeGeometry(s);
  };
  const flat = (geo: THREE.BufferGeometry, m: THREE.Material, x: number, z: number, y: number) => { const o = new THREE.Mesh(geo, m); o.rotation.x = -Math.PI / 2; o.position.set(x, y, z); g.add(o); return o; };
  const main = what === 'tomato' ? '#c41f14' : what === 'egg' ? '#fbf6e8' : '#8fd0f0';
  flat(blob(0.13 * k, 0.7), sMat(main, what === 'balloon' ? 0.05 : 0.2, what === 'balloon' ? 0.5 : what === 'egg' ? 0.82 : 0.93), 0, 0, 0);
  // droplets flung out around it
  for (let i = 0; i < 7; i++) {
    const a = rnd() * Math.PI * 2, d = (0.16 + rnd() * 0.14) * k;
    flat(new THREE.CircleGeometry((0.012 + rnd() * 0.02) * k, 8), sMat(main, 0.2, what === 'balloon' ? 0.5 : 0.9), Math.cos(a) * d, Math.sin(a) * d, 0);
  }
  if (what === 'tomato') {
    flat(blob(0.06 * k, 0.5, 12), sMat('#e0402a', 0.3), 0.02 * k, -0.01 * k, 0.001); // pulp
    for (let i = 0; i < 9; i++) flat(new THREE.CircleGeometry(0.007 * k, 6), sMat('#f2d36a', 0.4, 1), (rnd() - 0.5) * 0.12 * k, (rnd() - 0.5) * 0.12 * k, 0.002); // seeds
    for (let i = 0; i < 3; i++) { const sk = flat(blob(0.025 * k, 0.6, 7), sMat('#a8150c', 0.25, 1), (rnd() - 0.5) * 0.2 * k, (rnd() - 0.5) * 0.2 * k, 0.003); sk.rotation.z = rnd() * 6; }
  } else if (what === 'egg') {
    const yolk = new THREE.Mesh(new THREE.SphereGeometry(0.032 * k, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), sMat('#f5a516', 0.25, 1));
    yolk.scale.y = 0.35; yolk.position.set((rnd() - 0.5) * 0.04 * k, 0, (rnd() - 0.5) * 0.04 * k); g.add(yolk);
    for (let i = 0; i < 4; i++) { const sh = flat(new THREE.CircleGeometry(0.014 * k, 3), sMat('#efe3cc', 0.6, 1), (rnd() - 0.5) * 0.26 * k, (rnd() - 0.5) * 0.26 * k, 0.003); sh.rotation.z = rnd() * 6; }
  } else {
    for (let i = 0; i < 3; i++) { const sh = flat(blob(0.02 * k, 0.8, 6), sMat('#ff5fa8', 0.3, 1), (rnd() - 0.5) * 0.24 * k, (rnd() - 0.5) * 0.24 * k, 0.003); sh.rotation.z = rnd() * 6; } // rubber bits
  }
  return g;
}

/** Crumpled wrappers, an empty cup and a tray: what a dirty table looks like. */
export function tableMess(cup: () => THREE.Object3D) {
  const g = new THREE.Group(), rnd = mulberry(11);
  const paper = new THREE.MeshStandardMaterial({ color: '#f3ead6', roughness: 0.9 });
  for (let i = 0; i < 3; i++) { const p = new THREE.Mesh(new THREE.IcosahedronGeometry(0.04 + rnd() * 0.02, 0), paper); p.position.set((rnd() - 0.5) * 0.4, 0.035, (rnd() - 0.5) * 0.3); p.scale.y = 0.7; g.add(shadows(p)); }
  const tray = rbox(0.3, 0.015, 0.22, 0.008, new THREE.MeshStandardMaterial({ color: '#d8322a', roughness: 0.5 }), 0.12, 0, -0.05, g); void tray;
  const c = cup(); c.position.set(-0.15, 0, 0.05); c.rotation.z = 1.4; c.position.y = 0.04; g.add(c);
  const k = new THREE.Mesh(new THREE.CircleGeometry(0.06, 14), new THREE.MeshStandardMaterial({ color: '#c4231b', roughness: 0.1 })); k.rotation.x = -Math.PI / 2; k.position.set(0.05, 0.002, 0.1); g.add(k);
  return g;
}

// ------------------------------------------------------------ crew lockers
/** Draws a locker's name plate: player number, name, colour stripe (empty slot = "free"). */
export function drawLockerPlate(t: THREE.CanvasTexture, n: number, name: string, color: string | null) {
  redraw(t, (c, cw, ch) => {
    roundRect(c, 4, 4, cw - 8, ch - 8, 18);
    c.fillStyle = '#fbf7ee'; c.fill();
    c.lineWidth = 6; c.strokeStyle = '#3a3f4a'; c.stroke();
    c.fillStyle = color ?? '#b8bcc6';
    roundRect(c, 14, 14, 70, ch - 28, 12); c.fill();
    rtlText(c, String(n), 49, ch / 2 + 2, 62, '#ffffff', { weight: 900 });
    rtlText(c, name, (cw + 84) / 2, ch / 2 + 3, 66, color ? '#23263a' : '#8a8f9c', { weight: 800, fit: cw - 120 });
  });
}
/** One tall steel locker (faces +z, bottom-centred): louvred door, name plate, lever handle, padlock. */
export function locker(w: number, h: number, d: number, paint: string) {
  const g = new THREE.Group(), E = EM();
  const body = new THREE.MeshStandardMaterial({ color: shade(paint, -0.22), metalness: 0.45, roughness: 0.38 });
  const door = new THREE.MeshStandardMaterial({ color: shade(paint, -0.1), metalness: 0.45, roughness: 0.34 });
  const dark = new THREE.MeshStandardMaterial({ color: '#15181e', roughness: 0.8 });
  rbox(w, 0.08, d - 0.02, 0.01, E.black, 0, 0, -0.01, g); // plinth
  rbox(w, h - 0.08, d, 0.015, body, 0, 0.08, 0, g);
  rbox(w + 0.01, 0.035, d + 0.01, 0.012, body, 0, h - 0.035, 0, g); // top cap
  // door: slightly proud of the frame, inset from the edges
  const dw = w - 0.06, dh = h - 0.2, dz = d / 2;
  rbox(dw, dh, 0.02, 0.01, door, 0, 0.12, dz, g);
  // louvres (top + bottom): dark slots with a slanted lip
  for (const y0 of [dh - 0.04, 0.3]) for (let i = 0; i < 5; i++) {
    const y = 0.12 + y0 - i * 0.035;
    const slot = new THREE.Mesh(new THREE.BoxGeometry(dw * 0.62, 0.012, 0.004), dark); slot.position.set(0, y, dz + 0.0105); g.add(slot);
    const lip = new THREE.Mesh(new THREE.BoxGeometry(dw * 0.64, 0.016, 0.006), door); lip.position.set(0, y + 0.01, dz + 0.014); lip.rotation.x = -0.6; g.add(shadows(lip));
  }
  // name plate (canvas) in a chrome frame
  const plate = canvasTex(512, 144, () => {});
  rbox(dw * 0.9, 0.125, 0.006, 0.004, E.chrome, 0, 0.12 + dh - 0.4, dz + 0.012, g);
  const pm = new THREE.Mesh(new THREE.PlaneGeometry(dw * 0.86, 0.11), new THREE.MeshStandardMaterial({ map: plate, roughness: 0.5, emissive: '#ffffff', emissiveMap: plate, emissiveIntensity: 0.12 }));
  pm.position.set(0, 0.12 + dh - 0.3375, dz + 0.0165); g.add(pm);
  // lever handle + padlock + hinges
  const hy = 0.12 + dh * 0.48, hx = dw / 2 - 0.05;
  rbox(0.035, 0.12, 0.01, 0.005, E.chrome, hx, hy - 0.06, dz + 0.012, g);
  cylZ(0.012, 0.03, E.chrome, hx, hy, dz + 0.03, g);
  const lever = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.11, 0.014), E.chrome); lever.position.set(hx, hy - 0.05, dz + 0.045); g.add(shadows(lever));
  const lock = new THREE.Group(); lock.position.set(hx, hy - 0.13, dz + 0.03); g.add(lock);
  rbox(0.04, 0.045, 0.016, 0.006, E.red, 0, -0.045, 0, lock);
  const shackle = new THREE.Mesh(new THREE.TorusGeometry(0.013, 0.0035, 8, 16, Math.PI), E.chrome); shackle.position.y = 0; lock.add(shackle);
  for (const y of [0.25, 0.12 + dh - 0.15]) cylY(0.008, 0.008, 0.08, E.chrome, -dw / 2 - 0.004, y, dz + 0.005, g, 10);
  // the owner's portrait (their Google photo, else their chef) in a gold frame, left of the handle
  const pic = new THREE.Group(); pic.position.set(-0.035, 1.13, dz + 0.012); pic.visible = false; g.add(pic);
  const PW = 0.29, PH = 0.37, gold = new THREE.MeshStandardMaterial({ color: '#d9a93a', metalness: 0.75, roughness: 0.3 });
  rbox(PW + 0.05, PH + 0.05, 0.016, 0.008, gold, 0, -(PH + 0.05) / 2, 0, pic);
  rbox(PW + 0.012, PH + 0.012, 0.018, 0.003, new THREE.MeshStandardMaterial({ color: '#6b4a16', roughness: 0.6 }), 0, -(PH + 0.012) / 2, 0.002, pic);
  const portrait = canvasTex(256, 328, () => {});
  const pm2 = new THREE.Mesh(new THREE.PlaneGeometry(PW, PH), new THREE.MeshStandardMaterial({ map: portrait, roughness: 0.35, emissive: '#ffffff', emissiveMap: portrait, emissiveIntensity: 0.18 }));
  pm2.position.z = 0.0125; pic.add(pm2);
  return { group: g, plate, portrait, pic };
}
/** Draws a locker door's portrait: the picture (cover-fit; null = a chef's silhouette while it loads) on the owner's
 *  colour, a soft vignette, and their origin's flag pinned in the corner. */
export function drawLockerPortrait(t: THREE.CanvasTexture, img: CanvasImageSource | null, color: string, flag: CanvasImageSource | null) {
  redraw(t, (c, w, h) => {
    const bg = c.createRadialGradient(w / 2, h * 0.4, 10, w / 2, h / 2, h * 0.7); bg.addColorStop(0, shade(color, 0.35)); bg.addColorStop(1, shade(color, -0.35));
    c.fillStyle = bg; c.fillRect(0, 0, w, h);
    if (img) {
      const iw = (img as HTMLImageElement).naturalWidth || (img as HTMLCanvasElement).width, ih = (img as HTMLImageElement).naturalHeight || (img as HTMLCanvasElement).height;
      const k = Math.max(w / iw, h / ih); c.drawImage(img, (w - iw * k) / 2, (h - ih * k) / 2, iw * k, ih * k);
    } else { // silhouette
      c.fillStyle = 'rgba(0,0,0,.25)'; c.beginPath(); c.arc(w / 2, h * 0.4, w * 0.22, 0, Math.PI * 2); c.fill();
      c.beginPath(); c.ellipse(w / 2, h * 0.95, w * 0.38, h * 0.3, 0, 0, Math.PI * 2); c.fill();
    }
    const v = c.createRadialGradient(w / 2, h / 2, h * 0.32, w / 2, h / 2, h * 0.72); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,.4)'); c.fillStyle = v; c.fillRect(0, 0, w, h);
    if (flag) { // pinned on with a bit of tape
      c.save(); c.translate(54, h - 46); c.rotate(-0.16);
      c.fillStyle = 'rgba(0,0,0,.35)'; c.fillRect(-38, -23, 80, 52);
      c.drawImage(flag, -40, -26, 78, 52);
      c.strokeStyle = 'rgba(0,0,0,.25)'; c.lineWidth = 2; c.strokeRect(-40, -26, 78, 52);
      c.fillStyle = 'rgba(255,250,220,.75)'; c.fillRect(-14, -33, 28, 13);
      c.restore();
    }
  });
}
/** The crew's bank of lockers (faces +z, centred): `n` lockers `w` wide, each in its player's colour, a sign on top. */
export function lockerBank(n: number, w: number, d: number, h = 1.9) {
  const g = new THREE.Group(), plates: THREE.CanvasTexture[] = [], portraits: { tex: THREE.CanvasTexture; pic: THREE.Group }[] = [];
  const paints = ['#3a7bd5', '#e2463b', '#2fbf4a', '#f2a900'];
  for (let i = 0; i < n; i++) {
    const l = locker(w - 0.012, h, d, paints[i % 4]);
    l.group.position.x = ((n - 1) / 2 - i) * w; // right to left: locker 1 is on the right (Hebrew reading order)
    g.add(l.group); plates.push(l.plate); portraits.push({ tex: l.portrait, pic: l.pic });
  }
  // a sign over the bank
  const sign = label(n * w, 0.22, (c, cw, ch) => {
    roundRect(c, 3, 3, cw - 6, ch - 6, 16); c.fillStyle = '#182036'; c.fill();
    c.lineWidth = 5; c.strokeStyle = '#ffc93c'; c.stroke();
    rtlText(c, HE.locker.title, cw / 2, ch / 2 + 3, ch * 0.56, '#ffc93c', { weight: 900 });
  }, 768);
  rbox(n * w, 0.24, 0.04, 0.01, EM().black, 0, h + 0.02, 0, g);
  decal(n * w - 0.02, 0.22, sign, 0, h + 0.14, 0.021, g, 0.35);
  return { group: g, plates, portraits };
}

// ------------------------------------------------------------ cigarettes (the crew's, kept in the lockers)
let _cigMats: THREE.Material[] | null = null;
/** The pack's printed faces: a red flip-top band, the (made-up) brand, a satirical health warning. */
function cigMats() {
  if (_cigMats) return _cigMats;
  const red = '#d6262b', white = '#f7f3ea';
  const front = canvasTex(256, 400, (g, w, h) => {
    g.fillStyle = white; g.fillRect(0, 0, w, h);
    // the lid band with a white wave
    g.fillStyle = red; g.fillRect(0, 0, w, h * 0.42);
    g.fillStyle = white; g.beginPath(); g.moveTo(0, h * 0.42); g.quadraticCurveTo(w * 0.5, h * 0.16, w, h * 0.42); g.closePath(); g.fill();
    g.strokeStyle = '#ffd34d'; g.lineWidth = 6; g.beginPath(); g.moveTo(0, h * 0.42); g.quadraticCurveTo(w * 0.5, h * 0.16, w, h * 0.42); g.stroke();
    rtlText(g, HE.cigs.brand, w / 2, h * 0.14, 86, white, { weight: 800, fit: w * 0.86 });
    rtlText(g, HE.cigs.sub, w / 2, h * 0.5, 28, '#3a2a20', { weight: 700, fit: w * 0.8 });
    // warning box
    g.fillStyle = '#111'; g.fillRect(10, h * 0.62, w - 20, h * 0.34);
    g.fillStyle = white; g.fillRect(16, h * 0.62 + 6, w - 32, h * 0.34 - 12);
    rtlText(g, HE.cigs.warn1, w / 2, h * 0.72, 30, '#111', { weight: 800, fit: w * 0.82 });
    rtlText(g, HE.cigs.warn2, w / 2, h * 0.85, 26, '#111', { weight: 700, fit: w * 0.82 });
  });
  const side = canvasTex(64, 400, (g, w, h) => { g.fillStyle = white; g.fillRect(0, 0, w, h); g.fillStyle = red; g.fillRect(0, 0, w, h * 0.42); g.fillStyle = '#ffd34d'; g.fillRect(0, h * 0.42 - 4, w, 4); });
  const top = canvasTex(64, 64, (g, w, h) => { g.fillStyle = red; g.fillRect(0, 0, w, h); });
  const m = (map: THREE.Texture) => new THREE.MeshStandardMaterial({ map, roughness: 0.45 });
  const f = m(front), s = m(side), t = m(top);
  _cigMats = [s, s, t, t, f, f];
  return _cigMats;
}
/** A pack of cigarettes; `open` = the lid flipped back with three cigarettes sticking up. */
export function cigPack(open = false) {
  const g = new THREE.Group(), W = 0.056, H = 0.088, D = 0.024, lidH = H * 0.3;
  const mats = cigMats();
  const body = new THREE.Mesh(new RoundedBoxGeometry(W, open ? H - lidH : H, D, 2, 0.003), mats);
  body.position.y = (open ? H - lidH : H) / 2;
  // keep the printed face's proportions on the shorter body (crop the lid part of the texture)
  if (open) {
    const uv = body.geometry.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setY(i, uv.getY(i) * (1 - lidH / H));
  }
  g.add(shadows(body));
  if (open) {
    const lid = new THREE.Mesh(new RoundedBoxGeometry(W, lidH, D, 2, 0.003), mats);
    const hinge = new THREE.Group(); hinge.position.set(0, H - lidH, -D / 2);
    lid.position.set(0, lidH / 2, D / 2); hinge.add(lid); hinge.rotation.x = -1.9; g.add(hinge);
    const paper = new THREE.MeshStandardMaterial({ color: '#fbfaf6', roughness: 0.8 }), filter = new THREE.MeshStandardMaterial({ color: '#e39a4a', roughness: 0.7 });
    [[-0.016, 0.022], [0, 0.034], [0.016, 0.014]].forEach(([x, up]) => {
      const c = new THREE.Group();
      const fl = new THREE.Mesh(new THREE.CylinderGeometry(0.0045, 0.0045, 0.026, 10), filter); fl.position.y = 0.013; c.add(fl);
      const ppr = new THREE.Mesh(new THREE.CylinderGeometry(0.0045, 0.0045, 0.06, 10), paper); ppr.position.y = -0.03; c.add(ppr);
      c.position.set(x, H - lidH + up - 0.005, 0); g.add(c);
    });
  }
  g.userData.height = H;
  return g;
}
/** A few packs together (the tablet's supply picture). */
export function cigCarton() {
  const g = new THREE.Group();
  const a = cigPack(), b = cigPack(), c = cigPack(true);
  a.position.set(-0.045, 0, -0.03); a.rotation.y = 0.25;
  b.position.set(0.045, 0, -0.03); b.rotation.y = -0.25;
  c.position.set(0, 0, 0.02);
  g.add(a, b, c);
  g.userData.height = 0.12;
  return g;
}

// ------------------------------------------------------------ ceiling safety: smoke detector + the sprinkler on a rail
export interface SafetyView {
  group: THREE.Group;
  sign: THREE.Mesh;
  /** alarm: the detector blinks + beeps (a "beep" bubble); aim: where the head points (world), null = parked;
   *  railX: where the head slides to; jet: the water stream is on. */
  update(dt: number, alarm: boolean, railX: number | null, aim: THREE.Vector3 | null, jet: boolean): void;
  /** World position of the nozzle's tip. */
  tip(): THREE.Vector3;
}
/** A red fire-sprinkler pipe along the ceiling (x0 → x1 at height y, z) with one brass head on a carriage that slides
 *  to a smoker and swivels to shoot them; a round smoke detector at (dx, y, dz); a "no smoking" sign. */
export function ceilingSafety(x0: number, x1: number, y: number, z: number, dx: number, dz: number, beep: string) {
  const g = new THREE.Group(), M = EM();
  const pipeM = new THREE.MeshStandardMaterial({ color: '#c8231a', roughness: 0.35, metalness: 0.2 });
  const brass = new THREE.MeshStandardMaterial({ color: '#d9a640', metalness: 0.9, roughness: 0.25 });
  const py = y - 0.1;
  cylX(0.028, x1 - x0, pipeM, (x0 + x1) / 2, py, z, g);
  for (let x = x0 + 0.15; x <= x1 - 0.1; x += 1.1) { // hangers
    cylY(0.008, 0.008, 0.1, M.chrome, x, py, z, g, 8);
    const clamp = new THREE.Mesh(new THREE.TorusGeometry(0.034, 0.008, 6, 16), M.chrome); clamp.rotation.y = Math.PI / 2; clamp.position.set(x, py, z); g.add(clamp);
  }
  for (const x of [x0, x1]) { const cap = new THREE.Mesh(new THREE.SphereGeometry(0.034, 12, 8), pipeM); cap.position.set(x, py, z); g.add(cap); }
  // the carriage rides the pipe; the head hangs from a swivel under it
  const car = new THREE.Group(); car.position.set((x0 + x1) / 2, py, z); g.add(car);
  rbox(0.12, 0.07, 0.09, 0.02, new THREE.MeshStandardMaterial({ color: '#3d424a', roughness: 0.4, metalness: 0.5 }), 0, -0.02, 0, car);
  for (const s of [-1, 1]) { const w = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.012, 12), M.chrome); w.rotation.x = Math.PI / 2; w.position.set(s * 0.04, 0.03, 0); car.add(w); }
  const swivel = new THREE.Group(); swivel.position.y = -0.04; car.add(swivel);
  const drop = cylY(0.014, 0.014, 0.1, pipeM, 0, -0.1, 0, swivel, 12);
  const knee = new THREE.Mesh(new THREE.SphereGeometry(0.02, 12, 8), pipeM); knee.position.y = -0.1; swivel.add(knee);
  // the head: points along local +z once aimed (swivel turns, the head tilts down)
  const head = new THREE.Group(); head.position.y = -0.1; swivel.add(head);
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.022, 0.06, 16), brass); body.rotation.x = Math.PI / 2; body.position.z = 0.03; head.add(body);
  const bulb = new THREE.Mesh(new THREE.CapsuleGeometry(0.007, 0.022, 4, 8), new THREE.MeshStandardMaterial({ color: '#ff2a1a', transparent: true, opacity: 0.8, roughness: 0.05, emissive: '#600' }));
  bulb.rotation.x = Math.PI / 2; bulb.position.z = 0.07; head.add(bulb);
  const defl = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.004, 16), brass); defl.rotation.x = Math.PI / 2; defl.position.z = 0.092; head.add(defl);
  const tipP = new THREE.Object3D(); tipP.position.z = 0.1; head.add(tipP);
  // the water stream: a solid white-blue core inside a wider, streaky sheath; both stripes scroll from the nozzle to
  // the target (a pressure jet), and it fans out toward the end
  const streakT = (seed: number, core: boolean) => {
    const t = canvasTex(64, 256, (c, w, h) => {
      let r = seed; const rnd = () => ((r = (r * 16807) % 2147483647) / 2147483647);
      c.fillStyle = core ? '#d8f1ff' : 'rgba(120,200,255,0.55)'; c.fillRect(0, 0, w, h);
      for (let i = 0; i < (core ? 26 : 40); i++) { // bright streaks along the flow
        const x = rnd() * w, y = rnd() * h, l = 30 + rnd() * 90, wd = 1.5 + rnd() * (core ? 4 : 7);
        c.fillStyle = core ? `rgba(255,255,255,${0.5 + rnd() * 0.5})` : `rgba(235,248,255,${0.35 + rnd() * 0.6})`;
        c.fillRect(x, y, wd, l); c.fillRect(x, y - h, wd, l); // wraps
      }
      if (!core) for (let i = 0; i < 18; i++) { c.fillStyle = `rgba(40,120,210,${0.2 + rnd() * 0.3})`; c.fillRect(rnd() * w, rnd() * h, 2 + rnd() * 5, 20 + rnd() * 60); }
    });
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    return t;
  };
  const coreT = streakT(7, true), sheathT = streakT(31, false);
  const coreM = new THREE.MeshBasicMaterial({ map: coreT, transparent: true, opacity: 0.95, depthWrite: false });
  const sheathM = new THREE.MeshStandardMaterial({ map: sheathT, color: '#9fd8ff', transparent: true, opacity: 0.75, roughness: 0.05, emissive: '#3c8fd8', emissiveIntensity: 0.55, depthWrite: false, side: THREE.DoubleSide });
  const stream = new THREE.Group(); stream.visible = false; g.add(stream);
  const core = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.05, 1, 14, 1, true), coreM);
  const sheath = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.16, 1, 18, 1, true), sheathM);
  core.renderOrder = 2; sheath.renderOrder = 3;
  stream.add(core, sheath);
  let jetK = 0, jetT = 0;
  // smoke detector: a white puck with a vented ring and a red LED
  const det = new THREE.Group(); det.position.set(dx, y, dz); g.add(det);
  const puckM = new THREE.MeshStandardMaterial({ color: '#f4f2ec', roughness: 0.6 });
  const puck = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.1, 0.035, 28), puckM); puck.position.y = -0.02; det.add(shadows(puck));
  const vent = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.006, 6, 28), new THREE.MeshStandardMaterial({ color: '#b8b4aa' })); vent.rotation.x = Math.PI / 2; vent.position.y = -0.038; det.add(vent);
  const ledM = new THREE.MeshStandardMaterial({ color: '#5a0d08', emissive: '#ff1a0a', emissiveIntensity: 0 });
  const led = new THREE.Mesh(new THREE.SphereGeometry(0.011, 10, 8), ledM); led.position.set(0.035, -0.04, 0); det.add(led);
  const ledLight = new THREE.PointLight('#ff2a14', 0, 2.2, 2); ledLight.position.set(0, -0.12, 0); det.add(ledLight);
  // "beep beep" bubble under the detector while it screams
  const beepT = canvasTex(256, 128, (c, w, h) => {
    roundRect(c, 8, 8, w - 16, h - 16, 40); c.fillStyle = '#fff'; c.fill(); c.lineWidth = 8; c.strokeStyle = '#e2392d'; c.stroke();
    rtlText(c, beep, w / 2, h / 2 + 4, 58, '#e2392d', { weight: 900, fit: w - 50 });
  });
  const bub = new THREE.Sprite(new THREE.SpriteMaterial({ map: beepT, depthTest: false, transparent: true }));
  bub.scale.set(0.42, 0.21, 1); bub.position.set(0, -0.3, 0); bub.visible = false; bub.renderOrder = 5; det.add(bub);
  // a "no smoking" sign: red ring, crossed cigarette, Hebrew line under it
  const signT = canvasTex(256, 320, (c, w) => {
    roundRect(c, 6, 6, w - 12, 308, 22); c.fillStyle = '#fff'; c.fill(); c.lineWidth = 6; c.strokeStyle = '#333'; c.stroke();
    const cx = w / 2, cy = 120, r = 88;
    c.fillStyle = '#f2f2f2'; c.fillRect(cx - 70, cy - 12, 112, 24); c.fillStyle = '#e8a04a'; c.fillRect(cx + 42, cy - 12, 22, 24); // the cigarette
    c.fillStyle = '#bbb'; for (let i = 0; i < 3; i++) { c.beginPath(); c.arc(cx - 76 - i * 4, cy - 26 - i * 16, 9 - i * 2, 0, Math.PI * 2); c.fill(); }
    c.lineWidth = 20; c.strokeStyle = '#e2392d'; c.beginPath(); c.arc(cx, cy, r, 0, Math.PI * 2); c.stroke();
    c.beginPath(); c.moveTo(cx - r * 0.7, cy - r * 0.7); c.lineTo(cx + r * 0.7, cy + r * 0.7); c.stroke();
    rtlText(c, 'אסור לעשן', cx, 262, 54, '#222', { weight: 900, fit: w - 40 });
  });
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 0.3), new THREE.MeshStandardMaterial({ map: signT, roughness: 0.5 }));
  g.add(sign);

  let blink = 0, carX = car.position.x, beepK = 0;
  const yawQ = new THREE.Quaternion(), tmp = new THREE.Vector3(), tip = new THREE.Vector3();
  const view: SafetyView = {
    group: g, sign,
    tip: () => tipP.getWorldPosition(new THREE.Vector3()),
    update(dt, alarm, railX, aim, jet) {
      // LED: slow green-ish idle blink; alarm = fast red strobe + light
      blink += dt;
      const on = alarm ? Math.sin(blink * 22) > 0 : blink % 3 < 0.08;
      ledM.emissiveIntensity = on ? (alarm ? 4 : 1.2) : 0;
      ledLight.intensity = alarm && on ? 3 : 0;
      beepK += ((alarm ? 1 : 0) - beepK) * Math.min(1, dt * 10);
      bub.visible = beepK > 0.05;
      const pulse = 1 + Math.sin(blink * 22) * 0.06;
      bub.scale.set(0.42 * beepK * pulse, 0.21 * beepK * pulse, 1);
      // carriage: slides along the rail (fast when hunting a smoker)
      const tx = railX ?? (x0 + x1) / 2;
      carX += (Math.max(x0 + 0.1, Math.min(x1 - 0.1, tx)) - carX) * Math.min(1, dt * (railX === null ? 1.5 : 7));
      car.position.x = carX;
      // swivel + tilt toward the target (parked: straight down)
      if (aim) {
        g.updateMatrixWorld(true);
        const at = head.parent!.worldToLocal(aim.clone());
        const yaw = Math.atan2(at.x, at.z), pitch = Math.atan2(-at.y, Math.hypot(at.x, at.z));
        yawQ.setFromEuler(new THREE.Euler(pitch, yaw, 0, 'YXZ'));
        head.quaternion.slerp(yawQ, Math.min(1, dt * 12));
      } else head.quaternion.slerp(yawQ.setFromEuler(new THREE.Euler(Math.PI / 2, 0, 0)), Math.min(1, dt * 3));
      // the stream: bursts in thick (a blast), then settles, thinning out as it stops
      jetT = jet && aim ? jetT + dt : 0;
      jetK += ((jet && aim ? 1 : 0) - jetK) * Math.min(1, dt * (jet ? 30 : 8));
      stream.visible = jetK > 0.02 && !!aim;
      if (stream.visible) {
        g.updateMatrixWorld(true);
        tipP.getWorldPosition(tip);
        g.worldToLocal(tip);
        const to = g.worldToLocal(aim!.clone());
        const len = tip.distanceTo(to);
        stream.position.copy(tip).add(to).multiplyScalar(0.5);
        const burst = 1 + Math.max(0, 0.6 - jetT) * 1.4; // the first moment is the fattest
        const wob = jetK * burst;
        stream.scale.set(wob * (1 + Math.sin(blink * 40) * 0.12), len, wob * (1 + Math.cos(blink * 37) * 0.12));
        stream.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), tmp.copy(to).sub(tip).normalize());
        coreT.repeat.set(1, len * 1.6); sheathT.repeat.set(2, len * 1.1);
        coreT.offset.y += dt * 9; sheathT.offset.y += dt * 6; sheathT.offset.x += dt * 0.4; // flows nozzle → target
      }
    },
  };
  return view;
}

/** A stubbed-out cigarette butt (community service). */
export function buttMesh() {
  const g = new THREE.Group();
  const paper = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.035, 10), new THREE.MeshStandardMaterial({ color: '#efeae0', roughness: 0.8 }));
  paper.rotation.z = Math.PI / 2; paper.position.set(-0.012, 0.009, 0); g.add(paper);
  const filter = new THREE.Mesh(new THREE.CylinderGeometry(0.0095, 0.0095, 0.03, 10), new THREE.MeshStandardMaterial({ color: '#d98a3a', roughness: 0.7 }));
  filter.rotation.z = Math.PI / 2; filter.position.set(0.02, 0.0095, 0); g.add(filter);
  const ash = new THREE.Mesh(new THREE.CylinderGeometry(0.0085, 0.006, 0.008, 10), new THREE.MeshStandardMaterial({ color: '#3a3532', roughness: 1 }));
  ash.rotation.z = Math.PI / 2; ash.position.set(-0.033, 0.009, 0); ash.scale.y = 1.2; g.add(ash);
  const stain = new THREE.Mesh(new THREE.CircleGeometry(0.05, 14), new THREE.MeshBasicMaterial({ color: '#000', transparent: true, opacity: 0.18, depthWrite: false }));
  stain.rotation.x = -Math.PI / 2; stain.position.y = 0.001; g.add(stain);
  g.scale.setScalar(2.2); // a bit bigger than life, so it can be found
  return g;
}
/** A joint a customer left on the promenade: a fat paper cone, half smoked, ash at the tip, a cardboard crutch. */
export function jointMesh() {
  const g = new THREE.Group();
  const m = (c: string) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.9 });
  const cone = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.008, 0.06, 12), m('#f4f1e6'));
  cone.rotation.z = Math.PI / 2; cone.position.set(-0.008, 0.012, 0); g.add(cone);
  const crutch = new THREE.Mesh(new THREE.CylinderGeometry(0.0085, 0.0085, 0.016, 10), m('#c8a46e'));
  crutch.rotation.z = Math.PI / 2; crutch.position.set(0.03, 0.0088, 0); g.add(crutch);
  const ash = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.0125, 0.012, 10), new THREE.MeshStandardMaterial({ color: '#4a4440', roughness: 1 }));
  ash.rotation.z = Math.PI / 2; ash.position.set(-0.044, 0.012, 0); g.add(ash);
  const ember = new THREE.Mesh(new THREE.SphereGeometry(0.006, 8, 6), new THREE.MeshBasicMaterial({ color: '#ff6a2a' }));
  ember.position.set(-0.051, 0.012, 0); g.add(ember);
  const stain = new THREE.Mesh(new THREE.CircleGeometry(0.06, 14), new THREE.MeshBasicMaterial({ color: '#000', transparent: true, opacity: 0.16, depthWrite: false }));
  stain.rotation.x = -Math.PI / 2; stain.position.y = 0.001; g.add(stain);
  g.scale.setScalar(2.4); // bigger than life, so it can be found
  return g;
}
/** An orange down-arrow floating over your own butts (community service), so they can be found. */
let _mark: THREE.Texture | null = null;
export function buttMarker() {
  _mark ??= canvasTex(64, 64, (c) => {
    c.fillStyle = '#ff8a1a'; c.strokeStyle = '#1d1f24'; c.lineWidth = 5; c.lineJoin = 'round';
    c.beginPath(); c.moveTo(10, 14); c.lineTo(54, 14); c.lineTo(32, 54); c.closePath(); c.fill(); c.stroke();
  });
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: _mark, transparent: true, depthWrite: false }));
  s.scale.set(0.34, 0.34, 1);
  return s;
}
/** The board over a punished chef's head: "community service" + butts picked / total. */
export function penanceSign(title: string) {
  const t = canvasTex(320, 160, () => {});
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false }));
  s.scale.set(0.8, 0.4, 1); s.renderOrder = 4;
  let last = '';
  const draw = (done: number, total: number) => {
    const sig = `${done}/${total}`;
    if (sig === last) return; last = sig;
    redraw(t, (c, w, h) => {
      roundRect(c, 6, 6, w - 12, h - 12, 18); c.fillStyle = '#ff8a1a'; c.fill(); c.lineWidth = 8; c.strokeStyle = '#1d1f24'; c.stroke();
      c.fillStyle = 'rgba(255,255,255,.35)'; for (let x = -40; x < w; x += 46) { c.beginPath(); c.moveTo(x, h - 10); c.lineTo(x + 20, h - 10); c.lineTo(x + 50, 10); c.lineTo(x + 30, 10); c.fill(); }
      rtlText(c, title, w / 2, 52, 44, '#1d1f24', { weight: 900, fit: w - 40 });
      rtlText(c, sig, w / 2, 112, 46, '#fff', { weight: 900, stroke: '#1d1f24' });
    });
  };
  return { sprite: s, draw };
}
