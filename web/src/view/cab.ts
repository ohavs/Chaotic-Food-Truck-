// The cab's inside (user s30): you walk in from the kitchen through a doorway in its east wall. The driver's seat on the
// left (north) with the steering wheel, the passenger seat on the right, a dashboard with gauges, a radio and a glove box,
// pedals, a gear stick, a rear-view mirror with a hanging air freshener, sun visors, a dome lamp, a rubber floor mat.
// Local frame of the cab group: x = 0 at the back of the cab (the kitchen's outer east wall), +x towards the windscreen,
// y = world height, z across (the driver at −z).
import * as THREE from 'three';
import { CAB, FLOOR } from '../data/layout';
import { canvasTex, FONT, roundRect } from './canvas';
import { EM, rbox } from './equip';

const std = (color: string, o: Partial<THREE.MeshStandardMaterialParameters> = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.6, ...o });
const shadow = <T extends THREE.Object3D>(o: T) => { o.traverse((c) => { if ((c as THREE.Mesh).isMesh) c.castShadow = c.receiveShadow = true; }); return o; };

export interface CabInside { group: THREE.Group; press: () => void }

/** Woven seat fabric: dark blue with a lighter check (old work van). */
let _fab: THREE.Texture | null = null;
const fabric = () => (_fab ??= canvasTex(128, 128, (g, w, h) => {
  g.fillStyle = '#2c3a55'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < w; i += 8) { g.fillStyle = 'rgba(255,255,255,.06)'; g.fillRect(i, 0, 3, h); g.fillRect(0, i, w, 3); }
  for (let i = 0; i < 400; i++) { g.fillStyle = `rgba(0,0,0,${Math.random() * 0.15})`; g.fillRect(Math.random() * w, Math.random() * h, 2, 2); }
}, [3, 3]));

/** A van seat facing +x, its sitting spot at the origin (the cushion's top ~0.4 m over the floor). */
function seat(driver: boolean) {
  const g = new THREE.Group(), m = new THREE.MeshStandardMaterial({ map: fabric(), roughness: 0.95 }), side = std('#1f2533', { roughness: 0.8 });
  rbox(0.4, 0.2, 0.42, 0.03, std('#2a2d33', { metalness: 0.4 }), -0.05, 0, 0, g); // the base on its rails
  const cu = rbox(0.5, 0.14, CAB.seatW - 0.02, 0.06, m, -0.02, 0.24, 0, g); cu.rotation.z = 0.06; // the cushion, nose up a bit
  for (const s of [-1, 1]) rbox(0.46, 0.1, 0.05, 0.025, side, -0.02, 0.27, s * (CAB.seatW / 2 - 0.02), g); // side bolsters
  const back = new THREE.Group(); back.position.set(-0.23, 0.36, 0); back.rotation.z = 0.12; g.add(back); // reclined a little
  rbox(0.16, 0.66, CAB.seatW - 0.04, 0.07, m, 0, 0, 0, back);
  for (const s of [-1, 1]) rbox(0.18, 0.5, 0.05, 0.025, side, 0.02, 0.06, s * (CAB.seatW / 2 - 0.03), back);
  for (const s of [-1, 1]) { const r = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.1, 8), EM().chrome); r.position.set(-0.01, 0.73, s * 0.08); back.add(r); }
  rbox(0.12, 0.2, 0.28, 0.06, m, -0.01, 0.78, 0, back); // the headrest
  if (driver) { // a seat belt across the back
    const belt = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.62, 0.05), std('#111318', { roughness: 0.9 }));
    belt.position.set(0.09, 0.36, 0.08); belt.rotation.x = 0.55; back.add(belt);
  }
  return shadow(g);
}

/** The steering wheel on its column, facing the driver (−x); `pad` = the horn in its middle. */
function steeringWheel() {
  const g = new THREE.Group(), E = EM(), grip = std('#1b1c20', { roughness: 0.75 });
  const tilt = new THREE.Group(); tilt.rotation.z = -0.5; g.add(tilt); // leaning back towards the driver
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.022, 10, 40), grip); rim.rotation.y = Math.PI / 2; tilt.add(rim);
  for (const a of [0, Math.PI * 0.75, -Math.PI * 0.75]) { // three spokes (the bottom one down, two on the sides)
    const sp = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.17, 0.04), grip);
    sp.position.set(0, Math.cos(a + Math.PI) * 0.09, Math.sin(a + Math.PI) * 0.09); sp.rotation.x = -(a + Math.PI); tilt.add(sp);
  }
  const pad = new THREE.Group(); tilt.add(pad);
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.07, 0.05, 24), grip); hub.rotation.z = Math.PI / 2; pad.add(hub);
  const logo = new THREE.Mesh(new THREE.CircleGeometry(0.035, 24), std('#ffd23f', { roughness: 0.3, metalness: 0.3 }));
  logo.rotation.y = -Math.PI / 2; logo.position.x = -0.026; pad.add(logo);
  const col = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 0.3, 14), std('#25272c', { roughness: 0.7 }));
  col.rotation.z = Math.PI / 2; col.position.x = 0.15; tilt.add(col);
  // indicator stalk + wiper stalk
  for (const s of [-1, 1]) { const st = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.009, 0.14, 8), E.black); st.rotation.x = Math.PI / 2; st.position.set(0.08, 0.02, s * 0.1); tilt.add(st); }
  return { group: shadow(g), pad };
}

/** The gauge cluster's face: speedometer, rev counter, fuel, a few warning lights. */
function gauges() {
  return canvasTex(512, 192, (g, w, h) => {
    g.fillStyle = '#0d0f13'; roundRect(g, 0, 0, w, h, 40); g.fill();
    const dial = (cx: number, r: number, max: number, step: number, red: number) => {
      g.save(); g.translate(cx, h / 2 + 8);
      g.fillStyle = '#16191f'; g.beginPath(); g.arc(0, 0, r, 0, Math.PI * 2); g.fill();
      g.strokeStyle = '#8fd3ff'; g.lineWidth = 3; g.beginPath(); g.arc(0, 0, r - 4, Math.PI * 0.75, Math.PI * 2.25); g.stroke();
      for (let v = 0; v <= max; v += step) {
        const a = Math.PI * 0.75 + (v / max) * Math.PI * 1.5;
        g.strokeStyle = v >= red ? '#ff4a3a' : '#e8f4ff'; g.lineWidth = 3;
        g.beginPath(); g.moveTo(Math.cos(a) * (r - 8), Math.sin(a) * (r - 8)); g.lineTo(Math.cos(a) * (r - 20), Math.sin(a) * (r - 20)); g.stroke();
        g.fillStyle = '#cfe6f5'; g.font = `600 ${r * 0.17}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillText(String(v), Math.cos(a) * (r - 36), Math.sin(a) * (r - 36));
      }
      const a = Math.PI * 0.85; // parked: the needle rests at the bottom
      g.strokeStyle = '#ff7a3d'; g.lineWidth = 5; g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(a) * (r - 14), Math.sin(a) * (r - 14)); g.stroke();
      g.fillStyle = '#30343b'; g.beginPath(); g.arc(0, 0, 10, 0, Math.PI * 2); g.fill();
      g.restore();
    };
    dial(140, 84, 140, 20, 120);
    dial(372, 84, 7, 1, 6);
    // fuel (low, of course) + warning lights in the middle
    g.fillStyle = '#ffb020'; g.fillRect(244, 40, 24, 24);
    g.fillStyle = '#ff4a3a'; g.beginPath(); g.arc(256, 150, 10, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#4ad07a'; g.beginPath(); g.moveTo(236, 104); g.lineTo(250, 94); g.lineTo(250, 114); g.closePath(); g.fill();
  });
}

/** A car radio's face (the station on its little screen). */
function radioFace() {
  return canvasTex(256, 96, (g, w, h) => {
    g.fillStyle = '#121418'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#0b2a1e'; roundRect(g, 64, 16, 128, 40, 6); g.fill();
    g.fillStyle = '#5dffb0'; g.font = `700 30px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('88.0 FM', 128, 37);
    g.fillStyle = '#3a3e46'; for (let i = 0; i < 6; i++) { roundRect(g, 30 + i * 34, 66, 26, 18, 4); g.fill(); }
    for (const x of [28, 228]) { g.fillStyle = '#50555e'; g.beginPath(); g.arc(x, 36, 18, 0, Math.PI * 2); g.fill(); }
  });
}

export function cabInside(): CabInside {
  const g = new THREE.Group(), E = EM(), F = FLOOR, half = CAB.half, len = CAB.x1 - CAB.x0;
  const dash = std('#2b2e35', { roughness: 0.7 }), trim = std('#3a3e46', { roughness: 0.65 }), lining = std('#d8d2c4', { roughness: 0.9 });

  // floor: a ribbed rubber mat (over the kitchen wall's thickness too, so the doorway has no gap)
  const mat = canvasTex(128, 128, (c, w, h) => { c.fillStyle = '#25282e'; c.fillRect(0, 0, w, h); c.fillStyle = '#31353c'; for (let x = 4; x < w; x += 16) c.fillRect(x, 0, 7, h); }, [4, 6]);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(len + 0.12, half * 2), new THREE.MeshStandardMaterial({ map: mat, roughness: 0.95 }));
  floor.rotation.x = -Math.PI / 2; floor.position.set((len - 0.12) / 2, F + 0.003, 0); floor.receiveShadow = true; g.add(floor);
  // back wall lining (inside the cab, around the doorway) + a door frame
  const dz0 = CAB.door.z0, dz1 = CAB.door.z1, top = 2.52;
  const panel = (z0: number, z1: number, y0: number, y1: number) => {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(z1 - z0, y1 - y0), lining);
    p.rotation.y = Math.PI / 2; p.position.set(0.006, (y0 + y1) / 2, (z0 + z1) / 2); g.add(p);
  };
  panel(-half, dz0, F, top); panel(dz1, half, F, top); panel(dz0, dz1, F + CAB.door.h, top);
  for (const z of [dz0, dz1]) rbox(0.13, CAB.door.h, 0.04, 0.012, trim, -0.03, F, z + (z === dz0 ? -0.02 : 0.02), g);
  rbox(0.13, 0.04, dz1 - dz0 + 0.08, 0.012, trim, -0.03, F + CAB.door.h, (dz0 + dz1) / 2, g);
  // ceiling lining + a dome lamp
  const cs = new THREE.Shape(); // follows the roof's inside down to the top of the windscreen
  cs.moveTo(0, top - 0.004); cs.lineTo(0.52, top - 0.004); cs.quadraticCurveTo(0.7, top - 0.004, 0.8, 2.365);
  cs.lineTo(0.79, 2.355); cs.quadraticCurveTo(0.69, top - 0.014, 0.52, top - 0.014); cs.lineTo(0, top - 0.014); cs.closePath();
  const ceil = new THREE.Mesh(new THREE.ExtrudeGeometry(cs, { depth: half * 2, bevelEnabled: false, curveSegments: 10 }), lining);
  ceil.position.z = -half; g.add(ceil);
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.09, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), std('#fff6d8', { emissive: '#ffe6a8', emissiveIntensity: 0.9 }));
  lamp.rotation.x = Math.PI; lamp.scale.y = 0.35; lamp.position.set(0.32, top - 0.01, 0); g.add(lamp);

  // dashboard: one dark moulding across the cab, its top running up to the windscreen
  const ds = new THREE.Shape();
  ds.moveTo(len - 0.03, F); ds.lineTo(len - 0.03, 1.12); ds.quadraticCurveTo(len - 0.03, 1.33, len + 0.12, 1.35); ds.lineTo(1.43, 1.47); ds.lineTo(1.43, F); ds.closePath();
  const dg = new THREE.ExtrudeGeometry(ds, { depth: half * 2, bevelEnabled: false });
  const db = new THREE.Mesh(dg, dash); db.position.z = -half; g.add(shadow(db));
  // gauge cluster in a hood in front of the driver, the radio + vents in the middle, the glove box on the passenger side
  const dx = len - 0.035, zD = CAB.seats[0], zP = CAB.seats[1];
  const hood = rbox(0.14, 0.05, 0.42, 0.02, dash, dx + 0.04, 1.33, zD, g); hood.rotation.z = 0.15;
  const gc = new THREE.Mesh(new THREE.PlaneGeometry(0.38, 0.14), new THREE.MeshStandardMaterial({ map: gauges(), emissive: '#ffffff', emissiveMap: gauges(), emissiveIntensity: 0.25, roughness: 0.3 }));
  gc.rotation.y = -Math.PI / 2; gc.rotation.x = 0; gc.position.set(dx - 0.002, 1.24, zD); g.add(gc);
  const rf = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 0.09), new THREE.MeshStandardMaterial({ map: radioFace(), emissive: '#ffffff', emissiveMap: radioFace(), emissiveIntensity: 0.2 }));
  rf.rotation.y = -Math.PI / 2; rf.position.set(dx - 0.003, 1.08, 0); g.add(rf);
  for (const vz of [-0.16, 0.16]) { // round air vents
    const v = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.02, 20), trim); v.rotation.z = Math.PI / 2; v.position.set(dx - 0.008, 1.22, vz); g.add(v);
    for (let k = -1; k <= 1; k++) rbox(0.004, 0.008, 0.07, 0.002, E.black, dx - 0.02, 1.215 + k * 0.025, vz, g);
  }
  const glove = rbox(0.02, 0.18, 0.42, 0.015, trim, dx - 0.01, 0.98, zP, g); void glove;
  rbox(0.022, 0.025, 0.08, 0.01, E.chrome, dx - 0.024, 1.12, zP, g); // its latch
  // gear stick between the seats, on the floor by the dashboard; pedals under the wheel
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.035, 16, 12), std('#141519', { roughness: 0.4 }));
  const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.013, 0.42, 8), E.chrome);
  stick.position.set(len - 0.16, F + 0.22, -0.02); stick.rotation.z = 0.35; knob.position.set(len - 0.235, F + 0.42, -0.02);
  const boot = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.1, 12), std('#1c1d21', { roughness: 0.95 })); boot.position.set(len - 0.09, F + 0.05, -0.02);
  g.add(shadow(stick), shadow(knob), shadow(boot));
  for (const [pz, w] of [[zD - 0.1, 0.07], [zD + 0.02, 0.09], [zD + 0.14, 0.07]] as const) {
    const p = rbox(0.02, 0.1, w, 0.008, E.rubber, len - 0.1, F + 0.08, pz, g); p.rotation.z = -0.5;
  }
  // the steering wheel (its column comes out of the dashboard)
  const wheel = steeringWheel();
  wheel.group.position.set(CAB.wheel.x - CAB.x0, CAB.wheel.y, CAB.wheel.z); g.add(wheel.group);
  // the seats
  CAB.seats.forEach((z, i) => { const s = seat(i === 0); s.position.set(CAB.seatX - CAB.x0, F + 0.0, z); g.add(s); });
  // rear-view mirror with a hanging little-tree air freshener, sun visors
  const mx = 0.9, my = 2.3;
  const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.1, 8), E.black); arm.position.set(mx + 0.04, my + 0.06, 0); g.add(arm);
  rbox(0.03, 0.07, 0.24, 0.02, E.black, mx, my - 0.04, 0, g);
  const mg = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 0.055), new THREE.MeshStandardMaterial({ color: '#d8eef8', metalness: 1, roughness: 0.05 }));
  mg.rotation.y = -Math.PI / 2; mg.position.set(mx - 0.016, my - 0.005, 0); g.add(mg);
  const str = new THREE.Mesh(new THREE.CylinderGeometry(0.002, 0.002, 0.14, 4), std('#ffffff')); str.position.set(mx - 0.02, my - 0.11, 0.05); g.add(str);
  const tree = new THREE.Shape(); tree.moveTo(0, 0.1); tree.lineTo(0.035, 0.05); tree.lineTo(0.02, 0.05); tree.lineTo(0.045, 0); tree.lineTo(0.008, 0); tree.lineTo(0.008, -0.02); tree.lineTo(-0.008, -0.02); tree.lineTo(-0.008, 0); tree.lineTo(-0.045, 0); tree.lineTo(-0.02, 0.05); tree.lineTo(-0.035, 0.05); tree.closePath();
  const tr = new THREE.Mesh(new THREE.ShapeGeometry(tree), std('#3fbf5a', { side: THREE.DoubleSide, roughness: 0.8 }));
  tr.rotation.y = -Math.PI / 2 + 0.4; tr.position.set(mx - 0.02, my - 0.3, 0.05); g.add(tr);
  for (const z of [zD, zP]) { const v = rbox(0.24, 0.02, 0.44, 0.01, std('#c9c1b0', { roughness: 0.9 }), 0.68, 2.44, z, g); v.rotation.z = -0.25; }
  // a bobbing burger toy on the dashboard
  const bob = new THREE.Group();
  const bun = (y: number, c: string, s: number) => { const b = new THREE.Mesh(new THREE.SphereGeometry(0.04, 14, 8), std(c, { roughness: 0.6 })); b.scale.set(1, s, 1); b.position.y = y; bob.add(b); };
  bun(0.0, '#e9a13b', 0.35); bun(0.022, '#5a3218', 0.25); bun(0.045, '#f2a33c', 0.6);
  bob.position.set(1.22, 1.42, 0.32); g.add(bob);
  bob.onBeforeRender = () => { bob.rotation.z = Math.sin(performance.now() / 260) * 0.12; };

  // horn: the pad dips when pressed and springs back
  let pressT = -1e9;
  const hub = wheel.pad.children[0] as THREE.Mesh;
  hub.onBeforeRender = () => { const k = Math.max(0, 1 - (performance.now() - pressT) / 220); wheel.pad.position.x = 0.025 * k; };
  return { group: g, press: () => { pressT = performance.now(); } };
}
