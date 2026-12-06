// 3D look of every item (held, on a station, on the pass) + the burger stack on the board.
import * as THREE from 'three';
import { FLAVORS, LAYERS, MENU_BY_ID, type Layer } from '../data/menu';
import type { Board, Item } from '../sim/types';
import { bunQ, meatQ } from '../sim/sim';
import { heightOf, model } from './assets';
import { deliveryBox } from './boxes';
import { mopMesh, pickleLayer, rbox, sauceLayer } from './equip';
import { ballsStrainer, pitaLayer, pitaWrapped } from './falafel';

const tintCache = new Map<string, THREE.Material>();
function tint(o: THREE.Object3D, color: string, k: number) {
  o.traverse((m) => {
    const mesh = m as THREE.Mesh;
    if (!mesh.isMesh) return;
    const src = mesh.material as THREE.MeshStandardMaterial;
    const key = `${src.uuid}|${color}|${k}`;
    let mm = tintCache.get(key);
    if (!mm) { const c = src.clone(); c.color = src.color.clone().lerp(new THREE.Color(color), k); mm = c; tintCache.set(key, mm); }
    mesh.material = mm;
  });
  return o;
}
const mat = (c: string, o: Partial<THREE.MeshStandardMaterialParameters> = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.7, ...o });
const disc = (r: number, h: number, c: string) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 18), mat(c)); m.position.y = h / 2; m.castShadow = true; const g = new THREE.Group(); g.add(m); g.userData.height = h; return g; };

export function layerMesh(l: Layer | 'bunBottom' | 'bunTop' | '✗', toast: string | null): THREE.Object3D {
  switch (l) {
    case 'bunBottom': return toast ? tint(model('bunBottom', 0.13), toast, 0.45) : model('bunBottom', 0.13);
    case 'bunTop': return toast ? tint(model('bunTop', 0.13), toast, 0.45) : model('bunTop', 0.13);
    case 'patty': { const o = model('pattyCooked', 0.125); return o; }
    case 'bacon': { const g = new THREE.Group(); for (const r of [-0.35, 0.4]) { const b = model('kBacon', 0.11); b.rotation.y = r; b.position.y = 0.002; g.add(b); } g.userData.height = 0.012; return g; }
    case 'cheese': return model('cheese', 0.13);
    case 'lettuce': return model('lettuce', 0.14);
    case 'tomato': return model('tomato', 0.11);
    case 'onion': return model('onion', 0.11);
    case 'pickles': return pickleLayer();
    case 'ketchup': case 'mustard': return sauceLayer(LAYERS[l].color);
    case 'hummus': case 'falafel': case 'salad': case 'tahini': case 'amba': case 'schug': return pitaLayer(l);
    case '✗': { const g = new THREE.Group(); g.userData.height = 0; return g; }
  }
}

/** Burger stack: bottom bun → layers → top bun (if closed). */
export function stackMesh(base: Board['base'], layers: Layer[], closed: boolean): THREE.Object3D {
  const g = new THREE.Group();
  if (base === 'none') return g;
  const toast = base === 'toasted' ? '#b8742a' : null;
  let y = 0;
  const add = (o: THREE.Object3D, squash = 0.85) => { o.position.y = y; g.add(o); y += heightOf(o) * squash; };
  add(layerMesh('bunBottom', toast));
  for (const l of layers) add(layerMesh(l, null), l === 'lettuce' || l === 'onion' ? 0.5 : 0.8);
  if (closed) add(layerMesh('bunTop', toast));
  return g;
}

export function itemKey(it: Item | null): string {
  if (!it) return '';
  switch (it.t) {
    case 'meat': return `meat:${it.what}:${meatQ(it)}`;
    case 'bun': return `bun:${bunQ(it)}`;
    case 'burger': return `burger:${it.layers.length}${it.bit ? ':bit' : ''}`;
    case 'fries': return it.bit ? 'fries:bit' : 'fries';
    case 'pita': return `pita:${it.layers.join(',')}${it.bit ? ':bit' : ''}`;
    case 'balls': return `balls:${it.burnt}`;
    case 'cup': return `cup:${it.ice}:${it.flavor}:${it.fill >= 1 ? 'f' : it.fill > 0 ? 'h' : 'e'}`;
    case 'cone': return `cone:${it.flavor}:${it.fill >= 1}`;
    case 'box': return `box:${it.supply}:${it.n ?? 'full'}`;
    case 'extinguisher': return 'ext';
    case 'mop': return 'mop';
    case 'tray': return `tray:${it.items.join(',')}`;
  }
}

export function itemMesh(it: Item): THREE.Object3D {
  const o = baseMesh(it);
  return (it.t === 'burger' || it.t === 'fries' || it.t === 'pita') && it.bit ? bitten(o) : o;
}

/** A round bite out of the top corner (a high chef had the munchies): every material clips away a ball (a convex
 *  polyhedron of planes around it, clipIntersection), drawn double-sided so the hole shows the inside. The planes
 *  follow the item in the world (they are updated just before each of its meshes renders). */
const BITE_DIRS = (() => {
  const out: THREE.Vector3[] = [], n = 22;
  for (let i = 0; i < n; i++) { // a Fibonacci sphere
    const y = 1 - (2 * (i + 0.5)) / n, r = Math.sqrt(1 - y * y), a = i * Math.PI * (3 - Math.sqrt(5));
    out.push(new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r));
  }
  return out;
})();
function bitten(o: THREE.Object3D) {
  const root = new THREE.Group();
  root.add(o);
  root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(o), size = box.getSize(new THREE.Vector3());
  // the front corner (-z faces the eye in first person; a bit to the side so it reads as a bite, not a cut)
  const r = 0.38 * Math.max(size.x, size.z), ctr = box.getCenter(new THREE.Vector3()), dx = 0.42, dz = -0.91;
  const c = new THREE.Vector3(ctr.x + dx * size.x * 0.46, box.min.y + 0.8 * size.y, ctr.z + dz * size.z * 0.46);
  const local = BITE_DIRS.map((n) => new THREE.Plane(n.clone(), -(n.dot(c) + r)));
  const world = local.map((q) => q.clone());
  const sync = () => { for (let i = 0; i < local.length; i++) world[i].copy(local[i]).applyMatrix4(root.matrixWorld); };
  o.traverse((m) => {
    const mesh = m as THREE.Mesh;
    if (!mesh.isMesh) return;
    const clip = (x: THREE.Material) => { const k = x.clone(); k.clippingPlanes = world; k.clipIntersection = true; k.side = THREE.DoubleSide; return k; };
    mesh.material = Array.isArray(mesh.material) ? mesh.material.map(clip) : clip(mesh.material);
    mesh.onBeforeRender = sync;
  });
  root.userData.height = o.userData.height;
  return root;
}

function baseMesh(it: Item): THREE.Object3D {
  switch (it.t) {
    case 'meat': {
      const q = meatQ(it);
      if (it.what === 'bacon') {
        if (q === 'raw') return model('kBaconRaw', 0.12);
        if (q === 'half') return tint(model('kBaconRaw', 0.12), '#c0603e', 0.45);
        if (q === 'done') return model('kBacon', 0.12);
        return tint(model('kBacon', 0.12), '#1a120c', 0.7);
      }
      if (q === 'burnt') return tint(model('pattyBurnt', 0.125), '#1a1a1a', 0.5);
      if (q === 'done') return model('pattyCooked', 0.125);
      if (q === 'half') return tint(model('pattyRaw', 0.125), '#8a4a30', 0.5);
      return model('pattyRaw', 0.125);
    }
    case 'bun': {
      const q = bunQ(it), g = new THREE.Group();
      const c = q === 'burnt' ? '#2a1a10' : q === 'toasted' ? '#b8742a' : q === 'warm' ? '#d9a050' : null;
      const b = c ? tint(model('bunBottom', 0.13), c, 0.5) : model('bunBottom', 0.13);
      const t = c ? tint(model('bunTop', 0.13), c, 0.5) : model('bunTop', 0.13);
      t.position.set(0.14, 0, 0);
      g.add(b, t);
      return g;
    }
    case 'burger': {
      const g = new THREE.Group();
      const paper = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.07, 0.065, 20, 1, true), mat('#f3e2b8', { side: THREE.DoubleSide }));
      paper.position.y = 0.033; g.add(paper);
      const top = model('kBurgerCheese', 0.13); top.position.y = 0.0; g.add(top);
      return g;
    }
    case 'fries': return model('fries', 0.11);
    case 'pita': return pitaWrapped(it.layers);
    case 'balls': return ballsStrainer(it.burnt);
    case 'cup': {
      if (it.fill <= 0) {
        const g = new THREE.Group(); g.add(model('cup', 0.09));
        if (it.ice) for (let i = 0; i < 4; i++) { const c = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.025, 0.025), mat('#e6f6ff', { transparent: true, opacity: 0.85 })); c.position.set((i % 2 - 0.5) * 0.03, 0.09, (Math.floor(i / 2) - 0.5) * 0.03); g.add(c); }
        return g;
      }
      const g = new THREE.Group(), s = model('soda', 0.1, 'xz');
      g.add(s);
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.047, 0.044, 0.04, 16), mat(FLAVORS[it.flavor ?? 'cola'].color));
      band.position.y = 0.06; g.add(band);
      if (it.fill < 1) g.scale.y = 0.6 + it.fill * 0.4;
      return g;
    }
    case 'cone': {
      if (!it.flavor || it.fill <= 0.01) return model('iceCreamCone', 0.07);
      const o = model('iceCream', 0.08);
      if (it.flavor === 'chocolate') tint(o, '#6b3a1e', 0.6);
      if (it.fill < 1) o.scale.y = 0.5 + it.fill * 0.5;
      return o;
    }
    case 'box': return deliveryBox(it.supply, it.n);
    case 'extinguisher': {
      const g = new THREE.Group();
      const b = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.42, 16), mat('#d8241c', { roughness: 0.35 })); b.position.y = 0.21; g.add(b);
      const t = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.04, 0.08, 10), mat('#222')); t.position.y = 0.46; g.add(t);
      const n = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.02, 0.16, 8), mat('#222')); n.position.set(0, 0.46, 0.08); n.rotation.x = Math.PI / 2; g.add(n);
      return g;
    }
    case 'mop': return mopMesh();
    case 'tray': return trayMesh(it.items);
  }
}

/** A finished menu item as a 3D model (what the customer gets). */
export function menuMesh(id: string): THREE.Object3D {
  const m = MENU_BY_ID[id];
  switch (m?.kind) {
    case 'burger': return stackMesh('toasted', m.layers!, true);
    case 'fries': return itemMesh({ t: 'fries' });
    case 'drink': return itemMesh({ t: 'cup', ice: true, flavor: m.flavor!, fill: 1 });
    case 'icecream': return itemMesh({ t: 'cone', flavor: m.flavor!, fill: 1 });
    case 'pita': return pitaWrapped(m.layers!);
  }
  return new THREE.Group();
}

const trayMat = () => mat('#d8402c', { roughness: 0.45 });
/** Staff meal: a red fast-food tray with the order on it, side by side, and a paper liner. */
export function trayMesh(items: string[]): THREE.Object3D {
  const g = new THREE.Group(), w = 0.36, d = 0.26;
  rbox(w, 0.018, d, 0.008, trayMat(), 0, 0, 0, g);
  rbox(w - 0.02, 0.022, d - 0.02, 0.006, trayMat(), 0, 0.006, 0, g); // the raised rim
  const liner = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.06, d - 0.06), mat('#fff6e0', { roughness: 0.9 }));
  liner.rotation.x = -Math.PI / 2; liner.position.y = 0.0185; g.add(liner);
  items.forEach((id, i) => {
    const o = menuMesh(id), n = items.length;
    o.position.set(n === 1 ? 0 : -w / 2 + 0.07 + (i * (w - 0.14)) / (n - 1), 0.02, (i % 2 ? -0.03 : 0.03));
    o.scale.multiplyScalar(n > 2 ? 0.8 : 0.9);
    g.add(o);
  });
  return g;
}

/** Keeps one object per named slot, rebuilt only when what it shows changes. */
export class SlotView {
  private slots = new Map<string, { key: string; obj: THREE.Object3D }>();
  constructor(private parent: THREE.Object3D) {}
  show(slot: string, key: string, build: () => THREE.Object3D, pos: THREE.Vector3, yaw = 0) {
    let s = this.slots.get(slot);
    if (!s || s.key !== key) {
      if (s) this.parent.remove(s.obj);
      s = { key, obj: key ? build() : new THREE.Group() };
      this.parent.add(s.obj);
      this.slots.set(slot, s);
    }
    s.obj.position.copy(pos);
    s.obj.rotation.y = yaw;
    return s.obj;
  }
  item(slot: string, it: Item | null, pos: THREE.Vector3, yaw = 0) {
    return this.show(slot, itemKey(it), () => itemMesh(it!), pos, yaw);
  }
}
