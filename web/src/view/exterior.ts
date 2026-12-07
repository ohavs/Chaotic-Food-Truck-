// The truck's outside: a rounded cab (extruded side profile with wheel arches, windows, grille, lights, mirrors),
// real-looking wheels, a printed livery on every side (canvas, holes for the hatch and the back door), wheel wells,
// roof cap, AC unit, marquee name sign with bulbs, tail lights, plates, gas bottles.
import * as THREE from 'three';
import { CAB, TRUCK, X } from '../data/layout';
import { cabInside, type CabInside } from './cab';
import { HE } from '../data/strings';
import { canvasTex, FONT, roundRect, rtlText } from './canvas';
import { EM, rbox } from './equip';

const PAINT = '#ff7a3d', PAINT_D = '#e85a22', CREAM = '#fff4df', NAVY = '#20304a', SEA = '#1fb5c9', RED = '#e23b2e', YEL = '#ffd23f';
const std = (color: string, o: Partial<THREE.MeshStandardMaterialParameters> = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.5, ...o });
const shadow = <T extends THREE.Object3D>(o: T) => { o.traverse((c) => { if ((c as THREE.Mesh).isMesh) c.castShadow = c.receiveShadow = true; }); return o; };

// ------------------------------------------------------------------ livery (canvas, metres → pixels)
type Hole = { u0: number; u1: number; y0: number; y1: number };
interface Pen { g: CanvasRenderingContext2D; k: number; H: number; px: (u: number) => number; py: (y: number) => number }

/** A whole side of the box: paint, cream top band, sea wave band, navy foot. `deco` adds the side's own art. */
function livery(len: number, H: number, deco: (p: Pen) => void) {
  const W = 2048, k = W / len, h = Math.round(H * k);
  return canvasTex(W, h, (g) => {
    const p: Pen = { g, k, H, px: (u) => u * k, py: (y) => (H - y) * k };
    const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#ff8c45'); gr.addColorStop(1, PAINT_D);
    g.fillStyle = gr; g.fillRect(0, 0, W, h);
    // top: cream band + red pinstripe
    g.fillStyle = CREAM; g.fillRect(0, 0, W, p.py(H - 0.28));
    g.fillStyle = RED; g.fillRect(0, p.py(H - 0.28), W, 0.05 * k);
    // bottom: sea waves + foam + navy foot
    const wave = (base: number, amp: number, col: string) => {
      g.beginPath(); g.moveTo(0, h);
      for (let x = 0; x <= W; x += 8) g.lineTo(x, p.py(base + Math.sin(x / k * 4.2) * amp + Math.sin(x / k * 1.3) * amp * 0.6));
      g.lineTo(W, h); g.closePath(); g.fillStyle = col; g.fill();
    };
    wave(0.5, 0.05, '#ffffff');
    wave(0.45, 0.05, SEA);
    wave(0.32, 0.03, '#148ea3');
    g.fillStyle = NAVY; g.fillRect(0, p.py(0.14), W, 0.14 * k);
    // subtle panel seams + rivets
    g.strokeStyle = 'rgba(0,0,0,.10)'; g.lineWidth = 3;
    for (let u = 1.2; u < len - 0.3; u += 1.2) { g.beginPath(); g.moveTo(p.px(u), p.py(H - 0.33)); g.lineTo(p.px(u), p.py(0.55)); g.stroke(); }
    deco(p);
  });
}

/** Round badge with a drawn burger. */
function badge(g: CanvasRenderingContext2D, cx: number, cy: number, R: number) {
  g.save();
  g.shadowColor = 'rgba(0,0,0,.25)'; g.shadowBlur = R * 0.08; g.shadowOffsetY = R * 0.04;
  g.beginPath(); g.arc(cx, cy, R, 0, Math.PI * 2); g.fillStyle = YEL; g.fill();
  g.restore();
  g.lineWidth = R * 0.07; g.strokeStyle = NAVY; g.beginPath(); g.arc(cx, cy, R * 0.96, 0, Math.PI * 2); g.stroke();
  g.lineWidth = R * 0.025; g.strokeStyle = '#fff'; g.beginPath(); g.arc(cx, cy, R * 0.84, 0, Math.PI * 2); g.stroke();
  burger(g, cx, cy + R * 0.05, R * 0.6);
  // stars
  g.fillStyle = RED;
  for (const a of [-2.5, -0.64]) star(g, cx + Math.cos(a) * R * 0.72, cy + Math.sin(a) * R * 0.72, R * 0.09);
}
function star(g: CanvasRenderingContext2D, x: number, y: number, r: number) {
  g.beginPath();
  for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * 0.45 : r; g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
  g.closePath(); g.fill();
}
/** A cartoon burger, centred, `s` = half width. */
export function burger(g: CanvasRenderingContext2D, cx: number, cy: number, s: number) {
  const line = (w: number) => { g.lineWidth = w; g.strokeStyle = '#3b2412'; g.lineJoin = 'round'; g.stroke(); };
  // bottom bun
  roundRect(g, cx - s * 0.92, cy + s * 0.34, s * 1.84, s * 0.34, s * 0.16); g.fillStyle = '#f0a84a'; g.fill(); line(s * 0.05);
  // patty
  roundRect(g, cx - s, cy + s * 0.08, s * 2, s * 0.3, s * 0.15); g.fillStyle = '#6b3a1f'; g.fill(); line(s * 0.05);
  // cheese drips
  g.beginPath(); g.moveTo(cx - s * 0.95, cy + s * 0.02);
  for (let i = 0; i <= 6; i++) { const x = cx - s * 0.95 + i * s * 0.316; g.lineTo(x, cy + s * (i % 2 ? 0.28 : 0.06)); }
  g.lineTo(cx + s * 0.95, cy - s * 0.04); g.lineTo(cx - s * 0.95, cy - s * 0.04); g.closePath(); g.fillStyle = '#ffc928'; g.fill(); line(s * 0.04);
  // lettuce
  g.beginPath(); g.moveTo(cx - s * 1.02, cy - s * 0.04);
  for (let i = 0; i <= 10; i++) g.quadraticCurveTo(cx - s * 1.02 + (i - 0.5) * s * 0.204, cy + s * 0.08, cx - s * 1.02 + i * s * 0.204, cy - s * 0.04);
  g.lineTo(cx + s * 1.02, cy - s * 0.14); g.lineTo(cx - s * 1.02, cy - s * 0.14); g.closePath(); g.fillStyle = '#5cc94a'; g.fill(); line(s * 0.04);
  // top bun + sesame
  g.beginPath(); g.moveTo(cx - s * 0.98, cy - s * 0.12);
  g.bezierCurveTo(cx - s * 0.98, cy - s * 0.95, cx + s * 0.98, cy - s * 0.95, cx + s * 0.98, cy - s * 0.12); g.closePath();
  g.fillStyle = '#f2a33c'; g.fill(); line(s * 0.05);
  g.fillStyle = 'rgba(255,255,255,.35)'; g.beginPath(); g.ellipse(cx - s * 0.35, cy - s * 0.55, s * 0.22, s * 0.08, -0.4, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#fff6dc';
  for (const [dx, dy, a] of [[-0.5, -0.35, 0.4], [-0.1, -0.6, -0.2], [0.3, -0.45, 0.6], [0.55, -0.25, -0.5], [0.05, -0.3, 0.1], [-0.3, -0.18, -0.6]]) {
    g.beginPath(); g.ellipse(cx + dx * s, cy + dy * s, s * 0.07, s * 0.035, a, 0, Math.PI * 2); g.fill();
  }
}

/** Big brush-script name with a navy shadow. */
function nameText(g: CanvasRenderingContext2D, text: string, x: number, y: number, size: number, fit?: number) {
  rtlText(g, text, x + size * 0.05, y + size * 0.06, size, NAVY, { weight: 900, fit });
  rtlText(g, text, x, y, size, '#ffffff', { weight: 900, stroke: NAVY, fit });
}
function sticker(g: CanvasRenderingContext2D, text: string, x: number, y: number, size: number, bg: string, fg: string, rot = 0) {
  g.save(); g.translate(x, y); g.rotate(rot);
  g.font = `800 ${size}px ${FONT}`; g.direction = 'rtl';
  const w = g.measureText(text).width + size * 0.9, h = size * 1.5;
  roundRect(g, -w / 2, -h / 2, w, h, h * 0.3); g.fillStyle = bg; g.fill(); g.lineWidth = size * 0.1; g.strokeStyle = '#fff'; g.stroke();
  rtlText(g, text, 0, size * 0.05, size, fg, { weight: 800 });
  g.restore();
}

/** Planes covering a side (local frame: x = u to the viewer's right, y up, facing +z) minus one hole, UVs from the full side. */
function skin(len: number, H: number, tex: THREE.Texture, hole: Hole | null) {
  const grp = new THREE.Group();
  const m = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.42, metalness: 0.05 });
  const rects: [number, number, number, number][] = hole
    ? [[0, len, 0, hole.y0], [0, len, hole.y1, H], [0, hole.u0, hole.y0, hole.y1], [hole.u1, len, hole.y0, hole.y1]]
    : [[0, len, 0, H]];
  for (const [u0, u1, y0, y1] of rects) {
    if (u1 - u0 < 0.001 || y1 - y0 < 0.001) continue;
    const geo = new THREE.PlaneGeometry(u1 - u0, y1 - y0);
    const uv = geo.attributes.uv as THREE.BufferAttribute, pos = geo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i++) {
      const u = (u0 + u1) / 2 + pos.getX(i), y = (y0 + y1) / 2 + pos.getY(i);
      uv.setXY(i, u / len, y / H);
    }
    const p = new THREE.Mesh(geo, m);
    p.position.set((u0 + u1) / 2, (y0 + y1) / 2, 0);
    p.receiveShadow = true;
    grp.add(p);
  }
  return grp;
}

// ------------------------------------------------------------------ wheels
let _tread: THREE.Texture | null = null;
function wheel(r = 0.42, w = 0.3) {
  const E = EM(), grp = new THREE.Group();
  _tread ??= canvasTex(64, 256, (g, cw, ch) => {
    g.fillStyle = '#26282d'; g.fillRect(0, 0, cw, ch);
    g.fillStyle = '#16171a'; for (let y = 0; y < ch; y += 16) { g.fillRect(0, y, cw, 5); }
  }, [1, 6]);
  const tire = new THREE.MeshStandardMaterial({ color: '#ffffff', map: _tread, roughness: 0.92 });
  // tire cross-section revolved around the axle (lathe y axis = axle)
  const ri = r * 0.62, pts: THREE.Vector2[] = [];
  const c = w * 0.18;
  pts.push(new THREE.Vector2(ri, -w / 2));
  for (let i = 0; i <= 6; i++) { const a = -Math.PI / 2 + (i / 6) * Math.PI / 2; pts.push(new THREE.Vector2(r - c + Math.cos(a) * c, -w / 2 + c + Math.sin(a) * c)); }
  for (let i = 0; i <= 6; i++) { const a = (i / 6) * Math.PI / 2; pts.push(new THREE.Vector2(r - c + Math.cos(a) * c, w / 2 - c + Math.sin(a) * c)); }
  pts.push(new THREE.Vector2(ri, w / 2));
  grp.add(new THREE.Mesh(new THREE.LatheGeometry(pts, 32), tire));
  // sidewall + rim: white steel wheel, dark centre, chrome hub, lug nuts
  const disc = (rad: number, m: THREE.Material, y: number, h = 0.02) => { const d = new THREE.Mesh(new THREE.CylinderGeometry(rad, rad, h, 28), m); d.position.y = y; grp.add(d); return d; };
  disc(ri + 0.005, std('#1f2024', { roughness: 0.9 }), w / 2 - 0.03, 0.02);
  disc(ri * 0.92, std('#e8eaee', { metalness: 0.6, roughness: 0.3 }), w / 2 - 0.02, 0.03);
  disc(ri * 0.62, std('#5b616a', { metalness: 0.6, roughness: 0.4 }), w / 2 - 0.005, 0.02);
  disc(ri * 0.32, E.chrome, w / 2 + 0.01, 0.04);
  for (let i = 0; i < 6; i++) {
    const a = i * Math.PI / 3, n = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.04, 6), E.chrome);
    n.position.set(Math.cos(a) * ri * 0.45, w / 2 + 0.01, Math.sin(a) * ri * 0.45); grp.add(n);
  }
  disc(ri * 0.9, std('#2a2c31'), -w / 2 + 0.03, 0.02);
  return shadow(grp);
}
/** Wheel at (x, y=r, z), its outer face towards `side` (+1 = +z). */
function placeWheel(parent: THREE.Object3D, x: number, z: number, side: 1 | -1, r = 0.42) {
  const wh = wheel(r);
  wh.rotation.x = side * Math.PI / 2;
  wh.position.set(x, r, z);
  parent.add(wh);
  return wh;
}
/** Dark well + black fender flare around a wheel on a flat side (local frame of the side group). */
function wheelArch(parent: THREE.Object3D, u: number, yc: number, r: number) {
  const well = new THREE.Mesh(new THREE.CircleGeometry(r, 28, 0, Math.PI), std('#141518', { roughness: 1 }));
  well.position.set(u, yc, 0.004); parent.add(well);
  const flare = new THREE.Mesh(new THREE.TorusGeometry(r + 0.02, 0.05, 8, 28, Math.PI), std('#22252b', { roughness: 0.7 }));
  flare.position.set(u, yc, 0.03); flare.scale.z = 1.4; parent.add(shadow(flare));
}

// ------------------------------------------------------------------ builder
export interface Exterior { roof: THREE.Mesh; solids: THREE.Object3D[]; cab: CabInside }

export function buildExterior(g: THREE.Group, F: number): Exterior {
  const T = TRUCK, w = T.wall, H = T.height, E = EM(), hz = T.hatch, solids: THREE.Object3D[] = [];
  const x0 = T.minX - w, x1 = T.maxX + w, z0 = T.minZ - w, z1 = T.maxZ + w, len = x1 - x0, wid = z1 - z0;
  const rearAxle = X(-2.35), r = 0.42;
  const cabX = x1, cabL = 2.3, frontAxle = cabX + 1.5;
  const eps = 0.006;

  // undercarriage: dark chassis between the wheels, side skirts, fuel tank
  const under = std('#2b2e34', { roughness: 0.85 });
  rbox(len + 0.1, F - 0.2, wid - 0.5, 0.02, under, (x0 + x1) / 2, 0.2, 0, g);
  rbox(cabL + 0.2, 0.2, wid - 0.6, 0.02, under, cabX + cabL / 2, 0.22, 0, g);
  for (const s of [-1, 1] as const) {
    const zz = s * (wid / 2 - 0.04);
    const skirt = (a: number, b: number) => { if (b - a > 0.05) rbox(b - a, F - 0.3, 0.06, 0.02, std('#262a31'), (a + b) / 2, 0.3, zz, g); };
    skirt(x0 + 0.05, rearAxle - 0.62); skirt(rearAxle + 0.62, x1 - 0.05);
  }



  // ---------------------------------------------------------- livery skins
  const top = (p: Pen) => {
    // cream band text: "street food · since 2026"
    if (p.px(len) / p.k > 4) rtlText(p.g, HE.truck.band, p.px(len / 2), p.py(H - 0.14), 0.15 * p.k, NAVY, { weight: 800 });
  };
  // south: customers' side, with the hatch hole. Badge west of the hatch, name under it.
  const sHole: Hole = { u0: hz.x0 - x0 - 0.04, u1: hz.x1 - x0 + 0.04, y0: hz.y0 - 0.04, y1: hz.y1 + 0.04 };
  const south = livery(len, H, (p) => {
    top(p);
    const cu = (sHole.u0) / 2;
    badge(p.g, p.px(cu), p.py(1.45), Math.min(0.5, cu - 0.08) * p.k);
    const nu = (sHole.u0 + sHole.u1) / 2;
    nameText(p.g, HE.title, p.px(nu), p.py(0.78), 0.34 * p.k, (sHole.u1 - sHole.u0 + 0.6) * p.k);
    rtlText(p.g, HE.truck.slogan, p.px(nu), p.py(0.54), 0.12 * p.k, CREAM, { weight: 700 });
  });
  const sk = skin(len, H, south, sHole);
  sk.position.set(x0, F, z1 + eps); g.add(sk);
  wheelArch(sk, rearAxle - x0, r - F, 0.55);

  // north: the long blank side → big mural: badge, name, slogan, stickers
  const north = livery(len, H, (p) => {
    top(p);
    const bu = len * 0.26;
    badge(p.g, p.px(bu), p.py(1.35), 0.68 * p.k);
    nameText(p.g, HE.title, p.px(len * 0.62), p.py(1.55), 0.46 * p.k, len * 0.6 * p.k);
    rtlText(p.g, HE.truck.slogan, p.px(len * 0.62), p.py(1.12), 0.15 * p.k, CREAM, { weight: 700 });
    sticker(p.g, HE.truck.sticker1, p.px(len * 0.86), p.py(0.82), 0.1 * p.k, RED, '#fff', -0.08);
    sticker(p.g, HE.truck.sticker2, p.px(len * 0.47), p.py(0.82), 0.09 * p.k, YEL, NAVY, 0.05);
  });
  const nk = skin(len, H, north, null);
  nk.rotation.y = Math.PI; nk.position.set(x1, F, z0 - eps); g.add(nk);
  wheelArch(nk, x1 - rearAxle, r - F, 0.55);

  // west (back): door hole, a joke sticker, tail lights, plate
  const dHole: Hole = { u0: T.door.z0 - z0 - 0.03, u1: T.door.z1 - z0 + 0.03, y0: -0.01, y1: 2.13 };
  const west = livery(wid, H, (p) => {
    top(p);
    const lu = dHole.u0 / 2;
    if (lu > 0.3) badge(p.g, p.px(lu), p.py(1.5), Math.min(0.42, lu - 0.08) * p.k);
    const ru = (dHole.u1 + wid) / 2;
    if (wid - dHole.u1 > 0.3) sticker(p.g, HE.truck.backSticker, p.px(ru), p.py(1.3), 0.075 * p.k, '#ffffff', NAVY, 0.06);
  });
  const wk = skin(wid, H, west, dHole);
  wk.rotation.y = -Math.PI / 2; wk.position.set(x0 - eps, F, z0); g.add(wk);
  // east strip above the cab roof
  const east = livery(wid, H, top);
  const ek = skin(wid, H, east, { u0: z1 - CAB.door.z1, u1: z1 - CAB.door.z0, y0: -0.01, y1: CAB.door.h }); // the doorway into the cab
  ek.rotation.y = Math.PI / 2; ek.position.set(x1 + eps, F, z1); g.add(ek);

  // chrome corner trims + hatch frame
  for (const [cx, cz] of [[x0, z0], [x0, z1], [x1, z0], [x1, z1]]) rbox(0.07, H + 0.02, 0.07, 0.02, E.chrome, cx, F - 0.01, cz, g);
  const fz = z1 + 0.02, fy0 = F + hz.y0, fy1 = F + hz.y1;
  rbox(hz.x1 - hz.x0 + 0.12, 0.06, 0.05, 0.02, E.chrome, (hz.x0 + hz.x1) / 2, fy1, fz, g);
  for (const fx of [hz.x0 - 0.03, hz.x1 + 0.03]) rbox(0.06, fy1 - fy0 + 0.06, 0.05, 0.02, E.chrome, fx, fy0, fz, g);
  // tail lights + reflectors at the back
  const tail = std('#ff2a1a', { emissive: '#c01000', emissiveIntensity: 0.9, roughness: 0.2 });
  const amber = std('#ffb020', { emissive: '#a05a00', emissiveIntensity: 0.8, roughness: 0.2 });
  for (const s of [-1, 1]) {
    rbox(0.05, 0.3, 0.16, 0.02, tail, x0 - 0.02, F + 0.12, s * (wid / 2 - 0.14), g);
    rbox(0.05, 0.1, 0.16, 0.02, amber, x0 - 0.02, F + 0.46, s * (wid / 2 - 0.14), g);
    // side marker lights
    for (const mx of [x0 + 0.3, X(0), x1 - 0.3]) rbox(0.1, 0.05, 0.03, 0.01, amber, mx, F + 0.05, s * (wid / 2 + 0.015), g);
  }
  const plate = plateTex('12-345-67');
  const pl = new THREE.Mesh(new THREE.PlaneGeometry(0.52, 0.12), new THREE.MeshStandardMaterial({ map: plate, roughness: 0.4 }));
  pl.rotation.y = -Math.PI / 2; pl.position.set(x0 - 0.03, F - 0.12, z0 + (dHole.u1 + wid) / 2); g.add(pl);
  // rear bumper
  rbox(0.14, 0.12, wid - 0.1, 0.03, std('#30343b', { metalness: 0.4, roughness: 0.5 }), x0 - 0.1, F - 0.3, 0, g);

  placeWheel(g, rearAxle, z1 - 0.1, 1); placeWheel(g, rearAxle, z0 + 0.1, -1);

  // gas bottles on a rack at the back, north of the door
  const gasZ = (z0 + T.door.z0) / 2;
  if (T.door.z0 - z0 > 0.5) {
    for (const dz of [-0.17, 0.17]) {
      const b = new THREE.Group();
      const bm = std('#f2f2ee', { roughness: 0.35 });
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.62, 20), bm); body.position.y = 0.31; b.add(body);
      const dome = new THREE.Mesh(new THREE.SphereGeometry(0.15, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), bm); dome.position.y = 0.62; b.add(dome);
      const valve = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.1, 10), E.chrome); valve.position.y = 0.8; b.add(valve);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.152, 0.012, 6, 24), std(RED)); ring.rotation.x = Math.PI / 2; ring.position.y = 0.45; b.add(ring);
      b.position.set(x0 - 0.2, 0, gasZ + dz); g.add(shadow(b));
    }
    rbox(0.04, 0.05, 0.62, 0.01, std('#30343b'), x0 - 0.36, 0.45, gasZ, g);
  }

  // ---------------------------------------------------------- roof
  const roof = rbox(len + 0.16, 0.14, wid + 0.16, 0.06, std('#fbfbf8', { roughness: 0.4 }), (x0 + x1) / 2, F + H, 0, g);
  solids.push(roof);
  // AC unit + vents
  const ac = new THREE.Group();
  rbox(1.0, 0.3, 0.75, 0.08, std('#eef0f2', { roughness: 0.35 }), 0, 0, 0, ac);
  const grille = canvasTex(128, 128, (c, cw, ch) => { c.fillStyle = '#9aa2ab'; c.fillRect(0, 0, cw, ch); c.fillStyle = '#5d646d'; for (let y = 6; y < ch; y += 14) c.fillRect(8, y, cw - 16, 6); });
  const gp = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.5), new THREE.MeshStandardMaterial({ map: grille, roughness: 0.6 }));
  gp.rotation.x = -Math.PI / 2; gp.position.y = 0.305; ac.add(gp);
  ac.position.set(X(2.2), F + H + 0.14, -wid / 4); g.add(ac);
  for (const vx of [X(-2.9), X(-1.2)]) {
    const v = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.12, 0.08, 16), E.steel); v.position.set(vx, F + H + 0.22, -wid / 4);
    const vs = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.1, 12), E.steelDark); vs.position.set(vx, F + H + 0.16, -wid / 4);
    g.add(shadow(v), shadow(vs));
  }
  // marquee name sign: framed, printed on both faces, bulbs around the edge
  const sign = new THREE.Group();
  const sw = Math.min(4.4, len * 0.6), sh = 1.0;
  const nameTex = canvasTex(1024, 256, (c, cw, ch) => {
    const gr = c.createLinearGradient(0, 0, 0, ch); gr.addColorStop(0, '#ffe06a'); gr.addColorStop(1, '#ffc21f');
    c.fillStyle = gr; c.fillRect(0, 0, cw, ch);
    burger(c, ch * 0.62, ch * 0.54, ch * 0.32); burger(c, cw - ch * 0.62, ch * 0.54, ch * 0.32);
    const fit = cw - ch * 1.5;
    rtlText(c, HE.title, cw / 2 + 6, ch / 2 + 14, 118, NAVY, { weight: 900, fit });
    rtlText(c, HE.title, cw / 2, ch / 2 + 8, 118, RED, { weight: 900, stroke: '#fff', fit });
  });
  const face = new THREE.MeshStandardMaterial({ map: nameTex, roughness: 0.45, emissive: '#ffffff', emissiveMap: nameTex, emissiveIntensity: 0.12 });
  rbox(sw + 0.2, sh + 0.2, 0.14, 0.06, std(RED, { roughness: 0.35 }), 0, -0.1, 0, sign);
  for (const s of [-1, 1]) {
    const pf = new THREE.Mesh(new THREE.PlaneGeometry(sw, sh), face);
    pf.position.set(0, sh / 2, s * 0.071); if (s < 0) pf.rotation.y = Math.PI; sign.add(pf);
  }
  const bulb = std('#fff6d0', { emissive: '#ffd877', emissiveIntensity: 1.4, roughness: 0.2 });
  const bg = new THREE.SphereGeometry(0.028, 10, 8);
  const per = (sw + 0.1) * 2 + (sh + 0.1) * 2, nB = Math.round(per / 0.22);
  for (let i = 0; i < nB; i++) {
    let d = (i / nB) * per; const hw = (sw + 0.1) / 2, hh = (sh + 0.1);
    let bx: number, by: number;
    if (d < sw + 0.1) { bx = -hw + d; by = -0.05; } else if ((d -= sw + 0.1) < sh + 0.1) { bx = hw; by = -0.05 + d; }
    else if ((d -= sh + 0.1) < sw + 0.1) { bx = hw - d; by = hh - 0.05; } else { d -= sw + 0.1; bx = -hw; by = hh - 0.05 - d; }
    for (const s of [-1, 1]) { const b = new THREE.Mesh(bg, bulb); b.position.set(bx, by, s * 0.08); sign.add(b); }
  }
  for (const s of [-1, 1]) rbox(0.07, 0.42, 0.07, 0.02, E.steelDark, s * sw * 0.38, -0.5, 0, sign);
  sign.position.set(X(-0.6), F + H + 0.55, wid / 5);
  sign.rotation.y = 0; g.add(shadow(sign));

  // ---------------------------------------------------------- cab
  const cab = buildCab(g, cabX, cabL, frontAxle - cabX, wid, solids);
  placeWheel(g, frontAxle, z1 - 0.12, 1); placeWheel(g, frontAxle, z0 + 0.12, -1);
  return { roof, solids, cab };
}

function plateTex(text: string) {
  return canvasTex(512, 118, (c, cw, ch) => {
    roundRect(c, 3, 3, cw - 6, ch - 6, 14); c.fillStyle = '#ffd100'; c.fill(); c.lineWidth = 6; c.strokeStyle = '#111'; c.stroke();
    c.fillStyle = '#1b46a8'; c.fillRect(8, 8, 60, ch - 16);
    c.fillStyle = '#fff'; c.font = `700 28px ${FONT}`; c.textAlign = 'center'; c.fillText('IL', 38, ch / 2 + 30);
    c.fillStyle = '#111'; c.font = `800 78px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(text, cw / 2 + 30, ch / 2 + 4);
  });
}

/** Cab: the side profile (hood, slanted windshield, rounded roof, front wheel arch) as a hollow shell you can walk into
 *  from the kitchen: two side panels with the door windows cut out, the roof, the bonnet / engine block in front of the
 *  dashboard, a see-through windscreen and side glass. The inside (seats, wheel, dashboard): cab.ts. */
function buildCab(g: THREE.Group, cx: number, L: number, axle: number, wid: number, solids: THREE.Object3D[]): CabInside {
  const E = EM(), cab = new THREE.Group();
  cab.position.x = cx; g.add(cab);
  const y0 = 0.42, ar = 0.54, bev = 0.06, D = wid - 0.14 - 2 * bev;
  const half = D / 2 + bev; // outer side face
  const paint = new THREE.MeshStandardMaterial({ color: PAINT, roughness: 0.35, metalness: 0.1 });
  const winPts = (inset: number): [number, number][] => [[0.12 - inset, 1.56 - inset], [1.24 + inset, 1.56 - inset], [0.76 + inset * 0.6, 2.38 + inset], [0.12 - inset, 2.38 + inset]];
  const poly = (pts: [number, number][], holeOf?: [number, number][]) => {
    const sh = new THREE.Shape(); pts.forEach(([x, y], i) => (i ? sh.lineTo(x, y) : sh.moveTo(x, y))); sh.closePath();
    if (holeOf) { const h = new THREE.Path(); [...holeOf].reverse().forEach(([x, y], i) => (i ? h.lineTo(x, y) : h.moveTo(x, y))); h.closePath(); sh.holes.push(h); }
    return sh;
  };
  // side panels: the whole profile minus the door window, a few cm thick, rounded outer edges
  const side = new THREE.Shape();
  side.moveTo(0, y0);
  side.lineTo(axle - ar, y0);
  side.absarc(axle, 0.42, ar, Math.PI, 0, true);
  side.lineTo(L - 0.12, y0);
  side.quadraticCurveTo(L, y0, L, y0 + 0.12);
  side.lineTo(L, 1.12);
  side.quadraticCurveTo(L, 1.3, L - 0.2, 1.34);
  side.lineTo(1.42, 1.46);
  side.lineTo(0.86, 2.4);
  side.quadraticCurveTo(0.74, 2.58, 0.52, 2.58);
  side.lineTo(0, 2.58);
  side.closePath();
  const wh = new THREE.Path(); [...winPts(0)].reverse().forEach(([x, y], i) => (i ? wh.lineTo(x, y) : wh.moveTo(x, y))); wh.closePath();
  side.holes.push(wh);
  const t = 0.05, sb = 0.02;
  const sideGeo = new THREE.ExtrudeGeometry(side, { depth: t - 2 * sb, bevelEnabled: true, bevelThickness: sb, bevelSize: sb, bevelSegments: 2, curveSegments: 18 });
  for (const sd of [-1, 1]) {
    const m = new THREE.Mesh(sideGeo, paint);
    m.position.z = sd > 0 ? half - t + sb : -half + sb;
    cab.add(shadow(m)); solids.push(m);
  }
  // roof: the top of the profile, extruded across
  const rs = new THREE.Shape();
  rs.moveTo(0, 2.52); rs.lineTo(0, 2.58); rs.lineTo(0.52, 2.58); rs.quadraticCurveTo(0.74, 2.58, 0.86, 2.4);
  rs.lineTo(0.8, 2.37); rs.quadraticCurveTo(0.7, 2.52, 0.52, 2.52); rs.closePath();
  const roof = new THREE.Mesh(new THREE.ExtrudeGeometry(rs, { depth: 2 * half - 0.04, bevelEnabled: false, curveSegments: 12 }), paint);
  roof.position.z = -half + 0.02; cab.add(shadow(roof)); solids.push(roof);
  // bonnet + engine block: everything in front of the dashboard
  // (its back starts inside the dashboard: the bevel grows the shape by `bev`, so it stays hidden behind it from inside)
  const dx = CAB.x1 - CAB.x0 - 0.03, nx = dx + 0.1, ns = new THREE.Shape();
  ns.moveTo(nx, 0.42 + Math.sqrt(Math.max(0, ar * ar - (nx - axle) ** 2)));
  ns.absarc(axle, 0.42, ar, Math.PI - Math.acos(Math.min(1, (axle - nx) / ar)), 0, true);
  ns.lineTo(L - 0.12, y0); ns.quadraticCurveTo(L, y0, L, y0 + 0.12); ns.lineTo(L, 1.12); ns.quadraticCurveTo(L, 1.3, L - 0.2, 1.34);
  ns.lineTo(1.48, 1.4); ns.lineTo(nx, 1.2); ns.closePath();
  const nose = new THREE.Mesh(new THREE.ExtrudeGeometry(ns, { depth: D, bevelEnabled: true, bevelThickness: bev, bevelSize: bev, bevelSegments: 4, curveSegments: 18 }), paint);
  nose.position.z = -D / 2; cab.add(shadow(nose)); solids.push(nose);
  // the floor pan under the cab floor
  rbox(dx + 0.04, 0.08, 2 * half - 0.04, 0.02, std('#2b2e34', { roughness: 0.9 }), dx / 2, y0, 0, cab);
  const glass = new THREE.MeshStandardMaterial({ color: '#bfe2f2', metalness: 0.2, roughness: 0.04, transparent: true, opacity: 0.22, envMapIntensity: 1.6, side: THREE.DoubleSide, depthWrite: false });
  const rubber = new THREE.MeshStandardMaterial({ color: '#15171b', roughness: 0.8, side: THREE.DoubleSide });

  // windscreen: see-through glass in a black rubber frame (pillars on the sides), along the slanted segment
  const a = new THREE.Vector2(1.42, 1.46), b = new THREE.Vector2(0.86, 2.4), dir = b.clone().sub(a), segL = dir.length();
  dir.normalize();
  const n = new THREE.Vector2(dir.y, -dir.x); // outward (+x, +y)
  const mid = a.clone().add(b).multiplyScalar(0.5).addScaledVector(n, 0.01);
  const ws = new THREE.Group(); ws.position.set(mid.x, mid.y, 0); ws.rotation.z = Math.atan2(dir.y, dir.x) - Math.PI / 2; cab.add(ws); // local y = along the slant, x = out
  const wg = new THREE.Mesh(new THREE.PlaneGeometry(2 * half - 0.12, segL - 0.06), glass); wg.rotation.y = Math.PI / 2; ws.add(wg); solids.push(wg);
  for (const s of [-1, 1]) { rbox(0.05, segL, 0.07, 0.015, rubber, 0, -segL / 2, s * (half - 0.05), ws); rbox(0.05, 0.05, 2 * half - 0.08, 0.015, rubber, 0, s > 0 ? segL / 2 - 0.05 : -segL / 2, 0, ws); }
  // side windows + door seams + handle + mirror, both sides
  const seam = std('#9a3c14', { roughness: 0.6 });
  for (const sd of [-1, 1]) {
    const zf = sd * (half + 0.003);
    const r = new THREE.Mesh(new THREE.ShapeGeometry(poly(winPts(0.035), winPts(0))), rubber); r.position.z = zf; cab.add(r); // the window's rubber seal
    const gl = new THREE.Mesh(new THREE.ShapeGeometry(poly(winPts(0))), glass); gl.position.z = sd * (half - t / 2); cab.add(gl); solids.push(gl);
    // door outline
    for (const [sx, sy, w, h] of [[0.08, 0.5, 0.02, 1.9], [1.3, 0.98, 0.02, 0.5], [0.08, 0.5, 0.48, 0.02]] as const) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), seam);
      m.position.set(sx + w / 2, sy + h / 2, zf); if (sd < 0) m.rotation.y = Math.PI; cab.add(m);
    }
    rbox(0.16, 0.035, 0.04, 0.015, E.chrome, 0.32, 1.38, zf + sd * 0.02, cab);
    // step under the door
    rbox(0.5, 0.05, 0.22, 0.02, E.steel, 0.35, y0 - 0.06, sd * (half - 0.06), cab);
    // mirror on an arm
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.3, 8), E.black);
    arm.rotation.x = Math.PI / 2; arm.position.set(1.38, 1.62, sd * (half + 0.14)); cab.add(arm);
    rbox(0.08, 0.3, 0.16, 0.04, E.black, 1.36, 1.5, sd * (half + 0.3), cab);
    const mg = new THREE.Mesh(new THREE.PlaneGeometry(0.12, 0.24), new THREE.MeshStandardMaterial({ color: '#cfe6f2', metalness: 1, roughness: 0.05 }));
    mg.rotation.y = -Math.PI / 2; mg.position.set(1.315, 1.65, sd * (half + 0.3)); cab.add(mg);
    // name on the door
    const dn = canvasTex(512, 160, (c, cw, ch) => {
      c.clearRect(0, 0, cw, ch);
      rtlText(c, HE.title, cw / 2 + 4, ch / 2 + 4, 74, NAVY, { weight: 900, fit: cw - 24 });
      rtlText(c, HE.title, cw / 2, ch / 2, 74, '#ffffff', { weight: 900, stroke: NAVY, fit: cw - 24 });
    });
    const dm = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 0.3), new THREE.MeshStandardMaterial({ map: dn, transparent: true, roughness: 0.4 }));
    dm.position.set(0.66, 1.05, zf + sd * 0.002); if (sd < 0) dm.rotation.y = Math.PI; cab.add(dm);
  }
  // front: grille, headlights, indicators, bumper, plate
  const grTex = canvasTex(256, 128, (c, cw, ch) => {
    c.fillStyle = '#1a1c20'; c.fillRect(0, 0, cw, ch);
    for (let y = 10; y < ch - 6; y += 18) { const gr = c.createLinearGradient(0, y, 0, y + 10); gr.addColorStop(0, '#ffffff'); gr.addColorStop(1, '#8a929b'); c.fillStyle = gr; c.fillRect(6, y, cw - 12, 9); }
  });
  rbox(0.06, 0.5, D * 0.5, 0.03, E.chrome, L + 0.02, 0.62, 0, cab);
  const gp = new THREE.Mesh(new THREE.PlaneGeometry(D * 0.46, 0.42), new THREE.MeshStandardMaterial({ map: grTex, metalness: 0.7, roughness: 0.3 }));
  gp.rotation.y = Math.PI / 2; gp.position.set(L + bev + 0.056, 0.87, 0); cab.add(gp);
  const lens = std('#fffbe8', { emissive: '#fff1b0', emissiveIntensity: 1.1, roughness: 0.1 });
  for (const sd of [-1, 1]) {
    const z = sd * (D / 2 - 0.12);
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.06, 24), E.chrome); ring.rotation.z = Math.PI / 2; ring.position.set(L + bev + 0.02, 0.92, z); cab.add(ring);
    const l = new THREE.Mesh(new THREE.SphereGeometry(0.105, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), lens); l.rotation.z = -Math.PI / 2; l.position.set(L + bev + 0.05, 0.92, z); l.scale.y = 0.35; cab.add(l);
    rbox(0.04, 0.07, 0.16, 0.02, std('#ffb020', { emissive: '#a05a00', emissiveIntensity: 0.8 }), L + bev + 0.01, 0.68, z, cab);
  }
  rbox(0.18, 0.18, D + 0.2, 0.06, E.chrome, L + 0.06, 0.38, 0, cab);
  const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.11), new THREE.MeshStandardMaterial({ map: plateTex('12-345-67'), roughness: 0.4 }));
  plate.rotation.y = Math.PI / 2; plate.position.set(L + 0.16, 0.47, 0); cab.add(plate);
  // roof marker lights + wipers + sun visor
  for (const mz of [-0.3, 0, 0.3]) rbox(0.06, 0.04, 0.1, 0.015, std('#ffb020', { emissive: '#a05a00', emissiveIntensity: 0.8 }), 0.62, 2.62, mz, cab);
  for (const wz of [-D * 0.2, D * 0.2]) {
    const wp = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.5, 0.02), E.black);
    wp.position.set(1.32, 1.7, wz); wp.rotation.z = Math.atan2(0.56, 0.94); wp.rotation.x = 0.5 * Math.sign(wz); cab.add(wp);
  }
  rbox(0.3, 0.05, D * 0.9, 0.02, std(PAINT_D), 0.86, 2.42, 0, cab); // sun peak over the windscreen
  const inside = cabInside(); cab.add(inside.group);
  return inside;
}
