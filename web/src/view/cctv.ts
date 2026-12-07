// The security cameras the caravan's TV shows (user s26): a real CCTV camera model at every spot in `CCTV` (on a
// street lamp's pole, a bracket on the truck's corner, the kitchen ceiling), and the TV's overlay: one feed or a 2×2
// split, scan lines, REC, the clock, and motion detection boxes around whatever moves in each feed.
import * as THREE from 'three';
import { CCTV, CCTV_POLE, FLOOR, TRUCK, type Cctv } from '../data/layout';
import { HE } from '../data/strings';
import { redraw, rtlText } from './canvas';

const std = (color: string, o: Partial<THREE.MeshStandardMaterialParameters> = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.5, ...o });

/** A rod from a to b (world space). */
function rod(a: THREE.Vector3, b: THREE.Vector3, r: number, m: THREE.Material) {
  const d = b.clone().sub(a), o = new THREE.Mesh(new THREE.CylinderGeometry(r, r, d.length(), 10), m);
  o.position.copy(a).addScaledVector(d, 0.5);
  o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
  o.castShadow = true; return o;
}

export interface CctvView { group: THREE.Group; place(): void; update(t: number): void }

/** The camera bodies: a white housing with a sun hood, a dark lens with a glint, a red REC light; +z looks at `look`. */
function body(led: THREE.Material) {
  const g = new THREE.Group(), white = std('#eef0f2', { roughness: 0.35 }), dark = std('#1c1f24', { roughness: 0.3 });
  const housing = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.1, 0.26), white); housing.position.z = -0.13; g.add(housing);
  const hood = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.012, 0.3), white); hood.position.set(0, 0.058, -0.11); g.add(hood);
  const bezel = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.03, 18), dark); bezel.rotation.x = Math.PI / 2; bezel.position.z = -0.005; g.add(bezel);
  const glass = new THREE.Mesh(new THREE.CircleGeometry(0.03, 18), std('#2a4a6a', { roughness: 0.05, metalness: 0.6 })); glass.position.z = 0.011; g.add(glass);
  const glint = new THREE.Mesh(new THREE.CircleGeometry(0.008, 8), new THREE.MeshBasicMaterial({ color: '#cfe8ff' })); glint.position.set(0.012, 0.012, 0.012); g.add(glint);
  const l = new THREE.Mesh(new THREE.SphereGeometry(0.008, 8, 6), led); l.position.set(0.038, -0.032, -0.012); g.add(l);
  g.traverse((c) => { if ((c as THREE.Mesh).isMesh) c.castShadow = true; });
  return g;
}

export function cctvView(): CctvView {
  const group = new THREE.Group(), led = new THREE.MeshBasicMaterial({ color: '#ff2a1a' }), arm = std('#3a3a40', { roughness: 0.6 });
  return {
    group,
    /** (Re)builds the cameras where the layout has them now (truck size changes move them). */
    place() {
      for (const c of [...group.children]) { group.remove(c); c.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh && m.geometry) m.geometry.dispose(); }); }
      for (const c of CCTV) {
        const at = new THREE.Vector3(c.at.x, c.at.y, c.at.z), b = body(led);
        b.scale.setScalar(1.4); b.position.copy(at); b.lookAt(c.look.x, c.look.y, c.look.z); b.updateMatrixWorld(); group.add(b);
        const back = new THREE.Vector3(0, 0.05, -0.2).applyMatrix4(b.matrixWorld); // where the arm holds it
        const T = TRUCK;
        const base = c.mount === 'lamp' ? new THREE.Vector3(Math.round(c.at.x), back.y + 0.06, 13.5) // the lamp's pole
          : c.mount === 'ceiling' ? new THREE.Vector3(back.x, FLOOR + T.height, back.z)
          : new THREE.Vector3(CCTV_POLE.x, back.y + 0.06, CCTV_POLE.z); // its own pole
        group.add(rod(base, back, 0.014, arm));
        if (c.mount === 'lamp') { const clamp = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.08, 14), arm); clamp.position.copy(base); group.add(clamp); }
        else if (c.mount === 'pole') {
          const P = CCTV_POLE, pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, P.h, 10), arm); pole.position.set(P.x, P.h / 2, P.z); pole.castShadow = true; group.add(pole);
          const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 0.08, 12), std('#9a9a96')); foot.position.set(P.x, 0.04, P.z); group.add(foot);
          const cap = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 6), arm); cap.position.set(P.x, P.h, P.z); group.add(cap);
          const clamp = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.08, 14), arm); clamp.position.copy(base); group.add(clamp);
        }
        else { const plate = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.02, 0.1), arm); plate.position.copy(base); group.add(plate); }
      }
    },
    update(t) { led.color.set(Math.floor(t * 1.4) % 2 ? '#ff2a1a' : '#4a0a06'); },
  };
}

/** A moving thing a camera sees: its box in the feed (0..1 of the feed, top-left origin) and its tag. */
export interface Blip { x0: number; y0: number; x1: number; y1: number; tag: string; tone: 'crew' | 'cust' | 'gull' | 'bad' }

/** Where a feed sits on the TV (0..1, top-left origin): one full screen, or cam i of the 2×2 split, read right to
 *  left (cam 1 top right). */
export function feedRect(i: number, quad: boolean) {
  if (!quad) return { x: 0, y: 0, w: 1, h: 1 };
  return { x: i % 2 === 0 ? 0.5 : 0, y: i < 2 ? 0 : 0.5, w: 0.5, h: 0.5 };
}

const TONE = { crew: '#45e0ff', cust: '#ffe14a', gull: '#ffffff', bad: '#ff3a2a' } as const;

/** Draws the TV's overlay over the camera feeds: scan lines, a vignette, the camera's name, REC, the clock, motion
 *  boxes with tags, and a red "motion" alarm on any feed where something moves. */
export function drawFeeds(tex: THREE.CanvasTexture, feeds: { cam: number; blips: Blip[] }[], quad: boolean, clock: string, blink: boolean) {
  redraw(tex, (c, W, H) => {
    c.clearRect(0, 0, W, H);
    for (let y = 0; y < H; y += 4) { c.fillStyle = 'rgba(0,0,0,.13)'; c.fillRect(0, y, W, 2); }
    const k = quad ? 0.62 : 1; // text scale
    for (const f of feeds) {
      const r = feedRect(f.cam, quad), x = r.x * W, y = r.y * H, w = r.w * W, h = r.h * H;
      const v = c.createRadialGradient(x + w / 2, y + h / 2, h * 0.3, x + w / 2, y + h / 2, w * 0.62); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,.5)'); c.fillStyle = v; c.fillRect(x, y, w, h);
      // motion boxes: corner brackets + a tag over the head
      for (const b of f.blips) {
        const bx = x + b.x0 * w, by = y + b.y0 * h, bw = (b.x1 - b.x0) * w, bh = (b.y1 - b.y0) * h, col = TONE[b.tone], L = Math.max(6, Math.min(bw, bh) * 0.3);
        c.strokeStyle = col; c.lineWidth = 3 * k + 1;
        c.beginPath();
        for (const [cx, cy, sx, sy] of [[bx, by, 1, 1], [bx + bw, by, -1, 1], [bx, by + bh, 1, -1], [bx + bw, by + bh, -1, -1]]) { c.moveTo(cx + sx * L, cy); c.lineTo(cx, cy); c.lineTo(cx, cy + sy * L); }
        c.stroke();
        c.fillStyle = col + '22'; c.fillRect(bx, by, bw, bh);
        if (b.tag) {
          const fs = Math.round(17 * k + 4); c.font = `800 ${fs}px Fredoka, Arial`; c.direction = 'rtl';
          const tw = c.measureText(b.tag).width + 10, ty = Math.max(y + fs, by - fs * 0.75);
          c.fillStyle = col; c.fillRect(bx + bw / 2 - tw / 2, ty - fs * 0.62, tw, fs * 1.24);
          rtlText(c, b.tag, bx + bw / 2, ty, fs, '#101010', { weight: 800 });
        }
      }
      const moving = f.blips.length > 0;
      if (moving) { c.strokeStyle = blink ? '#ff2a1a' : 'rgba(255,42,26,.45)'; c.lineWidth = 6; c.strokeRect(x + 3, y + 3, w - 6, h - 6); }
      // name + REC (top right), the clock (bottom left), MOTION (top left)
      const fs = Math.round(24 * k);
      if (blink) { c.fillStyle = '#ff2a1a'; c.beginPath(); c.arc(x + w - 22 * k - 6, y + 24 * k + 6, 9 * k + 2, 0, Math.PI * 2); c.fill(); }
      rtlText(c, `${HE.crew.rec} ${f.cam + 1}: ${HE.crew.cams[f.cam]}`, x + w - 46 * k - 10, y + 24 * k + 7, fs, '#ffffff', { weight: 800, align: 'right', stroke: '#000000', fit: w * 0.6 });
      c.direction = 'ltr'; c.textAlign = 'left'; c.font = `700 ${fs}px Fredoka, Arial`; c.lineWidth = 4; c.strokeStyle = '#000'; c.strokeText(clock, x + 14, y + h - 18 * k - 4); c.fillStyle = '#ffffff'; c.fillText(clock, x + 14, y + h - 18 * k - 4);
      if (moving && blink) {
        const t = HE.crew.motion; c.font = `900 ${fs}px Fredoka, Arial`; c.direction = 'rtl';
        const tw = c.measureText(t).width + 18 * k + 8;
        c.fillStyle = '#ff2a1a'; c.fillRect(x + 10, y + 8, tw, fs * 1.4);
        rtlText(c, t, x + 10 + tw / 2, y + 8 + fs * 0.72, fs, '#ffffff', { weight: 900 });
      }
    }
    if (quad) { c.fillStyle = '#050505'; c.fillRect(W / 2 - 3, 0, 6, H); c.fillRect(0, H / 2 - 3, W, 6); }
  });
}

/** Projects a standing thing (feet at p, `h` tall, `w` wide) into a camera: its box in 0..1 of the feed, or null
 *  when it's out of the picture. */
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3();
export function project(cam: THREE.Camera, p: THREE.Vector3, h: number, w: number) {
  _c.copy(p).applyMatrix4(cam.matrixWorldInverse);
  if (_c.z > -0.3) return null; // behind the lens
  _a.set(p.x, p.y, p.z).project(cam); _b.set(p.x, p.y + h, p.z).project(cam);
  const y0 = (1 - _b.y) / 2, y1 = (1 - _a.y) / 2, cx = (_a.x + 1) / 2, half = ((y1 - y0) * w / h) * ((cam as THREE.PerspectiveCamera).aspect ? 1 / (cam as THREE.PerspectiveCamera).aspect : 1) / 2;
  const box = { x0: cx - half, x1: cx + half, y0, y1 };
  if (box.x1 < 0 || box.x0 > 1 || box.y1 < 0 || box.y0 > 1) return null;
  return { x0: Math.max(0, box.x0), x1: Math.min(1, box.x1), y0: Math.max(0, box.y0), y1: Math.min(1, box.y1) };
}

/** Points a TV camera where its CCTV spot looks. */
export function aim(cam: THREE.PerspectiveCamera, c: Cctv) {
  if (cam.fov !== c.fov || cam.far !== c.far) { cam.fov = c.fov; cam.far = c.far; cam.updateProjectionMatrix(); }
  cam.position.set(c.at.x, c.at.y, c.at.z); cam.lookAt(c.look.x, c.look.y, c.look.z); cam.updateMatrixWorld();
}
