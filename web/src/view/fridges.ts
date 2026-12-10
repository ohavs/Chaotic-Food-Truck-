// Under-counter reach-in units with glass doors (user s43: "the fridges' drawers should have glass doors, so you can
// see what's in them"). Every cabinet under the counters is one. Inside, on its floor and a glass shelf: the truck's
// stock of the supplies used at the stations above it, as packs (deli tubs, cartons, bottles), more or fewer with
// the stock: what's left is seen, never written. Light: one lit liner box seen from inside, a frame, the glass.
import * as THREE from 'three';
import { LAYERS, type Supply } from '../data/menu';
import { model } from './assets';
import { canvasTex } from './canvas';
import { EM, rbox } from './equip';
import { productThumb } from './thumbs';

/** Supplies kept in round deli tubs (a portion of the topping seen through the side), in bottles, the rest in cartons. */
const TUBS: Supply[] = ['cheese', 'lettuce', 'tomato', 'onion', 'pickles', 'hummus', 'salad', 'tahini', 'amba', 'schug', 'eggplant'];
const BOTTLES: Partial<Record<Supply, 'ketchup' | 'mustard'>> = { ketchup: 'ketchup', mustard: 'mustard' };
const CARTON: Partial<Record<Supply, string>> = {
  buns: '#e3b26a', paper: '#efe6d2', fryboxes: '#d8322a', cups: '#e8eef2', syrup: '#6b3a1e', cones: '#c98b4a', icemix: '#f1ece0',
  pitas: '#e9cf9a', bags: '#c79a5d', eggs: '#c9b79a',
};
/** The supplies that never sit in these units: the kitchen's own containers (patty tray, fries crate…), the crew's. */
export const NOT_IN_FRIDGES: Supply[] = ['patties', 'bacon', 'fries', 'falafelmix', 'shawarma', 'cigs'];
/** Packs a supply shows at most in one unit (at full stock). */
const MAX_PACKS = 8;

let linerM: THREE.Material | null = null, glassM: THREE.Material | null = null, shelfM: THREE.Material | null = null, lampM: THREE.Material | null = null, lidM: THREE.Material | null = null;
const mats = () => {
  linerM ??= new THREE.MeshStandardMaterial({ color: '#eef3f6', roughness: 0.4, emissive: '#e8f4ff', emissiveIntensity: 0.32, side: THREE.BackSide });
  glassM ??= new THREE.MeshStandardMaterial({ color: '#d6ecf7', metalness: 0.3, roughness: 0.05, transparent: true, opacity: 0.16, depthWrite: false });
  shelfM ??= new THREE.MeshStandardMaterial({ color: '#cfe6f0', metalness: 0.2, roughness: 0.1, transparent: true, opacity: 0.45 });
  lampM ??= new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: '#dff2ff', emissiveIntensity: 1.2 });
  lidM ??= new THREE.MeshStandardMaterial({ color: '#f2f5f7', roughness: 0.3, transparent: true, opacity: 0.85 });
  return { liner: linerM, glass: glassM, shelf: shelfM, lamp: lampM, lid: lidM };
};

/** The supply's picture (the same 3D render the tablet uses) drawn onto a canvas once it has loaded. */
function picTex(s: Supply, w: number, h: number, draw: (g: CanvasRenderingContext2D, w: number, h: number, img: HTMLImageElement | null) => void) {
  const tex = canvasTex(w, h, (g) => draw(g, w, h, null));
  const img = new Image();
  img.onload = () => { const c = tex.image as HTMLCanvasElement, g = c.getContext('2d')!; g.clearRect(0, 0, w, h); draw(g, w, h, img); tex.needsUpdate = true; };
  img.src = productThumb(s);
  return tex;
}
const packMats = new Map<Supply, THREE.Material | THREE.Material[]>();
let tubGeo: THREE.BufferGeometry | null = null, boxGeo: THREE.BufferGeometry | null = null;
/** One pack of supply s, bottom-centred, its face to +z (the door). */
function pack(s: Supply): THREE.Object3D {
  const bottle = BOTTLES[s];
  if (bottle) return model(bottle, 0.17, 'y');
  if (TUBS.includes(s)) {
    tubGeo ??= new THREE.CylinderGeometry(0.048, 0.044, 0.085, 20).translate(0, 0.0425, 0);
    let m = packMats.get(s);
    if (!m) {
      const col = LAYERS[s as keyof typeof LAYERS]?.color ?? '#cccccc';
      const side = picTex(s, 256, 80, (g, w, h, img) => { // the topping seen through the clear tub, a white label with its picture
        g.fillStyle = col; g.fillRect(0, 0, w, h);
        for (let i = 0; i < 90; i++) { g.fillStyle = `rgba(${i % 2 ? '255,255,255' : '0,0,0'},${0.05 + Math.random() * 0.08})`; g.beginPath(); g.arc(Math.random() * w, Math.random() * h, 1 + Math.random() * 4, 0, Math.PI * 2); g.fill(); }
        g.fillStyle = 'rgba(255,255,255,.35)'; g.fillRect(0, 0, w, h * 0.12); // the empty top of the tub
        g.fillStyle = '#fffdf6'; g.fillRect(w * 0.36, h * 0.28, w * 0.28, h * 0.6);
        if (img) g.drawImage(img, w * 0.37, h * 0.26, w * 0.26, w * 0.26 * (img.height / img.width) * 0.6);
      });
      side.wrapS = THREE.RepeatWrapping; side.offset.x = 0.25; // the label to the front
      m = [new THREE.MeshStandardMaterial({ map: side, roughness: 0.35 }), mats().lid, mats().lid];
      packMats.set(s, m);
    }
    return new THREE.Mesh(tubGeo, m);
  }
  boxGeo ??= new THREE.BoxGeometry(0.11, 0.14, 0.15).translate(0, 0.07, 0);
  let m = packMats.get(s);
  if (!m) {
    const col = CARTON[s] ?? '#c8a46a';
    const plain = new THREE.MeshStandardMaterial({ color: col, roughness: 0.7 });
    const front = picTex(s, 128, 160, (g, w, h, img) => { // a carton with the product's picture on its face
      g.fillStyle = col; g.fillRect(0, 0, w, h);
      g.fillStyle = 'rgba(255,255,255,.92)'; g.beginPath(); g.arc(w / 2, h * 0.46, w * 0.4, 0, Math.PI * 2); g.fill();
      if (img) g.drawImage(img, w * 0.12, h * 0.46 - w * 0.38, w * 0.76, w * 0.76);
      g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(0, h * 0.9, w, h * 0.1);
    });
    m = [plain, plain, plain, plain, new THREE.MeshStandardMaterial({ map: front, roughness: 0.6 }), plain];
    packMats.set(s, m);
  }
  return new THREE.Mesh(boxGeo, m);
}

export interface ReachIn {
  group: THREE.Group;
  /** Shows the stock: k(s) = how full the truck is of s (0…1), on(s) = s is used by this truck now. */
  fill: (k: (s: Supply) => number, on: (s: Supply) => boolean) => void;
}
/** A reach-in unit w wide, h high, d deep, built into a counter: origin = the middle of its front at the floor, the
 *  door at z = 0 facing +z, the inside towards −z. `supplies` = what it keeps (packs laid out over its floor and shelf). */
export function reachIn(w: number, h: number, d: number, supplies: Supply[]): ReachIn {
  const g = new THREE.Group(), E = EM(), M = mats(), f = 0.035, shelfY = h * 0.5;
  const liner = new THREE.Mesh(new THREE.BoxGeometry(w - 0.02, h - 0.02, d - 0.02), M.liner); // seen from inside: the lit walls
  liner.position.set(0, h / 2, -d / 2); liner.receiveShadow = true; g.add(liner);
  const shelf = new THREE.Mesh(new THREE.BoxGeometry(w - 0.04, 0.008, d - 0.08), M.shelf); shelf.position.set(0, shelfY, -d / 2 - 0.01); g.add(shelf);
  rbox(w - 0.04, 0.012, 0.012, 0.004, E.chrome, 0, shelfY - 0.002, -0.06, g); // the shelf's front edge
  const lamp = new THREE.Mesh(new THREE.BoxGeometry(w * 0.6, 0.01, 0.025), M.lamp); lamp.position.set(0, h - 0.03, -0.07); g.add(lamp);
  // the door: a steel frame round a pane of glass, a bar handle along the top, a dark kick plate under it
  rbox(w, f, 0.03, 0.006, E.steel, 0, 0.06, 0, g); rbox(w, f * 1.5, 0.03, 0.006, E.steel, 0, h - f * 1.5, 0, g);
  rbox(f, h - 0.06, 0.03, 0.006, E.steel, -w / 2 + f / 2, 0.06, 0, g); rbox(f, h - 0.06, 0.03, 0.006, E.steel, w / 2 - f / 2, 0.06, 0, g);
  rbox(w, 0.06, 0.02, 0.004, E.steelDark, 0, 0, -0.005, g);
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(w - f * 2, h - 0.06 - f * 2.5), M.glass);
  glass.position.set(0, 0.06 + f + (h - 0.06 - f * 2.5) / 2, 0.008); glass.renderOrder = 2; g.add(glass);
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, w * 0.6, 12), E.chrome); bar.rotation.z = Math.PI / 2; bar.position.set(0, h - f * 0.8, 0.045); g.add(bar);
  // what's inside: 8 columns (4 on the floor, 4 on the shelf), a front and a back spot in each; a supply gets a run of
  // columns, its packs fill the fronts first
  const cols = 4, cw = (w - 0.08) / cols, zf = -0.12, zb = -Math.min(d - 0.12, 0.34), levels = [0.012, shelfY + 0.004];
  const slots: { x: number; y: number; z: number }[][] = []; // per column: [front, back]
  for (const y of levels) for (let c = 0; c < cols; c++) { const x = -w / 2 + 0.04 + cw * (c + 0.5); slots.push([{ x, y, z: zf }, { x, y, z: zb }]); }
  const per = supplies.length ? Math.max(1, Math.floor(slots.length / supplies.length)) : 0;
  const packs: { s: Supply; o: THREE.Object3D[] }[] = [];
  supplies.slice(0, slots.length).forEach((s, i) => {
    const mine = slots.slice(i * per, (i + 1) * per), spots = [...mine.map((c) => c[0]), ...mine.map((c) => c[1])].slice(0, MAX_PACKS);
    const os = spots.map((p, k) => {
      const o = pack(s); o.position.set(p.x + (k % 2 ? 0.008 : -0.008), p.y, p.z); o.rotation.y = (k % 3 - 1) * 0.12;
      o.traverse((m) => { if ((m as THREE.Mesh).isMesh) m.castShadow = m.receiveShadow = true; });
      o.visible = false; g.add(o); return o;
    });
    packs.push({ s, o: os });
  });
  let sig = '';
  return {
    group: g,
    fill(k, on) {
      const ns = packs.map((p) => { const v = on(p.s) ? k(p.s) : 0; return v > 0 ? Math.max(1, Math.ceil(Math.min(1, v) * p.o.length)) : 0; });
      const s2 = ns.join();
      if (s2 === sig) return;
      sig = s2;
      packs.forEach((p, i) => p.o.forEach((o, j) => { o.visible = j < ns[i]; }));
    },
  };
}
