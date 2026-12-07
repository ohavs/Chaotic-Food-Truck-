// Seagulls (backlog 12): a procedural cartoon gull (round white body, grey wings with black tips, a big yellow beak
// with the red spot, angry brows, orange webbed feet), its flight / peck / tumble / dead poses, the feathers and the
// droppings, the rifle's rack on the kitchen wall and the shot tracers. Positions come from the sim (gullAt).
import * as THREE from 'three';
import type { Item } from '../sim/types';
import { itemMesh } from './items';
import { rbox } from './equip';

const mats = new Map<string, THREE.MeshStandardMaterial>();
const m = (c: string, o: Partial<THREE.MeshStandardMaterialParameters> = {}) => {
  const k = c + JSON.stringify(o);
  let x = mats.get(k);
  if (!x) { x = new THREE.MeshStandardMaterial({ color: c, roughness: 0.65, ...o }); mats.set(k, x); }
  return x;
};
const WHITE = '#f7f8fa', GREY = '#a7b2bf', DARK = '#3c4148', YELLOW = '#ffc928', ORANGE = '#ff9a3c';
const shade = <T extends THREE.Object3D>(o: T) => { o.traverse((c) => { if ((c as THREE.Mesh).isMesh) c.castShadow = true; }); return o; };
const ball = (r: number, col: string, sx = 1, sy = 1, sz = 1, seg = 16) => { const o = new THREE.Mesh(new THREE.SphereGeometry(r, seg, Math.round(seg * 0.75)), m(col)); o.scale.set(sx, sy, sz); return o; };

/** One gull's mesh with its moving parts. Origin at the feet, facing +z. */
export class GullView {
  root = new THREE.Group();
  private inner = new THREE.Group(); // pivots around the body's middle (tumbling, lying on its back)
  private head = new THREE.Group();
  private wings: THREE.Group[] = [];
  private legs = new THREE.Group();
  private eyes = new THREE.Group();
  private xEyes = new THREE.Group();
  private beakTip = new THREE.Group();
  private lootKey = '';
  private lootObj: THREE.Object3D | null = null;
  private seed = Math.random() * 10;
  constructor() {
    const I = this.inner, C = 0.2; // the body's middle above the feet
    I.position.y = C;
    this.root.add(I);
    // body: a fat white egg, a grey back
    const body = ball(0.13, WHITE, 1, 0.92, 1.55); I.add(body);
    const back = ball(0.125, GREY, 0.96, 0.55, 1.35); back.position.set(0, 0.045, -0.03); I.add(back);
    // tail: grey, black-tipped
    const tail = new THREE.Group(); tail.position.set(0, 0.03, -0.19); tail.rotation.x = -0.25; I.add(tail);
    rbox(0.11, 0.025, 0.12, 0.01, m(GREY), 0, 0, -0.04, tail);
    rbox(0.1, 0.022, 0.04, 0.008, m('#2a2d33'), 0, 0.002, -0.11, tail);
    // head: round, white, with the beak, eyes and angry brows
    const H = this.head; H.position.set(0, 0.13, 0.15); I.add(H);
    H.add(ball(0.085, WHITE, 1, 1, 1.05));
    const beak = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.032, 0.13, 12), m(YELLOW, { roughness: 0.4 }));
    beak.rotation.x = Math.PI / 2; beak.position.set(0, -0.012, 0.13); beak.scale.set(1, 1, 0.7); H.add(beak);
    const hook = ball(0.016, YELLOW, 1, 0.8, 1.2); hook.position.set(0, -0.02, 0.19); H.add(hook);
    const spot = ball(0.011, '#e3291c'); spot.position.set(0, -0.03, 0.165); H.add(spot);
    this.beakTip.position.set(0, -0.05, 0.17); H.add(this.beakTip);
    for (const s of [-1, 1]) {
      const eye = ball(0.024, '#ffffff'); eye.position.set(s * 0.046, 0.02, 0.062); this.eyes.add(eye);
      const pup = ball(0.012, '#111111'); pup.position.set(s * 0.05, 0.02, 0.083); this.eyes.add(pup);
      const brow = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.012, 0.012), m(DARK)); brow.position.set(s * 0.045, 0.05, 0.075); brow.rotation.z = s * -0.45; H.add(brow);
      // dead: X eyes
      for (const r of [0.8, -0.8]) { const x = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.008, 0.008), m('#111111')); x.position.set(s * 0.046, 0.02, 0.085); x.rotation.z = r; this.xEyes.add(x); }
    }
    H.add(this.eyes); H.add(this.xEyes); this.xEyes.visible = false;
    // wings: pivot at the shoulder, a long grey paddle with a black tip and a white dot
    for (const s of [-1, 1]) {
      const w = new THREE.Group(); w.position.set(s * 0.1, 0.05, 0.03); I.add(w);
      const blade = ball(0.1, GREY, 2.0, 0.22, 0.85); blade.position.set(s * 0.17, 0, -0.01); w.add(blade);
      const tip = ball(0.06, '#25282d', 1.8, 0.3, 0.9); tip.position.set(s * 0.33, 0, -0.03); w.add(tip);
      const dot = ball(0.014, '#ffffff', 1, 0.6, 1); dot.position.set(s * 0.37, 0.018, -0.03); w.add(dot);
      w.userData.s = s; this.wings.push(w);
    }
    // legs + webbed feet
    for (const s of [-1, 1]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.11, 8), m(ORANGE)); leg.position.set(s * 0.045, -C + 0.065, 0.01); this.legs.add(leg);
      const foot = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.07, 3), m(ORANGE)); foot.rotation.x = Math.PI / 2; foot.scale.set(1, 1, 0.2); foot.position.set(s * 0.045, -C + 0.008, 0.04); this.legs.add(foot);
    }
    I.add(this.legs);
    shade(this.root);
    this.root.scale.setScalar(1.5);
  }
  /** Pose it: fly (flapping), perch (wings folded, pecking when peck), down (tumbling), dead (on its back, legs up). */
  pose(st: 'fly' | 'perch' | 'down' | 'dead', t: number, roll: number, peck: boolean, scared = 0) {
    const tt = t + this.seed, I = this.inner;
    this.legs.visible = st !== 'fly';
    this.eyes.visible = st !== 'dead'; this.xEyes.visible = st === 'dead';
    I.rotation.set(0, 0, 0); I.position.y = 0.2; this.head.rotation.set(0, 0, 0);
    for (const w of this.wings) {
      const s = w.userData.s as number;
      if (st === 'fly') { w.rotation.set(0, 0, s * Math.sin(tt * 15) * 0.85); }
      else if (st === 'perch') { w.rotation.set(0, s * 1.4, s * -0.2); if (scared > 0) w.rotation.z = s * Math.sin(tt * 30) * 0.9; }
      else if (st === 'down') { w.rotation.set(0, 0, s * (0.4 + Math.sin(tt * 22) * 0.6)); }
      else w.rotation.set(0, s * -0.4, s * 0.5);
    }
    if (st === 'fly') { I.rotation.x = 0.12; I.position.y = 0.2 + Math.sin(tt * 15) * 0.015; }
    if (st === 'perch') {
      I.position.y = 0.2 + Math.abs(Math.sin(tt * 2.2)) * 0.01;
      if (peck) { const p = Math.max(0, Math.sin(tt * 10)) ** 3; this.head.rotation.x = p * 0.9; I.rotation.x = p * 0.3; }
      else this.head.rotation.y = Math.sin(tt * 1.3) * 0.5; // looking around
    }
    if (st === 'down') { I.rotation.set(roll, roll * 0.7, roll * 0.4); }
    if (st === 'dead') { I.rotation.z = Math.PI * 0.97; I.position.y = 0.13; this.head.rotation.x = -0.6; }
  }
  /** What it carries in its beak (null = nothing). */
  loot(it: Item | null | undefined) {
    const k = it ? JSON.stringify(it) : '';
    if (k === this.lootKey) return;
    this.lootKey = k;
    if (this.lootObj) { this.beakTip.remove(this.lootObj); this.lootObj = null; }
    if (!it) return;
    const o = itemMesh(it); o.scale.multiplyScalar(0.75); o.position.y = -0.06;
    this.beakTip.add(o); this.lootObj = o;
  }
}

/** The rifle's rack on the kitchen wall (west wall, over the back counter): a tall wooden board with two padded
 *  hooks, the rifle stands in it barrel up. Origin = where the rifle's grip sits; the board faces +x (the kitchen). */
export function rifleRack(): THREE.Group {
  const g = new THREE.Group(), wood = m('#8a5a34', { roughness: 0.75 }), dark = m('#2c2f35', { roughness: 0.5 });
  rbox(0.03, 1.25, 0.24, 0.012, wood, -0.045, -0.5, 0, g);
  for (const y of [-0.08, 0.42]) {
    rbox(0.1, 0.025, 0.03, 0.008, dark, 0.0, y, -0.05, g);
    rbox(0.1, 0.025, 0.03, 0.008, dark, 0.0, y, 0.05, g);
  }
  // a gull silhouette crossed out in red (the rack's sign)
  const c = document.createElement('canvas'); c.width = 128; c.height = 128;
  const x = c.getContext('2d')!;
  x.fillStyle = '#f4ead8'; x.beginPath(); x.arc(64, 64, 60, 0, Math.PI * 2); x.fill();
  x.strokeStyle = '#2b2f36'; x.lineWidth = 9; x.lineCap = 'round'; x.lineJoin = 'round';
  x.beginPath(); x.moveTo(26, 70); x.quadraticCurveTo(44, 38, 64, 64); x.quadraticCurveTo(84, 38, 102, 70); x.stroke();
  x.strokeStyle = '#e8352b'; x.lineWidth = 10; x.beginPath(); x.arc(64, 64, 52, 0, Math.PI * 2); x.moveTo(28, 28); x.lineTo(100, 100); x.stroke();
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const sign = new THREE.Mesh(new THREE.CircleGeometry(0.07, 24), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6 }));
  sign.rotation.y = Math.PI / 2; sign.position.set(-0.028, 0.66, 0); g.add(sign);
  return shade(g);
}

// ------------------------------------------------------------------ feathers, droppings, tracers
const featherTex = (() => {
  const c = document.createElement('canvas'); c.width = 32; c.height = 64;
  const x = c.getContext('2d')!;
  x.fillStyle = '#ffffff';
  x.beginPath(); x.moveTo(16, 2); x.bezierCurveTo(30, 18, 28, 48, 16, 62); x.bezierCurveTo(4, 48, 2, 18, 16, 2); x.fill();
  x.strokeStyle = '#b9c2cc'; x.lineWidth = 2; x.beginPath(); x.moveTo(16, 6); x.lineTo(16, 62); x.stroke();
  x.strokeStyle = 'rgba(160,170,182,.6)'; x.lineWidth = 1;
  for (let i = 0; i < 8; i++) { const y = 12 + i * 6; x.beginPath(); x.moveTo(16, y); x.lineTo(7, y - 5); x.moveTo(16, y); x.lineTo(25, y - 5); x.stroke(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
})();
interface Bit { o: THREE.Mesh; v: THREE.Vector3; spin: THREE.Vector3; life: number; max: number; floor: number; kind: 'feather' | 'drop' | 'tracer' | 'flash' }

/** Short-lived bits: feathers (a hit, a shoo), a falling dropping, rifle tracers and muzzle flashes. */
export class GullFx {
  private bits: Bit[] = [];
  constructor(private scene: THREE.Scene) {}
  private add(b: Bit) { this.scene.add(b.o); this.bits.push(b); }
  feathers(at: THREE.Vector3, n = 14, burst = 1.6, floor = 0) {
    for (let i = 0; i < n; i++) {
      const o = new THREE.Mesh(new THREE.PlaneGeometry(0.06, 0.12), new THREE.MeshBasicMaterial({ map: featherTex, transparent: true, side: THREE.DoubleSide, depthWrite: false, color: Math.random() < 0.3 ? '#c9d0d8' : '#ffffff' }));
      o.position.copy(at); o.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
      const v = new THREE.Vector3((Math.random() - 0.5) * 2, Math.random() * 1.2 + 0.2, (Math.random() - 0.5) * 2).multiplyScalar(burst);
      this.add({ o, v, spin: new THREE.Vector3(Math.random() * 6 - 3, Math.random() * 6 - 3, Math.random() * 6 - 3), life: 0, max: 2.2 + Math.random() * 1.3, floor, kind: 'feather' });
    }
  }
  /** A dropping falls from a gull to the floor y (the stain itself comes from the state). */
  drop(at: THREE.Vector3, floor: number) {
    const o = new THREE.Mesh(new THREE.SphereGeometry(0.03, 10, 8), m('#f4f2ea', { roughness: 0.3 }));
    o.scale.set(1, 1.5, 1); o.position.copy(at);
    this.add({ o, v: new THREE.Vector3(0, -0.5, 0), spin: new THREE.Vector3(), life: 0, max: 3, floor, kind: 'drop' });
  }
  /** A rifle shot: a bright streak from the muzzle to the hit, and a flash at the muzzle. */
  tracer(from: THREE.Vector3, to: THREE.Vector3) {
    const d = to.clone().sub(from), L = d.length();
    const o = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, L, 6), new THREE.MeshBasicMaterial({ color: '#fff2b0', transparent: true, opacity: 0.85, depthWrite: false }));
    o.position.copy(from).addScaledVector(d, 0.5);
    o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
    this.add({ o, v: new THREE.Vector3(), spin: new THREE.Vector3(), life: 0, max: 0.12, floor: -99, kind: 'tracer' });
    const f = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 8), new THREE.MeshBasicMaterial({ color: '#ffb02a', transparent: true, opacity: 0.95, depthWrite: false, blending: THREE.AdditiveBlending }));
    f.position.copy(from);
    this.add({ o: f, v: new THREE.Vector3(), spin: new THREE.Vector3(), life: 0, max: 0.08, floor: -99, kind: 'flash' });
  }
  update(dt: number) {
    this.bits = this.bits.filter((b) => {
      b.life += dt;
      const k = b.life / b.max, mt = b.o.material as THREE.MeshBasicMaterial;
      if (b.kind === 'feather') {
        b.v.multiplyScalar(Math.exp(-dt * 2.5)); b.v.y -= dt * 0.9; b.v.y = Math.max(b.v.y, -0.45); // floats down
        b.o.position.addScaledVector(b.v, dt);
        b.o.position.x += Math.sin(b.life * 4 + b.spin.x) * dt * 0.35;
        if (b.o.position.y < b.floor + 0.01) b.o.position.y = b.floor + 0.01;
        b.o.rotation.x += b.spin.x * dt; b.o.rotation.y += b.spin.y * dt;
        mt.opacity = Math.min(1, (1 - k) * 3);
      } else if (b.kind === 'drop') {
        b.v.y -= 9.8 * dt; b.o.position.addScaledVector(b.v, dt);
        if (b.o.position.y <= b.floor) b.life = b.max; // splat: the stain takes over
      } else {
        mt.opacity = (1 - k) * (b.kind === 'flash' ? 0.95 : 0.85);
        if (b.kind === 'flash') b.o.scale.setScalar(1 + k * 1.5);
      }
      if (b.life < b.max) return true;
      this.scene.remove(b.o); b.o.geometry.dispose(); if (b.kind !== 'drop') (b.o.material as THREE.Material).dispose();
      return false;
    });
  }
}
