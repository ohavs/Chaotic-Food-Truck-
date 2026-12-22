// Icons for the HTML UI rendered from the real 3D models (no emoji): menu items, ingredients, supplies, held items.
// One small offscreen renderer; every picture is rendered once and cached as a data URL.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { stallPic } from './toilets';
import { caravanPic } from './caravan';
import { FLAVORS, LAYERS, MENU_BY_ID, type Layer, type Supply } from '../data/menu';
import type { Item } from '../sim/types';
import { model, type ModelName } from './assets';
import { itemKey, itemMesh, layerMesh, paperBag, stackMesh } from './items';
import { falafelBall, falafelFryer, pitaDisc, pitaStack, pitaWrapped, shavedTray, shawarmaSpit } from './falafel';
import { EM, cigCarton, cigPack, cuttingBoard, fryBasket, fryHolder, fryer, griddle, ingredientPan, jointMesh, panRail, rbox, softServe, vintageFountain } from './equip';
import { YARD_BUILD, shedBuilding } from './storage';
import { GullView } from './gulls';
import { friesBag, friesHold } from './kits';
import { hasPack, packMesh } from './packs';

const SIZE = 256; // crisp on hi-dpi screens (shown at up to 136 css px)
let R: { r: THREE.WebGLRenderer; scene: THREE.Scene; cam: THREE.PerspectiveCamera } | null = null;
const cache = new Map<string, string>();

function setup() {
  const r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  r.setSize(SIZE, SIZE, false);
  r.setPixelRatio(1);
  r.toneMapping = THREE.ACESFilmicToneMapping;
  r.toneMappingExposure = 1.15;
  r.setClearColor(0x000000, 0);
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight('#ffffff', '#b89a7a', 2.2));
  const key = new THREE.DirectionalLight('#fff4e0', 2.6); key.position.set(2, 4, 3); scene.add(key);
  const rim = new THREE.DirectionalLight('#bfe3ff', 1.2); rim.position.set(-3, 2, -2); scene.add(rim);
  const cam = new THREE.PerspectiveCamera(26, 1, 0.01, 50);
  return { r, scene, cam };
}

/** Renders `build()` framed in a square and returns a PNG data URL (cached by key). */
type Shot = { elev?: number; yaw?: number; zoom?: number };
export function thumb(key: string, build: () => THREE.Object3D, opts: Shot = {}): string {
  const hit = cache.get(key);
  if (hit) return hit;
  const url = shoot(build, opts).toDataURL('image/png');
  cache.set(key, url);
  return url;
}
/** The same picture as a canvas of its own (printed on a pack's window). */
export function picOf(build: () => THREE.Object3D, opts: Shot = {}): HTMLCanvasElement {
  const src = shoot(build, opts), c = document.createElement('canvas');
  c.width = c.height = SIZE; c.getContext('2d')!.drawImage(src, 0, 0);
  return c;
}
function shoot(build: () => THREE.Object3D, opts: Shot): HTMLCanvasElement {
  R ??= setup();
  const obj = build();
  const pivot = new THREE.Group();
  pivot.add(obj);
  pivot.rotation.y = opts.yaw ?? -0.5;
  R.scene.add(pivot);
  const box = new THREE.Box3().setFromObject(pivot);
  const sphere = box.getBoundingSphere(new THREE.Sphere());
  const elev = opts.elev ?? 0.42;
  const dist = (sphere.radius / Math.sin(THREE.MathUtils.degToRad(R.cam.fov / 2))) * (opts.zoom ?? 0.9);
  R.cam.position.set(sphere.center.x, sphere.center.y + Math.sin(elev) * dist, sphere.center.z + Math.cos(elev) * dist);
  R.cam.lookAt(sphere.center);
  R.r.render(R.scene, R.cam);
  R.scene.remove(pivot);
  return R.r.domElement;
}

// ------------------------------------------------------------ what to show for each thing

export function menuThumb(line: string): string {
  const id = line.split(':')[0], m = MENU_BY_ID[id]; // an order line's picture = its dish's (the changes are drawn as chips)
  if (!m) return '';
  switch (m.kind) {
    case 'burger': return thumb(`menu:${id}`, () => stackMesh('bun', m.layers!, true), { elev: 0.35 });
    case 'fries': return thumb(`menu:${id}`, () => itemMesh(m.fry && m.fry !== 'fries' ? { t: 'fries', f: m.fry } : { t: 'fries' }), { elev: m.fry && m.fry !== 'fries' ? 0.45 : 0.3 });
    case 'shake': return thumb(`menu:${id}`, () => itemMesh({ t: 'cup', ice: false, flavor: m.flavor!, fill: 1 }), { elev: 0.3 });
    case 'drink': return thumb(`menu:${id}`, () => itemMesh({ t: 'cup', ice: true, flavor: m.flavor!, fill: 1 }), { elev: 0.3 });
    case 'icecream': return thumb(`menu:${id}`, () => itemMesh({ t: 'cone', flavor: m.flavor!, fill: 1 }), { elev: 0.25 });
    case 'pita': return thumb(`menu:${id}`, () => pitaWrapped(m.layers!), { elev: 0.3, yaw: 0.25 });
  }
}

/** The picture of an order change's ingredient (user s46): a layer, or a cup's ice. */
export function modThumb(l: Layer | 'ice'): string {
  if (l === 'ice') return thumb('mod:ice', () => { // three ice cubes
    const g = new THREE.Group(), m = new THREE.MeshPhysicalMaterial({ color: '#cfefff', roughness: 0.08, transmission: 0, transparent: true, opacity: 0.85, emissive: '#7cc8ef', emissiveIntensity: 0.25 });
    for (const [x, y, z, r] of [[-0.016, 0, 0, 0.3], [0.016, 0, 0.004, -0.4], [0, 0.026, -0.002, 0.8]]) { const c = new THREE.Mesh(new RoundedBoxGeometry(0.03, 0.03, 0.03, 2, 0.006), m); c.position.set(x, y + 0.015, z); c.rotation.set(r * 0.4, r, r * 0.3); g.add(c); }
    return g;
  }, { elev: 0.45 });
  return layerThumb(l);
}
export function layerThumb(l: Layer | 'bun' | 'pita'): string {
  if (l === 'bun') return thumb('layer:bun', () => model('bunTop', 0.13), { elev: 0.6 });
  if (l === 'pita') return thumb('layer:pita', () => pitaDisc(), { elev: 0.75 });
  return thumb(`layer:${l}`, () => layerMesh(l, null), { elev: 0.9 });
}

/** A bag seen from the cook's side, big in its square (the name on it has to be readable). */
const PACK_SHOT: Shot = { elev: 1, yaw: 0.2, zoom: 0.76 };
/** A product as you buy it (tablet, admin, gifts…): its printed pack, all in the frozen fries bag's design (user s51). */
export function productThumb(s: Supply): string {
  if (s === 'cups') return thumb('prod:cups', () => packMesh('cups'), { elev: 0.3, yaw: 0.25 });
  if (hasPack(s)) return thumb(`prod:${s}`, () => packMesh(s), PACK_SHOT);
  if (s === 'fries' || s === 'nuggets' || s === 'rings') return thumb(`prod:${s}`, () => friesBag(s), PACK_SHOT);
  return pieceThumb(s);
}
/** One piece of the product itself (printed on the delivery cartons' labels). */
const PRODUCT_MODEL: Partial<Record<Supply, [ModelName, number, number?]>> = {
  buns: ['bunTop', 0.13, 0.6], patties: ['pattyRaw', 0.125, 0.8], bacon: ['kBaconRaw', 0.12, 0.8], ketchup: ['ketchup', 0.2],
  mustard: ['mustard', 0.2], cones: ['iceCreamCone', 0.08], icemix: ['iceCream', 0.08],
};
export function pieceThumb(s: Supply): string {
  if (s === 'cigs') return thumb('prod:cigs', () => cigPack(true), { elev: 0.25, yaw: 0.35 });
  if (s === 'pitas') return thumb('prod:pitas', () => pitaStack(4), { elev: 0.5 });
  if (s === 'fries' || s === 'nuggets' || s === 'rings' || s === 'paper' || s === 'syrup' || s === 'cups') return productThumb(s);
  if (s === 'fryboxes') return thumb('piece:fryboxes', () => itemMesh({ t: 'frybox' }), { elev: 0.3 });
  if (s === 'falafelmix') return thumb('prod:falafelmix', () => falafelBall(0.03, 0), { elev: 0.4 });
  if (s === 'eggs') return thumb('prod:eggs', () => layerMesh('egg', null), { elev: 0.8 });
  if (s === 'shawarma') return thumb('prod:shawarma', () => { // a frozen cone (what the box holds), not the shaved meat
    const v = shawarmaSpit(); v.set(1, 0.7); const g = new THREE.Group(); v.cone.position.set(0, 0, 0); g.add(v.cone);
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.46, 8), EM().chrome); rod.position.y = 0.2; g.add(rod);
    return g;
  }, { elev: 0.25 });
  if (s === 'bags') return thumb('piece:bags', () => paperBag(false), { elev: 0.2, yaw: Math.PI });
  const m = PRODUCT_MODEL[s];
  if (!m) return layerThumb(s as Layer); // cheese, lettuce, tomato, onion, pickles
  return thumb(`piece:${s}`, () => model(m[0], m[1]), { elev: m[2] ?? 0.4 });
}
/** A fry basket, empty or full of fries (the recipe window's fryer steps). */
export const basketThumb = (full: boolean) => thumb(`step:basket${full ? 1 : 0}`, () => {
  const g = new THREE.Group(), b = fryBasket(); g.add(b);
  if (full) { const f = model('fries', 0.16); f.position.set(0, 0.04, 0); g.add(f); }
  return g;
}, { elev: 0.45, yaw: 0.5 });
/** A joint (pocket / emote wheel). */
export const jointThumb = () => thumb('joint', () => { const g = jointMesh(); g.remove(g.children[g.children.length - 1]); g.rotation.z = 0.55; return g; }, { elev: 0.3, yaw: 0, zoom: 0.62 });
/** One piece of the product as a 3D model (what lies inside an opened carton). */
export function productMesh(s: Supply): THREE.Object3D {
  if (s === 'cigs') return cigPack(false);
  if (s === 'pitas') return pitaStack(1);
  if (s === 'fries' || s === 'nuggets' || s === 'rings') return friesBag(s);
  if (s === 'falafelmix') return falafelBall(0.03, 0);
  if (s === 'eggs') return layerMesh('egg', null);
  if (s === 'shawarma') return shavedTray(1, false);
  if (s === 'cups') return itemMesh({ t: 'cup', ice: false, flavor: null, fill: 0 });
  if (s === 'fryboxes') return itemMesh({ t: 'frybox' });
  if (s === 'paper' || s === 'syrup' || s === 'icemix') return packMesh(s);
  if (s === 'bags') { const b = paperBag(true, 0.12, 0.07, 0.03); return b; }
  if (s === 'buns') return model('bunTop', 0.13);
  const m = PRODUCT_MODEL[s];
  return m ? model(m[0], m[1]) : layerMesh(s as Layer, null);
}

export function itemThumb(it: Item | null): string {
  if (!it) return '';
  if (it.t === 'extinguisher') return thumb('item:ext', () => itemMesh(it), { elev: 0.2, yaw: 0.6 });
  if (it.t === 'rifle') return thumb('item:rifle', () => itemMesh(it), { elev: 0.3, yaw: 1.2 });
  if (it.t === 'gun') return thumb(`item:gun:${it.g}`, () => itemMesh(it), { elev: 0.25, yaw: 1.4 });
  if (it.t === 'box') return productThumb(it.supply);
  if (it.t === 'cup' && it.flavor) return thumb(`item:${itemKey(it)}`, () => itemMesh(it), { elev: 0.3 });
  return thumb(`item:${itemKey(it)}`, () => itemMesh(it), { elev: it.t === 'meat' ? 0.8 : 0.45 });
}

/** Warm every icon up front (called once after the models load), so opening the tablet never stutters. */
export function warmThumbs(menuIds: string[], supplies: Supply[]) {
  for (const id of menuIds) menuThumb(id);
  for (const s of supplies) { productThumb(s); pieceThumb(s); }
  for (const l of [...Object.keys(LAYERS), 'bun', 'pita'] as (Layer | 'bun' | 'pita')[]) layerThumb(l);
  void FLAVORS;
}

// ------------------------------------------------------------ upgrades: the machine itself, built from the kitchen parts
const UPG_MAT = {
  gold: () => new THREE.MeshStandardMaterial({ color: '#ffc93c', metalness: 0.85, roughness: 0.28 }),
  flame: () => new THREE.MeshStandardMaterial({ color: '#ff7a1a', emissive: '#ff3a00', emissiveIntensity: 1.4 }),
  core: () => new THREE.MeshStandardMaterial({ color: '#ffe27a', emissive: '#ffc93c', emissiveIntensity: 1.4 }),
};
function patties(g: THREE.Group, xs: number[], zs: number[], y: number) {
  for (const x of xs) for (const z of zs) { const p = model('pattyCooked', 0.12); p.position.set(x, y, z); g.add(p); }
}
function boombox() {
  const g = new THREE.Group(), E = EM();
  rbox(0.5, 0.26, 0.15, 0.04, new THREE.MeshStandardMaterial({ color: '#ff6b4a', roughness: 0.4 }), 0, 0, 0, g);
  rbox(0.46, 0.05, 0.155, 0.02, E.black, 0, 0.2, 0, g); // tape deck band
  for (const s of [-1, 1]) {
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.02, 32), E.chrome); ring.rotation.x = Math.PI / 2; ring.position.set(s * 0.13, 0.11, 0.075); g.add(ring);
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.04, 32, 1, true), E.black); cone.rotation.x = -Math.PI / 2; cone.position.set(s * 0.13, 0.11, 0.07); g.add(cone);
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.022, 16, 10), E.rubber); cap.position.set(s * 0.13, 0.11, 0.075); g.add(cap);
  }
  const handle = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.014, 10, 32, Math.PI), E.chrome); handle.position.y = 0.26; g.add(handle);
  // music notes floating up
  const nm = new THREE.MeshStandardMaterial({ color: '#4a7bf0', roughness: 0.4 });
  for (const [x, y, k] of [[0.2, 0.42, 1], [-0.12, 0.5, 0.8]] as const) {
    const n = new THREE.Group(); n.position.set(x, y, 0.05); n.scale.setScalar(k);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.03, 16, 10), nm); head.scale.set(1.25, 0.9, 0.6); n.add(head);
    const stem = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.1, 0.01), nm); stem.position.set(0.032, 0.05, 0); n.add(stem);
    const flag = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.012, 0.01), nm); flag.position.set(0.05, 0.095, 0); flag.rotation.z = -0.5; n.add(flag);
    g.add(n);
  }
  return g;
}
function tipJar() {
  const g = new THREE.Group(), gold = UPG_MAT.gold();
  const jar = model('jarA', 0.22, 'y'); g.add(jar);
  const coin = (x: number, y: number, z: number, rx = 0) => { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.008, 24), gold); c.position.set(x, y, z); c.rotation.x = rx; g.add(c); };
  for (let i = 0; i < 6; i++) coin(0.2 + (i % 2) * 0.004, 0.004 + i * 0.009, 0.06);
  for (let i = 0; i < 3; i++) coin(-0.17 + i * 0.005, 0.004 + i * 0.009, 0.1);
  coin(0.1, 0.02, 0.16, 1.2);
  return g;
}
const UPG_BUILD: Record<string, () => THREE.Object3D> = {
  rifle: () => {
    const g = new THREE.Group(), r = itemMesh({ t: 'rifle' }); r.rotation.y = Math.PI / 2; r.position.set(0, 0.12, 0.12); g.add(r);
    const gull = new GullView(); gull.pose('dead', 0, 0, false); gull.root.position.set(0.25, 0, -0.25); gull.root.rotation.y = 0.6; g.add(gull.root);
    return g;
  },
  grill6: () => { const g = new THREE.Group(); g.add(griddle(0.62, 0.42, 0.12)); patties(g, [-0.2, 0, 0.2], [-0.08, 0.1], 0.125); return g; },
  fastgrill: () => {
    const g = new THREE.Group(); g.add(griddle(0.5, 0.42, 0.12)); patties(g, [-0.11, 0.11], [-0.08, 0.1], 0.125);
    const fm = UPG_MAT.flame();
    // teardrop flames licking up behind the plate
    const pts: THREE.Vector2[] = []; for (let i = 0; i <= 16; i++) { const t = i / 16; pts.push(new THREE.Vector2(Math.sin(Math.PI * Math.pow(t, 0.7)) * 0.045 * (1 - t * 0.5), t * 0.2)); }
    const drop = new THREE.LatheGeometry(pts, 16), core = UPG_MAT.core();
    for (let i = 0; i < 5; i++) {
      const k = 0.8 + (i % 2) * 0.45, f = new THREE.Mesh(drop, fm); f.scale.set(k, k, k * 0.7); f.position.set(-0.2 + i * 0.1, 0.12, -0.2); g.add(f);
      const c = new THREE.Mesh(drop, core); c.scale.set(k * 0.5, k * 0.6, k * 0.4); c.position.set(-0.2 + i * 0.1, 0.12, -0.17); g.add(c);
    }
    return g;
  },
  fryer2: () => {
    const g = new THREE.Group(); g.add(fryer([-0.2, 0.2], 0.5).group);
    for (const x of [-0.2, 0.2]) { const b = fryBasket(); b.position.set(x, 0.43, -0.04); g.add(b); const f = model('fries', 0.16); f.position.set(x, 0.47, -0.04); g.add(f); }
    return g;
  },
  veggies: () => { // three more pans on the rack: lettuce, tomato, onion
    const g = new THREE.Group(); g.add(panRail(-0.27, 0.27, 0.28));
    (['lettuce', 'tomato', 'onion'] as const).forEach((l, i) => { const p = ingredientPan(l, 0.172, 0.28, false); p.group.position.x = -0.18 + i * 0.18; g.add(p.group); });
    g.rotation.x = 0.35; return g;
  },
  frytray2: () => { // the heat lamp station with two wells full
    const g = new THREE.Group(), h = fryHolder(2, 0.3); g.add(h);
    for (const sx of [-1, 1]) { const f = friesHold(6, 0.24, 0.28); f.position.set(sx * 0.15, 0.04, 0.02); g.add(f); }
    return g;
  },
  drinks: () => { // the red fountain (ice tap + 3 drinks) with a full cup in front
    const g = new THREE.Group();
    const taps = [{ x: -0.21, col: '#dff1f7', name: 'קרח', ice: true }, { x: -0.07, col: FLAVORS.cola.color, name: 'קולה' }, { x: 0.07, col: FLAVORS.orange.color, name: 'תפוזים' }, { x: 0.21, col: FLAVORS.lemon.color, name: 'סודה' }];
    g.add(vintageFountain(-0.29, 0.29, 0.32, 0.62, taps));
    const c = itemMesh({ t: 'cup', ice: true, flavor: 'cola', fill: 1 }); c.scale.setScalar(1.6); c.position.set(0.26, 0, 0.3); g.add(c);
    return g;
  },
  // equipment bought on the tablet (user s39)
  softserve: () => { const g = new THREE.Group(), m = softServe(); g.add(m); const c = itemMesh({ t: 'cone', flavor: 'vanilla', fill: 1 }); c.position.set(0.24, 0, 0.12); c.scale.setScalar(1.6); g.add(c); return g; },
  falafel: () => { const g = new THREE.Group(), f = falafelFryer(); f.setBalls(12, 1); g.add(f.group); const p = pitaWrapped(['hummus', 'falafel', 'salad', 'tahini'], null); p.position.set(0.3, 0, 0.15); p.scale.setScalar(1.5); g.add(p); return g; },
  spit: () => { const v = shawarmaSpit(); v.set(1, 1); return v.group; },
  toilets: () => stallPic(),
  crew: () => caravanPic(),
  xshelf: () => shedPic(false), xfridge: () => { const y = YARD_BUILD.xfridge(); y.fill(1); return y.group; },
  xfreezer: () => { const y = YARD_BUILD.xfreezer(); y.fill(1); return y.group; }, xcontainer: () => shedPic(true),
  bigmenu: () => { // a chalk menu board on an A-frame, a burger, a pita and fries in front of it
    const g = new THREE.Group(), wood = new THREE.MeshStandardMaterial({ color: '#a4703f', roughness: 0.7 });
    const chalk = new THREE.MeshStandardMaterial({ color: '#2d3a33', roughness: 0.9 });
    const bd = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.62, 0.03), chalk); bd.position.set(0, 0.42, -0.1); bd.rotation.x = -0.18; g.add(bd);
    for (const [w, h, x, y] of [[0.56, 0.05, 0, 0.74], [0.56, 0.05, 0, 0.11], [0.05, 0.68, -0.27, 0.42], [0.05, 0.68, 0.27, 0.42]] as const) {
      const f = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.05), wood); f.position.set(x, y, -0.1 - (y - 0.42) * Math.tan(0.18)); f.rotation.x = -0.18; g.add(f);
    }
    for (let i = 0; i < 5; i++) { // chalk lines
      const l = new THREE.Mesh(new THREE.BoxGeometry(0.3 - (i % 2) * 0.08, 0.018, 0.005), new THREE.MeshBasicMaterial({ color: '#f4f1e8' }));
      l.position.set(0.04, 0.62 - i * 0.09, -0.08 - (0.62 - i * 0.09 - 0.42) * Math.tan(0.18)); l.rotation.x = -0.18; g.add(l);
    }
    const b = stackMesh('bun', ['cheese', 'lettuce'], true); b.scale.setScalar(1.5); b.position.set(-0.17, 0, 0.14); g.add(b);
    const f = itemMesh({ t: 'fries' }); f.scale.setScalar(1.3); f.position.set(0.17, 0, 0.14); g.add(f);
    return g;
  },
  patience: boombox,
  tipjar: tipJar,
  fastdelivery: () => {
    const g = new THREE.Group();
    const a = model('crateSteak', 0.5); a.position.set(-0.27, 0, 0); g.add(a);
    const b = model('crateBuns', 0.5); b.position.set(0.27, 0, 0); g.add(b);
    const c = model('crateTomatoes', 0.5); c.position.set(0, heightOf(a) * 0.98, 0); c.rotation.y = 0.2; g.add(c);
    return g;
  },
};
/** The shed (with or without the extension), seen from the door side. */
function shedPic(ext: boolean) {
  const v = shedBuilding({ x0: -1.6, x1: 2.7, xExt: -4.4, z0: -1.4, z1: 1.4, h: 2.4, wall: 0.1, door: { x0: 1.25, x1: 2.3, h: 2.1 } });
  if (ext) v.westWall.removeFromParent(); else v.ext.removeFromParent(); // (bounding boxes count hidden things too)
  v.group.position.x = ext ? 0.85 : -0.55;
  const g = new THREE.Group(); g.add(v.group); return g;
}
export function upgradeThumb(id: string): string {
  const b = UPG_BUILD[id];
  return b ? thumb(`upg:${id}`, b, { elev: id === 'patience' || id === 'tipjar' ? 0.25 : id === 'xshelf' || id === 'xcontainer' || id === 'toilets' ? 0.35 : id === 'crew' ? 0.3 : 0.55, yaw: id === 'xshelf' || id === 'xcontainer' ? 0.5 : id === 'toilets' ? 0.2 : id === 'crew' ? -0.35 : undefined }) : '';
}
function heightOf(o: THREE.Object3D) { return new THREE.Box3().setFromObject(o).getSize(new THREE.Vector3()).y; }
