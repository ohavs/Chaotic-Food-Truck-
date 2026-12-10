// The kitchen order board: a wall screen above the ingredient pans (one over the burger board, a narrower one over the
// pita board). Each open order is a card: who ordered (or #number), a patience strip, the dishes grouped (×2), and for
// a burger / pita its recipe in build order (bun → layers → bun) as icon chips. The HUD tickets only list the dishes;
// the recipe is read here.
import * as THREE from 'three';
import { dishLayers, lineMenu, modLabel, modsOf, type Layer, type MenuKind } from '../data/menu';
import { HE } from '../data/strings';
import { ticketLines, ticketPatience, ticketProgress } from '../sim/sim';
import type { State, Ticket } from '../sim/types';
import { FONT, canvasTex, redraw, roundRect, rtlText } from './canvas';
import { layerThumb, menuThumb } from './thumbs';

export interface OrderBoardView {
  group: THREE.Group;
  update: (S: State) => void;
}

const PX = 1200; // canvas pixels per metre

const imgs = new Map<string, HTMLImageElement>();
function img(url: string, onload: () => void) {
  let im = imgs.get(url);
  if (!im) { im = new Image(); im.src = url; imgs.set(url, im); }
  if (!im.complete) im.addEventListener('load', onload, { once: true });
  return im;
}

/** w × h metres of screen (the bezel is extra). cols = how many orders fit side by side; only = show just the orders
 *  with a dish of this kind (the falafel corner's board). */
export function orderBoard(w: number, h: number, cols: number, only?: MenuKind): OrderBoardView {
  const cw = Math.round(w * PX), ch = Math.round(h * PX);
  const tex = canvasTex(cw, ch, (g) => { g.fillStyle = '#1b2130'; g.fillRect(0, 0, cw, ch); });
  const group = new THREE.Group();
  const bezel = new THREE.Mesh(new THREE.BoxGeometry(w + 0.05, h + 0.05, 0.04), new THREE.MeshStandardMaterial({ color: '#23262d', roughness: 0.4, metalness: 0.3 }));
  bezel.position.z = 0.02; group.add(bezel);
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }));
  screen.position.z = 0.041; group.add(screen);
  // wall arms
  for (const sx of [-1, 1]) {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.08, 0.03), bezel.material);
    arm.position.set(sx * w * 0.35, 0, -0.005); group.add(arm);
  }

  let sig = '', dirty = true;
  const again = () => { dirty = true; };

  function draw(S: State) {
    const open = S.tickets.filter((t) => t.status === 'open' && (!only || t.items.some((id) => lineMenu(id)?.kind === only)));
    const prog = ticketProgress(S);
    redraw(tex, (g) => {
      g.fillStyle = '#1b2130'; g.fillRect(0, 0, cw, ch);
      const pad = 18, gap = 16, head = 64;
      // title strip: name, and how many are open / waiting beyond the screen
      g.fillStyle = '#262d40'; g.fillRect(0, 0, cw, head);
      rtlText(g, only === 'pita' ? HE.board.titlePita : HE.board.title, cw - pad, head / 2 + 2, 40, '#ffd23f', { weight: 800, align: 'right' });
      const more = Math.max(0, open.length - cols);
      if (more) rtlText(g, HE.board.more(more), pad, head / 2 + 2, 36, '#ff9f1c', { weight: 800, align: 'left' });
      else if (open.length) rtlText(g, HE.board.count(open.length), pad, head / 2 + 2, 34, '#c9d1e6', { weight: 700, align: 'left' });
      if (!open.length) { rtlText(g, HE.board.empty, cw / 2, ch / 2 + head / 2, 40, '#7c87a3', { weight: 700 }); return; }
      const colW = (cw - pad * 2 - gap * (cols - 1)) / cols, top = head + 14, colH = ch - top - pad;
      open.slice(0, cols).forEach((tk, i) => card(g, S, tk, prog[tk.id], cw - pad - i * (colW + gap) - colW, top, colW, colH));
    });
  }

  function card(g: CanvasRenderingContext2D, S: State, tk: Ticket, ready: boolean[] | undefined, x: number, y: number, w: number, h: number) {
    const k = ticketPatience(S, tk);
    roundRect(g, x, y, w, h, 22); g.fillStyle = '#fffaf0'; g.fill();
    // header: name / number, coloured by patience (purple = a staff-meal order)
    const hh = 70;
    g.save(); roundRect(g, x, y, w, h, 22); g.clip();
    g.fillStyle = tk.staff ? '#8a4fe0' : tk.togo ? '#2167b8' : '#3a4560'; g.fillRect(x, y, w, hh);
    g.fillStyle = '#e4e6ee'; g.fillRect(x, y + hh, w, 10);
    g.fillStyle = k > 0.5 ? '#2fbf5b' : k > 0.25 ? '#ffb020' : '#ef4136'; g.fillRect(x + w * (1 - k), y + hh, w * k, 10);
    g.restore();
    const who = tk.staff ? S.players.find((q) => q.id === tk.staff)?.name ?? '' : '';
    if (who) rtlText(g, who, x + w - 18, y + hh / 2 + 2, 42, '#fff', { weight: 800, align: 'right', fit: w - 36 });
    else { g.direction = 'ltr'; g.font = `800 44px ${FONT}`; g.textAlign = 'right'; g.textBaseline = 'middle'; g.fillStyle = '#fff'; g.fillText(`#${tk.id}`, x + w - 18, y + hh / 2 + 2); }
    if (tk.togo) { // a takeaway / delivery tag on the left of the header
      const tw = Math.min(w * 0.5, 150); roundRect(g, x + 14, y + 13, tw, hh - 26, 14); g.fillStyle = '#ffffff'; g.fill();
      rtlText(g, tk.togo === 'courier' ? HE.takeaway.tagCourier : HE.takeaway.tagBag, x + 14 + tw / 2, y + hh / 2 + 1, 28, '#2167b8', { weight: 800, fit: tw - 12 });
    }
    // body: measure first, shrink to fit
    const lines = ticketLines(tk, ready);
    // laid out in a box bx … bx + bw (wider than the card when it is drawn shrunk), y from 0
    const body = (dry: boolean, bx: number, bw: number) => {
      let cy = 0;
      const R = bx + bw - 18, inner = bw - 36;
      for (const l of lines) {
        const m = lineMenu(l.id)!, ms = modsOf(l.id);
        if (!dry) {
          const ic = img(menuThumb(l.id), again);
          if (ic.complete) g.drawImage(ic, R - 78, cy, 78, 78);
          const done = l.ready >= l.n;
          rtlText(g, m.he, R - 88, cy + 40, 40, done ? '#1f9a4c' : '#2a2d3a', { weight: 800, align: 'right', fit: inner - 88 - (l.n > 1 ? 140 : 60) });
          let lx = bx + 18;
          // ready circle
          g.beginPath(); g.arc(lx + 20, cy + 40, 18, 0, Math.PI * 2);
          if (done) { g.fillStyle = '#2fbf5b'; g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 4; g.beginPath(); g.moveTo(lx + 11, cy + 40); g.lineTo(lx + 18, cy + 48); g.lineTo(lx + 30, cy + 32); g.stroke(); }
          else { g.strokeStyle = '#cdd1dc'; g.lineWidth = 4; g.stroke(); }
          lx += 50;
          if (l.n > 1) { // ×2 pill (ready count when some are done)
            const t = l.ready && !done ? `${l.ready}/${l.n}` : `×${l.n}`;
            g.direction = 'ltr'; g.font = `800 34px ${FONT}`; const tw = g.measureText(t).width + 26;
            roundRect(g, lx, cy + 18, tw, 44, 22); g.fillStyle = '#ff7a3d'; g.fill();
            g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#fff'; g.fillText(t, lx + tw / 2, cy + 41);
          }
        }
        cy += 84;
        if (ms.length) { // the order's changes (user s46): red "without", green "add / extra" tags
          if (!dry) {
            let mx = R;
            for (const x of ms) {
              const t = modLabel(x, m); g.font = `800 30px ${FONT}`;
              const tw = Math.min(g.measureText(t).width + 30, R - bx - 18);
              roundRect(g, mx - tw, cy, tw, 42, 12); g.fillStyle = x.add ? '#dcf2e1' : '#fde0da'; g.fill();
              rtlText(g, t, mx - tw / 2, cy + 22, 30, x.add ? '#23853a' : '#cf2f1d', { weight: 800, fit: tw - 16 });
              mx -= tw + 10;
            }
          }
          cy += 52;
        }
        if (m.layers) {
          const ls = dishLayers(l.id), chain: (Layer | 'bun' | 'pita')[] = m.kind === 'pita' ? ['pita', ...ls] : ['bun', ...ls, 'bun'];
          // chips flow right → left, wrapping
          const chH = 54, gx = 22; let cx = R, rows = 1;
          const top = cy;
          g.font = `700 30px ${FONT}`;
          chain.forEach((ly, i) => {
            const name = HE.layers[ly], tw = 42 + 6 + g.measureText(name).width + 18;
            if (cx - tw < bx + 18) { cx = R; rows++; }
            const yy = top + (rows - 1) * (chH + 8);
            if (!dry) {
              roundRect(g, cx - tw, yy, tw, chH, 12); g.fillStyle = '#f1ece0'; g.fill();
              const ic = img(layerThumb(ly), again);
              if (ic.complete) g.drawImage(ic, cx - 8 - 42, yy + 6, 42, 42);
              rtlText(g, name, cx - 8 - 42 - 6, yy + chH / 2 + 1, 30, '#4b4f63', { weight: 700, align: 'right' });
              g.font = `700 30px ${FONT}`;
              if (i < chain.length - 1) { // a little arrow to the next one (drawn, pointing left = onwards in RTL)
                const ax = cx - tw - gx / 2, ay = yy + chH / 2;
                g.beginPath(); g.moveTo(ax + 4, ay - 7); g.lineTo(ax - 4, ay); g.lineTo(ax + 4, ay + 7);
                g.strokeStyle = '#b3a78a'; g.lineWidth = 3; g.stroke();
              }
            }
            cx -= tw + gx;
          });
          cy += rows * (chH + 8) + 10;
        }
      }
      return cy;
    };
    const avail = h - hh - 10 - 24;
    const need = body(true, x, w), s = Math.min(1, avail / Math.max(1, need));
    g.save();
    g.translate(x + w, y + hh + 10 + 14);
    g.scale(s, s);
    g.translate(-(x + w), 0); // scaled about the card's right edge: the box is w / s wide in here
    body(false, x + w - w / s, w / s);
    g.restore();
  }

  return {
    group,
    update(S) {
      const prog = ticketProgress(S);
      const s = S.tickets.filter((t) => t.status === 'open' && (!only || t.items.some((id) => lineMenu(id)?.kind === only))).map((t) => `${t.id}:${(prog[t.id] ?? []).map(Number).join('')}:${Math.ceil(ticketPatience(S, t) * 12)}`).join('|');
      if (s === sig && !dirty) return;
      sig = s; dirty = false;
      draw(S);
    },
  };
}
