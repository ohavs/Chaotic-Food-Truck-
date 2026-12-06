// Outside storage units (upgrades that stand in the yard behind the truck and hold more stock): a galvanised
// shelving rack under a striped canopy, an upright glass-door fridge, a chest freezer with sliding glass lids and a
// small reefer container. Local space: bottom-centred, the door / front faces +z. `fill(k)` shows how full the unit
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

// ------------------------------------------------------------ everything: a small reefer container
export function reeferContainer(w = 2.6, d = 1.5, h = 2.35): YardUnit {
  const g = new THREE.Group(), E = EM();
  // corrugated white steel: vertical ribs drawn as light / shade bands
  const ribs = (rep: number) => canvasTex(256, 64, (c, cw, ch) => {
    const n = 8, s = cw / n;
    for (let i = 0; i < n; i++) {
      const gr = c.createLinearGradient(i * s, 0, i * s + s, 0);
      gr.addColorStop(0, '#d9dde0'); gr.addColorStop(0.3, '#ffffff'); gr.addColorStop(0.6, '#e9ecee'); gr.addColorStop(1, '#b9bfc4');
      c.fillStyle = gr; c.fillRect(i * s, 0, s, ch);
    }
    for (let i = 0; i < 60; i++) { c.fillStyle = `rgba(120,90,60,${Math.random() * 0.06})`; c.fillRect(Math.random() * cw, Math.random() * ch, 2 + Math.random() * 10, 1 + Math.random() * 4); }
  }, [rep, 1]);
  const sideM = new THREE.MeshStandardMaterial({ map: ribs(w * 3), roughness: 0.45, metalness: 0.35 });
  const endM = new THREE.MeshStandardMaterial({ map: ribs(d * 3), roughness: 0.45, metalness: 0.35 });
  const roofM = mat('#e3e6e8', { metalness: 0.35, roughness: 0.5 });
  const shell = new THREE.Mesh(new THREE.BoxGeometry(w, h - 0.1, d), [endM, endM, roofM, roofM, sideM, sideM]);
  shell.position.y = 0.1 + (h - 0.1) / 2; g.add(shadows(shell));
  // frame: corner posts, top and bottom rails, corner castings
  const frame = mat('#c9cdd1', { metalness: 0.5, roughness: 0.4 }), dark = mat('#2b2e33', { metalness: 0.4, roughness: 0.5 });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    rbox(0.1, h, 0.1, 0.01, frame, sx * (w / 2 - 0.04), 0, sz * (d / 2 - 0.04), g);
    for (const y of [0, h - 0.1]) rbox(0.12, 0.1, 0.12, 0.01, dark, sx * (w / 2 - 0.04), y, sz * (d / 2 - 0.04), g);
  }
  for (const sz of [-1, 1]) for (const y of [0, h - 0.08]) rbox(w - 0.2, 0.08, 0.08, 0.01, frame, 0, y, sz * (d / 2 - 0.03), g);
  // double doors on the front (+z): seams, four locking bars with handles, rubber gaskets
  const fz = d / 2 + 0.003;
  const dw = 1.7, dh = h - 0.72, dx = -w / 2 + 0.2 + dw / 2;
  rbox(dw + 0.04, dh + 0.04, 0.012, 0.006, frame, dx, 0.12, fz - 0.002, g);
  rbox(0.02, dh, 0.02, 0.004, dark, dx, 0.14, fz + 0.006, g); // centre seam
  for (let i = 0; i < 4; i++) {
    const bx = dx - dw / 2 + 0.18 + i * (dw - 0.36) / 3;
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, dh - 0.1, 10), E.chrome);
    bar.position.set(bx, 0.17 + (dh - 0.1) / 2, fz + 0.03); g.add(shadows(bar));
    for (const y of [0.25, dh - 0.02]) rbox(0.07, 0.04, 0.04, 0.008, dark, bx, y, fz + 0.005, g);
    rbox(0.03, 0.22, 0.03, 0.008, dark, bx + 0.04, 0.95, fz + 0.035, g); // handle
  }
  // the refrigeration unit beside the doors: grille, fan, little display
  const ux = dx + dw / 2 + (w / 2 - 0.08 - (dx + dw / 2)) / 2, uw = w / 2 - 0.12 - (dx + dw / 2);
  rbox(uw, dh * 0.7, 0.1, 0.01, mat('#e9ecee', { roughness: 0.45 }), ux, 0.2, fz + 0.03, g);
  const grille = canvasTex(128, 256, (c, cw, ch) => { c.fillStyle = '#8f969d'; c.fillRect(0, 0, cw, ch); c.fillStyle = '#23262b'; for (let y = 10; y < ch * 0.6; y += 14) c.fillRect(10, y, cw - 20, 7); c.beginPath(); c.arc(cw / 2, ch * 0.8, cw * 0.32, 0, Math.PI * 2); c.fill(); c.strokeStyle = '#8f969d'; c.lineWidth = 5; for (let a = 0; a < 6; a++) { c.beginPath(); c.moveTo(cw / 2, ch * 0.8); c.lineTo(cw / 2 + Math.cos(a) * cw * 0.3, ch * 0.8 + Math.sin(a) * cw * 0.3); c.stroke(); } });
  plane(uw - 0.06, dh * 0.62, new THREE.MeshStandardMaterial({ map: grille, roughness: 0.5, metalness: 0.4 }), ux, 0.24 + dh * 0.35, fz + 0.082, g);
  const disp = sign(uw * 0.7, 0.1, (c, sw, sh) => { roundRect(c, 2, 2, sw - 4, sh - 4, 10); c.fillStyle = '#122030'; c.fill(); c.direction = 'ltr'; c.font = `900 ${sh * 0.6}px monospace`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#5ff0ff'; c.fillText(HE.yard.temp, sw / 2, sh / 2 + 2); }, 1);
  plane(uw * 0.7, 0.1, disp, ux, 0.2 + dh * 0.7 + 0.08, fz + 0.04, g);
  // the truck's name painted along the top of the long side, a snowflake + "reefer" by the doors
  const brand = sign(w - 0.3, 0.36, (c, sw, sh) => {
    rtlText(c, HE.title, sw / 2, sh * 0.42, sh * 0.5, '#ff7a3d', { weight: 900, stroke: '#7a2a10', fit: sw - 20 });
    rtlText(c, HE.yard.container, sw / 2, sh * 0.84, sh * 0.26, '#2f6fd0', { weight: 800, fit: sw - 40 });
  }, 0.1);
  plane(w - 0.3, 0.36, brand, 0, h - 0.32, fz + 0.01, g);
  // a step at the door
  rbox(0.9, 0.1, 0.32, 0.02, mat('#6f6a62', { roughness: 0.9 }), dx, 0, d / 2 + 0.16, g);
  const sm = sign(0.28, 0.28, (c, sw, sh) => { c.beginPath(); c.arc(sw / 2, sh / 2, sw / 2 - 4, 0, Math.PI * 2); c.fillStyle = '#2f6fd0'; c.fill(); flake(c, sw / 2, sh / 2, sw * 0.34, '#ffffff'); }, 0.2);
  plane(0.28, 0.28, sm, ux, 0.2 + dh * 0.7 + 0.32, fz + 0.04, g);
  return { group: g, fill: () => {} };
}

/** Builders by upgrade id (w × d × h from the layout's YARD; defaults for the tablet pictures). */
export const YARD_BUILD: Record<string, (w?: number, d?: number, h?: number) => YardUnit> = {
  xshelf: storageShelf, xfridge: outdoorFridge, xfreezer: chestFreezer, xcontainer: reeferContainer,
};
