// Hebrew RTL HTML overlay: HUD, order tickets, prompts, toasts, tablet (stock / upgrades / menu / badges),
// shift summary (receipt), help, level-up. Food pictures are rendered from the real 3D models (view/thumbs.ts).
import { FLAVORS, MENU, MENU_BY_ID, SUPPLIES, SUPPLY_KEYS, UPGRADES, type Layer } from '../data/menu';
import { HE } from '../data/strings';
import { TUNING } from '../data/tuning';
import { BADGES, bunQ, meatQ, shiftStars, ticketProgress, type Prompt } from '../sim/sim';
import type { Action, Item, State } from '../sim/types';
import { itemThumb, layerThumb, menuThumb, supplyThumb } from '../view/thumbs';

const $ = <T extends HTMLElement = HTMLElement>(s: string) => document.querySelector(s) as T;
const h = (tag: string, cls = '', html = '') => { const e = document.createElement(tag); if (cls) e.className = cls; if (html) e.innerHTML = html; return e; };
const esc = (s: string) => s.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]!);
// absolute URLs: a url() inside a CSS variable resolves against the stylesheet, not the page
const abs = (p: string) => new URL(p, document.baseURI).href;
const icon = (name: string) => `<i class="ico" style="--i:url(${abs(`./assets/icons/${name}.png`)})"></i>`;
const coin = '<span class="coin">$</span>';

export function stars(v: number) {
  const full = Math.floor(v), half = v - full >= 0.5;
  return '★'.repeat(full) + (half ? '<span style="opacity:.55">★</span>' : '') + '<span style="opacity:.25">' + '★'.repeat(Math.max(0, 5 - full - (half ? 1 : 0))) + '</span>';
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
/** Recipe as ingredient pictures, bottom → top. */
const layerChips = (layers: Layer[]) => ['bun' as const, ...layers, 'bun' as const]
  .map((l) => `<span><img src="${layerThumb(l)}">${l === 'bun' ? HE.layers.bun : HE.layers[l]}</span>`).join('<em>›</em>');

/** Sky colour of the clock dial at a game hour. */
function dial(hr: number) {
  const day = hr < 19.3, dusk = hr >= 18.3 && hr < 20.2;
  const sky = dusk ? 'linear-gradient(180deg,#ff9a5a,#6c4aa0)' : day ? 'linear-gradient(180deg,#6fc3ff,#bfe6ff)' : 'linear-gradient(180deg,#141c3d,#2c3768)';
  const orb = day ? 'radial-gradient(circle,#fff6b0,#ffc93c)' : 'radial-gradient(circle at 35% 35%,#ffffff,#d9dff5)';
  return { sky, orb };
}

type Tab = 'stock' | 'upgrades' | 'menu' | 'badges';
const TABS: { id: Tab; icon: string; color: string }[] = [
  { id: 'stock', icon: 'shoppingCart', color: '#19b3a3' }, { id: 'upgrades', icon: 'wrench', color: '#4a7bf0' },
  { id: 'menu', icon: 'tablet', color: '#ff6b4a' }, { id: 'badges', icon: 'trophy', color: '#f5a623' },
];

export class UI {
  private ticketEls = new Map<number, HTMLElement>();
  private tab: Tab = 'stock';
  tabletOpen = false;
  helpOpen = false;
  private lastSummary = false;
  private levelTimer = 0;
  private lastMoney = -1;
  constructor(private send: (a: Action) => void, private onClose: () => void) {
    const root = document.documentElement.style;
    root.setProperty('--keyE', `url(${abs('./assets/icons/key_e.png')})`);
    root.setProperty('--keyR', `url(${abs('./assets/icons/key_r.png')})`);
    const ui = $('#ui');
    ui.innerHTML = `
      <div id="top">
        <div id="prof" class="glass">
          <div id="lvlRing"><b><span id="lvlN"></span><small>${HE.hud.level}</small></b></div>
          <div class="col"><div id="money" class="txt">${coin}<span id="moneyN"></span></div><div id="stars"></div></div>
        </div>
        <div id="clock" class="glass"><div id="dial"><i></i></div><div class="t"><span id="clockT" class="txt"></span><span id="clockS"></span></div></div>
        <div style="width:236px;display:flex;justify-content:flex-end"><div id="room" class="glass" style="display:none"></div></div>
      </div>
      <div id="prepHint" class="txt">${icon('exclamation')} ${HE.hud.signHint}</div>
      <div id="tickets"></div>
      <div id="toasts"></div>
      <div id="prompt"></div>
      <div id="cross"></div>
      <div id="hint" class="glass txt"></div>
      <div id="held" class="glass"><img alt=""><div><small>${HE.hud.holding}</small><b class="txt"></b></div></div>
      <div id="levelup"><div class="burst"></div><h1></h1><div class="unl"></div></div>
      <div class="overlay" id="tablet"><div class="device"><div class="screen">
        <header><h2>${icon('tablet')} ${HE.tablet.title}</h2><div class="wallet">${coin}<span id="wallet"></span></div>
          <button class="btn ghost round" data-close>${icon('cross')}</button></header>
        <nav></nav><div class="list" id="tabList"></div></div></div></div>
      <div class="overlay" id="summary"><div class="receipt"><h2>🧾 ${HE.summary.title}</h2><div class="day" id="sumDay"></div>
        <div class="bigstars" id="sumStars"></div><div class="sum" id="sumGrid"></div>
        <button class="btn go big" id="nextDay">${HE.summary.next}</button></div></div>
      <div class="overlay" id="help"><div class="sheet glass"><h2><span>${HE.help.title}</span><button class="btn ghost round" data-close>${icon('cross')}</button></h2>
        <div class="keys">${HE.help.rows.map(([k, v]) => `<span class="k">${keyImgs(k)}</span><span>${v}</span>`).join('')}</div></div></div>`;
    document.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => this.closeAll()));
    $('#nextDay').addEventListener('click', () => { this.send({ a: 'nextDay' }); });
    const nav = $('.screen nav');
    for (const t of TABS) {
      const b = h('button', '', `<span class="tile" style="background:${t.color}">${icon(t.icon)}</span>${HE.tablet[t.id]}`);
      b.dataset.tab = t.id;
      b.addEventListener('click', () => { this.tab = t.id; this.lastTab = ''; });
      nav.appendChild(b);
    }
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
    el.innerHTML = `${HE.online.room} <b dir="ltr">${this.roomCode}</b><br><small>${S.players.map((p) => `<span style="color:#${p.color.toString(16).padStart(6, '0')}">●</span> ${esc(p.name)}`).join(' ')}</small>`;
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
    const ic = kind === 'good' ? 'checkmark' : kind === 'bad' ? 'warning' : 'information';
    const t = h('div', `toast txt ${kind}`, `<span class="dot">${icon(ic)}</span>${esc(text)}`);
    $('#toasts').appendChild(t);
    setTimeout(() => { t.style.opacity = '0'; t.style.transform = 'translateY(-10px)'; }, 2300);
    setTimeout(() => t.remove(), 2900);
    const all = $('#toasts').children;
    if (all.length > 4) all[0].remove();
  }

  levelUp(level: number) {
    const el = $('#levelup');
    const items = MENU.filter((m) => m.level === level).map((m) => `<span class="glass"><img src="${menuThumb(m.id)}">${m.he}</span>`);
    const ups = UPGRADES.filter((u) => u.level === level).map((u) => `<span class="glass">${icon('wrench')} ${u.he}</span>`);
    el.querySelector('h1')!.textContent = `${HE.hud.level} ${level}!`;
    el.querySelector('.unl')!.innerHTML = [...items, ...ups].join('');
    el.classList.add('show');
    clearTimeout(this.levelTimer);
    this.levelTimer = window.setTimeout(() => el.classList.remove('show'), 3800);
  }

  badge(id: string) { const b = HE.badges[id]; if (b) this.toast(`🏅 ${HE.t.badge} ${b[0]}`, 'good'); }

  /** Projected station prompt. */
  prompt(p: Prompt | null, x: number, y: number, holdK: number) {
    const el = $('#prompt');
    if (!p || (!p.main && !p.alt && !p.hold && !p.info)) { el.style.display = 'none'; return; }
    let html = '';
    if (p.main) html += `<div class="p txt"><span class="key"></span>${esc(p.main)}</div>`;
    if (p.hold) html += `<div class="p txt"><span class="ring" style="--k:${holdK.toFixed(2)}"><span class="key"></span></span>${esc(p.hold)} · ${HE.hud.hold}</div>`;
    if (p.alt) html += `<div class="p alt txt"><span class="key r"></span>${esc(p.alt)}</div>`;
    if (p.info) html += `<div class="p info txt">${esc(p.info)}</div>`;
    if (el.dataset.html !== html) { el.innerHTML = html; el.dataset.html = html; }
    el.style.display = 'flex';
    el.style.left = `${x}px`; el.style.top = `${y}px`;
  }
  crosshair(on: boolean) { $('#cross').style.display = on ? 'block' : 'none'; }
  hint(text: string) { const e = $('#hint'); e.style.display = text ? 'block' : 'none'; if (text) e.textContent = text; }

  update(S: State, me: string) {
    const sv = S.save;
    if (sv.money !== this.lastMoney) {
      const m = $('#money');
      if (this.lastMoney >= 0 && sv.money > this.lastMoney) { m.classList.remove('bump'); void m.offsetWidth; m.classList.add('bump'); }
      this.lastMoney = sv.money;
      $('#moneyN').textContent = String(sv.money);
    }
    const need = TUNING.xpFor(sv.level);
    $('#lvlN').textContent = String(sv.level);
    $('#lvlRing').style.setProperty('--k', String(sv.level >= TUNING.maxLevel ? 1 : sv.xp / need));
    const st = S.shift.stars.length ? shiftStars(S) : sv.rep;
    const sh = stars(st); if ($('#stars').innerHTML !== sh) $('#stars').innerHTML = sh;
    $('#clockT').textContent = clock(S.hour);
    const cs = `<span class="phase ${S.phase}">${HE.hud[S.phase]}</span>${HE.hud.day} ${sv.day}`;
    if ($('#clockS').innerHTML !== cs) $('#clockS').innerHTML = cs;
    const d = dial(S.hour), di = $('#dial');
    if (di.dataset.k !== d.sky) { di.dataset.k = d.sky; di.style.background = d.sky; (di.firstElementChild as HTMLElement).style.background = d.orb; }
    $('#prepHint').style.display = S.phase === 'prep' && !this.modal ? 'flex' : 'none';
    const p = S.players.find((q) => q.id === me);
    const held = $('#held');
    if (p?.held) {
      held.style.display = 'flex';
      const name = itemName(p.held), img = itemThumb(p.held);
      const b = held.querySelector('b')!;
      if (b.textContent !== name) b.textContent = name;
      const im = held.querySelector('img')!;
      if (im.getAttribute('src') !== img) im.src = img;
    } else held.style.display = 'none';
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
        el.innerHTML = `<h4><span>#${tk.id}</span><small>${tk.items.length} ${HE.hud.itemsN}</small></h4><div class="pat"><i></i></div>` + tk.items.map((id, i) => {
          const m = MENU_BY_ID[id];
          return `<div class="it" data-i="${i}"><img src="${menuThumb(id)}"><span class="n">${m.he}</span><span class="ok">✓</span></div>` + (m.layers ? `<div class="lay">${layerChips(m.layers)}</div>` : '');
        }).join('');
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
      bar.style.background = k > 0.5 ? 'var(--green)' : k > 0.25 ? 'var(--sun2)' : 'var(--red)';
    }
    for (const [id, el] of this.ticketEls) if (!seen.has(id)) { el.remove(); this.ticketEls.delete(id); }
  }

  private lastTab = '';
  private renderTablet(S: State) {
    const sv = S.save;
    const sig = `${this.tab}|${sv.money}|${sv.level}|${JSON.stringify(sv.stock)}|${sv.upgrades.join()}|${S.deliveries.length}|${sv.badges.length}`;
    if (sig === this.lastTab) return;
    this.lastTab = sig;
    $('#wallet').textContent = String(sv.money);
    document.querySelectorAll<HTMLElement>('.screen nav button').forEach((b) => b.classList.toggle('on', b.dataset.tab === this.tab));
    const list = $('#tabList'), T = HE.tablet;
    list.innerHTML = '';
    const lockTag = (lvl: number) => `<span class="lockTag">${icon('locked')}${T.fromLevel(lvl)}</span>`;
    if (this.tab === 'stock') {
      for (const k of SUPPLY_KEYS) {
        const s = SUPPLIES[k], lock = s.level > sv.level, coming = S.deliveries.filter((d) => d.supply === k).length;
        const have = sv.stock[k], frac = Math.min(1, have / (s.qty * 1.5));
        const c = h('div', `card${lock ? ' locked' : ''}`, `<div class="pic"><img src="${supplyThumb(k)}"></div>${lock ? lockTag(s.level) : `<span class="qty">×${s.qty}</span>`}
          <b>${s.he}</b><small>${lock ? '' : `${T.have}: ${have}${coming ? ` · 🚚 ${T.arriving} ${coming}` : ''}`}</small>
          <div class="bar"><i style="width:${frac * 100}%;background:${frac > 0.35 ? 'var(--teal)' : frac > 0.12 ? 'var(--sun2)' : 'var(--red)'}"></i></div>`);
        const b = h('button', 'btn go click', `${T.buy} · ${coin}${s.price}`) as HTMLButtonElement;
        b.disabled = lock || sv.money < s.price;
        b.addEventListener('click', () => this.send({ a: 'buy', supply: k }));
        c.appendChild(b);
        list.appendChild(c);
      }
    } else if (this.tab === 'upgrades') {
      for (const u of UPGRADES) {
        const own = sv.upgrades.includes(u.id), lock = u.level > sv.level;
        const c = h('div', `card${lock ? ' locked' : ''}`, `<div class="pic"><span class="tile" style="background:${own ? 'var(--green)' : '#4a7bf0'}">${icon(own ? 'checkmark' : 'wrench')}</span></div>
          ${lock ? lockTag(u.level) : ''}<b>${u.he}</b><small>${u.desc}</small>`);
        const b = h('button', `btn ${own ? '' : 'sun'} click`, own ? `✓ ${T.owned}` : `${coin}${u.price}`) as HTMLButtonElement;
        b.disabled = own || lock || sv.money < u.price;
        b.addEventListener('click', () => this.send({ a: 'upgrade', id: u.id }));
        c.appendChild(b);
        list.appendChild(c);
      }
    } else if (this.tab === 'menu') {
      for (const m of MENU) {
        const lock = m.level > sv.level;
        list.appendChild(h('div', `card${lock ? ' locked' : ''}`, `<div class="pic"><img src="${menuThumb(m.id)}"></div>${lock ? lockTag(m.level) : `<span class="qty">$${m.price}</span>`}
          <b>${m.he}</b><small>${m.layers ? T.recipe : m.flavor ? FLAVORS[m.flavor].he : ''}</small>
          ${m.layers ? `<div class="recipe">${['bun' as const, ...m.layers, 'bun' as const].map((l) => `<img title="${HE.layers[l]}" src="${layerThumb(l)}">`).join('')}</div>` : ''}`));
      }
    } else {
      for (const id of BADGES) {
        const b = HE.badges[id], own = sv.badges.includes(id);
        list.appendChild(h('div', `card${own ? '' : ' locked'}`, `<div class="pic"><span class="tile" style="background:${own ? 'linear-gradient(160deg,#ffd75e,#f5a623)' : '#9aa0b5'}">${icon(own ? 'medal1' : 'locked')}</span></div>
          <b>${b[0]}</b><small>${b[1]}</small>`));
      }
    }
  }

  private renderSummary(S: State) {
    const s = S.shift, S2 = HE.summary, avg = shiftStars(S);
    $('#sumDay').textContent = `${HE.hud.day} ${S.save.day}`;
    $('#sumStars').innerHTML = stars(avg);
    const profit = s.income + s.tips - s.spent;
    $('#sumGrid').innerHTML = [
      [S2.served, s.served], [S2.lost, s.lost], [S2.income, `$${s.income}`], [S2.tips, `$${s.tips}`], [S2.spent, `−$${s.spent}`],
    ].map(([k, v]) => `<div><span>${k}</span><span>${v}</span></div>`).join('')
      + `<div class="total"><span>${S2.profit}</span><span style="color:${profit >= 0 ? '#1f9a4c' : '#d23b2b'}">$${profit}</span></div>`;
  }
}

/** "W A S D" → key pictures (Kenney input prompts); anything else stays text. */
function keyImgs(k: string) {
  const map: Record<string, string> = { W: 'w', A: 'a', S: 's', D: 'd', E: 'e', R: 'r', H: 'h', V: 'v', Shift: 'shift', Esc: 'escape', Tab: 'tab', Space: 'space' };
  const parts = k.split(' ');
  if (parts.every((p) => map[p])) return parts.map((p) => `<img src="./assets/icons/key_${map[p]}.png" alt="${p}">`).join('');
  return `<span class="btn ghost" style="font-size:14px;padding:4px 10px">${k}</span>`;
}
