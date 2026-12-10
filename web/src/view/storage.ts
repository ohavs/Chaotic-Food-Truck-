// The storage shed in the yard behind the truck and the units inside it (upgrades that hold more stock): a galvanised
// shelving rack under a striped canopy, an upright glass-door fridge, a chest freezer with sliding glass lids, and the
// extension's set of one more of each. Local space: bottom-centred, the door / front faces +z. `fill(k)` shows how full the unit
// is (k = 0…1 of its extra room), so the yard reads at a glance.
import * as THREE from 'three';
import type { Supply } from '../data/menu';
import { HE } from '../data/strings';
import { model, type ModelName } from './assets';
import { deliveryBox, BOX } from './boxes';
import { canvasTex, roundRect, rtlText } from './canvas';
import { EM, rbox } from './equip';

export interface YardUnit { group: THREE.Group; fill(k: number): void }

const shadows = <T extends THREE.Object3D>(o: T) => { o.traverse((c) => { if ((c as THREE.Mesh).isMesh) c.castShadow = c.receiveShadow = true; }); return o; };
const mat = (color: string, o: Partial<THREE.MeshStandardMaterialParameters> = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.6, ...o });
function plane(w: number, h: number, m: THREE.Material, x: number, y: number, z: number, parent: THREE.Object3D) {
  const o = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m); o.position.set(x, y, z); parent.add(o); return o;
}
function sign(w: number, h: number, draw: (g: CanvasRenderingContext2D, cw: number, ch: number) => void, glow = 0.15) {
  const t = canvasTex(512, Math.round(512 * h / w), draw);
  return new THREE.MeshStandardMaterial({ map: t, transparent: true, roughness: 0.45, emissive: '#ffffff', emissiveMap: t, emissiveIntensity: glow });
}
/** A snowflake drawn with lines (not a glyph). */
function flake(g: CanvasRenderingContext2D, x: number, y: number, r: number, col: string) {
  g.save(); g.translate(x, y); g.strokeStyle = col; g.lineWidth = r * 0.16; g.lineCap = 'round';
  for (let i = 0; i < 6; i++) {
    g.rotate(Math.PI / 3);
    g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -r); g.stroke();
    g.beginPath(); g.moveTo(0, -r * 0.6); g.lineTo(r * 0.28, -r * 0.85); g.moveTo(0, -r * 0.6); g.lineTo(-r * 0.28, -r * 0.85); g.stroke();
  }
  g.restore();
}
/** Contents: show the first ceil(k · n) objects. */
const filler = (items: THREE.Object3D[]) => (k: number) => {
  const n = k <= 0 ? 0 : Math.max(1, Math.ceil(Math.min(1, k) * items.length));
  items.forEach((o, i) => { o.visible = i < n; });
};
function fitted(name: ModelName, size: number) { return shadows(model(name, size)); }
function carton(s: Supply, k: number) { const b = deliveryBox(s); b.scale.setScalar(k); return b; }

// ------------------------------------------------------------ dry store: shelving rack under a canopy
export function storageShelf(w = 1.15, d = 0.5, h = 1.95): YardUnit {
  const g = new THREE.Group(), E = EM();
  const galv = mat('#b9c0c6', { metalness: 0.7, roughness: 0.42 });
  const deck = mat('#cfa874', { roughness: 0.75 });
  // four angle posts + feet
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const x = sx * (w / 2 - 0.02), z = sz * (d / 2 - 0.02);
    rbox(0.035, h - 0.1, 0.035, 0.004, galv, x, 0, z, g);
    rbox(0.07, 0.015, 0.07, 0.005, E.black, x, 0, z, g);
  }
  // shelves: a steel frame round a plywood deck
  const ys = [0.12, 0.6, 1.08, 1.56];
  for (const y of ys) {
    rbox(w - 0.02, 0.025, d - 0.02, 0.004, deck, 0, y, 0, g);
    rbox(w, 0.04, 0.025, 0.004, galv, 0, y - 0.01, d / 2 - 0.0125, g);
    rbox(w, 0.04, 0.025, 0.004, galv, 0, y - 0.01, -d / 2 + 0.0125, g);
  }
  // diagonal braces at the back
  for (const s of [-1, 1]) {
    const len = Math.hypot(w - 0.06, h - 0.3), br = new THREE.Mesh(new THREE.BoxGeometry(0.012, len, 0.02), galv);
    br.position.set(0, h / 2 - 0.05, -d / 2 + 0.012); br.rotation.z = s * Math.atan2(w - 0.06, h - 0.3); g.add(shadows(br));
  }
  // striped canopy on two arms, tilted down to the front, with a scalloped valance and a sign
  const cw = w + 0.22, cd = d + 0.38, tilt = 0.22, cy = h + 0.12;
  const stripes = canvasTex(256, 64, (c, cw2, ch) => { for (let i = 0; i < 8; i++) { c.fillStyle = i % 2 ? '#fff6e6' : '#2f8fd8'; c.fillRect(i * cw2 / 8, 0, cw2 / 8, ch); } });
  const awn = new THREE.MeshStandardMaterial({ map: stripes, roughness: 0.8, side: THREE.DoubleSide });
  const roof = new THREE.Mesh(new THREE.BoxGeometry(cw, 0.02, cd), awn);
  roof.position.set(0, cy, 0.12); roof.rotation.x = tilt; g.add(shadows(roof));
  for (const sx of [-1, 1]) rbox(0.03, 0.3, 0.03, 0.004, galv, sx * (w / 2 - 0.02), h - 0.12, -d / 2 + 0.02, g);
  const frontY = cy - Math.sin(tilt) * cd / 2, frontZ = 0.12 + Math.cos(tilt) * cd / 2;
  const val = canvasTex(512, 64, (c, vw, vh) => {
    const n = 10, s = vw / n;
    for (let i = 0; i < n; i++) { c.fillStyle = i % 2 ? '#fff6e6' : '#2f8fd8'; c.beginPath(); c.moveTo(i * s, 0); c.lineTo(i * s + s, 0); c.lineTo(i * s + s, vh * 0.55); c.arc(i * s + s / 2, vh * 0.55, s / 2, 0, Math.PI); c.closePath(); c.fill(); }
  });
  plane(cw, 0.12, new THREE.MeshStandardMaterial({ map: val, transparent: true, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.8 }), 0, frontY - 0.06, frontZ + 0.005, g);
  const sm = sign(0.62, 0.17, (c, sw, sh) => {
    roundRect(c, 4, 4, sw - 8, sh - 8, 22); c.fillStyle = '#182036'; c.fill(); c.lineWidth = 7; c.strokeStyle = '#ffc93c'; c.stroke();
    rtlText(c, HE.yard.dry, sw / 2, sh / 2 + 4, sh * 0.55, '#ffc93c', { weight: 900, fit: sw - 40 });
  });
  const sg = plane(0.62, 0.17, sm, 0, frontY + 0.12, frontZ - 0.05, g); sg.rotation.x = -tilt * 0.3;
  // contents: two cartons a shelf (top three), the bread crates on the bottom
  const items: THREE.Object3D[] = [];
  const dry: Supply[] = ['cups', 'paper', 'fryboxes', 'buns', 'cones', 'pitas'];
  const k = Math.min((w / 2 - 0.06) / BOX.w, (d - 0.06) / BOX.d);
  [0, 1].forEach((i) => { const c = fitted('crateBuns', 0.42); c.position.set((i - 0.5) * w * 0.48, ys[0] + 0.025, 0); g.add(c); items.push(c); });
  dry.forEach((s, i) => {
    const b = carton(s, k), row = 1 + Math.floor(i / 2);
    b.position.set(((i % 2) - 0.5) * w * 0.48, ys[row] + 0.025, 0.01); b.rotation.y = (i % 3 - 1) * 0.06; g.add(b); items.push(b);
  });
  return { group: g, fill: filler(items) };
}

// ------------------------------------------------------------ cold store: upright glass-door fridge
export function outdoorFridge(w = 0.85, d = 0.75, h = 2.05): YardUnit {
  const g = new THREE.Group(), E = EM();
  const body = mat('#f4f4f0', { roughness: 0.35 }), red = mat('#d8322a', { roughness: 0.35 });
  const t = 0.05, base = 0.1, topH = 0.26, innerH = h - base - topH;
  rbox(w - 0.04, base, d - 0.06, 0.01, E.black, 0, 0, -0.01, g); // plinth with a vent
  plane(w * 0.7, 0.05, mat('#2b2e33'), 0, base / 2, d / 2 - 0.04 + 0.001, g);
  // cabinet: sides, back, top box (header light)
  rbox(t, innerH, d, 0.01, body, -w / 2 + t / 2, base, 0, g);
  rbox(t, innerH, d, 0.01, body, w / 2 - t / 2, base, 0, g);
  rbox(w, t, d, 0.01, body, 0, base, 0, g);
  rbox(w, innerH, t, 0.01, body, 0, base, -d / 2 + t / 2, g);
  rbox(w, topH, d, 0.02, red, 0, h - topH, 0, g);
  // lit interior back panel
  plane(w - 2 * t, innerH - t, new THREE.MeshStandardMaterial({ color: '#eaf6ff', emissive: '#cfe9ff', emissiveIntensity: 0.5 }), 0, base + t + (innerH - t) / 2, -d / 2 + t + 0.002, g);
  // header sign with a snowflake
  const hm = sign(w - 0.06, topH - 0.06, (c, sw, sh) => {
    roundRect(c, 3, 3, sw - 6, sh - 6, 18); c.fillStyle = '#fff'; c.fill();
    flake(c, sw * 0.16, sh / 2, sh * 0.32, '#2f8fd8');
    rtlText(c, HE.yard.cold, sw * 0.58, sh / 2 + 4, sh * 0.62, '#d8322a', { weight: 900, fit: sw * 0.62 });
  }, 0.5);
  plane(w - 0.06, topH - 0.06, hm, 0, h - topH / 2, d / 2 + 0.002, g);
  // wire shelves + contents
  const shelfM = new THREE.MeshStandardMaterial({ color: '#dfe4ea', metalness: 0.8, roughness: 0.3 });
  const ys = [base + t, base + t + innerH * 0.26, base + t + innerH * 0.5, base + t + innerH * 0.74];
  for (const y of ys.slice(1)) rbox(w - 2 * t - 0.01, 0.012, d - t - 0.08, 0.003, shelfM, 0, y, 0.02, g);
  const items: THREE.Object3D[] = [];
  const stock: ModelName[] = ['crateCheese', 'crateLettuce', 'crateTomatoes', 'crateOnions', 'jarA', 'jarB', 'crateLettuce', 'crateCheese'];
  const cw = (w - 2 * t - 0.04) / 2;
  stock.forEach((m, i) => {
    const row = Math.floor(i / 2), o = fitted(m, m.startsWith('jar') ? cw * 0.55 : cw * 0.92);
    o.position.set(((i % 2) - 0.5) * cw * 1.02, ys[row] + 0.012, 0.0); g.add(o); items.push(o);
  });
  // glass door (frame + glass + chrome bar handle), hinged on the left
  const fr = mat('#d9dde2', { metalness: 0.6, roughness: 0.3 }), dz = d / 2 + 0.015, dh = innerH + 0.02;
  rbox(w, 0.05, 0.03, 0.008, fr, 0, base - 0.01, dz, g);
  rbox(w, 0.05, 0.03, 0.008, fr, 0, base + dh - 0.04, dz, g);
  rbox(0.05, dh, 0.03, 0.008, fr, -w / 2 + 0.025, base - 0.01, dz, g);
  rbox(0.05, dh, 0.03, 0.008, fr, w / 2 - 0.025, base - 0.01, dz, g);
  const glass = new THREE.MeshPhysicalMaterial({ color: '#dff2ff', roughness: 0.04, transparent: true, opacity: 0.22, metalness: 0 });
  plane(w - 0.1, dh - 0.09, glass, 0, base - 0.01 + dh / 2, dz, g);
  rbox(0.025, dh * 0.55, 0.03, 0.01, E.chrome, w / 2 - 0.07, base + dh * 0.22, dz + 0.04, g);
  // a little "open" sticker, temperature strip
  const tm = sign(0.2, 0.07, (c, sw, sh) => { roundRect(c, 2, 2, sw - 4, sh - 4, 14); c.fillStyle = '#1c2a3a'; c.fill(); c.direction = 'ltr'; c.font = `900 ${sh * 0.6}px monospace`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#5ff0ff'; c.fillText('3°C', sw / 2, sh / 2 + 2); }, 0.9);
  plane(0.2, 0.07, tm, -w / 2 + 0.2, h - topH - 0.05, dz + 0.017, g);
  return { group: g, fill: filler(items) };
}

// ------------------------------------------------------------ frozen store: chest freezer, sliding glass lids
export function chestFreezer(w = 1.15, d = 0.72, h = 0.92): YardUnit {
  const g = new THREE.Group(), E = EM();
  const body = mat('#f7f7f4', { roughness: 0.3 }), blue = mat('#2f6fd0', { roughness: 0.35 });
  rbox(w - 0.06, 0.06, d - 0.06, 0.01, E.black, 0, 0, 0, g); // feet / skirt
  // a hollow cabinet: walls round a well
  const t = 0.07, wellY = h - 0.36;
  rbox(w, h - 0.06, t, 0.02, body, 0, 0.06, d / 2 - t / 2, g);
  rbox(w, h - 0.06, t, 0.02, body, 0, 0.06, -d / 2 + t / 2, g);
  rbox(t, h - 0.06, d, 0.02, body, w / 2 - t / 2, 0.06, 0, g);
  rbox(t, h - 0.06, d, 0.02, body, -w / 2 + t / 2, 0.06, 0, g);
  rbox(w - 0.04, wellY - 0.06, d - 0.04, 0.01, body, 0, 0.06, 0, g);
  rbox(w + 0.01, 0.06, d + 0.01, 0.025, blue, 0, h - 0.14, 0, g); // blue band under the rim
  const well = mat('#cfe3f2', { roughness: 0.25, emissive: '#9cc7e8', emissiveIntensity: 0.25 });
  rbox(w - 2 * t, 0.012, d - 2 * t, 0.004, well, 0, wellY, 0, g);
  const items: THREE.Object3D[] = [];
  const cold: (ModelName | Supply)[] = ['crateSteak', 'patties', 'cratePotatoes', 'fries', 'icemix', 'crateSteak'];
  const cw = (w - 2 * t - 0.02) / 3, cd = (d - 2 * t - 0.02) / 2, k = Math.min(cw / BOX.w, cd / BOX.d) * 0.95;
  cold.forEach((m, i) => {
    const o = (m as string).startsWith('crate') ? fitted(m as ModelName, Math.min(cw, cd) * 0.95) : carton(m as Supply, k);
    o.position.set((i % 3 - 1) * cw, wellY + 0.012, (Math.floor(i / 3) - 0.5) * cd); g.add(o); items.push(o);
  });
  // hollow the top: a white rim around the opening instead of a solid top
  const rimM = body;
  rbox(w, 0.03, 0.06, 0.012, rimM, 0, h, d / 2 - 0.03, g);
  rbox(w, 0.03, 0.06, 0.012, rimM, 0, h, -d / 2 + 0.03, g);
  rbox(0.06, 0.03, d, 0.012, rimM, w / 2 - 0.03, h, 0, g);
  rbox(0.06, 0.03, d, 0.012, rimM, -w / 2 + 0.03, h, 0, g);
  const frost = canvasTex(256, 128, (c, cw2, ch) => {
    c.fillStyle = 'rgba(230,245,255,0.35)'; c.fillRect(0, 0, cw2, ch);
    for (let i = 0; i < 90; i++) { c.fillStyle = `rgba(255,255,255,${0.15 + Math.random() * 0.35})`; c.beginPath(); c.arc(Math.random() * cw2, Math.random() < 0.6 ? ch - Math.random() * 30 : Math.random() * 20, 2 + Math.random() * 8, 0, Math.PI * 2); c.fill(); }
  });
  const lid = new THREE.MeshPhysicalMaterial({ map: frost, color: '#eaf6ff', roughness: 0.1, transparent: true, opacity: 0.55 });
  for (const sx of [-1, 1]) {
    const l = new THREE.Mesh(new THREE.BoxGeometry(w / 2 - 0.05, 0.012, d - 0.1), lid);
    l.position.set(sx * (w / 4 - 0.02), h + 0.035 + (sx > 0 ? 0.014 : 0), 0); g.add(l);
    rbox(0.1, 0.02, 0.03, 0.008, E.chrome, sx * (w / 4 - 0.02) - sx * (w / 4 - 0.1), h + 0.05 + (sx > 0 ? 0.014 : 0), d / 2 - 0.08, g); // grip
  }
  // front: "frozen" decal with a snowflake, a temperature display; compressor grille on the right end
  const fm = sign(w * 0.62, 0.22, (c, sw, sh) => {
    flake(c, sw * 0.13, sh / 2, sh * 0.36, '#2f6fd0');
    rtlText(c, HE.yard.frozen, sw * 0.57, sh / 2 + 5, sh * 0.72, '#2f6fd0', { weight: 900, fit: sw * 0.7 });
  }, 0.1);
  plane(w * 0.62, 0.22, fm, -w * 0.08, h * 0.5, d / 2 + 0.002, g);
  const dm = sign(0.2, 0.08, (c, sw, sh) => { roundRect(c, 2, 2, sw - 4, sh - 4, 12); c.fillStyle = '#1c2a3a'; c.fill(); c.direction = 'ltr'; c.font = `900 ${sh * 0.58}px monospace`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#ff5a4a'; c.fillText(HE.yard.temp, sw / 2, sh / 2 + 2); }, 0.9);
  plane(0.2, 0.08, dm, w / 2 - 0.17, h - 0.2, d / 2 + 0.002, g);
  const grille = canvasTex(128, 128, (c, cw2, ch) => { c.fillStyle = '#9aa1a8'; c.fillRect(0, 0, cw2, ch); c.fillStyle = '#2b2e33'; for (let y = 8; y < ch; y += 14) c.fillRect(8, y, cw2 - 16, 7); });
  const gr = plane(d * 0.5, h * 0.4, new THREE.MeshStandardMaterial({ map: grille, roughness: 0.5, metalness: 0.4 }), w / 2 + 0.002, h * 0.3, 0, g);
  gr.rotation.y = Math.PI / 2;
  return { group: g, fill: filler(items) };
}

// ------------------------------------------------------------ the extension's units: one more of each, side by side
export function shedExtension(w = 2.6, d = 0.75, h = 2.05): YardUnit {
  const g = new THREE.Group(), gap = 0.06, ws = [0.95, 0.75, w - 0.95 - 0.75 - 2 * gap];
  const shelf = storageShelf(ws[0], Math.min(0.5, d), Math.min(1.95, h)), fridge = outdoorFridge(ws[1], d, h), freezer = chestFreezer(ws[2], Math.min(0.72, d), 0.92);
  let x = w / 2;
  [shelf, fridge, freezer].forEach((u, i) => { x -= ws[i] / 2; u.group.position.set(x, 0, 0); g.add(u.group); x -= ws[i] / 2 + gap; });
  return { group: g, fill: (k) => { shelf.fill(k); fridge.fill(k); freezer.fill(k); } };
}

// ------------------------------------------------------------ the shed building
export interface ShedView {
  group: THREE.Group;
  base: THREE.Group; ext: THREE.Group; // the extension's walls / roof (shown with the upgrade)
  westWall: THREE.Object3D; // the base's west wall (gone once the extension opens it up)
  roofs: THREE.Object3D[]; // hidden while you're inside, so the camera sees in
  solids: THREE.Object3D[];
}
/** Painted vertical boards (weatherboard) with a darker seam every board. */
function boards(base: string, seam: string, rep: [number, number]) {
  return canvasTex(256, 256, (c, cw, ch) => {
    c.fillStyle = base; c.fillRect(0, 0, cw, ch);
    const n = 8, bw = cw / n;
    for (let i = 0; i < n; i++) {
      c.fillStyle = `rgba(255,255,255,${0.04 + (i * 37 % 7) * 0.012})`; c.fillRect(i * bw + 3, 0, bw - 6, ch);
      c.fillStyle = seam; c.fillRect(i * bw, 0, 3, ch);
      for (let k = 0; k < 5; k++) { c.fillStyle = 'rgba(80,50,30,.06)'; c.fillRect(i * bw + 6 + Math.random() * (bw - 12), Math.random() * ch, 1.5, 20 + Math.random() * 60); }
    }
  }, rep);
}
/** Corrugated roof sheet: light / shade bands. */
function corrugated(col: string, rep: [number, number]) {
  return canvasTex(128, 64, (c, cw, ch) => {
    const n = 6, s2 = cw / n;
    for (let i = 0; i < n; i++) {
      const gr = c.createLinearGradient(i * s2, 0, i * s2 + s2, 0);
      gr.addColorStop(0, col); gr.addColorStop(0.45, '#ffffff'); gr.addColorStop(1, col);
      c.globalAlpha = 1; c.fillStyle = col; c.fillRect(i * s2, 0, s2, ch); c.globalAlpha = 0.35; c.fillStyle = gr; c.fillRect(i * s2, 0, s2, ch);
    }
    c.globalAlpha = 1;
  }, rep);
}
/** Gable triangle (in the x = 0 plane, facing ±x) from z0 to z1, base at y0, peak `rise` above the middle. */
function gable(z0: number, z1: number, y0: number, rise: number, m: THREE.Material) {
  const sh = new THREE.Shape([new THREE.Vector2(z0, 0), new THREE.Vector2(z1, 0), new THREE.Vector2((z0 + z1) / 2, rise)]);
  const geo = new THREE.ExtrudeGeometry(sh, { depth: 0.1, bevelEnabled: false });
  const o = new THREE.Mesh(geo, m); o.rotation.y = -Math.PI / 2; o.position.y = y0; return shadows(o);
}

/** The shed in world coordinates (`S` = layout SHED): a pastel weatherboard building with a corrugated gable roof,
 *  a door near the east end of the south wall (open, swung out), a sign over it, a lamp + light inside. */
export function shedBuilding(S: { x0: number; x1: number; xExt: number; z0: number; z1: number; h: number; wall: number; door: { x0: number; x1: number; h: number } }): ShedView {
  const g = new THREE.Group(), base = new THREE.Group(), ext = new THREE.Group(), E = EM();
  g.add(base, ext);
  const t = S.wall, h = S.h, rise = 0.55, solids: THREE.Object3D[] = [], roofs: THREE.Object3D[] = [];
  const outM = (len: number) => new THREE.MeshStandardMaterial({ map: boards('#8fd3c7', '#5aa79a', [len / 1.2, h / 2.4]), roughness: 0.8 });
  const inM = new THREE.MeshStandardMaterial({ map: boards('#e8d2a8', '#c4a676', [3, 1]), roughness: 0.85 });
  const trim = mat('#fffaf0', { roughness: 0.6 }), roofCol = '#d8574a';
  const wallBox = (x0: number, x1: number, z0: number, z1: number, y0: number, y1: number, parent: THREE.Object3D) => {
    const len = Math.max(x1 - x0, z1 - z0), o = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0), [outM(len), outM(len), trim, trim, outM(len), outM(len)]);
    o.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); parent.add(shadows(o)); solids.push(o);
    // a lining of plain planks inside (a thin plane on the inner face)
    return o;
  };
  const mid = (S.z0 + S.z1) / 2;
  const part = (xa: number, xb: number, parent: THREE.Group, south: boolean) => {
    wallBox(xa, xb, S.z0, S.z0 + t, 0, h, parent); // north
    if (south) wallBox(xa, xb, S.z1 - t, S.z1, 0, h, parent);
    // concrete slab
    const fl = new THREE.Mesh(new THREE.BoxGeometry(xb - xa, 0.04, S.z1 - S.z0), mat('#b9b4aa', { roughness: 0.95 }));
    fl.position.set((xa + xb) / 2, 0.0, mid); fl.receiveShadow = true; parent.add(fl);
    // inner lining on the north wall
    const ln = new THREE.Mesh(new THREE.PlaneGeometry(xb - xa - 0.02, h - 0.05), inM); ln.position.set((xa + xb) / 2, h / 2, S.z0 + t + 0.002); parent.add(ln);
    // roof: two corrugated slopes over a ridge along x, eaves overhanging
    const slope = Math.hypot((S.z1 - S.z0) / 2 + 0.25, rise), ang = Math.atan2(rise, (S.z1 - S.z0) / 2 + 0.25);
    for (const sz of [-1, 1]) {
      const r = new THREE.Mesh(new THREE.BoxGeometry(xb - xa + 0.3, 0.035, slope), new THREE.MeshStandardMaterial({ map: corrugated(roofCol, [(xb - xa) * 2.5, 1]), roughness: 0.5, metalness: 0.3 }));
      r.position.set((xa + xb) / 2, h + rise / 2 + 0.02, mid + sz * ((S.z1 - S.z0) / 2 + 0.25) / 2); r.rotation.x = sz * ang; parent.add(shadows(r)); roofs.push(r);
    }
    const ridge = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, xb - xa + 0.32, 8), trim); ridge.rotation.z = Math.PI / 2; ridge.position.set((xa + xb) / 2, h + rise + 0.03, mid); parent.add(ridge); roofs.push(ridge);
    // white fascia boards along the eaves
    for (const sz of [-1, 1]) rbox(xb - xa + 0.3, 0.08, 0.04, 0.01, trim, (xa + xb) / 2, h - 0.08, mid + sz * ((S.z1 - S.z0) / 2 + 0.02), parent);
  };
  // the base: south wall around the door, east wall + gable, west wall + gable (removed by the extension)
  part(S.x0, S.x1, base, false);
  const d = S.door;
  wallBox(S.x0, d.x0, S.z1 - t, S.z1, 0, h, base);
  wallBox(d.x1, S.x1, S.z1 - t, S.z1, 0, h, base);
  wallBox(d.x0, d.x1, S.z1 - t, S.z1, d.h, h, base);
  wallBox(S.x1 - t, S.x1, S.z0, S.z1, 0, h, base);
  const gE = gable(S.z0, S.z1, h, rise, outM(2)); gE.position.x = S.x1; base.add(gE); roofs.push(gE);
  const west = new THREE.Group(); base.add(west);
  wallBox(S.x0, S.x0 + t, S.z0, S.z1, 0, h, west);
  const gW = gable(S.z0, S.z1, h, rise, outM(2)); gW.position.x = S.x0 + t; west.add(gW); roofs.push(gW);
  // door: white frame, the leaf swung out (hinged on the east jamb), a round window, a knob
  const dw = d.x1 - d.x0;
  for (const x of [d.x0, d.x1]) rbox(0.07, d.h + 0.05, t + 0.04, 0.01, trim, x, 0, S.z1 - t / 2, base);
  rbox(dw + 0.12, 0.07, t + 0.04, 0.01, trim, (d.x0 + d.x1) / 2, d.h, S.z1 - t / 2, base);
  const leaf = new THREE.Group(); leaf.position.set(d.x1 - 0.03, 0.02, S.z1 + 0.02); leaf.rotation.y = -1.75; base.add(leaf);
  const lm = new THREE.MeshStandardMaterial({ map: boards('#ffcf5a', '#e0a92e', [1, 1]), roughness: 0.7 });
  const lf = new THREE.Mesh(new THREE.BoxGeometry(dw - 0.04, d.h - 0.04, 0.05), lm); lf.position.set(-(dw - 0.04) / 2, (d.h - 0.04) / 2, 0); leaf.add(shadows(lf));
  const kn = new THREE.Mesh(new THREE.SphereGeometry(0.035, 12, 8), E.chrome); kn.position.set(-dw + 0.14, 1.0, 0.05); leaf.add(kn);
  const win = new THREE.Mesh(new THREE.CircleGeometry(0.14, 24), new THREE.MeshPhysicalMaterial({ color: '#cfe9ff', roughness: 0.05, transparent: true, opacity: 0.5 })); win.position.set(-(dw - 0.04) / 2, 1.55, 0.03); leaf.add(win);
  // sign over the door
  const sm = sign(0.95, 0.24, (c, sw, sh) => {
    roundRect(c, 4, 4, sw - 8, sh - 8, 26); c.fillStyle = '#182036'; c.fill(); c.lineWidth = 8; c.strokeStyle = '#ffc93c'; c.stroke();
    rtlText(c, HE.yard.shed, sw / 2, sh / 2 + 6, sh * 0.62, '#ffc93c', { weight: 900, fit: sw - 50 });
  }, 0.35);
  plane(0.95, 0.24, sm, (d.x0 + d.x1) / 2, (d.h + h) / 2 + 0.02, S.z1 + 0.03, base);
  // a lamp under the ridge + its light (lights the units and the aisle)
  const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.24, 0.12, 20, 1, true), mat('#2b2e33', { side: THREE.DoubleSide }));
  lamp.position.set((S.x0 + S.x1) / 2, h + 0.15, mid); base.add(lamp);
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.08, 14, 10), new THREE.MeshStandardMaterial({ color: '#fff6d8', emissive: '#ffe7a8', emissiveIntensity: 2 }));
  bulb.position.set((S.x0 + S.x1) / 2, h + 0.08, mid); base.add(bulb);
  const light = new THREE.PointLight('#ffe9c0', 6, 7.5, 1.6); light.position.set((S.x0 + S.x1) / 2 - 0.6, h - 0.1, mid); base.add(light);
  // a doormat
  const mt = new THREE.Mesh(new THREE.BoxGeometry(dw * 0.9, 0.015, 0.5), mat('#6b4a2c', { roughness: 1 })); mt.position.set((d.x0 + d.x1) / 2, 0.01, S.z1 + 0.32); base.add(mt);
  // the extension: same walls, its own gable, lamp
  part(S.xExt, S.x0, ext, true);
  wallBox(S.xExt, S.xExt + t, S.z0, S.z1, 0, h, ext);
  const gX = gable(S.z0, S.z1, h, rise, outM(2)); gX.position.x = S.xExt + t; ext.add(gX); roofs.push(gX);
  const b2 = bulb.clone(); b2.position.x = (S.xExt + S.x0) / 2; ext.add(b2);
  const l2 = lamp.clone(); l2.position.x = (S.xExt + S.x0) / 2; ext.add(l2);
  return { group: g, base, ext, westWall: west, roofs, solids };
}

/** Builders by upgrade id (w × d × h from the layout's YARD; defaults for the tablet pictures). */
export const YARD_BUILD: Record<string, (w?: number, d?: number, h?: number) => YardUnit> = {
  xshelf: storageShelf, xfridge: outdoorFridge, xfreezer: chestFreezer, xcontainer: shedExtension,
};

/** The big outdoor trash container (user s50: the kitchen bin's full bag goes in here): a dark green plastic
 *  1100 l wheelie bin, slightly wider at the top, a domed lid in two halves (the front one tipped up a little), a
 *  push bar, side pins, 4 casters, a few dents of grime. Origin = the middle of its floor, front = +z. */
export function dumpster(w = 1.3, d = 0.8, h = 1.1) {
  const g = new THREE.Group();
  const body = new THREE.MeshStandardMaterial({ color: '#2f6b3e', roughness: 0.62 });
  const dark = new THREE.MeshStandardMaterial({ color: '#244f2e', roughness: 0.7 });
  const lidM = new THREE.MeshStandardMaterial({ color: '#357a46', roughness: 0.5 });
  const steel = new THREE.MeshStandardMaterial({ color: '#9aa3a8', roughness: 0.35, metalness: 0.7 });
  const castH = 0.16, bodyH = h - castH - 0.08;
  // tapered body: a box whose top is 6% wider than its floor (scaled vertices)
  const geo = new THREE.BoxGeometry(w * 0.94, bodyH, d * 0.94, 2, 2, 2), pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) { const t = (pos.getY(i) + bodyH / 2) / bodyH, k = 0.94 + 0.06 * t; pos.setX(i, (pos.getX(i) / 0.94) * k); pos.setZ(i, (pos.getZ(i) / 0.94) * k); }
  geo.computeVertexNormals();
  const b = new THREE.Mesh(geo, body); b.position.y = castH + bodyH / 2; g.add(b);
  // ribs on the front + a darker rim at the top
  for (const s of [-0.3, 0, 0.3]) rbox(0.06, bodyH * 0.8, 0.03, 0.012, dark, s * w, castH + bodyH * 0.08, d / 2 - 0.02, g);
  rbox(w + 0.04, 0.07, d + 0.04, 0.025, dark, 0, castH + bodyH - 0.03, 0, g);
  // push bar on the front + side pins
  for (const s of [-1, 1]) rbox(0.04, 0.04, 0.1, 0.012, steel, s * w * 0.36, castH + bodyH - 0.2, d / 2 + 0.03, g);
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, w * 0.78, 12), steel); bar.rotation.z = Math.PI / 2; bar.position.set(0, castH + bodyH - 0.18, d / 2 + 0.08); g.add(bar);
  for (const s of [-1, 1]) { const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.07, 14), steel); pin.rotation.z = Math.PI / 2; pin.position.set(s * (w / 2 + 0.02), castH + bodyH - 0.22, 0); g.add(pin); }
  // two domed lid halves (back closed, front tipped up)
  const half = (z0: number, open: number) => {
    const hinge = new THREE.Group(); hinge.position.set(0, h - 0.07, z0); g.add(hinge);
    rbox(w + 0.06, 0.05, d / 2 + 0.01, 0.022, lidM, 0, 0, d / 4, hinge);
    rbox(w - 0.1, 0.035, d / 2 - 0.12, 0.015, lidM, 0, 0.04, d / 4, hinge); // the raised middle
    rbox(0.18, 0.03, 0.05, 0.012, dark, 0, 0.02, d / 2 - 0.02, hinge); // the grip
    hinge.rotation.x = -open; return hinge;
  };
  half(-d / 2, 0); half(0, 0.22);
  // a full bag peeking out under the open half
  const bag = new THREE.Mesh(new THREE.SphereGeometry(0.2, 18, 12), new THREE.MeshStandardMaterial({ color: '#17191c', roughness: 0.35 }));
  bag.scale.set(1.3, 0.55, 0.9); bag.position.set(-0.12, h - 0.08, d * 0.15); g.add(bag);
  // casters
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    rbox(0.1, 0.04, 0.1, 0.01, steel, sx * (w / 2 - 0.12), castH - 0.04, sz * (d / 2 - 0.12), g);
    const wh = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.05, 16), EM().rubber); wh.rotation.z = Math.PI / 2; wh.position.set(sx * (w / 2 - 0.12), 0.06, sz * (d / 2 - 0.12)); g.add(wh);
  }
  // grime: a few drips down the front
  const grime = new THREE.MeshStandardMaterial({ color: '#3d3a2c', roughness: 0.9, transparent: true, opacity: 0.55, polygonOffset: true, polygonOffsetFactor: -2 });
  for (const [x, l] of [[-0.42, 0.22], [0.12, 0.34], [0.47, 0.16]]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(0.05, l), grime); m.position.set(x * w, castH + bodyH - l / 2 - 0.06, d / 2 + 0.002 + 0.03 * (1 - (castH + bodyH - l / 2) / h)); g.add(m); }
  return shadows(g);
}
