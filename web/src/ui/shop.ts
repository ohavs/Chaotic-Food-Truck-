// The tablet's shop (user s51: "add a search", "no buying on a click, a shopping cart for everything"): the products
// and the upgrades as cards that only go into the cart, the cart beside them (quantities, the total against what's in
// the till, one order button), a search over both, and one button that puts everything that ran out / is low in it.
// The order itself is one action, checked again by the sim (sim.ts checkout): all of it or nothing.
import { CREW_SUPPLIES, SPEED_LINES, SPEED_TIERS, SUPPLIES, SUPPLY_GROUPS, SUPPLY_KEYS, UPGRADES, speedId, suppliesOf, supplyOpen, type Supply } from '../data/menu';
import { HE, LTR } from '../data/strings';
import { activeMenu, boxN, canUpgrade, capOf, cartCost, cartRoom } from '../sim/sim';
import type { Action, Item, State } from '../sim/types';
import { productThumb, upgradeThumb } from '../view/thumbs';

const h = (tag: string, cls = '', html = '') => { const e = document.createElement(tag); if (cls) e.className = cls; if (html) e.innerHTML = html; return e; };
const coin = '<span class="coin">$</span>';
const abs = (p: string) => new URL(p, document.baseURI).href;
const icon = (name: string) => `<i class="ico" style="--i:url(${abs(`./assets/icons/${name}.png`)})"></i>`;
/** Drawn icons (UI rule: no font glyphs). */
const CART = '<svg viewBox="0 0 24 24" class="dico" aria-hidden="true"><path d="M2.5 4h2.6l2.3 10.4a1.6 1.6 0 0 0 1.6 1.3h8.3a1.6 1.6 0 0 0 1.6-1.2L20.8 7.6H6"/><circle cx="9.6" cy="19.6" r="1.5"/><circle cx="16.8" cy="19.6" r="1.5"/></svg>';
const LENS = '<svg viewBox="0 0 24 24" class="dico" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6"/><path d="M15 15l5.2 5.2"/></svg>';
const TICK = '<svg viewBox="0 0 24 24" class="dico" aria-hidden="true"><path d="M5 12.8l4.6 4.6L19.2 7"/></svg>';
const PLUS = '<i class="pm plus"></i>', MINUS = '<i class="pm minus"></i>';

/** What the kitchen is short of: out / running low (only what the shift's dishes use, and the takeaway bags). */
export function stockNeeds(S: State): { out: Supply[]; low: Supply[] } {
  const sv = S.save, needed = new Set([...activeMenu(sv).flatMap(suppliesOf), 'bags']), out: Supply[] = [], low: Supply[] = [];
  for (const k of SUPPLY_KEYS) {
    if (!supplyOpen(k, sv) || CREW_SUPPLIES.includes(k) || !needed.has(k)) continue;
    const n = sv.stock[k] ?? 0;
    if (n === 0) out.push(k); else if (n <= Math.max(2, Math.floor(SUPPLIES[k].qty * 0.2))) low.push(k);
  }
  return { out, low };
}
/** Where more of it already is: in the truck (a carton in the hands / put down), in a cabinet, at the back door, on its
 *  way, or nowhere (order it). */
export function whereMore(S: State, k: Supply): 'kitchen' | 'cab' | 'door' | 'way' | 'none' {
  const box = (it: Item | null | undefined) => it?.t === 'box' && it.supply === k && boxN(it) > 0;
  if (S.players.some((p) => box(p.held)) || (S.loose ?? []).some((l) => box(l.item))) return 'kitchen';
  if (Object.values(S.save.cabs ?? {}).some((c) => c.some((q) => q?.some(box)))) return 'cab';
  if (S.drops.includes(k)) return 'door';
  return S.deliveries.some((d) => d.supply === k) ? 'way' : 'none';
}
const plain = (s: string) => s.replace(/["'׳״\-()]/g, '').toLowerCase();

export class Shop {
  items: Partial<Record<Supply, number>> = {};
  ups: string[] = [];
  q = '';
  private sent = -1e5; // when the last order left (a short "on its way" in the cart)
  private input: HTMLInputElement;
  private cart: HTMLElement;
  constructor(private screen: HTMLElement, private send: (a: Action) => void, private changed: () => void) {
    const T = HE.tablet;
    const box = h('label', 'tsearch', `${LENS}<input type="search" placeholder="${T.search}" autocomplete="off" spellcheck="false">`);
    screen.querySelector('header .wallet')!.before(box);
    this.input = box.querySelector('input')!;
    this.input.addEventListener('input', () => { this.q = this.input.value.trim(); changed(); });
    this.cart = h('aside', 'cart');
    screen.appendChild(this.cart);
  }
  clearSearch() { this.q = ''; this.input.value = ''; }
  get count() { return (Object.values(this.items) as number[]).reduce((a, n) => a + n, 0) + this.ups.length; }
  /** Everything the drawing depends on besides the state. */
  get sig() { return `${this.q}|${JSON.stringify(this.items)}|${this.ups.join()}|${performance.now() - this.sent < 4000}`; }

  private set(k: Supply, n: number) { if (n > 0) this.items[k] = n; else delete this.items[k]; this.changed(); }
  private toggle(id: string) {
    if (this.ups.includes(id)) { // what needs it goes out with it
      this.ups = this.ups.filter((u) => u !== id);
      for (let again = true; again;) { again = false; for (const u of [...this.ups]) { const need = UPGRADES.find((x) => x.id === u)?.needs; if (need === id || (need && !this.ups.includes(need) && !this.have.includes(need))) { this.ups = this.ups.filter((x) => x !== u); again = true; } } }
    } else this.ups.push(id);
    this.changed();
  }
  private have: string[] = []; // the truck's upgrades (at the last render)
  /** Keeps the cart possible: no more cartons than there's room for, nothing already bought. */
  private tidy(S: State) {
    this.have = S.save.upgrades;
    for (const k of Object.keys(this.items) as Supply[]) { const m = supplyOpen(k, S.save) ? cartRoom(S, k) : 0; if (m <= 0) delete this.items[k]; else if (this.items[k]! > m) this.items[k] = m; }
    this.ups = this.ups.filter((u) => canUpgrade(S, u, this.ups));
  }

  /** The cards (a tab's, or what the search finds in both). */
  render(S: State, tab: 'stock' | 'upgrades', list: HTMLElement) {
    this.tidy(S);
    if (this.q) this.results(S, list);
    else if (tab === 'stock') this.stock(S, list);
    else this.upgrades(S, list);
  }
  private results(S: State, list: HTMLElement) {
    const T = HE.tablet, q = plain(this.q), hit = (...a: string[]) => a.some((s) => plain(s).includes(q));
    const sup = SUPPLY_GROUPS.flatMap((g) => (hit(g.he) ? g.items : g.items.filter((k) => hit(SUPPLIES[k].he, HE.packs[k] ?? '')))).filter((k) => supplyOpen(k, S.save) || hit(SUPPLIES[k].he));
    const ups = UPGRADES.filter((u) => !u.speed && !u.card && hit(u.he, u.desc)), lines = SPEED_LINES.filter((l) => hit(l.he, T.speedHead));
    if (sup.length) { list.appendChild(h('div', 'card wide secHead', `<b>${T.stock}</b>`)); for (const k of sup) list.appendChild(this.product(S, k)); }
    if (ups.length || lines.length) { list.appendChild(h('div', 'card wide secHead', `<b>${T.upgrades}</b>`)); for (const u of ups) list.appendChild(this.upgrade(S, u)); for (const l of lines) list.appendChild(this.speed(S, l)); }
    if (!sup.length && !ups.length && !lines.length) {
      const e = h('div', 'card wide note', '<b></b>'); e.firstElementChild!.textContent = T.noResults(this.q); list.appendChild(e);
    }
  }
  private stock(S: State, list: HTMLElement) {
    // in groups by what they're for (user s34); (user s48) only the products of the truck's dishes
    const T = HE.tablet, sv = S.save;
    for (const g of SUPPLY_GROUPS) {
      const items = g.items.filter((x) => supplyOpen(x, sv));
      if (!items.length) continue;
      const low = items.filter((x) => (sv.stock[x] ?? 0) < SUPPLIES[x].qty * 0.35 && !CREW_SUPPLIES.includes(x)).length;
      list.appendChild(h('div', 'card wide grouphead', `<img src="${productThumb(g.icon)}" alt=""><b>${g.he}</b>${low ? `<span class="low">${T.lowIn(low)}</span>` : ''}`));
      for (const k of items) list.appendChild(this.product(S, k));
    }
  }
  private upgrades(S: State, list: HTMLElement) {
    const T = HE.tablet;
    for (const u of UPGRADES) if (!u.speed && !u.card) list.appendChild(this.upgrade(S, u)); // (the kitchen's equipment comes with the level cards)
    // speed (user s42): one card per area, three tiers; the last = the floor
    list.appendChild(h('div', 'card wide secHead', `<b>${T.speedHead}</b><small>${T.speedHelp}</small>`));
    for (const l of SPEED_LINES) list.appendChild(this.speed(S, l));
  }

  private product(S: State, k: Supply): HTMLElement {
    const T = HE.tablet, sv = S.save, s = SUPPLIES[k], lock = !supplyOpen(k, sv), have = sv.stock[k] ?? 0, cap = capOf(S, k), frac = Math.min(1, have / (isFinite(cap) ? cap : s.qty * 1.5));
    const n = this.items[k] ?? 0, room = lock ? 0 : cartRoom(S, k), coming = S.deliveries.filter((d) => d.supply === k).length;
    const c = h('div', `card prod${lock ? ' locked' : ''}${n ? ' inCart' : ''}`, `<div class="pic"><img src="${productThumb(k)}" alt=""></div>${lock ? `<span class="lockTag card">${icon('star')}${T.cardHead}</span>` : ''}
      <div class="nm"><b>${s.he}</b>${lock ? '' : `<span class="qty" dir="ltr">×${s.qty}</span>`}</div><small>${lock ? '' : `${T.have}: ${isFinite(cap) ? LTR(`${have}/${cap}`) : LTR(String(have))}${coming ? ` · ${T.arriving}: ${LTR(String(coming))}` : ''}`}</small>
      <div class="bar"><i style="width:${frac * 100}%;background:${frac > 0.35 ? 'var(--teal)' : frac > 0.12 ? 'var(--sun2)' : 'var(--red)'}"></i></div>`);
    if (n) c.appendChild(this.stepper(n, room, (v) => this.set(k, v)));
    else {
      const b = h('button', 'btn go click', lock ? T.locked : room < 1 ? T.full : `${T.add} ${coin}${s.price}`) as HTMLButtonElement;
      b.disabled = lock || room < 1;
      b.addEventListener('click', () => this.set(k, 1));
      c.appendChild(b);
    }
    return c;
  }
  private stepper(n: number, max: number, set: (n: number) => void, small = false): HTMLElement {
    const e = h('div', `step${small ? ' sm' : ''}`), add = h('button', 'click', PLUS) as HTMLButtonElement, sub = h('button', 'click', MINUS) as HTMLButtonElement;
    add.disabled = n >= max; add.title = n >= max ? HE.tablet.full : ''; add.addEventListener('click', () => set(n + 1)); sub.addEventListener('click', () => set(n - 1));
    e.append(add, h('b', '', String(n)), sub);
    return e;
  }
  private upBtn(S: State, id: string, own: boolean, can: boolean, price: number, ownText: string): HTMLButtonElement {
    const T = HE.tablet, inn = this.ups.includes(id);
    const b = h('button', `btn ${own ? '' : inn ? 'in' : 'sun'} click`, own ? `${TICK}${ownText}` : inn ? `${TICK}${T.inCart}` : `${T.add} ${coin}${price}`) as HTMLButtonElement;
    b.disabled = own || (!can && !inn);
    b.addEventListener('click', () => this.toggle(id));
    return b;
  }
  private lockTag(lvl: number) { return `<span class="lockTag">${icon('locked')}${HE.tablet.fromLevel(lvl)}</span>`; }
  private upgrade(S: State, u: (typeof UPGRADES)[number]): HTMLElement {
    const T = HE.tablet, sv = S.save, own = sv.upgrades.includes(u.id), lock = u.level > sv.level;
    const first = u.needs && !sv.upgrades.includes(u.needs) && !this.ups.includes(u.needs) ? UPGRADES.find((x) => x.id === u.needs) : undefined;
    const c = h('div', `card${lock ? ' locked' : ''}${this.ups.includes(u.id) ? ' inCart' : ''}`, `<div class="pic"><img src="${upgradeThumb(u.id)}" alt=""></div>
      ${lock ? this.lockTag(u.level) : own ? `<span class="ownTag">${icon('checkmark')}${T.owned}</span>` : ''}<b>${u.he}</b><small>${u.desc}</small>${first && !lock && !own ? `<small class="needs">${T.needsFirst(first.he)}</small>` : ''}`);
    c.appendChild(this.upBtn(S, u.id, own, canUpgrade(S, u.id, this.ups), u.price, T.owned));
    return c;
  }
  private speed(S: State, l: (typeof SPEED_LINES)[number]): HTMLElement {
    const T = HE.tablet, sv = S.save, SPIC: Record<string, string> = { grill: 'fastgrill', fryer: 'fryer2', drinks: 'drinks', softserve: 'softserve', falafel: 'falafel', spit: 'spit' };
    const tier = [1, 2, 3].filter((t) => sv.upgrades.includes(speedId(l.area, t))).length, nxt = tier < 3 ? UPGRADES.find((u) => u.id === speedId(l.area, tier + 1))! : null;
    const eq = !!l.needs && !sv.upgrades.includes(l.needs), lock = !!nxt && nxt.level > sv.level, inn = !!nxt && this.ups.includes(nxt.id);
    const pct = (t: number) => (t ? Math.round(SPEED_TIERS[t - 1] * 100) : 100);
    const c = h('div', `card speed${eq || (lock && !tier) ? ' locked' : ''}${inn ? ' inCart' : ''}`, `<div class="pic"><img src="${upgradeThumb(SPIC[l.area])}" alt=""></div>${eq ? `<span class="lockTag eq">${icon('wrench')}${T.needsEq(UPGRADES.find((u) => u.id === l.needs)?.he ?? '')}</span>` : lock ? this.lockTag(nxt!.level) : ''}
      <b>${l.he}</b><div class="tiers">${[1, 2, 3].map((t) => `<i class="${t <= tier ? 'on' : t === tier + 1 && inn ? 'nx' : ''}"></i>`).join('')}</div>
      <small>${T.speedNow(pct(tier))}${nxt ? ` · ${T.speedNext(pct(tier + 1))}` : ''}</small>`);
    c.appendChild(nxt ? this.upBtn(S, nxt.id, false, !eq && canUpgrade(S, nxt.id, this.ups), nxt.price, '') : this.upBtn(S, '', true, false, 0, T.speedMax));
    return c;
  }

  renderCart(S: State) {
    this.tidy(S);
    const T = HE.tablet, el = this.cart, sups = Object.keys(this.items) as Supply[], n = this.count, cost = cartCost(S, this.items, this.ups), left = S.save.money - cost;
    const top = el.querySelector('.crows')?.scrollTop ?? 0;
    el.innerHTML = `<h3>${CART}<span>${T.cart}</span>${n ? `<b class="cn" dir="ltr">${n}</b>` : ''}</h3>`;
    // everything that ran out or is low, a carton of each (what isn't already in the cart / somewhere in the truck)
    const { out, low } = stockNeeds(S), miss = [...out, ...low].filter((k) => !this.items[k] && whereMore(S, k) === 'none' && cartRoom(S, k) > 0);
    if (miss.length) {
      const b = h('button', 'fill click', `<span>${T.fillMissing}</span><b dir="ltr">${miss.length}</b>`);
      b.title = miss.map((k) => SUPPLIES[k].he).join(', ');
      b.addEventListener('click', () => { for (const k of miss) this.items[k] = 1; this.changed(); });
      el.appendChild(b);
    }
    const rows = h('div', 'crows');
    el.appendChild(rows);
    if (!n) rows.appendChild(performance.now() - this.sent < 4000 ? h('div', 'cempty sent', `${TICK}<b>${T.sent}</b><small>${T.sentSub}</small>`) : h('div', 'cempty', `${CART}<b>${T.cartEmpty}</b><small>${T.cartHelp}</small>`));
    for (const k of sups) {
      const r = h('div', 'crow', `<img src="${productThumb(k)}" alt=""><div><b>${HE.packs[k] && k !== 'fryboxes' && k !== 'icemix' && k !== 'bags' ? HE.packs[k] : SUPPLIES[k].he}</b><small>${coin}${SUPPLIES[k].price * this.items[k]!}</small></div>`);
      r.appendChild(this.stepper(this.items[k]!, cartRoom(S, k), (v) => this.set(k, v), true));
      rows.appendChild(r);
    }
    for (const id of this.ups) {
      const u = UPGRADES.find((x) => x.id === id)!;
      const r = h('div', 'crow', `<img src="${upgradeThumb(u.speed ? this.speedPic(id) : id)}" alt=""><div><b>${u.he}</b><small>${coin}${u.price}</small></div>`);
      const x = h('button', 'crm click', '<i class="pm x"></i>'); x.title = T.remove; x.addEventListener('click', () => this.toggle(id)); r.appendChild(x);
      rows.appendChild(r);
    }
    rows.scrollTop = top;
    if (!n) return;
    el.appendChild(h('div', `csum${left < 0 ? ' over' : ''}`, `<div><span>${T.total}</span><b>${coin}${cost}</b></div><div class="lf"><span>${left < 0 ? T.short : T.left}</span><b>${coin}${Math.abs(left)}</b></div>`));
    const b = h('button', 'btn go big click', T.order) as HTMLButtonElement;
    b.disabled = left < 0;
    b.addEventListener('click', () => {
      this.send({ a: 'cart', items: { ...this.items }, ups: [...this.ups] });
      this.items = {}; this.ups = []; this.sent = performance.now(); this.changed();
    });
    el.appendChild(b);
  }
  private speedPic(id: string) { return id.startsWith('fast_fryer') ? 'fryer2' : id.startsWith('fast_drinks') ? 'drinks' : id.startsWith('fast_softserve') ? 'softserve' : id.startsWith('fast_falafel') ? 'falafel' : id.startsWith('fast_spit') ? 'spit' : 'fastgrill'; }
}
