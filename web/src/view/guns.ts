// Cartoon guns (chunky, a bit oversized so they read from across the promenade): the pistol a hunted customer pulls
// out of the pocket, and the staff meal's shooting range weapons. Every gun: origin = the top of the grip (where the
// hand holds it), barrel along +z, up = +y; userData.muzzle = the muzzle's local point (for the flash / tracer).
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

const M = new Map<string, THREE.MeshStandardMaterial>();
const mt = (c: string, rough = 0.45, metal = 0) => {
  const k = `${c}|${rough}|${metal}`;
  if (!M.has(k)) M.set(k, new THREE.MeshStandardMaterial({ color: c, roughness: rough, metalness: metal }));
  return M.get(k)!;
};
const STEEL = () => mt('#3a3f48', 0.3, 0.75), BLACK = () => mt('#17191d', 0.55), WOOD = () => mt('#8b4d24', 0.55), CHROME = () => mt('#c9ced6', 0.2, 0.9);

function kit(g: THREE.Group) {
  const box = (w: number, h: number, d: number, m: THREE.Material, x: number, y: number, z: number, rx = 0) => {
    const o = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 2, Math.min(w, h, d) * 0.25), m);
    o.position.set(x, y, z); o.rotation.x = rx; o.castShadow = true; g.add(o); return o;
  };
  const cyl = (r: number, len: number, m: THREE.Material, x: number, y: number, z: number, r1 = r) => {
    const o = new THREE.Mesh(new THREE.CylinderGeometry(r1, r, len, 16), m);
    o.rotation.x = Math.PI / 2; o.position.set(x, y, z); o.castShadow = true; g.add(o); return o;
  };
  const guard = (r: number, x: number, y: number, z: number) => {
    const o = new THREE.Mesh(new THREE.TorusGeometry(r, r * 0.18, 6, 14, Math.PI), STEEL());
    o.rotation.set(0, Math.PI / 2, Math.PI); o.position.set(x, y, z); g.add(o); return o;
  };
  return { box, cyl, guard };
}

/** A big cartoon semi-automatic pistol: a chrome slide with sights and grooves, a black frame, a brown grip. */
export function pistolMesh(): THREE.Group {
  const g = new THREE.Group(), { box, cyl, guard } = kit(g);
  box(0.05, 0.055, 0.3, CHROME(), 0, 0.03, 0.07); // the slide
  for (let i = 0; i < 4; i++) box(0.052, 0.04, 0.006, STEEL(), 0, 0.03, -0.05 + i * 0.014); // grip grooves
  box(0.046, 0.035, 0.24, BLACK(), 0, -0.01, 0.07); // the frame under the slide
  cyl(0.013, 0.02, BLACK(), 0, 0.03, 0.225); // the muzzle (a dark hole)
  box(0.012, 0.016, 0.012, BLACK(), 0, 0.064, 0.2); // front sight
  box(0.034, 0.014, 0.012, BLACK(), 0, 0.064, -0.065); // rear sight
  box(0.016, 0.025, 0.02, BLACK(), 0, 0.045, -0.085, -0.5); // hammer
  box(0.044, 0.15, 0.06, WOOD(), 0, -0.085, -0.035, 0.28); // the grip, raked back
  box(0.048, 0.02, 0.065, BLACK(), 0, -0.16, -0.055, 0.28); // the magazine's base
  guard(0.026, 0, -0.03, 0.035); // trigger guard
  box(0.008, 0.026, 0.008, STEEL(), 0, -0.032, 0.03, 0.4); // trigger
  g.userData.muzzle = new THREE.Vector3(0, 0.03, 0.235);
  return g;
}

/** A pump shotgun: long barrel over the tube magazine, a wooden pump and stock. */
export function shotgunMesh(): THREE.Group {
  const g = new THREE.Group(), { box, cyl, guard } = kit(g);
  box(0.05, 0.13, 0.3, WOOD(), 0, -0.045, -0.3, 0.14); // stock
  box(0.044, 0.07, 0.13, WOOD(), 0, -0.02, -0.09, -0.3); // wrist
  box(0.054, 0.07, 0.22, STEEL(), 0, 0.015, 0.07); // receiver
  cyl(0.017, 0.55, STEEL(), 0, 0.035, 0.45); // barrel
  cyl(0.013, 0.42, STEEL(), 0, 0.0, 0.38); // magazine tube
  box(0.056, 0.05, 0.16, WOOD(), 0, 0.0, 0.33); // the pump
  for (let i = 0; i < 5; i++) box(0.058, 0.006, 0.006, mt('#5c3014', 0.6), 0, 0.0, 0.27 + i * 0.03); // pump grooves
  box(0.01, 0.012, 0.01, mt('#f2c230', 0.3, 0.4), 0, 0.058, 0.72); // brass bead sight
  guard(0.022, 0, -0.025, 0.0);
  g.userData.muzzle = new THREE.Vector3(0, 0.035, 0.73);
  return g;
}

/** A stubby submachine gun: a boxy receiver, a long magazine down the front of the grip, a folding wire stock. */
export function uziMesh(): THREE.Group {
  const g = new THREE.Group(), { box, cyl, guard } = kit(g);
  box(0.05, 0.07, 0.26, BLACK(), 0, 0.02, 0.07); // receiver
  box(0.04, 0.12, 0.05, BLACK(), 0, -0.07, 0.0, 0.1); // the grip with the magazine inside
  box(0.036, 0.09, 0.034, STEEL(), 0, -0.16, 0.012, 0.1); // the long magazine sticking out
  cyl(0.011, 0.07, STEEL(), 0, 0.02, 0.23); // barrel stub
  box(0.03, 0.02, 0.012, STEEL(), 0, 0.064, 0.16); // front sight
  box(0.012, 0.012, 0.2, STEEL(), 0.022, 0.0, -0.12); // the wire stock
  box(0.012, 0.012, 0.2, STEEL(), -0.022, 0.0, -0.12);
  box(0.056, 0.05, 0.012, STEEL(), 0, -0.01, -0.22); // its butt
  box(0.03, 0.012, 0.03, CHROME(), 0, 0.06, 0.02); // the cocking knob
  guard(0.022, 0, -0.025, 0.05);
  g.userData.muzzle = new THREE.Vector3(0, 0.02, 0.27);
  return g;
}

/** A big six-shooter revolver: a drum with chambers, a long barrel with a rib, an ivory grip. */
export function revolverMesh(): THREE.Group {
  const g = new THREE.Group(), { box, cyl, guard } = kit(g);
  box(0.044, 0.05, 0.1, STEEL(), 0, 0.03, 0.0); // the frame
  cyl(0.032, 0.06, STEEL(), 0, 0.03, 0.03); // the drum, six chambers
  for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; cyl(0.007, 0.062, BLACK(), Math.cos(a) * 0.019, 0.03 + Math.sin(a) * 0.019, 0.03); }
  cyl(0.012, 0.22, STEEL(), 0, 0.04, 0.17); // barrel
  box(0.012, 0.012, 0.2, STEEL(), 0, 0.054, 0.17); // the rib on top
  box(0.044, 0.13, 0.05, mt('#e9dcc0', 0.5), 0, -0.07, -0.04, 0.4); // ivory grip
  box(0.012, 0.03, 0.025, STEEL(), 0, 0.055, -0.05, -0.6); // hammer
  guard(0.022, 0, -0.012, 0.01);
  g.userData.muzzle = new THREE.Vector3(0, 0.04, 0.29);
  return g;
}
