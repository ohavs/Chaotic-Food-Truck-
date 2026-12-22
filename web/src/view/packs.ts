// Every product's pack (user s51: "go with the line of the frozen fries bag and the cups, it all looks uniform and
// precise"): the same printed bag (kits.ts packBag) in the product's own colour, its name, a window with real pictures
// of what's inside (rendered from the 3D models), and how it's kept. The cups are the kitchen's own stack of cups.
import * as THREE from 'three';
import { FLAVORS, FROZEN, STORE_OF, type Supply } from '../data/menu';
import { HE } from '../data/strings';
import { model } from './assets';
import { cupStack } from './equip';
import { itemMesh, layerMesh, paperBag } from './items';
import { packBag, type PackLook } from './kits';
import { picOf } from './thumbs';

type Pic = { build: () => THREE.Object3D; elev?: number; yaw?: number; n: number; size: number; deep?: number }; // deep = darker + stronger colours (pale things on a light window)
/** Colours (light → dark), the name's outline, the window's ground, what's in the window. */
const LOOK: Partial<Record<Supply, { c0: string; c1: string; ink: string; win?: string; pic?: Pic }>> = {
  buns: { c0: '#e9a24a', c1: '#a85c1c', ink: '#6b3508', win: '#fff0d2', pic: { build: () => model('bunTop', 0.13), elev: 0.5, n: 4, size: 200 } },
  patties: { c0: '#d9534a', c1: '#8f1f22', ink: '#5a0d10', win: '#fff1ea', pic: { build: () => model('pattyRaw', 0.125), elev: 0.75, n: 4, size: 195, deep: 0.3 } },
  bacon: { c0: '#e8745a', c1: '#a32c2c', ink: '#64130f', win: '#fff0e8', pic: { build: () => model('kBaconRaw', 0.12), elev: 0.9, yaw: 0.9, n: 4, size: 215 } },
  cheese: { c0: '#ffc53a', c1: '#d9860a', ink: '#8a4c00', win: '#fff6d8', pic: { build: () => layerMesh('cheese', null), elev: 0.8, n: 4, size: 200, deep: 0.45 } },
  lettuce: { c0: '#7ccf4a', c1: '#2f8a2c', ink: '#175014', win: '#eefbdc', pic: { build: () => layerMesh('lettuce', null), elev: 0.8, n: 4, size: 205, deep: 0.45 } },
  tomato: { c0: '#ff6a50', c1: '#c22a1c', ink: '#74100a', win: '#fff0ea', pic: { build: () => layerMesh('tomato', null), elev: 0.95, n: 4, size: 190 } },
  onion: { c0: '#b57ad0', c1: '#6f3590', ink: '#3f1558', win: '#dcb8ee', pic: { build: () => layerMesh('onion', null), elev: 0.95, n: 4, size: 205 } },
  pickles: { c0: '#a3bd3c', c1: '#566f12', ink: '#2f3f04', win: '#f6fbd2', pic: { build: () => layerMesh('pickles', null), elev: 0.95, n: 4, size: 205, deep: 0.25 } },
  ketchup: { c0: '#f2453a', c1: '#a81414', ink: '#5e0606', win: '#fff0ea', pic: { build: () => model('ketchup', 0.2), elev: 0.2, yaw: 0, n: 3, size: 215 } },
  mustard: { c0: '#ffce2e', c1: '#c98a00', ink: '#7a4c00', win: '#fffbe2', pic: { build: () => model('mustard', 0.2), elev: 0.2, yaw: 0, n: 3, size: 215 } },
  fryboxes: { c0: '#ff6b57', c1: '#c02a26', ink: '#6b0d0c', win: '#fff4d6', pic: { build: () => itemMesh({ t: 'frybox' }), elev: 0.3, yaw: 0.3, n: 3, size: 185 } },
  paper: { c0: '#26b3a4', c1: '#0f6d66', ink: '#06403c', win: '#fffdf6', pic: { build: () => itemMesh({ t: 'burger', layers: ['patty', 'pickles', 'ketchup'] }), elev: 0.7, n: 1, size: 270, deep: 0.25 } },
  syrup: { c0: '#5a4ad8', c1: '#2f1f8a', ink: '#170b52', win: '#f3f0ff' },
  cones: { c0: '#f7a8c4', c1: '#cf4f83', ink: '#7a1c45', win: '#fff4f8', pic: { build: () => model('iceCreamCone', 0.08), elev: 0.2, n: 3, size: 195 } },
  icemix: { c0: '#6fd0ee', c1: '#1f86b5', ink: '#0b4b6b', win: '#f2fbff', pic: { build: () => itemMesh({ t: 'cone', flavor: 'vanilla', fill: 1 }), elev: 0.2, n: 3, size: 215 } },
  bags: { c0: '#c9935a', c1: '#80501f', ink: '#4a2a08', win: '#fff8ea', pic: { build: () => paperBag(false), elev: 0.2, yaw: Math.PI + 0.5, n: 2, size: 205, deep: 0.35 } },
};
/** Does this product come in one of these packs? */
export const hasPack = (s: Supply) => s === 'cups' || !!LOOK[s];

/** Where the pictures go in the window: one big, or a loose heap (x, y = −1…1, turn). */
const SPREAD: Record<number, [number, number, number][]> = {
  1: [[0, 0, 0]],
  2: [[-0.42, 0.05, -0.12], [0.42, 0, 0.12]],
  3: [[-0.72, -0.06, -0.18], [0.72, -0.04, 0.2], [0, 0.08, 0]],
  4: [[-0.6, -0.55, -0.3], [0.62, -0.5, 0.35], [-0.56, 0.6, 0.25], [0.62, 0.62, -0.15]],
};
function art(s: Supply): PackLook['art'] {
  const p = LOOK[s]!.pic;
  if (p) {
    const pic = picOf(p.build, { elev: p.elev, yaw: p.yaw });
    return (c, x, y, w, h) => {
      if (s === 'paper') { // the wrapping paper's own red gingham behind a wrapped burger
        for (let i = 0; i * 22 < w; i++) { c.fillStyle = 'rgba(214,52,44,.42)'; if (i % 2) c.fillRect(x + i * 22, y, 22, h); }
        for (let j = 0; j * 22 < h; j++) { c.fillStyle = 'rgba(214,52,44,.42)'; if (j % 2) c.fillRect(x, y + j * 22, w, 22); }
      }
      for (const [u, v, r] of SPREAD[p.n]) {
        c.save(); c.translate(x + w / 2 + (u * w) / 2.6, y + h / 2 + (v * h) / 2.6); c.rotate(r);
        c.shadowColor = 'rgba(60,30,10,.38)'; c.shadowBlur = 9; c.shadowOffsetY = 5;
        if (p.deep) c.filter = `saturate(${1 + p.deep * 1.6}) brightness(${1 - p.deep * 0.28})`;
        c.drawImage(pic, -p.size / 2, -p.size / 2, p.size, p.size); c.restore();
      }
    };
  }
  // the drinks' syrup: three big drops, one per flavour, with bubbles
  return (c, x, y, w, h, R) => {
    const cols = [FLAVORS.cola.color, FLAVORS.orange.color, FLAVORS.lemon.color];
    cols.forEach((col, i) => {
      const cx = x + w * (0.2 + i * 0.3), cy = y + h * (i === 1 ? 0.5 : 0.58), r = i === 1 ? 46 : 36;
      c.beginPath(); c.moveTo(cx, cy - r * 1.75); c.bezierCurveTo(cx + r * 0.45, cy - r * 0.95, cx + r, cy - r * 0.45, cx + r, cy + r * 0.1); c.arc(cx, cy + r * 0.1, r, 0, Math.PI); c.bezierCurveTo(cx - r, cy - r * 0.45, cx - r * 0.45, cy - r * 0.95, cx, cy - r * 1.75); c.closePath();
      c.fillStyle = col; c.fill(); c.lineWidth = 5; c.strokeStyle = 'rgba(30,16,70,.28)'; c.stroke();
      c.fillStyle = 'rgba(255,255,255,.55)'; c.beginPath(); c.ellipse(cx - r * 0.42, cy - r * 0.05, r * 0.15, r * 0.34, 0.35, 0, Math.PI * 2); c.fill();
    });
    for (let i = 0; i < 16; i++) { c.beginPath(); c.arc(x + R() * w, y + h * 0.1 + R() * h * 0.85, 3 + R() * 6, 0, Math.PI * 2); c.lineWidth = 3; c.strokeStyle = 'rgba(90,74,216,.4)'; c.stroke(); }
  };
}
/** The product's pack. Lies flat like the frozen bag (the cups: a stack with one cup beside it). */
export function packMesh(s: Supply): THREE.Object3D {
  if (s === 'cups') {
    const g = new THREE.Group(), st = cupStack(8), one = itemMesh({ t: 'cup', ice: false, flavor: null, fill: 0 });
    st.remove(st.children[0]); // (without the counter's chrome ring)
    st.position.set(-0.05, 0, -0.02); one.position.set(0.055, 0, 0.03); g.add(st, one);
    return g;
  }
  const g = packBag(`pack:${s}`, () => {
    const L = LOOK[s]!, frozen = FROZEN.includes(s);
    return { ...L, win: L.win ?? '#fff8e8', frozen, name: HE.packs[s]!, pill: frozen ? HE.truck.frozen : STORE_OF[s] === 'cold' ? HE.packs.cold : HE.packs.dry, art: art(s) };
  });
  if (s === 'syrup') { // a pouch with a screw cap on its top edge
    const m = new THREE.MeshStandardMaterial({ color: '#ffd23f', roughness: 0.4 }), neck = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.018, 0.022, 20), m), cap = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.02, 20), m);
    neck.rotation.x = cap.rotation.x = Math.PI / 2; neck.position.set(0, 0.03, -0.165); cap.position.set(0, 0.03, -0.184); g.add(neck, cap);
  }
  return g;
}
