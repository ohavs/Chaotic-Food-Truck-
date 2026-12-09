// World-space indicators (backlog 13): small round gauges floating over what is cooking / filling / thawing, and count
// pills over the stock a station uses. Same visual language as the pan tiles: a white plate, a coloured ring or
// number, red when something is wrong. Icons are drawn with canvas paths (never font glyphs), so they sit centred.
import * as THREE from 'three';
import { FONT, canvasTex, redraw, roundRect, rtlText } from './canvas';

export type GaugeMode = 'cook' | 'ready' | 'burn' | 'thaw' | 'fill' | 'warn';
export type GaugeIcon = 'flip' | 'check' | 'fire' | 'snow' | 'drop' | 'clock' | 'dirty' | 'gull' | null;
const COL: Record<GaugeMode, string> = { cook: '#ffa41f', ready: '#22b45e', burn: '#e5372b', thaw: '#3d9bff', fill: '#2fb8ff', warn: '#ff8a1a' };

interface G { spr: THREE.Sprite; tex: THREE.CanvasTexture; sig: string; used: boolean; base: number }

function icon(c: CanvasRenderingContext2D, ic: GaugeIcon, x: number, y: number, s: number, col: string) {
  c.save(); c.translate(x, y); c.strokeStyle = col; c.fillStyle = col; c.lineWidth = s * 0.16; c.lineCap = 'round'; c.lineJoin = 'round';
  switch (ic) {
    case 'check': c.beginPath(); c.moveTo(-s * 0.42, 0); c.lineTo(-s * 0.1, s * 0.32); c.lineTo(s * 0.45, -s * 0.34); c.stroke(); break;
    case 'flip': // two curved arrows (turn it over)
      for (const d of [1, -1]) {
        c.beginPath(); c.arc(0, 0, s * 0.38, d > 0 ? Math.PI * 1.1 : Math.PI * 0.1, d > 0 ? Math.PI * 1.85 : Math.PI * 0.85); c.stroke();
        const a = d > 0 ? Math.PI * 1.85 : Math.PI * 0.85, hx = Math.cos(a) * s * 0.38, hy = Math.sin(a) * s * 0.38;
        c.beginPath(); c.moveTo(hx + d * s * 0.02, hy - d * s * 0.2); c.lineTo(hx + d * s * 0.16, hy + d * s * 0.04); c.lineTo(hx - d * s * 0.12, hy + d * s * 0.08); c.closePath(); c.fill();
      }
      break;
    case 'fire':
      c.beginPath(); c.moveTo(0, -s * 0.5); c.bezierCurveTo(s * 0.45, -s * 0.1, s * 0.42, s * 0.42, 0, s * 0.45); c.bezierCurveTo(-s * 0.42, s * 0.42, -s * 0.4, -s * 0.05, -s * 0.12, -s * 0.18);
      c.bezierCurveTo(-s * 0.1, s * 0.02, s * 0.02, -s * 0.2, 0, -s * 0.5); c.fill();
      c.fillStyle = '#fff3c4'; c.beginPath(); c.ellipse(0, s * 0.22, s * 0.13, s * 0.18, 0, 0, Math.PI * 2); c.fill();
      break;
    case 'snow':
      for (let i = 0; i < 3; i++) { c.save(); c.rotate((i * Math.PI) / 3); c.beginPath(); c.moveTo(0, -s * 0.45); c.lineTo(0, s * 0.45); c.moveTo(-s * 0.13, -s * 0.33); c.lineTo(0, -s * 0.22); c.lineTo(s * 0.13, -s * 0.33); c.moveTo(-s * 0.13, s * 0.33); c.lineTo(0, s * 0.22); c.lineTo(s * 0.13, s * 0.33); c.stroke(); c.restore(); }
      break;
    case 'drop':
      c.beginPath(); c.moveTo(0, -s * 0.48); c.bezierCurveTo(s * 0.12, -s * 0.25, s * 0.38, 0, s * 0.36, s * 0.16); c.arc(0, s * 0.16, s * 0.36, 0, Math.PI); c.bezierCurveTo(-s * 0.38, 0, -s * 0.12, -s * 0.25, 0, -s * 0.48); c.fill();
      break;
    case 'clock':
      c.beginPath(); c.arc(0, 0, s * 0.4, 0, Math.PI * 2); c.stroke();
      c.beginPath(); c.moveTo(0, -s * 0.24); c.lineTo(0, 0); c.lineTo(s * 0.18, s * 0.1); c.stroke();
      break;
    case 'gull': // a flying bird: two arcs
      c.beginPath(); c.moveTo(-s * 0.48, s * 0.05); c.quadraticCurveTo(-s * 0.24, -s * 0.32, 0, s * 0.08); c.quadraticCurveTo(s * 0.24, -s * 0.32, s * 0.48, s * 0.05); c.stroke();
      break;
    case 'dirty': // a splat
      c.beginPath();
      for (let i = 0; i <= 10; i++) { const a = (i / 10) * Math.PI * 2, r = s * (i % 2 ? 0.26 : 0.42); c.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
      c.fill();
      break;
  }
  c.restore();
}

export class Gauges {
  private all = new Map<string, G>();
  /** 0..1: the viewer is high: every gauge wobbles and fades a bit (game.ts fades the grill's almost away). */
  haze = 0;
  constructor(private scene: THREE.Scene) {}
  private get(id: string, w: number, h: number, size: number): G {
    let g = this.all.get(id);
    if (!g) {
      const tex = canvasTex(w, h, () => {});
      const spr = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
      spr.renderOrder = 6;
      spr.scale.set(size * (w / h), size, 1);
      this.scene.add(spr);
      g = { spr, tex, sig: '', used: false, base: size };
      this.all.set(id, g);
    }
    g.used = true; g.spr.visible = true;
    g.spr.material.opacity = 1 - 0.4 * this.haze;
    return g;
  }
  /** High: a slow drunken drift (every gauge its own phase). */
  private wobble(g: G, id: string) {
    if (this.haze <= 0) return;
    const t = performance.now() / 1000, ph = id.length * 1.7 + id.charCodeAt(id.length - 1);
    g.spr.position.x += Math.sin(t * 1.3 + ph) * 0.05 * this.haze;
    g.spr.position.y += Math.sin(t * 1.7 + ph * 2) * 0.04 * this.haze;
    g.spr.material.rotation = Math.sin(t * 0.9 + ph) * 0.5 * this.haze;
  }
  /** Call before a frame's gauges; `end()` hides the ones not shown this frame. */
  begin() { for (const g of this.all.values()) g.used = false; }
  end() { for (const g of this.all.values()) if (!g.used) g.spr.visible = false; }

  /** A ring gauge: k = 0..1 around the ring, colour by mode, a drawn icon in the middle. Ready pulses, burn shakes. */
  ring(id: string, pos: THREE.Vector3, k: number, mode: GaugeMode, ic: GaugeIcon = null, size = 0.13) {
    const g = this.get(id, 128, 128, size), q = Math.round(Math.max(0, Math.min(1, k)) * 40);
    const sig = `${q}|${mode}|${ic}`;
    if (sig !== g.sig) {
      g.sig = sig;
      const col = COL[mode];
      redraw(g.tex, (c, w, h) => {
        const cx = w / 2, cy = h / 2, R = w * 0.4;
        c.beginPath(); c.arc(cx, cy, R + 10, 0, Math.PI * 2); c.fillStyle = 'rgba(255,253,246,.96)'; c.fill();
        c.lineWidth = 5; c.strokeStyle = 'rgba(29,31,36,.55)'; c.stroke();
        c.lineWidth = 14; c.lineCap = 'round';
        c.beginPath(); c.arc(cx, cy, R - 2, 0, Math.PI * 2); c.strokeStyle = 'rgba(29,31,36,.12)'; c.stroke();
        if (q > 0) { c.beginPath(); c.arc(cx, cy, R - 2, -Math.PI / 2, -Math.PI / 2 + (q / 40) * Math.PI * 2); c.strokeStyle = col; c.stroke(); }
        icon(c, ic, cx, cy, w * 0.42, mode === 'cook' || mode === 'fill' ? '#4a4f58' : col);
      });
    }
    const t = performance.now() / 1000;
    const pulse = mode === 'ready' ? 1 + Math.sin(t * 7) * 0.08 : mode === 'burn' ? 1 + Math.sin(t * 16) * 0.1 : 1;
    g.spr.scale.set(g.base * pulse, g.base * pulse, 1);
    g.spr.position.copy(pos);
    if (mode === 'burn') g.spr.position.x += Math.sin(t * 40) * 0.004;
    this.wobble(g, id);
    return g.spr;
  }
  /** Over a patty / bacon on the grill (user s41b): two bars. "Flip" = the side that's down (full = time to flip),
   *  "ready" = both sides together (a mark at half; full = lift it). A pulsing word in the bar says what to do; red =
   *  burning. Bars fill from the right (RTL). */
  meat(id: string, pos: THREE.Vector3, flipK: number, readyK: number, flip: 'cook' | 'now' | 'burn' | 'off', ready: 'cook' | 'ready' | 'burn' | 'burnt', words: { flip: string; lift: string; burning: string; burnt: string }, size = 0.085) {
    const W = 256, Hh = 112, g = this.get(id, W, Hh, size), cl = (k: number) => Math.max(0, Math.min(1, k));
    const fq = Math.round(cl(flipK) * 30), rq = Math.round(cl(readyK) * 30), sig = `${fq}|${rq}|${flip}|${ready}`;
    if (sig !== g.sig) {
      g.sig = sig;
      redraw(g.tex, (c, w, h) => {
        roundRect(c, 3, 3, w - 6, h - 6, 24); c.fillStyle = 'rgba(255,253,246,.96)'; c.fill();
        c.lineWidth = 4; c.strokeStyle = ready === 'burnt' || ready === 'burn' || flip === 'burn' ? '#e5372b' : 'rgba(29,31,36,.5)'; c.stroke();
        const row = (y: number, k: number, col: string, ic: GaugeIcon, icCol: string, label: string | null, half: boolean) => {
          const x0 = 14, x1 = w - 60, bh = 32;
          icon(c, ic, w - 33, y, 36, icCol);
          roundRect(c, x0, y - bh / 2, x1 - x0, bh, bh / 2); c.fillStyle = 'rgba(29,31,36,.13)'; c.fill();
          if (k > 0) { const fw = Math.max(bh, (x1 - x0) * k); roundRect(c, x1 - fw, y - bh / 2, fw, bh, bh / 2); c.fillStyle = col; c.fill(); }
          if (half) { c.fillStyle = 'rgba(29,31,36,.5)'; c.fillRect((x0 + x1) / 2 - 2, y - bh / 2 - 5, 4, bh + 10); }
          if (label) rtlText(c, label, (x0 + x1) / 2, y + 2, 27, '#fff', { weight: 900, stroke: 'rgba(0,0,0,.25)' });
        };
        const fCol = flip === 'off' ? '#b9bcc2' : flip === 'burn' ? COL.burn : COL.cook;
        row(31, fq / 30, fCol, 'flip', flip === 'off' ? '#b9bcc2' : fCol, flip === 'now' ? words.flip : flip === 'burn' ? words.burning : null, false);
        const rCol = ready === 'burn' || ready === 'burnt' ? COL.burn : COL.ready;
        row(80, ready === 'burnt' ? 1 : rq / 30, rCol, ready === 'burnt' || ready === 'burn' ? 'fire' : 'check', rCol, ready === 'ready' ? words.lift : ready === 'burn' ? words.burning : ready === 'burnt' ? words.burnt : null, ready === 'cook');
      });
    }
    const t = performance.now() / 1000, hot = ready === 'burn' || ready === 'burnt' || flip === 'burn';
    const pulse = hot ? 1 + Math.sin(t * 16) * 0.07 : flip === 'now' || ready === 'ready' ? 1 + Math.sin(t * 7) * 0.07 : 1;
    g.spr.scale.set(g.base * (W / Hh) * pulse, g.base * pulse, 1);
    g.spr.position.copy(pos);
    if (hot) g.spr.position.x += Math.sin(t * 40) * 0.003;
    this.wobble(g, id);
    return g.spr;
  }
  /** A count pill: "name  n" (red when out), over a station's stock. */
  /** A small stock / count pill right over the thing (user s42: half the size, tight, only up close). */
  count(id: string, pos: THREE.Vector3, name: string, n: number, low: boolean, size = 0.038) {
    const g = this.get(id, 256, 64, size), sig = `${name}|${n}|${low}`;
    if (sig !== g.sig) {
      g.sig = sig;
      redraw(g.tex, (c, w, h) => {
        const fn = h * 0.6, fw = h * 0.5, num = String(n);
        c.font = `900 ${fn}px ${FONT}`; const nw = c.measureText(num).width;
        c.font = `800 ${fw}px ${FONT}`; const tw = Math.min(w * 0.62, c.measureText(name).width);
        const pad = h * 0.3, gap = h * 0.22, pw = Math.min(w - 6, pad * 2 + nw + gap + tw), x0 = (w - pw) / 2;
        roundRect(c, x0, 3, pw, h - 6, (h - 6) / 2);
        c.fillStyle = n <= 0 ? '#e5372b' : 'rgba(255,253,246,.96)'; c.fill();
        c.lineWidth = 4; c.strokeStyle = n <= 0 ? '#fff' : low ? '#ff8a1a' : 'rgba(29,31,36,.45)'; c.stroke();
        const nc = n <= 0 ? '#fff' : low ? '#e86a00' : '#1f9d55';
        rtlText(c, num, x0 + pad + nw / 2, h / 2 + 2, fn, nc, { weight: 900 });
        rtlText(c, name, x0 + pw - pad - tw / 2, h / 2 + 2, fw, n <= 0 ? '#fff' : '#2b2b2b', { weight: 800, fit: tw });
      });
    }
    g.spr.position.copy(pos);
    this.wobble(g, id);
    return g.spr;
  }
}
