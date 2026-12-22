// Under-counter cabinets (user s44: "you overdid it, everything is fridges: 4-6 fridge doors, the rest regular doors
// for dry products"). A cold one = a glass-door freezer, lit inside, frost on the pane, -18°C on its display; a dry one
// = a plain brushed-steel door. Both have a shelf: a carton on the floor, one on the shelf (layout CABS). What's put
// away inside is drawn by game.ts (the same carton / piece meshes as anywhere). The door swings open while you aim at
// one of its spots (`setOpen`), so the solid ones show what's in them.
import * as THREE from 'three';
import { EM, rbox } from './equip';

let linerC: THREE.Material | null = null, linerD: THREE.Material | null = null, glassM: THREE.Material | null = null, shelfC: THREE.Material | null = null, lampM: THREE.Material | null = null, frostM: THREE.Material | null = null;
const mats = () => {
  linerC ??= new THREE.MeshStandardMaterial({ color: '#eef3f6', roughness: 0.4, emissive: '#e8f4ff', emissiveIntensity: 0.32, side: THREE.BackSide });
  linerD ??= new THREE.MeshStandardMaterial({ color: '#efe4cf', roughness: 0.6, metalness: 0, side: THREE.BackSide });
  glassM ??= new THREE.MeshStandardMaterial({ color: '#d6ecf7', metalness: 0.3, roughness: 0.05, transparent: true, opacity: 0.16, depthWrite: false });
  shelfC ??= new THREE.MeshStandardMaterial({ color: '#cfe6f0', metalness: 0.2, roughness: 0.1, transparent: true, opacity: 0.45 });
  lampM ??= new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: '#dff2ff', emissiveIntensity: 1.2 });
  frostM ??= new THREE.MeshStandardMaterial({ color: '#ffffff', transparent: true, opacity: 0.35, depthWrite: false });
  return { linerC, linerD, glass: glassM, shelfC, lamp: lampM, frost: frostM };
};
let doorM: THREE.MeshStandardMaterial | null = null;
/** The cold display (canvas, once). */
let dispTex: THREE.CanvasTexture | null = null;
function display() {
  if (!dispTex) {
    const c = document.createElement('canvas'); c.width = 128; c.height = 44;
    const g = c.getContext('2d')!;
    g.fillStyle = '#0b1420'; g.beginPath(); g.roundRect(0, 0, 128, 44, 10); g.fill();
    g.font = '800 27px monospace'; g.fillStyle = '#6cc8ff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('-18°C', 64, 24);
    dispTex = new THREE.CanvasTexture(c); dispTex.colorSpace = THREE.SRGBColorSpace;
  }
  return dispTex;
}

export interface Cabinet {
  group: THREE.Group;
  /** The door leaf (its middle at the bottom, w wide, h high in its own frame): a click anywhere on it opens / shuts it. */
  leaf: THREE.Object3D; w: number; h: number;
  /** 0 = shut … 1 = wide open (eased by the caller). */
  setOpen: (k: number) => void;
}
/** A cabinet w wide, h high, d deep, built into a counter: origin = the middle of its front at the floor, the door at
 *  z = 0 facing +z, the inside towards −z. `shelfY` = the shelf's height over the floor. */
export function cabinet(w: number, h: number, d: number, cold: boolean, shelfY: number): Cabinet {
  const g = new THREE.Group(), E = EM(), M = mats(), f = 0.035;
  const liner = new THREE.Mesh(new THREE.BoxGeometry(w - 0.02, h - 0.02, d - 0.02), cold ? M.linerC : M.linerD); // the inside walls
  liner.position.set(0, h / 2, -d / 2); liner.receiveShadow = true; g.add(liner);
  if (d >= 0.26) {
    const shelf = new THREE.Mesh(new THREE.BoxGeometry(w - 0.04, 0.01, d - 0.06), cold ? M.shelfC : E.steel);
    shelf.position.set(0, shelfY - 0.005, -d / 2); shelf.receiveShadow = true; g.add(shelf);
    rbox(w - 0.04, 0.014, 0.014, 0.004, E.chrome, 0, shelfY - 0.012, -0.04, g); // the shelf's front edge
  }
  if (cold) { const lamp = new THREE.Mesh(new THREE.BoxGeometry(w * 0.6, 0.01, 0.025), M.lamp); lamp.position.set(0, h - 0.03, -0.07); g.add(lamp); }
  rbox(w, 0.06, 0.02, 0.004, E.steelDark, 0, 0, -0.012, g); // the kick plate under the door
  if (d < 0.26) { // too shallow for anything (over the rear wheel, hatch side): a plain panel with vents, not a door
    if (!doorM) { doorM = (E.steel as THREE.MeshStandardMaterial).clone(); doorM.roughness = 0.4; }
    const pn = new THREE.Group(); g.add(pn);
    rbox(w - 0.006, h - 0.06, 0.02, 0.006, doorM, 0, 0.06, 0, pn);
    for (let i = 0; i < 4; i++) rbox(w * 0.5, 0.01, 0.006, 0.003, E.steelDark, 0, 0.14 + i * 0.03, 0.011, pn);
    g.traverse((m) => { if ((m as THREE.Mesh).isMesh && m !== liner) m.castShadow = m.receiveShadow = true; });
    return { group: g, leaf: pn, w: 0, h: 0, setOpen: () => {} };
  }
  // the door, hinged on its left edge (seen from the aisle)
  const hinge = new THREE.Group(); hinge.position.set(-w / 2, 0.06, 0.004); g.add(hinge);
  const dh = h - 0.06, dw = w - 0.006, leaf = new THREE.Group(); leaf.position.x = dw / 2; hinge.add(leaf);
  if (cold) { // a steel frame round a pane of glass, frost along the bottom, the display
    rbox(dw, f, 0.03, 0.006, E.steel, 0, 0, 0, leaf); rbox(dw, f * 1.5, 0.03, 0.006, E.steel, 0, dh - f * 1.5, 0, leaf);
    rbox(f, dh, 0.03, 0.006, E.steel, -dw / 2 + f / 2, 0, 0, leaf); rbox(f, dh, 0.03, 0.006, E.steel, dw / 2 - f / 2, 0, 0, leaf);
    const gl = new THREE.Mesh(new THREE.PlaneGeometry(dw - f * 2, dh - f * 2.5), M.glass);
    gl.position.set(0, f + (dh - f * 2.5) / 2, 0.008); gl.renderOrder = 2; leaf.add(gl);
    const fr = new THREE.Mesh(new THREE.PlaneGeometry(dw - f * 2, 0.05), M.frost); fr.position.set(0, f + 0.025, 0.009); leaf.add(fr);
    const disp = new THREE.Mesh(new THREE.PlaneGeometry(0.09, 0.031), new THREE.MeshBasicMaterial({ map: display(), toneMapped: false }));
    disp.position.set(dw / 2 - f - 0.06, dh - f * 0.75, 0.017); leaf.add(disp);
  } else { // a plain painted panel with a raised middle
    if (!doorM) { doorM = (E.steel as THREE.MeshStandardMaterial).clone(); doorM.roughness = 0.4; } // painted turquoise (user s46: no grey)
    rbox(dw, dh, 0.022, 0.006, doorM, 0, 0, 0, leaf);
    rbox(dw - 0.08, dh - 0.08, 0.008, 0.004, doorM, 0, 0.04, 0.014, leaf);
  }
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, Math.min(0.3, dh * 0.42), 12), E.chrome); // a vertical bar handle on the free edge
  bar.position.set(dw / 2 - 0.05, dh * 0.62, 0.045); leaf.add(bar);
  for (const sy of [-1, 1]) { const st = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.034, 8), E.chrome); st.rotation.x = Math.PI / 2; st.position.set(dw / 2 - 0.05, dh * 0.62 + sy * Math.min(0.13, dh * 0.19), 0.028); leaf.add(st); }
  g.traverse((m) => { if ((m as THREE.Mesh).isMesh && m !== liner) m.castShadow = m.receiveShadow = true; });
  return { group: g, leaf, w: dw, h: dh, setOpen: (k) => { hinge.rotation.y = -k * 1.75; } };
}
