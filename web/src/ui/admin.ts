// Admin panel (owner + admins they add): play test (jumps, events now, own chef, game speed), money, level, stock,
// upgrades, rating, day / clock, customer behaviour, cooking speed, free buying, no fires, and the admins list. "Back to normal" undoes every change at once.
import { SUPPLIES, SUPPLY_GROUPS, supplyOpen } from '../data/menu';
import { HE, LTR } from '../data/strings';
import { TUNING } from '../data/tuning';
import { ADMIN_DEFAULT, eventOk, jumpOk, type AdminEvent, type AdminJump, type AdminMe, type AdminMods, type AdminOp } from '../sim/admin';
import { shiftOf } from '../sim/sim';
import type { State } from '../sim/types';
import type { Supply } from '../data/menu';
import { menuThumb, productThumb, upgradeThumb } from '../view/thumbs';
import { CARDS, cardOwned } from '../data/cards';

export interface AdminHooks {
  owner: boolean;
  me: string;
  apply: (op: AdminOp) => void;
  revert: () => void;
  changed: () => boolean;
  state: () => State;
  list: () => Promise<string[]>;
  add: (email: string) => Promise<void>;
  remove: (email: string) => Promise<void>;
}

const A = HE.admin, P = A.pt;
const btns = (attr: string, list: [string, string, string?][]) => list.map(([v, t, c]) => `<button class="btn ${c ?? ''}" data-${attr}="${v}">${t}</button>`).join('');
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const seg = (key: keyof AdminMods, vals: [number, string][]) =>
  `<div class="seg" data-mod="${key}">${vals.map(([v, t]) => `<button data-v="${v}"><span dir="ltr">${t}</span></button>`).join('')}</div>`;

export class AdminPanel {
  el: HTMLElement;
  open = false;
  private cat = 0;
  constructor(private k: AdminHooks, onClose: () => void) {
    const el = (this.el = document.createElement('div'));
    el.className = 'overlay';
    el.id = 'adminP';
    el.innerHTML = `<div class="admincard glass">
      <header><h2><i class="ico" style="--i:url(${new URL('./assets/icons/wrench.png', document.baseURI).href})"></i>${A.title}</h2><button class="btn ghost round" data-x>✕</button></header>
      <p class="anote">${A.note}</p>
      <button class="btn coral big" id="aRevert">↺ ${A.revert}</button>
      <div class="agrid">
        <section class="wide pt"><h4>${P.title}</h4><small>${P.note}</small>
          <div class="amod"><span>${P.jumpH}</span><div class="arow">${btns('jump', [['staff', P.toStaff, 'go'], ['outro', P.toOutro], ['podium', P.toPodium, 'sun'], ['summary', P.toSummary]])}</div></div>
          <div class="amod"><span>${P.eventH}</span><div class="arow">${btns('ev', [['ars', P.ars], ['courier', P.courier], ['gull', P.gull], ['pee', P.pee], ['poo', P.poo], ['fire', P.fire, 'coral'], ['mess', P.mess]])}</div></div>
          <div class="amod"><span>${P.meH}</span><div class="arow">${btns('me', [['high', P.high], ['caf', P.caf], ['pocket', P.pocket], ['clean', P.clean, 'ghost']])}</div></div>
          <div class="amod"><span>${P.speedH}</span>${seg('speed', [[1, '×1'], [2, '×2'], [4, '×4'], [8, '×8']])}</div></section>
        <section><h4>${A.money}</h4><div class="arow">${[100, 1000, 10000].map((n) => `<button class="btn sun" data-money="${n}" dir="ltr">+${n.toLocaleString('en')}</button>`).join('')}<button class="btn" data-money="0">0</button></div></section>
        <section><h4>${A.level} <b id="aLvlV"></b></h4><input type="range" id="aLvl" min="1" max="${TUNING.maxLevel}" step="1" dir="ltr"></section>
        <section><h4>${A.rating} <b id="aRepV"></b></h4><input type="range" id="aRep" min="0" max="5" step="0.5" dir="ltr"></section>
        <section><h4>${A.day} <b id="aDayV"></b></h4><div class="arow"><button class="btn" data-day="-1">−</button><button class="btn" data-day="1">+</button></div></section>
        <section class="wide astock"><div class="ahead"><h4>${A.stock}</h4><button class="btn go" id="aFill">${A.fillAll}</button></div>
          <div class="acats">${SUPPLY_GROUPS.map((g, i) => `<button data-cat="${i}"><img src="${productThumb(g.icon)}" alt=""><span>${g.he}</span></button>`).join('')}</div>
          <div class="atiles" id="aTiles"></div></section>
        <section class="wide"><h4>${A.upgrades}</h4><div class="arow"><button class="btn sun" id="aUpAll">${A.allUpgrades}</button><button class="btn ghost" id="aUpNone">${A.noUpgrades}</button></div></section>
        <section class="wide acards"><div class="ahead"><h4>${A.cards}</h4><button class="btn go" id="aRound">${A.cardRound}</button></div><small>${A.cardsNote}</small>
          <div class="atiles" id="aCards"></div></section>
        <section class="wide"><h4>${A.clock}</h4><div class="arow"><button class="btn go" id="aOpen">${A.openNow}</button><button class="btn" id="aClose">${A.closeNow}</button>
          <input type="range" id="aHour" step="0.25" dir="ltr"><b id="aHourV" dir="ltr"></b></div></section>
        <section class="wide"><h4>${A.customers}</h4>
          <div class="amod"><span>${A.spawnK}</span>${seg('spawnK', [[0.5, '×0.5'], [1, '×1'], [2, '×2'], [4, '×4']])}</div>
          <div class="amod"><span>${A.patienceK}</span>${seg('patienceK', [[0.5, '×0.5'], [1, '×1'], [2, '×2'], [0, '∞']])}</div>
          <div class="amod"><span>${A.cookK}</span>${seg('cookK', [[0.5, '×0.5'], [1, '×1'], [2, '×2'], [4, '×4']])}</div>
          <div class="arow"><button class="btn sun" id="aSpawn">${A.spawnNow}</button><button class="btn ghost" id="aClear">${A.clear}</button>
            <label class="tog"><input type="checkbox" data-flag="freeBuy">${A.freeBuy}</label><label class="tog"><input type="checkbox" data-flag="noFire">${A.noFire}</label></div></section>
        <section class="wide"><h4>${A.admins}</h4><small>${A.adminsNote}</small><div id="aList" class="alist"></div>
          <div class="arow"><input class="field" id="aEmail" placeholder="${A.emailPh}" dir="ltr"><button class="btn go" id="aAdd">${A.addAdmin}</button></div><div class="aerr" id="aErr"></div></section>
      </div></div>`;
    document.getElementById('ui')!.appendChild(el);
    const q = <T extends HTMLElement = HTMLElement>(s: string) => el.querySelector(s) as T;
    const go = (op: AdminOp) => { k.apply(op); this.render(); };
    q('[data-x]').onclick = () => { this.close(); onClose(); };
    q('#aRevert').onclick = () => { k.revert(); this.render(); };
    el.querySelectorAll<HTMLElement>('[data-money]').forEach((b) => (b.onclick = () => go(+b.dataset.money! ? { op: 'money', add: +b.dataset.money! } : { op: 'money', set: 0 })));
    el.querySelectorAll<HTMLElement>('[data-day]').forEach((b) => (b.onclick = () => go({ op: 'day', day: k.state().save.day + +b.dataset.day! })));
    q<HTMLInputElement>('#aLvl').onchange = (e) => go({ op: 'level', level: +(e.target as HTMLInputElement).value });
    q<HTMLInputElement>('#aRep').onchange = (e) => go({ op: 'rating', rep: +(e.target as HTMLInputElement).value });
    q<HTMLInputElement>('#aHour').onchange = (e) => go({ op: 'hour', hour: +(e.target as HTMLInputElement).value });
    q('#aFill').onclick = () => go({ op: 'stock' });
    q('#aUpAll').onclick = () => go({ op: 'upgrades', all: true });
    q('#aUpNone').onclick = () => go({ op: 'upgrades', all: false });
    // level cards (user s48): a round of 3 now, or any card given straight
    q('#aRound').onclick = () => { k.apply({ op: 'cardRound' }); this.close(); onClose(); };
    q('#aCards').addEventListener('click', (e) => { const t = (e.target as HTMLElement).closest<HTMLElement>('[data-card]'); if (t && !t.classList.contains('owned')) go({ op: 'card', id: t.dataset.card! }); });
    q('#aOpen').onclick = () => go({ op: 'open' });
    q('#aClose').onclick = () => go({ op: 'close' });
    q('#aSpawn').onclick = () => go({ op: 'spawn', n: 3 });
    q('#aClear').onclick = () => go({ op: 'clearCustomers' });
    // a jump changes the whole scene: the panel closes so the game runs on from there
    el.querySelectorAll<HTMLElement>('[data-jump]').forEach((b) => (b.onclick = () => { k.apply({ op: 'jump', to: b.dataset.jump as AdminJump }); this.close(); onClose(); }));
    el.querySelectorAll<HTMLElement>('[data-ev]').forEach((b) => (b.onclick = () => go({ op: 'event', what: b.dataset.ev as AdminEvent })));
    el.querySelectorAll<HTMLElement>('[data-me]').forEach((b) => (b.onclick = () => go({ op: 'me', what: b.dataset.me as AdminMe })));
    el.querySelectorAll<HTMLElement>('.seg[data-mod]').forEach((s) => s.querySelectorAll<HTMLElement>('button').forEach((b) => (b.onclick = () => go({ op: 'mods', mods: { [s.dataset.mod!]: +b.dataset.v! } }))));
    el.querySelectorAll<HTMLInputElement>('[data-flag]').forEach((c) => (c.onchange = () => go({ op: 'mods', mods: { [c.dataset.flag!]: c.checked } })));
    // stock: one group at a time (tabs), a big tile per supply: picture, name, how many there are, +a box
    el.querySelectorAll<HTMLElement>('[data-cat]').forEach((b) => (b.onclick = () => { this.cat = +b.dataset.cat!; this.render(); }));
    q('#aTiles').addEventListener('click', (e) => {
      const t = (e.target as HTMLElement).closest<HTMLElement>('[data-s]');
      if (!t) return;
      go({ op: 'stock', supply: t.dataset.s as Supply });
      const n = q(`[data-s="${t.dataset.s}"]`); n?.classList.add('bump');
    });
    q('#aAdd').onclick = async () => {
      const e = q<HTMLInputElement>('#aEmail').value.trim().toLowerCase();
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e)) return;
      try { await k.add(e); q<HTMLInputElement>('#aEmail').value = ''; this.loadList(); } catch { q('#aErr').textContent = A.failed; }
    };
  }

  private async loadList() {
    const box = this.el.querySelector('#aList') as HTMLElement, err = this.el.querySelector('#aErr') as HTMLElement;
    err.textContent = '';
    let list: string[] = [];
    try { list = await this.k.list(); } catch { err.textContent = A.failed; }
    const rows = [...(this.k.owner ? [`<div class="arowi"><span dir="ltr">${esc(this.k.me)}</span><span class="pill">${A.owner}</span></div>`] : [])];
    box.innerHTML = rows.join('') + list.filter((e) => e !== this.k.me || !this.k.owner).map((e) => `<div class="arowi"><span dir="ltr">${esc(e)}</span><button class="btn ghost" data-rm="${esc(e)}">${A.remove}</button></div>`).join('');
    box.querySelectorAll<HTMLElement>('[data-rm]').forEach((b) => (b.onclick = async () => {
      try { await this.k.remove(b.dataset.rm!); this.loadList(); } catch { err.textContent = A.failed; }
    }));
  }

  render() {
    const S = this.k.state(), sv = S.save, el = this.el, mods = { ...ADMIN_DEFAULT, ...S.admin };
    const set = (id: string, v: string | number) => { (el.querySelector(id) as HTMLInputElement).value = String(v); };
    const txt = (id: string, v: string) => { (el.querySelector(id) as HTMLElement).textContent = v; };
    set('#aLvl', sv.level); txt('#aLvlV', String(sv.level));
    set('#aRep', sv.rep); txt('#aRepV', `★${sv.rep.toFixed(1)}`);
    txt('#aDayV', String(sv.day));
    const open = S.phase === 'open' || S.phase === 'closing', h = el.querySelector('#aHour') as HTMLInputElement;
    const sh = shiftOf(S); h.disabled = !open; h.min = String(sh.start); h.max = String(sh.end - 0.25); set('#aHour', S.hour);
    const hh = Math.floor(S.hour) % 24, mm = Math.floor((S.hour % 1) * 60);
    txt('#aHourV', `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`);
    (el.querySelector('#aOpen') as HTMLButtonElement).disabled = S.phase !== 'prep';
    (el.querySelector('#aClose') as HTMLButtonElement).disabled = S.phase !== 'open';
    (el.querySelector('#aSpawn') as HTMLButtonElement).disabled = S.phase !== 'open';
    const cards = CARDS.map((c) => { const own = cardOwned(c, sv); return `<button class="atile${own ? ' owned' : ''}" data-card="${c.id}"><img src="${c.dishes?.length ? menuThumb(c.dishes[0]) : upgradeThumb(c.ups?.[0] ?? '')}" alt=""><b>${HE.cards.name[c.id] ?? c.id}</b><small>${own ? A.cardOwned : A.cardLvl(c.level)}</small></button>`; }).join('');
    const ac = el.querySelector('#aCards') as HTMLElement; if (ac.dataset.sig !== cards) { ac.dataset.sig = cards; ac.innerHTML = cards; }
    el.querySelectorAll<HTMLElement>('.seg[data-mod]').forEach((s) => s.querySelectorAll<HTMLElement>('button').forEach((b) => b.classList.toggle('on', +b.dataset.v! === mods[s.dataset.mod as keyof AdminMods])));
    el.querySelectorAll<HTMLButtonElement>('[data-jump]').forEach((b) => { b.disabled = !jumpOk(S, b.dataset.jump as AdminJump); });
    el.querySelectorAll<HTMLButtonElement>('[data-ev]').forEach((b) => { b.disabled = !eventOk(S, b.dataset.ev as AdminEvent); });
    el.querySelectorAll<HTMLInputElement>('[data-flag]').forEach((c) => { c.checked = !!mods[c.dataset.flag as 'freeBuy' | 'noFire']; });
    el.querySelectorAll<HTMLElement>('[data-cat]').forEach((b) => b.classList.toggle('on', +b.dataset.cat! === this.cat));
    (el.querySelector('#aTiles') as HTMLElement).innerHTML = SUPPLY_GROUPS[this.cat].items.map((k) => `<button class="atile${!supplyOpen(k, sv) ? ' later' : ''}" data-s="${k}">
      <span class="plus" dir="ltr">+${SUPPLIES[k].qty}</span><img src="${productThumb(k)}" alt=""><b>${SUPPLIES[k].he}</b><small>${A.have}: ${LTR(String(sv.stock[k] ?? 0))}</small></button>`).join('');
    const ch = this.k.changed();
    (el.querySelector('#aRevert') as HTMLButtonElement).disabled = !ch;
    el.querySelector('.admincard')!.classList.toggle('changed', ch);
  }

  show() { this.open = true; this.el.classList.add('show'); this.render(); this.loadList(); }
  close() { this.open = false; this.el.classList.remove('show'); }
}
