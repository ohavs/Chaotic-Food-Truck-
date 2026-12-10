// Hebrew RTL HTML overlay: HUD, order tickets, prompts, toasts, tablet (stock / upgrades / menu / badges),
// shift summary (receipt), help, level-up. Food pictures are rendered from the real 3D models (view/thumbs.ts).
import { sfx } from '../view/sfx';
import { shownDish, SPEED_LINES, SPEED_TIERS, speedId, CREW_SUPPLIES, FLAVORS, LAYERS, MENU, MENU_BY_ID, FROZEN, SUPPLIES, SUPPLY_GROUPS, SUPPLY_KEYS, UPGRADES, isMainDish, lineMenu, suppliesOf, supplyOpen, dishOpen } from '../data/menu';
import { CARDS } from '../data/cards';
import { modsText } from './mods';
import { HE, LTR } from '../data/strings';
import { CREW, SHIFTS, STAFF, TOILET, TUNING, type ShiftType } from '../data/tuning';
import { BADGES, activeMenu, vesselKind, capOf, incoming, meatQ, shiftStars, spoiled, staffReady, ticketLines, ticketPatience, ticketProgress, type Prompt } from '../sim/sim';
import type { Action, Item, Player, State } from '../sim/types';
import { AdminPanel, type AdminHooks } from './admin';
import { LockerPanel } from './locker';
import { EmoteWheel } from './emotes';
import { Pocket } from './pocket';
import { RecipeBook } from './recipe';
import { AWARD_COL, StaffUI, coinIco, trophy } from './staff';
import { PodiumUI, bestThing } from './podium';
import { RadioPanel } from './radio';
import { RegisterScreen } from './pos';
import { ShiftBar } from './shiftbar';
import { StatsPanel } from './stats';
import { LevelCards } from './cards';
import { humanCount } from '../sim/bots';
import { itemThumb, layerThumb, menuThumb, productThumb, upgradeThumb } from '../view/thumbs';
import { dishOf } from '../view/items';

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

/** A finished burger / pita's menu name (null: not a dish on the menu). */
const dish = (it: Item) => { const d = dishOf(it); return d ? lineMenu(d)?.he ?? null : null; };
export function itemName(it: Item | null): string {
  if (!it) return '';
  const I = HE.items;
  switch (it.t) {
    case 'meat': return I.meat(it.what, HE.meat[meatQ(it)]);
    case 'bun': return I.bun;
    case 'burger': return spoiled(it) ? I.wrongBurger : dish(it) ?? I.burger;
    case 'fries': return I.friesOf[it.f ?? 'fries'] ?? I.fries;
    case 'frybox': return I.frybox;
    case 'piece': return I.piece[it.s];
    case 'build': return I.paper;
    case 'paper': return I.paper;
    case 'part': return I.part(LAYERS[it.l].he);
    case 'bottle': return I.bottle(LAYERS[it.l].he);
    case 'flatbread': return I.flatbread;
    case 'vessel': return I.vessel[vesselKind(it.m)](it.n, it.burnt, I.fryName[it.f ?? 'fries']);
    case 'kit': return I.kit(HE.p.kit[it.s], it.n ?? 0);
    case 'pita': return dish(it) ?? I.pita;
    case 'cup': if (it.flavor === 'vanilla' || it.flavor === 'chocolate') return I.shake(FLAVORS[it.flavor].he); // a milkshake (user s48)
      return it.flavor ? I.cup(FLAVORS[it.flavor].he, it.ice) : it.ice ? I.cupIce : I.cupEmpty;
    case 'cone': return it.flavor ? I.cone(FLAVORS[it.flavor].he) : I.coneEmpty;
    case 'box': return I.box(SUPPLIES[it.supply].he, it.n ?? SUPPLIES[it.supply].qty, SUPPLIES[it.supply].qty);
    case 'extinguisher': return I.extinguisher;
    case 'rifle': return I.rifle;
    case 'gun': return I.gun[it.g];
    case 'mop': return I.mop;
    case 'stray': return I.stray;
    case 'trashbag': return I.trashbag(it.n);
    case 'tray': return I.tray;
    case 'slip': return I.slip(it.tk);
    case 'order': return I.order(it.tk);
    case 'spray': return HE.staff.sprayN(it.n);
    case 'throw': return it.n > 1 ? `${HE.staff.thing[it.what]} ${LTR(`×${it.n}`)}` : HE.staff.thing[it.what];
  }
}
/** Recipe as ingredient pictures, bottom → top. */
/** How many order tickets the HUD shows at once (the rest wait behind a "+N" pill). */
const TICKETS_SHOWN = 4;

type Tab = 'stock' | 'upgrades' | 'menu' | 'shift' | 'reviews' | 'badges';
const TABS: { id: Tab; icon: string; color: string }[] = [
  { id: 'stock', icon: 'shoppingCart', color: '#19b3a3' }, { id: 'upgrades', icon: 'wrench', color: '#4a7bf0' },
  { id: 'menu', icon: 'tablet', color: '#ff6b4a' }, { id: 'shift', icon: 'home', color: '#8a6cff' },
  { id: 'reviews', icon: 'star', color: '#ff4f8a' }, { id: 'badges', icon: 'trophy', color: '#f5a623' },
];

export class UI {
  private ticketEls = new Map<number, HTMLElement>();
  private tab: Tab = 'stock';
  tabletOpen = false;
  helpOpen = false;
  wheel: EmoteWheel;
  pocket: Pocket;
  recipe: RecipeBook;
  private lastS: State | null = null;
  staff: StaffUI;
  pos: RegisterScreen; // the register screen (user s45)
  podium: PodiumUI;
  radio: RadioPanel;
  private lastSummary = false;
  private levelTimer = 0;
  private lastMoney = -1;
  shiftBar: ShiftBar;
  stats: StatsPanel;
  /** The level-up cards (user s48). */
  cards: LevelCards;
  private me = '';
  constructor(private send: (a: Action) => void, private onClose: () => void) {
    const root = document.documentElement.style;
    root.setProperty('--keyE', `url(${abs('./assets/icons/mouse_left.png')})`); // left click (or E)
    root.setProperty('--keyR', `url(${abs('./assets/icons/mouse_right.png')})`); // right click (or R)
    const ui = $('#ui');
    ui.innerHTML = `
      <div id="trip"></div>
      <div id="rcol"></div>
      <div id="room" class="glass" style="display:none"></div>
      <div id="adminOn" class="txt" style="display:none">${icon('wrench')} <span>${HE.admin.active}</span></div>
      <div id="prepHint" class="txt">${icon('mouse_left')} <span>${HE.hud.signHint}</span></div>
      <div id="tickets"></div>
      <div id="toasts"></div>
      <div id="says"></div>
      <div id="prompt"></div>
      <div id="cross"></div>
      <div id="scope"><i class="h"></i><i class="v"></i></div>
      <div id="hint" class="glass txt"></div>
      <div id="buffs">
        <div id="caf" class="glass"><span class="ring"><i></i></span><div><small>${HE.crew.buzzHint}</small><b class="txt"></b></div></div>
        <div id="brk" class="glass"><span class="ring"><i></i></span><div><small>${HE.smoke.brkHint}</small><b class="txt"></b></div></div>
        <div id="high" class="glass"><span class="ring"><i><svg viewBox="-12 -13 24 24" aria-hidden="true">${[-70, -35, 0, 35, 70].map((a, i) => `<ellipse cx="0" cy="-5" rx="${i % 4 ? 2.4 : 1.9}" ry="${i === 2 ? 7 : i % 4 ? 6 : 4.6}" transform="rotate(${a} 0 2)"/>`).join('')}<rect x="-.6" y="2" width="1.2" height="7" rx=".6"/></svg></i></span><div><small>${HE.joint.highHint}</small><b class="txt"></b></div></div>
      </div>
      <div id="banner"><b></b><small></small></div>
      <div id="splash"></div>
      <div id="dead"><b class="txt"></b></div>
      <div id="faceSplat"></div>
      <div id="aimHint"></div>
      <div id="levelup"><div class="burst"></div><h1></h1></div>
      <div class="overlay" id="tablet"><div class="device"><div class="screen">
        <header><h2>${icon('tablet')} ${HE.tablet.title}</h2><div class="wallet">${coin}<span id="wallet"></span></div>
          <button class="btn ghost round" data-close>${icon('cross')}</button></header>
        <nav></nav><div class="list" id="tabList"></div></div></div></div>
      <div class="overlay" id="summary"><div class="receipt"><h2>🧾 ${HE.summary.title}</h2><div class="day" id="sumDay"></div>
        <div class="bigstars" id="sumStars"></div><div class="sum" id="sumGrid"></div>
        <button class="btn go big" id="nextDay">${HE.summary.next}</button></div></div>
      <div class="overlay" id="pause"><div class="pausecard">
        <div class="ptitle"><span class="logo-s">${HE.title}</span><h2></h2><p class="pnote"></p></div>
        <button class="btn go big" id="pResume">▶ ${HE.pause.resume}</button>
        <div class="prow"><span>${icon('gear')} ${HE.pause.view}</span><div class="seg" id="pView">
          <button data-v="1">${HE.pause.first}</button><button data-v="3">${HE.pause.third}</button></div></div>
        <div class="prow"><span>${icon('mouse')} ${HE.pause.sens}</span><input type="range" id="pSens" min="0.3" max="2.5" step="0.05" dir="ltr"></div>
        <div class="prow"><span>${icon('gear')} ${HE.pause.gfx}</span><div class="seg" id="pGfx">
          <button data-v="auto">${HE.pause.gfxAuto}</button><button data-v="0">${HE.pause.gfxHigh}</button><button data-v="1">${HE.pause.gfxMid}</button><button data-v="2">${HE.pause.gfxLow}</button></div></div>
        <div class="prow"><span>${icon('audioOn')} ${HE.pause.vol}</span><input type="range" id="pVol" min="0" max="1" step="0.05" dir="ltr"></div>
        <div class="prow" id="pRoom" style="display:none"><span>${icon('multiplayer')} ${HE.online.room} <b dir="ltr" id="pCode"></b></span>
          <button class="btn sun" id="pInvite">${HE.pause.invite}</button></div>
        <button class="btn coral" id="pEnd" style="display:none">${HE.staff.end}</button>
        <button class="btn sun" id="pAdmin" style="display:none">${icon('wrench')} ${HE.admin.open}</button>
        <div class="pbtns"><button class="btn" id="pHelp">${icon('question')} ${HE.pause.controls}</button>
          <button class="btn coral" id="pQuit">${icon('home')} <span>${HE.pause.quit}</span></button></div>
        <small class="psave">${HE.pause.saved}</small>
      </div></div>
      <div class="overlay" id="help"><div class="sheet glass helpsheet"><h2><span>${HE.help.title}</span><button class="btn ghost round" data-close>${icon('cross')}</button></h2>
        <div class="helpgrid">${HE.help.groups.map((g) => `<section class="hg hg-${g.ic}${g.tips ? ' tips' : ''}"><h4><i class="hgi">${HELP_ICONS[g.ic]}</i>${g.he}</h4>${g.rows.map(([k, t, v]) => `<div class="hrow"><span class="ht"><b>${t}</b>${v ? `<small>${v}</small>` : ''}</span><span class="k">${keyImgs(k)}</span></div>`).join('')}</section>`).join('')}</div></div></div>`;
    this.wheel = new EmoteWheel(ui, (id) => this.send({ a: 'emote', id }));
    this.pocket = new Pocket(ui, (a) => this.send(a), () => this.onClose());
    // the right column: the shift panel (clock + timeline), the side tasks under it
    const rcol = $('#rcol');
    this.shiftBar = new ShiftBar(rcol, () => { if (this.lastS) this.stats.toggle(this.lastS, this.me); });
    rcol.appendChild(h('div', 'glass', '')).id = 'tasks';
    this.stats = new StatsPanel(ui, () => this.onClose());
    this.cards = new LevelCards(ui, rcol, (a) => this.send(a), () => this.onClose());
    this.recipe = new RecipeBook(ui, () => this.onClose());
    ui.style.setProperty('--qi', `url(${abs('./assets/icons/question.png')})`); // the "?" on ticket lines
    this.staff = new StaffUI(ui, (a) => this.send(a), () => this.closeAll());
    this.pos = new RegisterScreen(ui, (a) => this.send(a), () => this.closeAll());
    this.podium = new PodiumUI(ui);
    this.radio = new RadioPanel(() => this.onClose());
    document.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => this.closeAll()));
    $('#nextDay').addEventListener('click', () => { this.send({ a: 'nextDay' }); });
    this.wirePause();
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
    $('#ui').classList.add('roomOn'); // (the hints + toasts under it move down)
    el.innerHTML = `${HE.online.room} <b dir="ltr">${this.roomCode}</b><br><small>${S.players.map((p) => `<span style="color:#${p.color.toString(16).padStart(6, '0')}">●</span> ${esc(p.name)}`).join(' ')}</small>`;
    el.title = HE.online.invite;
  }

  get modal() { return this.cards.open || this.stats.open || this.recipe.open || this.pocket.open || this.radio.open || this.staff.orderOpen || this.pos.open || this.tabletOpen || this.helpOpen || this.lastSummary || this.pauseOpen || !!this.admin?.open || !!this.locker?.open; }
  locker: LockerPanel | null = null;
  /** Opens the locker (customize your chef). */
  openLocker(...a: Parameters<LockerPanel['show']>) {
    this.locker ??= new LockerPanel(() => this.onClose());
    this.locker.show(...a);
  }
  admin: AdminPanel | null = null;
  /** Set by the game for admins (solo / host): the admin panel, opened from the pause menu. */
  setAdmin(k: AdminHooks) { this.admin = new AdminPanel(k, () => this.onClose()); $('#pAdmin').style.display = 'flex'; }
  adminBadge(on: boolean) { $('#adminOn').style.display = on ? 'flex' : 'none'; }
  pauseOpen = false;
  pauseOpenedAt = 0;
  /** Set by the game: what the pause menu's controls do. */
  pauseHooks: { resume: () => void; quit: () => void; view: (first: boolean) => void; first: () => boolean; sens: (v: number) => void; sensV: () => number; gfx: (v: string) => void; gfxV: () => string; online: () => boolean; staffEnd: () => 'hidden' | 'wait' | 'ready'; endShift: () => void } | null = null;
  openPause() {
    const k = this.pauseHooks; if (!k || this.modal) return;
    this.pauseOpen = true; this.pauseOpenedAt = performance.now();
    const on = k.online();
    $('#pause h2').textContent = on ? HE.pause.titleOnline : HE.pause.title;
    $('.pnote').textContent = on ? HE.pause.running : HE.pause.paused;
    document.querySelectorAll<HTMLButtonElement>('#pView button').forEach((b) => b.classList.toggle('on', (b.dataset.v === '1') === k.first()));
    ($('#pSens') as HTMLInputElement).value = String(k.sensV());
    ($('#pVol') as HTMLInputElement).value = String(sfx.volume);
    document.querySelectorAll<HTMLButtonElement>('#pGfx button').forEach((b) => b.classList.toggle('on', b.dataset.v === k.gfxV()));
    $('#pRoom').style.display = this.roomCode ? 'flex' : 'none';
    $('#pCode').textContent = this.roomCode;
    $('#pInvite').textContent = HE.pause.invite;
    this.quitArm = false; $('#pQuit span').textContent = HE.pause.quit;
    // staff meal: end the shift (after STAFF.skipAfter; a vote when playing together)
    const se = k.staffEnd(), pe = $('#pEnd') as HTMLButtonElement;
    pe.style.display = se === 'hidden' ? 'none' : 'block';
    pe.disabled = se !== 'ready';
    $('#pause').classList.add('show');
  }
  private quitArm = false;
  private wirePause() {
    $('#pResume').addEventListener('click', () => this.pauseHooks?.resume());
    // a click anywhere outside the card (on the game behind it) = back to the game (user s39)
    $('#pause').addEventListener('click', (e) => { if (e.target === e.currentTarget && performance.now() - this.pauseOpenedAt > 250) this.pauseHooks?.resume(); });
    $('#pEnd').addEventListener('click', () => { this.pauseHooks?.endShift(); this.pauseHooks?.resume(); });
    $('#pHelp').addEventListener('click', () => { this.closePause(); this.toggleHelp(); });
    $('#pAdmin').addEventListener('click', () => { this.closePause(); this.admin?.show(); });
    $('#pQuit').addEventListener('click', () => {
      if (!this.quitArm) { this.quitArm = true; $('#pQuit span').textContent = HE.pause.quitSure; return; }
      this.pauseHooks?.quit();
    });
    document.querySelectorAll<HTMLButtonElement>('#pView button').forEach((b) => b.addEventListener('click', () => {
      this.pauseHooks?.view(b.dataset.v === '1');
      document.querySelectorAll('#pView button').forEach((x) => x.classList.toggle('on', x === b));
    }));
    $('#pSens').addEventListener('input', (e) => this.pauseHooks?.sens(+(e.target as HTMLInputElement).value));
    document.querySelectorAll<HTMLButtonElement>('#pGfx button').forEach((b) => b.addEventListener('click', () => {
      this.pauseHooks?.gfx(b.dataset.v!);
      document.querySelectorAll('#pGfx button').forEach((x) => x.classList.toggle('on', x === b));
    }));
    $('#pVol').addEventListener('input', (e) => sfx.setVolume(+(e.target as HTMLInputElement).value));
    $('#pInvite').addEventListener('click', () => {
      const url = `${location.origin}${location.pathname}?room=${this.roomCode}`;
      navigator.clipboard?.writeText(url).catch(() => {});
      $('#pInvite').textContent = HE.pause.copied;
    });
  }
  private closePause() { this.pauseOpen = false; $('#pause').classList.remove('show'); }
  openTablet() { this.tabletOpen = true; this.lastTab = ''; $('#tablet').classList.add('show'); }
  toggleHelp() { this.helpOpen = !this.helpOpen; $('#help').classList.toggle('show', this.helpOpen); }
  closeAll() {
    this.closePause();
    this.wheel.close();
    this.pocket.close();
    this.stats.close();
    this.cards.close();
    this.recipe.close();
    this.admin?.close();
    this.locker?.close();
    this.radio.close();
    this.staff.closeOrder();
    this.pos.close();
    this.tabletOpen = false; this.helpOpen = false;
    $('#tablet').classList.remove('show'); $('#help').classList.remove('show');
    this.onClose();
  }

  private hazeOn = false;
  /** High (k 0..1): the ticket rail blurs, and every ticket sways on its own (can't read the orders). */
  haze(k: number, t: number) {
    const rail = document.getElementById('tickets');
    if (!rail) return;
    if (k < 0.01) {
      if (this.hazeOn) { this.hazeOn = false; rail.style.filter = ''; for (const el of Array.from(rail.children) as HTMLElement[]) el.style.transform = ''; }
      return;
    }
    this.hazeOn = true;
    rail.style.filter = `blur(${(k * (2.4 + Math.sin(t * 1.1) * 1.1)).toFixed(2)}px)`;
    (Array.from(rail.children) as HTMLElement[]).forEach((el, i) => {
      if (el.classList.contains('served') || el.classList.contains('lost')) { el.style.transform = ''; return; } // its own exit animation
      el.style.transform = `translate(${(Math.sin(t * 1.4 + i * 2.1) * 9 * k).toFixed(1)}px, ${(Math.sin(t * 1.9 + i) * 5 * k).toFixed(1)}px) rotate(${(Math.sin(t * 1.1 + i * 1.3) * 4 * k).toFixed(2)}deg)`;
    });
  }
  /** A game note at the top. `secs` = how long it stays (user s50: the customers' reviews stay longer, 6 s). */
  toast(text: string, kind: 'good' | 'bad' | 'info' = 'info', secs = 2.3) {
    const ic = kind === 'good' ? 'checkmark' : kind === 'bad' ? 'warning' : 'information';
    const t = h('div', `toast txt ${kind}`, `<span class="dot">${icon(ic)}</span>${esc(text)}`);
    $('#toasts').appendChild(t);
    setTimeout(() => { t.style.opacity = '0'; t.style.transform = 'translateY(-10px)'; }, secs * 1000);
    setTimeout(() => t.remove(), secs * 1000 + 600);
    const all = $('#toasts').children;
    if (all.length > 4) all[0].remove();
  }

  /** "Level N!" pops in the middle for a moment; the level's cards come right after it (user s48). */
  levelUp(level: number) {
    const el = $('#levelup');
    el.querySelector('h1')!.textContent = `${HE.hud.level} ${level}!`;
    el.classList.remove('show'); void el.offsetWidth; el.classList.add('show');
    this.cards.hold(1500);
    clearTimeout(this.levelTimer);
    this.levelTimer = window.setTimeout(() => el.classList.remove('show'), 1500);
  }

  /** A big stamped line in the middle of the screen (the sprinkler's "no smoking inside!"). */
  /** The staff meal's ending: fade to black (0…1). */
  fade(k: number) { const el = document.getElementById('fade'); if (el && el.dataset.k !== k.toFixed(2)) { el.dataset.k = k.toFixed(2); el.style.opacity = k.toFixed(2); } }
  banner(text: string, sub = '', ms = 2600) {
    const el = $('#banner');
    el.querySelector('b')!.textContent = text;
    el.querySelector('small')!.textContent = sub;
    el.classList.remove('show'); void el.offsetWidth; el.classList.add('show');
    clearTimeout(this.bannerTimer);
    this.bannerTimer = window.setTimeout(() => el.classList.remove('show'), ms);
  }
  private bannerTimer = 0;
  /** Shot dead by a customer: a red vignette and the seconds to the respawn (0 = alive). */
  dead(secs: number) {
    if (secs === this.deadSecs) return;
    const el = $('#dead');
    el.classList.toggle('show', secs > 0);
    if (secs > 0) el.querySelector('b')!.textContent = HE.revenge.back(secs);
    this.deadSecs = secs;
  }
  private deadSecs = 0;
  /** Water on the "lens": the sprinkler got you. */
  splash() { const el = $('#splash'); el.classList.remove('show'); void el.offsetWidth; el.classList.add('show'); }

  /** Hit in the face (staff meal): blobs of tomato / egg / water on the screen, sliding down and fading out. */
  faceSplat(what: string, secs: number) {
    const box = $('#faceSplat');
    const col = what === 'egg' ? ['#fbf3dc', '#f5a516'] : what === 'balloon' ? ['rgba(150,210,250,.6)', 'rgba(255,95,168,.9)'] : ['#c8231a', '#e8432c'];
    const n = what === 'balloon' ? 6 : 3;
    for (let i = 0; i < n; i++) {
      const b = document.createElement('div');
      const sz = 11 + Math.random() * 13, x = 10 + Math.random() * 80, y = 8 + Math.random() * 62;
      b.className = 'blob';
      b.style.cssText = `--c:${col[0]};--k:${col[1]};width:${sz}vmin;height:${sz * (0.75 + Math.random() * 0.4)}vmin;left:${x}%;top:${y}%;--r:${(Math.random() - 0.5) * 40}deg;--d:${secs}s;border-radius:${[0, 0, 0, 0].map(() => 35 + Math.random() * 30 + '%').join(' ')} / ${[0, 0, 0, 0].map(() => 35 + Math.random() * 30 + '%').join(' ')}`;
      if (what === 'egg' && i === 0) b.classList.add('yolk');
      box.appendChild(b);
      setTimeout(() => b.remove(), secs * 1000 + 200);
    }
  }
  /** Staff-meal football: the kick being charged (k 0..1, null = none) as a ring round the crosshair, green → red;
   *  chip = the right button (a lob); far = the ball rolled out of reach (the kick won't happen). */
  kickMeter(k: number | null, chip: boolean, far: boolean) {
    let el = document.getElementById('kickM');
    if (k === null) { if (el) el.style.display = 'none'; return; }
    if (!el) { el = h('div', '', '<i></i><b class="txt"></b>'); el.id = 'kickM'; $('#ui').appendChild(el); }
    el.style.display = 'block';
    el.style.setProperty('--k', k.toFixed(3));
    el.style.setProperty('--hue', String(Math.round(120 - 120 * k)));
    el.classList.toggle('full', k >= 1); el.classList.toggle('far', far);
    const t = far ? HE.staff.kickFar : chip ? HE.staff.kickChip : HE.staff.kickShot, b = el.querySelector('b')!;
    if (b.textContent !== t) b.textContent = t;
  }
  /** Holding something to throw: a hint under the crosshair (null hides it). */
  aimHint(text: string | null) {
    const el = $('#aimHint');
    if (el.textContent !== (text ?? '')) el.textContent = text ?? '';
    el.style.display = text ? 'block' : 'none';
  }

  badge(id: string) { const b = HE.badges[id]; if (b) this.toast(`🏅 ${HE.t.badge} ${b[0]}`, 'good'); }

  /** Projected station prompt. */
  prompt(p: Prompt | null, x: number, y: number, holdK: number) {
    const el = $('#prompt');
    if (!p || (!p.main && !p.alt && !p.hold && !p.info)) { el.style.display = 'none'; return; }
    // (user s43: only what a click does, in a word or two; an explanation (info) shows only after a click that did
    // nothing: whisper)
    if (!p.main && !p.alt && p.hold === undefined) { el.style.display = 'none'; return; }
    let html = '';
    if (p.main) html += `<div class="p txt"><span class="key"></span>${esc(p.main)}</div>`;
    if (p.hold === '') html += `<div class="p bare"><span class="ring" style="--k:${holdK.toFixed(2)}"></span></div>`; // the kitchen: progress only
    else if (p.hold) html += `<div class="p txt"><span class="ring" style="--k:${holdK.toFixed(2)}"><span class="key"></span></span>${esc(p.hold)}</div>`;
    if (p.alt) html += `<div class="p alt txt"><span class="key r"></span>${esc(p.alt)}</div>`;
    if (el.dataset.html !== html) { el.innerHTML = html; el.dataset.html = html; }
    el.style.display = 'flex';
    // keep the bubble on screen (a station at the edge of the view would push it half off)
    const m = Math.min(220, innerWidth / 4);
    el.style.left = `${Math.max(m, Math.min(innerWidth - m, x))}px`; el.style.top = `${Math.max(60, Math.min(innerHeight - 80, y))}px`;
  }
  crosshair(on: boolean) { $('#cross').style.display = on ? 'block' : 'none'; }
  /** The crosshair over something a click would act on: bigger, yellow (user s41b). */
  crossOn(on: boolean) { $('#cross').classList.toggle('on', on); }
  /** The mouse was let go with Ctrl: a small note at the bottom (how to get it back). */
  freeMouse(on: boolean) {
    let el = document.getElementById('freeMouse');
    if (!el && on) { el = h('div', 'glass', HE.freeMouse); el.id = 'freeMouse'; $('#ui').appendChild(el); }
    el?.classList.toggle('show', on);
    $('#ui').classList.toggle('mouseFree', on); // order tickets show they can be clicked (recipes)
  }
  /** The rifle's scope (k = 0..1: fading in): a black ring around a round view with a fine cross and mil dots. */
  scope(k: number) {
    const el = $('#scope');
    el.style.display = k > 0.02 ? 'block' : 'none';
    el.style.opacity = k.toFixed(2);
  }
  /** A click in the kitchen that did nothing: the crosshair shakes red for a moment (user s44: no words). */
  nope() { const c = $('#cross'); c.classList.remove('nope'); void c.offsetWidth; c.classList.add('nope'); }
  /** A click that did nothing: why, small under the crosshair for a moment. */
  whisper(text: string) {
    let el = document.getElementById('whisper');
    if (!el) { el = h('div', 'txt'); el.id = 'whisper'; $('#ui').appendChild(el); }
    el.textContent = text;
    el.classList.remove('show'); void el.offsetWidth; el.classList.add('show');
  }
  hint(text: string) { const e = $('#hint'); e.style.display = text ? 'block' : 'none'; if (text) e.textContent = text; }

  update(S: State, me: string) {
    this.lastS = S; this.me = me;
    this.pos.update(S);
    const sv = S.save;
    // money left the HUD (it is in the stats window, Q): a change pops "+12" / "−40" beside the shift panel
    if (sv.money !== this.lastMoney) {
      if (this.lastMoney >= 0) this.shiftBar.cash(sv.money - this.lastMoney);
      this.lastMoney = sv.money;
    }
    this.shiftBar.update(S);
    this.stats.update(S, me);
    // the level-up cards: only the host picks when playing together (user s48); they pop up by themselves unless
    // something else is on screen (another window, the staff meal, dead)
    const others = this.stats.open || this.recipe.open || this.pocket.open || this.radio.open || this.staff.orderOpen || this.pos.open || this.tabletOpen || this.helpOpen || this.pauseOpen || !!this.admin?.open || !!this.locker?.open;
    this.cards.update(S, humanCount(S) <= 1 || me === 'p1', others || S.phase === 'staff' || !!S.players.find((q) => q.id === me)?.dead);
    // the hint at the top: how to open (a new truck's first prep only) / start the staff meal (closing, everybody gone);
    // user s43: short, and only when it's news (the sign glows in the world too)
    const close = S.phase === 'closing' && staffReady(S), first = S.phase === 'prep' && sv.day <= 1 && sv.totals.served === 0;
    const hint = close ? HE.hud.staffHint : HE.hud.signHint, hs = $('#prepHint span');
    if (hs.textContent !== hint) hs.textContent = hint;
    $('#prepHint').style.display = (first || close) && !this.modal ? 'flex' : 'none';
    const p = S.players.find((q) => q.id === me);
    // the inventory (bottom right): what's in your hand + the pocket (cigarettes from the locker, joints found on the
    // promenade; 1 / 2 / Tab)
    this.pocket.update(S, p, !!this.modal && !this.pocket.open, p?.held ? { name: itemName(p.held), img: itemThumb(p.held) } : null);
    // high (a joint): a draining ring + seconds left; the screen goes wavy and colourful (#trip + game.ts)
    const hi = $('#high'), hl = Math.ceil(p?.high ?? 0);
    hi.style.display = hl > 0 ? 'flex' : 'none';
    if (hl > 0) {
      const t = `${HE.joint.high} ${LTR(String(hl))}`, b = hi.querySelector('b')!;
      if (b.textContent !== t) b.textContent = t;
      (hi.querySelector('.ring') as HTMLElement).style.setProperty('--k', String(Math.min(1, (p?.high ?? 0) / TUNING.highPerJoint)));
    }
    // the coffee buzz (crew caravan): a brown ring that drains + seconds left
    const cb = $('#caf'), cl = Math.ceil(p?.caf ?? 0);
    cb.style.display = cl > 0 ? 'flex' : 'none';
    if (cl > 0) {
      const t = `${HE.crew.buzz} ${LTR(String(cl))}`, b = cb.querySelector('b')!;
      if (b.textContent !== t) b.textContent = t;
      (cb.querySelector('.ring') as HTMLElement).style.setProperty('--k', String(Math.min(1, (p?.caf ?? 0) / CREW.buzz)));
    }
    // the cigarette break bonus: a draining ring + seconds left
    const bk = $('#brk'), left = Math.ceil(p?.brk ?? 0);
    bk.style.display = left > 0 ? 'flex' : 'none';
    if (left > 0) {
      const t = `${HE.smoke.brk} ${LTR(String(left))}`, b = bk.querySelector('b')!;
      if (b.textContent !== t) b.textContent = t;
      (bk.querySelector('.ring') as HTMLElement).style.setProperty('--k', String(Math.min(1, (p?.brk ?? 0) / TUNING.breakBuff[0])));
    }
    this.tickets(S);
    this.staff.update(S, me);
    this.tasks(S, p);
    this.renderRoom(S);
    if (this.tabletOpen) this.renderTablet(S);
    const sum = S.phase === 'summary';
    if (sum !== this.lastSummary) {
      this.lastSummary = sum;
      $('#summary').classList.toggle('show', sum);
      if (sum) this.renderSummary(S);
    }
  }

  private tasksSig = '';
  /** Side jobs: dirty tables, stains, frozen boxes thawing outside, low stock, fire. */
  private tasks(S: State, me?: Player) {
    const sv = S.save, T = HE.tasks, rows: [string, string][] = [];
    if (me?.penance) rows.push(['bad', HE.smoke.task(me.penance.left, me.penance.total)]);
    if (S.fire.on) rows.push(['bad', T.fire]);
    S.drops.forEach((d, i) => { if (d && (S.dropAge?.[i] ?? 0) > 1 && FROZEN.includes(d)) rows.push([(S.dropAge![i] ?? 0) > TUNING.thawWarn ? 'bad' : 'warn', T.thaw(SUPPLIES[d].he)]); });
    const tables = (S.tables ?? []).filter((t) => t.dirty).length, spills = (S.spills ?? []).length;
    if (tables) rows.push([tables >= 2 ? 'warn' : '', T.tables(tables)]);
    if (spills) rows.push([spills >= 2 ? 'warn' : '', T.spills(spills)]);
    const wcs = S.save.upgrades.includes('toilets') ? (S.toilets ?? []).filter((t) => t.mess.length > 0) : [];
    if (wcs.length) rows.push([wcs.some((t) => t.mess.length >= TOILET.gross) ? 'bad' : wcs.some((t) => t.mess.length >= TOILET.messy) ? 'warn' : '', T.toilets(wcs.length)]);
    if ((sv.trash ?? 0) >= TUNING.trashMax) rows.push(['bad', T.trash]); // (user s50)
    const boxes = S.drops.filter((d) => d && !FROZEN.includes(d)).length;
    if (boxes) rows.push(['', T.loose(boxes)]);
    // low stock: one row for what ran out, one for what's running low (a few names, then "and N more")
    const needed = new Set([...activeMenu(sv).flatMap(suppliesOf), 'bags']), out: string[] = [], low: string[] = [];
    for (const k of SUPPLY_KEYS) {
      const sp = SUPPLIES[k];
      if (!supplyOpen(k, sv) || CREW_SUPPLIES.includes(k) || !needed.has(k)) continue;
      const n = sv.stock[k] ?? 0;
      if (n === 0) out.push(sp.he); else if (n <= Math.max(2, Math.floor(sp.qty * 0.2))) low.push(sp.he);
    }
    const names = (l: string[]) => l.slice(0, 2).join(', ') + (l.length > 2 ? ` ${T.more(l.length - 2)}` : '');
    if (out.length) rows.push(['bad', T.out(names(out))]);
    if (low.length) rows.push(['warn', T.low(names(low))]);
    const sig = rows.map((r) => r.join(':')).join('|') + S.phase;
    if (sig === this.tasksSig) return;
    this.tasksSig = sig;
    const el = $('#tasks');
    el.style.display = S.phase === 'summary' ? 'none' : 'block';
    el.innerHTML = `<h4>${icon('checkmark')} ${T.title}</h4>` + (rows.length
      ? rows.slice(0, 7).map(([k, t]) => `<div class="task ${k}"><i></i><span>${esc(t)}</span></div>`).join('')
      : `<div class="task ok"><i></i><span>${T.none}</span></div>`);
  }

  private tickets(S: State) {
    const rail = $('#tickets'), prog = ticketProgress(S), seen = new Set<number>();
    // only the oldest few open orders get a ticket on screen; the rest wait behind a "+N" pill (the full list with the
    // recipes is the order board on the kitchen wall)
    const open = S.tickets.filter((t) => t.status === 'open');
    const shown = new Set(open.slice(0, TICKETS_SHOWN).map((t) => t.id));
    for (const tk of S.tickets) {
      let el = this.ticketEls.get(tk.id);
      if (!el && !shown.has(tk.id)) continue;
      seen.add(tk.id);
      if (!el) {
        const who = tk.staff ? S.players.find((q) => q.id === tk.staff)?.name ?? '' : '';
        el = h('div', `ticket${tk.staff ? ' staff' : ''}${tk.togo ? ' togo' : ''}`);
        const tag = tk.togo ? `<em class="go">${tk.togo === 'courier' ? HE.takeaway.tagCourier : HE.takeaway.tagBag}</em>` : '';
        el.innerHTML = `<h4><span>${tk.staff ? esc(who) : LTR(`#${tk.id}`)}${tag}</span><small>${LTR(String(tk.items.length))} ${HE.hud.itemsN}</small></h4><div class="pat"><i></i></div>` + ticketLines(tk).map((l) =>
          `<div class="it click" data-id="${l.id}" title="${HE.recipe.open}"><img src="${menuThumb(l.id)}"><span class="n">${lineMenu(l.id)?.he ?? ''}${modsText(l.id)}</span>${l.n > 1 ? `<b class="x" dir="ltr">×${l.n}</b>` : ''}<span class="ok"></span><i class="q"></i></div>`).join('');
        el.querySelectorAll<HTMLElement>('.it').forEach((e) => (e.onclick = () => { if (this.lastS) this.recipe.show(this.lastS, e.dataset.id); localStorage.setItem('cft-rhint', '1'); this.hintEl.remove(); }));
        rail.insertBefore(el, this.moreEl);
        this.ticketEls.set(tk.id, el);
      }
      el.classList.toggle('served', tk.status === 'served');
      el.classList.toggle('lost', tk.status === 'lost');
      const pr = prog[tk.id];
      if (pr) {
        const lines = ticketLines(tk, pr);
        el.querySelectorAll<HTMLElement>('.it').forEach((e, i) => {
          const l = lines[i];
          e.classList.toggle('ready', l.ready >= l.n);
          e.classList.toggle('part', l.ready > 0 && l.ready < l.n);
          const x = e.querySelector('.x');
          if (x) x.textContent = l.ready > 0 && l.ready < l.n ? `${l.ready}/${l.n}` : `×${l.n}`;
        });
      }
      const k = ticketPatience(S, tk);
      const bar = el.querySelector<HTMLElement>('.pat i')!;
      bar.style.width = `${k * 100}%`;
      bar.style.background = k > 0.5 ? 'var(--green)' : k > 0.25 ? 'var(--sun2)' : 'var(--red)';
    }
    for (const [id, el] of this.ticketEls) if (!seen.has(id)) { el.remove(); this.ticketEls.delete(id); }
    const more = open.length - shown.size;
    if (!this.moreEl.parentElement) rail.appendChild(this.moreEl);
    // until the first recipe is opened: a quiet line under the tickets saying they can be clicked
    if (!localStorage.getItem('cft-rhint')) {
      if (!this.hintEl.parentElement) { this.hintEl.innerHTML = HE.recipe.railHint; rail.appendChild(this.hintEl); }
      this.hintEl.classList.toggle('show', shown.size > 0);
    }
    this.moreEl.classList.toggle('show', more > 0);
    if (more > 0) this.moreEl.textContent = HE.hud.moreTickets(more);
  }
  private moreEl = h('div', 'ticketMore txt');
  private hintEl = h('div', 'ticketHint txt');

  private lastTab = '';
  private renderTablet(S: State) {
    const sv = S.save;
    const sig = `${this.tab}|${(sv.menuOff ?? []).join()}|${sv.money}|${sv.level}|${JSON.stringify(sv.stock)}|${sv.upgrades.join()}|${S.deliveries.length}|${S.drops.join()}|${(S.loose ?? []).length}|${sv.badges.length}|${S.phase}|${sv.shiftType}|${sv.reviews?.length}|${sv.rep}`;
    if (sig === this.lastTab) return;
    this.lastTab = sig;
    $('#wallet').textContent = String(sv.money);
    document.querySelectorAll<HTMLElement>('.screen nav button').forEach((b) => b.classList.toggle('on', b.dataset.tab === this.tab));
    const list = $('#tabList'), T = HE.tablet;
    list.innerHTML = '';
    const lockTag = (lvl: number) => `<span class="lockTag">${icon('locked')}${T.fromLevel(lvl)}</span>`;
    const eqName = (id?: string) => UPGRADES.find((u) => u.id === id)?.he ?? '';
    const eqTag = (id: string) => `<span class="lockTag eq">${icon('wrench')}${T.needsEq(eqName(id))}</span>`; // the machine isn't bought yet
    if (this.tab === 'stock') {
      // in groups by what they're for (user s34), a header with a picture over each
      // (user s48) only the products of the truck's dishes: the rest comes with the level cards
      for (const k of SUPPLY_GROUPS.map((g) => ({ ...g, items: g.items.filter((x) => supplyOpen(x, sv)) })).filter((g) => g.items.length).flatMap((g) => [g, ...g.items])) {
        if (typeof k !== 'string') {
          const low = k.items.filter((x) => supplyOpen(x, sv) && sv.stock[x] < SUPPLIES[x].qty * 0.35 && !CREW_SUPPLIES.includes(x)).length;
          list.appendChild(h('div', 'card wide grouphead', `<img src="${productThumb(k.icon)}" alt=""><b>${k.he}</b>${low ? `<span class="low">${T.lowIn(low)}</span>` : ''}`));
          continue;
        }
        const s = SUPPLIES[k], lvLock = s.level > sv.level, eq = !lvLock && !!s.needs && !sv.upgrades.includes(s.needs), lock = lvLock || eq, coming = S.deliveries.filter((d) => d.supply === k).length;
        const have = sv.stock[k], cap = capOf(S, k), frac = Math.min(1, have / (isFinite(cap) ? cap : s.qty * 1.5));
        const full = have + incoming(S, k) + s.qty > cap;
        const c = h('div', `card${lock ? ' locked' : ''}`, `<div class="pic"><img src="${productThumb(k)}" alt=""></div>${lvLock ? lockTag(s.level) : eq ? eqTag(s.needs!) : `<span class="qty" dir="ltr">×${s.qty}</span>`}
          <b>${s.he}</b><small>${lock ? '' : `${T.have}: ${isFinite(cap) ? LTR(`${have}/${cap}`) : have}${coming ? ` · 🚚 ${T.arriving} ${coming}` : ''}`}</small>
          <div class="bar"><i style="width:${frac * 100}%;background:${frac > 0.35 ? 'var(--teal)' : frac > 0.12 ? 'var(--sun2)' : 'var(--red)'}"></i></div>`);
        const b = h('button', 'btn go click', !lock && full ? T.full : `${T.buy} · ${coin}${s.price}`) as HTMLButtonElement;
        b.disabled = lock || full || sv.money < s.price;
        b.addEventListener('click', () => this.send({ a: 'buy', supply: k }));
        c.appendChild(b);
        list.appendChild(c);
      }
    } else if (this.tab === 'upgrades') {
      for (const u of UPGRADES) {
        if (u.speed || u.card) continue; // (the speed lines: one card each, below; the kitchen's equipment comes with the level cards)
        const own = sv.upgrades.includes(u.id), lock = u.level > sv.level, first = u.needs && !sv.upgrades.includes(u.needs) ? UPGRADES.find((x) => x.id === u.needs) : undefined;
        const c = h('div', `card${lock ? ' locked' : ''}`, `<div class="pic"><img src="${upgradeThumb(u.id)}"></div>
          ${lock ? lockTag(u.level) : own ? `<span class="ownTag">${icon('checkmark')}${T.owned}</span>` : ''}<b>${u.he}</b><small>${u.desc}</small>${first && !lock && !own ? `<small class="needs">${T.needsFirst(first.he)}</small>` : ''}`);
        const b = h('button', `btn ${own ? '' : 'sun'} click`, own ? `✓ ${T.owned}` : `${coin}${u.price}`) as HTMLButtonElement;
        b.disabled = own || lock || !!first || sv.money < u.price;
        b.addEventListener('click', () => this.send({ a: 'upgrade', id: u.id }));
        c.appendChild(b);
        list.appendChild(c);
      }
      // speed (user s42): one card per area, three tiers, the next one bought with one button; the last = the floor
      list.appendChild(h('div', 'card wide secHead', `<b>${T.speedHead}</b><small>${T.speedHelp}</small>`));
      const SPIC: Record<string, () => string> = { grill: () => upgradeThumb('fastgrill'), fryer: () => upgradeThumb('fryer2'), drinks: () => upgradeThumb('drinks'), softserve: () => upgradeThumb('softserve'), falafel: () => upgradeThumb('falafel'), spit: () => upgradeThumb('spit') };
      for (const l of SPEED_LINES) {
        const tier = [1, 2, 3].filter((t) => sv.upgrades.includes(speedId(l.area, t))).length, nxt = tier < 3 ? UPGRADES.find((u) => u.id === speedId(l.area, tier + 1))! : null;
        const eq = !!l.needs && !sv.upgrades.includes(l.needs), lock = !!nxt && nxt.level > sv.level;
        const pct = (t: number) => (t ? Math.round(SPEED_TIERS[t - 1] * 100) : 100);
        const c = h('div', `card speed${eq || (lock && !tier) ? ' locked' : ''}`, `<div class="pic"><img src="${SPIC[l.area]()}"></div>${eq ? eqTag(l.needs!) : lock ? lockTag(nxt!.level) : ''}
          <b>${l.he}</b><div class="tiers">${[1, 2, 3].map((t) => `<i class="${t <= tier ? 'on' : ''}"></i>`).join('')}</div>
          <small>${T.speedNow(pct(tier))}${nxt ? ` · ${T.speedNext(pct(tier + 1))}` : ''}</small>`);
        const b = h('button', `btn ${nxt ? 'sun' : ''} click`, nxt ? `${coin}${nxt.price}` : `✓ ${T.speedMax}`) as HTMLButtonElement;
        b.disabled = !nxt || eq || lock || sv.money < nxt.price;
        if (nxt) b.addEventListener('click', () => this.send({ a: 'upgrade', id: nxt.id }));
        c.appendChild(b);
        list.appendChild(c);
      }
    } else if (this.tab === 'menu') {
      // the shift's menu: which of the truck's dishes customers can order; (user s48) every dish of the truck is on the menu (no limit); one can be taken off for a shift, in prep. The
      // dishes still to come are shown after them, with the level their card comes from.
      const prep = S.phase === 'prep', on = activeMenu(sv), mine = MENU.filter((m) => dishOpen(m, sv)), mains = on.filter((x) => isMainDish(x.id)).length;
      list.appendChild(h('div', 'card wide menuHead', `<div><b>${T.menuCount(on.length, mine.length)}</b><small>${T.menuHelp} ${T.menuCard}</small></div>`));
      const later = MENU.filter((m) => shownDish(m) && !mine.includes(m)).map((m) => ({ m, lv: CARDS.find((c) => c.dishes?.includes(m.id))?.level ?? m.level })).sort((a, b) => a.lv - b.lv);
      for (const [i, m] of [...mine, ...later.map((x) => x.m)].entries()) {
        const lock = i >= mine.length, isOn = !lock && on.includes(m), lastMain = isOn && isMainDish(m.id) && mains <= 1;
        if (i === mine.length && later.length) list.appendChild(h('div', 'card wide secHead', `<b>${T.cardHead}</b><small>${T.cardHelp}</small>`));
        const c = h('div', `card dish${lock ? ' locked' : isOn ? ' on' : ' off'}`, `<div class="pic"><img src="${menuThumb(m.id)}"></div>${lock ? `<span class="lockTag card">${icon('star')}${T.cardTag(later[i - mine.length].lv)}</span>` : `<span class="qty">$${m.price}</span><span class="${isOn ? 'ownTag' : 'offTag'}">${isOn ? `${icon('checkmark')}${T.onMenu}` : T.offMenu}</span>`}
          <b>${m.he}</b><small>${m.layers ? T.recipe : m.flavor ? FLAVORS[m.flavor].he : ''}</small>
          ${m.layers ? `<div class="recipe">${(m.kind === 'pita' ? ['pita' as const, ...m.layers] : ['bun' as const, ...m.layers, 'bun' as const]).map((l) => `<img title="${HE.layers[l]}" src="${layerThumb(l)}">`).join('')}</div>` : ''}`);
        if (!lock) {
          const b = h('button', `btn ${isOn ? '' : 'sun'} click`, isOn ? (lastMain ? T.lastMain : T.removeMenu) : T.addMenu) as HTMLButtonElement;
          b.disabled = !prep || lastMain;
          b.addEventListener('click', () => this.send({ a: 'menu', id: m.id, on: !isOn }));
          c.appendChild(b);
        }
        list.appendChild(c);
      }
    } else if (this.tab === 'shift') {
      const prep = S.phase === 'prep';
      if (!prep) list.appendChild(h('div', 'card wide note', `<small>${T.onlyPrep}</small>`));
      for (const id of Object.keys(SHIFTS) as ShiftType[]) {
        const sh = SHIFTS[id], lock = sh.level > sv.level, on = (sv.shiftType ?? 'evening') === id, [name, desc] = T.shiftNames[id];
        const c = h('div', `card shiftCard ${id}${lock ? ' locked' : ''}${on ? ' on' : ''}`, `<div class="pic sky"><span class="orb"></span><b class="hrs">${String(sh.start % 24).padStart(2, '0')}:00</b></div>
          ${lock ? lockTag(sh.level) : ''}<b>${name}</b><small>${desc}</small>`);
        const b = h('button', `btn ${on ? '' : 'sun'} click`, on ? `✓ ${T.chosen}` : T.choose) as HTMLButtonElement;
        b.disabled = on || lock || !prep;
        b.addEventListener('click', () => this.send({ a: 'shift', type: id }));
        c.appendChild(b);
        list.appendChild(c);
      }
    } else if (this.tab === 'reviews') {
      const all = [...(sv.reviews ?? [])].reverse();
      list.appendChild(h('div', 'card wide rating', `<div class="big">${sv.rep.toFixed(1)}</div><div><div class="stars">${stars(sv.rep)}</div>
        <b>${T.rating}</b><small>${T.ratingHelp}</small><span class="chip">${T.xpSpeed(TUNING.xpRatingMul(sv.rep))}</span></div>`));
      if (!all.length) list.appendChild(h('div', 'card wide note', `<small>${T.noReviews}</small>`));
      for (const r of all) list.appendChild(h('div', `card review${r.stars <= 1.5 ? ' bad' : r.stars >= 4.5 ? ' good' : ''}`, `<div class="who"><span class="av">${esc(r.name[0])}</span><b>${esc(r.name)}</b><small>${HE.hud.day} ${r.day}</small></div>
        <div class="stars">${stars(r.stars)}</div><p>“${esc(r.text)}”</p>`));
    } else {
      for (const id of BADGES) {
        const b = HE.badges[id], own = sv.badges.includes(id);
        list.appendChild(h('div', `card${own ? '' : ' locked'}`, `<div class="pic"><span class="medal${own ? '' : ' off'}">${badgeFace(id)}</span></div>${own ? '' : `<span class="lockTag">${icon('locked')}${T.notYet}</span>`}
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
      + `<div class="total"><span>${S2.profit}</span><span style="color:${profit >= 0 ? '#1f9a4c' : '#d23b2b'}">$${profit}</span></div>`
      + rankSummary(S)
      + staffSummary(S)
      + saidToday(S);
  }
}

/** What sits in the middle of a badge's medal: the thing it is about (3D picture) or a big number. */
function badgeFace(id: string): string {
  const img = (src: string) => `<img src="${src}" alt="">`;
  switch (id) {
    case 'debut': return img(menuThumb('classic'));
    case 'firefighter': return img(itemThumb({ t: 'extinguisher' }));
    case 'sniper': return img(itemThumb({ t: 'rifle' }));
    case 'slap': return img(itemThumb({ t: 'throw', what: 'flipflop', n: 1 }));
    case 'perfect': return `<b>★</b>`;
    case 'hundred': return `<b dir="ltr">100</b>`;
    case 'lvl10': return `<b dir="ltr">10</b>`;
    case 'lvl20': return `<b dir="ltr">20</b>`;
  }
  return icon('medal1');
}

/** "W A S D" → key pictures (Kenney input prompts); anything else stays text. */
/** Key / mouse pictures for a help row: ' + ' = both, ' / ' = either. */
function keyImgs(k: string): string {
  if (k.includes(' + ')) return k.split(' + ').map(keyImgs).join('<i class="kop">+</i>');
  if (k.includes(' / ')) return k.split(' / ').map(keyImgs).join('<i class="kop">/</i>');
  const img = (n: string, alt: string) => `<img src="./assets/icons/${n}.png" alt="${alt}">`;
  if (k.startsWith('קליק')) return img(k.includes('שמאלי') ? 'mouse_left' : 'mouse_right', k);
  if (k === 'עכבר') return img('mouse', k);
  if (k === 'גלגלת') return img('mouse_scroll', k);
  // keyboard keys = CSS keycaps (the key pictures' padding made wide keys like Shift tiny)
  return k.split(' ').map((p) => `<kbd class="kc${p.length > 1 ? ' wide' : ''}${p === 'Space' ? ' space' : ''}">${p}</kbd>`).join('');
}

/** Help section icons, drawn (UI rule: no font glyphs in circles). */
const HELP_ICONS: Record<string, string> = {
  move: '<svg viewBox="0 0 24 24"><path d="M12 3v18M3 12h18M9 6l3-3 3 3M9 18l3 3 3-3M6 9l-3 3 3 3M18 9l3 3-3 3"/></svg>',
  hand: '<svg viewBox="0 0 24 24"><path d="M4 20l7.8-7.8" stroke-width="3.2"/><g transform="rotate(45 15 9)"><rect x="11.5" y="4.5" width="7" height="9" rx="1.6"/><path d="M14 7.2v3.6M16 7.2v3.6"/></g></svg>',
  mouse: '<svg viewBox="0 0 24 24"><rect x="6.5" y="3" width="11" height="18" rx="5.5"/><path d="M12 6.5v3.5M6.5 11h11"/></svg>',
  bolt: '<svg viewBox="0 0 24 24"><path d="M13.5 2 4.5 13.5h6.5L10 22l9.5-12h-7z" fill="currentColor" stroke="none"/></svg>',
};

/** The summary's ranking: each chef's points (shift + meal), best first, with the thing they did most. */
function rankSummary(S: State) {
  const R = S.result;
  if (!R?.rows.length) return '';
  const rows = R.rows.map((r) => `<div class="${r.place <= 3 ? `m${r.place}` : ''}"><span><i class="rk">${r.place}</i>${esc(r.n)}<small>${HE.podium.split(r.sp, r.mp)}${bestThing(r) ? ` · ${bestThing(r)}` : ''}</small></span><span><b dir="ltr">${r.pts}</b> ${HE.score.pts}</span></div>`).join('');
  return `<div class="ranksum"><h4>${HE.podium.title}</h4>${rows}</div>`;
}

/** The summary's staff-meal block: everybody's coins this meal (the cook's dishes / tips / fines). */
function staffSummary(S: State) {
  const sf = S.staff;
  if (!sf) return '';
  const rows = S.players.map((p) => {
    const lg = sf.log[p.id], cook = p.id === sf.cook;
    const sub = cook && lg ? `<small>${HE.staff.cook} · ${HE.staff.sumCook(lg.dishes, lg.tips, lg.fines)}</small>` : '';
    return `<div><span>${esc(p.name)}${sub}</span><span><b dir="ltr">+${sf.coins[p.id] ?? 0}</b>${coinIco}</span></div>`;
  }).join('');
  const aw = (sf.awards ?? []).map((a) => `<span class="aw">${trophy(AWARD_COL[a.stat] ?? '#ffd23f')}<b>${esc(HE.staff.award[a.stat] ?? '')}</b><small>${esc(S.players.find((p) => p.id === a.pid)?.name ?? '')}</small></span>`).join('');
  return `<div class="staffsum"><h4>${HE.staff.sumTitle}</h4>${rows}${aw ? `<div class="awrow">${aw}</div>` : ''}</div>`;
}

/** The summary's "what they said": today's latest reviews. */
function saidToday(S: State) {
  const today = (S.save.reviews ?? []).filter((r) => r.day === S.save.day).slice(-3).reverse();
  if (!today.length) return '';
  return `<div class="said"><h4>${HE.summary.said}</h4>${today.map((r) => `<div class="rv"><span class="st">${stars(r.stars)}</span><span>“${esc(r.text)}” — ${esc(r.name)}</span></div>`).join('')}</div>`;
}
