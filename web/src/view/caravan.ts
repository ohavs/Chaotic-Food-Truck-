// The crew caravan (upgrade 'crew', user s5 / s24: the crew's own place outside, a closed building with a roof that
// hides while you're inside in third person). An Israeli site caravan on cinder blocks: ribbed cream metal outside,
// plywood panelling inside, a vinyl floor, aluminium windows with curtains, an AC unit, a satellite dish, a tow hitch,
// pallet steps up to the door. Inside: the lockers (truck.ts moves its locker bank here), a worn couch facing a TV on
// a wall bracket (security cameras / the shift's numbers), a coffee table, a kitchenette with an espresso machine and
// a radio, a round plastic table with plastic chairs and a full ashtray (smoking is allowed in here), a wall clock
// that shows the game's hour. World coordinates (layout CARAVAN).
import * as THREE from 'three';
import { CARAVAN, COUCH, CTABLE, KITCHENETTE, SMOKE_TABLE, TV } from '../data/layout';
import { HE } from '../data/strings';
import { FONT, canvasTex, redraw, roundRect, rtlText } from './canvas';
import { EM, rbox } from './equip';

const shadows = <T extends THREE.Object3D>(o: T) => { o.traverse((c) => { if ((c as THREE.Mesh).isMesh) c.castShadow = c.receiveShadow = true; }); return o; };
const box = (w: number, h: number, d: number, m: THREE.Material | THREE.Material[], x: number, y: number, z: number, p: THREE.Object3D) => {
  const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); p.add(shadows(o)); return o;
};
const cyl = (r0: number, r1: number, h: number, m: THREE.Material, x: number, y: number, z: number, p: THREE.Object3D, seg = 20) => {
  const o = new THREE.Mesh(new THREE.CylinderGeometry(r1, r0, h, seg), m); o.position.set(x, y + h / 2, z); p.add(shadows(o)); return o;
};
const std = (color: string, o: Partial<THREE.MeshStandardMaterialParameters> = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.6, ...o });

// ------------------------------------------------------------ textures
let T0: ReturnType<typeof texes> | null = null;
function texes() {
  // ribbed cream sheet metal: vertical ribs with light / shade, rust runs and dirt splashed up from the ground
  const ribs = canvasTex(256, 256, (c, w, h) => {
    c.fillStyle = '#eceee6'; c.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 16) { c.fillStyle = 'rgba(255,255,255,.55)'; c.fillRect(x, 0, 4, h); c.fillStyle = 'rgba(70,80,70,.16)'; c.fillRect(x + 9, 0, 5, h); }
    for (let i = 0; i < 5; i++) { const x = Math.random() * w, l = 40 + Math.random() * 120; const g = c.createLinearGradient(0, 0, 0, l); g.addColorStop(0, 'rgba(150,80,30,.35)'); g.addColorStop(1, 'rgba(150,80,30,0)'); c.fillStyle = g; c.fillRect(x, 0, 3 + Math.random() * 3, l); }
    const d = c.createLinearGradient(0, h * 0.75, 0, h); d.addColorStop(0, 'rgba(120,100,70,0)'); d.addColorStop(1, 'rgba(120,100,70,.35)'); c.fillStyle = d; c.fillRect(0, 0, w, h);
  });
  // plywood panelling: vertical boards, warm grain, dark joints
  const ply = canvasTex(256, 256, (c, w, h) => {
    c.fillStyle = '#d4ad78'; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 90; i++) { c.strokeStyle = `rgba(${110 + Math.random() * 40},${70 + Math.random() * 20},30,${0.06 + Math.random() * 0.12})`; c.lineWidth = 1 + Math.random() * 2; c.beginPath(); const x = Math.random() * w; c.moveTo(x, 0); for (let y = 0; y <= h; y += 32) c.lineTo(x + Math.sin(y * 0.04 + i) * 3, y); c.stroke(); }
    c.fillStyle = 'rgba(70,40,15,.55)'; for (let x = 0; x < w; x += 64) c.fillRect(x, 0, 2, h);
  });
  // vinyl floor: worn beige / brown checks
  const vinyl = canvasTex(256, 256, (c, w, h) => {
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { c.fillStyle = (x + y) % 2 ? '#a88a62' : '#e4d6b8'; c.fillRect(x * 32, y * 32, 32, 32); }
    for (let i = 0; i < 400; i++) { c.fillStyle = `rgba(60,40,20,${Math.random() * 0.06})`; c.fillRect(Math.random() * w, Math.random() * h, 2 + Math.random() * 6, 2); }
  });
  // corduroy for the couch (a tired orange)
  const cord = canvasTex(128, 128, (c, w, h) => {
    c.fillStyle = '#c4672c'; c.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 6) { c.fillStyle = 'rgba(255,220,170,.18)'; c.fillRect(x, 0, 2, h); c.fillStyle = 'rgba(80,30,0,.18)'; c.fillRect(x + 3, 0, 2, h); }
    for (let i = 0; i < 6; i++) { c.fillStyle = 'rgba(60,30,10,.12)'; c.beginPath(); c.ellipse(Math.random() * w, Math.random() * h, 10 + Math.random() * 14, 6 + Math.random() * 8, Math.random() * 3, 0, Math.PI * 2); c.fill(); } // stains
  });
  // the curtains behind the windows: a faded floral print
  const curtain = canvasTex(128, 128, (c, w, h) => {
    c.fillStyle = '#e9d9a8'; c.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 12) { c.fillStyle = 'rgba(120,90,40,.15)'; c.fillRect(x, 0, 5, h); }
    for (let i = 0; i < 9; i++) { const x = (i % 3) * 44 + 18, y = Math.floor(i / 3) * 44 + 18; c.fillStyle = '#d9785a'; for (let k = 0; k < 5; k++) { c.beginPath(); c.arc(x + Math.cos(k * 1.26) * 6, y + Math.sin(k * 1.26) * 6, 5, 0, Math.PI * 2); c.fill(); } c.fillStyle = '#f3c84a'; c.beginPath(); c.arc(x, y, 4, 0, Math.PI * 2); c.fill(); }
  });
  return { ribs, ply, vinyl, cord, curtain };
}
const TX = () => (T0 ??= texes());
const tiled = (tex: THREE.Texture, w: number, h: number, o: Partial<THREE.MeshStandardMaterialParameters> = {}) => {
  const t = tex.clone(); t.needsUpdate = true; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(w, h);
  return new THREE.MeshStandardMaterial({ map: t, roughness: 0.6, ...o });
};

// ------------------------------------------------------------ signs
function nameSign(c: CanvasRenderingContext2D, w: number, h: number) {
  roundRect(c, 6, 6, w - 12, h - 12, 26); c.fillStyle = '#1f3a5e'; c.fill(); c.lineWidth = 8; c.strokeStyle = '#ffd23f'; c.stroke();
  rtlText(c, HE.crew.name, w / 2, h * 0.42, h * 0.36, '#ffd23f', { weight: 900, fit: w - 60, stroke: '#0e1d33' });
  rtlText(c, HE.crew.staffOnly, w / 2, h * 0.76, h * 0.2, '#ffffff', { weight: 700, fit: w - 80 });
}
function smokeSign(c: CanvasRenderingContext2D, w: number, h: number) {
  roundRect(c, 6, 6, w - 12, h - 12, 22); c.fillStyle = '#2fa84f'; c.fill(); c.lineWidth = 6; c.strokeStyle = '#ffffff'; c.stroke();
  // a cigarette drawn with shapes (not a glyph): white stick, orange filter, red ember, a wisp
  const y = h * 0.3, x0 = w * 0.28, x1 = w * 0.72;
  c.fillStyle = '#ffffff'; c.fillRect(x0, y - 10, x1 - x0, 20); c.fillStyle = '#e8a04a'; c.fillRect(x0, y - 10, 46, 20); c.fillStyle = '#ff4a1a'; c.fillRect(x1, y - 10, 10, 20);
  c.strokeStyle = 'rgba(255,255,255,.85)'; c.lineWidth = 5; c.beginPath(); c.moveTo(x1 + 6, y - 14); c.bezierCurveTo(x1 + 30, y - 40, x1 - 10, y - 50, x1 + 20, y - 70); c.stroke();
  rtlText(c, HE.crew.smokeOk, w / 2, h * 0.72, h * 0.22, '#ffffff', { weight: 900, fit: w - 50 });
}

// ------------------------------------------------------------ furniture (local: facing +z, y = 0 on the floor)
function couch() {
  const g = new THREE.Group(), W = COUCH.x1 - COUCH.x0, D = COUCH.z1 - COUCH.z0, m = new THREE.MeshStandardMaterial({ map: TX().cord, roughness: 0.95 });
  const dark = std('#7a3a14', { roughness: 0.9 });
  rbox(W, 0.22, D, 0.06, dark, 0, 0.06, 0, g); // base
  for (const x of [-W / 2 + 0.06, W / 2 - 0.06]) for (const z of [-D / 2 + 0.08, D / 2 - 0.08]) cyl(0.025, 0.03, 0.06, std('#3a2412'), x, 0, z, g, 8);
  const seatW = (W - 0.36) / 3;
  for (let i = 0; i < 3; i++) {
    const s = rbox(seatW - 0.02, 0.13, D - 0.32, 0.06, m, -W / 2 + 0.18 + seatW * (i + 0.5), 0.26, 0.1, g);
    if (i === 1) { s.scale.y = 0.85; s.rotation.z = 0.03; } // the sagging middle one
    const b = rbox(seatW - 0.03, 0.5, 0.2, 0.08, m, -W / 2 + 0.18 + seatW * (i + 0.5), 0.32, -D / 2 + 0.16, g); b.rotation.x = -0.16;
  }
  for (const s of [-1, 1]) rbox(0.18, 0.42, D, 0.07, m, s * (W / 2 - 0.09), 0.2, 0, g); // arms
  rbox(W, 0.46, 0.14, 0.05, dark, 0, 0.3, -D / 2 + 0.07, g); // the back frame
  // a crumpled throw blanket over one arm, a cushion
  const bl = rbox(0.4, 0.06, D * 0.8, 0.03, std('#3f7f9a', { roughness: 1 }), W / 2 - 0.12, 0.6, 0, g); bl.rotation.z = -0.4;
  const cu = rbox(0.34, 0.3, 0.1, 0.06, std('#f2c14e', { roughness: 0.9 }), -W / 2 + 0.36, 0.48, -D / 2 + 0.3, g); cu.rotation.set(-0.3, 0.3, 0.25);
  return g;
}
function coffeeTable() {
  const g = new THREE.Group(), E = EM();
  rbox(CTABLE.w, 0.04, CTABLE.d, 0.015, E.wood, 0, 0.4, 0, g);
  for (const x of [-1, 1]) for (const z of [-1, 1]) box(0.04, 0.4, 0.04, std('#5a3a1e'), x * (CTABLE.w / 2 - 0.05), 0.2, z * (CTABLE.d / 2 - 0.05), g);
  // a pizza box (logo drawn), two cans, the remote, a magazine
  const pz = canvasTex(128, 128, (c, w, h) => { c.fillStyle = '#f3ead6'; c.fillRect(0, 0, w, h); c.fillStyle = '#d8342a'; c.beginPath(); c.arc(w / 2, h / 2, 34, 0, Math.PI * 2); c.fill(); c.fillStyle = '#f4c542'; c.beginPath(); c.moveTo(w / 2, h / 2); c.arc(w / 2, h / 2, 34, -0.4, 0.5); c.fill(); });
  const pb = box(0.36, 0.045, 0.36, [std('#e8dcc0'), std('#e8dcc0'), new THREE.MeshStandardMaterial({ map: pz, roughness: 0.8 }), std('#e8dcc0'), std('#e8dcc0'), std('#e8dcc0')], -0.22, 0.443, 0.02, g); pb.rotation.y = 0.2;
  for (const [x, z, col] of [[0.2, -0.08, '#d8322a'], [0.33, 0.1, '#2f86d8']] as const) { const cn = cyl(0.033, 0.033, 0.12, std(col, { metalness: 0.6, roughness: 0.3 }), x, 0.42, z, g, 14); if (col === '#2f86d8') { cn.rotation.z = Math.PI / 2; cn.position.y = 0.455; } }
  const rm = rbox(0.05, 0.02, 0.17, 0.01, E.black, 0.08, 0.42, 0.14, g); rm.rotation.y = 0.5;
  return g;
}
function plasticChair(col = '#f4f4f0') {
  const g = new THREE.Group(), m = std(col, { roughness: 0.4 });
  rbox(0.44, 0.04, 0.42, 0.02, m, 0, 0.44, 0, g);
  for (const x of [-0.19, 0.19]) for (const z of [-0.17, 0.17]) { const l = box(0.035, 0.46, 0.035, m, x, 0.22, z, g); l.rotation.set(z * 0.5, 0, -x * 0.4); }
  for (let i = 0; i < 5; i++) box(0.05, 0.4, 0.025, m, -0.16 + i * 0.08, 0.68, -0.21, g);
  box(0.44, 0.06, 0.03, m, 0, 0.9, -0.21, g);
  for (const s of [-1, 1]) box(0.03, 0.04, 0.38, m, s * 0.22, 0.64, 0, g);
  return g;
}
function ashtray() {
  const g = new THREE.Group();
  const prof = [new THREE.Vector2(0.001, 0), new THREE.Vector2(0.075, 0), new THREE.Vector2(0.08, 0.035), new THREE.Vector2(0.065, 0.035), new THREE.Vector2(0.06, 0.012), new THREE.Vector2(0.001, 0.012)];
  g.add(new THREE.Mesh(new THREE.LatheGeometry(prof, 20), new THREE.MeshStandardMaterial({ color: '#7a9aa8', roughness: 0.1, transparent: true, opacity: 0.85 })));
  const ash = new THREE.Mesh(new THREE.CircleGeometry(0.058, 16), std('#8a8a86', { roughness: 1 })); ash.rotation.x = -Math.PI / 2; ash.position.y = 0.016; g.add(ash);
  for (let i = 0; i < 9; i++) { // butts
    const b = new THREE.Group(), a = i * 0.7, r = 0.02 + (i % 3) * 0.015;
    const w = new THREE.Mesh(new THREE.CylinderGeometry(0.0045, 0.0045, 0.03, 6), std('#f4f1e8')); w.position.y = 0.015; b.add(w);
    const f = new THREE.Mesh(new THREE.CylinderGeometry(0.0048, 0.0048, 0.02, 6), std('#d9954a')); f.position.y = -0.008; b.add(f);
    b.rotation.set(1.2 + (i % 2) * 0.3, a, 0); b.position.set(Math.cos(a) * r, 0.022, Math.sin(a) * r); g.add(b);
  }
  return shadows(g);
}
/** The espresso machine (counter top at y = 0, front +z): returns the parts that change with its state. */
function espresso() {
  const g = new THREE.Group(), E = EM(), red = std('#b8262a', { roughness: 0.3, metalness: 0.2 });
  rbox(0.34, 0.4, 0.3, 0.04, red, 0, 0, -0.02, g);
  rbox(0.36, 0.04, 0.32, 0.015, E.chrome, 0, 0.4, -0.02, g); // the warmer on top
  for (let i = 0; i < 3; i++) { const cup = cyl(0.028, 0.032, 0.05, E.white, -0.1 + i * 0.1, 0.44, -0.04, g, 12); void cup; }
  rbox(0.3, 0.025, 0.12, 0.008, E.chrome, 0, 0.01, 0.17, g); // the drip tray
  const head = cyl(0.04, 0.045, 0.06, E.chrome, 0, 0.23, 0.15, g, 16); void head;
  const handle = box(0.025, 0.02, 0.16, E.black, 0.04, 0.24, 0.24, g); handle.rotation.y = -0.35;
  const mug = new THREE.Group(); mug.position.set(0, 0.035, 0.15); g.add(mug);
  cyl(0.035, 0.04, 0.08, E.white, 0, 0, 0, mug, 16);
  const hd = new THREE.Mesh(new THREE.TorusGeometry(0.022, 0.006, 6, 12, Math.PI), E.white); hd.rotation.z = -Math.PI / 2; hd.position.set(0.04, 0.04, 0); mug.add(hd);
  const coffee = new THREE.Mesh(new THREE.CircleGeometry(0.032, 14), std('#5a2e12', { roughness: 0.2 })); coffee.rotation.x = -Math.PI / 2; coffee.position.y = 0.03; mug.add(coffee);
  const stream = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.006, 0.12, 6), std('#4a240c', { roughness: 0.1 })); stream.position.set(0, 0.17, 0.15); g.add(stream);
  const led = new THREE.Mesh(new THREE.CircleGeometry(0.012, 12), new THREE.MeshBasicMaterial({ color: '#33ff66' })); led.position.set(0.12, 0.33, 0.131); g.add(led);
  const lbl = canvasTex(256, 64, (c, w, h) => { c.clearRect(0, 0, w, h); rtlText(c, 'אספרסו', w / 2, h / 2 + 2, h * 0.6, '#ffe9c2', { weight: 900, fit: w - 20 }); });
  const lm = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.05), new THREE.MeshBasicMaterial({ map: lbl, transparent: true })); lm.position.set(-0.03, 0.33, 0.131); g.add(lm);
  return { group: shadows(g), mug, coffee, stream, led };
}
/** A retro boombox (y = 0 under it, front +z). */
function radio() {
  const g = new THREE.Group(), E = EM(), body = std('#2c5a8a', { roughness: 0.35, metalness: 0.2 });
  rbox(0.46, 0.24, 0.13, 0.03, body, 0, 0, 0, g);
  const cones: THREE.Mesh[] = [];
  for (const s of [-1, 1]) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.065, 0.012, 8, 20), E.chrome); ring.position.set(s * 0.14, 0.12, 0.066); g.add(ring);
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.058, 0.03, 20, 1, true), E.black); cone.rotation.x = -Math.PI / 2; cone.position.set(s * 0.14, 0.12, 0.062); g.add(cone); cones.push(cone);
  }
  // the display: the station's FM number in amber when on (drawn by setDial)
  const dialTex = canvasTex(192, 80, (c, w, h) => { c.fillStyle = '#17130b'; c.fillRect(0, 0, w, h); });
  const dial = new THREE.Mesh(new THREE.PlaneGeometry(0.13, 0.054), new THREE.MeshBasicMaterial({ map: dialTex, toneMapped: false })); dial.position.set(0, 0.16, 0.066); g.add(dial);
  for (let i = 0; i < 4; i++) box(0.018, 0.012, 0.02, E.chrome, -0.04 + i * 0.027, 0.245, 0.03, g);
  const hnd = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.012, 6, 20, Math.PI), E.black); hnd.position.set(0, 0.24, -0.02); g.add(hnd);
  const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.003, 0.004, 0.42, 6), E.chrome); ant.position.set(0.17, 0.42, -0.04); ant.rotation.z = -0.45; g.add(ant);
  return { group: shadows(g), cones, dial, dialTex };
}
/** A wall clock (faces +z): the hands are returned to set the game's hour. */
function wallClock() {
  const g = new THREE.Group(), E = EM();
  const face = canvasTex(256, 256, (c, w, h) => {
    c.fillStyle = '#fffdf4'; c.beginPath(); c.arc(w / 2, h / 2, 124, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#1c1e22'; for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; c.save(); c.translate(w / 2 + Math.sin(a) * 104, h / 2 - Math.cos(a) * 104); c.rotate(a); c.fillRect(-3, -10, 6, i % 3 ? 14 : 22); c.restore(); }
  });
  const f = new THREE.Mesh(new THREE.CircleGeometry(0.16, 28), new THREE.MeshStandardMaterial({ map: face, roughness: 0.5 })); g.add(f);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.165, 0.014, 8, 28), std('#d8322a', { roughness: 0.4 })); g.add(rim);
  const hand = (len: number, w: number) => { const p = new THREE.Group(); const b = new THREE.Mesh(new THREE.BoxGeometry(w, len, 0.005), E.black); b.position.y = len / 2 - 0.015; p.add(b); p.position.z = 0.006; g.add(p); return p; };
  return { group: g, hour: hand(0.09, 0.016), min: hand(0.13, 0.01) };
}
/** An aluminium window with curtains (faces +z; the glass is drawn on both sides of a wall, in front of it). */
function windowPane(w: number, h: number, inside: boolean, bars: boolean) {
  const g = new THREE.Group(), al = std('#c9ced3', { metalness: 0.7, roughness: 0.35 });
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(w, h), inside
    ? new THREE.MeshStandardMaterial({ color: '#cfe8f4', emissive: '#a8d8f0', emissiveIntensity: 0.55, roughness: 0.1 })
    : new THREE.MeshStandardMaterial({ color: '#3d5866', roughness: 0.05, metalness: 0.6 }));
  glass.position.z = 0.004; g.add(glass);
  const cm = new THREE.MeshStandardMaterial({ map: TX().curtain, roughness: 0.95, side: THREE.DoubleSide, transparent: true, opacity: inside ? 1 : 0.9 });
  for (const s of [-1, 1]) { const c = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.34, h * 0.96), cm); c.position.set(s * w * 0.33, 0, inside ? 0.03 : 0.008); g.add(c); }
  for (const [ww, hh, x, y] of [[w + 0.06, 0.04, 0, h / 2], [w + 0.06, 0.04, 0, -h / 2], [0.04, h, -w / 2, 0], [0.04, h, w / 2, 0], [0.025, h, 0, 0]] as const) box(ww, hh, 0.04, al, x, y, 0.012, g);
  if (bars) for (let i = 1; i < 6; i++) box(0.018, h + 0.06, 0.018, std('#e4e6e8', { metalness: 0.5 }), -w / 2 + i * w / 6, 0, 0.06, g);
  return g;
}

// ------------------------------------------------------------ the building
export interface CaravanView {
  group: THREE.Group;
  roofs: THREE.Object3D[]; // hidden while you're inside (third person)
  solids: THREE.Object3D[]; // the camera stops at them
  tv: { screen: THREE.Mesh; overlay: THREE.Mesh; off: THREE.Material; overlayTex: THREE.CanvasTexture; statsTex: THREE.CanvasTexture };
  radio: THREE.Object3D; // the boombox (front +z): the camera moves in on it when its panel is open
  /** Every frame: t = seconds, hour = the game clock, coffee: 0 idle / 1 brewing / 2 ready, radio on. */
  update(t: number, hour: number, coffee: 0 | 1 | 2, radioOn: boolean): void;
  /** The radio's display: the station's FM number + its colour, or null = off (redrawn only when it changes). */
  setDial(fm: string | null, color?: string): void;
}

export function caravanBuilding(): CaravanView {
  const C = CARAVAN, F = C.floor, t = C.wall, H = C.h, g = new THREE.Group(), E = EM(), tx = TX();
  const solids: THREE.Object3D[] = [], roofs: THREE.Object3D[] = [];
  const W = C.x1 - C.x0, D = C.z1 - C.z0, cx = (C.x0 + C.x1) / 2, cz = (C.z0 + C.z1) / 2, yb = 0.12, top = F + H;
  const plain = std('#d9d4c8', { roughness: 0.8 });
  // a wall box with the ribbed sheet outside and plywood inside
  const wall = (x0: number, x1: number, z0: number, z1: number, y0: number, y1: number, out: '+x' | '-x' | '+z' | '-z') => {
    const len = Math.max(x1 - x0, z1 - z0), o = tiled(tx.ribs, len / 1.2, (y1 - y0) / 2.4, { roughness: 0.45, metalness: 0.25 }), i = tiled(tx.ply, len / 1.3, (y1 - y0) / 2.3, { roughness: 0.7 });
    const faces = ['+x', '-x', '+y', '-y', '+z', '-z'].map((f) => (f === out ? o : f[1] === 'y' ? plain : f[1] === out[1] ? i : plain));
    const b = box(x1 - x0, y1 - y0, z1 - z0, faces, (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, g); solids.push(b); return b;
  };
  // cinder blocks under it, the dark underside / skirt band, the floor
  const block = std('#9a9a94', { roughness: 1 });
  for (const x of [C.x0 + 0.3, cx, C.x1 - 0.3]) for (const z of [C.z0 + 0.25, C.z1 - 0.25]) box(0.4, yb, 0.2, block, x, yb / 2, z, g);
  box(W - 0.1, 0.04, D - 0.1, std('#3a3a36', { roughness: 1 }), cx, yb + 0.02, cz, g);
  const fl = new THREE.Mesh(new THREE.PlaneGeometry(W - 2 * t, D - 2 * t), tiled(tx.vinyl, (W - 2 * t) / 0.9, (D - 2 * t) / 0.9, { roughness: 0.5 }));
  fl.rotation.x = -Math.PI / 2; fl.position.set(cx, F + 0.002, cz); fl.receiveShadow = true; g.add(fl);
  box(W - 2 * t, F - yb, D - 2 * t, std('#5a554c'), cx, (F + yb) / 2, cz, g); // the floor's body
  // walls (door in the south wall), a trim band round the bottom and the top outside
  const d = C.door;
  wall(C.x0, C.x1, C.z0, C.z0 + t, yb, top, '-z');
  wall(C.x0, C.x0 + t, C.z0 + t, C.z1 - t, yb, top, '-x');
  wall(C.x1 - t, C.x1, C.z0 + t, C.z1 - t, yb, top, '+x');
  wall(C.x0, d.x0, C.z1 - t, C.z1, yb, top, '+z');
  wall(d.x1, C.x1, C.z1 - t, C.z1, yb, top, '+z');
  wall(d.x0, d.x1, C.z1 - t, C.z1, F + d.h, top, '+z');
  wall(d.x0, d.x1, C.z1 - t, C.z1, yb, F, '+z');
  const trim = std('#2a6f86', { roughness: 0.5 });
  for (const y of [yb + 0.05, top - 0.06]) {
    box(W + 0.04, 0.1, 0.02, trim, cx, y, C.z0 - 0.01, g); box(0.02, 0.1, D + 0.04, trim, C.x0 - 0.01, y, cz, g); box(0.02, 0.1, D + 0.04, trim, C.x1 + 0.01, y, cz, g);
    box(d.x0 - C.x0 + 0.02, 0.1, 0.02, trim, (C.x0 + d.x0) / 2, y, C.z1 + 0.01, g); box(C.x1 - d.x1 + 0.02, 0.1, 0.02, trim, (d.x1 + C.x1) / 2, y, C.z1 + 0.01, g);
  }
  // windows: two on the north wall (over the couch / the kitchenette), one east, one south (barred) east of the door
  const win = (x: number, z: number, rot: number, w: number, h: number, y: number, bars = false) => {
    const o = windowPane(w, h, false, bars), i = windowPane(w, h, true, false);
    const n = new THREE.Vector3(Math.sin(rot), 0, Math.cos(rot));
    o.position.set(x + n.x * (t / 2), y, z + n.z * (t / 2)); o.rotation.y = rot; g.add(o);
    i.position.set(x - n.x * (t / 2), y, z - n.z * (t / 2)); i.rotation.y = rot + Math.PI; g.add(i);
  };
  win(-0.3, C.z0 + t / 2, Math.PI, 1.1, 0.6, F + 1.55);
  win(2.6, C.z0 + t / 2, Math.PI, 0.8, 0.5, F + 1.65);
  win(C.x1 - t / 2, cz - 0.45, Math.PI / 2, 0.7, 0.55, F + 1.6);
  win(1.3, C.z1 - t / 2, 0, 0.9, 0.6, F + 1.5, true);
  // the roof: a slightly bowed slab with an overhang, a satellite dish, a vent; the ceiling with a fluorescent tube
  const roof = new THREE.Group(); g.add(roof); roofs.push(roof);
  const rf = box(W + 0.16, 0.08, D + 0.16, std('#e2e2dc', { roughness: 0.7, metalness: 0.2 }), cx, top + 0.04, cz, roof); solids.push(rf);
  box(W + 0.16, 0.05, 0.4, std('#d4d4cc', { metalness: 0.2 }), cx, top + 0.1, cz, roof);
  const dish = new THREE.Mesh(new THREE.SphereGeometry(0.3, 18, 10, 0, Math.PI * 2, 0, 0.9), std('#f0f0ec', { side: THREE.DoubleSide, roughness: 0.4 }));
  dish.rotation.set(-1.0, 0.6, 0); dish.position.set(C.x1 - 0.7, top + 0.5, C.z1 - 0.6); roof.add(shadows(dish));
  cyl(0.02, 0.02, 0.4, E.steel, C.x1 - 0.7, top + 0.08, C.z1 - 0.5, roof, 8);
  box(0.35, 0.2, 0.35, E.steel, C.x0 + 0.7, top + 0.18, C.z0 + 0.6, roof);
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(W - 2 * t, D - 2 * t), std('#efeadf', { roughness: 0.9, side: THREE.DoubleSide })); ceil.rotation.x = Math.PI / 2; ceil.position.set(cx, top - 0.005, cz); roof.add(ceil);
  for (const x of [cx - 1.6, cx + 1.4]) { box(1.0, 0.05, 0.12, std('#ffffff', { emissive: '#fff6dc', emissiveIntensity: 1.4 }), x, top - 0.03, cz, roof); }
  const light = new THREE.PointLight('#ffe2b0', 4.5, 8, 1.4); light.position.set(cx, top - 0.35, cz); g.add(light);
  // outside: an AC unit on the north wall (a drip stain under it), pallet steps, a doormat, a plastic chair, the hitch
  const ac = rbox(0.8, 0.55, 0.3, 0.03, std('#f4f4f0', { roughness: 0.4 }), 1.4, F + 0.3, C.z0 - 0.17, g);
  const fan = new THREE.Mesh(new THREE.CircleGeometry(0.2, 20), std('#3a3d42')); fan.position.set(1.55, F + 0.575, C.z0 - 0.325); fan.rotation.y = Math.PI; g.add(fan); void ac;
  const pallet = std('#b98a55', { roughness: 0.9 });
  for (let i = 0; i < 2; i++) { const h = F * (2 - i) / 2; for (let k = 0; k < 4; k++) box(d.x1 - d.x0 + 0.2, 0.04, 0.08, pallet, (d.x0 + d.x1) / 2, h - 0.02, C.z1 + 0.06 + i * 0.35 + k * 0.09, g); box(d.x1 - d.x0 + 0.2, h - 0.04, 0.3, std('#7a5a36'), (d.x0 + d.x1) / 2, (h - 0.04) / 2, C.z1 + 0.18 + i * 0.35, g); }
  box(d.x1 - d.x0 - 0.1, 0.015, 0.5, std('#4a3a2c', { roughness: 1 }), (d.x0 + d.x1) / 2, 0.01, C.z1 + 1.0, g);
  const ch = plasticChair(); ch.position.set(d.x0 - 0.55, 0, C.z1 + 0.6); ch.rotation.y = 0.5; g.add(ch);
  const ash2 = ashtray(); ash2.position.set(d.x0 - 0.9, 0, C.z1 + 0.25); ash2.scale.setScalar(0.9); g.add(ash2); // the old coffee tin they used before
  const hitch = std('#3a3d42', { metalness: 0.5, roughness: 0.5 });
  for (const s of [-1, 1]) { const b = box(1.0, 0.07, 0.07, hitch, C.x1 + 0.45, yb + 0.1, cz + s * 0.35, g); b.rotation.y = -s * 0.62; }
  cyl(0.05, 0.05, 0.08, hitch, C.x1 + 0.88, yb + 0.06, cz, g, 12);
  const jw = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.03, 8, 16), E.black); jw.position.set(C.x1 + 0.75, 0.1, cz); g.add(jw);
  cyl(0.03, 0.03, 0.2, hitch, C.x1 + 0.75, 0.1, cz, g, 8);
  // the door: propped open against the outside wall; the name sign over it
  const leaf = new THREE.Group(); leaf.position.set(d.x1, F + 0.01, C.z1 + 0.01); leaf.rotation.y = 1.75; g.add(leaf);
  box(d.x1 - d.x0 - 0.04, d.h - 0.03, 0.04, tiled(tx.ribs, 0.8, 0.9, { roughness: 0.45, metalness: 0.25 }), -(d.x1 - d.x0) / 2, (d.h - 0.03) / 2, 0, leaf);
  const kn = new THREE.Mesh(new THREE.SphereGeometry(0.025, 10, 8), E.chrome); kn.position.set(-(d.x1 - d.x0) + 0.08, 1.0, 0.04); leaf.add(kn);
  for (const x of [d.x0, d.x1]) box(0.05, d.h, t + 0.04, trim, x, F + d.h / 2, C.z1 - t / 2, g);
  const signT = canvasTex(768, 256, nameSign);
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.5), new THREE.MeshStandardMaterial({ map: signT, roughness: 0.4, emissive: '#ffffff', emissiveMap: signT, emissiveIntensity: 0.25 }));
  sign.position.set(-0.3, F + 1.75, C.z1 + 0.012); g.add(sign); // on the outer wall over where the TV is inside

  // ---------------------------------------------------------- inside
  const cc = couch(); cc.position.set((COUCH.x0 + COUCH.x1) / 2, F, (COUCH.z0 + COUCH.z1) / 2); g.add(cc);
  const ct = coffeeTable(); ct.position.set(CTABLE.x, F, CTABLE.z); g.add(ct);
  // kitchenette: cabinets, a counter, a small sink, a microwave, the espresso machine and the radio
  const K = KITCHENETTE, kw = K.x1 - K.x0, kd = K.z1 - K.z0, kx = (K.x0 + K.x1) / 2, kz = (K.z0 + K.z1) / 2;
  const cab = std('#e8e0cf', { roughness: 0.6 });
  box(kw, K.h - 0.04, kd, cab, kx, F + (K.h - 0.04) / 2, kz, g);
  for (let i = 0; i < 3; i++) { box(kw / 3 - 0.03, K.h - 0.16, 0.012, std('#c9b48e', { roughness: 0.5 }), K.x0 + kw / 6 + i * kw / 3, F + K.h / 2, K.z1 + 0.006, g); box(0.1, 0.015, 0.02, E.chrome, K.x0 + kw / 6 + i * kw / 3, F + K.h - 0.16, K.z1 + 0.02, g); }
  box(kw + 0.02, 0.04, kd + 0.03, std('#6d7c84', { roughness: 0.3 }), kx, F + K.h - 0.02, kz + 0.01, g);
  const sk = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.01, 0.3), E.steel); sk.position.set(K.x0 + 0.95, F + K.h + 0.002, kz); g.add(sk);
  const fau = cyl(0.012, 0.012, 0.22, E.chrome, K.x0 + 0.95, F + K.h, K.z0 + 0.06, g, 8); void fau;
  rbox(0.42, 0.26, 0.32, 0.02, std('#f2f2ee'), K.x0 + 1.4, F + K.h + 1.05, K.z0 + 0.2, g); // a microwave on a wall shelf
  box(0.7, 0.03, 0.34, E.wood, K.x0 + 1.35, F + K.h + 1.03, K.z0 + 0.19, g);
  const esp = espresso(); esp.group.position.set(K.x0 + 0.45, F + K.h, kz - 0.06); g.add(esp.group);
  const rd = radio(); rd.group.position.set(K.x1 - 0.45, F + K.h, kz - 0.02); rd.group.rotation.y = -0.25; g.add(rd.group);
  // the smoking corner: a round plastic table, two chairs, the ashtray, the sign
  const st = new THREE.Group(); st.position.set(SMOKE_TABLE.x, F, SMOKE_TABLE.z); g.add(st);
  cyl(SMOKE_TABLE.r, SMOKE_TABLE.r, 0.03, std('#f4f4f0', { roughness: 0.4 }), 0, 0.7, 0, st, 28);
  cyl(0.04, 0.03, 0.7, std('#f4f4f0', { roughness: 0.4 }), 0, 0, 0, st, 12);
  cyl(0.2, 0.2, 0.02, std('#f4f4f0'), 0, 0, 0, st, 20);
  const at = ashtray(); at.position.set(0.05, 0.73, 0.02); st.add(at);
  const lighter = rbox(0.02, 0.06, 0.012, 0.004, std('#2f86d8'), -0.12, 0.73, 0.06, st); lighter.rotation.z = Math.PI / 2;
  for (const [a, x, z] of [[-Math.PI / 2, -0.55, 0], [Math.PI, 0, -0.55]] as const) { const c2 = plasticChair(); c2.position.set(x, 0, z); c2.rotation.y = a + Math.PI; st.add(c2); }
  const ss = canvasTex(384, 288, smokeSign);
  const sm = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.375), new THREE.MeshStandardMaterial({ map: ss, roughness: 0.5 })); sm.rotation.y = -Math.PI / 2; sm.position.set(C.x1 - t - 0.006, F + 1.3, SMOKE_TABLE.z + 0.15); g.add(sm);
  // the wall clock over the couch, a poster
  const clk = wallClock(); clk.group.position.set(COUCH.x1 + 0.35, F + 1.75, C.z0 + t + 0.01); g.add(clk.group);
  // the TV on a wall bracket (south wall, screen facing the couch)
  const tvg = new THREE.Group(); tvg.position.set(TV.x, F + TV.y, TV.z); tvg.rotation.y = Math.PI; g.add(tvg);
  rbox(TV.w + 0.06, TV.h + 0.06, 0.06, 0.02, E.black, 0, -(TV.h + 0.06) / 2, 0, tvg);
  box(0.2, 0.2, 0.05, E.steelDark, 0, 0, -0.05, tvg);
  const off = new THREE.MeshStandardMaterial({ color: '#0c0d10', roughness: 0.08, metalness: 0.4 });
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(TV.w, TV.h), off); screen.position.z = 0.032; tvg.add(screen);
  const overlayTex = canvasTex(1024, 576, () => {});
  const overlay = new THREE.Mesh(new THREE.PlaneGeometry(TV.w, TV.h), new THREE.MeshBasicMaterial({ map: overlayTex, transparent: true, depthWrite: false }));
  overlay.position.z = 0.034; overlay.visible = false; tvg.add(overlay);
  const statsTex = canvasTex(512, 288, () => {});
  const led = new THREE.Mesh(new THREE.CircleGeometry(0.008, 8), new THREE.MeshBasicMaterial({ color: '#ff3020' })); led.position.set(TV.w / 2 - 0.02, -TV.h / 2 - 0.015, 0.031); tvg.add(led);

  shadows(g); light.castShadow = false;
  let dialKey = '-';
  const view: CaravanView = {
    group: g, roofs, solids,
    tv: { screen, overlay, off, overlayTex, statsTex },
    radio: rd.group,
    setDial(fm, color = '#ffb02e') {
      const k = fm ? `${fm}|${color}` : '';
      if (k === dialKey) return;
      dialKey = k;
      redraw(rd.dialTex, (c, w, h) => {
        c.fillStyle = fm ? '#241a08' : '#17130b'; c.fillRect(0, 0, w, h);
        if (!fm) return;
        c.fillStyle = color; c.fillRect(0, h - 8, w, 8);
        c.fillStyle = '#ffcf6b'; c.shadowColor = '#ffb02e'; c.shadowBlur = 12;
        c.font = `800 ${h * 0.58}px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle';
        c.fillText(`FM ${fm}`, w / 2, h * 0.44);
      });
    },
    update(tt, hour, coffee, radioOn) {
      const h = ((hour % 12) + 12) % 12;
      clk.hour.rotation.z = -h / 12 * Math.PI * 2; clk.min.rotation.z = -(hour % 1) * Math.PI * 2;
      esp.mug.visible = coffee > 0; esp.stream.visible = coffee === 1;
      esp.coffee.position.y = coffee === 2 ? 0.07 : 0.01 + ((tt * 0.15) % 1) * 0.06;
      (esp.led.material as THREE.MeshBasicMaterial).color.set(coffee === 1 ? '#ff9a1a' : coffee === 2 ? '#33ff66' : '#2a3a2a');
      for (const c of rd.cones) c.scale.setScalar(radioOn ? 1 + Math.max(0, Math.sin(tt * 13)) * 0.12 : 1);
    },
  };
  return view;
}
/** The tablet's picture: the caravan from outside (door side), centred. */
export function caravanPic() {
  const v = caravanBuilding(), C = CARAVAN;
  v.group.position.set(-(C.x0 + C.x1) / 2, 0, -(C.z0 + C.z1) / 2);
  const g = new THREE.Group(); g.add(v.group); return g;
}
/** Draws the TV's stats channel / camera overlay. */
export function drawTvStats(tex: THREE.CanvasTexture, rows: [string, string][], title: string) {
  redraw(tex, (c, w, h) => {
    const gr = c.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#1d3557'); gr.addColorStop(1, '#0d1b2a'); c.fillStyle = gr; c.fillRect(0, 0, w, h);
    c.fillStyle = '#ffd23f'; c.fillRect(0, 0, w, 46);
    rtlText(c, title, w / 2, 25, 28, '#1d3557', { weight: 900, fit: w - 40 });
    rows.forEach(([k, v], i) => {
      const y = 76 + i * 36;
      c.fillStyle = i % 2 ? 'rgba(255,255,255,.04)' : 'rgba(255,255,255,.09)'; c.fillRect(16, y - 16, w - 32, 32);
      rtlText(c, k, w - 30, y, 22, '#cfe3ff', { weight: 700, align: 'right' });
      c.direction = 'ltr'; c.textAlign = 'left'; c.font = '800 24px Fredoka, Arial'; c.fillStyle = '#ffffff'; c.fillText(v, 30, y + 1);
    });
  });
}
