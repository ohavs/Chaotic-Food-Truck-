// Canvas-drawn textures: Hebrew signs, menu board, floor tiles, awning stripes.
import * as THREE from 'three';

export const FONT = 'Fredoka, Rubik, "Segoe UI", Arial, sans-serif';

export function canvasTex(w: number, h: number, draw: (g: CanvasRenderingContext2D, w: number, h: number) => void, repeat?: [number, number]) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d')!;
  draw(g, w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat[0], repeat[1]); }
  return t;
}

export function redraw(t: THREE.CanvasTexture, draw: (g: CanvasRenderingContext2D, w: number, h: number) => void) {
  const c = t.image as HTMLCanvasElement;
  const g = c.getContext('2d')!;
  g.clearRect(0, 0, c.width, c.height);
  draw(g, c.width, c.height);
  t.needsUpdate = true;
}

export function roundRect(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  g.beginPath();
  g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
}

/** Text drawn right-to-left, centred. */
export function rtlText(g: CanvasRenderingContext2D, text: string, x: number, y: number, size: number, color: string, opts: { weight?: number; stroke?: string; align?: CanvasTextAlign; fit?: number; family?: string } = {}) {
  g.direction = 'rtl';
  const fam = opts.family ? `"${opts.family}", ${FONT}` : FONT;
  g.font = `${opts.weight ?? 700} ${size}px ${fam}`;
  if (opts.fit) { const w = g.measureText(text).width; if (w > opts.fit) { size *= opts.fit / w; g.font = `${opts.weight ?? 700} ${size}px ${fam}`; } }
  g.textAlign = opts.align ?? 'center';
  g.textBaseline = 'middle';
  if (opts.stroke) { g.lineWidth = size * 0.16; g.strokeStyle = opts.stroke; g.lineJoin = 'round'; g.strokeText(text, x, y); }
  g.fillStyle = color;
  g.fillText(text, x, y);
}

export const tileTex = (a: string, b: string, n: number, repeat: [number, number]) =>
  canvasTex(256, 256, (g, w, h) => {
    const s = w / n;
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { g.fillStyle = (i + j) % 2 ? a : b; g.fillRect(i * s, j * s, s, s); }
  }, repeat);

export const stripeTex = (a: string, b: string, n: number) =>
  canvasTex(256, 64, (g, w, h) => { const s = w / n; for (let i = 0; i < n; i++) { g.fillStyle = i % 2 ? a : b; g.fillRect(i * s, 0, s, h); } });

/** Paving stones for the promenade. */
export const pavingTex = (repeat: [number, number]) =>
  canvasTex(512, 512, (g, w, h) => {
    g.fillStyle = '#cdbb9b'; g.fillRect(0, 0, w, h);
    const rows = 8, rh = h / rows;
    for (let r = 0; r < rows; r++) {
      const off = (r % 2) * 32;
      for (let x = -64 + off; x < w; x += 64) {
        const v = 190 + Math.floor(Math.random() * 30);
        g.fillStyle = `rgb(${v + 20},${v + 5},${v - 25})`;
        g.fillRect(x + 2, r * rh + 2, 60, rh - 4);
      }
    }
  }, repeat);

export const sandTex = (repeat: [number, number]) =>
  canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#ecd59f'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 1600; i++) { const v = 200 + Math.random() * 40; g.fillStyle = `rgba(${v},${v * 0.85},${v * 0.55},.5)`; g.fillRect(Math.random() * w, Math.random() * h, 2, 2); }
  }, repeat);

export const grassTex = (repeat: [number, number]) =>
  canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#6fb34a'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 2200; i++) { const v = Math.random(); g.fillStyle = v < 0.5 ? 'rgba(90,160,60,.6)' : 'rgba(140,200,90,.5)'; g.fillRect(Math.random() * w, Math.random() * h, 2, 4); }
  }, repeat);
