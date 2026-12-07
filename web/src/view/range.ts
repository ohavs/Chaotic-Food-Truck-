// The staff meal's shooting range (sim/range.ts): the gun table by the sea wall with the guns laid out on green felt,
// a "מטווח" sign, the gull launcher's big red button on a post, the launcher (a catapult crate) on the sand, and the
// targets: bottles on a plank over two crates, cans on a driftwood log, two cardboard customers on stakes and a
// bullseye on a hay bale. Shown only during the meal; knocked-down targets topple, bullet holes stay on the bullseye.
import * as THREE from 'three';
import { LAUNCHER, LAUNCH_BTN, RANGE_AT, RANGE_GUNS, RANGE_TARGETS } from '../data/layout';
import type { State } from '../sim/types';
import { canvasTex, roundRect, rtlText } from './canvas';
import { rbox } from './equip';
import { pistolMesh, revolverMesh, shotgunMesh, uziMesh } from './guns';

const M = (c: string, o: Partial<THREE.MeshStandardMaterialParameters> = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.75, ...o });
const shadows = <T extends THREE.Object3D>(o: T) => { o.traverse((m) => { if ((m as THREE.Mesh).isMesh) m.castShadow = m.receiveShadow = true; }); return o; };
const GUN_MESH = { pistol: pistolMesh, revolver: revolverMesh, shotgun: shotgunMesh, uzi: uziMesh };

function cylY(r0: number, r1: number, h: number, m: THREE.Material, x: number, y: number, z: number, parent: THREE.Object3D, seg = 16) {
  const o = new THREE.Mesh(new THREE.CylinderGeometry(r1, r0, h, seg), m);
  o.position.set(x, y + h / 2, z); parent.add(o); return o;
}

function sign(text: string, w: number, h: number, bg: string) {
  const tex = canvasTex(512, Math.round(512 * h / w), (c, W, H) => {
    c.fillStyle = '#2b2f3a'; roundRect(c, 0, 0, W, H, 30); c.fill();
    c.fillStyle = bg; roundRect(c, 10, 10, W - 20, H - 20, 24); c.fill();
    rtlText(c, text, W / 2, H / 2 + 6, H * 0.5, '#ffffff', { weight: 900, stroke: '#2b2f3a', fit: W - 50 });
  });
  const g = new THREE.Group();
  for (const back of [false, true]) {
    const b = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.5 }));
    b.position.z = back ? -0.006 : 0.006; if (back) b.rotation.y = Math.PI; g.add(b);
  }
  g.add(new THREE.Mesh(new THREE.BoxGeometry(w + 0.01, h + 0.01, 0.008), M('#2b2f3a')));
  return g;
}

/** A cardboard customer: a round angry cartoon bean painted on a board (front = +z of the texture plane). */
function cutoutTex(seed: number) {
  return canvasTex(256, 512, (c, W, H) => {
    const shirts = ['#3a8fd8', '#e0563a', '#4fb36a', '#b45ad6'], skin = ['#f2c7a5', '#c98d63', '#8a5a3c'][seed % 3];
    c.fillStyle = '#c9a26b'; c.fillRect(0, 0, W, H); // cardboard
    c.fillStyle = shirts[seed % shirts.length]; c.beginPath(); c.ellipse(W / 2, H * 0.62, W * 0.42, H * 0.3, 0, 0, Math.PI * 2); c.fill();
    c.fillStyle = skin; c.beginPath(); c.arc(W / 2, H * 0.24, W * 0.3, 0, Math.PI * 2); c.fill();
    c.strokeStyle = '#222'; c.lineWidth = 6;
    c.beginPath(); c.arc(W / 2, H * 0.24, W * 0.3, 0, Math.PI * 2); c.stroke();
    c.fillStyle = '#fff'; for (const s of [-1, 1]) { c.beginPath(); c.arc(W / 2 + s * 30, H * 0.22, 16, 0, Math.PI * 2); c.fill(); c.stroke(); }
    c.fillStyle = '#222'; for (const s of [-1, 1]) { c.beginPath(); c.arc(W / 2 + s * 30, H * 0.225, 7, 0, Math.PI * 2); c.fill(); }
    c.lineWidth = 8; for (const s of [-1, 1]) { c.beginPath(); c.moveTo(W / 2 + s * 52, H * 0.16); c.lineTo(W / 2 + s * 12, H * 0.185); c.stroke(); } // angry brows
    c.beginPath(); c.arc(W / 2, H * 0.33, 24, Math.PI * 1.15, Math.PI * 1.85); c.stroke(); // frown
    // a target ring on the belly
    for (const [r, col] of [[56, '#ffffff'], [40, '#e0392b'], [24, '#ffffff'], [10, '#e0392b']] as [number, string][]) { c.fillStyle = col; c.beginPath(); c.arc(W / 2, H * 0.62, r, 0, Math.PI * 2); c.fill(); }
    c.strokeStyle = 'rgba(80,50,20,.6)'; c.lineWidth = 10; c.strokeRect(0, 0, W, H);
  });
}

const bullTex = () => canvasTex(512, 512, (c, W) => {
  const rings: [number, string][] = [[1, '#f4f1e8'], [0.82, '#e0392b'], [0.58, '#f4f1e8'], [0.4, '#e0392b'], [0.22, '#f4f1e8'], [0.12, '#e0392b']];
  for (const [r, col] of rings) { c.fillStyle = col; c.beginPath(); c.arc(W / 2, W / 2, (W / 2 - 4) * r, 0, Math.PI * 2); c.fill(); }
  c.strokeStyle = '#2b2f3a'; c.lineWidth = 6; c.beginPath(); c.arc(W / 2, W / 2, W / 2 - 5, 0, Math.PI * 2); c.stroke();
});

function bottle(i: number) {
  const g = new THREE.Group(), glass = M(['#3f8f3a', '#8a4b1c', '#2f6f8a', '#3f8f3a'][i % 4], { roughness: 0.12, metalness: 0.1, transparent: true, opacity: 0.85 });
  cylY(0.045, 0.045, 0.17, glass, 0, -0.19, 0, g, 14);
  cylY(0.045, 0.016, 0.05, glass, 0, -0.02, 0, g, 14);
  cylY(0.016, 0.016, 0.07, glass, 0, 0.03, 0, g, 10);
  const label = new THREE.Mesh(new THREE.CylinderGeometry(0.047, 0.047, 0.06, 14, 1, true), M('#f2e3b5'));
  label.position.y = -0.11; g.add(label);
  return shadows(g);
}
function can(i: number) {
  const g = new THREE.Group(), col = ['#d8342a', '#2f7fd8', '#e8b62a', '#3aa655'][i % 4];
  cylY(0.042, 0.042, 0.13, M(col, { roughness: 0.35, metalness: 0.5 }), 0, -0.065, 0, g, 16);
  cylY(0.04, 0.04, 0.008, M('#c8cdd4', { roughness: 0.25, metalness: 0.9 }), 0, 0.065, 0, g, 16);
  return shadows(g);
}

export class RangeView {
  root = new THREE.Group();
  private targets: { o: THREE.Object3D; base: THREE.Vector3; fall: number; kind: string }[] = [];
  private holes = new THREE.Group();
  private holeN = -1;
  private bullFace = new THREE.Vector3();
  private holeGeo = new THREE.CircleGeometry(0.022, 10);
  private holeMat = new THREE.MeshBasicMaterial({ color: '#1a1410' });

  constructor(rangeSign: string, launchSign: string) {
    const R = this.root, A = RANGE_AT;
    // the gun table: a wooden top on four legs, green felt, the guns on their sides, barrels to the sea
    const wood = M('#9a6a3e', { roughness: 0.85 }), dark = M('#6e4826', { roughness: 0.9 });
    rbox(A.w, 0.06, A.d, 0.015, wood, A.x, A.h - 0.06, A.z, R);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) rbox(0.07, A.h - 0.06, 0.07, 0.01, dark, A.x + sx * (A.w / 2 - 0.08), 0, A.z + sz * (A.d / 2 - 0.08), R);
    const felt = new THREE.Mesh(new THREE.PlaneGeometry(A.w - 0.12, A.d - 0.12), M('#2f6b3c', { roughness: 1 }));
    felt.rotation.x = -Math.PI / 2; felt.position.set(A.x, A.h + 0.001, A.z); R.add(felt);
    RANGE_GUNS.forEach((g, i) => {
      const o = GUN_MESH[g]();
      o.rotation.set(0, 0, Math.PI / 2); // on its side, barrel along +z (toward the targets)
      o.position.set(A.x + (i - 1.5) * 0.45, A.h + 0.03, A.z - 0.05 - (g === 'shotgun' ? 0.2 : 0));
      R.add(o);
    });
    const s = sign(rangeSign, 0.9, 0.34, '#2f6b3c');
    s.position.set(A.x - A.w / 2 - 0.15, 1.5, A.z); R.add(s);
    cylY(0.03, 0.03, 1.35, dark, A.x - A.w / 2 - 0.15, 0, A.z, R);
    // the launcher's button: a post with a yellow box and a big red mushroom button
    const B = LAUNCH_BTN;
    cylY(0.04, 0.04, 0.9, M('#555b63', { metalness: 0.5, roughness: 0.4 }), B.x, 0, B.z, R);
    rbox(0.22, 0.14, 0.22, 0.02, M('#f2c230', { roughness: 0.5 }), B.x, 0.9, B.z, R);
    for (let i = 0; i < 4; i++) { const st = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.141, 0.226), M('#1c1c1c')); st.position.set(B.x - 0.08 + i * 0.055, 0.97, B.z); R.add(st); }
    cylY(0.07, 0.075, 0.05, M('#d01f1f', { roughness: 0.3 }), B.x, 1.04, B.z, R);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.075, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), M('#ff3a2e', { roughness: 0.25 }));
    dome.position.set(B.x, 1.09, B.z); dome.scale.y = 0.6; R.add(dome);
    const ls = sign(launchSign, 0.5, 0.2, '#d01f1f'); ls.position.set(B.x, 1.35, B.z); R.add(ls);
    cylY(0.012, 0.012, 0.2, dark, B.x, 1.14, B.z, R);
    // the launcher on the sand: a crate with a catapult arm and a spring
    const L = LAUNCHER;
    rbox(0.8, 0.5, 0.8, 0.03, M('#b98549', { roughness: 0.85 }), L.x, -0.05, L.z, R);
    const arm = rbox(0.08, 0.06, 0.9, 0.02, M('#555b63', { metalness: 0.6, roughness: 0.4 }), L.x, 0.45, L.z, R);
    arm.rotation.x = -0.5;
    cylY(0.11, 0.13, 0.12, M('#555b63', { metalness: 0.6, roughness: 0.4 }), L.x, 0.62, L.z - 0.35, R); // the cup
    const lsign = sign(launchSign, 0.7, 0.26, '#2b6fd8'); lsign.position.set(L.x, 0.2, L.z - 0.41); lsign.rotation.y = Math.PI; R.add(lsign);
    // target stands
    const T0 = RANGE_TARGETS;
    const bot = T0.filter((t) => t.kind === 'bottle'), cans = T0.filter((t) => t.kind === 'can');
    if (bot.length) { const bx = bot.reduce((a, t) => a + t.x, 0) / bot.length, bz = bot[0].z;
      for (const s2 of [-1, 1]) rbox(0.4, 0.75, 0.4, 0.02, M('#a87b46', { roughness: 0.9 }), bx + s2 * 0.55, -0.05, bz, R);
      rbox(1.6, 0.06, 0.3, 0.01, wood, bx, 0.79, bz, R); }
    if (cans.length) { const cx = cans.reduce((a, t) => a + t.x, 0) / cans.length, cz = cans[0].z;
      const log = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.2, 1.7, 14), M('#8b6a48', { roughness: 1 })); log.rotation.z = Math.PI / 2; log.position.set(cx, 0.48, cz); R.add(shadows(log));
      for (const s2 of [-1, 1]) { const st = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.35, 10), M('#7a5a3a', { roughness: 1 })); st.position.set(cx + s2 * 0.6, 0.12, cz); R.add(shadows(st)); } }
    T0.forEach((t, i) => {
      let o: THREE.Object3D;
      if (t.kind === 'bottle') o = bottle(i);
      else if (t.kind === 'can') o = can(i);
      else if (t.kind === 'cutout') {
        o = new THREE.Group();
        const board = new THREE.Mesh(new THREE.BoxGeometry(t.r * 2, 1.6, 0.02), [M('#c9a26b'), M('#c9a26b'), M('#c9a26b'), M('#c9a26b'), new THREE.MeshStandardMaterial({ map: cutoutTex(i), roughness: 0.9 }), M('#b88f58')]);
        board.position.y = 0.95; board.rotation.y = Math.PI; // the painted face toward the shooters (-z)
        o.add(board);
        const stake = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.4, 0.05), dark); stake.position.set(0, 0.0, 0.03); o.add(stake);
        shadows(o);
      } else {
        o = new THREE.Group();
        rbox(1.3, 1.45, 0.7, 0.06, M('#e0c060', { roughness: 1 }), 0, -1.2, 0.4, o); // the hay bale behind it
        for (const y of [-0.85, -0.2]) { const tw = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.025, 0.72), M('#8a6a2a')); tw.position.set(0, y, 0.4); o.add(tw); }
        const face = new THREE.Mesh(new THREE.CircleGeometry(t.r, 40), new THREE.MeshStandardMaterial({ map: bullTex(), roughness: 0.8 }));
        face.rotation.y = Math.PI; face.position.set(0, 0, 0.0); o.add(face);
        this.bullFace.set(t.x, t.y, t.z - 0.01);
        shadows(o);
      }
      const base = new THREE.Vector3(t.x, t.kind === 'cutout' ? 0 : t.y, t.z);
      o.position.copy(base);
      R.add(o);
      this.targets.push({ o, base, fall: 0, kind: t.kind });
    });
    this.holes.position.set(0, 0, 0);
    R.add(this.holes);
    this.root.visible = false;
  }

  update(S: State, on: boolean, dt: number) {
    this.root.visible = on;
    if (!on) return;
    const down = S.range?.down ?? {};
    this.targets.forEach((t, i) => {
      const isDown = down[i] !== undefined;
      t.fall += ((isDown ? 1 : 0) - t.fall) * Math.min(1, dt * (isDown ? 9 : 4));
      if (t.kind === 'cutout') { t.o.rotation.x = t.fall * 1.45; t.o.position.copy(t.base); } // tips back on its hinge
      else if (t.kind !== 'bull') { // bottles shatter (gone), cans fly back off the log
        t.o.visible = !isDown || (t.kind === 'can' && t.fall < 0.98);
        t.o.position.copy(t.base).add(new THREE.Vector3(0, Math.sin(t.fall * Math.PI) * 0.35, t.fall * 0.8));
        t.o.rotation.x = t.fall * 4;
        if (!isDown && t.fall < 0.02) { t.o.visible = true; t.o.position.copy(t.base); t.o.rotation.x = 0; }
      }
    });
    const holes = S.range?.holes ?? [];
    if (holes.length !== this.holeN || (holes.length && this.holes.children.length !== holes.length)) {
      this.holeN = holes.length;
      this.holes.clear();
      for (const h of holes) { const m = new THREE.Mesh(this.holeGeo, this.holeMat); m.position.set(h.x, h.y, this.bullFace.z - 0.003); m.rotation.y = Math.PI; this.holes.add(m); }
    }
  }
}
