// The restroom (upgrade 'toilets', user s24): a closed building on the promenade east of the cab. Inside: 3 stalls
// along the north wall (laminate partitions, doors that customers never close, a porcelain toilet with a tank, a paper
// roll), 3 sinks with a mirror along the south wall, a towel dispenser and a hand dryer by the entrance. Customers
// leave each stall dirtier (MESS_KINDS: pee on the floor, pee on the walls, paper everywhere, poop on the seat, poop on
// the floor with flies, smears on the walls, smears on the door + a stink), all drawn as cartoon messes.
// World coordinates (layout RESTROOM). Plus a customer's pee stream and the poop that's dropping.
import * as THREE from 'three';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import { RESTROOM, SINK, SINKS, STALL, STALLS, WC_AT, stallX } from '../data/layout';
import { HE } from '../data/strings';
import { TOILET } from '../data/tuning';
import type { MessKind } from '../sim/types';
import { canvasTex, redraw, roundRect, rtlText } from './canvas';
import { EM, rbox } from './equip';

const shadows = <T extends THREE.Object3D>(o: T) => { o.traverse((c) => { if ((c as THREE.Mesh).isMesh) c.castShadow = c.receiveShadow = true; }); return o; };
function mulberry(a: number) {
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const box = (w: number, h: number, d: number, m: THREE.Material | THREE.Material[], x: number, y: number, z: number, p: THREE.Object3D) => {
  const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); p.add(shadows(o)); return o;
};

// ------------------------------------------------------------ materials
let M: ReturnType<typeof mats> | null = null;
function mats() {
  // painted concrete blocks outside (pastel), a darker plinth
  const blocks = canvasTex(256, 256, (c, cw, ch) => {
    c.fillStyle = '#9fd8cf'; c.fillRect(0, 0, cw, ch);
    c.fillStyle = 'rgba(40,90,80,.28)';
    for (let r = 0; r < 8; r++) { c.fillRect(0, r * 32, cw, 3); for (let k = 0; k < 4; k++) c.fillRect((k * 64 + (r % 2) * 32) % cw, r * 32, 3, 32); }
    for (let i = 0; i < 300; i++) { c.fillStyle = `rgba(255,255,255,${Math.random() * 0.06})`; c.fillRect(Math.random() * cw, Math.random() * ch, 3, 3); }
  }, [1, 1]);
  // white glossy wall tiles inside (grey grout), a blue border line
  const tiles = canvasTex(256, 256, (c, cw, ch) => {
    c.fillStyle = '#c9cfd3'; c.fillRect(0, 0, cw, ch);
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { c.fillStyle = (x + y) % 5 === 0 ? '#f2f6f8' : '#fbfdfe'; c.fillRect(x * 32 + 2, y * 32 + 2, 28, 28); }
  }, [1, 1]);
  // the floor: small black + white checks
  const floor = canvasTex(256, 256, (c, cw, ch) => {
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { c.fillStyle = (x + y) % 2 ? '#2c3e4a' : '#eef2f2'; c.fillRect(x * 32, y * 32, 32, 32); }
    c.strokeStyle = 'rgba(0,0,0,.12)'; c.lineWidth = 2; for (let i = 0; i <= 8; i++) { c.beginPath(); c.moveTo(i * 32, 0); c.lineTo(i * 32, ch); c.stroke(); c.beginPath(); c.moveTo(0, i * 32); c.lineTo(cw, i * 32); c.stroke(); }
  }, [1, 1]);
  const lam = canvasTex(128, 128, (c, cw, ch) => { c.fillStyle = '#f0b43c'; c.fillRect(0, 0, cw, ch); for (let i = 0; i < 40; i++) { c.fillStyle = `rgba(120,70,0,${Math.random() * 0.05})`; c.fillRect(0, Math.random() * ch, cw, 1); } });
  return {
    blocks, tiles, floor,
    trim: new THREE.MeshStandardMaterial({ color: '#2a6f86', roughness: 0.5 }),
    roof: new THREE.MeshStandardMaterial({ color: '#e8e2d4', roughness: 0.85 }),
    ceiling: new THREE.MeshStandardMaterial({ color: '#f4f4f0', roughness: 0.9, side: THREE.DoubleSide, emissive: '#ffffff', emissiveIntensity: 0.18 }),
    lamp: new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: '#f4fbff', emissiveIntensity: 1.6 }),
    lam: new THREE.MeshStandardMaterial({ map: lam, roughness: 0.4, emissive: '#3a2200', emissiveIntensity: 0.25 }),
    porcelain: new THREE.MeshStandardMaterial({ color: '#fbfbf8', roughness: 0.12, metalness: 0.02, emissive: '#5a5f66', emissiveIntensity: 0.22 }),
    seat: new THREE.MeshStandardMaterial({ color: '#f4f1ea', roughness: 0.3, emissive: '#444', emissiveIntensity: 0.2 }),
    water: new THREE.MeshStandardMaterial({ color: '#9fd6ee', roughness: 0.05, transparent: true, opacity: 0.85, emissive: '#2a6a8a', emissiveIntensity: 0.3 }),
    hole: new THREE.MeshStandardMaterial({ color: '#2a4655', roughness: 0.4 }),
    counter: new THREE.MeshStandardMaterial({ color: '#e7e3dc', roughness: 0.25, emissive: '#3a3a3a', emissiveIntensity: 0.15 }),
    glass: new THREE.MeshStandardMaterial({ color: '#d9eef6', roughness: 0.2, transparent: true, opacity: 0.75, emissive: '#bfe3f2', emissiveIntensity: 0.5 }),
    paper: new THREE.MeshStandardMaterial({ color: '#fffdf6', roughness: 0.95, side: THREE.DoubleSide, emissive: '#666', emissiveIntensity: 0.3 }),
    wetPaper: new THREE.MeshStandardMaterial({ color: '#efe2a2', roughness: 0.5, emissive: '#554a20', emissiveIntensity: 0.25 }),
    pee: new THREE.MeshStandardMaterial({ color: '#f3d12a', roughness: 0.04, metalness: 0.05, transparent: true, opacity: 0.88, emissive: '#7a5d00', emissiveIntensity: 0.55, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }),
    peeRim: new THREE.MeshStandardMaterial({ color: '#d1a815', roughness: 0.2, transparent: true, opacity: 0.85, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
    poop: new THREE.MeshStandardMaterial({ color: '#6e3d1a', roughness: 0.32, emissive: '#2a1206', emissiveIntensity: 0.35 }),
    poopDark: new THREE.MeshStandardMaterial({ color: '#4a2610', roughness: 0.4, emissive: '#1a0a02', emissiveIntensity: 0.3, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }),
    shine: new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.55 }),
    fly: new THREE.MeshStandardMaterial({ color: '#15171a', roughness: 0.3, metalness: 0.4 }),
    wing: new THREE.MeshBasicMaterial({ color: '#d8ecff', transparent: true, opacity: 0.55, side: THREE.DoubleSide }),
    stream: new THREE.MeshStandardMaterial({ color: '#f6d62c', roughness: 0.1, transparent: true, opacity: 0.85, emissive: '#8a6a00', emissiveIntensity: 0.7 }),
    tap: new THREE.MeshStandardMaterial({ color: '#cfeeff', roughness: 0.05, transparent: true, opacity: 0.7, emissive: '#6ab8e0', emissiveIntensity: 0.4 }),
  };
}
const MAT = () => (M ??= mats());
/** A material with a canvas texture repeated per metre of a w × h face. */
const tiled = (tex: THREE.Texture, w: number, h: number, o: Partial<THREE.MeshStandardMaterialParameters> = {}) => {
  const t = tex.clone(); t.needsUpdate = true; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(w, h);
  return new THREE.MeshStandardMaterial({ map: t, roughness: 0.5, ...o });
};

// ------------------------------------------------------------ canvas art
/** The WC pictogram (a man + a woman, drawn with shapes, not glyphs) over "שירותים". */
function drawSign(c: CanvasRenderingContext2D, cw: number, ch: number) {
  roundRect(c, 6, 6, cw - 12, ch - 12, 34); c.fillStyle = '#ffffff'; c.fill(); c.lineWidth = 10; c.strokeStyle = '#1f5f9e'; c.stroke();
  const fig = (x: number, dress: boolean, col: string) => {
    c.fillStyle = col;
    c.beginPath(); c.arc(x, 62, 20, 0, Math.PI * 2); c.fill(); // head
    if (dress) { c.beginPath(); c.moveTo(x - 14, 90); c.lineTo(x + 14, 90); c.lineTo(x + 34, 170); c.lineTo(x - 34, 170); c.closePath(); c.fill(); }
    else { roundRect(c, x - 24, 88, 48, 82, 14); c.fill(); }
    c.fillRect(x - (dress ? 16 : 20), 165, 12, 52); c.fillRect(x + (dress ? 4 : 8), 165, 12, 52); // legs
  };
  fig(cw / 2 - 70, false, '#2f86d8');
  fig(cw / 2 + 70, true, '#e2508a');
  c.fillStyle = '#1f5f9e'; c.fillRect(cw / 2 - 4, 40, 8, 180);
  rtlText(c, HE.wc.title, cw / 2, ch - 52, 60, '#1f3a5e', { weight: 900, fit: cw - 60 });
}
/** The latch window: green "free" or red "taken". */
function drawLatch(c: CanvasRenderingContext2D, cw: number, ch: number, busy: boolean) {
  c.clearRect(0, 0, cw, ch);
  roundRect(c, 4, 4, cw - 8, ch - 8, 22); c.fillStyle = '#2b2f36'; c.fill();
  roundRect(c, 14, 14, cw - 28, ch - 28, 16); c.fillStyle = busy ? '#e23a2e' : '#2fbf4a'; c.fill();
  rtlText(c, busy ? HE.wc.busy : HE.wc.free, cw / 2, ch / 2 + 4, ch * 0.5, '#ffffff', { weight: 900, fit: cw - 44 });
}
/** Brown smears: thick wobbly strokes with drips, a hand print, a few flicks (transparent background). */
function smearTex(seed: number, hand: boolean) {
  const rnd = mulberry(seed * 31 + 7);
  return canvasTex(256, 256, (c, cw, ch) => {
    c.clearRect(0, 0, cw, ch);
    c.lineCap = 'round'; c.lineJoin = 'round';
    const strokes = 2 + Math.floor(rnd() * 2);
    for (let s = 0; s < strokes; s++) {
      let x = 30 + rnd() * 160, y = 40 + rnd() * 120;
      const w = 18 + rnd() * 16;
      for (const [col, k] of [['#3e1f0a', 1], ['#6e3d1a', 0.72], ['#8a5229', 0.32]] as [string, number][]) {
        c.strokeStyle = col; c.lineWidth = w * k;
        c.beginPath(); c.moveTo(x, y);
        const r2 = mulberry(seed * 7 + s);
        for (let i = 0; i < 4; i++) c.quadraticCurveTo(x + (r2() - 0.3) * 90, y + (r2() - 0.5) * 60, x + 20 + i * 18 + r2() * 20, y + (r2() - 0.5) * 50);
        c.stroke();
      }
      // drips running down
      for (let i = 0; i < 3; i++) {
        const dx = x + rnd() * 70, dl = 25 + rnd() * 60;
        c.strokeStyle = '#5a3014'; c.lineWidth = 5 + rnd() * 5;
        c.beginPath(); c.moveTo(dx, y); c.lineTo(dx + (rnd() - 0.5) * 6, y + dl); c.stroke();
        c.fillStyle = '#5a3014'; c.beginPath(); c.arc(dx, y + dl, 5 + rnd() * 3, 0, Math.PI * 2); c.fill();
      }
      x += 10; y += 10;
    }
    if (hand) {
      const hx = 140 + rnd() * 60, hy = 150 + rnd() * 50;
      c.fillStyle = '#5a3014';
      c.beginPath(); c.ellipse(hx, hy, 26, 30, 0.2, 0, Math.PI * 2); c.fill();
      for (let f = 0; f < 4; f++) { c.beginPath(); c.ellipse(hx - 22 + f * 15, hy - 44 - (f === 1 || f === 2 ? 6 : 0), 6.5, 16, (f - 1.5) * 0.12, 0, Math.PI * 2); c.fill(); }
      c.beginPath(); c.ellipse(hx + 34, hy - 8, 7, 15, -0.9, 0, Math.PI * 2); c.fill(); // thumb
    }
    for (let i = 0; i < 10; i++) { c.fillStyle = rnd() < 0.5 ? '#4a2610' : '#7a4a22'; c.beginPath(); c.arc(rnd() * cw, rnd() * ch, 2 + rnd() * 5, 0, Math.PI * 2); c.fill(); }
  });
}
let stinkTex: THREE.CanvasTexture | null = null;
/** Three wavy green stink lines. */
function stink() {
  stinkTex ??= canvasTex(128, 192, (c, cw, ch) => {
    c.clearRect(0, 0, cw, ch); c.lineCap = 'round';
    for (let i = 0; i < 3; i++) {
      const x0 = 24 + i * 40;
      for (const [col, w] of [['rgba(60,90,20,.55)', 14], ['#9ccf3a', 8]] as [string, number][]) {
        c.strokeStyle = col; c.lineWidth = w; c.beginPath();
        for (let y = ch - 10; y > 12; y -= 4) { const x = x0 + Math.sin(y / 18 + i) * 10; if (y === ch - 10) c.moveTo(x, y); else c.lineTo(x, y); }
        c.stroke();
      }
    }
  });
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: stinkTex, transparent: true, depthWrite: false }));
  sp.scale.set(0.45, 0.68, 1);
  return sp;
}

// ------------------------------------------------------------ mess pieces
/** A flat blob (xz plane), radius r0 with a jagged edge. */
function blob(rnd: () => number, r0: number, jag: number, n = 20) {
  const s = new THREE.Shape();
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * Math.PI * 2, r = r0 * (1 - jag / 2 + rnd() * jag) * (i % 4 === 0 ? 1.15 + rnd() * 0.3 : 1);
    if (i === 0) s.moveTo(Math.cos(a) * r, Math.sin(a) * r); else s.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  const g = new THREE.ShapeGeometry(s); g.rotateX(-Math.PI / 2); return g;
}
/** A puddle of pee: glossy yellow with a darker rim, a shine and droplets around it. */
export function peePuddle(seed: number, r = 0.22) {
  const rnd = mulberry(seed * 17 + 3), g = new THREE.Group(), m = MAT();
  const rim = new THREE.Mesh(blob(rnd, r * 1.08, 0.35), m.peeRim); g.add(rim);
  const top = new THREE.Mesh(blob(rnd, r, 0.35), m.pee); top.position.y = 0.002; g.add(top);
  const sh = new THREE.Mesh(new THREE.CircleGeometry(r * 0.22, 12), m.shine); sh.rotation.x = -Math.PI / 2; sh.scale.set(1.6, 0.5, 1); sh.position.set(-r * 0.3, 0.004, -r * 0.25); g.add(sh);
  for (let i = 0; i < 6; i++) { const a = rnd() * Math.PI * 2, d = r * (1.2 + rnd() * 0.5); const o = new THREE.Mesh(new THREE.CircleGeometry(0.012 + rnd() * 0.02, 10), m.pee); o.rotation.x = -Math.PI / 2; o.position.set(Math.cos(a) * d, 0.002, Math.sin(a) * d); g.add(o); }
  return g;
}
/** A cartoon poop: a coil of three shrinking rings and a curled tip, glossy, with a shine. k = size. */
export function poopCoil(k = 1) {
  const g = new THREE.Group(), m = MAT();
  const rings: [number, number, number][] = [[0.062, 0.03, 0.03], [0.047, 0.026, 0.078], [0.03, 0.022, 0.12]];
  for (const [R, r, y] of rings) { const t = new THREE.Mesh(new THREE.TorusGeometry(R, r, 10, 22), m.poop); t.rotation.x = Math.PI / 2; t.position.y = y; t.scale.z = 1.15; g.add(t); }
  const fill = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.06, 0.1, 16), m.poop); fill.position.y = 0.06; g.add(fill);
  const tip = new THREE.Mesh(new THREE.ConeGeometry(0.026, 0.07, 12), m.poop); tip.position.set(0.008, 0.16, 0); tip.rotation.z = -0.5; g.add(tip);
  const sh = new THREE.Mesh(new THREE.SphereGeometry(0.012, 8, 6), m.shine); sh.position.set(-0.03, 0.1, 0.045); sh.scale.set(1, 1.8, 0.5); g.add(sh);
  g.scale.setScalar(k); shadows(g);
  return g;
}
/** A fly: a black body with two glassy wings (flaps in update). */
function fly() {
  const g = new THREE.Group(), m = MAT();
  const b = new THREE.Mesh(new THREE.SphereGeometry(0.014, 8, 6), m.fly); b.scale.set(1, 0.8, 1.4); g.add(b);
  for (const s of [-1, 1]) { const w = new THREE.Mesh(new THREE.CircleGeometry(0.016, 8), m.wing); w.position.set(s * 0.014, 0.008, -0.004); w.rotation.x = -Math.PI / 2; w.userData.s = s; g.add(w); }
  return g;
}
/** A strip of toilet paper along points (xyz), 0.1 m wide, flat on the ground / hanging. */
function paperStrip(pts: THREE.Vector3[], width = 0.1) {
  const curve = new THREE.CatmullRomCurve3(pts), n = 40, pos: number[] = [], idx: number[] = [];
  for (let i = 0; i <= n; i++) {
    const p = curve.getPoint(i / n), t = curve.getTangent(i / n);
    const side = new THREE.Vector3().crossVectors(t, Math.abs(t.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0)).normalize().multiplyScalar(width / 2);
    pos.push(p.x - side.x, p.y - side.y, p.z - side.z, p.x + side.x, p.y + side.y, p.z + side.z);
    if (i < n) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
  }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(idx); geo.computeVertexNormals();
  return new THREE.Mesh(geo, MAT().paper);
}
/** A crumpled wad of paper (wet = yellowish). */
function wad(rnd: () => number, wet: boolean) {
  const geo = new THREE.IcosahedronGeometry(0.04, 1), p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) { const k = 0.75 + rnd() * 0.5; p.setXYZ(i, p.getX(i) * k, p.getY(i) * k * 0.75, p.getZ(i) * k); }
  geo.computeVertexNormals();
  return shadows(new THREE.Mesh(geo, wet ? MAT().wetPaper : MAT().paper));
}

// ------------------------------------------------------------ a stall's messes (stall-local: x across, z from the back wall to the door, y up)
interface Mess { group: THREE.Group; flies: THREE.Object3D[]; stinks: THREE.Sprite[]; onDoor?: THREE.Object3D }
const SD = STALL.front - STALL.back; // stall depth
const BOWL_Z = WC_AT.bowl(0).z - STALL.back, RIM = 0.42;
function dripTex(seed: number, col: string) {
  const rnd = mulberry(seed * 13 + 1);
  return canvasTex(128, 256, (c, cw, ch) => {
    c.clearRect(0, 0, cw, ch); c.fillStyle = col; c.strokeStyle = col; c.lineCap = 'round';
    for (let i = 0; i < 7; i++) {
      const x = 10 + rnd() * (cw - 20), y = 10 + rnd() * 60, l = 60 + rnd() * 150;
      c.lineWidth = 4 + rnd() * 6; c.beginPath(); c.moveTo(x, y); c.lineTo(x + (rnd() - 0.5) * 8, y + l); c.stroke();
      c.beginPath(); c.arc(x, y + l, c.lineWidth * 0.8, 0, Math.PI * 2); c.fill();
      c.beginPath(); c.ellipse(x, y, 10 + rnd() * 10, 6 + rnd() * 6, 0, 0, Math.PI * 2); c.fill();
    }
  });
}
function wallDecal(tex: THREE.Texture, w: number, h: number, op = 1, glossy = false) {
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: tex, transparent: true, opacity: op, roughness: glossy ? 0.08 : 0.35, emissive: glossy ? '#5a4500' : '#1a0a02', emissiveIntensity: glossy ? 0.4 : 0.35, polygonOffset: true, polygonOffsetFactor: -2, depthWrite: false }));
}
/** One mess in a stall (k = what, seed = its look). `door` = the stall door's leaf (outside smears go on it). */
function buildMess(kind: MessKind, seed: number, door: THREE.Object3D): Mess {
  const rnd = mulberry(seed), g = new THREE.Group(), m = MAT(), flies: THREE.Object3D[] = [], stinks: THREE.Sprite[] = [];
  const W = STALL.w / 2 - STALL.wall;
  let onDoor: THREE.Object3D | undefined;
  const addFlies = (c: THREE.Vector3, n: number, r: number) => { for (let i = 0; i < n; i++) { const f = fly(); f.userData = { c, r: r * (0.6 + rnd() * 0.8), sp: 2.2 + rnd() * 3, ph: rnd() * 6, h: 0.08 + rnd() * 0.14 }; g.add(f); flies.push(f); } };
  switch (kind) {
    case 'pee': { // around the toilet and in front of it, drops on the seat
      const a = peePuddle(seed, 0.2 + rnd() * 0.06); a.position.set((rnd() - 0.5) * 0.25, 0.015, BOWL_Z + 0.32 + rnd() * 0.12); g.add(a);
      const b = peePuddle(seed + 1, 0.1); b.position.set((rnd() < 0.5 ? -1 : 1) * (0.25 + rnd() * 0.1), 0.016, BOWL_Z + 0.05); g.add(b);
      for (let i = 0; i < 6; i++) { const d = new THREE.Mesh(new THREE.SphereGeometry(0.011, 8, 6), m.pee); d.scale.y = 0.35; const a2 = rnd() * Math.PI * 2; d.position.set(Math.cos(a2) * 0.15, RIM + 0.03, BOWL_Z + Math.sin(a2) * 0.17); g.add(d); }
      break;
    }
    case 'splash': { // sprayed up the partitions + a puddle behind the bowl
      const tex = dripTex(seed, 'rgba(232,196,30,.85)');
      for (const s of [-1, 1]) { const o = wallDecal(tex, 0.45, 0.8, 0.9, true); o.rotation.y = -s * Math.PI / 2; o.position.set(s * (W - 0.002), 0.55 + rnd() * 0.2, BOWL_Z + 0.1 + rnd() * 0.3); g.add(o); }
      const back = wallDecal(tex, 0.5, 0.6, 0.85, true); back.position.set((rnd() - 0.5) * 0.3, 0.75, 0.012); g.add(back);
      const p = peePuddle(seed + 3, 0.12); p.position.set(0.18, 0.016, BOWL_Z - 0.08); g.add(p);
      break;
    }
    case 'paper': { // unrolled from the roll down to the floor, across it and out of the door; wads
      const rx = -W + 0.06, ry = 0.72, rz = BOWL_Z + 0.32;
      g.add(paperStrip([new THREE.Vector3(rx + 0.05, ry - 0.06, rz), new THREE.Vector3(rx + 0.06, 0.3, rz + 0.04), new THREE.Vector3(rx + 0.12, 0.02, rz + 0.2), new THREE.Vector3((rnd() - 0.5) * 0.3, 0.022, rz + 0.5), new THREE.Vector3(0.05, 0.02, SD - 0.05), new THREE.Vector3(0.2 + rnd() * 0.2, 0.02, SD + 0.45)]));
      for (let i = 0; i < 5; i++) { const w = wad(rnd, i % 2 === 0); w.position.set((rnd() - 0.5) * 0.7, 0.04, BOWL_Z + 0.25 + rnd() * 0.7); g.add(w); }
      const s2 = wad(rnd, true); s2.position.set(0.08, RIM + 0.03, BOWL_Z + 0.05); g.add(s2); // one stuck on the seat
      break;
    }
    case 'poop': { // on the seat's front rim (missed), a smear on the seat
      const p = poopCoil(0.85); p.position.set((rnd() - 0.5) * 0.12, RIM + 0.02, BOWL_Z + 0.15); p.rotation.y = rnd() * 6; g.add(p);
      const sm = new THREE.Mesh(blob(rnd, 0.07, 0.5), m.poopDark); sm.position.set(-0.06, RIM + 0.035, BOWL_Z + 0.1); sm.scale.set(1.5, 1, 0.6); g.add(sm);
      addFlies(new THREE.Vector3(0, RIM + 0.2, BOWL_Z + 0.15), 2, 0.12);
      break;
    }
    case 'floor': { // dropped on the floor in front of the toilet (where they squatted), stepped in, flies
      const p = poopCoil(1.2); p.position.set((rnd() - 0.5) * 0.08, 0.015, WC_AT.squat(0).z - STALL.back - 0.15); p.rotation.y = rnd() * 6; g.add(p);
      const st = new THREE.Mesh(blob(rnd, 0.11, 0.45), m.poopDark); st.position.set(0.15 + rnd() * 0.05, 0.017, BOWL_Z + 0.55); st.scale.set(0.7, 1, 1.6); g.add(st);
      addFlies(new THREE.Vector3(0, 0.3, BOWL_Z + 0.3), 4, 0.18);
      break;
    }
    case 'smear': { // brown streaks + a hand print on the back wall and a partition
      const tex = smearTex(seed, true);
      const back = wallDecal(tex, 0.7, 0.7); back.position.set((rnd() - 0.5) * 0.25, 1.15 + rnd() * 0.2, 0.013); g.add(back);
      const s = rnd() < 0.5 ? -1 : 1, side = wallDecal(smearTex(seed + 9, false), 0.55, 0.55); side.rotation.y = -s * Math.PI / 2; side.position.set(s * (W - 0.003), 0.95, BOWL_Z + 0.45); g.add(side);
      break;
    }
    case 'wall': { // on the outside of the stall door (swings with it), a stink cloud over the stall, flies in front
      const o = wallDecal(smearTex(seed + 5, true), 0.5, 0.5); o.position.set(-STALL.door / 2 + (rnd() - 0.5) * 0.1, 1.0, 0.024); door.add(o); onDoor = o;
      for (let i = 0; i < 3; i++) { const sp = stink(); sp.userData = { x: -0.3 + i * 0.3, z: SD * 0.6, y: 1.9, ph: i / 3 }; g.add(sp); stinks.push(sp); }
      addFlies(new THREE.Vector3(0, 1.3, SD + 0.3), 3, 0.25);
      break;
    }
  }
  return { group: g, flies, stinks, onDoor };
}

// ------------------------------------------------------------ fixtures
/** A porcelain toilet against a back wall (local: the wall at z = 0, facing +z): pedestal, bowl, seat (up or down), tank, chrome handle. */
export function toiletBowl(seatUp = false) {
  const g = new THREE.Group(), m = MAT(), E = EM();
  const prof = [new THREE.Vector2(0.001, 0), new THREE.Vector2(0.11, 0), new THREE.Vector2(0.1, 0.06), new THREE.Vector2(0.09, 0.2), new THREE.Vector2(0.17, 0.34), new THREE.Vector2(0.19, 0.4), new THREE.Vector2(0.185, 0.415), new THREE.Vector2(0.15, 0.41), new THREE.Vector2(0.1, 0.33), new THREE.Vector2(0.001, 0.3)];
  const bowl = new THREE.Mesh(new THREE.LatheGeometry(prof, 28), m.porcelain); bowl.scale.set(1, 1, 1.2); bowl.position.z = BOWL_Z; g.add(bowl);
  const w = new THREE.Mesh(new THREE.CircleGeometry(0.1, 20), m.water); w.rotation.x = -Math.PI / 2; w.scale.set(1, 1.2, 1); w.position.set(0, 0.34, BOWL_Z); g.add(w);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.026, 10, 28), m.seat); ring.rotation.x = Math.PI / 2; ring.scale.set(1, 1.22, 0.45); ring.position.set(0, RIM + 0.01, BOWL_Z); g.add(ring);
  if (seatUp) ring.visible = false;
  const lid = rbox(0.34, 0.4, 0.025, 0.012, m.seat, 0, RIM + 0.02, 0.17, g); lid.rotation.x = -0.18;
  rbox(0.42, 0.34, 0.16, 0.03, m.porcelain, 0, 0.5, 0.08, g); // tank
  rbox(0.44, 0.04, 0.18, 0.015, m.porcelain, 0, 0.84, 0.08, g);
  const h = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.08, 8), E.chrome); h.rotation.z = Math.PI / 2; h.position.set(-0.17, 0.78, 0.17); g.add(h);
  return shadows(g);
}
/** A sink basin with a chrome faucet (local: the wall behind at −z… counter top at y = 0). */
function basin() {
  const g = new THREE.Group(), m = MAT(), E = EM();
  const prof = [new THREE.Vector2(0.001, -0.1), new THREE.Vector2(0.12, -0.09), new THREE.Vector2(0.18, -0.02), new THREE.Vector2(0.2, 0.02), new THREE.Vector2(0.17, 0.025), new THREE.Vector2(0.14, -0.02), new THREE.Vector2(0.001, -0.07)];
  const b = new THREE.Mesh(new THREE.LatheGeometry(prof, 26), m.porcelain); b.scale.set(1.1, 1, 0.8); g.add(b);
  const drain = new THREE.Mesh(new THREE.CircleGeometry(0.02, 12), E.chrome); drain.rotation.x = -Math.PI / 2; drain.position.y = -0.068; g.add(drain);
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 0.18, 12), E.chrome); post.position.set(0, 0.1, 0.2); g.add(post);
  const spout = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.14, 10), E.chrome); spout.rotation.x = Math.PI / 2; spout.position.set(0, 0.18, 0.14); g.add(spout);
  const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.03, 12), E.chrome); knob.position.set(0, 0.205, 0.2); g.add(knob);
  const soap = rbox(0.07, 0.14, 0.07, 0.02, new THREE.MeshStandardMaterial({ color: '#ff8fb8', roughness: 0.3, transparent: true, opacity: 0.9 }), 0.26, 0.02, 0.17, g); void soap;
  // the tap's running water (shown while someone washes)
  const water = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.012, 0.25, 8, 1, true), m.tap); water.position.set(0, 0.04, 0.075); water.visible = false; g.add(water);
  g.userData.water = water;
  return shadows(g);
}

export interface RestroomView {
  group: THREE.Group;
  roofs: THREE.Object3D[]; // hidden while you're inside (third person), so the camera sees in
  solids: THREE.Object3D[]; // the camera stops at them
  /** Each stall's messes and whether someone's in it; which sinks run. */
  set(stalls: { mess: { k: MessKind; s: number }[]; busy: boolean }[], taps: boolean[]): void;
  /** t = seconds (animation), near = the camera is close (the mirror reflects only then). */
  update(t: number, dt: number, near: boolean): void;
}

/** The restroom building (world coordinates). */
export function restroomBuilding(): RestroomView {
  const R = RESTROOM, g = new THREE.Group(), m = MAT(), E = EM(), t = R.wall, H = R.h;
  const solids: THREE.Object3D[] = [], roofs: THREE.Object3D[] = [];
  const W = R.x1 - R.x0, D = R.z1 - R.z0, cx = (R.x0 + R.x1) / 2, cz = (R.z0 + R.z1) / 2;
  const outM = (w: number) => tiled(m.blocks, w / 1.6, H / 1.6, { roughness: 0.85 });
  const inM = (w: number) => tiled(m.tiles, w / 0.8, H / 0.8, { roughness: 0.2, emissive: '#8a9298', emissiveIntensity: 0.25 });
  const plain = new THREE.MeshStandardMaterial({ color: '#dfe7ea', roughness: 0.8 });
  // a wall box: x0..x1 × z0..z1 × y0..y1; out = the outer face's side ('+x' '-x' '+z' '-z')
  const wall = (x0: number, x1: number, z0: number, z1: number, y0: number, y1: number, out: string) => {
    const len = Math.max(x1 - x0, z1 - z0), o = outM(len), i = inM(len);
    const faces = ['+x', '-x', '+y', '-y', '+z', '-z'].map((f) => (f === out ? o : f[1] === 'y' ? plain : f[1] === out[1] ? i : plain));
    const b = box(x1 - x0, y1 - y0, z1 - z0, faces, (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, g); solids.push(b); return b;
  };
  // floor + plinth
  const fl = new THREE.Mesh(new THREE.PlaneGeometry(W - 2 * t, D - 2 * t), tiled(m.floor, (W - 2 * t) / 0.7, (D - 2 * t) / 0.7, { roughness: 0.25, emissive: '#555', emissiveIntensity: 0.18 }));
  fl.rotation.x = -Math.PI / 2; fl.position.set(cx, 0.003, cz); fl.receiveShadow = true; g.add(fl);
  const flm = fl.material as THREE.MeshStandardMaterial; flm.polygonOffset = true; flm.polygonOffsetFactor = -1; flm.polygonOffsetUnits = -1;
  for (const [x0, x1, z0, z1] of [[R.x0 - 0.03, R.x1 + 0.03, R.z0 - 0.03, R.z0], [R.x0 - 0.03, R.x1 + 0.03, R.z1, R.z1 + 0.03], [R.x0 - 0.03, R.x0, R.z0, R.z1], [R.x1, R.x1 + 0.03, R.z0, R.z1]]) box(x1 - x0, 0.14, z1 - z0, m.trim, (x0 + x1) / 2, 0.07, (z0 + z1) / 2, g); // a plinth round the outside
  // walls (the entrance in the south wall)
  const d = R.door;
  wall(R.x0, R.x1, R.z0, R.z0 + t, 0, H, '-z');
  wall(R.x0, R.x0 + t, R.z0, R.z1, 0, H, '-x');
  wall(R.x1 - t, R.x1, R.z0, R.z1, 0, H, '+x');
  wall(R.x0, d.x0, R.z1 - t, R.z1, 0, H, '+z');
  wall(d.x1, R.x1, R.z1 - t, R.z1, 0, H, '+z');
  wall(d.x0, d.x1, R.z1 - t, R.z1, d.h, H, '+z');
  // high frosted windows (north + east), a blue band round the top outside
  for (const x of [R.x0 + 0.9, R.x0 + 2.0, R.x0 + 3.05]) { const w = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.28), m.glass); w.position.set(x, 2.25, R.z0 - 0.003); w.rotation.y = Math.PI; g.add(w); const wi = w.clone(); wi.rotation.y = 0; wi.position.z = R.z0 + t + 0.003; g.add(wi); }
  for (const [x0, x1, z0, z1] of [[R.x0 - 0.02, R.x1 + 0.02, R.z0 - 0.02, R.z0 + 0.02], [R.x0 - 0.02, R.x1 + 0.02, R.z1 - 0.02, R.z1 + 0.02], [R.x0 - 0.02, R.x0 + 0.02, R.z0, R.z1], [R.x1 - 0.02, R.x1 + 0.02, R.z0, R.z1]]) box(x1 - x0, 0.14, z1 - z0, m.trim, (x0 + x1) / 2, H - 0.12, (z0 + z1) / 2, g);
  // the roof: a flat slab with an overhang and a parapet, a vent and a little water tank on top; a ceiling with a light panel
  const roof = new THREE.Group(); g.add(roof); roofs.push(roof);
  box(W + 0.3, 0.12, D + 0.3, m.roof, cx, H + 0.06, cz, roof);
  for (const s of [-1, 1]) { box(W + 0.3, 0.16, 0.06, m.trim, cx, H + 0.2, cz + s * (D / 2 + 0.12), roof); box(0.06, 0.16, D + 0.3, m.trim, cx + s * (W / 2 + 0.12), H + 0.2, cz, roof); }
  const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.5, 18), new THREE.MeshStandardMaterial({ color: '#2b2f36', roughness: 0.5 })); tank.position.set(R.x1 - 0.7, H + 0.37, R.z0 + 0.6); roof.add(shadows(tank));
  box(0.4, 0.3, 0.4, E.steel, R.x0 + 0.6, H + 0.27, R.z0 + 0.5, roof);
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(W - 2 * t, D - 2 * t), m.ceiling); ceil.rotation.x = Math.PI / 2; ceil.position.set(cx, H - 0.005, cz); roof.add(ceil);
  for (const x of [R.x0 + 1.2, R.x0 + 3.3]) box(1.1, 0.03, 0.22, m.lamp, x, H - 0.02, cz, roof);
  const light = new THREE.PointLight('#f2f8ff', 5, 7, 1.4); light.position.set(cx - 0.3, H - 0.25, cz); g.add(light);
  // the entrance: the door propped open outside against the wall, a sign over it, "customers only" beside it
  const leaf = new THREE.Group(); leaf.position.set(d.x1, 0.02, R.z1 + 0.01); leaf.rotation.y = 1.75; g.add(leaf);
  box(d.x1 - d.x0 - 0.04, d.h - 0.04, 0.05, new THREE.MeshStandardMaterial({ color: '#2a6f86', roughness: 0.45 }), -(d.x1 - d.x0) / 2, (d.h - 0.04) / 2, 0, leaf);
  const kick = new THREE.Mesh(new THREE.BoxGeometry(d.x1 - d.x0 - 0.1, 0.2, 0.01), E.chrome); kick.position.set(-(d.x1 - d.x0) / 2, 0.14, 0.03); leaf.add(kick);
  for (const x of [d.x0, d.x1]) box(0.08, d.h + 0.06, t + 0.05, m.trim, x, (d.h + 0.06) / 2, R.z1 - t / 2, g);
  const signT = canvasTex(512, 384, drawSign);
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(0.85, 0.64), new THREE.MeshStandardMaterial({ map: signT, roughness: 0.4, emissive: '#ffffff', emissiveMap: signT, emissiveIntensity: 0.3 }));
  sign.position.set(d.x0 - 0.62, 1.75, R.z1 + 0.012); g.add(sign);
  const onlyT = canvasTex(512, 160, (c, cw, ch) => { roundRect(c, 4, 4, cw - 8, ch - 8, 26); c.fillStyle = '#d8342a'; c.fill(); rtlText(c, HE.wc.staff, cw / 2, ch / 2 + 6, ch * 0.5, '#ffffff', { weight: 900, fit: cw - 50 }); });
  const only = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.19), new THREE.MeshStandardMaterial({ map: onlyT, transparent: true, roughness: 0.4 })); only.position.set((d.x0 + d.x1) / 2, d.h + 0.17, R.z1 + 0.012); g.add(only);
  const mat = new THREE.Mesh(new THREE.BoxGeometry(d.x1 - d.x0, 0.015, 0.55), new THREE.MeshStandardMaterial({ color: '#4a3a2c', roughness: 1 })); mat.position.set((d.x0 + d.x1) / 2, 0.01, R.z1 + 0.35); g.add(mat);

  // stalls: partitions (raised off the floor, chrome feet), fronts around the doors, doors swung out, a toilet, a roll
  const stalls: { door: THREE.Group; latch: THREE.CanvasTexture; group: THREE.Group; pieces: Map<string, Mess>; sig: string; busy: boolean }[] = [];
  const ph = STALL.h - 0.14, py = 0.14 + ph / 2;
  for (const i of STALLS) {
    const x = stallX(i), x0 = x - STALL.w / 2, x1 = x + STALL.w / 2, sw = STALL.wall;
    if (i < STALLS.length - 1 || true) { const p = box(sw, ph, SD, m.lam, x1, py, (STALL.back + STALL.front) / 2, g); solids.push(p); for (const z of [STALL.front - 0.05]) { const f = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.14, 8), E.chrome); f.position.set(x1, 0.07, z); g.add(f); } }
    const side = (STALL.w - STALL.door) / 2;
    for (const s of [-1, 1]) { const f = box(side, ph, sw, m.lam, x + s * (STALL.door / 2 + side / 2), py, STALL.front, g); solids.push(f); }
    box(STALL.w, 0.06, 0.06, E.chrome, x, STALL.h + 0.03, STALL.front, g); // the head rail
    const tb = toiletBowl(); tb.position.set(x, 0.01, STALL.back); g.add(tb);
    const roll = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.1, 18), m.paper); roll.rotation.z = Math.PI / 2; roll.position.set(x0 + sw / 2 + 0.07, 0.72, STALL.back + BOWL_Z + 0.32); g.add(shadows(roll));
    const flushT = canvasTex(256, 96, (c, cw, ch) => { roundRect(c, 4, 4, cw - 8, ch - 8, 18); c.fillStyle = '#fffbe8'; c.fill(); c.lineWidth = 6; c.strokeStyle = '#2a6f86'; c.stroke(); rtlText(c, HE.wc.flush, cw / 2, ch / 2 + 4, ch * 0.36, '#2a6f86', { weight: 800, fit: cw - 30 }); });
    const fs = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.11), new THREE.MeshStandardMaterial({ map: flushT, roughness: 0.5 })); fs.position.set(x, 1.25, STALL.back + 0.004); g.add(fs);
    // the door: hinged on the opening's east side, swings out into the aisle; a latch window, a coat hook
    const door = new THREE.Group(); door.position.set(x + STALL.door / 2, 0.14, STALL.front + 0.02); g.add(door);
    box(STALL.door - 0.02, ph - 0.02, 0.03, m.lam, -STALL.door / 2, ph / 2, 0, door);
    const latch = canvasTex(256, 112, (c, cw, ch) => drawLatch(c, cw, ch, false));
    const lt = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 0.07), new THREE.MeshStandardMaterial({ map: latch, transparent: true, roughness: 0.3, emissive: '#ffffff', emissiveMap: latch, emissiveIntensity: 0.45 })); lt.position.set(-STALL.door + 0.12, 0.92, 0.018); door.add(lt);
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.025, 10, 8), E.chrome); knob.position.set(-STALL.door + 0.07, 0.8, 0.03); door.add(knob);
    shadows(door);
    const grp = new THREE.Group(); grp.position.set(x, 0, STALL.back); g.add(grp);
    stalls.push({ door, latch, group: grp, pieces: new Map(), sig: '', busy: false });
  }
  // the sink counter, basins, the mirror (a real reflection when you're close), "wash your hands"
  const sx0 = R.x0 + t, sx1 = SINKS[SINKS.length - 1] + 0.5;
  box(sx1 - sx0, 0.05, SINK.d, m.counter, (sx0 + sx1) / 2, SINK.h, SINK.front + SINK.d / 2, g);
  box(sx1 - sx0, SINK.h - 0.12, 0.04, m.counter, (sx0 + sx1) / 2, (SINK.h - 0.12) / 2 + 0.1, SINK.front + 0.02, g);
  const taps: THREE.Object3D[] = [];
  for (const sx of SINKS) { const b = basin(); b.rotation.y = Math.PI; b.position.set(sx, SINK.h + 0.025, SINK.front + 0.26); g.add(b); taps.push(b.userData.water as THREE.Object3D); }
  const mw = sx1 - sx0 - 0.3, mh = 0.75, my = SINK.h + 0.3 + mh / 2, mz = R.z1 - t - 0.012;
  const mirror = new Reflector(new THREE.PlaneGeometry(mw, mh), { textureWidth: 768, textureHeight: Math.round(768 * mh / mw), color: 0xb8c4c8, clipBias: 0.003 });
  mirror.position.set((sx0 + sx1) / 2, my, mz); mirror.rotation.y = Math.PI; g.add(mirror);
  const fake = new THREE.Mesh(new THREE.PlaneGeometry(mw, mh), new THREE.MeshStandardMaterial({ color: '#c9d6dc', metalness: 1, roughness: 0.04 })); fake.position.copy(mirror.position); fake.rotation.y = Math.PI; g.add(fake);
  for (const [w, h, x, y] of [[mw + 0.08, 0.04, 0, mh / 2 + 0.02], [mw + 0.08, 0.04, 0, -mh / 2 - 0.02], [0.04, mh, mw / 2 + 0.02, 0], [0.04, mh, -mw / 2 - 0.02, 0]]) box(w, h, 0.03, E.chrome, (sx0 + sx1) / 2 + x, my + y, mz + 0.004, g);
  const washT = canvasTex(512, 120, (c, cw, ch) => { roundRect(c, 4, 4, cw - 8, ch - 8, 22); c.fillStyle = '#2a6f86'; c.fill(); rtlText(c, HE.wc.wash, cw / 2, ch / 2 + 5, ch * 0.46, '#ffffff', { weight: 800, fit: cw - 40 }); });
  const ws = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.16), new THREE.MeshStandardMaterial({ map: washT, roughness: 0.4 })); ws.rotation.y = Math.PI; ws.position.set((sx0 + sx1) / 2, my + mh / 2 + 0.17, mz); g.add(ws);
  // by the entrance: a paper-towel dispenser + a hand dryer on the east wall, a bin
  const towel = rbox(0.3, 0.38, 0.12, 0.03, new THREE.MeshStandardMaterial({ color: '#f4f6f8', roughness: 0.3 }), 0, 0, 0, g); towel.rotation.y = -Math.PI / 2; towel.position.set(R.x1 - t - 0.06, 1.3, -0.6);
  const dryer = rbox(0.26, 0.22, 0.16, 0.05, E.chrome, 0, 0, 0, g); dryer.rotation.y = -Math.PI / 2; dryer.position.set(R.x1 - t - 0.08, 1.1, 0.1);
  const bin = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.15, 0.5, 18), E.steel); bin.position.set(R.x1 - 0.3, 0.26, -1.2); g.add(shadows(bin));

  let mirrorNear = false;
  const view: RestroomView = {
    group: g, roofs, solids,
    set(list, run) {
      list.forEach((st, i) => {
        const v = stalls[i];
        if (!v) return;
        v.busy = st.busy;
        const sig = `${st.mess.map((q) => `${q.k}${q.s}`).join(',')}|${st.busy}`;
        if (sig === v.sig) return;
        v.sig = sig;
        redraw(v.latch, (c, cw, ch) => drawLatch(c, cw, ch, st.busy));
        const keep = new Set<string>();
        for (const q of st.mess.slice(0, TOILET.max)) {
          const key = `${q.k}:${q.s}`;
          keep.add(key);
          if (!v.pieces.has(key)) { const p = buildMess(q.k, q.s, v.door); v.group.add(p.group); v.pieces.set(key, p); }
        }
        for (const [k, p] of v.pieces) if (!keep.has(k)) { v.group.remove(p.group); if (p.onDoor) v.door.remove(p.onDoor); v.pieces.delete(k); }
      });
      taps.forEach((w, k) => { w.visible = !!run[k]; });
    },
    update(tt, dt, near) {
      if (near !== mirrorNear) { mirrorNear = near; mirror.visible = near; fake.visible = !near; }
      stalls.forEach((v, i) => {
        // the doors hang open (nobody closes them); a little swing while someone's in there
        v.door.rotation.y = 1.3 + (v.busy ? Math.sin(tt * 2.3 + i) * 0.06 : 0);
        for (const p of v.pieces.values()) {
          for (const f of p.flies) {
            const u = f.userData as { c: THREE.Vector3; r: number; sp: number; ph: number; h: number };
            const a = tt * u.sp + u.ph;
            f.position.set(u.c.x + Math.cos(a) * u.r, u.c.y + Math.sin(a * 1.7) * u.h, u.c.z + Math.sin(a) * u.r * 0.8);
            f.rotation.y = -a;
            for (const w of f.children) if (w.userData.s) w.rotation.z = w.userData.s * (0.3 + Math.sin(tt * 60) * 0.5);
          }
          for (const s of p.stinks) {
            const u = s.userData as { x: number; z: number; y: number; ph: number }, k = (tt * 0.35 + u.ph) % 1;
            s.position.set(u.x + Math.sin(tt + u.ph * 6) * 0.05, u.y + k * 0.7, u.z);
            s.material.opacity = Math.sin(k * Math.PI) * 0.9;
          }
        }
      });
      for (const w of taps) if (w.visible) w.scale.x = w.scale.z = 1 + Math.sin(tt * 30) * 0.12;
      void dt;
    },
  };
  mirror.visible = false;
  return view;
}

/** One stall for the tablet's picture: a toilet between two partitions, the door open, a roll, a little mess. */
export function stallPic() {
  const g = new THREE.Group(), m = MAT();
  const tb = toiletBowl(); g.add(tb);
  for (const s of [-1, 1]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.04, 1.2, 1.0), m.lam); p.position.set(s * 0.5, 0.75, 0.5); g.add(p); }
  const back = new THREE.Mesh(new THREE.PlaneGeometry(1, 1.5), tiled(m.tiles, 1.2, 1.8, { roughness: 0.2 })); back.position.set(0, 0.75, -0.002); g.add(back);
  const fl = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), tiled(m.floor, 1.4, 1.4)); fl.rotation.x = -Math.PI / 2; fl.position.set(0, 0.002, 0.5); g.add(fl);
  const p = peePuddle(5, 0.16); p.position.set(0.1, 0.01, 0.62); g.add(p);
  const c = poopCoil(0.8); c.position.set(-0.18, 0.005, 0.7); g.add(c);
  return shadows(g);
}

// ------------------------------------------------------------ what a customer is doing right now
/** A pee stream: an arc forward from the hips (local space: +z = forward) to `reach` m ahead, ending at height endY. */
export function peeStream(hip: number, reach: number, endY: number) {
  const g = new THREE.Group(), m = MAT();
  const curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(0, hip, 0.16), new THREE.Vector3(0, hip + 0.1, 0.16 + reach * 0.55), new THREE.Vector3(0, endY, reach));
  g.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 24, 0.017, 8, false), m.stream));
  for (let i = 0; i < 7; i++) { const d = new THREE.Mesh(new THREE.SphereGeometry(0.02, 6, 5), m.stream); d.userData.i = i; g.add(d); }
  const splash = peePuddle(77, 0.05); splash.position.set(0, endY + 0.005, reach); splash.userData.splash = true; g.add(splash);
  g.userData.curve = curve;
  return g;
}
/** Animates a pee stream: droplets run along it, it wobbles (wild = sprays all over the place). */
export function peeStreamTick(g: THREE.Object3D, t: number, wild: boolean) {
  const curve = g.userData.curve as THREE.QuadraticBezierCurve3;
  g.rotation.y = wild ? Math.sin(t * 2.1) * 0.42 + Math.sin(t * 7.3) * 0.12 : Math.sin(t * 5) * 0.08;
  g.rotation.x = wild ? Math.sin(t * 1.4 + 1) * 0.18 : 0;
  for (const d of g.children) if (d.userData.i !== undefined) { const k = (t * 1.7 + d.userData.i / 7) % 1; d.position.copy(curve.getPoint(k)).add(new THREE.Vector3((Math.random() - 0.5) * 0.02, 0, (Math.random() - 0.5) * 0.02)); }
}
/** A poop on its way down + the pile growing under a squatting customer (local: +z = forward; the pile is behind). */
export function poopDrop() {
  const g = new THREE.Group();
  const pile = poopCoil(1); pile.position.set(0, 0.01, -0.15); g.add(pile);
  const piece = new THREE.Mesh(new THREE.CapsuleGeometry(0.025, 0.06, 4, 8), MAT().poop); g.add(piece);
  g.userData = { pile, piece };
  return g;
}
/** k = 0…1 of the squat: the pile grows in a few plops, a piece falls from the butt every ~1.4 s. */
export function poopDropTick(g: THREE.Object3D, k: number, t: number, butt: number) {
  const { pile, piece } = g.userData as { pile: THREE.Object3D; piece: THREE.Object3D };
  const n = Math.min(3, Math.floor(k * 4));
  pile.scale.setScalar(n === 0 ? 0.001 : 0.45 + n * 0.22);
  const f = (t % 1.4) / 1.4;
  piece.visible = k > 0.1 && k < 0.95;
  piece.position.set(0, Math.max(0.03, butt - f * f * butt * 1.2), -0.15);
  piece.rotation.z = f * 3;
}

/** A human poop left on the floor (a customer who couldn't find a clean toilet): a pile, a brown smear, a few flies' worth of specks. */
export function pooSpill(seed: number) {
  const rnd = mulberry(seed * 3 + 11), g = new THREE.Group(), m = MAT();
  const sm = new THREE.Mesh(blob(rnd, 0.14, 0.5), m.poopDark); sm.position.y = 0.002; sm.scale.set(1.3, 1, 0.8); g.add(sm);
  const p = poopCoil(1.15); p.position.set(0.02, 0, 0); p.rotation.y = rnd() * 6; g.add(p);
  for (let i = 0; i < 6; i++) { const d = new THREE.Mesh(new THREE.CircleGeometry(0.012 + rnd() * 0.015, 8), m.poopDark); d.rotation.x = -Math.PI / 2; const a = rnd() * 6.3, r = 0.2 + rnd() * 0.15; d.position.set(Math.cos(a) * r, 0.003, Math.sin(a) * r); g.add(d); }
  return g;
}
/** Brown shoe prints: someone stepped in it and walked off (along +x, towards the restroom's door). */
export function printsSpill(seed: number) {
  const rnd = mulberry(seed * 5 + 2), g = new THREE.Group(), m = MAT();
  const shoe = new THREE.Shape(); shoe.absellipse(0, 0, 0.045, 0.1, 0, Math.PI * 2, false, 0);
  const heel = new THREE.Shape(); heel.absellipse(0, 0, 0.04, 0.045, 0, Math.PI * 2, false, 0);
  for (let i = 0; i < 6; i++) {
    const side = i % 2 ? 1 : -1, x = i * 0.34, fade = 1 - i * 0.14;
    const sole = new THREE.Mesh(new THREE.ShapeGeometry(shoe), m.poopDark); sole.rotation.set(-Math.PI / 2, 0, Math.PI / 2 + (rnd() - 0.5) * 0.2); sole.position.set(x, 0.003, side * 0.09); sole.scale.setScalar(fade * 0.9 + 0.1); g.add(sole);
    const h = new THREE.Mesh(new THREE.ShapeGeometry(heel), m.poopDark); h.rotation.x = -Math.PI / 2; h.position.set(x - 0.15, 0.003, side * 0.09); h.scale.setScalar(fade * 0.9 + 0.1); g.add(h);
  }
  return g;
}
