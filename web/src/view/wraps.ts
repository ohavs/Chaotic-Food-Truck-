// The paper the finished food is wrapped in (user s36: "the wrap should look like real paper with the logo"): cream
// waxed paper with a band of red gingham, the folds drawn on, and a round sticker with the truck's stamp and the
// dish's name (a build that isn't on the menu gets the stamp only). Used by items.ts (burgers) and falafel.ts (pitas).
import * as THREE from 'three';
import { FONT, canvasTex, rtlText } from './canvas';

const RED = '#d8402c', CREAM = '#fbf4e4';

/** The truck's stamp: a red disc with a little burger in it (drawn, no text). */
function stamp(g: CanvasRenderingContext2D, cx: number, cy: number, r: number, col = RED, inner = '#ffffff') {
  g.fillStyle = col; g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.fill();
  const k = r / 70;
  g.fillStyle = inner;
  g.beginPath(); g.ellipse(cx, cy - 20 * k, 40 * k, 22 * k, 0, Math.PI, 0); g.fill(); // top bun
  g.fillRect(cx - 44 * k, cy - 12 * k, 88 * k, 14 * k); // patty
  g.fillRect(cx - 46 * k, cy + 6 * k, 92 * k, 5 * k); // lettuce
  g.beginPath(); g.ellipse(cx, cy + 14 * k, 40 * k, 12 * k, 0, 0, Math.PI); g.fill(); // bottom bun
}

/** Fibres, a red pin stripe and a band of red gingham (rows y0..y0+2·cell) across the whole width. */
function paperBase(g: CanvasRenderingContext2D, w: number, h: number, band: number) {
  g.fillStyle = CREAM; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(${Math.random() < 0.5 ? '150,120,80' : '255,255,255'},${Math.random() * 0.1})`; g.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 4, 1); }
  const cell = 10;
  g.fillStyle = RED;
  g.globalAlpha = 0.9; g.fillRect(0, band - 9, w, 2.5); // pin stripe
  for (let r = 0; r < 2; r++) for (let x = 0; x < w; x += cell) { // gingham: full where a red row meets a red column
    const full = ((x / cell) % 2 === 0) === (r % 2 === 0);
    g.globalAlpha = full ? 0.85 : 0.32; g.fillRect(x, band + r * cell, cell, cell);
  }
  g.globalAlpha = 1;
}
let domeT: THREE.Texture | null = null;
/** A wrapped burger's paper (on the lathe below: canvas rows 0..96 = the top, 96..160 = the side, the rest = under
 *  it): four folds overlapping like a pinwheel on top, each fold's edge catching the light with a soft shadow under
 *  it, the gingham band low on the side. */
function domeTex(): THREE.Texture {
  domeT ??= canvasTex(512, 192, (g, w) => {
    paperBase(g, w, 192, 134);
    const seg = w / 4;
    for (let k = 0; k < 4; k++) for (let y = 0; y < 100; y += 2) {
      const fade = y < 70 ? 1 : 1 - (y - 70) / 30, x0 = k * seg + (100 - y) * 1.1; // the folds spiral into the middle
      const sh = g.createLinearGradient(x0, 0, x0 + 34, 0);
      sh.addColorStop(0, `rgba(115,80,40,${0.3 * fade})`); sh.addColorStop(1, 'rgba(115,80,40,0)');
      g.fillStyle = sh; g.fillRect(x0, y, 34, 2);
      const hi = g.createLinearGradient(x0 - 40, 0, x0, 0);
      hi.addColorStop(0, 'rgba(255,255,255,0)'); hi.addColorStop(1, `rgba(255,255,255,${0.5 * fade})`);
      g.fillStyle = hi; g.fillRect(x0 - 40, y, 40, 2);
      g.fillStyle = `rgba(150,110,60,${0.55 * fade})`; g.fillRect(x0 - 1, y, 1.5, 2); // the fold's edge
    }
  });
  domeT.wrapS = THREE.RepeatWrapping;
  return domeT;
}
let coneT: THREE.Texture | null = null;
/** A wrapped pita's paper (a cylinder: row 0 = the open top): soft vertical creases, the torn top edge, the band. */
function coneTex(): THREE.Texture {
  coneT ??= canvasTex(512, 192, (g, w, h) => {
    paperBase(g, w, h, 150);
    for (let i = 0; i < 18; i++) {
      const x = (i / 18) * w + (i % 3) * 5, gr = g.createLinearGradient(x, 0, x + 28, 0);
      gr.addColorStop(0, 'rgba(255,255,255,.35)'); gr.addColorStop(0.5, 'rgba(120,90,50,.13)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr; g.fillRect(x, 0, 28, h);
    }
    g.fillStyle = 'rgba(150,110,60,.35)'; g.fillRect(0, 0, w, 3); // the top edge
  });
  return coneT;
}
const mats = new Map<string, THREE.MeshStandardMaterial>();
const paperMat = (k: 'dome' | 'cone') => {
  let m = mats.get(k);
  if (!m) mats.set(k, m = new THREE.MeshStandardMaterial({ map: k === 'dome' ? domeTex() : coneTex(), roughness: 0.6, side: THREE.DoubleSide }));
  return m;
};

const stickers = new Map<string, THREE.MeshStandardMaterial>();
/** A round sticker: the dish's name (two lines if it has two words), or the stamp (name null). */
export function stickerMat(name: string | null): THREE.MeshStandardMaterial {
  const key = name ?? '';
  let m = stickers.get(key);
  if (m) return m;
  const tex = canvasTex(256, 256, (g, w, h) => {
    const c = w / 2;
    g.fillStyle = RED; g.beginPath(); g.arc(c, c, c - 2, 0, Math.PI * 2); g.fill();
    g.strokeStyle = CREAM; g.lineWidth = 5; g.beginPath(); g.arc(c, c, c - 14, 0, Math.PI * 2); g.stroke();
    if (!name) { stamp(g, c, c + 4, 80, CREAM, RED); return; }
    stamp(g, c, 66, 24, CREAM, RED); // the logo, small, on top
    const words = name.split(' ');
    if (words.length > 1 && name.length > 7) {
      const a = words.slice(0, Math.ceil(words.length / 2)).join(' '), b = words.slice(Math.ceil(words.length / 2)).join(' ');
      rtlText(g, a, c, 132, 44, CREAM, { weight: 800, fit: 180 });
      rtlText(g, b, c, 178, 44, CREAM, { weight: 800, fit: 150 });
    } else rtlText(g, name, c, 150, 52, CREAM, { weight: 800, fit: 190 });
    void FONT; void h;
  });
  m = new THREE.MeshStandardMaterial({ map: tex, transparent: true, roughness: 0.4, emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: 0.12 });
  stickers.set(key, m);
  return m;
}
/** A round sticker (r metres), lying in the XZ plane facing up. */
export function sticker(name: string | null, r = 0.026): THREE.Mesh {
  const s = new THREE.Mesh(new THREE.CircleGeometry(r, 28), stickerMat(name));
  s.rotation.x = -Math.PI / 2;
  return s;
}

/** A wrapped burger: a puffy paper parcel (≈13 cm round, 6 cm high), the pleats gathered on top, the sticker on the
 *  middle of the top. name = the dish (null: not a menu burger). */
export function burgerWrap(name: string | null): THREE.Group {
  const g = new THREE.Group();
  // the rows of the lathe profile are spread evenly over the texture: 0-1 under it, 2-6 the side, 7-12 the top
  const prof: [number, number][] = [[0, 0], [0.06, 0], [0.066, 0.003], [0.069, 0.01], [0.0695, 0.018], [0.068, 0.027], [0.064, 0.036],
    [0.057, 0.044], [0.047, 0.051], [0.035, 0.056], [0.022, 0.059], [0.01, 0.0605], [0, 0.061]];
  const body = new THREE.Mesh(new THREE.LatheGeometry(prof.map(([x, y]) => new THREE.Vector2(x, y)), 48), paperMat('dome'));
  body.castShadow = true; body.receiveShadow = true;
  g.add(body);
  const s = sticker(name, 0.034); s.position.y = 0.0618; s.rotation.z = 0.25; g.add(s);
  g.userData.height = 0.064;
  return g;
}
/** The paper around a wrapped pita's lower half (a flattened cone, open at the top) with the sticker on its front
 *  (-z, towards whoever holds it) and its back. */
export function pitaPaper(name: string | null): THREE.Group {
  const g = new THREE.Group();
  const paper = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.06, 0.07, 28, 1, true), paperMat('cone'));
  paper.scale.z = 0.42; paper.castShadow = true; g.add(paper);
  for (const side of [-1, 1]) {
    const s = sticker(name, 0.022);
    s.rotation.set(0, side < 0 ? Math.PI : 0, 0); // standing, facing ±z
    s.position.set(0, 0.002, side * 0.0315);
    s.rotateX(0.15); // leaning with the cone
    g.add(s);
  }
  return g;
}

let sheetT: THREE.Texture | null = null;
/** One flat sheet (user s41: paper first on the tray): the cream paper, the gingham band near an edge, the stamp. */
function sheetTex(): THREE.Texture {
  sheetT ??= canvasTex(256, 256, (g, w, h) => {
    paperBase(g, w, h, 206);
    for (let i = 0; i < 3; i++) { g.fillStyle = 'rgba(140,105,60,.12)'; g.fillRect(0, (i + 1) * h / 4, w, 1.5); } // folded in the pack
    // (user s42: no red stamp on the open sheet, it read as a button; the wrapped burger's sticker carries it)
    g.strokeStyle = 'rgba(150,110,60,.35)'; g.lineWidth = 3; g.strokeRect(1, 1, w - 2, h - 2);
  });
  return sheetT;
}
let sheetM: THREE.MeshStandardMaterial | null = null;
/** A sheet of wrapping paper w metres square lying flat (y up), its edges curling up by `curl` metres. */
export function paperSheet(w = 0.3, curl = 0.004): THREE.Mesh {
  const geo = new THREE.PlaneGeometry(w, w, 10, 10);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) { // a soft rise towards the corners, like paper that was folded in its pack
    const x = pos.getX(i) / (w / 2), y = pos.getY(i) / (w / 2);
    pos.setZ(i, curl * (x * x * x * x + y * y * y * y) * 0.5 + Math.sin(x * 3 + y * 2) * 0.0008);
  }
  geo.computeVertexNormals();
  geo.rotateX(-Math.PI / 2);
  sheetM ??= new THREE.MeshStandardMaterial({ map: sheetTex(), roughness: 0.65, side: THREE.DoubleSide });
  const m = new THREE.Mesh(geo, sheetM);
  m.receiveShadow = true;
  m.userData.height = 0.002;
  return m;
}
/** A pack of wrapping paper: a stack of sheets with a red paper band round its middle (n = how full it looks). */
export function paperPack(n = 1, w = 0.24): THREE.Group {
  const g = new THREE.Group(), h = 0.006 + 0.05 * Math.max(0, Math.min(1, n));
  if (n <= 0) return g;
  const side = new THREE.MeshStandardMaterial({ color: '#efe6d2', roughness: 0.8 });
  const block = new THREE.Mesh(new THREE.BoxGeometry(w, h, w), [side, side, new THREE.MeshStandardMaterial({ map: sheetTex(), roughness: 0.65 }), side, side, side]);
  block.position.y = h / 2; block.castShadow = true; block.receiveShadow = true; g.add(block);
  const band = new THREE.Mesh(new THREE.BoxGeometry(0.06, h + 0.002, w + 0.004), new THREE.MeshStandardMaterial({ color: RED, roughness: 0.6 }));
  band.position.set(-w * 0.18, h / 2, 0); g.add(band);
  const top = paperSheet(w * 0.98, 0.01); top.position.y = h + 0.001; top.rotation.y = 0.12; g.add(top); // the top sheet, a bit askew
  g.userData.height = h + 0.004;
  return g;
}
