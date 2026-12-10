// 3D look of every item (held, on a station, on the pass) + the burger stack on the board.
import * as THREE from 'three';
import { FLAVORS, LAYERS, MENU, MENU_BY_ID, dishLayers, lineId, lineMenu, lineOk, modLabel, modsOf, type Layer, type Mod } from '../data/menu';
import { HE } from '../data/strings';
import type { Board, Item, Throwable, ToGo } from '../sim/types';
import { itemMatches, meatQ, trayDone, vesselKind } from '../sim/sim';
import { burgerWrap, paperSheet } from './wraps';
import { heightOf, model } from './assets';
import { deliveryBox } from './boxes';
import { mopMesh, pickleLayer, rbox, sauceLayer } from './equip';
import { ballsStrainer, pitaDisc, pitaLayer, pitaWrapped, shavedTray, squeezeBottle } from './falafel';
import { basketCarried, friedBox, friesBag, frozenCone, kitMesh, mixTub } from './kits';
import { pistolMesh, revolverMesh, shotgunMesh, uziMesh } from './guns';
const GUN_MESH = { pistol: pistolMesh, revolver: revolverMesh, shotgun: shotgunMesh, uzi: uziMesh };
import { FONT, canvasTex, rtlText } from './canvas';
import { trash } from './trash';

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

export function layerMesh(l: Layer | 'bunBottom' | 'bunTop', tc: string | null): THREE.Object3D {
  switch (l) {
    case 'bunBottom': return tc ? tint(model('bunBottom', 0.13), tc, 0.45) : model('bunBottom', 0.13);
    case 'bunTop': return tc ? tint(model('bunTop', 0.13), tc, 0.45) : model('bunTop', 0.13);
    case 'patty': { const o = model('pattyCooked', 0.125); return o; }
    case 'bacon': { const g = new THREE.Group(); for (const r of [-0.35, 0.4]) { const b = model('kBacon', 0.11); b.rotation.y = r; b.position.y = 0.002; g.add(b); } g.userData.height = 0.012; return g; }
    case 'cheese': return model('cheese', 0.13);
    case 'lettuce': return model('lettuce', 0.14);
    case 'tomato': return model('tomato', 0.11);
    case 'onion': return model('onion', 0.11);
    case 'pickles': return pickleLayer();
    case 'ketchup': case 'mustard': return sauceLayer(LAYERS[l].color);
    case 'hummus': case 'falafel': case 'salad': case 'tahini': case 'amba': case 'schug': case 'eggplant': case 'egg': case 'shawarma': return pitaLayer(l);
  }
}

/** One portion of a topping in the hand (user s41): a burger topping as it goes on the burger (a cheese slice, a
 *  lettuce leaf…); a pita filling in a small steel portion cup. */
export function partMesh(l: Layer): THREE.Object3D {
  if (['cheese', 'lettuce', 'tomato', 'onion', 'pickles'].includes(l)) return layerMesh(l, null);
  const g = new THREE.Group(), steel = mat('#c9ced6', { metalness: 0.75, roughness: 0.3 });
  const pts = [new THREE.Vector2(0, 0), new THREE.Vector2(0.04, 0), new THREE.Vector2(0.052, 0.034), new THREE.Vector2(0.056, 0.036), new THREE.Vector2(0.05, 0.036), new THREE.Vector2(0.037, 0.004), new THREE.Vector2(0, 0.004)];
  const cup = new THREE.Mesh(new THREE.LatheGeometry(pts, 24), steel); cup.castShadow = true; g.add(cup);
  const f = pitaLayer(l); f.scale.setScalar(0.85); f.position.y = 0.026; g.add(f);
  g.userData.height = 0.04;
  return g;
}
/** A sauce's squeeze bottle (ketchup / mustard: the same bottles as in their pans). */
export function bottleMesh(l: Layer): THREE.Object3D {
  const o = l === 'ketchup' || l === 'mustard' ? model(l, 0.16, 'y') : squeezeBottle(LAYERS[l].color);
  o.userData.height = 0.16;
  return o;
}
/** What lies on an assembly tray: the paper sheet, the burger stack on it. */
export function trayStack(paper: boolean, base: Board['base'], layers: Layer[], closed: boolean): THREE.Object3D {
  const g = new THREE.Group();
  if (paper) g.add(paperSheet(0.3, 0.006));
  const st = stackMesh(base, layers, closed); st.position.y = paper ? 0.003 : 0; g.add(st);
  return g;
}

/** Burger stack: bottom bun → layers → top bun (if closed). */
export function stackMesh(base: Board['base'], layers: Layer[], closed: boolean): THREE.Object3D {
  const g = new THREE.Group();
  if (base === 'none') return g;
  let y = 0;
  const add = (o: THREE.Object3D, squash = 0.85) => { o.position.y = y; g.add(o); y += heightOf(o) * squash; };
  add(layerMesh('bunBottom', null));
  for (const l of layers) add(layerMesh(l, null), l === 'lettuce' || l === 'onion' ? 0.5 : 0.8);
  if (closed) add(layerMesh('bunTop', null));
  return g;
}

/** A tall plastic cup (user s42): clear plastic, a red print band, ice cubes (as much as went in), the drink to its
 *  level, a domed lid + a striped straw once it's full. Origin = its bottom. */
const CUPM = { h: 0.15, r0: 0.028, r1: 0.041 };
let cupMats: { plastic: THREE.Material; band: THREE.Material; ice: THREE.Material; lid: THREE.Material; straw: THREE.Material } | null = null;
function plasticCup(it: Extract<Item, { t: 'cup' }>): THREE.Object3D {
  cupMats ??= {
    plastic: new THREE.MeshPhysicalMaterial({ color: '#f3f7f9', roughness: 0.2, transparent: true, opacity: 0.5, side: THREE.DoubleSide, depthWrite: false }),
    band: new THREE.MeshStandardMaterial({ color: '#c3141c', roughness: 0.5 }),
    ice: new THREE.MeshPhysicalMaterial({ color: '#e8f7ff', roughness: 0.1, transparent: true, opacity: 0.8 }),
    lid: new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: 0.2, transparent: true, opacity: 0.6 }),
    straw: new THREE.MeshStandardMaterial({ color: '#e23a3a', roughness: 0.4 }),
  };
  const M = cupMats, { h, r0, r1 } = CUPM, rAt = (y: number) => r0 + ((r1 - r0) * y) / h, g = new THREE.Group();
  const wall = new THREE.Mesh(new THREE.CylinderGeometry(r1, r0, h, 24, 1, true), M.plastic); wall.position.y = h / 2; g.add(wall);
  const bottom = new THREE.Mesh(new THREE.CircleGeometry(r0, 20), M.plastic); bottom.rotation.x = -Math.PI / 2; bottom.position.y = 0.002; g.add(bottom);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(r1, 0.0022, 6, 24), M.plastic); rim.rotation.x = Math.PI / 2; rim.position.y = h; g.add(rim);
  const band = new THREE.Mesh(new THREE.CylinderGeometry(rAt(0.09) + 0.0008, rAt(0.05) + 0.0008, 0.04, 24, 1, true), M.band); band.position.y = 0.07; g.add(band);
  if (it.fill > 0) {
    const hl = h * 0.9 * Math.min(1, it.fill);
    const liq = new THREE.Mesh(new THREE.CylinderGeometry(rAt(hl) - 0.002, r0 - 0.002, hl, 20), mat(FLAVORS[it.flavor ?? 'cola'].color, { transparent: true, opacity: it.flavor === 'vanilla' || it.flavor === 'chocolate' ? 0.97 : 0.88 }));
    liq.position.y = hl / 2 + 0.002; g.add(liq);
  }
  const cubes = Math.round((it.ice ? 1 : it.iceK ?? 0) * 8);
  for (let i = 0; i < cubes; i++) { // ice: piled up in the lower part, floating up in the drink
    const c = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.02, 0.02), M.ice), a = i * 2.4, lay = Math.floor(i / 3);
    c.position.set(Math.cos(a) * 0.013, 0.014 + lay * 0.019 + (it.fill > 0.5 ? 0.03 : 0), Math.sin(a) * 0.013); c.rotation.set(a, a * 0.7, 0); g.add(c);
  }
  const shake = it.flavor === 'vanilla' || it.flavor === 'chocolate'; // a milkshake (user s48): thick, cream on top
  if (shake && it.fill >= 1) {
    const cream = new THREE.Mesh(new THREE.SphereGeometry(r1 - 0.004, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), mat('#fffaf0', { roughness: 0.6 })); cream.scale.y = 0.55; cream.position.y = h * 0.9; g.add(cream);
    const cherry = new THREE.Mesh(new THREE.SphereGeometry(0.008, 10, 8), mat('#d0142a', { roughness: 0.3 })); cherry.position.set(-0.01, h * 0.9 + (r1 - 0.004) * 0.55, 0); g.add(cherry);
  }
  if (it.fill >= 1) { // a domed lid and a straw
    const lid = new THREE.Mesh(new THREE.SphereGeometry(r1 + 0.002, 20, 8, 0, Math.PI * 2, 0, Math.PI / 2), M.lid); lid.scale.y = 0.3; lid.position.y = h; g.add(lid);
    const straw = new THREE.Mesh(new THREE.CylinderGeometry(0.0035, 0.0035, 0.2, 8), M.straw); straw.position.set(0.006, h - 0.02, 0); straw.rotation.z = -0.12; g.add(straw);
  }
  g.userData.height = h;
  return g;
}

export function itemKey(it: Item | null): string {
  if (!it) return '';
  switch (it.t) {
    case 'meat': return `meat:${it.what}:${meatQ(it)}`;
    case 'bun': return 'bun';
    case 'burger': return `burger:${dishOf(it) ?? 'x'}:${it.layers.length}${it.bit ? ':bit' : ''}`;
    case 'fries': return `fries:${it.f ?? ''}${it.bit ? ':bit' : ''}`;
    case 'frybox': return 'frybox';
    case 'piece': return `piece:${it.s}`;
    case 'paper': return 'paper';
    case 'build': return `build:${it.bd.base}:${it.bd.layers.join(',')}:${it.bd.closed}`;
    case 'part': return `part:${it.l}`;
    case 'bottle': return `bottle:${it.l}`;
    case 'flatbread': return 'flatbread';
    case 'vessel': return `vessel:${vesselKind(it.m)}:${it.n}:${it.burnt}:${it.f ?? ''}`;
    case 'kit': return `kit:${it.s}:${Math.min(it.n ?? 0, 24)}`;
    case 'pita': return `pita:${it.layers.join(',')}${it.bit ? ':bit' : ''}`;
    case 'cup': return `cup:${it.ice ? 8 : Math.round((it.iceK ?? 0) * 8)}:${it.flavor}:${it.fill >= 1 ? 'f' : Math.round(it.fill * 5)}`;
    case 'cone': return `cone:${it.flavor}:${it.fill >= 1}`;
    case 'box': return `box:${it.supply}:${it.n ?? 'full'}`;
    case 'extinguisher': return 'ext';
    case 'mop': return 'mop';
    case 'stray': return 'stray';
    case 'trashbag': return `trashbag:${Math.min(4, Math.ceil(it.n / 3))}`;
    case 'tray': return `tray:${it.items.join(',')}`;
    case 'slip': return `slip:${it.tk}`;
    case 'order': return `order:${it.tk}:${it.go ?? ''}:${it.items.map(itemKey).join('|')}`;
    case 'throw': return `throw:${it.what}:${Math.min(it.n, 3)}`;
    case 'spray': return 'spray';
    case 'rifle': return 'rifle';
    case 'gun': return `gun:${it.g}`;
  }
}

/** The menu dish a wrapped burger / pita is (its sticker), or null (not on the menu: a wrong build). */
export function dishOf(it: Item): string | null {
  if (it.t !== 'burger' && it.t !== 'pita') return null;
  const exact = MENU.find((m) => m.kind === it.t && itemMatches(it, m.id));
  if (exact) return exact.id;
  // a dish with a change or two (user s46): the order line it makes, e.g. a classic without pickles
  for (const m of MENU) {
    if (m.kind !== it.t) continue;
    const mods: Mod[] = [];
    let fits = true;
    for (const l of new Set([...m.layers!, ...it.layers])) {
      const a = it.layers.filter((q) => q === l).length, b = m.layers!.filter((q) => q === l).length;
      if (a === b) continue;
      if (a === 0) mods.push({ l, add: false }); else if (a === b + 1) mods.push({ l, add: true }); else { fits = false; break; }
    }
    const line = fits ? lineId(m.id, mods) : '';
    if (line && lineOk(line) && itemMatches(it, line)) return line;
  }
  return null;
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
      const g = new THREE.Group(), b = model('bunBottom', 0.13), t = model('bunTop', 0.13);
      t.position.set(0.14, 0, 0);
      g.add(b, t);
      return g;
    }
    case 'burger': { const d = dishOf(it); return burgerWrap(d ? lineMenu(d)!.he : null); }
    case 'fries': return friedBox(it.f ?? 'fries');
    case 'frybox': return model('friesEmpty', 0.11);
    case 'piece': return it.s === 'fries' || it.s === 'nuggets' || it.s === 'rings' ? friesBag(it.s) : it.s === 'falafelmix' ? mixTub() : frozenCone();
    case 'build': return trayStack(true, it.bd.base, it.bd.layers, it.bd.closed);
    case 'paper': return paperSheet(0.26, 0.03);
    case 'part': return partMesh(it.l);
    case 'bottle': return bottleMesh(it.l);
    case 'flatbread': return pitaDisc();
    case 'vessel': { const k = vesselKind(it.m); return k === 'fryer' ? basketCarried(it.n, it.burnt, it.f) : k === 'ffryer' ? ballsStrainer(it.n, it.burnt) : shavedTray(it.n, it.burnt); }
    case 'kit': return kitMesh(it.s, it.n ?? 0);
    case 'pita': { const d = dishOf(it); return pitaWrapped(it.layers, d ? lineMenu(d)!.he : null); }
    case 'cup': return plasticCup(it);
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
    case 'stray': return servingTray();
    case 'trashbag': return trashBag(it.n);
    case 'tray': return trayMesh(it.items);
    case 'slip': return slipMesh(it.tk, it.want, it.go);
    case 'order': return it.go ? orderBag(it.tk, it.want, it.items, it.go) : orderTray(it.tk, it.want, it.items);
    case 'throw': return throwHeld(it.what, it.n);
    case 'spray': return sprayCan('#e8352b');
    case 'rifle': return rifleMesh();
    case 'gun': { const g = GUN_MESH[it.g](); g.userData.height = 0.15; return g; }
  }
}

/** The sniper rifle (cartoon, a bit chunky): walnut stock, blued barrel with a muzzle brake, a big scope with a
 *  blue lens, bolt handle, magazine. Held at the grip (origin), barrel along +z. */
export function rifleMesh(): THREE.Object3D {
  const g = new THREE.Group();
  const wood = tm('#8b4d24', { roughness: 0.55 }), steel = tm('#2b2f36', { roughness: 0.35, metalness: 0.7 }), black = tm('#16181c', { roughness: 0.6 });
  const box = (w: number, h: number, d: number, mt: THREE.Material, x: number, y: number, z: number, rx = 0) => { const o = rbox(w, h, d, Math.min(w, h, d) * 0.3, mt, x, y - h / 2, z, g); o.rotation.x = rx; return o; };
  const cyl = (r0: number, r1: number, len: number, mt: THREE.Material, x: number, y: number, z: number) => { const o = new THREE.Mesh(new THREE.CylinderGeometry(r1, r0, len, 16), mt); o.rotation.x = Math.PI / 2; o.position.set(x, y, z); g.add(o); return o; };
  box(0.05, 0.12, 0.3, wood, 0, -0.025, -0.3, 0.12); // butt stock
  box(0.052, 0.04, 0.03, black, 0, -0.035, -0.465, 0.12); // butt pad
  box(0.042, 0.065, 0.14, wood, 0, -0.01, -0.09, -0.3); // the wrist / grip
  box(0.05, 0.06, 0.24, steel, 0, 0.02, 0.06); // receiver
  box(0.048, 0.05, 0.3, wood, 0, -0.005, 0.32); // forend
  box(0.03, 0.07, 0.05, black, 0, -0.045, 0.08); // magazine
  const guard = new THREE.Mesh(new THREE.TorusGeometry(0.022, 0.004, 6, 14, Math.PI), steel); guard.rotation.y = Math.PI / 2; guard.rotation.z = Math.PI; guard.position.set(0, -0.012, -0.0); g.add(guard);
  cyl(0.013, 0.012, 0.5, steel, 0, 0.025, 0.62); // barrel
  cyl(0.02, 0.02, 0.06, black, 0, 0.025, 0.89); // muzzle brake
  // the scope
  cyl(0.022, 0.022, 0.24, black, 0, 0.09, 0.07);
  cyl(0.026, 0.034, 0.06, black, 0, 0.09, 0.21); // objective bell
  cyl(0.03, 0.025, 0.05, black, 0, 0.09, -0.07); // eyepiece
  const lens = new THREE.Mesh(new THREE.CircleGeometry(0.03, 20), tm('#4fb4ff', { roughness: 0.05, metalness: 0.2, emissive: '#1a5cff', emissiveIntensity: 0.6 }));
  lens.position.set(0, 0.09, 0.241); g.add(lens);
  for (const z of [-0.01, 0.15]) box(0.02, 0.04, 0.025, steel, 0, 0.065, z);
  const turret = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.02, 12), black); turret.position.set(0, 0.12, 0.07); g.add(turret);
  // bolt handle (right side) with its knob
  const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.06, 8), steel); bolt.rotation.z = Math.PI / 2; bolt.position.set(0.045, 0.03, -0.02); g.add(bolt);
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.011, 10, 8), steel); knob.position.set(0.075, 0.025, -0.02); g.add(knob);
  g.userData.height = 0.15;
  return sh2(g);
}

/** A finished menu item as a 3D model (what the customer gets). */
export function menuMesh(id: string): THREE.Object3D {
  const m = lineMenu(id); // an order line (user s46: with its changes)
  switch (m?.kind) {
    case 'burger': return stackMesh('bun', dishLayers(id), true);
    case 'fries': return itemMesh(m.fry && m.fry !== 'fries' ? { t: 'fries', f: m.fry } : { t: 'fries' });
    case 'shake': return itemMesh({ t: 'cup', ice: false, flavor: m.flavor!, fill: 1 });
    case 'drink': return itemMesh({ t: 'cup', ice: !modsOf(id).some((x) => x.l === 'ice'), flavor: m.flavor!, fill: 1 });
    case 'icecream': return itemMesh({ t: 'cone', flavor: m.flavor!, fill: 1 });
    case 'pita': return pitaWrapped(dishLayers(id));
  }
  return new THREE.Group();
}

// ------------------------------------------------------------------ the serving tray (user s46: "make them look much
// more like serving trays"; then: "one whole tray, the drink's circle printed on the paper at the side, McDonald's
// style, no physical division, so everything fits"): a moulded red plastic tray with a raised rim and hand-grip slots
// at both ends, a paper liner over its whole floor with a cup circle printed near one end. Drinks stand there, the
// food takes the rest (all of it when there's no drink).
export const TRAY = { w: 0.32, d: 0.26 };
/** The liner (the tray's floor inside the rim) and the printed cup circle on it. */
const LINER = { w: TRAY.w - 0.072, d: TRAY.d - 0.028 };
const CUP = { x: -LINER.w / 2 + 0.046, r: 0.036 };
let trayKit: { red: THREE.MeshStandardMaterial; dark: THREE.MeshStandardMaterial; liner: THREE.MeshStandardMaterial; rim: THREE.BufferGeometry; base: THREE.BufferGeometry } | null = null;
function roundRect(x0: number, y0: number, w: number, h: number, r: number, path: THREE.Path = new THREE.Shape()) {
  path.moveTo(x0 + r, y0); path.lineTo(x0 + w - r, y0); path.quadraticCurveTo(x0 + w, y0, x0 + w, y0 + r); path.lineTo(x0 + w, y0 + h - r);
  path.quadraticCurveTo(x0 + w, y0 + h, x0 + w - r, y0 + h); path.lineTo(x0 + r, y0 + h); path.quadraticCurveTo(x0, y0 + h, x0, y0 + h - r);
  path.lineTo(x0, y0 + r); path.quadraticCurveTo(x0, y0, x0 + r, y0);
  return path;
}
function trayParts() {
  if (trayKit) return trayKit;
  const { w, d } = TRAY, flat = (sh: THREE.Shape, depth: number) => { const g = new THREE.ExtrudeGeometry(sh, { depth, bevelEnabled: true, bevelThickness: 0.002, bevelSize: 0.002, bevelSegments: 2, curveSegments: 6 }); g.rotateX(-Math.PI / 2); return g; };
  // the rim: wide at the short ends (with a grip slot through each), narrow along the long sides
  const rimSh = roundRect(-w / 2, -d / 2, w, d, 0.035) as THREE.Shape, end = 0.034, side = 0.012;
  rimSh.holes.push(roundRect(-w / 2 + end, -d / 2 + side, w - 2 * end, d - 2 * side, 0.018, new THREE.Path()));
  for (const sx of [-1, 1]) rimSh.holes.push(roundRect(sx * (w / 2 - end / 2) - 0.006, -0.042, 0.012, 0.084, 0.006, new THREE.Path()));
  const base = flat(roundRect(-w / 2 + 0.004, -d / 2 + 0.004, w - 0.008, d - 0.008, 0.032) as THREE.Shape, 0.005);
  const rim = flat(rimSh, 0.016);
  // the paper liner: cream, a red checker border, the cup circle printed near one end, a faint stamp on the rest
  const PX = 1000; // canvas px per metre
  const tex = canvasTex(Math.round(LINER.w * PX), Math.round(LINER.d * PX), (g, cw, ch) => {
    g.fillStyle = '#fff6e0'; g.fillRect(0, 0, cw, ch);
    const sq = 12;
    for (let x = 0; x < cw; x += sq) for (let y = 0; y < ch; y += sq) {
      if (x >= sq && x < cw - sq && y >= sq && y < ch - sq) continue;
      if ((Math.floor(x / sq) + Math.floor(y / sq)) % 2 === 0) { g.fillStyle = '#d8402c'; g.fillRect(x, y, sq, sq); }
    }
    const cx = (CUP.x + LINER.w / 2) * PX, cy = ch / 2, r = CUP.r * PX;
    g.fillStyle = 'rgba(216,64,44,.12)'; g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.fill(); // the cup's spot
    g.setLineDash([7, 5]); g.strokeStyle = '#d8402c'; g.lineWidth = 3; g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.stroke(); g.setLineDash([]);
    g.fillStyle = 'rgba(216,64,44,.55)'; // a little cup with a straw in it
    g.beginPath(); g.moveTo(cx - 11, cy - 13); g.lineTo(cx + 11, cy - 13); g.lineTo(cx + 8, cy + 15); g.lineTo(cx - 8, cy + 15); g.closePath(); g.fill();
    g.fillRect(cx - 13, cy - 17, 26, 5); g.save(); g.translate(cx + 3, cy - 17); g.rotate(0.35); g.fillRect(-1.5, -14, 3, 14); g.restore();
    const fx = (cx + r + cw - sq) / 2, fy = ch / 2; // a faint stamp in the middle of the food side
    g.strokeStyle = 'rgba(216,64,44,.35)'; g.lineWidth = 3; g.beginPath(); g.arc(fx, fy, 50, 0, Math.PI * 2); g.stroke();
    g.fillStyle = 'rgba(216,64,44,.2)'; g.beginPath(); g.ellipse(fx, fy - 9, 32, 18, 0, Math.PI, 0); g.fill();
    g.fillRect(fx - 34, fy - 5, 68, 11); g.beginPath(); g.ellipse(fx, fy + 8, 32, 11, 0, 0, Math.PI); g.fill();
    rtlText(g, HE.title, fx, fy + 36, 12, 'rgba(160,40,25,.55)', { weight: 900, fit: 84 });
  });
  trayKit = { red: mat('#d8402c', { roughness: 0.42 }), dark: mat('#b8301f', { roughness: 0.55 }), liner: new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9 }), rim, base };
  return trayKit;
}
/** A serving tray (empty); origin = the middle of its underside. */
export function servingTray(liner = true): THREE.Group {
  const K = trayParts(), g = new THREE.Group(), add = (geo: THREE.BufferGeometry, m: THREE.Material, y: number) => { const o = new THREE.Mesh(geo, m); o.position.y = y; o.castShadow = o.receiveShadow = true; g.add(o); return o; };
  add(K.base, K.dark, 0.002); // the floor
  add(K.rim, K.red, 0.002);
  if (liner) { const l = new THREE.Mesh(new THREE.PlaneGeometry(LINER.w, LINER.d), K.liner); l.rotation.x = -Math.PI / 2; l.position.y = 0.0096; l.receiveShadow = true; g.add(l); }
  g.userData.height = 0.02;
  return g;
}
/** Drinks stand on the printed cup circle (a cone of ice cream and a milkshake too); everything else is food. */
export type TraySpot = 'well' | 'food';
export const traySpotOf = (it: Item | string): TraySpot => {
  if (typeof it === 'string') { const k = lineMenu(it)?.kind; return k === 'drink' || k === 'icecream' || k === 'shake' ? 'well' : 'food'; }
  return it.t === 'cup' || it.t === 'cone' ? 'well' : 'food';
};
/** Where item i sits on a tray holding these things (local; s = its scale): one drink on the printed circle (two side
 *  by side along it), the food in rows over the rest of the liner (the whole liner with no drink; a third drink joins
 *  the food). Takeaway bag: inside the bag. */
export function trayItemAt(spots: TraySpot[], i: number, bag = false): { x: number; y: number; z: number; s: number } {
  if (bag) return { x: -0.04 + Math.min(i, 2) * 0.04, y: 0.165 + (i % 2) * 0.015, z: (Math.min(i, 2) - 1) * 0.015, s: 0.55 };
  const cups = spots.map((s, k) => (s === 'well' ? k : -1)).filter((k) => k >= 0).slice(0, 2);
  const w = cups.indexOf(i);
  if (w >= 0) return { x: CUP.x, y: 0.0098, z: cups.length === 1 ? 0 : (w ? 0.048 : -0.048), s: 0.72 };
  const food = spots.map((_, k) => k).filter((k) => !cups.includes(k)), j = food.indexOf(i), m = food.length;
  const x0 = cups.length ? CUP.x + CUP.r + 0.004 : -LINER.w / 2 + 0.006, x1 = LINER.w / 2 - 0.006;
  const z0 = -LINER.d / 2 + 0.006, z1 = LINER.d / 2 - 0.03; // (the slip stands at the far edge)
  const cols = m <= 2 ? Math.max(m, 1) : m <= 4 ? 2 : 3, rows = Math.ceil(m / cols), c = j % cols, r = Math.floor(j / cols);
  const cw = (x1 - x0) / cols, rd = (z1 - z0) / Math.max(rows, 1);
  return { x: x0 + cw * (c + 0.5), y: 0.0098, z: z0 + rd * (r + 0.5), s: m <= 2 ? 0.72 : m <= 4 ? 0.62 : 0.52 };
}
/** Staff meal: a tray with a crew member's order on it. */
export function trayMesh(items: string[]): THREE.Object3D {
  const g = servingTray(), spots = items.map(traySpotOf);
  items.forEach((id, i) => { const o = menuMesh(id), q = trayItemAt(spots, i); o.position.set(q.x, q.y, q.z); o.scale.multiplyScalar(q.s); g.add(o); });
  return g;
}

// ------------------------------------------------------------------ order slips + trays at the pass
const slipTexs = new Map<number, THREE.CanvasTexture>();
/** The printed order slip: the order number and the dishes (×2 for repeats), no recipes. */
function slipTex(tk: number, want: string[], go?: ToGo) {
  let t = slipTexs.get(tk);
  if (t) return t;
  const lines: [string, number][] = [];
  for (const id of want) { const l = lines.find((q) => q[0] === id); if (l) l[1]++; else lines.push([id, 1]); }
  t = canvasTex(256, 340, (g, w, h) => {
    g.fillStyle = '#fffdf6'; g.fillRect(0, 0, w, h);
    g.fillStyle = go ? '#2f7fd8' : '#ff7a3d'; g.fillRect(0, 0, w, 10);
    g.direction = 'ltr'; g.font = `800 70px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#23262f';
    g.fillText(`#${tk}`, go ? w * 0.36 : w / 2, 62);
    if (go) { // a blue takeaway / delivery tag next to the number
      g.fillStyle = '#2f7fd8'; g.beginPath(); g.roundRect(w * 0.62, 34, w * 0.34, 56, 12); g.fill();
      rtlText(g, go === 'courier' ? HE.takeaway.tagCourier : HE.takeaway.tagBag, w * 0.79, 63, 26, '#ffffff', { weight: 800, fit: w * 0.3 });
    }
    g.setLineDash([8, 6]); g.strokeStyle = '#b9b2a2'; g.lineWidth = 3; g.beginPath(); g.moveTo(16, 108); g.lineTo(w - 16, 108); g.stroke(); g.setLineDash([]);
    // a dish per row, its changes (user s46) in small red / green rows under it
    const SUB = 0.6, rows = lines.reduce((a, [id]) => a + 1 + modsOf(id).length * SUB, 0);
    const lh = Math.min(66, 214 / Math.max(1, rows)), fs = Math.min(52, lh * 0.78);
    let top = 138 - lh / 2;
    lines.forEach(([id, n]) => {
      const y = top + lh / 2, base = lineMenu(id);
      rtlText(g, base?.he ?? id, w - 14, y, fs, '#2a2d3a', { weight: 800, align: 'right', fit: n > 1 ? w - 88 : w - 28 });
      if (n > 1) { g.direction = 'ltr'; g.font = `800 ${fs}px ${FONT}`; g.textAlign = 'left'; g.fillStyle = '#e8572a'; g.fillText(`×${n}`, 12, y); }
      top += lh;
      for (const x of modsOf(id)) {
        rtlText(g, modLabel(x, base), w - 30, top + (lh * SUB) / 2, Math.max(16, fs * 0.66), x.add ? '#23853a' : '#cf2f1d', { weight: 800, align: 'right', fit: w - 44 });
        top += lh * SUB;
      }
    });
    // torn bottom edge
    g.fillStyle = 'rgba(0,0,0,0)'; g.globalCompositeOperation = 'destination-out';
    for (let x = 0; x < w; x += 16) { g.beginPath(); g.arc(x + 8, h, 7, 0, Math.PI * 2); g.fill(); }
    g.globalCompositeOperation = 'source-over';
  });
  slipTexs.set(tk, t);
  if (slipTexs.size > 40) { const k = slipTexs.keys().next().value!; slipTexs.get(k)!.dispose(); slipTexs.delete(k); }
  return t;
}
/** A paper slip standing in a little black clip (the text faces +z; turn it to face the reader). */
export function slipMesh(tk: number, want: string[], go?: ToGo): THREE.Object3D {
  const g = new THREE.Group(), w = 0.095, h = w * 340 / 256, tex = slipTex(tk, want, go);
  const paper = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: tex, transparent: true, roughness: 0.9, side: THREE.DoubleSide, emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: 0.15 }));
  paper.position.y = 0.012 + h / 2; paper.rotation.x = -0.12; g.add(paper);
  rbox(0.05, 0.014, 0.02, 0.004, mat('#26282e', { roughness: 0.5 }), 0, 0, 0, g);
  return g;
}
/** The slip stapled flat to a takeaway bag's front (the text faces +z), a staple at its top. */
function slipFlat(tk: number, want: string[], go?: ToGo): THREE.Object3D {
  const g = new THREE.Group(), w = 0.062, h = w * 340 / 256, tex = slipTex(tk, want, go);
  const paper = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: tex, transparent: true, roughness: 0.9, emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: 0.15 }));
  paper.position.y = -h / 2; g.add(paper);
  const staple = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.0025, 0.0025), mat('#c9ced6', { metalness: 0.8, roughness: 0.3 }));
  staple.position.set(0, -0.008, 0.0015); g.add(staple);
  return g;
}
/** Where item i of n sits on a customer's tray / in a takeaway bag (local to the pass slot; s = its scale). */
/** An empty tray waiting on the pass for a receipt (user s45: the trays lie on the counter anyway). */
export const emptyTray = (): THREE.Object3D => servingTray();
/** A customer's tray on the pass: the slip stands on the far edge of the food side facing the cook (-z), the drinks in
 *  the wells, the food on the liner. */
export function orderTray(tk: number, want: string[], items: Item[]): THREE.Object3D {
  const g = servingTray();
  const slip = slipMesh(tk, want); slip.position.set(LINER.w / 2 - 0.05, 0.0098, TRAY.d / 2 - 0.022); slip.rotation.y = Math.PI; g.add(slip);
  const spots = items.map(traySpotOf);
  items.forEach((it, i) => {
    const o = itemMesh(it), q = trayItemAt(spots, i);
    o.position.set(q.x, q.y, q.z);
    o.scale.multiplyScalar(q.s);
    o.userData.dishK = i; // (the fix-up view hides the one it takes apart)
    g.add(o);
  });
  return g;
}

let bagTex: THREE.Texture | null = null;
let bagMats: THREE.Material[] | null = null;
/** The kraft paper of the takeaway bags: the truck's name and a burger stamp printed on it. */
function bagMaterials() {
  if (bagMats) return bagMats;
  bagTex = canvasTex(256, 320, (g, w, h) => {
    g.fillStyle = '#c89a62'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(${Math.random() < 0.5 ? '90,60,30' : '240,220,180'},${Math.random() * 0.12})`; g.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 3, 1); } // fibres
    g.strokeStyle = 'rgba(90,60,30,0.25)'; g.lineWidth = 2; g.beginPath(); g.moveTo(0, 16); g.lineTo(w, 16); g.stroke(); // the fold line
    // a round burger stamp
    const cx = w / 2, cy = 150;
    g.fillStyle = '#b8321f'; g.beginPath(); g.arc(cx, cy, 70, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#ffd04a'; g.beginPath(); g.ellipse(cx, cy - 22, 44, 22, 0, Math.PI, 0); g.fill(); // top bun
    g.fillStyle = '#5a2a12'; g.fillRect(cx - 46, cy - 14, 92, 18); // patty
    g.fillStyle = '#5fbf3a'; g.fillRect(cx - 48, cy + 4, 96, 7); // lettuce
    g.fillStyle = '#ffd04a'; g.beginPath(); g.ellipse(cx, cy + 14, 44, 14, 0, 0, Math.PI); g.fill(); // bottom bun
    rtlText(g, HE.title, w / 2, 258, 30, '#7a2e14', { weight: 900, fit: w - 24 });
  });
  const kraft = new THREE.MeshStandardMaterial({ color: '#ffffff', map: bagTex, roughness: 0.95 });
  const plain = new THREE.MeshStandardMaterial({ color: '#c89a62', roughness: 0.95, side: THREE.DoubleSide });
  bagMats = [plain, plain, plain, plain, kraft, plain]; // the print faces +z
  return bagMats;
}
/** A brown takeaway paper bag (w × d, h tall; the print faces +z). Open: the top stands open; closed: folded down
 *  twice with a staple. */
export function paperBag(closed: boolean, w = 0.16, d = 0.1, h = 0.2): THREE.Group {
  const g = new THREE.Group(), [plain, , , , kraft] = bagMaterials(), t = 0.002;
  const wall = (ww: number, m: THREE.Material, x: number, z: number, ry: number, hh = h) => { const o = new THREE.Mesh(new THREE.BoxGeometry(ww, hh, t), m); o.position.set(x, hh / 2, z); o.rotation.y = ry; o.castShadow = o.receiveShadow = true; g.add(o); return o; };
  const bodyH = closed ? h - 0.03 : h;
  wall(w, kraft, 0, d / 2, 0, bodyH); wall(w, plain, 0, -d / 2, Math.PI, bodyH);
  wall(d, plain, w / 2, 0, Math.PI / 2, bodyH); wall(d, plain, -w / 2, 0, -Math.PI / 2, bodyH);
  const bottom = new THREE.Mesh(new THREE.BoxGeometry(w, t, d), plain); bottom.position.y = t / 2; g.add(bottom);
  if (closed) { // the top folded over twice
    const fold = new THREE.Mesh(new THREE.BoxGeometry(w + 0.004, 0.03, d * 0.35), plain); fold.position.set(0, bodyH + 0.006, d * 0.33); fold.rotation.x = -0.25; g.add(fold);
    const lid = new THREE.Mesh(new THREE.BoxGeometry(w + 0.002, 0.004, d), plain); lid.position.y = bodyH; g.add(lid);
    const staple = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.002, 0.003), mat('#d0d4da', { metalness: 0.8, roughness: 0.3 })); staple.position.set(0, bodyH + 0.012, d / 2 + 0.012); g.add(staple);
  } else { // the rim folded out a little
    for (const s of [1, -1]) { const lip = new THREE.Mesh(new THREE.BoxGeometry(w, 0.012, t), plain); lip.position.set(0, h + 0.004, s * (d / 2 + 0.004)); lip.rotation.x = s * 0.5; g.add(lip); }
  }
  g.userData.height = h;
  return g;
}
/** A takeaway order on the pass: the bag stands open (food inside, the tops peeking out), the slip clipped to its
 *  front; once everything is in, it's folded shut and stapled. */
export function orderBag(tk: number, want: string[], items: Item[], go: ToGo): THREE.Object3D {
  const g = new THREE.Group(), full = trayDone({ t: 'order', tk, want, items });
  const bag = paperBag(full); bag.rotation.y = Math.PI; g.add(bag); // the print faces the cook (-z)
  const slip = slipFlat(tk, want, go); slip.position.set(-0.044, full ? 0.163 : 0.194, -0.0515); slip.rotation.set(0, Math.PI, 0.05); g.add(slip); // stapled to the front's top corner, clear of the stamp
  if (!full) items.slice(0, 3).forEach((it, i) => { // what's inside, peeking out of the top
    const o = itemMesh(it), q = trayItemAt([], i, true); o.scale.multiplyScalar(q.s); o.position.set(q.x, q.y, q.z); o.rotation.y = i * 1.3; o.userData.dishK = i; g.add(o);
  });
  return g;
}

let packTex: THREE.Texture | null = null;
/** A courier's square thermal delivery backpack (teal, a white stripe and "משלוחים" on the back). */
export function courierPack(): THREE.Object3D {
  packTex ??= canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#17a99a'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#ffffff'; g.fillRect(0, h * 0.38, w, h * 0.24);
    rtlText(g, HE.takeaway.tagCourier + 'ים', w / 2, h / 2 + 2, 46, '#17a99a', { weight: 900, fit: w - 30 });
  });
  const side = mat('#17a99a', { roughness: 0.55 }), back = new THREE.MeshStandardMaterial({ map: packTex, roughness: 0.55 });
  const g = new THREE.Group();
  const box = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.42, 0.3), [side, side, side, side, side, back]); // the print faces -z (behind him)
  box.castShadow = true; g.add(box);
  for (const x of [-0.12, 0.12]) { const strap = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.36, 0.02), mat('#20252c')); strap.position.set(x, 0, 0.16); g.add(strap); }
  return g;
}

/** Keeps one object per named slot, rebuilt only when what it shows changes. */
export class SlotView {
  private slots = new Map<string, { key: string; obj: THREE.Object3D }>();
  constructor(private parent: THREE.Object3D) {}
  show(slot: string, key: string, build: () => THREE.Object3D, pos: THREE.Vector3, yaw = 0) {
    let s = this.slots.get(slot);
    if (!s || s.key !== key) {
      if (s) { this.parent.remove(s.obj); trash(s.obj); }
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
  /** What a slot shows now (undefined = never shown). */
  get(slot: string) { return this.slots.get(slot)?.obj; }
}

// ------------------------------------------------------------------ staff meal: things to throw
const tMats = new Map<string, THREE.MeshStandardMaterial>();
const tm = (c: string, o: Partial<THREE.MeshStandardMaterialParameters> = {}) => {
  const k = c + JSON.stringify(o);
  let m = tMats.get(k);
  if (!m) { m = mat(c, o); tMats.set(k, m); }
  return m;
};
const sh = <T extends THREE.Object3D>(o: T) => { o.traverse((m) => { if ((m as THREE.Mesh).isMesh) m.castShadow = true; }); return o; };

/** One throwable, about life size, resting on y = 0 (centre over the origin). */
export function throwMesh(w: Throwable): THREE.Object3D {
  const g = new THREE.Group();
  switch (w) {
    case 'tomato': {
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.045, 18, 12), tm('#d42a1c', { roughness: 0.25 }));
      b.scale.set(1, 0.82, 1); b.position.y = 0.037; g.add(b);
      // green star of sepals + a stem on top
      for (let i = 0; i < 5; i++) {
        const l = new THREE.Mesh(new THREE.ConeGeometry(0.008, 0.03, 4), tm('#3f8a2a'));
        const a = (i / 5) * Math.PI * 2; l.position.set(Math.cos(a) * 0.012, 0.073, Math.sin(a) * 0.012); l.rotation.set(Math.sin(a) * 1.35, 0, -Math.cos(a) * 1.35); g.add(l);
      }
      const st = new THREE.Mesh(new THREE.CylinderGeometry(0.003, 0.004, 0.016, 6), tm('#3f8a2a')); st.position.y = 0.08; g.add(st);
      g.userData.height = 0.075; break;
    }
    case 'egg': {
      const pts: THREE.Vector2[] = [];
      for (let i = 0; i <= 16; i++) { const t = i / 16, a = t * Math.PI; pts.push(new THREE.Vector2(Math.sin(a) * 0.026 * (1 - 0.22 * t), -Math.cos(a) * 0.034)); }
      const e = new THREE.Mesh(new THREE.LatheGeometry(pts, 16), tm('#f4e9d6', { roughness: 0.55 }));
      e.position.y = 0.034; g.add(e); g.userData.height = 0.068; break;
    }
    case 'chicken': { // a yellow rubber chicken: long body, limp neck, red comb, orange beak, skinny legs
      const Y = tm('#f2c418', { roughness: 0.4 }), O = tm('#ee7d16', { roughness: 0.45 }), R = tm('#d8261b', { roughness: 0.45 });
      const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.045, 0.12, 6, 12), Y); body.rotation.z = Math.PI / 2; body.position.y = 0.05; g.add(body);
      const neck = new THREE.Mesh(new THREE.CapsuleGeometry(0.018, 0.1, 4, 8), Y); neck.position.set(0.12, 0.08, 0); neck.rotation.z = -0.9; g.add(neck);
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.03, 12, 10), Y); head.position.set(0.17, 0.12, 0); g.add(head);
      const beak = new THREE.Mesh(new THREE.ConeGeometry(0.012, 0.04, 8), O); beak.rotation.z = -Math.PI / 2; beak.position.set(0.205, 0.115, 0); g.add(beak);
      for (let i = 0; i < 3; i++) { const c = new THREE.Mesh(new THREE.SphereGeometry(0.011, 8, 6), R); c.position.set(0.155 + i * 0.013, 0.148 - i * 0.003, 0); g.add(c); }
      const wat = new THREE.Mesh(new THREE.SphereGeometry(0.009, 8, 6), R); wat.position.set(0.19, 0.093, 0); wat.scale.y = 1.6; g.add(wat);
      for (const s of [-1, 1]) {
        const eye = new THREE.Mesh(new THREE.SphereGeometry(0.006, 6, 5), tm('#111111')); eye.position.set(0.178, 0.128, s * 0.025); g.add(eye);
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.09, 5), O); leg.position.set(-0.08, 0.04, s * 0.02); leg.rotation.z = 1.1; g.add(leg);
        const foot = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.004, 0.025), O); foot.position.set(-0.125, 0.02, s * 0.02); g.add(foot);
      }
      const tail = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.05, 8), Y); tail.rotation.z = Math.PI / 2 + 0.5; tail.position.set(-0.115, 0.075, 0); g.add(tail);
      g.userData.height = 0.16; break;
    }
    case 'roll': { // toilet roll: a soft white tube with a cardboard core and a loose tail of paper
      const W = tm('#f7f5ef', { roughness: 0.95 });
      const outer = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.1, 22, 1, true), W); outer.position.y = 0.05; g.add(outer);
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.02, 0.055, 22), W);
      for (const y of [0.1, 0.0005]) { const r = ring.clone(); r.rotation.x = y > 0.05 ? -Math.PI / 2 : Math.PI / 2; r.position.y = y; g.add(r); }
      const core = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.1, 14, 1, true), tm('#b48a5a', { side: THREE.DoubleSide })); core.position.y = 0.05; g.add(core);
      const tail = new THREE.Mesh(new THREE.PlaneGeometry(0.09, 0.14), tm('#f7f5ef', { roughness: 0.95, side: THREE.DoubleSide }));
      tail.position.set(0.056, 0.03, 0.02); tail.rotation.set(0, Math.PI / 2, 0.15); g.add(tail);
      g.userData.height = 0.1; break;
    }
    case 'flipflop': { // a blue flip-flop: rounded sole, white Y strap
      const s = new THREE.Shape();
      s.moveTo(0, -0.12); s.bezierCurveTo(0.05, -0.12, 0.045, -0.02, 0.04, 0.02); s.bezierCurveTo(0.038, 0.09, 0.05, 0.13, 0, 0.13);
      s.bezierCurveTo(-0.05, 0.13, -0.045, 0.09, -0.042, 0.02); s.bezierCurveTo(-0.045, -0.02, -0.05, -0.12, 0, -0.12);
      const sole = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: 0.018, bevelEnabled: true, bevelSize: 0.004, bevelThickness: 0.004, bevelSegments: 2 }), tm('#2f7fd6', { roughness: 0.6 }));
      sole.rotation.x = -Math.PI / 2; sole.position.y = 0.004; g.add(sole);
      const strap = tm('#ffffff', { roughness: 0.5 });
      const toe = new THREE.Vector3(0, 0.024, -0.085);
      for (const sd of [-1, 1]) {
        const end = new THREE.Vector3(sd * 0.042, 0.024, 0.01), mid = toe.clone().lerp(end, 0.5); mid.y = 0.05;
        const tube = new THREE.Mesh(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(toe, mid, end), 10, 0.006, 6), strap); g.add(tube);
      }
      g.userData.height = 0.05; break;
    }
    case 'balloon': { // a water balloon: a wobbly teardrop of thin pink rubber with a knot
      const pts: THREE.Vector2[] = [];
      for (let i = 0; i <= 18; i++) { const t = i / 18, a = t * Math.PI; pts.push(new THREE.Vector2(Math.sin(a) * 0.055 * (1 - 0.35 * t * t), -Math.cos(a) * 0.055)); }
      const b = new THREE.Mesh(new THREE.LatheGeometry(pts, 18), tm('#ff5fa8', { roughness: 0.15, transparent: true, opacity: 0.85 }));
      b.position.y = 0.05; b.scale.set(1.1, 0.85, 1); g.add(b);
      const knot = new THREE.Mesh(new THREE.SphereGeometry(0.008, 8, 6), tm('#e04590')); knot.position.y = 0.105; g.add(knot);
      g.userData.height = 0.11; break;
    }
    case 'can': { // a crushed soda can (an ars' drink): red body squashed in the middle, silver top and bottom
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.033, 0.033, 0.1, 18, 4), tm('#d8231f', { roughness: 0.3, metalness: 0.6 }));
      const pos = body.geometry.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < pos.count; i++) { const y = pos.getY(i), k = 1 - 0.38 * Math.max(0, 1 - Math.abs(y) / 0.03); pos.setX(i, pos.getX(i) * k); pos.setZ(i, pos.getZ(i) * (0.75 + 0.25 * k)); }
      body.geometry.computeVertexNormals(); body.rotation.z = 0.15; body.position.y = 0.05; g.add(body);
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.0335, 0.0335, 0.022, 18), tm('#f4f1e8', { roughness: 0.5 })); band.position.y = 0.072; band.rotation.z = 0.15; g.add(band);
      for (const y of [0.002, 0.098]) { const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.03, 0.006, 18), tm('#c9ccd3', { roughness: 0.25, metalness: 0.9 })); lid.position.set(-y * 0.15, y, 0); lid.rotation.z = 0.15; g.add(lid); }
      g.userData.height = 0.1; break;
    }
    case 'burger': { // the ars' order, thrown back through the hatch
      const b = stackMesh('bun', ['patty', 'cheese', 'lettuce', 'tomato'], true); g.add(b);
      g.userData.height = (b.userData.height as number | undefined) ?? 0.1; break;
    }
  }
  if (w !== 'tomato' && w !== 'egg' && w !== 'burger') { g.scale.setScalar(1.3); g.userData.height *= 1.3; } // junk: a bit bigger than life, easy to spot
  return sh(g);
}
/** In the hand: up to 3 tomatoes / eggs bunched together, or the piece of junk. */
function throwHeld(w: Throwable, n: number): THREE.Object3D {
  if (w !== 'tomato' && w !== 'egg') return throwMesh(w);
  const g = new THREE.Group(), k = Math.min(3, n), spots = [[0, 0], [0.06, 0.02], [0.025, -0.055]];
  for (let i = 0; i < k; i++) { const o = throwMesh(w); o.position.set(spots[i][0] - 0.02, 0, spots[i][1] + 0.01); o.rotation.y = i * 1.7; g.add(o); }
  g.userData.height = w === 'egg' ? 0.068 : 0.075;
  return g;
}

/** A spray paint can (standing on y = 0): coloured body + label band, a shoulder, a white cap with a nozzle. */
export function sprayCan(col: string): THREE.Object3D {
  const g = new THREE.Group(), r = 0.032, h = 0.17;
  const body = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 20), tm(col, { roughness: 0.3, metalness: 0.4 })); body.position.y = h / 2; g.add(body);
  const band = new THREE.Mesh(new THREE.CylinderGeometry(r + 0.001, r + 0.001, 0.05, 20), tm('#f4f1e8', { roughness: 0.6 })); band.position.y = h * 0.45; g.add(band);
  const sh = new THREE.Mesh(new THREE.SphereGeometry(r, 20, 8, 0, Math.PI * 2, 0, Math.PI / 2), tm('#b9bcc4', { roughness: 0.25, metalness: 0.8 })); sh.position.y = h; sh.scale.y = 0.45; g.add(sh);
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.012, 0.022, 12), tm('#ffffff', { roughness: 0.4 })); cap.position.y = h + 0.022; g.add(cap);
  const nz = new THREE.Mesh(new THREE.CylinderGeometry(0.003, 0.003, 0.01, 6), tm('#222222')); nz.rotation.x = Math.PI / 2; nz.position.set(0, h + 0.027, 0.011); g.add(nz);
  return sh2(g);
}
const sh2 = <T extends THREE.Object3D>(o: T) => { o.traverse((m) => { if ((m as THREE.Mesh).isMesh) m.castShadow = true; }); return o; };

/** The kitchen trash's bag, tied at the top (user s50): black, fuller with more in it. Origin = its bottom. */
export function trashBag(n: number): THREE.Object3D {
  const g = new THREE.Group(), k = 0.75 + Math.min(1, n / 12) * 0.35, m = mat('#1c1e22', { roughness: 0.32, metalness: 0.05 });
  const pts: THREE.Vector2[] = [];
  for (let i = 0; i <= 12; i++) { const t = i / 12, y = t * 0.36; pts.push(new THREE.Vector2((t < 0.8 ? 0.02 + Math.sin(Math.min(1, t / 0.75) * Math.PI * 0.62) * 0.15 : 0.13 * (1 - (t - 0.8) / 0.2) + 0.02) * k, y * k)); }
  const body = new THREE.Mesh(new THREE.LatheGeometry(pts, 14), m); body.castShadow = true; g.add(body);
  for (const a of [-0.5, 0.6]) { // the tied ends
    const e = new THREE.Mesh(new THREE.ConeGeometry(0.025 * k, 0.08 * k, 6), m);
    e.position.set(Math.sin(a) * 0.02, 0.38 * k, Math.cos(a) * 0.01); e.rotation.z = -a; g.add(e);
  }
  g.userData.height = 0.4 * k;
  return g;
}
