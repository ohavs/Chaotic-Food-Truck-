// The food truck: body, kitchen and every station's static props. Procedural boxes for the kitchen (exact sizes),
// pack models for the food and decoration.
import * as THREE from 'three';
import { DUMPSTER, MOP_AT, CAB, CABS, CAB_SHELF, CARAVAN, COLD, CREW_ON, BASKETS, BELL, HORN, PUSH, BIN_DX, BIN_LAYERS, XPAN_IDS, X_LAYERS, RACK, FLOOR, BIN_RACK, GRILL, KIOSK, LOCKERS, PASS, PBIN_DX, SHED, SHED_EXT, SHED_UP, SPRINKLER_Z, STATIONS, TRUCK, WELLS, X, YARD, type Station } from '../data/layout';
import { YARD_BUILD, shedBuilding, dumpster, type YardUnit } from './storage';
import { servingTray } from './items';
import { LAYERS, MENU, PITA_LAYERS, SUPPLY_KEYS, type Layer, type Supply } from '../data/menu';
import { cabinet, type Cabinet } from './fridges';
import { falafelFryer, pitaPanFill, shawarmaSpit, type FalafelFryerView, type SpitView } from './falafel';
import { HE } from '../data/strings';
import { model } from './assets';
import { buildExterior } from './exterior';
import type { CabInside } from './cab';
import { hornButton, prankBasket, pushMark, serviceBell } from './pranks';
import { layerThumb } from './thumbs';
import { orderBoard } from './orderBoard';
import type { State } from '../sim/types';
import { canvasTex, redraw, roundRect, rtlText, stripeTex, tileTex } from './canvas';
import { EM, rbox, drawLockerPortrait, butcherBlock, coldUnit, cuttingBoard, drawPanTag, fryBasket, fryer, griddle, heatLamp, ingredientPan, managerTablet, panRail, posTerminal, slipPrinter, vintageFountain, fryHolder, boxCaddy, paperTray, roundTray, softServe, type PanView, mopBucket, lockerBank, drawLockerPlate, ceilingSafety, orderKiosk, type SafetyView } from './equip';

export { FLOOR }; // the kitchen floor is this high above the promenade (data/layout)

const mat = (color: string | number, o: Partial<THREE.MeshStandardMaterialParameters> = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.7, ...o });
export const M = {
  paint: mat('#ff7a3d', { roughness: 0.45 }),
  paint2: mat('#ffd23f', { roughness: 0.45 }),
  inner: mat('#f6eedd'),
  steel: mat('#3bb3a6', { metalness: 0.12, roughness: 0.34 }), // painted (user s46: no grey)
  darkSteel: mat('#1f7f7a', { metalness: 0.12, roughness: 0.4 }),
  black: mat('#1d1f24'),
  tire: mat('#22242a', { roughness: 0.9 }),
  glass: mat('#7fb6d9', { metalness: 0.2, roughness: 0.1, transparent: true, opacity: 0.55 }),
  cabinet: mat('#e9e2d2'),
  wood: mat('#a4703f'),
  red: mat('#e23b2e'),
  white: mat('#ffffff'),
  oil: mat('#d9a032', { roughness: 0.15, metalness: 0.1, emissive: '#3a2400' }),
  glow: mat('#ff9a3a', { emissive: '#ff6a00', emissiveIntensity: 1.6 }),
  screen: mat('#1a2a3a', { emissive: '#3aa0ff', emissiveIntensity: 0.7 }),
};

function box(w: number, h: number, d: number, m: THREE.Material | THREE.Material[], x: number, y: number, z: number, parent?: THREE.Object3D) {
  const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
  b.position.set(x, y + h / 2, z);
  b.castShadow = b.receiveShadow = true;
  parent?.add(b);
  return b;
}
/** A box between two corners, y = bottom. Face materials: [+x, -x, +y, -y, +z, -z]. */
function slab(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, m: THREE.Material | THREE.Material[], parent: THREE.Object3D) {
  return box(x1 - x0, y1 - y0, z1 - z0, m, (x0 + x1) / 2, y0, (z0 + z1) / 2, parent);
}
const cyl = (r: number, h: number, m: THREE.Material, seg = 16) => { const c = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, seg), m); c.castShadow = c.receiveShadow = true; return c; };

export interface TruckView {
  group: THREE.Group;
  solids: THREE.Object3D[]; // camera collision
  roof: THREE.Object3D;
  shutter: THREE.Mesh;
  sign: THREE.CanvasTexture;
  signMat: THREE.MeshStandardMaterial; // its glow pulses while it's the next thing to do (game.ts)
  menuBoard: THREE.CanvasTexture;
  pans: Record<string, PanView>;
  baskets: THREE.Group[];
  oil: THREE.Mesh[];
  heatLamps: THREE.Object3D[];
  interiorLight: THREE.PointLight;
  safety: SafetyView; // smoke detector + the sprinkler on its ceiling rail
  ffryer: FalafelFryerView; // the falafel corner's round fryer
  spit: SpitView; // the falafel corner's shawarma spit
  kiosk: THREE.Object3D; // the staff-meal order kiosk (shown only during the meal)
  pranks: THREE.Object3D; // the staff-meal prank baskets (shown only during the meal)
  pushMarks: THREE.Object3D; // staff meal: hand prints on the long sides where the crew pushes to rock the truck
  bell: THREE.Object3D; // the order bell on the hatch sill (it jumps when rung)
  horn: THREE.Object3D; // the horn button by the cab window (staff meal)
  cab: CabInside; // the cab's inside (seats, steering wheel: press() = the horn pad dips)
  rockParts: THREE.Object3D[]; // the parts of the model that rock with the truck (its body, not the yard / lockers)
  anchor: (id: string) => THREE.Vector3;
  /** Parts that exist only while their station is on (bought / its level reached): game.ts shows / hides them. */
  gated: { o: THREE.Object3D; id: string; not?: boolean }[]; // not: shown while the station is NOT on (a filler where its unit goes)
  setSign: (open: boolean) => void;
  setSignIf: (open: boolean) => void;
  /** The menu board outside: the shift's dishes (menu ids). */
  setMenu: (ids: string[]) => void;
  setBin: (id: string, n: number, max: number, out?: boolean) => void; // out: its sauce bottle is in somebody's hand (one fewer shown)
  /** An extra pan on the burger rack (user s50): what's in it (null = empty, no sign) and how much. */
  setXPan: (id: string, l: Layer | null, n: number, max: number) => void;
  /** The cabinets under the counters (layout CABS, user s44): cab id → its door (setOpen 0…1). */
  cabs: Map<string, Cabinet>;
  /** Locker i's name plate (null name = a free locker). */
  setLocker: (i: number, name: string | null, color: number) => void;
  /** Locker i's door portrait (color null = a free locker: no picture; img null = a silhouette while it loads). */
  setPortrait: (i: number, img: CanvasImageSource | null, color: number | null, flag: CanvasImageSource | null) => void;
  /** Storage: the shed and which units are bought (shown) and how full each is (0…1 of its extra room). */
  setYard: (owned: string[], fill: Record<string, number>) => void;
  /** The local player is inside the shed: its roof hides so the camera sees in. */
  setShedInside: (inside: boolean) => void;
  /** The kitchen order boards show the open orders. */
  setOrders: (S: State) => void;
}

const icons = new Map<string, HTMLImageElement>();
/** The ingredient's icon (rendered from its 3D model), loaded once; `onload` redraws a tile when it arrives. */
function panIcon(l: Layer | 'bun', onload?: () => void) {
  let im = icons.get(l);
  if (!im) { im = new Image(); im.src = layerThumb(l); icons.set(l, im); }
  if (!im.complete && onload) im.addEventListener('load', onload, { once: true });
  return im;
}

export function buildTruck(): TruckView {
  const g = new THREE.Group();
  const T = TRUCK, F = FLOOR, solids: THREE.Object3D[] = [];
  const W = (o: THREE.Mesh) => { solids.push(o); return o; };
  const out = M.paint, inn = M.inner;

  // floor (chassis, wheels, livery, cab: exterior.ts)
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(T.maxX - T.minX, T.maxZ - T.minZ), new THREE.MeshStandardMaterial({ map: tileTex('#e9e9e9', '#2f3540', 8, [Math.round((T.maxX - T.minX) * 1.15), Math.round((T.maxZ - T.minZ) * 1.15)]), roughness: 0.5 }));
  floor.rotation.x = -Math.PI / 2; floor.position.y = F + 0.002; floor.receiveShadow = true;
  g.add(floor);

  // walls (outer face = paint)
  const H = T.height, w = T.wall, hz = T.hatch;
  const north = [out, out, out, inn, inn, out], south = [out, out, out, inn, out, inn];
  W(slab(T.minX - w, T.maxX + w, F, F + H, T.minZ - w, T.minZ, north, g));
  W(slab(T.minX - w, T.maxX + w, F, F + hz.y0, T.maxZ, T.maxZ + w, south, g));
  W(slab(T.minX - w, T.maxX + w, F + hz.y1, F + H, T.maxZ, T.maxZ + w, south, g));
  W(slab(T.minX - w, hz.x0, F + hz.y0, F + hz.y1, T.maxZ, T.maxZ + w, south, g));
  W(slab(hz.x1, T.maxX + w, F + hz.y0, F + hz.y1, T.maxZ, T.maxZ + w, south, g));
  const eastM = [out, inn, out, out, out, out], cdoor = CAB.door; // east wall: a doorway into the cab
  W(slab(T.maxX, T.maxX + w, F, F + H, T.minZ, cdoor.z0, eastM, g));
  W(slab(T.maxX, T.maxX + w, F, F + H, cdoor.z1, T.maxZ, eastM, g));
  W(slab(T.maxX, T.maxX + w, F + cdoor.h, F + H, cdoor.z0, cdoor.z1, eastM, g));
  const westM = [inn, out, out, out, out, out];
  W(slab(T.minX - w, T.minX, F, F + H, T.minZ, T.door.z0, westM, g));
  W(slab(T.minX - w, T.minX, F, F + H, T.door.z1, T.maxZ, westM, g));
  W(slab(T.minX - w, T.minX, F + 2.1, F + H, T.door.z0, T.door.z1, westM, g));
  const ext = buildExterior(g, F);
  const roof = ext.roof;
  solids.push(...ext.solids);
  // ceiling light tube
  const tube = box((T.maxX - T.minX) * 0.5, 0.05, 0.12, mat('#fffbe8', { emissive: '#fff3cc', emissiveIntensity: 1.2 }), 0, F + H - 0.06, 0, g);
  tube.castShadow = false;
  const interiorLight = new THREE.PointLight('#ffe7bd', 9, 9, 1.6);
  interiorLight.position.set(0, F + H - 0.25, 0);
  g.add(interiorLight);
  // smoke detector + the hunting sprinkler on a red pipe along the ceiling, a "no smoking" sign by the back door
  const safety = ceilingSafety(T.minX + 0.2, T.maxX - 0.2, F + H - 0.005, SPRINKLER_Z, (T.maxX - T.minX) * 0.28, 0.3, HE.smoke.beep);
  safety.sign.position.set(T.minX + 0.012, F + 1.62, T.door.z1 + 0.32);
  safety.sign.rotation.y = Math.PI / 2;
  g.add(safety.group);

  // back door: a framed doorway, the door (window, handle, kick plate) swung open on its hinges against the back
  // wall, a lit exit sign over it inside, + the ramp down
  const E0 = EM(), dz0 = T.door.z0, dz1 = T.door.z1, dh = 2.1, xw = T.minX - w;
  for (const z of [dz0 - 0.03, dz1 + 0.03]) { box(0.14, dh + 0.04, 0.06, E0.steelDark, T.minX - w / 2, F, z, g); }
  box(0.14, 0.06, dz1 - dz0 + 0.12, E0.steelDark, T.minX - w / 2, F + dh, (dz0 + dz1) / 2, g);
  box(0.16, 0.03, dz1 - dz0, E0.steel, T.minX - w / 2, F - 0.01, (dz0 + dz1) / 2, g); // the threshold
  const dw = dz1 - dz0 + 0.02, leaf = new THREE.Group(); // hinged on the south side of the opening, outside
  leaf.position.set(xw - 0.03, F, dz1 + 0.02); leaf.rotation.y = Math.PI / 2 - 0.22; // (local −x = across the opening when shut: swung out to +z, nearly flat on the back wall) g.add(leaf);
  rbox(dw, dh - 0.02, 0.05, 0.02, out, -dw / 2, 0.01, 0, leaf);
  const dwin = new THREE.Mesh(new THREE.PlaneGeometry(dw * 0.5, 0.42), new THREE.MeshStandardMaterial({ color: '#bfe2f2', metalness: 0.3, roughness: 0.05, transparent: true, opacity: 0.45 }));
  for (const s of [-1, 1]) { const q = dwin.clone(); q.position.set(-dw / 2, 1.55, s * 0.031); if (s < 0) q.rotation.y = Math.PI; leaf.add(q); }
  rbox(dw * 0.5 + 0.06, 0.48, 0.056, 0.015, E0.black, -dw / 2, 1.31, 0, leaf).scale.z = 0.98;
  rbox(dw - 0.08, 0.22, 0.056, 0.01, E0.steel, -dw / 2, 0.06, 0, leaf); // kick plate
  for (const s of [-1, 1]) { const hd = rbox(0.14, 0.025, 0.03, 0.01, E0.chrome, -dw + 0.12, 1.0, s * 0.045, leaf); void hd; }
  for (const y of [0.3, 1.0, 1.75]) { const hg = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.12, 10), E0.chrome); hg.position.set(0.01, y, 0); leaf.add(hg); }
  const exitTex = canvasTex(256, 96, (c, cw, ch) => {
    roundRect(c, 4, 4, cw - 8, ch - 8, 14); c.fillStyle = '#18a853'; c.fill(); c.lineWidth = 6; c.strokeStyle = '#eafff1'; c.stroke();
    rtlText(c, HE.truck.exit, cw / 2, ch / 2 + 4, 52, '#ffffff', { weight: 900 });
  });
  const exitSign = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.16), new THREE.MeshStandardMaterial({ map: exitTex, emissive: '#ffffff', emissiveMap: exitTex, emissiveIntensity: 0.55 }));
  exitSign.rotation.y = Math.PI / 2; exitSign.position.set(T.minX + 0.012, F + dh + 0.16, (dz0 + dz1) / 2); g.add(exitSign);
  const ramp = box(1.1, 0.06, 0.95, M.darkSteel, T.minX - 0.55, F / 2 - 0.03, (T.door.z0 + T.door.z1) / 2, g);
  ramp.rotation.z = Math.atan2(F, 1.0);

  // hatch: outside ledge, rolling shutter, awning
  box(hz.x1 - hz.x0 + 0.2, 0.06, 0.32, M.steel, (hz.x0 + hz.x1) / 2, F + hz.y0 - 0.06, T.maxZ + w + 0.13, g);
  const shutter = box(hz.x1 - hz.x0, hz.y1 - hz.y0, 0.03, mat('#ffffff', { metalness: 0.2, roughness: 0.4, map: stripeTex('#2f9f95', '#44bdb0', 24) }), (hz.x0 + hz.x1) / 2, F + hz.y0, T.maxZ + w + 0.02, g);
  (shutter.material as THREE.MeshStandardMaterial).map!.rotation = Math.PI / 2;
  const awn = new THREE.Mesh(new THREE.PlaneGeometry(hz.x1 - hz.x0 + 0.6, 1.1), new THREE.MeshStandardMaterial({ map: stripeTex('#e23b2e', '#ffffff', 12), side: THREE.DoubleSide }));
  awn.position.set((hz.x0 + hz.x1) / 2, F + H - 0.25, T.maxZ + 0.55);
  awn.rotation.x = -Math.PI / 2 + 0.55;
  awn.castShadow = true;
  g.add(awn);

  // ---------------------------------------------------------- kitchen
  const top = F + T.counterH;
  // the counters' cabinets, with holes where a cold unit is built in (user s41: the trays live inside, behind glass)
  const E = EM(), cab6 = [M.cabinet, M.cabinet, M.cabinet, M.cabinet, M.cabinet, M.cabinet];
  // the cabinets under both counters (layout CABS, user s44: a few glass-door freezers, the rest plain doors for dry
  // goods); the base runs round them
  const reach = CABS.filter((c) => c.id !== 'cabF');
  const run = (z0: number, z1: number, holes: { x: number; w: number }[]) => { // the base, x by x around the holes
    let x0 = T.minX;
    for (const h of [...holes].sort((a, b) => a.x - b.x)) { if (h.x - h.w / 2 > x0) slab(x0, h.x - h.w / 2, F, top - 0.04, z0, z1, cab6, g); x0 = h.x + h.w / 2; }
    slab(x0, T.maxX, F, top - 0.04, z0, z1, cab6, g);
  };
  // back counter run
  run(T.minZ, T.backFront, [COLD.fridge, COLD.freezer, ...reach.filter((r) => r.side === 'back')]);
  slab(T.minX, T.maxX, top - 0.04, top, T.minZ, T.backFront + 0.02, butcherBlock(T.maxX - T.minX, T.backFront - T.minZ), g); // wood (user s41b)
  // hatch counter run
  run(T.hatchFront, T.maxZ, [COLD.cones, ...reach.filter((r) => r.side === 'hatch')]);
  slab(T.minX, T.maxX, top - 0.04, top, T.hatchFront - 0.02, T.maxZ, butcherBlock(T.maxX - T.minX, T.maxZ - T.hatchFront), g);
  const gated: { o: THREE.Object3D; id: string; not?: boolean }[] = [];
  const gate = (o: THREE.Object3D, id: string, not = false) => { gated.push({ o, id, not }); return o; };
  const coldDoors = new Map<string, Cabinet>();
  // the cold units: the fridge (patty / bacon trays on its shelf, a new truck's carton under it), the fries' freezer,
  // the frozen cones' freezer under the hatch counter (only with the spit; a plain cabinet fills its place before)
  for (const [k, u] of Object.entries(COLD)) {
    const hatch = u.side === 'hatch', d = (hatch ? T.maxZ - T.hatchFront : T.backFront - T.minZ) - 0.01, fz = hatch ? T.hatchFront : T.backFront;
    const cu = coldUnit(u.w, top - 0.04 - F, d, u.temp, u.shelf);
    cu.position.set(u.x, F, fz); if (hatch) cu.rotation.y = Math.PI;
    g.add(cu);
    coldDoors.set(k, { group: cu, leaf: cu.userData.leaf as THREE.Object3D, w: u.w, h: top - 0.04 - F, setOpen: cu.userData.setOpen as (k: number) => void });
    if (k === 'cones') {
      gate(cu, 'kit_shawarma');
      const ri = cabinet(u.w, top - 0.04 - F, d, false, CAB_SHELF); ri.group.position.set(u.x, F, fz); ri.group.rotation.y = Math.PI; // a plain one
      g.add(gate(ri.group, 'kit_shawarma', true));
    }
  }
  const cabs = new Map<string, Cabinet>();
  for (const r of reach) {
    const hatch = r.side === 'hatch', cb = cabinet(r.w, top - 0.04 - F, r.d, r.cold, CAB_SHELF);
    cb.group.position.set(r.x, F, r.front); if (hatch) cb.group.rotation.y = Math.PI;
    g.add(cb.group); cabs.set(r.id, cb);
  }
  for (const [k, d] of coldDoors) cabs.set(k, d); // the fridge / freezers' doors too (by their DOORS id)

  // grill (flat-top) + hood
  const gx = GRILL.x;
  const grd = griddle(GRILL.w, GRILL.d, 0.06); grd.position.set(gx, top, GRILL.z); g.add(grd);
  const hood = model('hood', 0.55, 'y'); hood.position.set(gx, F + 1.92, T.minZ + 0.3); g.add(hood);


  // ingredient racks: open steel pans on a raised stand, tilted towards the cook, filled with the real ingredient
  // (pieces = stock); a sign tile on the wall above each pan (icon + name + count). One for the burger board, one for
  // the falafel corner's pita board.
  const pans: Record<string, PanView> = {};
  const xpans: Record<string, { vars: Record<string, PanView>; tile: THREE.Mesh; cur: string | null }> = {};
  const tiles = new THREE.Group(); g.add(tiles);
  /** One stretch of a rack. `ends` = where its stand starts / stops (two stretches meet halfway between their pans);
   *  `always` = its pans stay there empty while not unlocked yet (only the wall tile waits). */
  const buildRack = (sts: Station[], dx: number, fill?: (l: Layer, w: number, d: number) => THREE.Object3D[], gid?: string, ends?: [number | null, number | null], always = false): [number, number, number] => {
    const R = BIN_RACK, pw = dx - 0.006, pd = R.d, outer = g;
    { const rg = new THREE.Group(); outer.add(rg); if (gid) gate(rg, gid); return rackInto(rg); }
    function rackInto(g: THREE.Group): [number, number, number] {
    const rx0 = ends?.[0] ?? sts[0].x - pw / 2 - 0.02, rx1 = ends?.[1] ?? sts[sts.length - 1].x + pw / 2 + 0.02, rz = sts[0].z;
    // stand: a steel block under the tilted rail, its top following the tilt (back edge higher)
    const backRise = (pd / 2) * Math.sin(R.tilt);
    rbox(rx1 - rx0, R.lift, pd + 0.02, 0.01, E.steel, (rx0 + rx1) / 2, top, rz, g);
    rbox(rx1 - rx0, R.lift + backRise * 2 + 0.03, 0.04, 0.008, E.steel, (rx0 + rx1) / 2, top, rz - pd / 2 - 0.005, g);
    const rack = new THREE.Group();
    rack.position.set(0, top + R.lift, rz + 0.01);
    rack.rotation.x = R.tilt;
    g.add(rack);
    rack.add(panRail(rx0 + (ends?.[0] != null ? 0 : 0.02), rx1 - (ends?.[1] != null ? 0 : 0.02), pd));
    const tileW = pw - 0.014, tileH = tileW * 1.2;
    sts.forEach((st) => {
      if (XPAN_IDS.includes(st.id)) { // an extra pan (user s50): one look per topping it may hold, shown by what's in it
        const vars: Record<string, PanView> = {};
        for (const l of X_LAYERS) { const v = ingredientPan(l, pw, pd, false, fill); v.group.position.set(st.x, 0, 0); v.group.visible = l === X_LAYERS[0]; v.pieces.forEach((o) => { o.visible = false; }); rack.add(v.group); vars[l] = v; }
        const tile = new THREE.Mesh(new THREE.PlaneGeometry(tileW, tileH), new THREE.MeshStandardMaterial({ transparent: true, roughness: 0.5, emissive: '#ffffff', emissiveIntensity: 0.08 }));
        tile.position.set(st.x, top + R.lift + backRise * 2 + 0.06 + tileH / 2, T.minZ + 0.006);
        tile.visible = false; tiles.add(tile);
        xpans[st.id] = { vars, tile, cur: null };
        return;
      }
      const l = st.arg as Layer | 'bun';
      const pv = ingredientPan(l, pw, pd, false, fill); pv.group.position.set(st.x, 0, 0); rack.add(pv.group);
      const tm = new THREE.MeshStandardMaterial({ map: pv.tag, transparent: true, roughness: 0.5, emissive: '#ffffff', emissiveMap: pv.tag, emissiveIntensity: 0.08 });
      const tile = new THREE.Mesh(new THREE.PlaneGeometry(tileW, tileH), tm);
      tile.position.set(st.x, top + R.lift + backRise * 2 + 0.06 + tileH / 2, T.minZ + 0.006);
      tiles.add(tile);
      pans[st.id] = pv;
      if (!always) gate(pv.group, st.id); gate(tile, st.id); // a pan for something not unlocked yet isn't there
    });
    return [rx0, rx1, top + R.lift + backRise * 2 + 0.06 + tileH];
    }
  };
  // the burger rack (user s42; s50: right next to the grill): buns, cheese, pickles, ketchup, then the extra pans the
  // truck's dishes need (each shows what was put in it)
  const binSt = [...BIN_LAYERS.map((l) => STATIONS.find((s) => s.id === `bin_${l}`)!), ...XPAN_IDS.slice(0, RACK.n).map((id) => STATIONS.find((s) => s.id === id)!)];
  const bRack = buildRack(binSt, BIN_DX, undefined, undefined, undefined, true);
  const pRack = buildRack(PITA_LAYERS.map((l) => STATIONS.find((s) => s.id === `pbin_${l}`)!), PBIN_DX, pitaPanFill, 'pboard');
  // order boards: a wall screen over each rack (the recipes are read here, the HUD tickets only list the dishes)
  const boardY0 = Math.max(bRack[2], pRack[2]) + 0.05, boardY1 = Math.min(F + T.height - 0.12, boardY0 + 0.66);
  const obSpan = (r: [number, number, number], min: number): [number, number, number] => { const c = (r[0] + r[1]) / 2, w = Math.max(min, r[1] - r[0]); return [c - w / 2, c + w / 2, r[2]]; };
  const bSpan = obSpan(bRack, 1.6);
  const orderBoards = ([[bSpan, 4, undefined], [pRack, 2, 'pita']] as const).map(([[x0, x1], cols, only]) => {
    const ob = orderBoard(x1 - x0 - 0.04, boardY1 - boardY0, cols, only);
    ob.group.position.set((x0 + x1) / 2, (boardY0 + boardY1) / 2, T.minZ + 0.01);
    g.add(ob.group);
    if (only === 'pita') gate(ob.group, 'pboard');
    return ob;
  });
  // shelf along the back wall (between the boards) with decor
  const shelfGaps = [[bSpan[0] - 0.06, bSpan[1] + 0.06], [pRack[0] - 0.06, pRack[1] + 0.06]].sort((a, b) => a[0] - b[0]);
  let sx = T.minX + 0.1;
  for (const [a, b] of [...shelfGaps, [T.maxX - 0.1, T.maxX]]) {
    if (a - sx > 0.2) box(a - sx, 0.04, 0.28, M.wood, (sx + a) / 2, F + 1.75, T.minZ + 0.14, g);
    sx = b;
  }
  const mid = bSpan[1] + 0.06; // the shelf piece east of the burger board
  ([[T.minX + 0.4, 'jarA'], [T.minX + 0.65, 'jarB'], [mid + 0.95, 'papertowel'], [pRack[0] - 0.55, 'jarA'], [pRack[0] - 0.3, 'jarB']] as const).forEach(([x, n]) => {
    const o = model(n, n === 'papertowel' ? 0.5 : 0.18, n === 'papertowel' ? 'x' : 'xz');
    o.position.set(x, F + 1.77, T.minZ + 0.14); g.add(o);
  });
  // prep decor on the wall shelf (the counter is taken by the rack)
  const kb = model('knifeBlock', 0.2, 'y'); kb.position.set(mid + 0.2, F + 1.77, T.minZ + 0.14); kb.rotation.y = 0.3; g.add(kb);
  const ob = model('oilBottle', 0.24, 'y'); ob.position.set(mid + 0.36, F + 1.77, T.minZ + 0.12); g.add(ob);
  const pm = model('pepperMill', 0.16, 'y'); pm.position.set(mid + 0.48, F + 1.77, T.minZ + 0.14); g.add(pm);
  const sp = model('spatula', 0.3, 'xz'); sp.position.set(GRILL.x + GRILL.w / 2 + 0.06, top + 0.07, GRILL.z + 0.05); sp.rotation.y = Math.PI / 2 - 0.2; g.add(sp);

  // fryer: a full-height twin-well unit (its own front), wire baskets on hooks
  const fyAll = STATIONS.filter((s) => s.kind === 'fryer');
  const fv = fryer(fyAll.map((s) => s.x), T.counterH + 0.05);
  fv.group.position.set(0, F, fyAll[0].z); g.add(fv.group);
  const oil = fv.oil;
  for (const o of oil) o.userData.y0 = o.position.y;
  const baskets: THREE.Group[] = [];
  for (const st of fyAll) {
    const bk = fryBasket();
    bk.position.set(st.x, top + 0.1, st.z - 0.04);
    bk.userData.needs = st.needs;
    g.add(bk);
    baskets.push(bk);
  }
  // the fries holding station (user s42): wells under a heat-lamp canopy (s48: as many as the truck has, WELLS.n; the
  // truck is rebuilt when that changes)
  const ft = STATIONS.find((s) => s.id === 'frytray')!;
  const fh = fryHolder(WELLS.n, WELLS.dx, 0.42); fh.position.set(ft.x + (WELLS.n - 1) * WELLS.dx / 2, top, ft.z - 0.02); g.add(fh);
  const heatLamps: THREE.Object3D[] = [...(fh.userData.rods as THREE.Object3D[])];
  // (the fries under the lamp, the stack of empty boxes and the crate of frozen bags are drawn by game.ts: they change)
  // their holders stay (user s43: an empty holder shows it's out, no "0" pill): the fry boxes' caddy, the paper trays,
  // the pitas' round tray
  const fbS = STATIONS.find((s) => s.id === 'fryboxes')!;
  const cad = boxCaddy(); cad.position.set(fbS.x, top, fbS.z - 0.03); g.add(cad);
  for (const id of ['paper', 'ppaper']) { const st = STATIONS.find((s) => s.id === id)!; const pt = paperTray(); pt.position.set(st.x, top, st.z); g.add(gate(pt, id)); }
  const piS = STATIONS.find((s) => s.id === 'pitas')!;
  const rt = roundTray(); rt.position.set(piS.x, top, piS.z); g.add(gate(rt, 'pitas'));
  // falafel corner: pita board with a pile of pitas (the pans are in the rack above), the round fryer across the aisle,
  // a "פלאפל" sign on the east wall
  const pbS = STATIONS.find((s) => s.id === 'pboard')!;
  const pcb = cuttingBoard(0.36, 0.28); pcb.position.set(pbS.x, top, pbS.z); g.add(gate(pcb, 'pboard'));
  const ffS = STATIONS.find((s) => s.id === 'ffryer')!;
  const ffryer = falafelFryer(); ffryer.group.position.set(ffS.x, top, ffS.z); ffryer.group.rotation.y = Math.PI; g.add(gate(ffryer.group, 'ffryer'));
  ffryer.oil.userData.y0 = ffryer.oil.position.y;
  const spS = STATIONS.find((s) => s.id === 'spit')!;
  const spit = shawarmaSpit(); spit.group.position.set(spS.x, top, spS.z + 0.04); spit.group.rotation.y = Math.PI; g.add(spit.group);
  const cornerSign = canvasTex(512, 256, (c, cw, ch) => {
    roundRect(c, 8, 8, cw - 16, ch - 16, 40); c.fillStyle = '#2f7a3a'; c.fill(); c.lineWidth = 12; c.strokeStyle = '#ffd23f'; c.stroke();
    for (let i = 0; i < 3; i++) { // three drawn falafel balls
      const x = 70 + i * 34, y = ch / 2 + (i === 1 ? -14 : 10), r = 26;
      const gr = c.createRadialGradient(x - 8, y - 8, 4, x, y, r); gr.addColorStop(0, '#c98a3a'); gr.addColorStop(1, '#6b3d14');
      c.fillStyle = gr; c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill();
    }
    rtlText(c, HE.falafelSign, cw / 2 + 60, ch / 2 + 8, 104, '#fff6e0', { weight: 900, stroke: '#173d1d', fit: cw - 220 });
  });
  const csM = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.31), new THREE.MeshStandardMaterial({ map: cornerSign, emissive: '#ffffff', emissiveMap: cornerSign, emissiveIntensity: 0.18, transparent: true }));
  gate(csM, 'pboard');
  csM.position.set(T.maxX - 0.006, F + 2.24, (CAB.door.z0 + CAB.door.z1) / 2); csM.rotation.y = -Math.PI / 2; g.add(csM); // over the doorway into the cab
  // trash
  const tr = STATIONS.find((s) => s.id === 'trash')!;
  const bin = model('streetBin', 0.8, 'y'); bin.position.set(tr.x, F, tr.z); g.add(bin);

  // hatch side: tablet, sign, register, pass heat lamps, drinks, ice cream
  const tb = STATIONS.find((s) => s.id === 'tablet')!;
  const tab = managerTablet(); tab.position.set(tb.x, top, tb.z); if (tb.z > 0) tab.rotation.y = Math.PI; g.add(tab);

  const reg = STATIONS.find((s) => s.id === 'register')!;
  const pos = posTerminal(); pos.position.set(reg.x, top, reg.z - 0.12); pos.rotation.y = Math.PI; g.add(pos); // the cashier's touch screen faces inside
  const prS = STATIONS.find((s) => s.id === 'printer')!;
  const printer = slipPrinter(); printer.position.set(prS.x, top, prS.z); g.add(printer); // order slips for the trays (slot towards the cook)

  // the stack of serving trays beside the pass (user s50: take one, put it down, then the receipt on it)
  const trSt = STATIONS.find((s) => s.id === 'trays');
  if (trSt) for (let i = 0; i < 7; i++) { const t = servingTray(false); t.position.set(trSt.x + (i % 2 ? 0.004 : -0.003), top + i * 0.017, trSt.z - 0.03 + (i % 3) * 0.003); t.rotation.y = (i % 3 - 1) * 0.025; g.add(t); }

  // pass heat lamps
  for (let i = 0; i < 3; i++) { const l = heatLamp(0.55); l.group.position.set(PASS.x0 + (i + 0.5) * (PASS.x1 - PASS.x0) / 3, F + T.hatch.y1 - 0.1, PASS.z); g.add(l.group); heatLamps.push(l.strip); }

  // open / closed sign (faces both ways, hangs in the window corner)
  const sign = canvasTex(512, 256, () => {});
  const signM = new THREE.MeshStandardMaterial({ map: sign, emissive: '#ffffff', emissiveIntensity: 0.15, emissiveMap: sign });
  for (const side of [1, -1]) { // two faces so the text reads right from inside and outside
    const sm = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.31), signM);
    sm.position.set(hz.x0 + 0.38, F + hz.y1 - 0.25, T.maxZ - 0.03 + side * 0.006);
    if (side < 0) sm.rotation.y = Math.PI;
    g.add(sm);
  }

  // cups, ice, soda machine
  // the drinks fountain (user s42): vintage red, the ice tap first, then cola / orange / soda (the cup stack is drawn by game.ts)
  const iceSt = STATIONS.find((s) => s.id === 'ice')!;
  const nzs = STATIONS.filter((s) => s.kind === 'nozzle'), taps = [iceSt, ...nzs];
  const fx0 = iceSt.x - 0.17, fx1 = nzs[nzs.length - 1].x + 0.17, fcx = (fx0 + fx1) / 2, fz0 = PASS.z + 0.05, fd = T.maxZ - fz0;
  const FLAV: Record<string, [string, string]> = { cola: ['#5a2a14', 'קולה'], orange: ['#ff8a1c', 'תפוזים'], lemon: ['#bfe6f2', 'סודה'] };
  const fountain = vintageFountain(-(fx1 - fx0) / 2, (fx1 - fx0) / 2, fd, 0.78, taps.map((st) => (st.kind === 'ice' ? { x: fcx - st.x, col: '#e4f4ff', name: 'קרח', ice: true } : { x: fcx - st.x, col: FLAV[st.arg!]?.[0] ?? '#888', name: FLAV[st.arg!]?.[1] ?? '' })));
  fountain.position.set(fcx, top, fz0 + fd / 2); fountain.rotation.y = Math.PI; g.add(fountain);
  (fountain.userData.valves as THREE.Group[]).forEach((vg, i) => { if (i > 0) gate(vg, nzs[i - 1].id); }); // a flavor not unlocked yet: no tap
  // soft serve machine + cones
  const ss = STATIONS.find((s) => s.id === 'softserve')!;
  const sm = softServe(); sm.position.set(ss.x, top, ss.z + 0.1); sm.rotation.y = Math.PI; g.add(gate(sm, 'softserve'));
  const conesSt = STATIONS.find((s) => s.id === 'cones')!;
  for (let i = 0; i < 3; i++) { const c = model('iceCreamCone', 0.07); c.position.set(conesSt.x - 0.08 + i * 0.08, top, conesSt.z - 0.05); g.add(gate(c, 'cones')); }

  // outside by the shed (user s50): the big trash container + the mop's bucket beside it
  const bigBin = dumpster(DUMPSTER.w, DUMPSTER.d, DUMPSTER.h); bigBin.position.set(DUMPSTER.x, 0, DUMPSTER.z); g.add(bigBin);
  bigBin.traverse((o) => { if ((o as THREE.Mesh).isMesh) solids.push(o); });
  const mb = mopBucket(); mb.position.set(MOP_AT.x, 0, MOP_AT.z); g.add(mb);

  // extinguisher bracket
  const ex = STATIONS.find((s) => s.id === 'extinguisher')!;
  box(0.03, 0.25, 0.12, M.darkSteel, ex.x - 0.08, F + 0.75, ex.z, g);

  // menu board (outside, beside the window) — redrawn when the level changes
  const menuBoard = canvasTex(768, 1024, () => {});
  const mbd = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 2.0), new THREE.MeshStandardMaterial({ map: menuBoard, emissive: '#ffffff', emissiveMap: menuBoard, emissiveIntensity: 0.25 }));
  mbd.position.set(X(2.05), F + 1.25, T.maxZ + w + 0.012);
  g.add(mbd);

  // the crew's lockers on the promenade behind the truck (doors face the back door, +x)
  const bank = lockerBank(LOCKERS.n, LOCKERS.w, LOCKERS.d);
  bank.group.position.set(LOCKERS.x, CREW_ON.on ? CARAVAN.floor : 0, LOCKERS.z); // (in the crew caravan once it's bought)
  bank.group.rotation.y = Math.PI / 2;
  g.add(bank.group);
  bank.group.traverse((o) => { if ((o as THREE.Mesh).isMesh) solids.push(o); });
  const lockerSig: string[] = [];

  // outside storage units in the yard behind the truck (shown once bought)
  const yard: Record<string, YardUnit> = {};
  for (const u of YARD) {
    const y = YARD_BUILD[u.id](u.w, u.d, u.h);
    y.group.position.set(u.x, 0, u.z);
    y.group.visible = false;
    g.add(y.group);
    yard[u.id] = y;
  }
  const yardSig: Record<string, string> = {};
  const shed = shedBuilding(SHED);
  shed.base.visible = shed.ext.visible = false;
  g.add(shed.group);
  solids.push(...shed.solids); // the camera skips them while hidden (see Game.camera)
  let shedSig = '';

  const kiosk = orderKiosk(HE.staff.title, HE.staff.orderTitle, HE.p.orderStaff);
  kiosk.position.set(KIOSK.x, 0, KIOSK.z); kiosk.visible = false; g.add(kiosk);
  const pranks = new THREE.Group(); pranks.visible = false; g.add(pranks);
  for (const b of BASKETS) { const o = prankBasket(b.kind, HE.p.basketName[b.kind]); o.position.set(b.x, 0, b.z); pranks.add(o); }
  const pushMarks = new THREE.Group(); pushMarks.visible = false; g.add(pushMarks);
  for (const q of PUSH) {
    const o = pushMark(HE.staff.pushMark);
    o.position.set(q.x, 1.12, q.side === 'n' ? T.minZ - T.wall - 0.012 : T.maxZ + T.wall + 0.012);
    o.rotation.y = q.side === 'n' ? Math.PI : 0;
    pushMarks.add(o);
  }
  const bell = serviceBell(); bell.position.set(BELL.x, BELL.y, BELL.z); g.add(bell);
  const horn = hornButton(HE.staff.hornLabel); horn.position.set(HORN.x, HORN.y, HORN.z + 0.005); pushMarks.add(horn);
  // what rocks with the truck: every part whose middle is over the truck (body + cab), not the things around it
  const rockParts = g.children.filter((o) => {
    if (o === kiosk || o === pranks) return false;
    const b = new THREE.Box3().setFromObject(o), c = b.isEmpty() ? o.position.clone() : b.getCenter(new THREE.Vector3());
    return c.x > T.minX - 0.6 && c.x < T.maxX + 2.8 && c.z > T.minZ - 0.6 && c.z < T.maxZ + 0.6;
  });

  const anchors: Record<string, THREE.Vector3> = {};
  for (const st of STATIONS) anchors[st.id] = new THREE.Vector3(st.x, (st.inside ?? true) ? F + st.y : st.y, st.z);
  const anchor = (id: string) => anchors[id] ?? new THREE.Vector3();

  let signState: boolean | null = null;
  const view: TruckView = {
    setSignIf(open) { if (signState !== open) { signState = open; view.setSign(open); } },
    cabs,
    group: g, solids, roof, shutter, sign, signMat: signM, menuBoard, pans, baskets, oil, heatLamps, interiorLight, safety, ffryer, spit, kiosk, pranks, pushMarks, bell, horn, cab: ext.cab, rockParts, anchor, gated,
    setSign(open) {
      redraw(sign, (c, cw, ch) => {
        roundRect(c, 6, 6, cw - 12, ch - 12, 30);
        c.fillStyle = open ? '#2fbf4a' : '#d8342a'; c.fill();
        c.lineWidth = 10; c.strokeStyle = '#fff'; c.stroke();
        rtlText(c, open ? 'פתוח' : 'סגור', cw / 2, ch / 2 + 6, 120, '#fff', { weight: 900 });
      });
    },
    setMenu(ids) {
      redraw(menuBoard, (c, cw, ch) => {
        c.fillStyle = '#2d2420'; c.fillRect(0, 0, cw, ch);
        c.lineWidth = 16; c.strokeStyle = '#a4703f'; c.strokeRect(8, 8, cw - 16, ch - 16);
        rtlText(c, 'תפריט', cw / 2, 80, 78, '#ffd23f', { weight: 900 });
        const items = MENU.filter((m) => ids.includes(m.id));
        const lh = Math.min(74, 860 / Math.max(1, items.length));
        items.forEach((m, i) => {
          const y = 170 + i * lh;
          rtlText(c, `${m.icon} ${m.he}`, cw - 60, y, Math.min(48, lh * 0.62), '#fff6e6', { align: 'right', weight: 700 });
          rtlText(c, `$${m.price}`, 70, y, Math.min(48, lh * 0.62), '#7ee081', { align: 'left', weight: 900 });
        });
      });
    },
    setPortrait(i, img, color, flag) {
      const p = bank.portraits[i];
      if (!p) return;
      p.pic.visible = color !== null;
      if (color !== null) drawLockerPortrait(p.tex, img, `#${color.toString(16).padStart(6, '0')}`, flag);
    },
    setLocker(i, name, color) {
      const t = bank.plates[i], sig = `${name}|${color}`;
      if (!t || lockerSig[i] === sig) return;
      lockerSig[i] = sig;
      drawLockerPlate(t, i + 1, name ?? HE.p.lockerFree, name ? `#${color.toString(16).padStart(6, '0')}` : null);
    },
    setYard(owned, fill) {
      const sig = `${owned.includes(SHED_UP)}|${owned.includes(SHED_EXT)}`;
      if (sig !== shedSig) {
        shedSig = sig;
        shed.base.visible = owned.includes(SHED_UP);
        shed.ext.visible = owned.includes(SHED_EXT);
        shed.westWall.visible = !owned.includes(SHED_EXT);
      }
      for (const [id, y] of Object.entries(yard)) {
        const on = owned.includes(id), k = on ? Math.round((fill[id] ?? 0) * 20) / 20 : -1, sig = `${on}|${k}`;
        if (yardSig[id] === sig) continue;
        yardSig[id] = sig;
        y.group.visible = on;
        if (on) y.fill(k);
      }
    },
    setShedInside(inside) { for (const r of shed.roofs) r.visible = !inside; },
    setOrders(S) { for (const ob of orderBoards) ob.update(S); },
    setXPan(id, l, n, max) {
      const x = xpans[id];
      if (!x) return;
      if (x.cur !== l) {
        x.cur = l;
        for (const [k, v] of Object.entries(x.vars)) v.group.visible = k === (l ?? X_LAYERS[0]);
        x.tile.visible = !!l;
        if (l) { const tag = x.vars[l].tag, m = x.tile.material as THREE.MeshStandardMaterial; m.map = tag; m.emissiveMap = tag; m.needsUpdate = true; }
      }
      const pv = x.vars[l ?? X_LAYERS[0]];
      const k = Math.max(0, Math.min(1, n / max)), show = l && n > 0 ? Math.max(1, Math.ceil(k * pv.pieces.length)) : 0;
      pv.pieces.forEach((o, i) => { o.visible = i < show; });
      if (l) { pv.group.userData.n = n; drawPanTag(pv.tag, l, n, panIcon(l, () => drawPanTag(pv.tag, l, pv.group.userData.n as number, panIcon(l)))); }
    },
    setBin(id, n, max, out) {
      const pv = pans[id];
      if (!pv) return;
      const k = Math.max(0, Math.min(1, n / max)), show = (n > 0 ? Math.max(1, Math.ceil(k * pv.pieces.length)) : 0) - (out ? 1 : 0);
      pv.pieces.forEach((o, i) => { o.visible = i < show; });
      const l = id.replace(/^p?bin_/, '') as Layer | 'bun';
      pv.group.userData.n = n;
      drawPanTag(pv.tag, l, n, panIcon(l, () => drawPanTag(pv.tag, l, pv.group.userData.n as number, panIcon(l))));
    },
  };
  view.setSign(false);
  view.setMenu(['classic', 'fries', 'cola']);
  for (let i = 0; i < LOCKERS.n; i++) view.setLocker(i, null, 0);
  return view;
}
