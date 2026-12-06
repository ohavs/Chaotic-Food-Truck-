// The food truck: body, kitchen and every station's static props. Procedural boxes for the kitchen (exact sizes),
// pack models for the food and decoration.
import * as THREE from 'three';
import { BIN_LAYERS, GRILL, PASS, STATIONS, TRUCK } from '../data/layout';
import { LAYERS, MENU, type Layer } from '../data/menu';
import { HE } from '../data/strings';
import { model } from './assets';
import { canvasTex, redraw, roundRect, rtlText, stripeTex, tileTex } from './canvas';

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
  binFill: Record<string, THREE.Mesh>;
  binLabel: Record<string, THREE.CanvasTexture>;
  toasterGlow: THREE.Mesh;
  baskets: THREE.Group[];
  oil: THREE.Mesh[];
  heatLamps: THREE.Mesh[];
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
  box(7.2, F - 0.18, 2.7, M.darkSteel, 0, 0.18, 0, g);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(T.maxX - T.minX, T.maxZ - T.minZ), new THREE.MeshStandardMaterial({ map: tileTex('#e9e9e9', '#2f3540', 8, [8, 3]), roughness: 0.5 }));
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
  const tube = box(3.5, 0.05, 0.12, mat('#fffbe8', { emissive: '#fff3cc', emissiveIntensity: 1.2 }), 0, F + H - 0.06, 0, g);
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
  box(2.2, 1.55, 2.4, out, T.maxX + 1.2, 0.55, 0, cab);
  box(1.4, 0.75, 2.3, out, T.maxX + 0.85, 2.1, 0, cab);
  const ws = box(0.06, 0.6, 2.1, M.glass, T.maxX + 1.6, 2.15, 0, cab);
  ws.rotation.z = -0.35;
  box(0.05, 0.55, 0.9, M.glass, T.maxX + 0.9, 2.15, 1.2, cab);
  box(0.05, 0.55, 0.9, M.glass, T.maxX + 0.9, 2.15, -1.2, cab);
  for (const z of [-0.85, 0.85]) { const l = cyl(0.12, 0.06, mat('#fff8d0', { emissive: '#fff2a0', emissiveIntensity: 0.8 })); l.rotation.z = Math.PI / 2; l.position.set(T.maxX + 2.31, 1.3, z); cab.add(l); }
  box(0.1, 0.25, 2.3, M.steel, T.maxX + 2.3, 0.55, 0, cab);
  // wheels
  for (const x of [-2.3, 1.9, T.maxX + 1.4]) for (const z of [-1.28, 1.28]) {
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
  nameBoard.position.set(-0.5, F + H + 0.68, 0.3);
  nameBoard.rotation.x = -0.12;
  g.add(nameBoard);
  box(0.08, 0.5, 0.08, M.darkSteel, -2.2, F + H + 0.1, 0.3, g);
  box(0.08, 0.5, 0.08, M.darkSteel, 1.2, F + H + 0.1, 0.3, g);

  // ---------------------------------------------------------- kitchen
  const top = F + T.counterH;
  // back counter run
  slab(T.minX, T.maxX, F, top - 0.04, T.minZ, -0.6, [M.cabinet, M.cabinet, M.cabinet, M.cabinet, M.cabinet, M.cabinet], g);
  slab(T.minX, T.maxX, top - 0.04, top, T.minZ, -0.58, M.steel, g);
  // hatch counter run
  slab(T.minX, T.maxX, F, top - 0.04, 0.7, T.maxZ, M.cabinet, g);
  slab(T.minX, T.maxX, top - 0.04, top, 0.68, T.maxZ, M.steel, g);
  // cabinet doors (decor)
  for (let x = T.minX + 0.35; x < T.maxX; x += 0.7) {
    box(0.62, 0.7, 0.02, M.white, x, F + 0.1, -0.595, g);
    box(0.62, 0.7, 0.02, M.white, x, F + 0.1, 0.695, g);
    box(0.12, 0.03, 0.03, M.darkSteel, x, F + 0.72, -0.57, g);
    box(0.12, 0.03, 0.03, M.darkSteel, x, F + 0.72, 0.68, g);
  }
  // shelves along the back wall with decor
  box(6.6, 0.04, 0.28, M.wood, 0, F + 1.75, T.minZ + 0.14, g);
  [[-3.0, 'jarA'], [-2.75, 'jarB'], [2.9, 'jarA'], [2.6, 'jarB'], [0.4, 'papertowel']].forEach(([x, n]) => {
    const o = model(n as 'jarA', n === 'papertowel' ? 0.5 : 0.18, n === 'papertowel' ? 'x' : 'xz');
    o.position.set(x as number, F + 1.77, T.minZ + 0.14); g.add(o);
  });

  // fridge (under-counter, steel door)
  const fr = STATIONS.find((s) => s.id === 'fridge')!;
  box(0.75, 0.82, 0.03, M.steel, fr.x, F + 0.06, -0.585, g);
  box(0.5, 0.04, 0.05, M.darkSteel, fr.x, F + 0.78, -0.56, g);
  box(0.16, 0.06, 0.01, mat('#2a6fff', { emissive: '#2a6fff', emissiveIntensity: 1 }), fr.x + 0.25, F + 0.66, -0.567, g);
  const steak = model('crateSteak', 0.42); steak.position.set(fr.x, top, -0.95); g.add(steak);

  // grill (flat-top) + hood
  const gx = GRILL.x;
  slab(gx - GRILL.w / 2, gx + GRILL.w / 2, top, top + 0.05, GRILL.z - GRILL.d / 2 - 0.05, GRILL.z + GRILL.d / 2, M.darkSteel, g);
  const plate = slab(gx - GRILL.w / 2 + 0.03, gx + GRILL.w / 2 - 0.03, top + 0.05, top + 0.06, GRILL.z - GRILL.d / 2, GRILL.z + GRILL.d / 2 - 0.03, mat('#2a2c30', { metalness: 0.7, roughness: 0.35 }), g);
  plate.receiveShadow = true;
  slab(gx - GRILL.w / 2, gx + GRILL.w / 2, top + 0.05, top + 0.2, GRILL.z - GRILL.d / 2 - 0.05, GRILL.z - GRILL.d / 2, M.steel, g);
  for (let i = 0; i < 4; i++) box(0.05, 0.05, 0.04, M.red, gx - 0.4 + i * 0.27, top - 0.15, GRILL.z + GRILL.d / 2 + 0.02, g);
  const hood = model('hood', 0.55, 'y'); hood.position.set(gx, F + 1.92, T.minZ + 0.3); g.add(hood);

  // toaster
  const ts = STATIONS.find((s) => s.id === 'toaster')!;
  box(0.36, 0.28, 0.3, M.steel, ts.x, top, ts.z - 0.05, g);
  box(0.24, 0.02, 0.18, M.black, ts.x, top + 0.28, ts.z - 0.05, g);
  const toasterGlow = box(0.22, 0.01, 0.16, M.glow, ts.x, top + 0.285, ts.z - 0.05, g);
  toasterGlow.visible = false;

  // cutting boards
  for (const b of STATIONS.filter((s) => s.kind === 'board')) {
    const cb = box(0.42, 0.025, 0.3, M.wood, b.x, top, b.z, g);
    cb.userData.needs = b.needs;
  }

  // ingredient bins (rail at the back of the assembly area)
  const binFill: Record<string, THREE.Mesh> = {}, binLabel: Record<string, THREE.CanvasTexture> = {};
  for (const l of BIN_LAYERS) {
    const st = STATIONS.find((s) => s.id === `bin_${l}`)!;
    box(0.17, 0.12, 0.16, M.steel, st.x, top, st.z, g);
    const color = l === 'bun' ? '#e0a050' : LAYERS[l as Layer].color;
    const fill = box(0.15, 0.1, 0.14, mat(color, { roughness: 0.8 }), st.x, top + 0.01, st.z, g);
    fill.geometry.translate(0, 0.05, 0); fill.position.y = top + 0.01; // scale from the bottom
    binFill[st.id] = fill;
    const lt = canvasTex(256, 128, () => {});
    binLabel[st.id] = lt;
    const lbl = new THREE.Mesh(new THREE.PlaneGeometry(0.18, 0.09), new THREE.MeshBasicMaterial({ map: lt, transparent: true }));
    lbl.position.set(st.x, top + 0.32, st.z - 0.09);
    g.add(lbl);
  }
  // sauce bottles decor
  const kt = model('ketchup', 0.2, 'y'); kt.position.set(1.0, top, -1.1); g.add(kt);
  const ms = model('mustard', 0.2, 'y'); ms.position.set(1.08, top, -1.0); g.add(ms);

  // fryer
  const fx0 = 1.3, fx1 = 2.2;
  slab(fx0, fx1, F, top + 0.05, -1.2, -0.58, M.steel, g);
  const oil: THREE.Mesh[] = [], baskets: THREE.Group[] = [];
  for (const st of STATIONS.filter((s) => s.kind === 'fryer')) {
    box(0.36, 0.03, 0.42, M.darkSteel, st.x, top + 0.035, st.z - 0.05, g);
    const o = box(0.32, 0.01, 0.38, M.oil, st.x, top + 0.04, st.z - 0.05, g);
    oil.push(o);
    const bk = new THREE.Group();
    box(0.28, 0.14, 0.3, new THREE.MeshStandardMaterial({ color: '#9aa1a8', metalness: 0.7, roughness: 0.4, wireframe: true }), 0, 0, 0, bk);
    box(0.03, 0.03, 0.3, M.black, 0, 0.14, 0.28, bk);
    bk.position.set(st.x, top + 0.12, st.z - 0.05);
    bk.userData.needs = st.needs;
    g.add(bk);
    baskets.push(bk);
  }
  // fry holding tray with heat lamp
  const ft = STATIONS.find((s) => s.id === 'frytray')!;
  box(0.5, 0.08, 0.42, M.steel, ft.x, top, ft.z - 0.03, g);
  const heatLamps: THREE.Mesh[] = [];
  const hl = box(0.45, 0.05, 0.2, M.glow, ft.x, F + 1.5, ft.z, g); heatLamps.push(hl);
  const fb = model('friesEmpty', 0.12); fb.position.set(ft.x + 0.32, top, ft.z - 0.2); g.add(fb);
  const fb2 = model('friesEmpty', 0.12); fb2.position.set(ft.x + 0.32, top + 0.08, ft.z - 0.2); g.add(fb2);
  // trash
  const tr = STATIONS.find((s) => s.id === 'trash')!;
  const bin = cyl(0.22, 0.75, mat('#5c6670', { roughness: 0.6 })); bin.position.set(tr.x, F + 0.375, tr.z); g.add(bin);
  const lid = cyl(0.23, 0.05, M.black); lid.position.set(tr.x, F + 0.77, tr.z); g.add(lid);

  // hatch side: tablet, sign, register, pass heat lamps, drinks, ice cream
  const tb = STATIONS.find((s) => s.id === 'tablet')!;
  const stand = box(0.04, 0.22, 0.04, M.darkSteel, tb.x, top, tb.z, g); void stand;
  const pad = box(0.34, 0.24, 0.02, M.black, tb.x, top + 0.2, tb.z, g); pad.rotation.x = -0.5;
  const scr = box(0.3, 0.2, 0.005, M.screen, tb.x, top + 0.22, tb.z - 0.012, g); scr.rotation.x = -0.5;

  const reg = STATIONS.find((s) => s.id === 'register')!;
  box(0.4, 0.12, 0.3, M.darkSteel, reg.x, top, reg.z - 0.05, g);
  const rs = box(0.32, 0.22, 0.03, M.screen, reg.x, top + 0.18, reg.z + 0.08, g); rs.rotation.x = 0.25;

  // pass heat lamps
  for (let i = 0; i < 3; i++) heatLamps.push(box(0.5, 0.05, 0.18, M.glow, PASS.x0 + 0.33 + i * 0.66, F + T.hatch.y1 - 0.08, 0.95, g));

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
  for (let i = 0; i < 4; i++) { const c = model('cup', 0.1); c.position.set(cupsSt.x + (i % 2) * 0.12 - 0.06, top + Math.floor(i / 2) * 0.09, cupsSt.z - 0.05); g.add(c); }
  const iceSt = STATIONS.find((s) => s.id === 'ice')!;
  box(0.26, 0.55, 0.3, M.steel, iceSt.x, top, iceSt.z + 0.05, g);
  box(0.2, 0.1, 0.02, mat('#bfe8ff', { emissive: '#7fd0ff', emissiveIntensity: 0.6 }), iceSt.x, top + 0.38, iceSt.z - 0.105, g);
  slab(1.2, 2.0, top, top + 0.75, 1.0, T.maxZ, M.darkSteel, g);
  slab(1.2, 2.0, top + 0.65, top + 0.75, 0.82, 1.0, M.darkSteel, g);
  for (const st of STATIONS.filter((s) => s.kind === 'nozzle')) {
    const f = st.arg!;
    const col = f === 'cola' ? '#3a1d0e' : f === 'orange' ? '#ff8a1c' : '#bde05a';
    box(0.18, 0.2, 0.02, mat(col, { emissive: col, emissiveIntensity: 0.25 }), st.x, top + 0.4, 0.99, g);
    const nz = cyl(0.025, 0.08, M.steel, 8); nz.position.set(st.x, top + 0.6, 0.9); g.add(nz);
    box(0.16, 0.015, 0.14, M.black, st.x, top, st.z - 0.05, g); // drip tray
  }
  // soft serve machine + cones
  const ss = STATIONS.find((s) => s.id === 'softserve')!;
  box(0.45, 0.7, 0.35, M.white, ss.x, top, ss.z + 0.08, g);
  box(0.4, 0.15, 0.02, mat('#ff9ad5'), ss.x, top + 0.5, ss.z - 0.1, g);
  for (const dx of [-0.1, 0.1]) { const n = cyl(0.03, 0.1, M.steel, 8); n.position.set(ss.x + dx, top + 0.38, ss.z - 0.08); g.add(n); }
  const conesSt = STATIONS.find((s) => s.id === 'cones')!;
  for (let i = 0; i < 3; i++) { const c = model('iceCreamCone', 0.07); c.position.set(conesSt.x - 0.08 + i * 0.08, top, conesSt.z - 0.05); g.add(c); }

  // extinguisher bracket
  const ex = STATIONS.find((s) => s.id === 'extinguisher')!;
  box(0.03, 0.25, 0.12, M.darkSteel, ex.x - 0.08, F + 0.75, ex.z, g);

  // menu board (outside, beside the window) — redrawn when the level changes
  const menuBoard = canvasTex(768, 1024, () => {});
  const mb = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 2.0), new THREE.MeshStandardMaterial({ map: menuBoard, emissive: '#ffffff', emissiveMap: menuBoard, emissiveIntensity: 0.25 }));
  mb.position.set(2.05, F + 1.25, T.maxZ + w + 0.012);
  g.add(mb);

  const anchors: Record<string, THREE.Vector3> = {};
  for (const st of STATIONS) anchors[st.id] = new THREE.Vector3(st.x, (st.inside ?? true) ? F + st.y : st.y, st.z);
  const anchor = (id: string) => anchors[id] ?? new THREE.Vector3();

  let signState: boolean | null = null;
  const view: TruckView = {
    setSignIf(open) { if (signState !== open) { signState = open; view.setSign(open); } },
    group: g, solids, roof, shutter, sign, menuBoard, binFill, binLabel, toasterGlow, baskets, oil, heatLamps, interiorLight, anchor,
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
      const f = binFill[id];
      if (f) { f.scale.y = Math.max(0.02, Math.min(1, n / max)); f.visible = n > 0; }
      const t = binLabel[id];
      if (t) redraw(t, (c, cw, ch) => {
        roundRect(c, 4, 4, cw - 8, ch - 8, 24); c.fillStyle = n > 0 ? 'rgba(255,255,255,.92)' : 'rgba(255,90,80,.95)'; c.fill();
        const name = id === 'bin_bun' ? HE.layers.bun : HE.layers[id.slice(4) as Layer];
        rtlText(c, name, cw / 2, 42, 40, '#222', { weight: 800 });
        rtlText(c, String(n), cw / 2, 92, 40, n > 0 ? '#2a6' : '#fff', { weight: 900 });
      });
    },
  };
  view.setSign(false);
  view.setMenu(1);
  return view;
}
