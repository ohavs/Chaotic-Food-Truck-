// Hebrew RTL HTML overlay: HUD, order tickets, prompts, toasts, tablet (stock / upgrades / menu / badges),
// shift summary, help, level-up. Reads the sim State; actions go back through `send`.
import { FLAVORS, LAYERS, MENU, MENU_BY_ID, SUPPLIES, SUPPLY_KEYS, UPGRADES, type Layer } from '../data/menu';
import { HE } from '../data/strings';
import { TUNING } from '../data/tuning';
import { BADGES, bunQ, meatQ, shiftStars, ticketProgress, type Prompt } from '../sim/sim';
import type { Action, Item, State } from '../sim/types';

const $ = <T extends HTMLElement = HTMLElement>(s: string) => document.querySelector(s) as T;
const h = (tag: string, cls = '', html = '') => { const e = document.createElement(tag); if (cls) e.className = cls; if (html) e.innerHTML = html; return e; };
const esc = (s: string) => s.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]!);

export function stars(v: number) {
  const full = Math.floor(v), half = v - full >= 0.5;
  return '★'.repeat(full) + (half ? '<span style="opacity:.55">★</span>' : '') + '<span style="opacity:.3">' + '★'.repeat(Math.max(0, 5 - full - (half ? 1 : 0))) + '</span>';
}
const clock = (hr: number) => { const hh = Math.floor(hr) % 24, mm = Math.floor((hr % 1) * 60); return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`; };

export function itemName(it: Item | null): string {
  if (!it) return '';
  const I = HE.items;
  switch (it.t) {
    case 'meat': return I.meat(it.what, HE.meat[meatQ(it)]);
    case 'bun': return I.bun(HE.bun[bunQ(it)]);
    case 'burger': return it.layers.includes('✗' as Layer) ? I.wrongBurger : I.burger;
    case 'fries': return I.fries;
    case 'cup': return it.flavor ? I.cup(FLAVORS[it.flavor].he, it.ice) : it.ice ? I.cupIce : I.cupEmpty;
    case 'cone': return it.flavor ? I.cone(FLAVORS[it.flavor].he) : I.coneEmpty;
    case 'box': return I.box(SUPPLIES[it.supply].he);
    case 'extinguisher': return I.extinguisher;
  }
}
const layerChips = (layers: Layer[]) => ['bun', ...layers, 'bun'].map((l) => {
  const c = l === 'bun' ? '#d9963c' : LAYERS[l as Layer].color;
  const dark = l === 'onion' || l === 'mustard' || l === 'cheese';
  return `<span style="background:${c};${dark ? 'color:#3b2a10;text-shadow:none' : ''}">${l === 'bun' ? HE.layers.bun : LAYERS[l as Layer].he}</span>`;
}).join('');

export class UI {
  private ticketEls = new Map<number, HTMLElement>();
  private tab: 'stock' | 'upgrades' | 'menu' | 'badges' = 'stock';
  tabletOpen = false;
  helpOpen = false;
  private lastSummary = false;
  private levelTimer = 0;
  constructor(private send: (a: Action) => void, private onClose: () => void) {
    const ui = $('#ui');
    ui.innerHTML = `
      <div id="top">
        <div id="stats">
          <div class="chip txt" id="money">$0</div>
          <div class="chip txt" id="lvl"><span id="lvlN"></span><div class="bar"><i></i></div></div>
          <div class="chip txt" id="stars"></div>
        </div>
        <div class="chip txt" id="clock"><span id="clockT"></span><small id="clockS"></small></div>
        <div style="width:230px;display:flex;justify-content:flex-end"><div class="chip txt" id="room" style="display:none"></div></div>
      </div>
      <div id="prepHint" class="txt">${HE.hud.signHint}</div>
      <div id="tickets"></div>
      <div id="toasts"></div>
      <div id="prompt"></div>
      <div id="cross"></div>
      <div id="hint" class="txt"></div>
      <div id="held" class="chip txt" style="display:none"></div>
      <div id="levelup"><h1></h1><p></p></div>
      <div class="overlay" id="tablet"><div class="card"><h2><span>📱 ${HE.tablet.title}</span><button class="btn" data-close>✕</button></h2>
        <div class="tabs"></div><div class="list" id="tabList"></div></div></div>
      <div class="overlay" id="summary"><div class="card"><h2>${HE.summary.title}</h2><div class="bigstars" id="sumStars"></div><div class="sum" id="sumGrid"></div>
        <div style="text-align:center"><button class="btn big go" id="nextDay">${HE.summary.next}</button></div></div></div>
      <div class="overlay" id="help"><div class="card"><h2><span>🎮 ${HE.help.title}</span><button class="btn" data-close>✕</button></h2>
        <div class="keys">${HE.help.rows.map(([k, v]) => `<span class="k">${k}</span><span>${v}</span>`).join('')}</div></div></div>`;
    document.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => this.closeAll()));
    $('#nextDay').addEventListener('click', () => { this.send({ a: 'nextDay' }); });
    const tabs = $('.tabs');
    (['stock', 'upgrades', 'menu', 'badges'] as const).forEach((t) => {
      const b = h('button', 'btn', HE.tablet[t]);
      b.dataset.tab = t;
      b.addEventListener('click', () => { this.tab = t; this.lastTab = ''; });
      tabs.appendChild(b);
    });
  }

  private roomCode = '';
  private roomSig = '';
  room(code: string) { this.roomCode = code; }
  private renderRoom(S: State) {
    if (!this.roomCode) return;
    const sig = this.roomCode + S.players.map((p) => p.name).join('|');
    if (sig === this.roomSig) return;
    this.roomSig = sig;
    const el = $('#room');
    el.style.display = 'block';
    el.innerHTML = `🔑 ${HE.online.room} <b dir="ltr">${this.roomCode}</b><br><small>${S.players.map((p) => `<span style="color:#${p.color.toString(16).padStart(6, '0')}">●</span> ${esc(p.name)}`).join(' ')}</small>`;
    el.title = HE.online.invite;
  }

  get modal() { return this.tabletOpen || this.helpOpen || this.lastSummary; }
  openTablet() { this.tabletOpen = true; this.lastTab = ''; $('#tablet').classList.add('show'); }
  toggleHelp() { this.helpOpen = !this.helpOpen; $('#help').classList.toggle('show', this.helpOpen); }
  closeAll() {
    this.tabletOpen = false; this.helpOpen = false;
    $('#tablet').classList.remove('show'); $('#help').classList.remove('show');
    this.onClose();
  }

  toast(text: string, kind: 'good' | 'bad' | 'info' = 'info') {
    const t = h('div', `toast txt ${kind}`, esc(text));
    $('#toasts').appendChild(t);
    setTimeout(() => { t.style.opacity = '0'; t.style.transform = 'translateY(-10px)'; }, 2200);
    setTimeout(() => t.remove(), 2800);
    const all = $('#toasts').children;
    if (all.length > 4) all[0].remove();
  }

  levelUp(level: number) {
    const el = $('#levelup');
    const items = MENU.filter((m) => m.level === level).map((m) => `${m.icon} ${m.he}`);
    const ups = UPGRADES.filter((u) => u.level === level).map((u) => `🔧 ${u.he}`);
    el.querySelector('h1')!.textContent = `${HE.hud.level} ${level}!`;
    el.querySelector('p')!.innerHTML = [...items, ...ups].length ? `${HE.t.newItems} ${[...items, ...ups].join(' · ')}` : '🎉';
    el.classList.add('show');
    clearTimeout(this.levelTimer);
    this.levelTimer = window.setTimeout(() => el.classList.remove('show'), 3500);
  }

  badge(id: string) { const b = HE.badges[id]; if (b) this.toast(`🏅 ${HE.t.badge} ${b[0]}`, 'good'); }

  /** Projected station prompt. */
  prompt(p: Prompt | null, x: number, y: number, holdK: number) {
    const el = $('#prompt');
    if (!p || (!p.main && !p.alt && !p.hold && !p.info)) { el.style.display = 'none'; return; }
    let html = '';
    if (p.main) html += `<div class="p txt"><span class="k">E</span>${esc(p.main)}</div>`;
    if (p.hold) html += `<div class="p txt"><span class="k">E ⏵</span>${esc(p.hold)}${holdK > 0 ? `<div class="hold"><i style="width:${holdK * 100}%"></i></div>` : ''}</div>`;
    if (p.alt) html += `<div class="p txt"><span class="k">R</span>${esc(p.alt)}</div>`;
    if (p.info) html += `<div class="p info txt">${esc(p.info)}</div>`;
    if (el.dataset.html !== html) { el.innerHTML = html; el.dataset.html = html; }
    el.style.display = 'flex';
    el.style.left = `${x}px`; el.style.top = `${y}px`;
  }
  crosshair(on: boolean) { $('#cross').style.display = on ? 'block' : 'none'; }
  hint(text: string) { const e = $('#hint'); e.style.display = text ? 'block' : 'none'; if (text) e.textContent = text; }

  update(S: State, me: string) {
    const sv = S.save;
    $('#money').textContent = `💰 $${sv.money}`;
    const need = TUNING.xpFor(sv.level);
    $('#lvlN').textContent = `⭐ ${HE.hud.level} ${sv.level}`;
    ($('#lvl .bar i') as HTMLElement).style.width = `${sv.level >= TUNING.maxLevel ? 100 : (sv.xp / need) * 100}%`;
    const st = S.shift.stars.length ? shiftStars(S) : sv.rep;
    const sh = stars(st); if ($('#stars').innerHTML !== sh) $('#stars').innerHTML = sh;
    $('#clockT').textContent = `🕓 ${clock(S.hour)}`;
    $('#clockS').textContent = `${HE.hud.day} ${sv.day} · ${HE.hud[S.phase]}`;
    $('#prepHint').style.display = S.phase === 'prep' && !this.modal ? 'block' : 'none';
    const p = S.players.find((q) => q.id === me);
    const held = $('#held');
    if (p?.held) { held.style.display = 'flex'; held.textContent = `${HE.hud.holding} ${itemName(p.held)}`; } else held.style.display = 'none';
    this.tickets(S);
    this.renderRoom(S);
    if (this.tabletOpen) this.renderTablet(S);
    const sum = S.phase === 'summary';
    if (sum !== this.lastSummary) {
      this.lastSummary = sum;
      $('#summary').classList.toggle('show', sum);
      if (sum) this.renderSummary(S);
    }
  }

  private tickets(S: State) {
    const rail = $('#tickets'), prog = ticketProgress(S), seen = new Set<number>();
    for (const tk of S.tickets) {
      seen.add(tk.id);
      let el = this.ticketEls.get(tk.id);
      if (!el) {
        el = h('div', 'ticket');
        el.innerHTML = `<h4><span>#${tk.id}</span><span>🧾</span></h4>` + tk.items.map((id, i) => {
          const m = MENU_BY_ID[id];
          return `<div class="it" data-i="${i}">${m.icon} ${m.he}</div>` + (m.layers ? `<div class="lay">${layerChips(m.layers)}</div>` : '');
        }).join('') + `<div class="pat"><i></i></div>`;
        rail.appendChild(el);
        this.ticketEls.set(tk.id, el);
      }
      el.classList.toggle('served', tk.status === 'served');
      el.classList.toggle('lost', tk.status === 'lost');
      const pr = prog[tk.id];
      if (pr) el.querySelectorAll<HTMLElement>('.it').forEach((e, i) => e.classList.toggle('ready', !!pr[i]));
      const c = S.customers.find((q) => q.id === tk.customer);
      const k = c && tk.status === 'open' ? Math.max(0, c.patience / c.max) : 0;
      const bar = el.querySelector<HTMLElement>('.pat i')!;
      bar.style.width = `${k * 100}%`;
      bar.style.background = k > 0.5 ? '#3bc45a' : k > 0.25 ? '#f2b705' : '#e5372b';
    }
    for (const [id, el] of this.ticketEls) if (!seen.has(id)) { el.remove(); this.ticketEls.delete(id); }
  }

  private lastTab = '';
  private renderTablet(S: State) {
    const sv = S.save;
    const sig = `${this.tab}|${sv.money}|${sv.level}|${JSON.stringify(sv.stock)}|${sv.upgrades.join()}|${S.deliveries.length}|${sv.badges.length}`;
    if (sig === this.lastTab) return;
    this.lastTab = sig;
    document.querySelectorAll<HTMLElement>('.tabs .btn').forEach((b) => b.classList.toggle('on', b.dataset.tab === this.tab));
    const list = $('#tabList'), T = HE.tablet;
    list.innerHTML = '';
    if (this.tab === 'stock') {
      for (const k of SUPPLY_KEYS) {
        const s = SUPPLIES[k], lock = s.level > sv.level, coming = S.deliveries.filter((d) => d.supply === k).length;
        const r = h('div', `row${lock ? ' locked' : ''}`, `<div class="ic">${s.icon}</div><div class="t"><b>${s.he} ×${s.qty}</b>
          <small>${lock ? T.fromLevel(s.level) : `${T.have}: ${sv.stock[k]}${coming ? ` · ${T.arriving}: ${coming}` : ''}`}</small></div>`);
        const b = h('button', 'btn click', `${T.buy} $${s.price}`) as HTMLButtonElement;
        b.disabled = lock || sv.money < s.price;
        b.addEventListener('click', () => this.send({ a: 'buy', supply: k }));
        r.appendChild(b);
        list.appendChild(r);
      }
    } else if (this.tab === 'upgrades') {
      for (const u of UPGRADES) {
        const own = sv.upgrades.includes(u.id), lock = u.level > sv.level;
        const r = h('div', `row${lock ? ' locked' : ''}`, `<div class="ic">🔧</div><div class="t"><b>${u.he}</b><small>${lock ? T.fromLevel(u.level) : u.desc}</small></div>`);
        const b = h('button', 'btn click', own ? `✓ ${T.owned}` : `$${u.price}`) as HTMLButtonElement;
        b.disabled = own || lock || sv.money < u.price;
        b.addEventListener('click', () => this.send({ a: 'upgrade', id: u.id }));
        r.appendChild(b);
        list.appendChild(r);
      }
    } else if (this.tab === 'menu') {
      for (const m of MENU) {
        const lock = m.level > sv.level;
        list.appendChild(h('div', `row${lock ? ' locked' : ''}`, `<div class="ic">${m.icon}</div><div class="t"><b>${m.he} · $${m.price}</b>
          <small>${lock ? T.fromLevel(m.level) : m.layers ? T.recipe : m.flavor ? FLAVORS[m.flavor].he : ''}</small>
          ${m.layers && !lock ? `<div class="recipe">${layerChips(m.layers)}</div>` : ''}</div>`));
      }
    } else {
      for (const id of BADGES) {
        const b = HE.badges[id], own = sv.badges.includes(id);
        list.appendChild(h('div', `row${own ? '' : ' locked'}`, `<div class="ic">${own ? '🏅' : '🔒'}</div><div class="t"><b>${b[0]}</b><small>${b[1]}</small></div>`));
      }
    }
  }

  private renderSummary(S: State) {
    const s = S.shift, S2 = HE.summary, avg = shiftStars(S);
    $('#sumStars').innerHTML = stars(avg);
    const profit = s.income + s.tips - s.spent;
    $('#sumGrid').innerHTML = [
      [S2.served, s.served], [S2.lost, s.lost], [S2.income, `$${s.income}`], [S2.tips, `$${s.tips}`],
      [S2.spent, `$${s.spent}`], [S2.profit, `<b style="color:${profit >= 0 ? '#9dff9d' : '#ff9d94'}">$${profit}</b>`],
    ].map(([k, v]) => `<div><span>${k}</span><span>${v}</span></div>`).join('');
  }
}
