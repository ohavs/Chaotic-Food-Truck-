// The food truck: body, kitchen and every station's static props. Procedural boxes for the kitchen (exact sizes),
// pack models for the food and decoration.
import * as THREE from 'three';
import { BIN_DX, BIN_LAYERS, GRILL, PASS, STATIONS, TRUCK, X } from '../data/layout';
import { LAYERS, MENU, type Layer } from '../data/menu';
import { HE } from '../data/strings';
import { model } from './assets';
import { canvasTex, redraw, roundRect, rtlText, stripeTex, tileTex } from './canvas';
import { EM, rbox, bunToaster, cabinetDoor, cupDispenser, cuttingBoard, drawPanTag, fridgeDoor, fryBasket, fryer, griddle, heatLamp, iceBin, ingredientPan, managerTablet, panRail, posTerminal, sodaFountain, softServe, type PanView, mopBucket } from './equip';

export const FLOOR = 0.5; // the kitchen floor is this high above the promenade

const mat = (color: string | number, o: Partial<THREE.MeshStandardMaterialParameters> = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.7, ...o });
export const M = {
  paint: mat('#ff7a3d', { roughness: 0.45 }),
  paint2: mat('#ffd23f', { roughness: 0.45 }),
  inner: mat('#f6eedd'),
  steel: mat('#cfd5db', { metalness: 0.55, roughness: 0.32 }),
  darkSteel: mat('#3d424a', { metalness: 0.5, roughness: 0.45 }),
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
  menuBoard: THREE.CanvasTexture;
  pans: Record<string, PanView>;
  toasterGlow: THREE.Object3D;
  baskets: THREE.Group[];
  oil: THREE.Mesh[];
  heatLamps: THREE.Object3D[];
  interiorLight: THREE.PointLight;
  anchor: (id: string) => THREE.Vector3;
  setSign: (open: boolean) => void;
  setSignIf: (open: boolean) => void;
  setMenu: (level: number) => void;
  setBin: (id: string, n: number, max: number) => void;
}

export function buildTruck(): TruckView {
  const g = new THREE.Group();
  const T = TRUCK, F = FLOOR, solids: THREE.Object3D[] = [];
  const W = (o: THREE.Mesh) => { solids.push(o); return o; };
  const out = M.paint, inn = M.inner;

  // chassis + floor
  box(T.maxX - T.minX + 0.4, F - 0.18, T.maxZ - T.minZ + 0.3, M.darkSteel, 0, 0.18, 0, g);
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
  W(slab(T.maxX, T.maxX + w, F, F + H, T.minZ, T.maxZ, [out, inn, out, out, out, out], g));
  const westM = [inn, out, out, out, out, out];
  W(slab(T.minX - w, T.minX, F, F + H, T.minZ, T.door.z0, westM, g));
  W(slab(T.minX - w, T.minX, F, F + H, T.door.z1, T.maxZ, westM, g));
  W(slab(T.minX - w, T.minX, F + 2.1, F + H, T.door.z0, T.door.z1, westM, g));
  // yellow stripe along the outside
  slab(T.minX - w - 0.01, T.maxX + w + 0.01, F + 0.25, F + 0.45, T.minZ - w - 0.02, T.minZ - w, M.paint2, g);
  slab(T.minX - w - 0.01, T.maxX + w + 0.01, F + 0.25, F + 0.45, T.maxZ + w, T.maxZ + w + 0.02, M.paint2, g);
  slab(T.minX - w - 0.02, T.minX - w, F + 0.25, F + 0.45, T.minZ - w, T.door.z0, M.paint2, g);
  slab(T.minX - w - 0.02, T.minX - w, F + 0.25, F + 0.45, T.door.z1, T.maxZ + w, M.paint2, g);
  // roof
  const roof = slab(T.minX - 0.25, T.maxX + 0.25, F + H, F + H + 0.12, T.minZ - 0.25, T.maxZ + 0.25, [M.white, M.white, M.white, inn, M.white, M.white], g);
  W(roof);
  // ceiling light tube
  const tube = box((T.maxX - T.minX) * 0.5, 0.05, 0.12, mat('#fffbe8', { emissive: '#fff3cc', emissiveIntensity: 1.2 }), 0, F + H - 0.06, 0, g);
  tube.castShadow = false;
  const interiorLight = new THREE.PointLight('#ffe7bd', 9, 9, 1.6);
  interiorLight.position.set(0, F + H - 0.25, 0);
  g.add(interiorLight);

  // back door (open, swung against the wall) + ramp
  const door = box(0.05, 2.08, 0.9, out, T.minX - 0.15, F, T.door.z1 + 0.45, g);
  door.rotation.y = 0.15;
  const ramp = box(1.1, 0.06, 0.95, M.darkSteel, T.minX - 0.55, F / 2 - 0.03, (T.door.z0 + T.door.z1) / 2, g);
  ramp.rotation.z = Math.atan2(F, 1.0);

  // cab
  const cab = new THREE.Group();
  g.add(cab);
  box(2.2, 1.55, 2 * T.maxZ - 0.2, out, T.maxX + 1.2, 0.55, 0, cab);
  box(1.4, 0.75, 2 * T.maxZ - 0.3, out, T.maxX + 0.85, 2.1, 0, cab);
  const ws = box(0.06, 0.6, 2 * T.maxZ - 0.5, M.glass, T.maxX + 1.6, 2.15, 0, cab);
  ws.rotation.z = -0.35;
  box(0.05, 0.55, 0.9, M.glass, T.maxX + 0.9, 2.15, T.maxZ - 0.1, cab);
  box(0.05, 0.55, 0.9, M.glass, T.maxX + 0.9, 2.15, -T.maxZ + 0.1, cab);
  for (const z of [-T.maxZ + 0.45, T.maxZ - 0.45]) { const l = cyl(0.12, 0.06, mat('#fff8d0', { emissive: '#fff2a0', emissiveIntensity: 0.8 })); l.rotation.z = Math.PI / 2; l.position.set(T.maxX + 2.31, 1.3, z); cab.add(l); }
  box(0.1, 0.25, 2 * T.maxZ - 0.3, M.steel, T.maxX + 2.3, 0.55, 0, cab);
  // wheels
  for (const x of [X(-2.3), X(1.9), T.maxX + 1.4]) for (const z of [-T.maxZ - 0.08, T.maxZ + 0.08]) {
    const wh = cyl(0.42, 0.32, M.tire, 20); wh.rotation.x = Math.PI / 2; wh.position.set(x, 0.42, z); g.add(wh);
    const hub = cyl(0.2, 0.34, M.steel, 12); hub.rotation.x = Math.PI / 2; hub.position.copy(wh.position); g.add(hub);
  }

  // hatch: outside ledge, rolling shutter, awning
  box(hz.x1 - hz.x0 + 0.2, 0.06, 0.32, M.steel, (hz.x0 + hz.x1) / 2, F + hz.y0 - 0.06, T.maxZ + w + 0.13, g);
  const shutter = box(hz.x1 - hz.x0, hz.y1 - hz.y0, 0.03, mat('#b9bec6', { metalness: 0.5, roughness: 0.4, map: stripeTex('#aeb3bb', '#c6cbd2', 24) }), (hz.x0 + hz.x1) / 2, F + hz.y0, T.maxZ + w + 0.02, g);
  (shutter.material as THREE.MeshStandardMaterial).map!.rotation = Math.PI / 2;
  const awn = new THREE.Mesh(new THREE.PlaneGeometry(hz.x1 - hz.x0 + 0.6, 1.1), new THREE.MeshStandardMaterial({ map: stripeTex('#e23b2e', '#ffffff', 12), side: THREE.DoubleSide }));
  awn.position.set((hz.x0 + hz.x1) / 2, F + H - 0.25, T.maxZ + 0.55);
  awn.rotation.x = -Math.PI / 2 + 0.55;
  awn.castShadow = true;
  g.add(awn);

  // roof sign
  const nameTex = canvasTex(1024, 256, (c, cw, ch) => {
    roundRect(c, 8, 8, cw - 16, ch - 16, 40); c.fillStyle = '#ffd23f'; c.fill(); c.lineWidth = 12; c.strokeStyle = '#3b2412'; c.stroke();
    rtlText(c, `🍔 ${HE.title} 🍟`, cw / 2, ch / 2 + 6, 120, '#e23b2e', { weight: 900, stroke: '#fff' });
  });
  const nameBoard = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 1.05), new THREE.MeshStandardMaterial({ map: nameTex, side: THREE.DoubleSide }));
  nameBoard.position.set(X(-0.5), F + H + 0.68, 0.3);
  nameBoard.rotation.x = -0.12;
  g.add(nameBoard);
  box(0.08, 0.5, 0.08, M.darkSteel, X(-0.5) - 1.7, F + H + 0.1, 0.3, g);
  box(0.08, 0.5, 0.08, M.darkSteel, X(-0.5) + 1.7, F + H + 0.1, 0.3, g);

  // ---------------------------------------------------------- kitchen
  const top = F + T.counterH;
  // back counter run
  slab(T.minX, T.maxX, F, top - 0.04, T.minZ, T.backFront, [M.cabinet, M.cabinet, M.cabinet, M.cabinet, M.cabinet, M.cabinet], g);
  const E = EM();
  slab(T.minX, T.maxX, top - 0.04, top, T.minZ, T.backFront + 0.02, E.steel, g);
  // hatch counter run
  slab(T.minX, T.maxX, F, top - 0.04, T.hatchFront, T.maxZ, M.cabinet, g);
  slab(T.minX, T.maxX, top - 0.04, top, T.hatchFront - 0.02, T.maxZ, E.steel, g);
  // cabinet doors (skipped where a machine has its own front: fridge, fryer)
  const frS = STATIONS.find((s) => s.id === 'fridge')!, fyS = STATIONS.filter((s) => s.kind === 'fryer');
  const busy = [[frS.x - 0.45, frS.x + 0.45], [Math.min(...fyS.map((s) => s.x)) - 0.6, Math.max(...fyS.map((s) => s.x)) + 0.6]];
  for (let x = T.minX + 0.35; x < T.maxX; x += 0.7) {
    if (!busy.some(([a, b]) => x > a && x < b)) { const d = cabinetDoor(0.64, 0.72); d.position.set(x, F + 0.1, T.backFront + 0.012); g.add(d); }
    const d2 = cabinetDoor(0.64, 0.72); d2.position.set(x, F + 0.1, T.hatchFront - 0.012); d2.rotation.y = Math.PI; g.add(d2);
  }
  // shelves along the back wall with decor
  box(T.maxX - T.minX - 0.2, 0.04, 0.28, M.wood, 0, F + 1.75, T.minZ + 0.14, g);
  [[-3.0, 'jarA'], [-2.75, 'jarB'], [2.9, 'jarA'], [2.6, 'jarB'], [0.4, 'papertowel']].forEach(([x, n]) => {
    const o = model(n as 'jarA', n === 'papertowel' ? 0.5 : 0.18, n === 'papertowel' ? 'x' : 'xz');
    o.position.set(X(x as number), F + 1.77, T.minZ + 0.14); g.add(o);
  });

  // fridge (under-counter, steel door)
  const fr = STATIONS.find((s) => s.id === 'fridge')!;
  const frd = fridgeDoor(0.8, 0.8); frd.position.set(fr.x, F + 0.08, T.backFront + 0.02); g.add(frd);
  const steak = model('crateSteak', 0.42); steak.position.set(fr.x, top, T.backFront - 0.35); g.add(steak);

  // grill (flat-top) + hood
  const gx = GRILL.x;
  const grd = griddle(GRILL.w, GRILL.d, 0.06); grd.position.set(gx, top, GRILL.z); g.add(grd);
  const hood = model('hood', 0.55, 'y'); hood.position.set(gx, F + 1.92, T.minZ + 0.3); g.add(hood);

  // toaster
  const ts = STATIONS.find((s) => s.id === 'toaster')!;
  const toaster = bunToaster(); toaster.group.position.set(ts.x, top, ts.z - 0.08); g.add(toaster.group);
  const toasterGlow = toaster.glow;
  toasterGlow.visible = false;

  // cutting boards
  for (const b of STATIONS.filter((s) => s.kind === 'board')) {
    const cb = cuttingBoard(0.42, 0.3); cb.position.set(b.x, top, b.z); g.add(cb);
    cb.userData.needs = b.needs;
  }

  // ingredient rail: open steel pans sunk into the counter, filled with the real ingredient (pieces = stock)
  const pans: Record<string, PanView> = {};
  const binSt = BIN_LAYERS.map((l) => STATIONS.find((s) => s.id === `bin_${l}`)!);
  const pw = BIN_DX - 0.012, pd = 0.24;
  const rail = panRail(binSt[0].x - pw / 2, binSt[binSt.length - 1].x + pw / 2, pd); rail.position.set(0, top, binSt[0].z); g.add(rail);
  BIN_LAYERS.forEach((l, i) => {
    const pv = ingredientPan(l, pw, pd); pv.group.position.set(binSt[i].x, top, binSt[i].z); g.add(pv.group);
    pans[binSt[i].id] = pv;
  });
  // prep-counter decor
  const kb = model('knifeBlock', 0.2, 'y'); kb.position.set(X(1.0), top, T.backFront - 0.47); kb.rotation.y = 0.3; g.add(kb);
  const ob = model('oilBottle', 0.24, 'y'); ob.position.set(X(1.0) + 0.14, top, T.backFront - 0.5); g.add(ob);
  const pm = model('pepperMill', 0.16, 'y'); pm.position.set(X(1.0) + 0.24, top, T.backFront - 0.45); g.add(pm);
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
  // fry holding tray with heat lamp
  const ft = STATIONS.find((s) => s.id === 'frytray')!;
  const ftb = rbox(0.52, 0.08, 0.44, 0.012, E.steel, ft.x, top, ft.z - 0.03, g); void ftb;
  const heatLamps: THREE.Object3D[] = [];
  const hl = heatLamp(0.5); hl.group.position.set(ft.x, F + 1.5, ft.z - 0.03); g.add(hl.group); heatLamps.push(hl.strip);
  const fb = model('friesEmpty', 0.12); fb.position.set(ft.x + 0.32, top, ft.z - 0.2); g.add(fb);
  const fb2 = model('friesEmpty', 0.12); fb2.position.set(ft.x + 0.32, top + 0.08, ft.z - 0.2); g.add(fb2);
  // trash
  const tr = STATIONS.find((s) => s.id === 'trash')!;
  const bin = model('streetBin', 0.8, 'y'); bin.position.set(tr.x, F, tr.z); g.add(bin);

  // hatch side: tablet, sign, register, pass heat lamps, drinks, ice cream
  const tb = STATIONS.find((s) => s.id === 'tablet')!;
  const tab = managerTablet(); tab.position.set(tb.x, top, tb.z); if (tb.z > 0) tab.rotation.y = Math.PI; g.add(tab);

  const reg = STATIONS.find((s) => s.id === 'register')!;
  const pos = posTerminal(); pos.position.set(reg.x, top, reg.z - 0.12); pos.rotation.y = Math.PI; g.add(pos); // the cashier's touch screen faces inside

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
  const cupsSt = STATIONS.find((s) => s.id === 'cups')!;
  const cd = cupDispenser(() => model('cup', 0.085)); cd.position.set(cupsSt.x, top, cupsSt.z - 0.02); cd.rotation.y = Math.PI; g.add(cd);
  const iceSt = STATIONS.find((s) => s.id === 'ice')!;
  const ib = iceBin(0.26, 0.55, 0.3); ib.position.set(iceSt.x, top, iceSt.z + 0.05); ib.rotation.y = Math.PI; g.add(ib);
  const nz0 = STATIONS.find((s) => s.id === 'nozzle_cola')!;
  const nzs = STATIONS.filter((s) => s.kind === 'nozzle');
  const fx0 = nz0.x - 0.25, fx1 = nz0.x + 0.75, fcx = (fx0 + fx1) / 2, fz0 = PASS.z + 0.05, fd = T.maxZ - fz0;
  const FLAV: Record<string, [string, string]> = { cola: ['#5a2a14', 'קולה'], orange: ['#ff8a1c', 'תפוז'], lemon: ['#bde05a', 'לימון'] };
  const fountain = sodaFountain(-(fx1 - fx0) / 2, (fx1 - fx0) / 2, fd, 0.75, nzs.map((st) => ({ x: fcx - st.x, col: FLAV[st.arg!]?.[0] ?? '#888', name: FLAV[st.arg!]?.[1] ?? '' })));
  fountain.position.set(fcx, top, fz0 + fd / 2); fountain.rotation.y = Math.PI; g.add(fountain);
  // soft serve machine + cones
  const ss = STATIONS.find((s) => s.id === 'softserve')!;
  const sm = softServe(); sm.position.set(ss.x, top, ss.z + 0.1); sm.rotation.y = Math.PI; g.add(sm);
  const conesSt = STATIONS.find((s) => s.id === 'cones')!;
  for (let i = 0; i < 3; i++) { const c = model('iceCreamCone', 0.07); c.position.set(conesSt.x - 0.08 + i * 0.08, top, conesSt.z - 0.05); g.add(c); }

  // mop bucket (the mop's home), in the back corner by the hatch
  const mopSt = STATIONS.find((s) => s.id === 'mop');
  if (mopSt) { const mb = mopBucket(); mb.position.set(mopSt.x + 0.04, F, mopSt.z); mb.rotation.y = Math.PI / 2; g.add(mb); }

  // extinguisher bracket
  const ex = STATIONS.find((s) => s.id === 'extinguisher')!;
  box(0.03, 0.25, 0.12, M.darkSteel, ex.x - 0.08, F + 0.75, ex.z, g);

  // menu board (outside, beside the window) — redrawn when the level changes
  const menuBoard = canvasTex(768, 1024, () => {});
  const mb = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 2.0), new THREE.MeshStandardMaterial({ map: menuBoard, emissive: '#ffffff', emissiveMap: menuBoard, emissiveIntensity: 0.25 }));
  mb.position.set(X(2.05), F + 1.25, T.maxZ + w + 0.012);
  g.add(mb);

  const anchors: Record<string, THREE.Vector3> = {};
  for (const st of STATIONS) anchors[st.id] = new THREE.Vector3(st.x, (st.inside ?? true) ? F + st.y : st.y, st.z);
  const anchor = (id: string) => anchors[id] ?? new THREE.Vector3();

  let signState: boolean | null = null;
  const view: TruckView = {
    setSignIf(open) { if (signState !== open) { signState = open; view.setSign(open); } },
    group: g, solids, roof, shutter, sign, menuBoard, pans, toasterGlow, baskets, oil, heatLamps, interiorLight, anchor,
    setSign(open) {
      redraw(sign, (c, cw, ch) => {
        roundRect(c, 6, 6, cw - 12, ch - 12, 30);
        c.fillStyle = open ? '#2fbf4a' : '#d8342a'; c.fill();
        c.lineWidth = 10; c.strokeStyle = '#fff'; c.stroke();
        rtlText(c, open ? 'פתוח' : 'סגור', cw / 2, ch / 2 + 6, 120, '#fff', { weight: 900 });
      });
    },
    setMenu(level) {
      redraw(menuBoard, (c, cw, ch) => {
        c.fillStyle = '#2d2420'; c.fillRect(0, 0, cw, ch);
        c.lineWidth = 16; c.strokeStyle = '#a4703f'; c.strokeRect(8, 8, cw - 16, ch - 16);
        rtlText(c, 'תפריט', cw / 2, 80, 78, '#ffd23f', { weight: 900 });
        const items = MENU.filter((m) => m.level <= level);
        const lh = Math.min(74, 860 / Math.max(1, items.length));
        items.forEach((m, i) => {
          const y = 170 + i * lh;
          rtlText(c, `${m.icon} ${m.he}`, cw - 60, y, Math.min(48, lh * 0.62), '#fff6e6', { align: 'right', weight: 700 });
          rtlText(c, `$${m.price}`, 70, y, Math.min(48, lh * 0.62), '#7ee081', { align: 'left', weight: 900 });
        });
      });
    },
    setBin(id, n, max) {
      const pv = pans[id];
      if (!pv) return;
      const k = Math.max(0, Math.min(1, n / max)), show = n > 0 ? Math.max(1, Math.ceil(k * pv.pieces.length)) : 0;
      pv.pieces.forEach((o, i) => { o.visible = i < show; });
      drawPanTag(pv.tag, (id === 'bin_bun' ? 'bun' : id.slice(4)) as Layer | 'bun', n);
    },
  };
  view.setSign(false);
  view.setMenu(1);
  return view;
}
