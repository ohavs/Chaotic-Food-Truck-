// The base character for everybody (chefs + customers): a round, smooth "bean" with clear parts — a big round head
// with a drawn face, a soft egg body (belly), rubber-hose arms with chunky four-finger hands, short rubber legs and big shoes.
// Everything comes from a Look (data/looks.ts): proportions are part sizes, clothes are colours / textures on the
// parts, hair / beard / hats are separate meshes. Animation is procedural (walk / run / idle / carry / reach / wave /
// sit / slump) with spring "floppy" touches: the head, belly, hat and hands lag and overshoot a little.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { EYE_COLORS, HAIRS, HATS, INKS, LIP_COLORS, PRINT_FONTS, SKINS, TINTS, type Look } from '../data/looks';
import { model, type ModelName } from './assets';
import { rtlText } from './canvas';
import type { Clip } from './chars';
import { EMOTE_BY_ID, type EmoteId, type GestureId } from '../data/emotes';
import { pistolMesh } from './guns';

export type Mood = 'normal' | 'happy' | 'angry' | 'shock' | 'sad' | 'stoned' | 'dead'; // stoned: red, heavy-lidded eyes + a dopey grin

// ------------------------------------------------------------ base sizes (metres, before the look's multipliers)
const R_HEAD = 0.2;
/** Finger curls [thumb, index, middle, ring, pinky] for the hand poses. */
const RELAXED = [0.3, 0.3, 0.35, 0.42, 0.5], GRIP = [0.55, 0.6, 0.62, 0.65, 0.68], OPEN = [0, 0, 0, 0.05, 0.1];
const ez = (x: number) => x * x * (3 - 2 * x);
/** Slapped: seconds on the ground before getting up (the sim's ARS.slapDown minus the get-up). */
export const SLAP_UP = 2.1;
const FIST = [1, 1, 1, 1, 1], MIDDLE = [1, 1, 0, 1, 1], SMOKE = [0.55, 0.05, 0.08, 0.85, 0.95];
const GUN = [0.25, 0.5, 1, 1, 1]; // a pistol grip: the index on the trigger
const POINT = [1, 0, 1, 1, 1], BEAK = [0.85, 0.45, 0.45, 0.45, 0.45], LOOSE = [0.6, 0.7, 0.72, 0.75, 0.78];
const PUFF = new THREE.SphereGeometry(1, 8, 6);
/** Seconds of the 'Flung' clip (thrown on the back by the sprinkler, lying, up again). */
export const FLUNG_T = 2.1;
interface Hand { g: THREE.Group; fingers: { j: THREE.Group[]; cur: number }[]; side: number; cig: THREE.Group; ember: THREE.Mesh; jnt: THREE.Group; jEmber: THREE.Mesh; gun: THREE.Group; mug: THREE.Group; gest: number }
const TORSO_H = 0.56;
const HIP_Y = 0.5; // hip joints above the floor (legs ×1)
const ARM = 0.46;
const ARM_R = 0.05;
const LEG_R = 0.065;

const loader = new GLTFLoader();
const wear = new Map<string, Promise<THREE.Object3D>>();
const wearReady = new Map<string, THREE.Object3D>();
function loadWear(file: string) {
  let p = wear.get(file);
  if (!p) { p = loader.loadAsync(`./assets/${file}.glb`).then((g) => { wearReady.set(file, g.scene); return g.scene; }); wear.set(file, p); }
  return p;
}
/** Hats that come from model files: load them once (beans built before they arrive go without). */
export const preloadWear = () => Promise.all(Object.values(HATS).filter((h) => h.file).map((h) => loadWear(h.file!).catch(() => null)));

// ------------------------------------------------------------ geometry helpers
/** A smooth tube along a path that changes every frame (arms / legs): positions + normals rewritten in place. */
class Noodle {
  geo = new THREE.BufferGeometry();
  private pos: Float32Array;
  private nor: Float32Array;
  constructor(public seg = 16, public rad = 12) {
    const n = (seg + 1) * (rad + 1);
    this.pos = new Float32Array(n * 3); this.nor = new Float32Array(n * 3);
    const uv = new Float32Array(n * 2), idx: number[] = [];
    for (let i = 0; i <= seg; i++) for (let j = 0; j <= rad; j++) { uv[(i * (rad + 1) + j) * 2] = j / rad; uv[(i * (rad + 1) + j) * 2 + 1] = 1 - i / seg; }
    for (let i = 0; i < seg; i++) for (let j = 0; j < rad; j++) {
      const a = i * (rad + 1) + j, b = a + rad + 1;
      idx.push(a, b, a + 1, b, b + 1, a + 1);
    }
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    this.geo.setAttribute('normal', new THREE.BufferAttribute(this.nor, 3));
    this.geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    this.geo.setIndex(idx);
    this.geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 3);
  }
  /** Quadratic bezier a → c → b, radius r0 → r1, `side` = a vector across the bend (keeps the twist stable). */
  set(a: THREE.Vector3, c: THREE.Vector3, b: THREE.Vector3, r0: number, r1: number, side: THREE.Vector3) {
    const { seg, rad, pos, nor } = this, p = new THREE.Vector3(), t1 = new THREE.Vector3(), n = new THREE.Vector3(), bn = new THREE.Vector3();
    for (let i = 0; i <= seg; i++) {
      const t = i / seg, u = 1 - t;
      p.set(0, 0, 0).addScaledVector(a, u * u).addScaledVector(c, 2 * u * t).addScaledVector(b, t * t);
      t1.copy(c).sub(a).multiplyScalar(2 * u).addScaledVector(b.clone().sub(c), 2 * t).normalize();
      n.crossVectors(side, t1).normalize(); bn.crossVectors(t1, n).normalize();
      const r = r0 + (r1 - r0) * t * t * 0.6 + (r1 - r0) * t * 0.4; // a little wider in the middle feels softer
      for (let j = 0; j <= rad; j++) {
        const ang = (j / rad) * Math.PI * 2, cx = Math.cos(ang), cy = Math.sin(ang), k = (i * (rad + 1) + j) * 3;
        const nx = n.x * cx + bn.x * cy, ny = n.y * cx + bn.y * cy, nz = n.z * cx + bn.z * cy;
        nor[k] = nx; nor[k + 1] = ny; nor[k + 2] = nz;
        pos[k] = p.x + nx * r; pos[k + 1] = p.y + ny * r; pos[k + 2] = p.z + nz * r;
      }
    }
    this.geo.attributes.position.needsUpdate = true;
    this.geo.attributes.normal.needsUpdate = true;
  }
}

/** A canvas texture (sRGB). */
function tex(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
const mat = (color: string | THREE.Color, o: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.62, metalness: 0, ...o });
const shade = (hex: string, k: number) => { const c = new THREE.Color(hex); const hsl = { h: 0, s: 0, l: 0 }; c.getHSL(hsl); return new THREE.Color().setHSL(hsl.h, hsl.s, Math.max(0, Math.min(1, hsl.l * k))); };
const css = (c: THREE.Color) => `#${c.getHexString()}`;

// ------------------------------------------------------------ the face (drawn on the head sphere's texture)
// Head = SphereGeometry: u = 0.25 faces +z (front), v = 0 top. Canvas 512×256: x 128 = front centre, y 128 = equator;
// 81.5 px per radian both ways, so shapes drawn near the front keep their proportions.
const FX = 128, FY = 128;
export function drawFace(g: CanvasRenderingContext2D, l: Look, mood: Mood, blink = false, mark = 0) {
  const skin = SKINS[l.skin] ?? SKINS[0];
  g.fillStyle = skin; g.fillRect(0, 0, 512, 256);
  const ink = '#2a1c18';
  const es = l.eyeSize, eyeY = FY - 6, gap = 26 + (es - 1) * 14;
  const eS = [es * (1 - l.wonky * 0.22), es * (1 + l.wonky * 0.3) * (l.eyes === 1 ? 1.25 : 1)], eY = [eyeY, eyeY - l.wonky * 7];
  // cheeks + freckles
  if (l.cheeks || mood === 'angry') {
    g.fillStyle = mood === 'angry' ? 'rgba(230,40,30,.45)' : 'rgba(255,110,120,.35)';
    for (const s of [-1, 1]) { g.beginPath(); g.ellipse(FX + s * 40, FY + 22, 15, 9, 0, 0, Math.PI * 2); g.fill(); }
  }
  if (l.freckles) {
    g.fillStyle = 'rgba(140,80,40,.55)';
    for (const [dx, dy] of [[-44, 12], [-36, 18], [-48, 20], [-40, 25], [44, 12], [36, 18], [48, 20], [40, 25]]) { g.beginPath(); g.arc(FX + dx, FY + dy, 1.8, 0, Math.PI * 2); g.fill(); }
  }
  // makeup: eye shadow under everything else around the eyes (heavy = "chakhla": big purple-blue lids)
  if (l.makeup > 0) {
    const heavy = l.makeup === 2;
    for (const sx of [-1, 1]) {
      const gr = g.createRadialGradient(FX + sx * 26, FY - 14, 2, FX + sx * 26, FY - 14, heavy ? 30 : 20);
      gr.addColorStop(0, heavy ? 'rgba(150,60,230,.95)' : 'rgba(190,130,170,.5)'); gr.addColorStop(0.6, heavy ? 'rgba(60,150,255,.6)' : 'rgba(190,130,170,.2)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr; g.beginPath(); g.ellipse(FX + sx * 26, FY - 14, heavy ? 30 : 20, heavy ? 22 : 14, 0, 0, Math.PI * 2); g.fill();
    }
    g.fillStyle = heavy ? 'rgba(255,40,90,.5)' : 'rgba(255,110,130,.3)';
    for (const sx of [-1, 1]) { g.beginPath(); g.ellipse(FX + sx * 44, FY + 20, heavy ? 22 : 15, heavy ? 12 : 8, sx * 0.3, 0, Math.PI * 2); g.fill(); }
    if (heavy) { g.fillStyle = '#2a1c18'; g.beginPath(); g.arc(FX + 30, FY + 30, 2.6, 0, Math.PI * 2); g.fill(); } // beauty mark
  }
  // nose (drawn)
  g.fillStyle = shade(skin, 0.82).getStyle();
  g.strokeStyle = shade(skin, 0.6).getStyle(); g.lineWidth = 2.5;
  const ny = FY + 12;
  g.save(); g.translate(FX, ny); g.scale(l.noseSize, l.noseSize); g.translate(-FX, -ny);
  switch (l.nose) {
    case 1: g.beginPath(); g.ellipse(FX, ny, 7, 6, 0, 0, Math.PI * 2); g.fill(); break; // button
    case 2: g.beginPath(); g.ellipse(FX, ny + 2, 15, 13, 0, 0, Math.PI * 2); g.fill(); g.stroke(); // big potato (gnome)
      g.fillStyle = 'rgba(255,255,255,.35)'; g.beginPath(); g.ellipse(FX - 5, ny - 3, 5, 3.5, -0.4, 0, Math.PI * 2); g.fill(); break;
    case 3: g.beginPath(); g.moveTo(FX - 3, ny - 16); g.quadraticCurveTo(FX + 12, ny + 8, FX - 4, ny + 9); g.stroke(); break; // long line
    case 4: g.beginPath(); g.ellipse(FX, ny + 1, 12, 9, 0, 0, Math.PI * 2); g.fillStyle = '#ff9fb0'; g.fill(); g.stroke(); // pig
      g.fillStyle = '#7a3a48'; for (const s of [-1, 1]) { g.beginPath(); g.ellipse(FX + s * 4.5, ny + 1, 2, 3.5, 0, 0, Math.PI * 2); g.fill(); } break;
    case 5: g.beginPath(); g.arc(FX, ny + 1, 11, 0, Math.PI * 2); g.fillStyle = '#e8322a'; g.fill(); // clown
      g.fillStyle = 'rgba(255,255,255,.6)'; g.beginPath(); g.arc(FX - 4, ny - 3, 3.5, 0, Math.PI * 2); g.fill(); break;
    default: g.beginPath(); g.arc(FX - 4, ny, 2, 0, Math.PI * 2); g.arc(FX + 4, ny, 2, 0, Math.PI * 2); g.fill(); // nostrils
  }
  g.restore();
  // eyes
  const iris = EYE_COLORS[l.eyeColor] ?? EYE_COLORS[0];
  const eye = (x: number, y: number, s: number, look = 0) => {
    if (mood === 'dead') { // cartoon dead: a cross for each eye
      g.strokeStyle = ink; g.lineWidth = 5; g.lineCap = 'round';
      const r = 10 * s;
      g.beginPath(); g.moveTo(x - r, y - r); g.lineTo(x + r, y + r); g.moveTo(x + r, y - r); g.lineTo(x - r, y + r); g.stroke();
      return;
    }
    if (blink || mood === 'happy' && l.eyes !== 4) { // closed / happy arcs
      g.strokeStyle = ink; g.lineWidth = 4; g.lineCap = 'round';
      g.beginPath(); if (mood === 'happy' && !blink) g.arc(x, y + 4, 9 * s, Math.PI * 1.15, Math.PI * 1.85); else { g.moveTo(x - 9 * s, y); g.lineTo(x + 9 * s, y); } g.stroke();
      return;
    }
    if (mood === 'stoned') { // bloodshot, heavy lids, looking nowhere in particular
      g.fillStyle = '#ffd6d2'; g.beginPath(); g.ellipse(x, y, 11 * s, 10 * s, 0, 0, Math.PI * 2); g.fill();
      g.strokeStyle = 'rgba(220,40,40,.8)'; g.lineWidth = 1.4;
      for (const a of [0.3, 2.6, 3.6, 5.9]) { g.beginPath(); g.moveTo(x + Math.cos(a) * 10 * s, y + Math.sin(a) * 9 * s); g.lineTo(x + Math.cos(a + 0.25) * 5 * s, y + Math.sin(a + 0.25) * 4 * s); g.stroke(); }
      g.fillStyle = iris; g.beginPath(); g.arc(x + look * 1.5, y + 4 * s, 6 * s, 0, Math.PI * 2); g.fill();
      g.fillStyle = ink; g.beginPath(); g.arc(x + look * 1.5, y + 4 * s, 3 * s, 0, Math.PI * 2); g.fill();
      g.fillStyle = shade(skin, 0.86).getStyle(); g.beginPath(); g.ellipse(x, y - 3 * s, 13 * s, 9 * s, 0, Math.PI, Math.PI * 2); g.fill(); g.fillRect(x - 13 * s, y - 3 * s, 26 * s, 3 * s); // the lid down to the pupil
      g.strokeStyle = ink; g.lineWidth = 3.5; g.lineCap = 'round'; g.beginPath(); g.moveTo(x - 12 * s, y); g.quadraticCurveTo(x, y + 2 * s, x + 12 * s, y); g.stroke();
      g.strokeStyle = 'rgba(120,60,90,.35)'; g.lineWidth = 3; g.beginPath(); g.arc(x, y + 6 * s, 12 * s, Math.PI * 0.2, Math.PI * 0.8); g.stroke(); // bags
      return;
    }
    const shock = mood === 'shock' ? 1.3 : 1;
    switch (l.eyes) {
      case 1: // big googly
        g.fillStyle = '#fff'; g.beginPath(); g.arc(x, y, 15 * s * shock, 0, Math.PI * 2); g.fill(); g.strokeStyle = ink; g.lineWidth = 2.5; g.stroke();
        g.fillStyle = ink; g.beginPath(); g.arc(x + look * 5, y + 3, 7 * s, 0, Math.PI * 2); g.fill(); break;
      case 2: // sleepy, half lids
        g.fillStyle = '#fff'; g.beginPath(); g.ellipse(x, y, 10 * s, 8 * s, 0, 0, Math.PI * 2); g.fill();
        g.fillStyle = iris; g.beginPath(); g.arc(x, y + 2, 5.5 * s, 0, Math.PI * 2); g.fill();
        g.fillStyle = shade(skin, 0.9).getStyle(); g.fillRect(x - 12 * s, y - 10 * s, 24 * s, 10 * s);
        g.strokeStyle = ink; g.lineWidth = 3; g.beginPath(); g.moveTo(x - 11 * s, y); g.lineTo(x + 11 * s, y); g.stroke(); break;
      case 3: // lashes
        g.fillStyle = '#fff'; g.beginPath(); g.ellipse(x, y, 10 * s, 11 * s * shock, 0, 0, Math.PI * 2); g.fill();
        g.fillStyle = iris; g.beginPath(); g.arc(x, y + 1, 6.5 * s, 0, Math.PI * 2); g.fill();
        g.fillStyle = ink; g.beginPath(); g.arc(x, y + 1, 3.2 * s, 0, Math.PI * 2); g.fill();
        g.strokeStyle = ink; g.lineWidth = 2.5; g.lineCap = 'round';
        for (const a of [-0.9, -0.5, -0.1]) { const sx = Math.sign(x - FX) || 1; g.beginPath(); g.moveTo(x + sx * Math.cos(a) * 10 * s, y + Math.sin(a) * 11 * s); g.lineTo(x + sx * Math.cos(a) * 16 * s, y + Math.sin(a) * 17 * s); g.stroke(); }
        break;
      case 4: // crossed (goofy)
        g.fillStyle = '#fff'; g.beginPath(); g.arc(x, y, 11 * s, 0, Math.PI * 2); g.fill(); g.strokeStyle = ink; g.lineWidth = 2; g.stroke();
        g.fillStyle = ink; g.beginPath(); g.arc(x - Math.sign(x - FX) * 5, y + 1, 5 * s, 0, Math.PI * 2); g.fill(); break;
      case 5: // tiny beads
        g.fillStyle = ink; g.beginPath(); g.arc(x, y, 4.5 * s * shock, 0, Math.PI * 2); g.fill(); break;
      default: // round, cartoon
        g.fillStyle = '#fff'; g.beginPath(); g.ellipse(x, y, 10 * s, 12 * s * shock, 0, 0, Math.PI * 2); g.fill();
        g.fillStyle = iris; g.beginPath(); g.arc(x, y + 2, 7 * s, 0, Math.PI * 2); g.fill();
        g.fillStyle = ink; g.beginPath(); g.arc(x, y + 2, 3.6 * s, 0, Math.PI * 2); g.fill();
        g.fillStyle = '#fff'; g.beginPath(); g.arc(x - 2.5 * s, y - 2 * s, 2 * s, 0, Math.PI * 2); g.fill();
    }
  };
  eye(FX - gap, eY[0], eS[0], -1); eye(FX + gap, eY[1], eS[1], 1);
  // lashes + eyeliner (makeup): on the outer top of each eye, longer with the slider
  const closed = blink || (mood === 'happy' && l.eyes !== 4) || mood === 'stoned' || mood === 'dead';
  const lash = l.lashes + (l.makeup === 2 ? 0.4 : 0);
  if (lash > 0.05 && l.eyes !== 5 && !closed) {
    g.strokeStyle = ink; g.lineCap = 'round';
    for (const sx of [-1, 1]) {
      const ex = FX + sx * gap, rr = 11 * eS[sx < 0 ? 0 : 1], eyeY = eY[sx < 0 ? 0 : 1];
      if (l.makeup > 0) { g.lineWidth = l.makeup === 2 ? 5 : 3; g.beginPath(); g.arc(ex, eyeY, rr + 1, Math.PI * 1.1, Math.PI * 1.9); g.stroke();
        g.beginPath(); g.moveTo(ex + sx * (rr + 1), eyeY - 3); g.lineTo(ex + sx * (rr + 10 + lash * 6), eyeY - 9 - lash * 4); g.stroke(); } // the wing
      g.lineWidth = 2.2 + lash * 1.5;
      for (let j = 0; j < 4; j++) {
        const a = Math.PI * (1.25 + j * 0.17), x0 = ex + Math.cos(a) * rr * (sx < 0 ? 1 : 1), y0 = eyeY + Math.sin(a) * rr;
        const ox = sx > 0 ? x0 : 2 * ex - x0; // mirror so the longest lashes are on the outside
        const dir = Math.atan2(y0 - eyeY, ox - ex);
        g.beginPath(); g.moveTo(ox, y0); g.lineTo(ox + Math.cos(dir) * (4 + lash * 12) * (0.6 + j * 0.15), y0 + Math.sin(dir) * (4 + lash * 12) * (0.6 + j * 0.15)); g.stroke();
      }
    }
  }
  // brows (mood tilts them)
  const tilt = mood === 'angry' ? 0.45 : mood === 'sad' ? -0.35 : mood === 'shock' || mood === 'stoned' ? -0.1 : 0;
  const by = eyeY - (mood === 'shock' ? 27 : 21) - (es - 1) * 12;
  g.strokeStyle = HAIRS[l.hairColor] ?? ink; g.lineCap = 'round';
  if (l.brows === 3) { g.lineWidth = 7; g.beginPath(); g.moveTo(FX - gap - 13 * es, by + 2); g.quadraticCurveTo(FX, by - 4 + tilt * 10, FX + gap + 13 * es, by + 2 - l.wonky * 7); g.stroke(); }
  else if (l.brows > 0) {
    g.lineWidth = l.brows === 2 ? 7 : 3.5;
    for (const s of [-1, 1]) {
      const x0 = FX + s * (gap - 11 * es), x1 = FX + s * (gap + 12 * es), lift = (l.brows === 4 ? -6 : 0) - (s > 0 ? l.wonky * 7 : 0);
      g.beginPath(); g.moveTo(x0, by + tilt * 9 + lift); g.quadraticCurveTo((x0 + x1) / 2, by - 4 + lift, x1, by - tilt * 5 + lift); g.stroke();
    }
  }
  // drawn glasses
  if (l.glasses) {
    const dark = l.glasses === 'sunglasses';
    g.lineWidth = 3.5; g.strokeStyle = dark ? '#111' : '#2b2b33';
    const gr = 16 * Math.max(1, es * 0.95);
    for (const s of [-1, 1]) {
      g.beginPath();
      if (l.glasses === 'square' || dark) g.roundRect(FX + s * gap - gr, eyeY - gr * 0.8, gr * 2, gr * 1.6, 7); else g.arc(FX + s * gap, eyeY, gr, 0, Math.PI * 2);
      if (dark) { g.fillStyle = 'rgba(15,18,28,.92)'; g.fill(); }
      g.stroke();
      if (dark) { g.fillStyle = 'rgba(255,255,255,.35)'; g.fillRect(FX + s * gap - 11, eyeY - 9, 7, 4); }
    }
    g.beginPath(); g.moveTo(FX - gap + gr - 1, eyeY - 3); g.quadraticCurveTo(FX, eyeY - 9, FX + gap - gr + 1, eyeY - 3); g.stroke();
    g.beginPath(); g.moveTo(FX - gap - gr, eyeY - 2); g.lineTo(FX - gap - 50, eyeY - 6); g.moveTo(FX + gap + gr, eyeY - 2); g.lineTo(FX + gap + 50, eyeY - 6); g.stroke();
  }
  // mouth
  const my = FY + 36;
  g.strokeStyle = ink; g.lineWidth = 3.5; g.lineCap = 'round';
  const m = mood === 'angry' ? 'angry' : mood === 'sad' ? 'sad' : mood === 'shock' ? 'o' : mood === 'dead' ? 'tongue' : mood === 'happy' || mood === 'stoned' ? 'grin' : (['smile', 'grin', 'o', 'smirk', 'teeth', 'tongue', 'flat'][l.mouth] ?? 'smile');
  switch (m) {
    case 'grin':
      g.fillStyle = '#5a1f22'; g.beginPath(); g.moveTo(FX - 20, my - 4); g.quadraticCurveTo(FX, my + 22, FX + 20, my - 4); g.closePath(); g.fill(); g.stroke();
      g.fillStyle = '#fff'; g.fillRect(FX - 13, my - 3, 26, 5);
      g.fillStyle = '#e86a74'; g.beginPath(); g.ellipse(FX, my + 9, 8, 4, 0, 0, Math.PI * 2); g.fill(); break;
    case 'o': g.fillStyle = '#5a1f22'; g.beginPath(); g.ellipse(FX, my + 2, 8, 11, 0, 0, Math.PI * 2); g.fill(); g.stroke(); break;
    case 'smirk': g.beginPath(); g.moveTo(FX - 14, my + 2); g.quadraticCurveTo(FX + 4, my + 8, FX + 17, my - 6); g.stroke(); break;
    case 'teeth': // buck teeth
      g.beginPath(); g.moveTo(FX - 18, my - 2); g.quadraticCurveTo(FX, my + 10, FX + 18, my - 2); g.stroke();
      g.fillStyle = '#fff'; g.strokeStyle = ink; g.lineWidth = 2;
      for (const s of [-1, 1]) { g.beginPath(); g.roundRect(FX + (s < 0 ? -9 : 0), my + 3, 9, 11, 2); g.fill(); g.stroke(); } break;
    case 'tongue':
      g.beginPath(); g.moveTo(FX - 18, my); g.quadraticCurveTo(FX, my + 9, FX + 18, my); g.stroke();
      g.fillStyle = '#ff6b7e'; g.beginPath(); g.ellipse(FX + 4, my + 9, 8, 10, 0.2, 0, Math.PI); g.fill(); g.lineWidth = 2; g.stroke(); break;
    case 'flat': g.beginPath(); g.moveTo(FX - 14, my + 3); g.lineTo(FX + 14, my + 3); g.stroke(); break;
    case 'angry':
      g.fillStyle = '#5a1f22'; g.beginPath(); g.moveTo(FX - 18, my + 10); g.quadraticCurveTo(FX, my - 6, FX + 18, my + 10); g.closePath(); g.fill(); g.stroke();
      g.fillStyle = '#fff'; g.fillRect(FX - 11, my + 2, 22, 4); break;
    case 'sad': g.beginPath(); g.moveTo(FX - 15, my + 9); g.quadraticCurveTo(FX, my - 3, FX + 15, my + 9); g.stroke(); break;
    default: g.beginPath(); g.moveTo(FX - 17, my - 1); g.quadraticCurveTo(FX, my + 13, FX + 17, my - 1); g.stroke();
  }
  // lips: full lips for closed mouths, a thick coloured rim on open ones
  const lipsK = l.lips + (l.makeup === 2 ? 0.3 : 0);
  if (lipsK > 0.05 || l.makeup > 0) {
    const col = l.makeup > 0 || l.sex === 'f' ? LIP_COLORS[l.lipColor] ?? LIP_COLORS[0] : css(shade(skin, 0.72));
    if (m === 'smile' || m === 'flat' || m === 'smirk' || m === 'sad') {
      const w = 17 + lipsK * 9, up = 4 + lipsK * 8, dn = 5 + lipsK * 11, cy = my + 3 + (m === 'sad' ? 3 : 0), curve = m === 'sad' ? -4 : m === 'flat' ? 0 : 5;
      g.fillStyle = col; g.strokeStyle = css(shade(col, 0.65)); g.lineWidth = 2;
      g.beginPath(); g.moveTo(FX - w, cy - curve * 0.3);
      g.quadraticCurveTo(FX - w * 0.5, cy - up * 1.3, FX, cy - up * 0.55); g.quadraticCurveTo(FX + w * 0.5, cy - up * 1.3, FX + w, cy - curve * 0.3);
      g.quadraticCurveTo(FX, cy + dn * 1.6 + curve, FX - w, cy - curve * 0.3); g.closePath(); g.fill(); g.stroke();
      g.strokeStyle = 'rgba(60,10,20,.7)'; g.lineWidth = 2; g.beginPath(); g.moveTo(FX - w * 0.9, cy - curve * 0.3); g.quadraticCurveTo(FX, cy + curve * 0.8, FX + w * 0.9, cy - curve * 0.3); g.stroke();
      g.fillStyle = 'rgba(255,255,255,.45)'; g.beginPath(); g.ellipse(FX - w * 0.3, cy + dn * 0.55, w * 0.22, 2.2, 0, 0, Math.PI * 2); g.fill();
    }
  }
  // stubble / moustache drawn for the light beards
  if (l.beard === 1) { g.fillStyle = 'rgba(60,40,30,.28)'; g.beginPath(); g.ellipse(FX, my + 8, 44, 26, 0, 0, Math.PI); g.fill(); }
  // a slap: a red hand print on the cheek (palm + four fingers + the thumb), fading a little over time
  if (mark > 0.01) {
    g.save(); g.translate(FX + 46, FY + 14); g.rotate(-0.35);
    g.fillStyle = `rgba(214,28,34,${(0.75 * mark).toFixed(3)})`;
    g.beginPath(); g.ellipse(0, 8, 15, 18, 0, 0, Math.PI * 2); g.fill();
    for (let f = 0; f < 4; f++) { g.beginPath(); g.ellipse(-12 + f * 8, -16 - (f === 1 || f === 2 ? 5 : 0), 3.6, 12, (f - 1.5) * 0.1, 0, Math.PI * 2); g.fill(); }
    g.beginPath(); g.ellipse(17, 10, 3.6, 10, -0.9, 0, Math.PI * 2); g.fill();
    g.restore();
  }
}

// ------------------------------------------------------------ clothes textures
/** Shirt (torso upper part): colour, pattern, apron, print, collar. Lathe UV: u = 0.5 at the front. */
function shirtTex(l: Look) {
  const col = TINTS[l.topColor] ?? TINTS[0], dark = css(shade(col, 0.78));
  const fam = (PRINT_FONTS[l.font] ?? PRINT_FONTS[0]).family, spec = `40px "${fam}"`;
  const draw = (g: CanvasRenderingContext2D) => {
    g.fillStyle = col; g.fillRect(0, 0, 512, 256);
    if (l.top === 3) { g.fillStyle = dark; for (let y = 10; y < 256; y += 34) g.fillRect(0, y, 512, 15); } // stripes
    if (l.top === 5) { g.fillStyle = 'rgba(255,255,255,.75)'; for (let y = 14; y < 256; y += 30) for (let x = (y / 30) % 2 ? 0 : 15; x < 512; x += 30) { g.beginPath(); g.arc(x, y, 6, 0, Math.PI * 2); g.fill(); } } // polka
    // collar (a V with skin + chest hair poking out for the hairy ones)
    g.fillStyle = dark; g.fillRect(0, 0, 512, 8);
    const vw = l.chestHair > 0.05 ? 44 + l.chestHair * 20 : 30, vd = l.chestHair > 0.05 ? 46 + l.chestHair * 30 : 34;
    g.beginPath(); g.moveTo(256 - vw, 0); g.quadraticCurveTo(256, vd * 1.1, 256 + vw, 0); g.fill();
    if (l.chestHair > 0.05) {
      g.fillStyle = SKINS[l.skin] ?? SKINS[0];
      g.beginPath(); g.moveTo(256 - vw + 7, 0); g.quadraticCurveTo(256, vd, 256 + vw - 7, 0); g.fill();
      g.strokeStyle = HAIRS[l.hairColor] ?? '#1d1410'; g.lineWidth = 2.4; g.lineCap = 'round';
      const n = Math.round(20 + l.chestHair * 70);
      for (let i = 0; i < n; i++) { // curls, some spilling over the collar
        const x = 256 + (Math.random() - 0.5) * vw * 1.9, y = Math.random() * (vd * 0.9 + l.chestHair * 14);
        g.beginPath(); g.arc(x, y, 2.5 + Math.random() * 2.5, Math.random() * 6, Math.random() * 6 + 3.5); g.stroke();
      }
    }
    if (l.top === 4) { // apron over the shirt (the chef look)
      g.fillStyle = '#fbfaf5'; g.beginPath(); g.roundRect(198, 70, 116, 200, 18); g.fill();
      g.fillRect(212, 0, 10, 80); g.fillRect(290, 0, 10, 80);
      g.fillStyle = 'rgba(0,0,0,.08)'; g.fillRect(222, 170, 68, 36);
    }
    if (l.print) {
      const ink = INKS[l.ink] ?? '#fff', light = new THREE.Color(ink).getHSL({ h: 0, s: 0, l: 0 }).l > 0.5;
      fitText(g, l.print, 256, l.top === 4 ? 128 : 112, 150, 92, ink, light ? '#1d1f2b' : '#ffffff', fam);
    }
  };
  const t = tex(512, 256, draw);
  if (l.print && !document.fonts.check(spec)) { // the print font loads on first use: draw again once it's in
    void document.fonts.load(spec, l.print).then(() => { const c = t.image as HTMLCanvasElement; draw(c.getContext('2d')!); t.needsUpdate = true; });
  }
  return t;
}
/** Text fitted into a w × h box at (x, y): one line if it reads big enough, else two lines split at the middle space. */
function fitText(g: CanvasRenderingContext2D, text: string, x: number, y: number, w: number, h: number, fill: string, stroke: string, family: string) {
  g.font = `700 40px "${family}", Fredoka, Arial, sans-serif`;
  const one = g.measureText(text).width, sp = [...text.matchAll(/ /g)].map((m) => m.index!);
  const sizeOne = Math.min(h * 0.6, (40 * w) / one);
  let lines = [text];
  if (sizeOne < h * 0.36 && sp.length) {
    const mid = sp.reduce((a, b) => (Math.abs(b - text.length / 2) < Math.abs(a - text.length / 2) ? b : a));
    lines = [text.slice(0, mid), text.slice(mid + 1)];
  }
  const size = Math.min(h / lines.length * 0.9, ...lines.map((t) => (40 * w) / Math.max(1, g.measureText(t).width)));
  lines.forEach((t, i) => rtlText(g, t, x, y + (i - (lines.length - 1) / 2) * size * 1.05, size, fill, { weight: 700, stroke, fit: w, family }));
}
/** A limb's texture along its length (v = 1 at the shoulder / hip): cloth down to `cover`, then skin, a cuff line. */
function limbTex(cloth: string, skin: string, cover: number, sock?: string) {
  return tex(8, 128, (g) => {
    g.fillStyle = skin; g.fillRect(0, 0, 8, 128);
    g.fillStyle = cloth; g.fillRect(0, 0, 8, Math.round(cover * 128));
    if (cover > 0 && cover < 1) { g.fillStyle = css(shade(cloth, 0.75)); g.fillRect(0, Math.round(cover * 128) - 5, 8, 5); }
    if (sock) { g.fillStyle = sock; g.fillRect(0, 112, 8, 16); }
  });
}

// ------------------------------------------------------------ the bean
export class Bean {
  root = new THREE.Group();
  body = new THREE.Group(); // bob / lean
  hand = new THREE.Group(); // where held items go (between the hands)
  head: THREE.Object3D;
  private headPivot = new THREE.Group();
  private torso: THREE.Mesh;
  private arms: Noodle[] = [];
  private legs: Noodle[] = [];
  private hands: Hand[] = [];
  private puffs: { m: THREE.Mesh; t: number; v: THREE.Vector3 }[] = [];
  private puffT = 0;
  private shoes: THREE.Group[] = [];
  private hatPivot = new THREE.Group();
  private faceTex: THREE.CanvasTexture;
  private mood: Mood = 'normal';
  private mark = 0; // a slap's hand print on the cheek (0 … 1)
  private dizzy = new THREE.Group(); // stars circling over the head (slapped)
  private blinkT = 2 + Math.random() * 3;
  private blinking = false;
  // sizes from the look
  private s: { h: number; head: number; belly: number; hands: number; feet: number; arm: number; leg: number; hipY: number; shY: number; shX: number; handX: number; hipX: number; torsoH: number; torsoR: number };
  // animation state
  private clip: Clip = 'Idle';
  private clipT = 0;
  private dance: EmoteId | null = null; // the dance of the 'Dance' clip
  private danceW = 0; // 0 … 1 blend into / out of the dance
  private lastDance: EmoteId | null = null;
  private gesture: GestureId | null = null; // an arm-only emote over any clip (walk + smoke)
  private gT = 0;
  private speed = 1;
  private carryW = 0;
  private carrying = false;
  private phase = Math.random() * 10;
  private moveK = 0; // 0 idle … 1 walk … 2 run (smoothed)
  /** 1 = crouched (a chef holding C): knees bent, hips down, leaning in; eased in update. */
  crouch = 0;
  private crouchK = 0;
  private springs = { head: new THREE.Vector2(), headV: new THREE.Vector2(), belly: 0, bellyV: 0, hat: new THREE.Vector2(), hatV: new THREE.Vector2() };
  private handPos = [new THREE.Vector3(), new THREE.Vector3()];
  private handVel = [new THREE.Vector3(), new THREE.Vector3()];
  private lastPos = new THREE.Vector3();
  private lastYaw = 0;
  private vel = new THREE.Vector3();

  constructor(public look: Look) {
    const l = look, skin = SKINS[l.skin] ?? SKINS[0];
    const k = l.height;
    const s = (this.s = {
      h: k, head: R_HEAD * l.headSize, belly: l.belly, hands: l.hands, feet: l.feet, arm: ARM * l.arms * k, leg: l.legs,
      hipY: HIP_Y * l.legs * k, torsoH: TORSO_H * k, torsoR: 0.21 * k, shY: 0, shX: 0, handX: 0, hipX: 0.1 * k * Math.max(1, l.belly * 0.8) * (l.sex === 'f' ? 1.1 : 1),
    });
    // torso profile: a soft barrel (superellipse) — broad rounded shoulders, so arms and legs grow out of it
    const H = s.torsoH + 0.1 * k;
    const prof = (t: number) => {
      const se = Math.max(0, 1 - Math.abs(2 * t - 1) ** 2.6) ** (1 / 2.6);
      const bellyBump = Math.exp(-((t - 0.38) ** 2) / 0.05) * (l.belly - 1) * 0.55;
      // build: a man's shoulders are broader, a woman has a waist and hips
      const build = l.sex === 'f' ? 1 - 0.09 * Math.exp(-((t - 0.52) ** 2) / 0.015) + 0.07 * Math.exp(-((t - 0.2) ** 2) / 0.012) : 1 + 0.06 * Math.exp(-((t - 0.78) ** 2) / 0.02);
      return Math.max(0.002, s.torsoR * build * (se * (0.88 + 0.12 * (1 - t)) + bellyBump * 0.6));
    };
    s.shY = s.torsoH * 0.8; s.shX = prof((s.shY + 0.06 * k) / H) * 0.7; // the arm starts inside the body
    s.handX = s.torsoR * Math.max(1, l.belly * 0.9) + 0.08 * k;
    this.root.add(this.body);
    const skinM = mat(skin);

    // torso: an egg (lathe) — pants below the waist, shirt above, belly bulges forward / sideways
    const pts: THREE.Vector2[] = [];
    const N = 26;
    for (let i = 0; i <= N; i++) { const t = i / N; pts.push(new THREE.Vector2(prof(t), -0.06 * k + t * H)); }
    pts[0].x = 0.001; pts[N].x = 0.001;
    const torsoGeo = new THREE.LatheGeometry(pts, 40, Math.PI, Math.PI * 2);
    // push the belly forward (+z) a bit more than sideways
    const tp = torsoGeo.attributes.position;
    for (let i = 0; i < tp.count; i++) {
      const y = tp.getY(i), z = tp.getZ(i), t = (y + 0.06 * k) / (s.torsoH + 0.1 * k);
      if (z > 0) tp.setZ(i, z * (1 + Math.exp(-((t - 0.36) ** 2) / 0.04) * (l.belly - 1) * 0.45));
    }
    // body shape: chest (two soft bumps, upper front), butt (two, lower back), a small bulge (front, at the crotch)
    const bump = (x: number, y: number, cx: number, cy: number, rx: number, ry: number) => Math.exp(-(((x - cx) / rx) ** 2) - (((y - cy) / ry) ** 2));
    for (let i = 0; i < tp.count; i++) {
      const x = tp.getX(i), y = tp.getY(i), z = tp.getZ(i), t = (y + 0.06 * k) / H;
      if (z > 0 && l.chest > 0) { const b = bump(Math.abs(x), t, s.torsoR * 0.42, 0.7, s.torsoR * 0.32, 0.11); tp.setZ(i, z + b * l.chest * s.torsoR * 0.55); tp.setY(i, y - b * l.chest * 0.025 * k); }
      if (z < 0 && l.butt > 0) { const b = bump(Math.abs(x), t, s.torsoR * 0.38, 0.16, s.torsoR * 0.4, 0.13); tp.setZ(i, tp.getZ(i) - b * l.butt * s.torsoR * 0.5); }
      if (z > 0 && l.bulge > 0) { const b = bump(x, t, 0, 0.07, s.torsoR * 0.2, 0.07); tp.setZ(i, tp.getZ(i) + b * l.bulge * s.torsoR * 0.3); }
    }
    torsoGeo.computeVertexNormals();
    // two materials: waist split (pants below), by face height
    const waist = s.torsoH * 0.22;
    const idx = torsoGeo.index!, g0: number[] = [], g1: number[] = [];
    for (let i = 0; i < idx.count; i += 3) {
      const a = idx.getX(i), b = idx.getX(i + 1), c = idx.getX(i + 2);
      const y = (tp.getY(a) + tp.getY(b) + tp.getY(c)) / 3;
      (y < waist ? g0 : g1).push(a, b, c);
    }
    torsoGeo.setIndex([...g0, ...g1]);
    torsoGeo.clearGroups(); torsoGeo.addGroup(0, g0.length, 0); torsoGeo.addGroup(g0.length, g1.length, 1);
    const pantsCol = TINTS[l.pantsColor] ?? TINTS[1];
    const pantsM = mat(pantsCol);
    const shirtM = mat('#ffffff', { map: shirtTex(l) });
    this.torso = new THREE.Mesh(torsoGeo, [pantsM, shirtM]);
    this.torso.position.y = s.hipY;
    this.body.add(this.torso);
    // belt line
    const belt = new THREE.Mesh(new THREE.TorusGeometry(1, 0.035, 8, 40), mat(css(shade(pantsCol, 0.6))));
    belt.rotation.x = Math.PI / 2;
    this.torso.add(belt);
    belt.userData.waist = waist;
    { // fit the belt to the torso radius at the waist
      const t = (waist + 0.06 * k) / H, r = prof(t);
      belt.scale.set(r * 1.01, r * 1.01 * (1 + Math.exp(-((t - 0.36) ** 2) / 0.04) * (l.belly - 1) * 0.45), r);
      belt.position.y = waist;
      (belt.geometry as THREE.TorusGeometry).dispose();
      belt.geometry = new THREE.TorusGeometry(1, 0.022 / r, 8, 40);
    }

    // head: a slightly squashed sphere with the face drawn on it, a little neck
    this.headPivot.position.y = s.hipY + s.torsoH + 0.02 * k;
    this.body.add(this.headPivot);
    const nx = (l.neck - 1) * 0.1 * k, nr = 1 / Math.sqrt(Math.max(1, l.neck)); // a long neck is also thinner
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.07 * k * nr, 0.085 * k * nr, 0.12 * k + nx, 16), skinM);
    neck.position.y = -0.02 * k + nx / 2; this.headPivot.add(neck);
    if (l.chain) { // a gold chain + medallion
      const gold = mat('#ffcc33', { metalness: 0.9, roughness: 0.25 });
      const ch = new THREE.Mesh(new THREE.TorusGeometry(0.105 * k, 0.012 * k, 8, 32), gold);
      ch.rotation.x = Math.PI / 2 - 0.5; ch.position.set(0, -0.06 * k, 0.03 * k); this.headPivot.add(ch);
      const med = new THREE.Mesh(new THREE.CylinderGeometry(0.035 * k, 0.035 * k, 0.01 * k, 20), gold);
      med.rotation.x = Math.PI / 2 - 0.25; med.position.set(0, -0.16 * k, 0.17 * k * Math.max(1, l.belly * 0.9)); this.headPivot.add(med);
    }
    const faceCanvas = document.createElement('canvas'); faceCanvas.width = 512; faceCanvas.height = 256;
    this.faceTex = new THREE.CanvasTexture(faceCanvas);
    this.faceTex.colorSpace = THREE.SRGBColorSpace; this.faceTex.anisotropy = 8;
    this.redrawFace();
    const head = new THREE.Mesh(new THREE.SphereGeometry(s.head, 48, 32), mat('#ffffff', { map: this.faceTex, roughness: 0.55 }));
    head.scale.set(1.04, 0.96, 0.98);
    head.position.y = s.head * 0.92 + nx;
    this.headPivot.add(head);
    this.head = head;
    // dizzy stars (a slap): yellow five-point stars on a ring over the head, hidden until needed
    const star = new THREE.Shape();
    for (let j = 0; j <= 10; j++) { const a = (j / 10) * Math.PI * 2 + Math.PI / 2, r = j % 2 ? 0.022 : 0.05; if (j === 0) star.moveTo(Math.cos(a) * r, Math.sin(a) * r); else star.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
    const starGeo = new THREE.ExtrudeGeometry(star, { depth: 0.012, bevelEnabled: false }), starM = new THREE.MeshBasicMaterial({ color: '#ffd21f' });
    for (let j = 0; j < 4; j++) { const m = new THREE.Mesh(starGeo, starM); const a = (j / 4) * Math.PI * 2; m.position.set(Math.cos(a) * s.head * 0.9, Math.sin(a * 2) * 0.025, Math.sin(a) * s.head * 0.9); m.scale.setScalar(k); this.dizzy.add(m); }
    this.dizzy.position.y = s.head * 2.05 + nx; this.dizzy.visible = false; this.headPivot.add(this.dizzy);
    // ears
    for (const sx of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.SphereGeometry(s.head * 0.22 * l.ears, 16, 12), skinM);
      ear.scale.set(0.55, 1, 0.8); ear.position.set(sx * s.head * (0.98 + (l.ears - 1) * 0.08), 0, -s.head * 0.05); ear.rotation.y = sx * (l.ears - 1) * 0.3; head.add(ear);
    }
    this.buildHair(head);
    this.buildBeard(head);
    head.add(this.hatPivot);
    this.hatPivot.position.y = s.head * 0.88;
    this.buildHat();

    // arms: rubber hose noodles with a sleeve texture, mitten hands
    const sleeve = [0.18, 0.55, 1.0, 0.55, 0.55, 0.55][l.top] ?? 0.55; // the first ~fifth is inside the body // tank / tee / long sleeve …
    const armM = mat('#ffffff', { map: limbTex(TINTS[l.topColor] ?? TINTS[0], skin, sleeve) });
    const legCover = [1, 0.5, 0.25][l.pants] ?? 1;
    const sock = l.shoes === 2 ? undefined : '#f4f1ea';
    const legM = mat('#ffffff', { map: limbTex(pantsCol, skin, legCover, sock) });
    for (let i = 0; i < 2; i++) {
      const a = new Noodle(); this.arms.push(a);
      const am = new THREE.Mesh(a.geo, armM); am.frustumCulled = false; am.castShadow = true; this.body.add(am);
      const hd = this.buildHand(skinM, i ? -1 : 1); this.hands.push(hd); this.body.add(hd.g);
      const lg = new Noodle(14, 12); this.legs.push(lg);
      const lm = new THREE.Mesh(lg.geo, legM); lm.frustumCulled = false; lm.castShadow = true; this.body.add(lm);
      const shoe = this.shoe(skinM); this.shoes.push(shoe); this.body.add(shoe);
    }
    this.body.traverse((o) => { if ((o as THREE.Mesh).isMesh) { o.castShadow = true; } });
    this.hand.position.set(0, 1.0 * k, 0.34);
    this.root.add(this.hand);
    this.update(0);
  }

  // ---------------------------------------------------------- parts
  /** A cartoon hand with jointed fingers (so gestures read: a fist, the middle finger, a cigarette between two
   *  fingers). Origin = wrist, fingers along -y, palm facing the body (-x for the hand at +x), thumb toward +z.
   *  Fingers: [thumb, index, middle, ring, pinky], each a base + tip joint; curl 0 = straight … 1 = folded. */
  private buildHand(skinM: THREE.Material, side: number): Hand {
    const u = 0.092 * this.s.hands * this.s.h, g = new THREE.Group();
    // palm: a flat rounded slab (not a ball), a little wider at the knuckles; the wrist joins the arm
    const palm = new RoundedBoxGeometry(u * 0.3, u * 0.92, u * 0.86, 3, u * 0.12);
    const pp = palm.attributes.position;
    for (let i = 0; i < pp.count; i++) { const y = pp.getY(i); pp.setZ(i, pp.getZ(i) * (0.9 + 0.1 * (0.5 - y / (u * 0.92)))); }
    palm.computeVertexNormals();
    g.add(new THREE.Mesh(palm.translate(0, -u * 0.5, 0), skinM));
    g.add(new THREE.Mesh(new THREE.CylinderGeometry(u * 0.2, u * 0.24, u * 0.2, 14).scale(0.75, 1, 1.25).translate(0, -u * 0.04, 0), skinM));
    const joints: Hand['fingers'] = [];
    /** A finger: a chain of joints, each a capsule hanging down from its pivot. */
    const finger = (pos: THREE.Vector3, r: number, lens: number[]) => {
      const chain: THREE.Group[] = [];
      let parent: THREE.Object3D = g, y = 0;
      lens.forEach((len, k) => {
        const j = new THREE.Group();
        if (k === 0) j.position.copy(pos); else j.position.y = y;
        j.add(new THREE.Mesh(new THREE.CapsuleGeometry(r * (1 - k * 0.06), len, 4, 10).translate(0, -len / 2, 0), skinM));
        parent.add(j); chain.push(j); parent = j; y = -len;
      });
      return chain;
    };
    // thumb: from the lower front edge of the palm, two joints
    joints.push({ j: finger(new THREE.Vector3(-side * u * 0.04, -u * 0.2, u * 0.4), u * 0.105, [u * 0.3, u * 0.26]), cur: 0.3 });
    // index → pinky: the middle finger is clearly the longest
    const fz = [0.31, 0.1, -0.11, -0.31], fl = [0.88, 0.98, 0.9, 0.7], fr = [0.098, 0.103, 0.098, 0.088];
    fz.forEach((z, i) => {
      const L = fl[i] * u;
      joints.push({ j: finger(new THREE.Vector3(0, -u * 0.94 + Math.abs(z) * u * 0.1, z * u), fr[i] * u, [L * 0.44, L * 0.31, L * 0.25]), cur: 0.3 });
    });
    // a cigarette between index and middle (shown while smoking): across the hand, filter on the palm side
    const cig = new THREE.Group(), cl = u * 1.15;
    const paper = new THREE.Mesh(new THREE.CylinderGeometry(u * 0.065, u * 0.065, cl, 10), mat('#f6f3ec', { roughness: 0.9 }));
    const filter = new THREE.Mesh(new THREE.CylinderGeometry(u * 0.068, u * 0.068, cl * 0.3, 10), mat('#d9893a', { roughness: 0.8 }));
    filter.position.y = -cl * 0.35;
    const ember = new THREE.Mesh(new THREE.SphereGeometry(u * 0.06, 10, 8), new THREE.MeshBasicMaterial({ color: '#ff5a1f' }));
    ember.position.y = cl * 0.5;
    cig.add(paper, filter, ember);
    cig.rotation.z = side * Math.PI / 2; // the cylinder's +y (lit end) → +x·side = the back of the hand
    cig.position.set(0, -u * 1.22, u * 0.2);
    cig.visible = false;
    g.add(cig);
    // a joint: a fat paper cone (twisted, burning tip) with a rolled cardboard crutch, held the same way
    const jnt = new THREE.Group(), jl = u * 1.5;
    const cone = new THREE.Mesh(new THREE.CylinderGeometry(u * 0.13, u * 0.07, jl, 12), mat('#f4f1e6', { roughness: 0.95 }));
    const crutch = new THREE.Mesh(new THREE.CylinderGeometry(u * 0.072, u * 0.072, jl * 0.16, 10), mat('#c8a46e', { roughness: 0.9 }));
    crutch.position.y = -jl * 0.5 + jl * 0.08;
    const twist = new THREE.Mesh(new THREE.ConeGeometry(u * 0.13, u * 0.2, 10), mat('#eae4d2', { roughness: 1 }));
    twist.position.y = jl * 0.5 + u * 0.1; twist.rotation.y = 0.6;
    const jEmber = new THREE.Mesh(new THREE.SphereGeometry(u * 0.12, 10, 8), new THREE.MeshBasicMaterial({ color: '#ff5a1f' }));
    jEmber.position.y = jl * 0.5;
    jnt.add(cone, crutch, twist, jEmber);
    jnt.rotation.z = side * Math.PI / 2;
    jnt.position.set(0, -u * 1.22, u * 0.2);
    jnt.visible = false;
    g.add(jnt);
    // a pistol (a hunted customer shoots back): grip in the fist, the barrel along the fingers, the slide over the
    // thumb side (+z = up when the arm points ahead); shown with the 'gun' gesture
    const gun = pistolMesh();
    gun.rotation.x = Math.PI / 2; // the gun's +z (barrel) → the hand's -y (fingers), its +y (top) → +z (thumb)
    gun.position.set(0, -u * 0.55, u * 0.45);
    gun.scale.setScalar(this.s.h * 1.15);
    gun.userData.muzzle = (() => { const o = new THREE.Object3D(); o.position.copy(gun.userData.muzzle); gun.add(o); return o; })();
    gun.visible = false;
    g.add(gun);
    // a coffee mug in the fist (the crew caravan's espresso machine), upright while the hand is raised
    const mug = new THREE.Group(), mr = u * 0.42, mh = u * 1.0, white = mat('#fbfbf6', { roughness: 0.25 });
    const cupM = new THREE.Mesh(new THREE.CylinderGeometry(mr, mr * 0.88, mh, 16), white);
    const coffee = new THREE.Mesh(new THREE.CircleGeometry(mr * 0.88, 16), mat('#4a240c', { roughness: 0.2 })); coffee.rotation.x = -Math.PI / 2; coffee.position.y = mh * 0.42;
    const ear = new THREE.Mesh(new THREE.TorusGeometry(mr * 0.5, u * 0.08, 6, 12, Math.PI), white); ear.rotation.z = -Math.PI / 2; ear.position.x = mr;
    const band = new THREE.Mesh(new THREE.CylinderGeometry(mr * 1.01, mr * 0.95, mh * 0.25, 16), mat('#d8322a', { roughness: 0.4 }));
    mug.add(cupM, coffee, ear, band);
    mug.position.set(0, -u * 0.55, u * 0.55);
    mug.visible = false;
    g.add(mug);
    return { g, fingers: joints, side, cig, ember, jnt, jEmber, gun, mug, gest: 0 };
  }
  private shoe(skinM: THREE.Material) {
    const g = new THREE.Group(), l = this.look, f = this.s.feet * this.s.h;
    const col = TINTS[l.shoesColor] ?? TINTS[2];
    const clown = l.shoes === 3, flip = l.shoes === 2, boot = l.shoes === 1;
    const len = 0.17 * f * (clown ? 1.7 : 1), w = 0.095 * f * (clown ? 1.3 : 1), h = 0.08 * f;
    const upper = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), flip ? skinM : mat(clown ? '#e8322a' : col, { roughness: 0.45 }));
    upper.scale.set(w, h * (boot ? 1.25 : 1), len / 2);
    upper.position.set(0, h * 0.55, len * 0.22);
    g.add(upper);
    const sole = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 24), mat(flip ? col : clown ? '#ffd23f' : '#f4f1ea', { roughness: 0.8 }));
    sole.scale.set(w * 1.05, h * 0.32, len / 2 * 1.05); sole.position.set(0, h * 0.16, len * 0.22);
    g.add(sole);
    if (boot) { const cuff = new THREE.Mesh(new THREE.CylinderGeometry(w * 0.75, w * 0.85, h * 1.2, 20), mat(col, { roughness: 0.45 })); cuff.position.set(0, h * 1.2, 0); g.add(cuff); }
    if (flip) { const strap = new THREE.Mesh(new THREE.TorusGeometry(w * 0.6, 0.012, 6, 16, Math.PI), mat(col)); strap.position.set(0, h * 0.35, len * 0.35); g.add(strap); }
    return g;
  }
  private buildHair(head: THREE.Mesh) {
    const l = this.look, r = this.s.head, hm = mat(HAIRS[l.hairColor] ?? HAIRS[0], { roughness: 0.7 });
    const add = (geo: THREE.BufferGeometry, x = 0, y = 0, z = 0, rx = 0, rz = 0) => { const m = new THREE.Mesh(geo, hm); m.position.set(x, y, z); m.rotation.set(rx, 0, rz); head.add(m); return m; };
    const cap = (cover = 0.4) => { const c = add(new THREE.SphereGeometry(r * 1.045, 40, 20, 0, Math.PI * 2, 0, Math.PI * cover)); c.rotation.x = -0.32; return c; };
    const hat = l.hat ? HATS[l.hat] : undefined;
    if (hat?.on === 'over') return; // swallowed by the hat
    switch (l.hair === 7 && hat ? 2 : l.hair) { // an afro under a hat → squashed flat
      case 1: cap(0.34); for (let i = 0; i < 3; i++) add(new THREE.ConeGeometry(r * 0.12, r * 0.4, 10), (i - 1) * r * 0.12, r * 1.08, r * 0.15, 0.3, (i - 1) * -0.4); break; // tuft
      case 2: cap(0.42); break; // short
      case 3: cap(0.36); for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2; add(new THREE.ConeGeometry(r * 0.13, r * 0.5, 8), Math.cos(a) * r * 0.45, r * 0.95, Math.sin(a) * r * 0.45 - r * 0.1, Math.sin(a) * 0.7, -Math.cos(a) * 0.7); } break; // spiky
      case 4: for (let i = 0; i < 6; i++) add(new THREE.ConeGeometry(r * 0.13, r * (0.55 - Math.abs(i - 2.5) * 0.06), 8).scale(0.45, 1, 1), 0, r * 1.0 - Math.abs(i - 2.5) * r * 0.05, r * (0.5 - i * 0.22), -0.5 + i * 0.22, 0); break; // mohawk
      case 5: cap(0.4); add(new THREE.SphereGeometry(r * 0.34, 20, 14), 0, r * 0.8, -r * 0.55); break; // bun
      case 6: cap(0.45); add(new THREE.CapsuleGeometry(r * 0.75, r * 0.9, 8, 20).scale(1.25, 1, 0.55), 0, -r * 0.35, -r * 0.55); break; // long
      case 7: add(new THREE.SphereGeometry(r * 1.34, 32, 20), 0, r * 0.45, -r * 0.42).scale.set(1.05, 0.95, 1); break; // afro (behind the face)
      case 8: cap(0.28); break; // receding
      default: break; // bald
    }
  }
  private buildBeard(head: THREE.Mesh) {
    const l = this.look, r = this.s.head, hm = mat(HAIRS[l.hairColor] ?? HAIRS[0], { roughness: 0.75 });
    if (l.beard === 2) { // moustache
      for (const sx of [-1, 1]) { const m = new THREE.Mesh(new THREE.CapsuleGeometry(r * 0.07, r * 0.22, 6, 12), hm); m.rotation.z = sx * (Math.PI / 2 - 0.35); m.position.set(sx * r * 0.14, -r * 0.18, r * 0.93); head.add(m); }
    } else if (l.beard === 3) { // big gnome beard: a soft cone from the jaw down to the chest
      const pts: THREE.Vector2[] = [];
      for (let i = 0; i <= 12; i++) { const t = i / 12; pts.push(new THREE.Vector2(Math.max(0.001, r * 0.82 * Math.sin((1 - t) * Math.PI * 0.55 + 0.05) * (1 - t * 0.85)), -t * r * 1.5)); }
      const b = new THREE.Mesh(new THREE.LatheGeometry(pts, 28, -Math.PI * 0.45, Math.PI * 0.9), hm);
      b.position.set(0, -r * 0.42, r * 0.22); b.rotation.x = 0.25; b.scale.set(1, 1, 0.85);
      (b.material as THREE.MeshStandardMaterial).side = THREE.DoubleSide;
      head.add(b);
    } else if (l.beard === 4) { // goatee
      const g = new THREE.Mesh(new THREE.ConeGeometry(r * 0.16, r * 0.4, 12), hm); g.rotation.x = Math.PI + 0.3; g.position.set(0, -r * 0.82, r * 0.62); head.add(g);
    }
  }
  private buildHat() {
    const l = this.look, r = this.s.head;
    this.hatPivot.clear();
    if (!l.hat) return;
    const h = HATS[l.hat];
    if (!h) return;
    let o: THREE.Object3D | null = null;
    const w = h.w * r * 2.08;
    if (h.chef) o = chefHat(w);
    else if (h.gnome) o = gnomeHat(w, TINTS[l.hatColor >= 0 ? l.hatColor : 2]);
    else if (h.model) { const m = model(h.model as ModelName, w); if (m.children.length) o = m; }
    else if (h.file) { const src = wearReady.get(h.file); if (src) o = fit(src.clone(true), w); else { void loadWear(h.file).then(() => { if (this.root.parent || this.hatPivot.parent) this.buildHat(); }); } }
    if (!o) return;
    if (l.hatColor >= 0 && !h.gnome && !h.chef) tintAll(o, TINTS[l.hatColor]);
    const ht = (o.userData.height as number) ?? 0.2;
    const inner = new THREE.Group(); inner.add(o);
    if (h.flip) { o.rotation.x = Math.PI; o.position.y = ht; }
    if (h.on === 'over') inner.position.y = -r * 0.88 - ht * 0.45;
    else inner.position.y = -r * 0.12 + (h.lift ?? 0) * r;
    inner.rotation.x = h.tilt ?? 0;
    this.hatPivot.add(inner);
  }

  // ---------------------------------------------------------- face
  setMood(m: Mood) { if (m !== this.mood) { this.mood = m; this.redrawFace(); } }
  /** A slap's red hand print on the cheek (0 = none … 1 = fresh). */
  setMark(v: number) { const q = Math.round(Math.max(0, Math.min(1, v)) * 20) / 20; if (q !== this.mark) { this.mark = q; this.redrawFace(); } }
  private redrawFace() {
    const c = this.faceTex.image as HTMLCanvasElement;
    drawFace(c.getContext('2d')!, this.look, this.mood, this.blinking, this.mark);
    this.faceTex.needsUpdate = true;
  }

  // ---------------------------------------------------------- animation (same API as Character)
  play(name: Clip, opts: { carry?: boolean; fade?: number; speed?: number; restart?: boolean; dance?: EmoteId } = {}) {
    this.carrying = !!opts.carry;
    this.speed = opts.speed ?? 1;
    if (name === 'Dance' && opts.dance !== this.dance) { this.dance = opts.dance ?? null; this.clipT = 0; }
    if (name !== this.clip || opts.restart) { this.clip = name; this.clipT = 0; }
  }
  /** An arm-only emote (wave / middle finger / smoking) on top of whatever the body does; null = none. */
  setGesture(g: GestureId | null) { if (g !== this.gesture) { this.gesture = g; this.gT = 0; } }
  /** Freezes the bean at second `t` of a clip / gesture (for pictures): the springs settle on the way there. */
  poseAt(clip: Clip, t: number, opts: { dance?: EmoteId; gesture?: GestureId | null } = {}) {
    this.play(clip, { dance: opts.dance });
    this.setGesture(opts.gesture ?? null);
    const n = 45, dt = 1 / 60;
    this.clipT = this.gT = Math.max(0, t - n * dt);
    for (let i = 0; i < n; i++) this.update(dt);
  }
  get playing() { return this.clip; }
  /** A part's box in world space (for framing a thumbnail / portrait): the face, the head with hair + hat, the shirt,
   *  the legs, the feet or everything. */
  partBox(part: 'face' | 'head' | 'torso' | 'legs' | 'feet' | 'all') {
    const s = this.s, b = new THREE.Box3();
    this.root.updateMatrixWorld(true);
    if (part === 'face') { const c = this.head.getWorldPosition(new THREE.Vector3()); return b.setFromCenterAndSize(c.add(new THREE.Vector3(0, -s.head * 0.08, 0)), new THREE.Vector3(s.head * 1.5, s.head * 1.5, s.head * 2)); }
    if (part === 'head') return b.setFromObject(this.headPivot);
    if (part === 'torso') return b.setFromObject(this.torso).expandByVector(new THREE.Vector3(0.1 * s.h, 0, 0));
    const r = this.root.getWorldPosition(new THREE.Vector3()), w = s.hipX + 0.16 * s.h * Math.max(1, s.feet);
    if (part === 'legs') return b.set(r.clone().add(new THREE.Vector3(-w, 0, -0.2)), r.clone().add(new THREE.Vector3(w, s.hipY + 0.12 * s.h, 0.25)));
    if (part === 'feet') {
      const fw = s.hipX + 0.1 * s.h * s.feet; // just the shoes and the ankles
      return b.set(r.clone().add(new THREE.Vector3(-fw, -0.01, -0.12)), r.clone().add(new THREE.Vector3(fw, 0.17 * s.h * Math.max(1, s.feet * 0.7), 0.22 * Math.max(1, s.feet))));
    }
    return b.setFromObject(this.root);
  }
  /** The mouth's height in body space. */
  /** Hip joints above the feet (m). */
  get hipY() { return this.s.hipY; }
  private mouthY() { const s = this.s; return s.hipY + s.torsoH + 0.02 * s.h + s.head * 0.92 + (this.look.neck - 1) * 0.1 * s.h - s.head * 0.38; }
  /** A puff of smoke at `p` (body space, or world space with world = true). */
  private puff(p: THREE.Vector3, rate: number, world = false, color = '#e8e8e8') {
    this.puffT -= 1 / 60;
    if (this.puffT > 0 && !world) return;
    this.puffT = 0.08 / rate;
    const m = new THREE.Mesh(PUFF, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.55, depthWrite: false }));
    if (world) this.body.worldToLocal(p);
    m.position.copy(p); m.scale.setScalar(0.02);
    this.body.add(m);
    this.puffs.push({ m, t: 0, v: new THREE.Vector3((Math.random() - 0.5) * 0.08, 0.25 + Math.random() * 0.1, world ? 0 : 0.22) });
  }
  private updatePuffs(dt: number) {
    this.puffs = this.puffs.filter((p) => {
      p.t += dt; p.m.position.addScaledVector(p.v, dt); p.v.multiplyScalar(1 - dt * 1.5);
      p.m.scale.setScalar(0.015 + p.t * 0.05);
      (p.m.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 0.5 * (1 - p.t / 1.6));
      if (p.t < 1.6) return true;
      this.body.remove(p.m); (p.m.material as THREE.Material).dispose(); return false;
    });
  }
  /** Frees this chef's own geometries, materials and textures (hats from the shared model cache are left alone). */
  dispose() {
    const skip = new Set<THREE.Object3D>(); this.hatPivot.traverse((o) => skip.add(o));
    this.root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh || skip.has(o)) return;
      if (m.geometry !== PUFF) m.geometry.dispose();
      for (const mt of Array.isArray(m.material) ? m.material : [m.material]) { (mt as THREE.MeshStandardMaterial).map?.dispose(); mt.dispose(); }
    });
  }
  done() { return ['PickUp', 'Victory', 'Defeat', 'Punch', 'RecieveHit', 'Roll', 'Jump', 'Slap'].includes(this.clip) ? this.clipT > 1.2 : this.clip === 'Flung' ? this.clipT > FLUNG_T : false; }
  /** The pistol's muzzle in world space (the 'gun' gesture), for the shot's flash. */
  muzzle() { const m = this.hands[0].gun.userData.muzzle as THREE.Object3D; return m.getWorldPosition(new THREE.Vector3()); }
  /** A shot's kick: the pistol hand jerks up and back. */
  recoil = 0;

  update(dt: number) {
    const s = this.s, k = s.h, c = this.clip;
    this.clipT += dt; this.gT += dt;
    const g = this.gesture ?? (c === 'Finger' ? 'finger' : c === 'Smoke' ? 'smoke' : c === 'Victory' ? 'wave' : null), lit = g === 'smoke' || g === 'joint';
    const gt = this.gesture ? this.gT : this.clipT;
    // dances: a full-body pose from the dance's beat, blended in / out
    if (c === 'Dance' && this.dance) this.lastDance = this.dance;
    this.danceW += ((c === 'Dance' ? 1 : 0) - this.danceW) * Math.min(1, dt * 6);
    if (this.danceW < 0.002) this.danceW = 0;
    const dw = this.danceW, D = dw > 0 && this.lastDance ? dancePose(this.lastDance, (c === 'Dance' ? this.clipT : 0) * (EMOTE_BY_ID[this.lastDance].bpm ?? 120) / 60, s) : null;
    // blink now and then
    this.blinkT -= dt;
    if (this.blinkT < 0) { this.blinking = !this.blinking; this.blinkT = this.blinking ? 0.12 : 2.5 + Math.random() * 3.5; this.redrawFace(); }
    // world velocity (for floppy lag), measured from the root's motion
    const wp = this.root.getWorldPosition(new THREE.Vector3());
    if (dt > 0) { this.vel.copy(wp).sub(this.lastPos).divideScalar(dt); if (this.vel.length() > 20) this.vel.set(0, 0, 0); }
    this.lastPos.copy(wp);
    const yaw = this.root.rotation.y, turn = dt > 0 ? THREE.MathUtils.euclideanModulo(yaw - this.lastYaw + Math.PI, Math.PI * 2) - Math.PI : 0;
    this.lastYaw = yaw;
    const target = c === 'Run' ? 2 : c === 'Walk' ? 1 : 0;
    this.moveK += (target - this.moveK) * Math.min(1, dt * 8);
    this.carryW += ((this.carrying ? 1 : 0) - this.carryW) * Math.min(1, dt * 10);
    const run = THREE.MathUtils.clamp(this.moveK - 1, 0, 1), walk = Math.min(1, this.moveK);
    this.phase += dt * (5.2 + run * 3.2) * this.speed * (walk > 0.05 ? 1 : 0) / Math.sqrt(s.leg * k);
    const ph = this.phase;

    // body: bob, lean, sit, slump
    const bob = Math.abs(Math.sin(ph)) * (0.03 + run * 0.03) * walk;
    const breathe = Math.sin(this.clipT * 2.2) * 0.008;
    let lean = run * 0.18 + walk * 0.04, hipDrop = 0, slump = 0;
    if (c === 'SitDown') hipDrop = s.hipY - 0.46;
    if (c === 'Squat') { hipDrop = s.hipY - 0.26 * k; lean = 0.22 + Math.sin(this.clipT * 1.3) * 0.04; }
    if (c === 'Defeat') { slump = Math.min(1, this.clipT * 2); lean = 0.35 * slump; }
    this.crouchK += (this.crouch - this.crouchK) * Math.min(1, dt * 12);
    const ck = c === 'Idle' || c === 'Walk' || c === 'Run' || c === 'PickUp' || c === 'Punch' || c === 'Jump' ? this.crouchK : 0;
    if (ck > 0.001) { hipDrop += s.hipY * 0.42 * ck; lean += 0.3 * ck; }
    if (c === 'RecieveHit') lean = -0.55 * Math.sin(Math.min(1, this.clipT / 0.9) * Math.PI); // knocked back (the sprinkler)
    // a slap: wind up (twist away), swing across, follow through
    let twist = 0, tiltZ = 0, spin = 0, floor = 0;
    if (c === 'Slap') { const t = this.clipT; twist = t < 0.18 ? 0.45 * ez(t / 0.18) : t < 0.3 ? 0.45 - 1.05 * ez((t - 0.18) / 0.12) : t < 0.8 ? -0.6 * (1 - ez((t - 0.3) / 0.5)) : 0; }
    // slapped: the head whips round and wobbles back, he goes down on his butt (legs out, hands behind), then gets up
    if (c === 'Slapped') {
      const t = this.clipT;
      spin = t < 0.09 ? -1.7 * ez(t / 0.09) : -1.7 * Math.exp(-(t - 0.09) * 3) * Math.cos((t - 0.09) * 10);
      tiltZ = 0.35 * Math.sin(Math.min(1, t / 0.3) * Math.PI) * Math.exp(-t * 1.5);
      floor = t < 0.25 ? 0 : t < 0.5 ? ez((t - 0.25) / 0.25) : t < SLAP_UP ? 1 : t < SLAP_UP + 0.5 ? 1 - ez((t - SLAP_UP) / 0.5) : 0;
      if (t > 0.42 && t < 0.62) floor += Math.sin((t - 0.42) / 0.2 * Math.PI) * 0.06; // the bump on landing
      hipDrop = (s.hipY - 0.1 * k) * Math.min(1, floor);
      lean = -0.32 * floor - 0.25 * Math.sin(Math.min(1, t / 0.25) * Math.PI);
    }
    this.dizzy.visible = c === 'Slapped' && this.clipT > 0.25 && this.clipT < SLAP_UP + 0.2;
    if (this.dizzy.visible) { this.dizzy.rotation.y = this.clipT * 5; this.dizzy.scale.setScalar(Math.min(1, (this.clipT - 0.25) * 6)); }
    // flung by the sprinkler: tips over backwards in the air, lands flat on the back (a bounce), lies, gets up
    let fall = 0, lift = 0;
    if (c === 'Flung' || c === 'Dead') {
      const t = this.clipT, ez = (x: number) => x * x * (3 - 2 * x);
      fall = c === 'Dead' ? ez(Math.min(1, t / 0.45)) : t < 0.4 ? ez(t / 0.4) : t < 1.45 ? 1 : t < FLUNG_T ? 1 - ez((t - 1.45) / (FLUNG_T - 1.45)) : 0;
      lean = -1.42 * fall;
      lift = s.torsoR * (1 + this.look.butt * 0.2) * 1.02 * fall; // the back rests on the floor
      if (t > 0.4 && t < 0.75) lift += Math.sin((t - 0.4) / 0.35 * Math.PI) * 0.09 * k; // the bounce
    }
    const jump = c === 'Jump' ? 0.08 : 0;
    this.body.position.set((D ? D.sway * dw : 0) + (c === 'Squat' ? Math.sin(this.clipT * 47) * 0.006 * k : 0), bob + jump - hipDrop + lift + (D ? (D.jump - D.drop) * dw : 0), D ? D.fwd * dw : 0);
    this.body.rotation.set(lean + (D ? D.lean * dw : 0), (D ? D.twist * dw : 0) + twist, (D ? D.tilt * dw : 0) + tiltZ);
    let toBody: THREE.Matrix4 | null = null;
    if (D) { this.body.updateMatrix(); toBody = this.body.matrix.clone().invert(); }
    this.torso.scale.set(1 + breathe, 1 - breathe * 0.5 + this.springs.belly * 0.6, 1 + breathe + this.springs.belly * 0.4);

    // legs: hips → ankle targets (walk cycle), the knee bends forward
    const legLen = s.hipY + 0.04 * k;
    for (let i = 0; i < 2; i++) {
      const side = i ? -1 : 1, p = ph + i * Math.PI;
      const hip = new THREE.Vector3(side * s.hipX, s.hipY + 0.09 * k, 0); // inside the body: no seam
      const stride = (0.16 + run * 0.12) * walk * Math.sqrt(s.leg) * k * (1 - 0.35 * ck);
      let ank = new THREE.Vector3(side * s.hipX * 1.05, 0.05 * k + Math.max(0, Math.sin(p)) * (0.07 + run * 0.06) * walk, Math.cos(p) * stride);
      ank.y += hipDrop;
      if (c === 'SitDown') ank = new THREE.Vector3(side * s.hipX, 0.05 * k + hipDrop * 0.05, 0.4 * k);
      if (c === 'Squat') ank = new THREE.Vector3(side * (s.hipX + 0.08 * k), 0.05 * k + hipDrop, 0.14 * k);
      if (c === 'Jump') ank.y += 0.12 * k;
      if (floor > 0) ank.lerp(new THREE.Vector3(side * (s.hipX + 0.1 * k), 0.05 * k + hipDrop, 0.5 * k), Math.min(1, floor)); // sitting on the ground, legs out
      if (fall) { // legs kick in the air (dead: a last twitch, then still, a bit apart)
        const kick = c === 'Dead' ? Math.max(0, 1 - this.clipT / 1.2) : 1;
        ank.z += (0.12 + Math.sin(this.clipT * 13 + i * Math.PI) * 0.09 * kick) * k * fall; ank.y += 0.06 * k * fall * kick;
        if (c === 'Dead') ank.x += side * 0.06 * k * fall;
      }
      if (D && toBody) { // dancing: the feet stay planted on the floor (root space) while the body moves over them
        const f = D.feet[i], planted = new THREE.Vector3(side * s.hipX * 1.05 + f.x, 0.05 * k + f.y, f.z).applyAxisAngle(new THREE.Vector3(0, 1, 0), D.twist * dw * D.swivel);
        ank.lerp(planted.applyMatrix4(toBody), dw);
      }
      // knee: a point in front, depends on how bent the leg is
      const reach = hip.distanceTo(ank), bend = Math.max(0, legLen * 1.02 - reach);
      const mid = hip.clone().add(ank).multiplyScalar(0.5).add(new THREE.Vector3(0, 0, 0.05 * k + bend * 1.4));
      if (c === 'SitDown') mid.set(side * s.hipX, s.hipY - hipDrop + 0.02, 0.34 * k);
      if (c === 'Squat') mid.set(side * (s.hipX + 0.13 * k), s.hipY + 0.17 * k, 0.32 * k);
      if (floor > 0) mid.lerp(hip.clone().add(ank).multiplyScalar(0.5).add(new THREE.Vector3(0, 0.1 * k, 0)), Math.min(1, floor));
      this.legs[i].set(hip, mid, ank, LEG_R * k * Math.sqrt(s.leg), LEG_R * k * 0.85, new THREE.Vector3(1, 0, 0));
      const sh = this.shoes[i];
      sh.position.copy(ank).setY(ank.y - 0.05 * k);
      sh.rotation.set((walk > 0.05 && c !== 'SitDown' && c !== 'Squat' ? -Math.sin(p + 0.6) * 0.35 * walk : 0) - (D ? D.lean * dw : 0), D ? -D.twist * dw * (1 - D.swivel) : 0, D ? -D.tilt * dw : 0, 'YXZ');
    }

    // arms: shoulder → hand target, elbow bends out / back; carry / reach / wave override
    const shY = s.hipY + s.shY;
    const hands: THREE.Vector3[] = [];
    for (let i = 0; i < 2; i++) {
      const side = i ? -1 : 1, p = ph + i * Math.PI;
      const swing = Math.cos(p) * (0.13 + run * 0.12) * walk * k;
      let hp = new THREE.Vector3(side * s.handX, shY - s.arm * 0.88 + run * 0.12 * k, -swing + run * 0.05 * k);
      hp.y += Math.sin(this.clipT * 2.2 + i) * 0.006;
      if (slump) hp.add(new THREE.Vector3(-side * 0.03, -0.05, 0.08).multiplyScalar(slump));
      // carry: both hands forward at belly height, close together
      const carry = new THREE.Vector3(side * 0.13 * k, s.hipY + s.torsoH * 0.42, s.torsoR * Math.max(1, s.belly) + 0.17 * k);
      hp.lerp(carry, this.carryW);
      if (c === 'PickUp' && i === 0 && !this.carrying) { const t = Math.sin(Math.min(1, this.clipT * 1.6) * Math.PI); hp.lerp(new THREE.Vector3(0.12 * k, shY - 0.1 * k, 0.45 * k), t); }
      if (g === 'wave' && i === 1) hp.set(-(s.handX + 0.04 * k), shY + s.arm * 0.8, 0.05 + Math.sin(gt * 12) * 0.12);
      if (c === 'Punch' && i === 0) { const t = Math.sin(Math.min(1, this.clipT * 2.5) * Math.PI); hp.lerp(new THREE.Vector3(0.05, shY, s.arm + 0.1), t); }
      if (c === 'Slap' && i === 0) { // open hand: back and out, then hard across at face height, then back down
        const t = this.clipT, wind = new THREE.Vector3(side * (s.handX + 0.24 * k), shY + 0.2 * k, -0.02 * k), hit = new THREE.Vector3(-side * 0.22 * k, shY + 0.14 * k, s.arm * 0.95);
        if (t < 0.18) hp.lerp(wind, ez(t / 0.18)); else if (t < 0.3) hp.copy(wind.lerp(hit, ez((t - 0.18) / 0.12))); else if (t < 0.8) hp.copy(hit.lerp(hp, ez((t - 0.3) / 0.5)));
      }
      if (floor > 0) hp.lerp(new THREE.Vector3(side * (s.handX + 0.06 * k), 0.06 * k + hipDrop, -0.22 * k), Math.min(1, floor)); // hands on the ground behind
      else if (c === 'Slapped' && this.clipT < 0.3) hp.y += Math.sin(this.clipT / 0.3 * Math.PI) * 0.25 * k; // arms fly up
      if (c === 'SitDown') hp.set(side * 0.16 * k, s.hipY - hipDrop + s.torsoH * 0.45, 0.32 * k);
      if (c === 'Squat') hp.set(side * (s.hipX + 0.1 * k), s.hipY + 0.2 * k, 0.36 * k);
      if (c === 'Jump') hp.y = shY + s.arm * 0.5;
      if (fall && c === 'Dead') hp.lerp(new THREE.Vector3(side * (s.handX + s.arm * 0.6), shY + s.arm * 0.25, 0.1 * k), fall); // dead: arms flung out on the floor
      else if (fall) hp.lerp(new THREE.Vector3(side * (s.handX + 0.12 * k), shY + s.arm * 0.55, 0.08 * k + Math.sin(this.clipT * 15 + i * 2) * 0.12 * k), fall); // arms flail over the head
      // gestures: the hand comes up in front, back of the hand out, fingers up (middle finger / cigarette at the mouth)
      let gest = 0, pose: number[] = this.carryW > 0.5 ? GRIP : RELAXED;
      if (D) { const dh = D.hands[i]; if (dh) hp.lerp(dh, dw); if (dw > 0.4) pose = D.poses[i]; }
      if (g === 'wave' && i === 1) pose = OPEN;
      if (c === 'Punch' && i === 0) pose = FIST;
      if ((c === 'Slap' && i === 0) || floor > 0.5) pose = OPEN;
      if (g === 'finger' && i === 0) {
        const t = Math.min(1, gt * 4), jab = Math.max(0, Math.sin(gt * 9)) * 0.05 * k;
        hp.lerp(new THREE.Vector3(side * 0.1 * k, shY + 0.1 * k, s.torsoR * Math.max(1, s.belly * 0.8) + 0.26 * k + jab), t);
        gest = t; pose = MIDDLE;
      }
      if (g === 'gun' && i === 0) { // the pistol, arm straight out at the target, kicking up on each shot
        const t = Math.min(1, gt * 3), kick = this.recoil;
        hp.lerp(new THREE.Vector3(side * 0.04 * k, shY + 0.03 * k + kick * 0.12 * k, s.arm * 0.97 - kick * 0.1 * k), t);
        pose = GUN;
      }
      if (g === 'coffee' && i === 0) { // sips: up to the mouth every 2.5 s, back down to the chest
        const ct = gt % 2.5, up = ct < 0.4 ? ct / 0.4 : ct < 1.1 ? 1 : ct < 1.5 ? 1 - (ct - 1.1) / 0.4 : 0, e = up * up * (3 - 2 * up);
        const mouth = new THREE.Vector3(0.02 * k, this.mouthY() - 0.12 * k, s.head * 0.95 + 0.1 * k);
        const rest = new THREE.Vector3(side * 0.18 * k, shY - 0.15 * k, s.torsoR * Math.max(1, s.belly * 0.8) + 0.14 * k);
        hp.copy(rest).lerp(mouth, e);
        gest = 1; pose = GRIP;
      }
      if (lit && i === 0) {
        // 4 s loop: up to the mouth, drag, down to the chest, exhale (a joint: a longer, deeper drag, a big cloud)
        const J = g === 'joint', L = J ? 4.6 : 4, dr = J ? 2.1 : 1.5;
        const ct = gt % L, up = ct < 0.5 ? ct / 0.5 : ct < dr ? 1 : ct < dr + 0.5 ? 1 - (ct - dr) / 0.5 : 0;
        const e = up * up * (3 - 2 * up);
        const mouth = new THREE.Vector3(0, this.mouthY() - 0.13 * k * s.hands, s.head * 0.95 + 0.07 * k);
        const rest = new THREE.Vector3(side * 0.2 * k, shY - 0.12 * k, s.torsoR * Math.max(1, s.belly * 0.8) + 0.12 * k);
        hp.copy(rest).lerp(mouth, e);
        gest = 0.25 + e * 0.35; pose = SMOKE; // palm half-turned, so the cigarette shows from the front
        if (ct > dr + 0.6 && ct < dr + (J ? 1.8 : 1.4)) this.puff(new THREE.Vector3(0, this.mouthY(), s.head * 1.05), J ? 0.9 : 0.5, false, J ? '#dfeadb' : '#e8e8e8');
      }
      // floppy: hands follow their targets on a soft spring (overshoot a little)
      const cur = this.handPos[i], v = this.handVel[i];
      if (dt === 0 || cur.lengthSq() === 0) { cur.copy(hp); v.set(0, 0, 0); }
      else {
        // stiffer while dancing (fast moves); small sub-steps so a slow frame can't make the spring blow up
        const n = Math.min(12, Math.ceil(dt * 120)), h = dt / n, kS = 260 + 340 * dw, kD = 20 + 12 * dw, acc = new THREE.Vector3();
        for (let j = 0; j < n; j++) { acc.copy(hp).sub(cur).multiplyScalar(kS).addScaledVector(v, -kD); v.addScaledVector(acc, h); cur.addScaledVector(v, h); }
      }
      hands.push(cur.clone());
      const sh = new THREE.Vector3(side * s.shX, shY, 0);
      const len = s.arm, d = sh.distanceTo(cur), bend = Math.max(0, len - d);
      const elbow = sh.clone().add(cur).multiplyScalar(0.5).add(new THREE.Vector3(side * (0.04 + bend * 0.6), 0, -bend * 0.5));
      if (this.carryW > 0.5) elbow.add(new THREE.Vector3(side * 0.06, -0.04, 0));
      this.arms[i].set(sh, elbow, cur, ARM_R * k * Math.sqrt(s.hands), ARM_R * k * 0.85, new THREE.Vector3(0, 0, 1));
      const hd = this.hands[i], m = hd.g;
      m.position.copy(cur);
      // orientation: fingers along the forearm, palm kept facing sideways (toward the body) …
      const yA = cur.clone().sub(elbow).normalize().negate(), ref = Math.abs(yA.x) > 0.95 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(1, 0, 0);
      const xA = ref.addScaledVector(yA, -ref.dot(yA)).normalize(), zA = new THREE.Vector3().crossVectors(xA, yA);
      const qArm = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(xA, yA, zA));
      // … or, for a gesture, fingers up with the palm toward the chef (the back of the hand at whoever is in front)
      hd.gest += (gest - hd.gest) * Math.min(1, dt * 12 || 1);
      const qG = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 0, side), new THREE.Vector3(0, -1, 0), new THREE.Vector3(side, 0, 0)));
      m.quaternion.copy(qArm).slerp(qG, hd.gest);
      // fingers ease toward the pose
      hd.fingers.forEach((f, j) => {
        f.cur += (pose[j] - f.cur) * Math.min(1, dt * 14 || 1);
        const c2 = f.cur;
        if (j === 0) { f.j[0].rotation.set(-0.55 - c2 * 0.45, 0, -side * (-0.3 + c2 * 1.2)); f.j[1].rotation.z = -side * c2 * 0.9; }
        else { f.j[0].rotation.set(0, 0, -side * c2 * 1.5); f.j[1].rotation.z = -side * c2 * 1.7; f.j[2].rotation.z = -side * c2 * 1.1; }
      });
      hd.cig.visible = g === 'smoke' && i === 0;
      hd.jnt.visible = g === 'joint' && i === 0;
      hd.gun.visible = g === 'gun' && i === 0;
      hd.mug.visible = g === 'coffee' && i === 0;
      if (hd.cig.visible || hd.jnt.visible) {
        const em = hd.cig.visible ? hd.ember : hd.jEmber;
        (em.material as THREE.MeshBasicMaterial).color.setHSL(0.04, 1, 0.45 + 0.15 * Math.sin(gt * 7));
        if (Math.random() < dt * (hd.jnt.visible ? 5 : 3)) this.puff(em.getWorldPosition(new THREE.Vector3()), 0.2, true, hd.jnt.visible ? '#dfeadb' : '#e8e8e8');
      }
    }
    this.recoil = Math.max(0, this.recoil - dt * 5);
    this.updatePuffs(dt);
    this.hand.position.copy(hands[0]).add(hands[1]).multiplyScalar(0.5).add(new THREE.Vector3(0, 0.02, 0.06));
    if (this.carryW < 0.5) this.hand.position.set(0, s.hipY + s.torsoH * 0.5, 0.34 * k);

    // floppy head / belly / hat: springs pushed by acceleration and turning
    const sp = this.springs, acc = new THREE.Vector2(-turn * 6, -Math.abs(Math.sin(ph)) * walk * 0.6);
    if (dt > 0) {
      sp.headV.addScaledVector(sp.head, -120 * dt).multiplyScalar(1 - Math.min(1, 9 * dt)).addScaledVector(acc, dt * 10);
      sp.head.addScaledVector(sp.headV, dt);
      sp.bellyV += (-sp.belly * 300 + (Math.cos(ph * 2) * walk * (s.belly - 0.8) * 0.6) + (D ? D.belly * dw * Math.max(0.6, s.belly) : 0)) * dt; sp.bellyV *= 1 - Math.min(1, 10 * dt); sp.belly += sp.bellyV * dt;
      sp.hatV.addScaledVector(sp.hat, -90 * dt).multiplyScalar(1 - Math.min(1, 5 * dt)).addScaledVector(acc, dt * 16);
      sp.hat.addScaledVector(sp.hatV, dt);
    }
    this.headPivot.rotation.set(-lean * 0.6 + sp.head.y * 0.5 + slump * 0.5 + (D ? (D.nod - D.lean * 0.6) * dw : 0), (D ? D.hTurn * dw : 0) + spin, sp.head.x * 0.6 + (D ? D.hTilt * dw : 0) + tiltZ * 1.4);
    this.hatPivot.rotation.set(sp.hat.y * 0.8, 0, sp.hat.x * 1.2);
  }
}

// ------------------------------------------------------------ dances
/** A dance's pose at beat `b` (body space of the bean, metres / radians): how far the hips drop or jump, sway /
 *  twist / tilt / lean of the body, where the feet are (offsets from the stance, on the floor), where the hands go
 *  and their finger poses, the head's nod / tilt / turn, and a push on the belly. */
interface DancePose {
  drop: number; jump: number; sway: number; fwd: number; twist: number; lean: number; tilt: number;
  feet: [THREE.Vector3, THREE.Vector3]; swivel: number; // swivel: how much the feet turn with the twist (0 … 1)
  hands: [THREE.Vector3 | null, THREE.Vector3 | null]; poses: [number[], number[]];
  nod: number; hTilt: number; hTurn: number; belly: number;
}
const TAU = Math.PI * 2;
const onBeat = (b: number) => 0.5 + 0.5 * Math.cos(TAU * b); // 1 on every beat, 0 between
const sstep = (a: number, b: number, x: number) => { const t = THREE.MathUtils.clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
type Sizes = { h: number; head: number; belly: number; arm: number; hipY: number; shY: number; torsoH: number; torsoR: number; shX: number };
function dancePose(id: EmoteId, b: number, s: Sizes): DancePose {
  const k = s.h, shY = s.hipY + s.shY, A = s.arm;
  const front = s.torsoR * Math.max(1, s.belly * 0.85) + 0.1 * k; // in front of the belly
  const waist = s.torsoR * Math.max(1, s.belly * 0.75); // the side of the body
  const overHead = Math.max(shY + A * 0.95, s.hipY + s.torsoH + s.head * 1.7); // hands up beside / over the (big) head
  const headSide = s.head * 0.85 + 0.03 * k;
  const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  const P: DancePose = {
    drop: 0, jump: 0, sway: 0, fwd: 0, twist: 0, lean: 0, tilt: 0, feet: [V(0, 0, 0), V(0, 0, 0)], swivel: 0,
    hands: [null, null], poses: [RELAXED, RELAXED], nod: 0, hTilt: 0, hTurn: 0, belly: 0,
  };
  const sides = [1, -1];
  switch (id) {
    case 'groove': { // a laid-back bounce: knees on the beat, hips side to side, fists pumping in turn
      const sw = Math.sin(Math.PI * b);
      P.drop = k * (0.03 + 0.09 * onBeat(b)); P.sway = 0.06 * k * sw; P.tilt = -0.09 * sw; P.twist = 0.22 * sw; P.lean = 0.06;
      sides.forEach((side, i) => {
        const f = Math.max(0, Math.sin(Math.PI * b + i * Math.PI)), pump = Math.max(0, Math.sin(Math.PI * b + i * Math.PI + Math.PI / 2));
        P.feet[i].set(side * 0.05 * k * f, 0.05 * k * f * f, 0.02 * k * f);
        P.hands[i] = V(side * 0.2 * k, shY - 0.24 * k + 0.2 * k * pump, front * 0.7 + 0.16 * k * pump);
        P.poses[i] = FIST;
      });
      P.nod = 0.16 * onBeat(b) - 0.05; P.hTilt = 0.08 * sw;
      break;
    }
    case 'chicken': { // 8 beats: beak, wings, wiggle down, clap
      const sec = Math.floor(b / 2) % 4, q = b % 2;
      P.drop = 0.03 * k * onBeat(b);
      sides.forEach((side, i) => {
        if (sec === 0) { P.hands[i] = V(side * 0.09 * k, shY - 0.04 * k, front + 0.14 * k); P.poses[i] = (b * 2) % 1 < 0.5 ? OPEN : BEAK; }
        else if (sec === 3) { P.hands[i] = V(side * (0.02 * k + 0.15 * k * Math.abs(Math.sin(Math.PI * b))), shY - 0.1 * k, front + 0.1 * k); P.poses[i] = OPEN; }
        else { // wings: fists in the armpits, elbows out, flapping (still while wiggling)
          const flap = sec === 1 ? Math.sin(TAU * b) : 0;
          P.hands[i] = V(side * (waist + 0.01 * k), shY - 0.12 * k + 0.06 * k * flap, 0.04 * k); P.poses[i] = FIST;
        }
        P.feet[i].set(0, sec === 3 ? 0.04 * k * Math.max(0, Math.sin(Math.PI * b + i * Math.PI)) : 0, 0);
      });
      if (sec === 0) P.nod = 0.22 * Math.max(0, Math.sin(TAU * 2 * b)); // pecking
      if (sec === 1) { P.tilt = 0.06 * Math.sin(TAU * b); P.nod = 0.1 * Math.sin(TAU * b); }
      if (sec === 2) { P.drop += 0.15 * k * Math.sin((Math.PI * q) / 2); P.twist = 0.38 * Math.sin(TAU * 2 * b) * sstep(0, 0.3, q); P.lean = 0.16; P.belly = 9 * Math.sin(TAU * 2 * b); }
      break;
    }
    case 'disco': { // point up and out, then down across the body; the other hand on the hip
      const q = b % 2, up = q < 1 ? sstep(0, 0.22, q) : 1 - sstep(1, 1.22, q), u = up * 2 - 1;
      P.hands[0] = V(-0.14 * k, s.hipY + 0.06 * k, front + 0.08 * k).lerp(V(headSide + 0.12 * k, overHead, 0.12 * k), up); P.poses[0] = POINT;
      P.hands[1] = V(-(waist + 0.07 * k), s.hipY + s.torsoH * 0.3, -0.03 * k); P.poses[1] = FIST;
      P.sway = 0.05 * k * u; P.tilt = -0.09 * u; P.twist = 0.12 * u; P.drop = 0.03 * k + 0.04 * k * onBeat(b);
      P.feet[1].set(-0.04 * k * (1 - up), 0.035 * k * Math.max(0, Math.sin(Math.PI * b)), 0.05 * k * (1 - up));
      P.hTilt = 0.14 * u; P.hTurn = 0.22 * u; P.nod = -0.08 * up;
      break;
    }
    case 'twist': { // the hips twist every beat, arms swing the other way, slowly down and up again
      const tw = 0.55 * Math.sin(Math.PI * b);
      P.twist = tw; P.swivel = 0.55; P.lean = 0.14;
      P.drop = k * (0.05 + 0.13 * (0.5 - 0.5 * Math.cos((TAU * b) / 8)));
      sides.forEach((side, i) => {
        P.hands[i] = V(side * 0.27 * k, shY - 0.22 * k, 0.16 * k).applyAxisAngle(V(0, 1, 0), -tw * 1.5);
        P.poses[i] = LOOSE;
      });
      P.feet[0].set(0, 0.03 * k * Math.max(0, Math.sin((Math.PI * b) / 4)), 0.05 * k);
      P.hTurn = -tw * 0.6; P.nod = 0.06 * onBeat(b);
      break;
    }
    case 'belly': { // hips draw circles, hands snake over the head, the belly jiggles
      const c1 = Math.cos(Math.PI * b), s1 = Math.sin(Math.PI * b);
      P.sway = 0.075 * k * c1; P.fwd = 0.035 * k * s1; P.tilt = -0.11 * c1; P.lean = -0.04 * s1; P.drop = 0.05 * k;
      sides.forEach((side, i) => {
        P.hands[i] = V(side * (headSide * 0.75 + 0.05 * k * Math.sin(TAU * b + i * Math.PI)), overHead + 0.03 * k * Math.sin(TAU * b + i * 1.3), 0.06 * k);
        P.poses[i] = OPEN;
        P.feet[i].set(0, 0.04 * k * Math.max(0, Math.sin(Math.PI * b + i * Math.PI)), 0);
      });
      P.belly = 16 * Math.sin(TAU * 2 * b); P.hTilt = 0.12 * c1;
      break;
    }
    case 'party': { // jump on every beat, fists pumping up in turn
      const q = b % 1, air = 4 * q * (1 - q), hi = Math.floor(b) % 2;
      P.jump = 0.17 * k * air; P.drop = 0.02 * k + 0.07 * k * Math.max(0, 1 - q * 5);
      sides.forEach((side, i) => {
        P.feet[i].set(0, P.jump + 0.03 * k * air, 0);
        P.hands[i] = i === hi ? V(side * headSide, overHead, 0.1 * k) : V(side * 0.24 * k, shY - 0.05 * k, front * 0.6);
        P.poses[i] = FIST;
      });
      P.nod = 0.22 * Math.max(0, 1 - q * 4) - 0.05; P.belly = 10 * Math.cos(TAU * b);
      break;
    }
    default: break;
  }
  return P;
}

// ------------------------------------------------------------ hats
function fit(o: THREE.Object3D, w: number) {
  const box = new THREE.Box3().setFromObject(o), s = box.getSize(new THREE.Vector3()), c = box.getCenter(new THREE.Vector3());
  const k = w / Math.max(1e-4, Math.max(s.x, s.z));
  const holder = new THREE.Group();
  o.scale.multiplyScalar(k);
  o.position.set(-c.x * k, -box.min.y * k, -c.z * k);
  holder.add(o);
  holder.userData.height = s.y * k;
  return holder;
}
function tintAll(o: THREE.Object3D, hex: string) {
  const col = new THREE.Color(hex);
  o.traverse((x) => {
    const m = x as THREE.Mesh;
    if (!m.isMesh) return;
    const t = (src: THREE.Material) => { const c = (src as THREE.MeshStandardMaterial).clone(); c.color.multiply(col); return c; };
    m.material = Array.isArray(m.material) ? m.material.map(t) : t(m.material);
  });
}
/** A chef's toque: a pleated puffy crown on a band. */
function chefHat(w: number) {
  const g = new THREE.Group(), r = w / 2;
  const white = mat('#fbfbf6', { roughness: 0.85 });
  const band = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.8, r * 0.82, r * 0.55, 32), white);
  band.position.y = r * 0.275; g.add(band);
  const pts: THREE.Vector2[] = [];
  for (let i = 0; i <= 16; i++) { const t = i / 16; pts.push(new THREE.Vector2(r * (0.78 + 0.36 * Math.sin(t * Math.PI * 0.9)) * (1 - Math.pow(t, 6)), r * 0.5 + t * r * 1.3)); }
  const puff = new THREE.LatheGeometry(pts, 40);
  const pos = puff.attributes.position;
  for (let i = 0; i < pos.count; i++) { const x = pos.getX(i), z = pos.getZ(i), a = Math.atan2(z, x), q = 1 + 0.06 * Math.sin(a * 9); pos.setX(i, x * q); pos.setZ(i, z * q); }
  puff.computeVertexNormals();
  g.add(new THREE.Mesh(puff, white));
  g.userData.height = r * 1.8;
  return g;
}
/** A gnome's hat: a tall soft cone that flops over at the tip, a rolled brim. */
function gnomeHat(w: number, color: string) {
  const g = new THREE.Group(), r = w / 2, m = mat(color, { roughness: 0.8 });
  const n = 18, pts: THREE.Vector3[] = [];
  for (let i = 0; i <= n; i++) { const t = i / n; pts.push(new THREE.Vector3(0, t * r * 3.0 - (Math.max(0, t - 0.6) ** 2) * r * 2.2, -(Math.max(0, t - 0.55) ** 2) * r * 3.2)); }
  const curve = new THREE.CatmullRomCurve3(pts);
  const geo = new THREE.TubeGeometry(curve, 30, 1, 20, false);
  const p = geo.attributes.position, nrm = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) { // taper: radius from r at the base to 0 at the tip
    const seg = Math.floor(i / 21) / 30, c = curve.getPointAt(Math.min(1, seg));
    nrm.set(p.getX(i), p.getY(i), p.getZ(i)).sub(c);
    const rr = r * (1 - seg) ** 0.9;
    nrm.setLength(rr); p.setXYZ(i, c.x + nrm.x, c.y + nrm.y, c.z + nrm.z);
  }
  geo.computeVertexNormals();
  g.add(new THREE.Mesh(geo, m));
  const brim = new THREE.Mesh(new THREE.TorusGeometry(r * 0.98, r * 0.14, 10, 32), mat(css(shade(color, 0.75)), { roughness: 0.8 }));
  brim.rotation.x = Math.PI / 2; brim.position.y = r * 0.08; g.add(brim);
  g.userData.height = r * 2.4;
  return g;
}
