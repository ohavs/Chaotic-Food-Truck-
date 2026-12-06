// Icons for the HTML UI rendered from the real 3D models (no emoji): menu items, ingredients, supplies, held items.
// One small offscreen renderer; every picture is rendered once and cached as a data URL.
import * as THREE from 'three';
import { FLAVORS, LAYERS, MENU_BY_ID, type Layer, type Supply } from '../data/menu';
import type { Item } from '../sim/types';
import { model, type ModelName } from './assets';
import { itemKey, itemMesh, layerMesh, stackMesh } from './items';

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
export function thumb(key: string, build: () => THREE.Object3D, opts: { elev?: number; yaw?: number; zoom?: number } = {}): string {
  const hit = cache.get(key);
  if (hit) return hit;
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
  const url = R.r.domElement.toDataURL('image/png');
  R.scene.remove(pivot);
  cache.set(key, url);
  return url;
}

// ------------------------------------------------------------ what to show for each thing

export function menuThumb(id: string): string {
  const m = MENU_BY_ID[id];
  if (!m) return '';
  switch (m.kind) {
    case 'burger': return thumb(`menu:${id}`, () => stackMesh('toasted', m.layers!, true), { elev: 0.35 });
    case 'fries': return thumb('menu:fries', () => itemMesh({ t: 'fries' }));
    case 'drink': return thumb(`menu:${id}`, () => itemMesh({ t: 'cup', ice: true, flavor: m.flavor!, fill: 1 }), { elev: 0.3 });
    case 'icecream': return thumb(`menu:${id}`, () => itemMesh({ t: 'cone', flavor: m.flavor!, fill: 1 }), { elev: 0.25 });
  }
}

export function layerThumb(l: Layer | 'bun'): string {
  if (l === 'bun') return thumb('layer:bun', () => model('bunTop', 0.13), { elev: 0.6 });
  return thumb(`layer:${l}`, () => layerMesh(l, null), { elev: 0.9 });
}

const SUPPLY_MODEL: Partial<Record<Supply, [ModelName, number]>> = {
  buns: ['crateBuns', 0.5], patties: ['crateSteak', 0.5], bacon: ['crateSteak', 0.5], cheese: ['crateCheese', 0.5],
  lettuce: ['crateLettuce', 0.5], tomato: ['crateTomatoes', 0.5], onion: ['crateOnions', 0.5], fries: ['cratePotatoes', 0.5],
  ketchup: ['ketchup', 0.2], mustard: ['mustard', 0.2], paper: ['papertowel', 0.3], fryboxes: ['friesEmpty', 0.12],
  cups: ['cup', 0.1], syrup: ['sodaCan', 0.1], cones: ['iceCreamCone', 0.08], icemix: ['jarA', 0.2],
};
export function supplyThumb(s: Supply): string {
  if (s === 'pickles') return thumb('sup:pickles', () => layerMesh('pickles', null), { elev: 0.9 });
  const [name, size] = SUPPLY_MODEL[s] ?? ['crate', 0.5];
  return thumb(`sup:${s}`, () => model(name, size), { elev: 0.45 });
}

/** The product itself (not its crate): printed on the labels of delivery boxes. */
const PRODUCT_MODEL: Partial<Record<Supply, [ModelName, number, number?]>> = {
  buns: ['bunTop', 0.13, 0.6], patties: ['pattyRaw', 0.125, 0.8], bacon: ['kBaconRaw', 0.12, 0.8], ketchup: ['ketchup', 0.2],
  mustard: ['mustard', 0.2], paper: ['papertowel', 0.3], fries: ['fries', 0.11], fryboxes: ['friesEmpty', 0.12], cups: ['cup', 0.1],
  syrup: ['sodaCan', 0.1], cones: ['iceCreamCone', 0.08], icemix: ['iceCream', 0.08],
};
export function productThumb(s: Supply): string {
  const m = PRODUCT_MODEL[s];
  if (!m) return layerThumb(s as Layer); // cheese, lettuce, tomato, onion, pickles
  return thumb(`prod:${s}`, () => model(m[0], m[1]), { elev: m[2] ?? 0.4 });
}

export function itemThumb(it: Item | null): string {
  if (!it) return '';
  if (it.t === 'extinguisher') return thumb('item:ext', () => itemMesh(it), { elev: 0.2, yaw: 0.6 });
  if (it.t === 'box') return supplyThumb(it.supply);
  if (it.t === 'cup' && it.flavor) return thumb(`item:${itemKey(it)}`, () => itemMesh(it), { elev: 0.3 });
  return thumb(`item:${itemKey(it)}`, () => itemMesh(it), { elev: it.t === 'meat' ? 0.8 : 0.45 });
}

/** Warm every icon up front (called once after the models load), so opening the tablet never stutters. */
export function warmThumbs(menuIds: string[], supplies: Supply[]) {
  for (const id of menuIds) menuThumb(id);
  for (const s of supplies) { supplyThumb(s); productThumb(s); }
  for (const l of [...Object.keys(LAYERS), 'bun'] as (Layer | 'bun')[]) layerThumb(l);
  void FLAVORS;
}
