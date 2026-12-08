// The podium at the very end of a stage (after the staff meal's ending): three blocks 1-2-3 on a red carpet in front
// of the dark truck, a crooked "4" sign beside them, light beams from above, the crew dropping in from the 4th up to
// the 1st, confetti and a rain of coins for the winner. Built when the podium starts and thrown away when it ends:
// nothing of it exists during the shift (one instanced mesh for the confetti, one for the coins).
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { PODIUM } from '../data/tuning';
import { podiumSpot } from '../sim/score';
import type { EmoteId } from '../data/emotes';
import type { GestureId } from '../data/emotes';
import type { Clip } from './chars';
import type { Mood } from './bean';
import { canvasTex, roundRect } from './canvas';

const MEDAL = ['#ffc83d', '#cfd8e6', '#e0914f'];
const MEDAL_DARK = ['#a8700a', '#6f7c92', '#8a4a1c'];
const ss = (a: number, b: number, x: number) => { const k = Math.max(0, Math.min(1, (x - a) / (b - a))); return k * k * (3 - 2 * k); };
/** An overshooting ease (the blocks pop up). */
const back = (k: number) => { const c = 1.9; k = Math.max(0, Math.min(1, k)); return 1 + (c + 1) * Math.pow(k - 1, 3) + c * Math.pow(k - 1, 2); };

/** When spot i (0 = the 1st) drops in. */
export const landAt = (i: number) => PODIUM.drop[3 - i] + PODIUM.fall;

/** What chef on spot i does at time t of the podium: where (y over the ground), whether they're shown yet, their clip,
 *  dance / gesture, face, and a squash on landing. */
export function podiumPose(i: number, t: number): { show: boolean; y: number; clip: Clip; dance?: EmoteId; gesture: GestureId | null; mood: Mood; squash: number } {
  const H = PODIUM.heights[i], d = PODIUM.drop[3 - i], land = d + PODIUM.fall, tau = t - land;
  if (t < d) return { show: false, y: H + 6, clip: 'Jump', gesture: null, mood: 'happy', squash: 1 };
  if (tau < 0) { const k = (t - d) / PODIUM.fall; return { show: true, y: H + 6 * (1 - k * k), clip: 'Jump', gesture: null, mood: i === 3 ? 'shock' : 'happy', squash: 1 }; }
  const squash = 1 - 0.24 * Math.exp(-tau * 9) * Math.cos(tau * 22);
  if (i === 3) { // the 4th: slumps, then gives the winners the finger, then sulks again
    const finger = tau > 1.8 && tau < 4.6;
    return { show: true, y: H, clip: finger ? 'Idle' : 'Defeat', gesture: finger ? 'finger' : null, mood: finger ? 'angry' : 'sad', squash };
  }
  if (tau < 1.5) return { show: true, y: H, clip: 'Victory', gesture: null, mood: 'happy', squash };
  const dance: EmoteId = (['party', 'groove', 'chicken'] as EmoteId[])[i];
  return { show: true, y: H, clip: 'Dance', dance, gesture: null, mood: 'happy', squash };
}

interface Bit { p: THREE.Vector3; v: THREE.Vector3; r: THREE.Euler; w: THREE.Vector3; rest: boolean }

export class PodiumView {
  group = new THREE.Group();
  private blocks: THREE.Group[] = [];
  private beams: THREE.Mesh[] = [];
  private sign: THREE.Group;
  private carpet: THREE.Group;
  private conf: THREE.InstancedMesh;
  private coins: THREE.InstancedMesh;
  private bits: Bit[] = [];
  private coinBits: Bit[] = [];
  private confOn = false; private coinsOn = false;
  private m4 = new THREE.Matrix4(); private q = new THREE.Quaternion(); private one = new THREE.Vector3(1, 1, 1);

  constructor(private hx: number, private z0: number, prize: boolean, n: number) {
    const g = this.group;
    // the red carpet under it all, with a gold trim
    this.carpet = new THREE.Group();
    const cw = 7.4, cd = 2.9, cx = hx + 0.75;
    const red = new THREE.MeshStandardMaterial({ color: '#b01e2c', roughness: 0.95 });
    const gold = new THREE.MeshStandardMaterial({ color: '#f2c14e', roughness: 0.35, metalness: 0.7 });
    const rug = new THREE.Mesh(new THREE.BoxGeometry(cw, 0.025, cd), red); rug.position.set(cx, 0.0125, z0 + 0.15); rug.receiveShadow = true;
    this.carpet.add(rug);
    for (const s of [-1, 1]) { const tr = new THREE.Mesh(new THREE.BoxGeometry(cw, 0.03, 0.07), gold); tr.position.set(cx, 0.015, z0 + 0.15 + s * (cd / 2 - 0.12)); this.carpet.add(tr); }
    g.add(this.carpet);
    // the blocks: white with a medal-coloured cap and a big number on the front
    for (let i = 0; i < 3; i++) {
      const H = PODIUM.heights[i], sp = podiumSpot(i, hx, z0), b = new THREE.Group();
      const body = new THREE.Mesh(new RoundedBoxGeometry(1.3, H, 1.05, 2, 0.05), new THREE.MeshStandardMaterial({ color: '#f7f3ea', roughness: 0.55 }));
      body.position.y = H / 2; body.castShadow = body.receiveShadow = true; b.add(body);
      const cap = new THREE.Mesh(new RoundedBoxGeometry(1.36, 0.07, 1.11, 2, 0.03), new THREE.MeshStandardMaterial({ color: MEDAL[i], roughness: 0.3, metalness: 0.65 }));
      cap.position.y = H; b.add(cap);
      const tex = canvasTex(256, 256, (c, w, h) => {
        c.textAlign = 'center'; c.textBaseline = 'middle';
        c.font = `400 ${Math.round(h * 0.8)}px "Rubik Bubbles", Fredoka, sans-serif`;
        c.lineJoin = 'round'; c.lineWidth = 18; c.strokeStyle = MEDAL_DARK[i]; c.strokeText(String(i + 1), w / 2, h * 0.56);
        c.fillStyle = MEDAL[i]; c.fillText(String(i + 1), w / 2, h * 0.56);
      });
      const nh = Math.min(0.62, H * 0.8);
      const num = new THREE.Mesh(new THREE.PlaneGeometry(nh, nh), new THREE.MeshStandardMaterial({ map: tex, transparent: true, roughness: 0.4, emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: 0.25 }));
      num.position.set(0, H * 0.48, 0.531); b.add(num);
      b.position.set(sp.x, 0.025, sp.z); b.scale.y = 0.001;
      g.add(b); this.blocks.push(b);
    }
    // the 4th: a crooked wooden sign stuck in the sand
    this.sign = new THREE.Group();
    const wood = new THREE.MeshStandardMaterial({ color: '#8a5a32', roughness: 0.9 });
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.9, 0.05), wood); post.position.y = 0.45; this.sign.add(post);
    const stex = canvasTex(256, 160, (c, w, h) => {
      c.fillStyle = '#c99a62'; roundRect(c, 4, 4, w - 8, h - 8, 18); c.fill();
      c.lineWidth = 6; c.strokeStyle = '#6b4321'; c.stroke();
      c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#5a3418';
      c.font = `400 ${Math.round(h * 0.72)}px "Rubik Bubbles", Fredoka, sans-serif`; c.fillText('4', w / 2, h * 0.55);
    });
    const board = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.29, 0.03), [wood, wood, wood, wood, new THREE.MeshStandardMaterial({ map: stex, roughness: 0.85 }), wood]);
    board.position.y = 0.88; this.sign.add(board);
    const s4 = podiumSpot(3, hx, z0);
    this.sign.position.set(s4.x + 0.62, 0, s4.z - 0.1); this.sign.rotation.set(0, -0.3, -0.13); this.sign.scale.setScalar(0.001);
    this.sign.visible = n >= 4; // a 4th only with 4 chefs
    g.add(this.sign);
    // light beams from above onto each block (additive, fading towards the top)
    const fadeTex = canvasTex(4, 128, (c, w, h) => { const gr = c.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#000'); gr.addColorStop(1, '#fff'); c.fillStyle = gr; c.fillRect(0, 0, w, h); }); // alphaMap: green = opacity
    for (let i = 0; i < 4; i++) {
      const sp = podiumSpot(i, hx, z0), top = 6.5, bot = PODIUM.heights[i] + 0.03;
      const m = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.72, top - bot, 24, 1, true), new THREE.MeshBasicMaterial({
        color: i === 0 ? '#ffe7a0' : i === 3 ? '#9fb4ff' : '#fff4dc', alphaMap: fadeTex, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      }));
      m.position.set(sp.x, bot + (top - bot) / 2, sp.z);
      m.userData.on = i < n; // nobody on that spot: no beam
      g.add(m); this.beams.push(m);
    }
    // confetti: paper squares, one instanced mesh
    const N = 240, palette = ['#ff4d6d', '#ffd23f', '#3ddc97', '#4cc9f0', '#b388ff', '#ff9f1c', '#ffffff'];
    this.conf = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.055, 0.085), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), N);
    const col = new THREE.Color();
    for (let k = 0; k < N; k++) {
      this.conf.setColorAt(k, col.set(palette[k % palette.length]));
      this.bits.push({ p: new THREE.Vector3(0, -5, 0), v: new THREE.Vector3(), r: new THREE.Euler(), w: new THREE.Vector3(), rest: true });
    }
    this.conf.instanceColor!.needsUpdate = true;
    this.conf.frustumCulled = false; this.conf.visible = false;
    g.add(this.conf);
    // the winner's coins
    const C = prize ? 36 : 0;
    this.coins = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.075, 0.075, 0.014, 16), new THREE.MeshStandardMaterial({ color: '#ffcf3f', roughness: 0.28, metalness: 0.85, emissive: '#5a3c00', emissiveIntensity: 0.4 }), Math.max(1, C));
    for (let k = 0; k < C; k++) this.coinBits.push({ p: new THREE.Vector3(0, -5, 0), v: new THREE.Vector3(), r: new THREE.Euler(), w: new THREE.Vector3(), rest: true });
    this.coins.frustumCulled = false; this.coins.visible = false;
    g.add(this.coins);
  }

  /** The surface under (x, z): a block's top, else the ground. */
  private floorAt(x: number, z: number) {
    for (let i = 0; i < 3; i++) { const b = this.blocks[i]; if (Math.abs(x - b.position.x) < 0.65 && Math.abs(z - b.position.z) < 0.52) return PODIUM.heights[i] * b.scale.y + 0.06; }
    return 0.04;
  }

  private burst() {
    const first = podiumSpot(0, this.hx, this.z0);
    this.bits.forEach((b, k) => {
      const side = k % 3; // two cannons at the sides + a rain from above
      if (side < 2) {
        const sx = side ? 1 : -1;
        b.p.set(first.x + sx * 2.6, 0.3, first.z + 0.6);
        b.v.set(-sx * (1.6 + Math.random() * 2.2), 5.5 + Math.random() * 3.5, (Math.random() - 0.5) * 1.6);
      } else {
        b.p.set(first.x + (Math.random() - 0.5) * 5, 4.5 + Math.random() * 2.5, first.z + (Math.random() - 0.5) * 2);
        b.v.set((Math.random() - 0.5) * 0.6, -0.4 - Math.random(), (Math.random() - 0.5) * 0.6);
      }
      b.r.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
      b.w.set((Math.random() - 0.5) * 14, (Math.random() - 0.5) * 14, (Math.random() - 0.5) * 14);
      b.rest = false;
    });
    this.confOn = true; this.conf.visible = true;
  }
  private rain() {
    const first = podiumSpot(0, this.hx, this.z0);
    this.coinBits.forEach((b) => {
      b.p.set(first.x + (Math.random() - 0.5) * 1.6, 3.2 + Math.random() * 2.6, first.z + (Math.random() - 0.5) * 1.2);
      b.v.set((Math.random() - 0.5) * 0.8, -Math.random() * 1.5, (Math.random() - 0.5) * 0.8);
      b.r.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
      b.w.set((Math.random() - 0.5) * 18, (Math.random() - 0.5) * 6, (Math.random() - 0.5) * 18);
      b.rest = false;
    });
    this.coinsOn = this.coinBits.length > 0; this.coins.visible = this.coinsOn;
  }

  /** One frame at time t of the podium. Returns which one-shot moments happened since the last frame (sounds). */
  update(t: number, dt: number, last: number) {
    const R = PODIUM.rise;
    this.carpet.scale.set(ss(0, R[0] + 0.3, t), 1, 1);
    this.blocks.forEach((b, i) => { b.scale.y = Math.max(0.001, back((t - R[0] - (2 - i) * 0.22) / (R[1] - R[0]))); });
    this.sign.scale.setScalar(Math.max(0.001, back((t - landAt(3) + 0.3) / 0.5)));
    this.beams.forEach((m, i) => {
      const on = ss(PODIUM.drop[3 - i] - 0.5, PODIUM.drop[3 - i] + 0.2, t) * (i === 0 ? 1 : 0.75) * (1 - ss(PODIUM.fadeOut, PODIUM.t, t));
      (m.material as THREE.MeshBasicMaterial).opacity = 0.2 * on * (0.85 + 0.15 * Math.sin(t * 3 + i));
      m.visible = on > 0.01 && !!m.userData.on;
    });
    const hit = (x: number) => last < x && t >= x;
    if (hit(landAt(0))) this.burst();
    if (hit(landAt(0) + 0.9)) this.rain();
    const s = Math.min(dt, 0.05);
    if (this.confOn) {
      let alive = 0;
      this.bits.forEach((b, k) => {
        if (!b.rest) {
          alive++;
          b.v.y -= 6.5 * s; b.v.multiplyScalar(1 - 1.6 * s); // light paper: drag
          b.p.addScaledVector(b.v, s); b.p.x += Math.sin(t * 3 + k) * 0.25 * s;
          b.r.x += b.w.x * s; b.r.y += b.w.y * s; b.r.z += b.w.z * s;
          const f = this.floorAt(b.p.x, b.p.z);
          if (b.p.y <= f && b.v.y < 0) { b.p.y = f; b.rest = true; b.r.x = Math.PI / 2; }
        }
        this.q.setFromEuler(b.r); this.m4.compose(b.p, this.q, this.one); this.conf.setMatrixAt(k, this.m4);
      });
      this.conf.instanceMatrix.needsUpdate = true;
      if (!alive) this.confOn = false; // all on the ground: stop updating (they stay drawn)
    }
    if (this.coinsOn) {
      let alive = 0;
      this.coinBits.forEach((b, k) => {
        if (!b.rest) {
          alive++;
          b.v.y -= 9.8 * s; b.p.addScaledVector(b.v, s);
          b.r.x += b.w.x * s; b.r.z += b.w.z * s;
          const f = this.floorAt(b.p.x, b.p.z) - 0.04;
          if (b.p.y <= f && b.v.y < 0) {
            b.p.y = f;
            if (b.v.y < -1.2) { b.v.y *= -0.35; b.v.x *= 0.5; b.v.z *= 0.5; b.w.multiplyScalar(0.5); } // a bounce
            else { b.rest = true; b.r.set(0, b.r.y, 0); }
          }
        }
        this.q.setFromEuler(b.r); this.m4.compose(b.p, this.q, this.one); this.coins.setMatrixAt(k, this.m4);
      });
      this.coins.instanceMatrix.needsUpdate = true;
      if (!alive) this.coinsOn = false;
    }
  }

  dispose() {
    this.group.removeFromParent();
    this.group.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      m.geometry.dispose();
      for (const mat of Array.isArray(m.material) ? m.material : [m.material]) {
        const sm = mat as THREE.MeshStandardMaterial;
        sm.map?.dispose(); sm.alphaMap?.dispose();
        mat.dispose();
      }
    });
  }
}
