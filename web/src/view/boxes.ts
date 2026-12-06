// Delivery boxes: a cardboard carton with a printed label on every side (product icon + Hebrew name + quantity),
// branded packing tape across the top, frozen goods in a blue-marked carton. Shared textures per supply.
import * as THREE from 'three';
import { FROZEN, SUPPLIES, type Supply } from '../data/menu';
import { HE } from '../data/strings';
import { canvasTex, FONT, redraw, roundRect, rtlText } from './canvas';
import { rbox } from './equip';
import { productMesh, productThumb } from './thumbs';

export const BOX = { w: 0.5, h: 0.34, d: 0.38 };
const RED = '#d8322a', BLUE = '#1f6fc4', INK = '#2a2420';

let kraft: THREE.MeshStandardMaterial | null = null;
let tape: Record<'red' | 'blue', THREE.MeshStandardMaterial> | null = null;
const labels = new Map<string, THREE.MeshStandardMaterial>();

function kraftMat() {
  return (kraft ??= new THREE.MeshStandardMaterial({
    roughness: 0.9,
    map: canvasTex(256, 256, (g, w, h) => {
      g.fillStyle = '#c69a62'; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 2600; i++) { const v = Math.random(); g.fillStyle = v < 0.5 ? 'rgba(120,80,40,.18)' : 'rgba(240,210,160,.2)'; g.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 3, 1); }
      // faint corrugation lines
      for (let y = 0; y < h; y += 6) { g.fillStyle = 'rgba(90,60,30,.06)'; g.fillRect(0, y, w, 2); }
    }),
  }));
}

function tapeMat(kind: 'red' | 'blue') {
  tape ??= {
    red: new THREE.MeshStandardMaterial({ roughness: 0.35, map: tapeTex(RED) }),
    blue: new THREE.MeshStandardMaterial({ roughness: 0.35, map: tapeTex(BLUE) }),
  };
  return tape[kind];
}
function tapeTex(col: string) {
  return canvasTex(1024, 64, (g, w, h) => {
    g.fillStyle = col; g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(255,255,255,.25)'; g.fillRect(0, 4, w, 3); g.fillRect(0, h - 7, w, 3);
    for (let x = w / 4; x < w; x += w / 2) rtlText(g, HE.title, x, h / 2 + 2, 30, '#fff', { weight: 800, fit: w / 2 - 30 });
  });
}

/** Draws one label: icon on the right (Hebrew reads from the right), name, ×qty, frozen strip. */
function drawLabel(g: CanvasRenderingContext2D, w: number, h: number, s: Supply, icon: HTMLImageElement | null) {
  const sup = SUPPLIES[s], frozen = FROZEN.includes(s), col = frozen ? BLUE : RED;
  const square = Math.abs(w - h) < 2;
  g.clearRect(0, 0, w, h);
  g.save(); g.shadowColor = 'rgba(0,0,0,.25)'; g.shadowBlur = 6; g.shadowOffsetY = 2;
  roundRect(g, 6, 6, w - 12, h - 12, h * 0.08); g.fillStyle = '#fffdf6'; g.fill(); g.restore();
  g.lineWidth = 8; g.strokeStyle = col; roundRect(g, 6, 6, w - 12, h - 12, h * 0.08); g.stroke();
  const name = sup.he.replace(/\s*\(.*\)/, '');
  if (square) {
    // top sticker: big icon, name under it
    const s0 = h * 0.62;
    if (icon?.complete && icon.naturalWidth) g.drawImage(icon, (w - s0) / 2, h * 0.06, s0, s0);
    rtlText(g, name, w / 2, h * 0.76, h * 0.16, INK, { weight: 900, fit: w - 40 });
    if (frozen) frozenStrip(g, w * 0.5, h * 0.9, h * 0.075);
    else qty(g, w / 2, h * 0.9, h * 0.08, sup.qty, col);
    return;
  }
  // side label: icon disc on the right
  const r = h * 0.4, cx = w - 14 - r - h * 0.03, cy = h / 2;
  g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.fillStyle = frozen ? '#e4f0fb' : '#fdecd8'; g.fill();
  if (icon?.complete && icon.naturalWidth) { const s0 = r * 2.25; g.drawImage(icon, cx - s0 / 2, cy - s0 / 2, s0, s0); }
  const tx = (cx - r - 14) / 2 + 10, tw = cx - r - 34;
  rtlText(g, name, tx, h * (frozen ? 0.32 : 0.4), h * 0.3, INK, { weight: 900, fit: tw });
  if (frozen) { qty(g, tx, h * 0.6, h * 0.15, sup.qty, col); frozenStrip(g, tx, h * 0.8, h * 0.11); }
  else qty(g, tx, h * 0.72, h * 0.18, sup.qty, col);
}

/** "×12" — Latin/number run drawn left-to-right on its own. */
function qty(g: CanvasRenderingContext2D, x: number, y: number, size: number, n: number, col: string) {
  g.direction = 'ltr'; g.font = `900 ${size}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillStyle = col; g.fillText(`×${n}`, x, y);
}

/** Blue "frozen" pill with a drawn snowflake. */
function frozenStrip(g: CanvasRenderingContext2D, x: number, y: number, size: number) {
  g.font = `800 ${size}px ${FONT}`; g.direction = 'rtl';
  const tw = g.measureText(HE.truck.frozen).width, pw = tw + size * 2.6, ph = size * 1.6;
  roundRect(g, x - pw / 2, y - ph / 2, pw, ph, ph / 2); g.fillStyle = BLUE; g.fill();
  rtlText(g, HE.truck.frozen, x - size * 0.55, y + size * 0.06, size, '#fff', { weight: 800 });
  // snowflake right of the word
  const sx = x + pw / 2 - size * 0.95, sr = size * 0.5;
  g.strokeStyle = '#fff'; g.lineWidth = Math.max(2, size * 0.12); g.lineCap = 'round';
  for (let i = 0; i < 3; i++) {
    const a = (i * Math.PI) / 3; g.beginPath();
    g.moveTo(sx - Math.cos(a) * sr, y - Math.sin(a) * sr); g.lineTo(sx + Math.cos(a) * sr, y + Math.sin(a) * sr); g.stroke();
  }
}

function labelMat(s: Supply, square: boolean) {
  const key = `${s}:${square ? 'top' : 'side'}`;
  let m = labels.get(key);
  if (m) return m;
  const [w, h] = square ? [256, 256] : [512, 256];
  const icon = new Image();
  const tex = canvasTex(w, h, (g) => drawLabel(g, w, h, s, null));
  icon.onload = () => redraw(tex, (g) => drawLabel(g, w, h, s, icon));
  icon.src = productThumb(s);
  m = new THREE.MeshStandardMaterial({ map: tex, transparent: true, roughness: 0.55, polygonOffset: true, polygonOffsetFactor: -2 });
  labels.set(key, m);
  return m;
}

const inner = () => (innerMat ??= new THREE.MeshStandardMaterial({ color: '#8a6238', roughness: 0.95 }));
let innerMat: THREE.MeshStandardMaterial | null = null;

/** A delivery carton for `s`, bottom-centred at the origin: closed and taped when full, opened (flaps out, the
 *  pieces left showing inside) once units have been taken out. */
export function deliveryBox(s: Supply, n?: number): THREE.Object3D {
  const q = SUPPLIES[s].qty;
  return n === undefined || n >= q ? closedBox(s) : openBox(s, Math.max(0, n), q);
}

/** Pieces shown in an opened box: n of them up to a grid of 12 (more stock = more pieces, proportionally). */
function openBox(s: Supply, n: number, q: number): THREE.Object3D {
  const { w, h, d } = BOX, t = 0.012, k = kraftMat(), g = new THREE.Group();
  // four walls + a floor raised near the top (an insert), so what's left is visible from a standing height
  rbox(w, h, t, 0.004, k, 0, 0, -d / 2 + t / 2, g); rbox(w, h, t, 0.004, k, 0, 0, d / 2 - t / 2, g);
  rbox(t, h, d - 2 * t, 0.004, k, -w / 2 + t / 2, 0, 0, g); rbox(t, h, d - 2 * t, 0.004, k, w / 2 - t / 2, 0, 0, g);
  const floorY = h * 0.55;
  const fl = new THREE.Mesh(new THREE.BoxGeometry(w - 2 * t, 0.01, d - 2 * t), inner()); fl.position.y = floorY; g.add(fl);
  // flaps folded out (long sides hinge on ±z, ends on ±x)
  for (const sz of [-1, 1]) {
    const f = new THREE.Mesh(new THREE.BoxGeometry(w, 0.006, d / 2), k);
    f.geometry.translate(0, 0, sz * d / 4); f.position.set(0, h, sz * d / 2); f.rotation.x = sz * 0.5; g.add(f);
  }
  for (const sx of [-1, 1]) {
    const f = new THREE.Mesh(new THREE.BoxGeometry(w * 0.3, 0.006, d * 0.9), k);
    f.geometry.translate(sx * w * 0.15, 0, 0); f.position.set(sx * w / 2, h, 0); f.rotation.z = -sx * 0.5; g.add(f);
  }
  // side labels stay (the product's print)
  const side = labelMat(s, false), lw = w * 0.92, lh = Math.min(lw / 2, h - 0.1), e = 0.002;
  for (const sz of [-1, 1]) {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(lw, lh), side);
    p.position.set(0, (h - 0.08) / 2, sz * (d / 2 + e * 2)); if (sz < 0) p.rotation.y = Math.PI; g.add(p);
  }
  // what's left: a 4 × 3 grid of pieces, each scaled to fit its cell
  const cells = n <= 0 ? 0 : Math.max(1, Math.round((n / q) * 12)), cw = (w - 0.06) / 4, cd = (d - 0.06) / 3;
  const piece = productMesh(s), bb = new THREE.Box3().setFromObject(piece), sz = bb.getSize(new THREE.Vector3());
  const sc = Math.min(1, (cw * 0.95) / Math.max(sz.x, 1e-3), (cd * 0.95) / Math.max(sz.z, 1e-3), 0.12 / Math.max(sz.y, 1e-3));
  piece.scale.multiplyScalar(sc);
  for (let i = 0; i < cells; i++) {
    const o = i === 0 ? piece : piece.clone();
    o.position.set(-w / 2 + 0.03 + cw * (i % 4 + 0.5), floorY + 0.005 - bb.min.y * sc, -d / 2 + 0.03 + cd * (Math.floor(i / 4) + 0.5));
    o.rotation.y = (i * 1.37) % 0.6 - 0.3;
    g.add(o);
  }
  g.userData.height = h;
  return g;
}

function closedBox(s: Supply): THREE.Object3D {
  const { w, h, d } = BOX, e = 0.002;
  const g = new THREE.Group();
  rbox(w, h, d, 0.018, kraftMat(), 0, 0, 0, g);
  // flap seam + tape over it (along z, wrapping down the ±z faces)
  const tm = tapeMat(FROZEN.includes(s) ? 'blue' : 'red'), tw = 0.06;
  const top = new THREE.Mesh(new THREE.PlaneGeometry(tw, d), tm); top.rotation.x = -Math.PI / 2;
  top.position.set(0, h + e, 0); g.add(top);
  for (const sz of [-1, 1]) {
    const f = new THREE.Mesh(new THREE.PlaneGeometry(tw, 0.08), tm); f.position.set(0, h - 0.04, sz * (d / 2 + e));
    if (sz < 0) f.rotation.y = Math.PI; g.add(f);
  }
  // labels: long sides (±z) under the tape, both ends (±x), and a sticker on top beside the tape
  const side = labelMat(s, false), sq = labelMat(s, true);
  const lw = w * 0.92, lh = Math.min(lw / 2, h - 0.1);
  for (const sz of [-1, 1]) {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(lw, lh), side);
    p.position.set(0, (h - 0.08) / 2, sz * (d / 2 + e * 2)); if (sz < 0) p.rotation.y = Math.PI; g.add(p);
  }
  const ew = d * 0.92, eh = ew / 2;
  for (const sx of [-1, 1]) {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(ew, eh), side);
    p.rotation.y = (sx * Math.PI) / 2; p.position.set(sx * (w / 2 + e), h * 0.5, 0); g.add(p);
  }
  const ts = Math.min(w / 2 - tw / 2 - 0.03, d - 0.06);
  const st = new THREE.Mesh(new THREE.PlaneGeometry(ts, ts), sq);
  st.rotation.x = -Math.PI / 2; st.rotation.z = Math.PI; st.position.set(tw / 2 + 0.01 + ts / 2, h + e * 2, 0); g.add(st);
  g.userData.height = h;
  return g;
}
