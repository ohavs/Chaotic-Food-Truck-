// The two neighbours on the promenade (user s50: "two buildings, a blue one and a pink one, both closed for some
// reason"): open beach stalls now. A surf-rental shack (blue) and an ice-cream kiosk (pink): plank walls, a wide
// serving window with a counter, a striped awning with a scalloped edge, a Hebrew sign on the roof, a lit inside with
// shelves of stock, and their own props (surfboards leaning on the wall / a giant cone on the roof, stools).
// Decor only: nobody works there (yet). Origin = the middle of the floor, the window faces +z.
import * as THREE from 'three';
import { canvasTex, rtlText } from './canvas';

export type KioskKind = 'surf' | 'icecream';
const shadows = <T extends THREE.Object3D>(o: T) => { o.traverse((c) => { if ((c as THREE.Mesh).isMesh) c.castShadow = c.receiveShadow = true; }); return o; };
const box = (w: number, h: number, d: number, m: THREE.Material, x: number, y: number, z: number, p: THREE.Object3D) => {
  const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); p.add(o); return o;
};
/** Painted planks (vertical boards, a darker seam between them, a few knots), tinted with the stall's colour. */
function planks(col: string, w: number, h: number) {
  const base = new THREE.Color(col);
  const t = canvasTex(256, 256, (g, cw, ch) => {
    const n = 8, bw = cw / n;
    for (let i = 0; i < n; i++) {
      const c = base.clone().offsetHSL(0, 0, (((i * 37) % 7) - 3) * 0.012);
      g.fillStyle = `#${c.getHexString()}`; g.fillRect(i * bw, 0, bw, ch);
      g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(i * bw, 0, 2, ch);
      g.fillStyle = 'rgba(255,255,255,.08)'; g.fillRect(i * bw + 3, 0, 2, ch);
    }
    for (let k = 0; k < 6; k++) { g.fillStyle = 'rgba(60,40,20,.12)'; g.beginPath(); g.ellipse((k * 83) % cw, (k * 151) % ch, 4, 7, 0, 0, Math.PI * 2); g.fill(); }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(w / 1.2, h / 1.2);
  return new THREE.MeshStandardMaterial({ map: t, roughness: 0.8 });
}
/** A striped awning sloping out from the header, with a scalloped valance along its front edge. */
function awning(w: number, out: number, drop: number, col: string, p: THREE.Object3D, y: number, z: number) {
  const stripes = canvasTex(256, 64, (g, cw, ch) => { const n = 10; for (let i = 0; i < n; i++) { g.fillStyle = i % 2 ? '#fffaf0' : col; g.fillRect((i * cw) / n, 0, cw / n + 1, ch); } });
  const m = new THREE.MeshStandardMaterial({ map: stripes, roughness: 0.85, side: THREE.DoubleSide });
  const len = Math.hypot(out, drop), a = new THREE.Mesh(new THREE.PlaneGeometry(w, len), m);
  a.position.set(0, y - drop / 2, z + out / 2); a.rotation.x = -Math.PI / 2 + Math.atan2(drop, out); p.add(a);
  const val = canvasTex(256, 48, (g, cw, ch) => {
    const n = 10, sw = cw / n;
    for (let i = 0; i < n; i++) {
      g.fillStyle = i % 2 ? '#fffaf0' : col;
      g.beginPath(); g.moveTo(i * sw, 0); g.lineTo((i + 1) * sw, 0); g.lineTo((i + 1) * sw, ch * 0.45);
      g.quadraticCurveTo((i + 0.5) * sw, ch * 1.15, i * sw, ch * 0.45); g.closePath(); g.fill();
    }
  });
  const v = new THREE.Mesh(new THREE.PlaneGeometry(w, 0.26), new THREE.MeshStandardMaterial({ map: val, transparent: true, alphaTest: 0.4, roughness: 0.85, side: THREE.DoubleSide }));
  v.position.set(0, y - drop - 0.12, z + out + 0.002); p.add(v);
}
/** The sign board on the roof: the stall's name in Hebrew + a drawn picture. */
function signBoard(kind: KioskKind, col: string) {
  const t = canvasTex(1024, 256, (g, cw, ch) => {
    g.fillStyle = '#fffaf0'; g.beginPath(); g.roundRect(8, 8, cw - 16, ch - 16, 40); g.fill();
    g.lineWidth = 14; g.strokeStyle = col; g.stroke();
    // the picture on the left
    const px = 170, py = ch / 2;
    if (kind === 'surf') {
      g.save(); g.translate(px, py); g.rotate(-0.5);
      g.fillStyle = '#ffb703'; g.beginPath(); g.ellipse(0, 0, 34, 98, 0, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#e63946'; g.fillRect(-5, -98, 10, 196); g.restore();
      g.strokeStyle = '#1d7fc1'; g.lineWidth = 12; g.lineCap = 'round';
      for (const dy of [40, 72]) { g.beginPath(); for (let x = 60; x <= 290; x += 10) g.lineTo(x, py + dy + Math.sin(x / 18) * 8); g.stroke(); }
    } else {
      g.fillStyle = '#e8b04a'; g.beginPath(); g.moveTo(px - 46, py - 10); g.lineTo(px + 46, py - 10); g.lineTo(px, py + 100); g.closePath(); g.fill();
      g.strokeStyle = 'rgba(150,90,30,.5)'; g.lineWidth = 4; for (let i = -2; i <= 2; i++) { g.beginPath(); g.moveTo(px + i * 18 - 30, py - 8); g.lineTo(px + i * 18 + 20, py + 60); g.stroke(); }
      for (const [dx, dy, c] of [[-26, -28, '#ff9ad5'], [26, -28, '#fff1c9'], [0, -62, '#8b5a3c']] as const) { g.fillStyle = c; g.beginPath(); g.arc(px + dx, py + dy, 38, 0, Math.PI * 2); g.fill(); }
      g.fillStyle = '#d62828'; g.beginPath(); g.arc(px, py - 104, 13, 0, Math.PI * 2); g.fill();
    }
    rtlText(g, kind === 'surf' ? 'גלישה' : 'גלידה', cw / 2 + 120, ch / 2 + 8, 150, col, { weight: 800, fit: 600, family: 'Rubik Bubbles', stroke: '#ffffff' });
  });
  return new THREE.MeshStandardMaterial({ map: t, roughness: 0.6, emissive: '#ffffff', emissiveMap: t, emissiveIntensity: 0.12 });
}
function surfboard(col: string, stripe: string, len = 1.9) {
  const g = new THREE.Group();
  const b = new THREE.Mesh(new THREE.SphereGeometry(0.5, 24, 12), new THREE.MeshStandardMaterial({ color: col, roughness: 0.35 }));
  b.scale.set(0.27, len / 2 / 0.5 * 0.5, 0.035); b.position.y = len / 2; g.add(b);
  const s = new THREE.Mesh(new THREE.PlaneGeometry(0.04, len * 0.92), new THREE.MeshStandardMaterial({ color: stripe, roughness: 0.4 }));
  s.position.set(0, len / 2, 0.019); g.add(s);
  const fin = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.09, 0.08), new THREE.MeshStandardMaterial({ color: '#222' })); fin.position.set(0, 0.16, -0.05); g.add(fin);
  return shadows(g);
}
function stool(x: number, z: number, seat: string, p: THREE.Object3D) {
  const chrome = new THREE.MeshStandardMaterial({ color: '#c9d0d6', metalness: 0.8, roughness: 0.25 });
  const y = 0.1; // (on the deck)
  const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.04, 0.72, 12), chrome); leg.position.set(x, y + 0.36, z); p.add(leg);
  const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.22, 0.03, 20), chrome); foot.position.set(x, y + 0.015, z); p.add(foot);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.012, 8, 24), chrome); ring.rotation.x = Math.PI / 2; ring.position.set(x, y + 0.3, z); p.add(ring);
  const s = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.17, 0.08, 24), new THREE.MeshStandardMaterial({ color: seat, roughness: 0.45 })); s.position.set(x, y + 0.76, z); p.add(s);
}

export function beachKiosk(kind: KioskKind, col: string, W = 3, D = 2.4, H = 2.5): THREE.Group {
  const g = new THREE.Group(), T = 0.08, cH = 1.0, oTop = 2.05, post = 0.16;
  const wall = planks(col, W, H), inner = new THREE.MeshStandardMaterial({ color: '#fff4e0', roughness: 0.75, emissive: '#ffe9c4', emissiveIntensity: 0.25 });
  const trim = new THREE.MeshStandardMaterial({ color: '#fffaf0', roughness: 0.55 });
  const wood = new THREE.MeshStandardMaterial({ color: '#b98a55', roughness: 0.6 });
  // deck + walls (outside painted planks, inside a warm lit cream)
  box(W + 0.5, 0.1, D + 1.3, wood, 0, 0.05, 0.4, g);
  box(T, H, D, wall, -W / 2 + T / 2, H / 2 + 0.1, 0, g); box(T, H, D, wall, W / 2 - T / 2, H / 2 + 0.1, 0, g);
  box(W, H, T, wall, 0, H / 2 + 0.1, -D / 2 + T / 2, g);
  box(W - 2 * T - 0.02, H - 0.05, 0.01, inner, 0, H / 2 + 0.1, -D / 2 + T + 0.006, g);
  for (const s of [-1, 1]) box(0.01, H - 0.05, D - 2 * T, inner, s * (W / 2 - T - 0.006), H / 2 + 0.1, 0, g);
  // the front: low wall up to the counter, the corner posts, the header over the window
  box(W, cH, T, wall, 0, cH / 2 + 0.1, D / 2 - T / 2, g);
  for (const s of [-1, 1]) box(post, oTop - cH, T, wall, s * (W / 2 - post / 2), (cH + oTop) / 2 + 0.1, D / 2 - T / 2, g);
  box(W, H - oTop, T, wall, 0, (oTop + H) / 2 + 0.1, D / 2 - T / 2, g);
  box(W + 0.06, 0.06, 0.42, trim, 0, cH + 0.13, D / 2 - 0.08, g); // the counter top, sticking out
  for (const s of [-1, 1]) box(0.05, 0.05, 0.3, trim, s * (W / 2 - 0.3), cH + 0.06, D / 2 + 0.05, g); // its brackets
  // trim round the window + the roof (flat, overhanging, a white fascia)
  box(W - 2 * post, 0.05, 0.05, trim, 0, oTop + 0.1, D / 2 + 0.005, g);
  for (const s of [-1, 1]) box(0.05, oTop - cH, 0.05, trim, s * (W / 2 - post), (cH + oTop) / 2 + 0.1, D / 2 + 0.005, g);
  box(W + 0.5, 0.1, D + 0.5, trim, 0, H + 0.15, 0.05, g);
  box(W + 0.4, 0.06, D + 0.4, new THREE.MeshStandardMaterial({ color: '#d8b06a', roughness: 1 }), 0, H + 0.23, 0.05, g);
  // a lamp inside
  const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.08, 18), new THREE.MeshStandardMaterial({ color: '#fff', emissive: '#fff2cc', emissiveIntensity: 1.4 }));
  lamp.position.set(0, H + 0.04, -0.1); g.add(lamp);
  awning(W + 0.3, 0.95, 0.45, col === '#4fb3e8' ? '#1d7fc1' : '#e0559a', g, H + 0.08, D / 2);
  // the sign on the roof
  const sg = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 0.6), signBoard(kind, kind === 'surf' ? '#1d7fc1' : '#d6337f'));
  sg.position.set(0, H + 0.62, D / 2 - 0.05); g.add(sg);
  box(2.5, 0.68, 0.05, trim, 0, H + 0.62, D / 2 - 0.09, g);
  for (const s of [-1, 1]) box(0.06, 0.5, 0.06, trim, s * 1.0, H + 0.3, D / 2 - 0.12, g);
  // shelves on the back wall + stock on them
  const shelfM = new THREE.MeshStandardMaterial({ color: '#c79a64', roughness: 0.6 });
  for (const y of [1.25, 1.65]) box(W - 0.4, 0.035, 0.3, shelfM, 0, y, -D / 2 + 0.24, g);
  const pal = kind === 'surf' ? ['#ffb703', '#e63946', '#2a9d8f', '#264653', '#f4a261'] : ['#ff9ad5', '#fff1c9', '#8b5a3c', '#a8e6cf', '#ffd166'];
  for (const [y, n] of [[1.27, 7], [1.67, 6]] as const) for (let i = 0; i < n; i++) {
    const c = pal[(i + n) % pal.length], x = -W / 2 + 0.45 + i * ((W - 0.9) / (n - 1));
    if (kind === 'surf') { // folded towels / boxes of wax / caps
      const o = i % 3 === 2 ? new THREE.Mesh(new THREE.SphereGeometry(0.09, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: c, roughness: 0.6 })) : new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.1 + (i % 2) * 0.06, 0.18), new THREE.MeshStandardMaterial({ color: c, roughness: 0.8 }));
      o.position.set(x, y + (o.geometry.type === 'BoxGeometry' ? 0.06 : 0), -D / 2 + 0.25); g.add(o);
    } else { // jars of cones / sprinkles / syrup bottles
      const o = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.2, 14), new THREE.MeshStandardMaterial({ color: c, roughness: 0.25, transparent: true, opacity: 0.85 }));
      o.position.set(x, y + 0.12, -D / 2 + 0.25); g.add(o);
    }
  }
  if (kind === 'surf') {
    // boards leaning on the wall outside (beside the window) + one hanging inside
    const boards: [string, string][] = [['#ffb703', '#e63946'], ['#2a9d8f', '#fffaf0'], ['#e76f51', '#264653'], ['#8ecae6', '#ffb703']];
    boards.forEach(([c, s], i) => { // face out to the promenade, tops resting on the side wall
      const b = surfboard(c, s, 1.8 + (i % 2) * 0.25);
      b.position.set(W / 2 + 0.5, 0.1, D / 2 - 0.15 - i * 0.36); b.rotation.set(-0.05, -0.35, 0.24); g.add(b);
    });
    const ins = surfboard('#ffd166', '#1d7fc1', 1.7); ins.rotation.set(Math.PI / 2, 0, Math.PI / 2); ins.position.set(0.85, 2.05, -D / 2 + 0.2); g.add(ins);
  } else {
    // a display freezer behind the counter: tubs of ice cream under a sloped glass
    const fz = new THREE.MeshStandardMaterial({ color: '#f4f6f8', roughness: 0.4 });
    box(W - 0.6, 1.1, 0.5, fz, 0, 0.65, D / 2 - 0.55, g);
    const flavours = ['#ff9ad5', '#fff1c9', '#8b5a3c', '#a8e6cf', '#ffd166', '#c77dff', '#ff6b6b', '#e9f5db'];
    flavours.forEach((c, i) => {
      const t = new THREE.Mesh(new THREE.SphereGeometry(0.12, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: c, roughness: 0.7 }));
      t.scale.y = 0.5; t.position.set(-W / 2 + 0.55 + (i % 4) * 0.62, 1.2, D / 2 - 0.68 + Math.floor(i / 4) * 0.22); g.add(t);
    });
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(W - 0.6, 0.4), new THREE.MeshStandardMaterial({ color: '#d6ecf7', transparent: true, opacity: 0.25, roughness: 0.05 }));
    glass.position.set(0, 1.32, D / 2 - 0.45); glass.rotation.x = -0.5; g.add(glass);
    // the giant cone on the roof
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.32, 1.0, 20), new THREE.MeshStandardMaterial({ color: '#e8b04a', roughness: 0.7 }));
    cone.rotation.x = Math.PI; cone.position.set(-W / 2 + 0.45, H + 0.85, -0.3); g.add(cone);
    for (const [dx, dy, c] of [[-0.12, 0, '#ff9ad5'], [0.12, 0, '#fff1c9'], [0, 0.26, '#8b5a3c']] as const) {
      const s = new THREE.Mesh(new THREE.SphereGeometry(0.24, 18, 12), new THREE.MeshStandardMaterial({ color: c, roughness: 0.6 }));
      s.position.set(-W / 2 + 0.45 + dx, H + 1.45 + dy, -0.3); g.add(s);
    }
    const cherry = new THREE.Mesh(new THREE.SphereGeometry(0.08, 12, 8), new THREE.MeshStandardMaterial({ color: '#d62828', roughness: 0.3 }));
    cherry.position.set(-W / 2 + 0.45, H + 1.98, -0.3); g.add(cherry);
    stool(-0.7, D / 2 + 0.55, '#e0559a', g); stool(0.1, D / 2 + 0.55, '#4fb3e8', g); stool(0.9, D / 2 + 0.55, '#e0559a', g);
  }
  return shadows(g);
}
