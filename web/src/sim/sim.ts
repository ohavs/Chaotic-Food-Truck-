// The whole game rules: pure functions over a plain JSON State. In co-op the host runs step() / act() and sends the
// state to the players; prompt() is pure, so every browser can compute its own prompts from the state it has.
import { cleanLook } from '../data/looks';
import { PITA_ON, pitaUp, START_DISHES, dishesByLevel, FRY_KINDS, FRY_SUPPLY, fryOf, fryOfSupply, type FryKind, SPEED_TIERS, speedId, type SpeedArea, KIT, KIT_HOME, dishOpen, isKit, supplyOpen, suppliesUsed, type Owns, type KitSupply, panLevel, FLAVORS, LAYERS, SAUCES, isBottled, MENU, MENU_BY_ID, isMainDish, lineMenu, dishLayers, linePrice, lineOk, lineId, modsOf, modOptions, type Mod, type ModL, FROZEN, OUTSIDE, STORE_OF, SUPPLIES, SUPPLY_KEYS, UPGRADES, stockCap, type Flavor, type Layer, type Supply } from '../data/menu';
import { CAB_BY_ID, CABS, CARTON, DOORS, doorOf, BIN_LAYERS, X_LAYERS, XPAN_IDS, RACK, BIN_DX, PBIN_DX, BIN_RACK, CAB_SEATS, inCab, CREW_ON, CREW_UP, CORNER_ON, CORNER_UP, COUCH, couchSeat, inCaravan, BALL_HOME, COLLIDERS, CUSTOMER_SPOTS as CS, FLOOR, GOAL, GOALS, GRILL, GRILL_SPOTS, PEE_SPOT, POLES, PLAYER_SPAWN, RESTROOM, SHED_UP, SINKS, STALLS, WC_AT, SPRINKLER_Z, CAB_STACK, WELLS, cabSpot, STATIONS, STATION_BY_ID, TRUCK, inShed, insideTruck, setLayout, sizeFor, type Station } from '../data/layout';
import { ARS, CREW, CURSE_ORIGIN, TAKEAWAY, BALL, BOTS, PODIUM, RANGE, ROCK, SHIFTS, STAFF, TOILET, TUNING as T, type ShiftType } from '../data/tuning';
import { CARD_BY_ID, bonusMoney, cardOwned, cardPool, drawCards } from '../data/cards';
import type { Action, Award, AwardStat, Ball, Board, Graffiti, StaffLog, Customer, Item, Loose, MessKind, Player, Review, Save, Shot, SimEvent, Spill, Splat, Staff, State, Throwable, Ticket, Toilet, VesselHome, Wc } from './types';
import { JUNK, STENCILS } from './types';
import { STATIONS as RADIO } from '../data/radio';
import { HE, LTR } from '../data/strings';
import { dropBots, humanCount, spawnBots, stepBots } from './bots';
import { EMOTE_BY_ID, POCKET_CIGS, POCKET_JOINTS, smoking, type EmoteId } from '../data/emotes';
import { canReachGull, gullOf, shoo, shoot, stepGulls, stepRevenge } from './gulls';
import { launchGulls, rangeOn, stepRange, useGunTable } from './range';
import { podiumAt, podiumRows, podiumSpot, score, scoreCash, stageResult } from './score';
import { arsArrive, arsLine, arsServed, arsStormOff, canSlap, custOf, rollArs, slap, stepArs } from './ars';

export const SCHEMA = 1;

// ------------------------------------------------------------------ setup
export function newSave(): Save {
  const stock = {} as Record<Supply, number>;
  for (const k of SUPPLY_KEYS) stock[k] = SUPPLIES[k].start;
  return { money: T.startMoney, level: 1, xp: 0, day: 1, rep: T.ratingStart, reviews: [], shiftType: 'evening', stock, upgrades: [], badges: [],
    totals: { served: 0, fires: 0, perfect: 0 }, eq: 6, dishes: [...START_DISHES], cards: [], cabs: { cabF: [[{ t: 'box', supply: 'patties' }]] } };
}
/** (user s48) An older save meets the level cards, once: its dishes = what its level had opened; the big menu board is
 *  gone (refunded) and so is the menu's limit (every dish back on); if its level has had fewer picks than it would
 *  under the cards, it gets the difference as rounds to choose (at most what its pool holds). */
export function cardsSave(sv: Save) {
  if ((sv.eq ?? 0) >= 5) return; // (a save of now without `dishes`: its dishes follow its level, dishOpen)
  if (!sv.eq) { // saves from before the equipment was bought on the tablet: keep what their level already had
    for (const u of EQUIPMENT) if (sv.level >= u.level && !sv.upgrades.includes(u.id) && (!u.needs || sv.upgrades.includes(u.needs))) sv.upgrades.push(u.id);
    sv.eq = 1;
  }
  if (sv.eq < 2) { // (user s42) the vegetables' pans became an upgrade: trucks past its level keep them
    if (sv.level >= 4 && !sv.upgrades.includes('veggies')) sv.upgrades.push('veggies');
    sv.eq = 2;
  }
  if (sv.eq < 3) { // (user s43) the toaster is gone: its speed tiers are refunded
    for (const t of [1, 2, 3]) { const i = sv.upgrades.indexOf(`fast_toaster${t}`); if (i >= 0) { sv.upgrades.splice(i, 1); sv.money += [80, 200, 380][t - 1]; } }
    sv.eq = 3;
  }
  if (sv.eq < 4) { // (user s46) no assembly trays: the burger is built on its paper anywhere; the 2nd tray is refunded
    const i = sv.upgrades.indexOf('board2'); if (i >= 0) { sv.upgrades.splice(i, 1); sv.money += 160; }
    sv.eq = 4;
  }
  if (!sv.dishes) sv.dishes = dishesByLevel(sv.level, [...sv.upgrades, ...(sv.parked ?? [])]);
  const bm = sv.upgrades.indexOf('bigmenu');
  if (bm >= 0) { sv.upgrades.splice(bm, 1); sv.money += 300; }
  delete sv.menuOff;
  const owned = sv.dishes.length - START_DISHES.length + ['fryer2', 'frytray2', 'grill6'].filter((u) => sv.upgrades.includes(u)).length;
  const due = Math.min(cardPool(sv, sv.level).length, Math.max(0, sv.level - 1 - owned));
  sv.cards = [...(sv.cards ?? []), ...Array.from({ length: due }, () => ({ lvl: sv.level }))];
  sv.eq = Math.max(sv.eq ?? 0, 5);
}

export function newState(save: Save): State {
  // the falafel corner is switched off for now (user s47): a truck that bought it keeps it parked until it's back
  if (!PITA_ON && save.upgrades.some(pitaUp)) { (save.parked ??= []).push(...save.upgrades.filter(pitaUp)); save.upgrades = save.upgrades.filter((u) => !pitaUp(u)); }
  if (PITA_ON && save.parked?.length) { save.upgrades.push(...save.parked.filter((u) => !save.upgrades.includes(u))); delete save.parked; }
  cardsSave(save);
  return {
    v: SCHEMA, time: 0, phase: 'prep', size: 'S', hour: SHIFTS[save.shiftType ?? 'evening'].start, save, shift: emptyStats(),
    players: [], customers: [], tickets: [], nextId: 1, ticketNum: 1, spawnIn: 3,
    grill: Array.from({ length: GRILL_SPOTS }, () => ({ item: null, side: 1 as const, burntFor: 0 })),
    fire: { on: false, t: 0, hp: 0 },
    baskets: [{ state: 'empty', t: 0 }, { state: 'empty', t: 0 }],
    hold: [{ n: 0 }, { n: 0 }, { n: 0 }, { n: 0 }],
    nozzles: { cola: { cup: null, over: 0 }, orange: { cup: null, over: 0 }, lemon: { cup: null, over: 0 } },
    iceTap: { cup: null },
    softserve: { cone: null, flavor: 'vanilla' },
    pita: { open: false, layers: [] },
    ffryer: { state: 'empty', t: 0 },
    fballs: 0,
    pass: Array.from({ length: 6 }, () => null),
    loose: [],
    tables: CS.tables.map(() => ({ dirty: false })),
    spills: [],
    toilets: STALLS.map(() => ({ mess: [] })),
    mopHome: true,
    drops: Array.from({ length: 6 }, () => null),
    deliveries: [],
    extinguisherHome: true,
    events: [],
  };
}

const emptyStats = () => ({ served: 0, lost: 0, income: 0, tips: 0, spent: 0, items: 0, stars: [] as number[] });
const emptyBoard = (): Board => ({ paper: false, base: 'none', layers: [], closed: false, bad: false, badIdx: [] });
const fixBad = (bd: Board) => { bd.bad = !!bd.badIdx?.length; };
/** Wrapping paper is on the tray (a bun on it = there is: an older snapshot had no paper flag). */
export const hasPaper = (bd: Board) => !!bd.paper || bd.base !== 'none';
/** The pita board: paper on it (an open pita = there is). */
export const pitaPaper = (pt: { open: boolean; paper?: boolean }) => !!pt.paper || pt.open;

export function addPlayer(S: State, id: string, name: string, color: number, at: { x: number; z: number }, look?: unknown) {
  if (S.players.some((p) => p.id === id)) return;
  S.players.push({ id, name, color, x: at.x, z: at.z, yaw: Math.PI / 2, moving: 0, held: null, hold: null, act: 0, ...(look ? { look: cleanLook(look, slotOf(id)) } : {}) });
}
/** What a chef holds leaves their hands: tools go back on their hooks, anything else drops where they stand. */
export function dropHeld(S: State, p: Player) {
  if (p.held?.t === 'extinguisher') S.extinguisherHome = true;
  else if (p.held?.t === 'rifle') S.rifleHome = true;
  else if (p.held?.t === 'mop') S.mopHome = true;
  else if (p.held && p.held.t !== 'gun' && p.held.t !== 'vessel' && p.held.t !== 'bottle') (S.loose ??= []).push({ id: S.nextId++, item: p.held, x: p.x, y: insideTruck(p.x, p.z) ? 0 : -FLOOR, z: p.z, yaw: 0 });
  p.held = null; p.hold = null;
}
/** p1..p4 → 0..3 */
export const slotOf = (pid: string) => Math.max(0, Math.min(3, (parseInt(pid.slice(1), 10) || 1) - 1));
export function removePlayer(S: State, id: string) {
  const p = S.players.find((q) => q.id === id);
  if (p) dropHeld(S, p);
  S.players = S.players.filter((q) => q.id !== id);
}

// ------------------------------------------------------------------ helpers
const has = (S: State, up: string) => S.save.upgrades.includes(up);
/** Equipment with a home on the wall (never food, never put down anywhere). */
const tool = (h: Item | null | undefined) => h?.t === 'extinguisher' || h?.t === 'rifle' || h?.t === 'gun' || h?.t === 'mop'; // (user s50: the mop too: never put down by mistake, it goes back on its stand)
/** The kitchen's trash (user s50): every thing thrown in fills it; full = nothing more goes in until its bag is taken
 *  out to the big bin outside (TUNING.trashMax). */
function trashAdd(S: State, k = 1) { S.save.trash = Math.min(T.trashMax, (S.save.trash ?? 0) + k); }
export const trashFull = (S: State) => (S.save.trash ?? 0) >= T.trashMax;
/** Can go on the pass (food, a slip…; not a tool, a carton, the kitchen's trays, a machine's basket / an empty fries box). */
const passable = (h: Item) => !tool(h) && !(['box', 'tray', 'kit', 'mop', 'vessel', 'frybox', 'piece', 'bottle', 'paper', 'part', 'flatbread', 'stray', 'trashbag'] as Item['t'][]).includes(h.t);
/** Who holds the squeeze bottle of sauce l (null = it's in its pan). */
export const bottleOut = (S: State, l: Layer) => S.players.find((q) => q.held?.t === 'bottle' && q.held.l === l) ?? null;
/** Something that goes into a burger / pita (in the hands at a tray that isn't ready for it yet: "first paper…"). */
const buildPart = (h: Item) => h.t === 'bun' || h.t === 'meat' || h.t === 'part' || h.t === 'bottle' || h.t === 'flatbread';
// ------------------------------------------------------------------ the machines' own cooking vessels (user s40)
// A fryer's basket, the falafel fryer's spider, the spit's pan: lifted off the machine itself (full), carried to where
// it's poured (the heat lamp / the balls pan / the shawarma pan), carried back empty and hung on its machine again.
// Where it is = derived: the chef holding it, or nobody = on its machine (a chef who leaves / dies / is sent out
// drops it back home, what was in it is lost).
const FRYERS: VesselHome[] = ['fryer0', 'fryer1'];
export const isFryer = (m: string) => (FRYERS as string[]).includes(m);
/** fryer0 / fryer1 → 'fryer' (the same basket), else the machine itself. */
export const vesselKind = (m: VesselHome) => (isFryer(m) ? 'fryer' : m) as 'fryer' | 'ffryer' | 'spit';
/** Who carries machine m's vessel (null = it's on the machine). */
export const vesselOut = (S: State, m: VesselHome) => S.players.find((q) => q.held?.t === 'vessel' && q.held.m === m) ?? null;
const vesselIn = (h: Item | null | undefined, m: VesselHome | 'fryer'): h is Extract<Item, { t: 'vessel' }> => h?.t === 'vessel' && (m === 'fryer' ? isFryer(h.m) : h.m === m);
/** Pours a full vessel into a pan / the holding tray (what fits; the rest stays in it). → how many went in. */
function pourVessel(S: State, h: Extract<Item, { t: 'vessel' }>, have: number, max: number, at: string): number {
  const k = Math.min(h.n, max - have);
  if (k <= 0 || h.burnt) return 0;
  h.n -= k;
  fx(S, 'pour', at);
  return k;
}
/** Puts equipment back on its hook (it was dropped / taken away). */
function homeTool(S: State, h: Item | null | undefined) {
  if (h?.t === 'extinguisher') S.extinguisherHome = true; // (a vessel needs nothing: nobody holding it = it's home)
  else if (h?.t === 'rifle') S.rifleHome = true;
  else if (h?.t === 'mop') S.mopHome = true;
}
/** The current shift type's hours / rushes / pay. */
export const shiftOf = (S: State) => SHIFTS[S.save.shiftType ?? 'evening'] ?? SHIFTS.evening;
/** A station is in the truck: its equipment is owned, a dish of the truck uses its product (a pan, a crate) / is its
 *  dish (a tap), its well is one the truck has (user s48: what's there follows the dishes, not the level). */
export const stationOn = (S: State, st: Station) => (!st.needs || has(S, st.needs)) && (!st.uses || suppliesUsed(S.save).has(st.uses as Supply)) && (!st.dish || dishOpen(MENU_BY_ID[st.dish], S.save))
  && (st.kind !== 'frytray' || wellOf(st.id) < wellCount(S.save));
const unlocked = (S: State) => MENU.filter((m) => dishOpen(m, S.save));
/** The shift's menu: the truck's dishes that are not taken off (customers order only these). */
export const activeMenu = (sv: Save) => MENU.filter((m) => dishOpen(m, sv) && !(sv.menuOff ?? []).includes(m.id));
function setMenu(S: State, id: string, on: boolean) {
  const sv = S.save, m = MENU_BY_ID[id];
  if (S.phase !== 'prep' || !m || !dishOpen(m, sv)) return;
  const off = sv.menuOff ?? [], active = activeMenu(sv);
  if (on) {
    if (!off.includes(id)) return;
    sv.menuOff = off.filter((x) => x !== id);
  } else {
    if (off.includes(id)) return;
    if (isMainDish(id) && active.filter((x) => isMainDish(x.id)).length <= 1) return; // keep one burger / pita
    sv.menuOff = [...off, id];
  }
}
export const ev = (S: State, e: SimEvent) => S.events.push(e);
const fx = (S: State, f: Extract<SimEvent, { e: 'fx' }>['fx'], at?: string, pid?: string) => ev(S, { e: 'fx', fx: f, at, pid });
export const toast = (S: State, text: string, kind: 'good' | 'bad' | 'info' = 'info') => ev(S, { e: 'toast', text, kind });
/** A customer says something: a speech bubble over their head (a line belongs to whoever says it, not a toast). */
export const say = (S: State, c: { id: number }, text: string, tone: 'good' | 'bad' | 'info' = 'info') => ev(S, { e: 'say', id: c.id, text, tone });
/** How high a chef is, 0..1 (full from highFull seconds left, smooth below): scales every high effect. */
export const highK = (p?: Player) => { const k = Math.min(1, (p?.high ?? 0) / T.highFull); return k * k * (3 - 2 * k); };
/** The wells under the heat lamp (user s42; s48: one per fried side the truck has, + the upgrade 'frytray2'), stations
 *  frytray, frytray2, frytray3, frytray4: their index. */
export const WELL_IDS = ['frytray', 'frytray2', 'frytray3', 'frytray4'];
export const wellOf = (id: string) => Math.max(0, WELL_IDS.indexOf(id));
/** The wells a truck has (user s48: "3 fried dishes in the kitchen at once → at least 3 heat lamps"). */
export const wellCount = (o: Owns) => Math.min(WELL_IDS.length, Math.max(1, MENU.filter((m) => fryOf(m) && dishOpen(m, o)).length) + (o.upgrades.includes('frytray2') ? 1 : 0));
/** The burger rack's extra pans (user s50): one per topping the truck's dishes use beyond the base pans (mustard,
 *  lettuce, tomato, onion). Which pan holds what = Save.pans: the product that went in first; no other kind goes in. */
export const xpanCount = (o: Owns) => { const u = suppliesUsed(o); return Math.min(XPAN_IDS.length, X_LAYERS.filter((l) => u.has(LAYERS[l].supply!)).length); };
const X_SUP = new Set<Supply>(X_LAYERS.map((l) => LAYERS[l].supply!));
/** The layer in a pan on the burger rack (a base pan: its own; an extra pan: what's in it, null = still empty). */
export function binLayer(S: State, st: Station): Layer | 'bun' | null {
  if (!XPAN_IDS.includes(st.id)) return st.arg as Layer | 'bun';
  return S.save.pans?.[st.id] ?? null;
}
/** The rack pan that keeps burger layer l (null: none: an extra topping nobody put in a pan yet). */
export function panOf(S: State, l: Layer | 'bun'): string | null {
  if ((BIN_LAYERS as readonly string[]).includes(l)) return `bin_${l}`;
  const p = S.save.pans ?? {};
  return XPAN_IDS.slice(0, RACK.n).find((id) => p[id] === l) ?? null;
}
/** Does extra pan id take a carton / a portion of `sup`: it holds it already, or it's empty and no other pan does. */
function xpanTakes(S: State, id: string, sup: Supply) {
  if (!X_SUP.has(sup) || XPAN_IDS.indexOf(id) >= RACK.n) return false;
  const l = X_LAYERS.find((x) => LAYERS[x].supply === sup)!, have = S.save.pans?.[id];
  return have ? have === l : !panOf(S, l);
}
/** Keeps Save.pans true: a pan that ran out is free again (its sign goes), a topping with stock and no pan (an older
 *  save, a part taken off a burger) goes into the first free one, pans the rack doesn't have any more are emptied. */
function syncPans(S: State) {
  const sv = S.save, p = (sv.pans ??= {});
  for (const id of Object.keys(p)) if (XPAN_IDS.indexOf(id) < 0 || XPAN_IDS.indexOf(id) >= RACK.n || (sv.stock[LAYERS[p[id]]?.supply as Supply] ?? 0) <= 0) delete p[id];
  for (const l of X_LAYERS) {
    if ((sv.stock[LAYERS[l].supply!] ?? 0) <= 0 || panOf(S, l)) continue;
    const free = XPAN_IDS.slice(0, RACK.n).find((id) => !p[id]);
    if (free) p[free] = l;
  }
}
/** A state's wells (an older state had two numbers). */
export function wells(S: State) {
  if (!S.hold) { S.hold = [{ n: S.frytray ?? 0 }, { n: S.frytray2 ?? 0 }, { n: 0 }, { n: 0 }]; delete S.frytray; delete S.frytray2; }
  return S.hold;
}
/** Portions in the well of station id. */
export const holdN = (S: State, id: string) => (S.hold ?? [{ n: S.frytray ?? 0 }, { n: S.frytray2 ?? 0 }])[wellOf(id)]?.n ?? 0;
/** What's in the well of station id (fries if empty / old). */
export const holdF = (S: State, id: string): FryKind => S.hold?.[wellOf(id)]?.f ?? 'fries';
/** A fried kind's times / portions (tuning). */
export const fryT = (f: FryKind | undefined) => (f === 'nuggets' ? { cook: T.nuggetsCook, burn: T.nuggetsBurn, n: T.nuggetsPortions } : f === 'rings' ? { cook: T.ringsCook, burn: T.ringsBurn, n: T.ringsPortions } : { cook: T.fryCook, burn: T.fryBurn, n: T.portionsPerBasket });
/** How much faster an area works (user s42): 1 / the time factor of its speed tiers (SPEED_TIERS; the last = the floor). */
export function speedK(S: State, area: SpeedArea) {
  let t = 0;
  while (t < 3 && has(S, speedId(area, t + 1))) t++;
  return (t ? 1 / SPEED_TIERS[t - 1] : 1) * (S.admin?.cookK ?? 1);
}
const cookMul = (S: State) => speedK(S, 'grill');
const price = (S: State, n: number) => (S.admin?.freeBuy ? 0 : n);

export type MeatQ = 'raw' | 'half' | 'done' | 'burnt';
/** Doneness: every side needs its own `cook` seconds down (user s51: no more bars, a word says "flip" / "ready"); a side
 *  left down `burn` past that is burnt. Flipping early costs nothing but another flip. */
export function meatQ(m: Extract<Item, { t: 'meat' }>): MeatQ {
  const { cook, burn } = meatT(m.what);
  if (m.s1 >= cook + burn || m.s2 >= cook + burn) return 'burnt';
  if (m.s1 >= cook && m.s2 >= cook) return 'done';
  return m.s1 + m.s2 > 0.5 ? 'half' : 'raw';
}
const meatT = (what: 'patty' | 'bacon') => (what === 'bacon' ? { cook: T.baconCook, burn: T.baconBurn } : { cook: T.pattyCook, burn: T.pattyBurn });
/** What the sign beside a piece on the grill says: nothing while it cooks, "flip" / "ready" once it's time (`hot` = it's
 *  about to burn), "burnt". `side` = the side that's down (GrillSlot.side). */
export function meatSign(m: Extract<Item, { t: 'meat' }>, side: 1 | 2): { say: 'flip' | 'ready' | 'burnt'; hot: boolean } | null {
  const { cook, burn } = meatT(m.what), down = side === 1 ? m.s1 : m.s2, q = meatQ(m);
  if (q === 'burnt') return { say: 'burnt', hot: true };
  const hot = down >= cook + burn * T.burnWarn;
  if (q === 'done') return { say: 'ready', hot };
  return down >= cook ? { say: 'flip', hot } : null;
}

/** Is this item a finished menu item, and which ids could it be? */
export function itemMatches(it: Item, menuId: string): boolean {
  const m = lineMenu(menuId); // an order line: the dish + its changes (user s46)
  if (!m) return false;
  switch (m.kind) {
    case 'burger': return it.t === 'burger' && !spoiled(it) && sameLayers(it.layers, dishLayers(menuId));
    case 'fries': return it.t === 'fries' && (it.f ?? 'fries') === fryOf(m);
    case 'shake': return it.t === 'cup' && !it.ice && it.flavor === m.flavor && it.fill >= 0.95;
    case 'drink': {
      const noIce = modsOf(menuId).some((x) => x.l === 'ice'); // "no ice": not a cube in it
      return it.t === 'cup' && (noIce ? !it.ice && !it.iceK : it.ice) && it.flavor === m.flavor && it.fill >= 0.95;
    }
    case 'icecream': return it.t === 'cone' && it.flavor === m.flavor && it.fill >= 0.95;
    case 'pita': return it.t === 'pita' && sameLayers(it.layers, dishLayers(menuId));
  }
}
/** A burger with a raw / burnt patty in it: it matches no dish. */
export const spoiled = (it: Item) => it.t === 'burger' && !!it.bad?.length;
/** Same ingredients, same counts, any order (user s35: the build order is free; taking off is last in, first out). */
export function sameLayers(a: Layer[], b: Layer[]): boolean {
  if (a.length !== b.length) return false;
  const n = new Map<Layer, number>();
  for (const l of a) n.set(l, (n.get(l) ?? 0) + 1);
  for (const l of b) { const k = n.get(l); if (!k) return false; n.set(l, k - 1); }
  return true;
}

/** Which of the wanted menu ids the items cover (greedy, in order): a flag per wanted id. */
export function covered(items: Item[], want: string[]): boolean[] {
  const used = new Set<number>();
  return want.map((id) => {
    const i = items.findIndex((it, k) => !used.has(k) && itemMatches(it, id));
    if (i >= 0) used.add(i);
    return i >= 0;
  });
}
type Order = Extract<Item, { t: 'order' }>;
type Dish = Extract<Item, { t: 'burger' | 'pita' }>;
/** Burgers and pitas can be fixed on the tray (layers to pull out); the rest are right or not. */
export const isDish = (it: Item | null | undefined): it is Dish => it?.t === 'burger' || it?.t === 'pita';
/** Which wanted dish each item on a tray stands for (-1: none). Exact matches first (as `covered`), then a wrong
 *  burger / pita takes the closest free wanted dish of its kind (fewest layers to change). */
export function trayPlan(o: Order): number[] {
  const out = o.items.map(() => -1), used = new Set<number>();
  o.want.forEach((id, w) => {
    const i = o.items.findIndex((it, k) => out[k] < 0 && itemMatches(it, id));
    if (i >= 0) { out[i] = w; used.add(w); }
  });
  o.items.forEach((it, k) => {
    if (out[k] >= 0 || !isDish(it)) return;
    let best = -1, bd = Infinity;
    o.want.forEach((id, w) => {
      const m = lineMenu(id);
      if (used.has(w) || m?.kind !== it.t) return;
      const f = dishFix(it, dishLayers(id)), d = f.red.filter(Boolean).length + f.missing.length;
      if (d < bd) { bd = d; best = w; }
    });
    if (best >= 0) { out[k] = best; used.add(best); }
  });
  return out;
}
/** A wrong dish against the one it should be: which of its layers are red (raw / burnt meat, or more than the
 *  recipe has: the top ones of a kind go first) and what's missing (in recipe order). */
export function dishFix(it: Dish, want: Layer[]): { red: boolean[]; missing: Layer[] } {
  const left = new Map<Layer, number>();
  for (const l of want) left.set(l, (left.get(l) ?? 0) + 1);
  const red = it.layers.map((l, i) => {
    if (it.t === 'burger' && it.bad?.includes(i)) return true;
    const n = left.get(l) ?? 0;
    if (n > 0) { left.set(l, n - 1); return false; }
    return true;
  });
  const missing: Layer[] = [];
  for (const l of want) { const n = left.get(l) ?? 0; if (n > 0) { missing.push(l); left.set(l, n - 1); } }
  return { red, missing };
}
/** The wrong dishes on a tray: item index k, the menu id it should be, what to fix. */
export function wrongDishes(o: Order): { k: number; id: string; fix: ReturnType<typeof dishFix> }[] {
  const plan = trayPlan(o), out: { k: number; id: string; fix: ReturnType<typeof dishFix> }[] = [];
  o.items.forEach((it, k) => {
    const w = plan[k];
    if (w < 0 || !isDish(it) || itemMatches(it, o.want[w])) return;
    out.push({ k, id: o.want[w], fix: dishFix(it, dishLayers(o.want[w])) });
  });
  return out;
}
/** Can this item go on the tray? Every item on it must stand for a different wanted dish: a right one for its own,
 *  a wrong burger / pita for one of its kind (user s35: it's fixed there, see wrongDishes). */
export function trayWants(o: Order, it: Item): boolean {
  return trayPlan({ ...o, items: [...o.items, it] }).every((w) => w >= 0);
}
export const trayDone = (o: Extract<Item, { t: 'order' }>) => o.items.length === o.want.length && covered(o.items, o.want).every(Boolean);
/** The pass slot holding ticket tk's tray (-1: none yet). */
export const trayOf = (S: State, tk: number) => S.pass.findIndex((it) => it?.t === 'order' && it.tk === tk);
/** Is ticket tk's slip somewhere (in the printer, in a hand, put down, or standing on its tray)? Else it can be reprinted. */
function slipOut(S: State, tk: number) {
  const is = (it: Item | null | undefined) => (it?.t === 'slip' || it?.t === 'order') && it.tk === tk;
  return (S.slips ?? []).includes(tk) || S.players.some((q) => is(q.held)) || S.pass.some(is) || (S.loose ?? []).some((l) => is(l.item));
}
/** A ticket is gone (served / lost): its slip leaves the printer and the hands; a tray's food stays on the pass. */
function dropTray(S: State, tk: number) {
  S.slips = (S.slips ?? []).filter((x) => x !== tk);
  for (const q of S.players) if (q.held?.t === 'slip' && q.held.tk === tk) q.held = null;
  S.loose = (S.loose ?? []).filter((l) => !(l.item.t === 'slip' && l.item.tk === tk));
  const i = trayOf(S, tk);
  if (i < 0) return;
  const food = (S.pass[i] as Extract<Item, { t: 'order' }>).items;
  S.pass[i] = null;
  for (const it of food) { const k = S.pass.findIndex((x) => !x); if (k < 0) break; S.pass[k] = it; }
}

/** Assigns pass items to a ticket; returns the pass indexes used or null. */
export function matchTicket(S: State, tk: Ticket): number[] | null {
  const used: number[] = [];
  for (const id of tk.items) {
    const i = S.pass.findIndex((it, k) => it && !used.includes(k) && itemMatches(it, id));
    if (i < 0) return null;
    used.push(i);
  }
  return used;
}
/** The open ticket that can be served right now (oldest first), with its customer waiting. */
export function readyTicket(S: State, server?: Player): { tk: Ticket; slots: number[] } | null {
  for (const tk of S.tickets) {
    if (tk.status !== 'open') continue;
    if (tk.staff) {
      // a staff-meal order: its owner takes the tray (the cook in their own hands, the others at the hatch)
      const w = S.players.find((q) => q.id === tk.staff);
      if (S.phase !== 'staff' || !w || !canTakeTray(S, w, server)) continue;
    } else {
      const c = S.customers.find((q) => q.id === tk.customer);
      if (!c || c.phase !== 'wait') continue;
      if (c.courier && Math.hypot(c.tx - c.x, c.tz - c.z) > TAKEAWAY.near) continue; // still on his way
    }
    if (!tk.staff) { // a customer's order is served on its tray (the slip on it says whose it is)
      const i = trayOf(S, tk.id);
      if (i >= 0 && trayDone(S.pass[i] as Extract<Item, { t: 'order' }>)) return { tk, slots: [i] };
      continue;
    }
    const slots = matchTicket(S, tk);
    if (slots) return { tk, slots };
  }
  return null;
}

/** For the HUD: which items of a ticket are already on the pass (greedy, oldest ticket first). */
export function ticketProgress(S: State): Record<number, boolean[]> {
  const used = new Set<number>(), out: Record<number, boolean[]> = {};
  for (const tk of S.tickets) {
    if (tk.status !== 'open') continue;
    if (!tk.staff) { // what is on its tray
      const i = trayOf(S, tk.id);
      out[tk.id] = i >= 0 ? covered((S.pass[i] as Extract<Item, { t: 'order' }>).items, tk.items) : tk.items.map(() => false);
      continue;
    }
    out[tk.id] = tk.items.map((id) => {
      const i = S.pass.findIndex((it, k) => it && !used.has(k) && itemMatches(it, id));
      if (i >= 0) used.add(i);
      return i >= 0;
    });
  }
  return out;
}

/** A ticket's items grouped by dish, in order of first appearance: "fries, fries" = one line with n 2 (ready = how
 *  many of them are already on the pass). */
export function ticketLines(tk: Ticket, ready?: boolean[]): { id: string; n: number; ready: number }[] {
  const out: { id: string; n: number; ready: number }[] = [];
  tk.items.forEach((id, i) => {
    let l = out.find((q) => q.id === id);
    if (!l) out.push((l = { id, n: 0, ready: 0 }));
    l.n++;
    if (ready?.[i]) l.ready++;
  });
  return out;
}

/** How much patience the ticket's customer has left, 0…1 (a staff-meal order: how soon it is "late"). */
export function ticketPatience(S: State, tk: Ticket): number {
  if (tk.status !== 'open') return 0;
  if (tk.staff) return Math.max(0, 1 - (S.time - tk.born) / STAFF.lateSecs);
  const c = S.customers.find((q) => q.id === tk.customer);
  return c ? Math.max(0, c.patience / c.max) : 0;
}

/** Which station kinds take which supply box. */
const UNPACK: Record<Supply, string[]> = {
  buns: ['bin_bun'], patties: ['fridge'], bacon: ['kit_bacon', 'fridge'], cheese: ['bin_cheese'], lettuce: [],
  tomato: [], onion: [], pickles: ['bin_pickles'], ketchup: ['bin_ketchup'], mustard: [], // (the extra pans: xpanTakes)
  paper: ['paper', 'ppaper'], fries: ['kit_fries'], nuggets: ['kit_nuggets'], rings: ['kit_rings'], fryboxes: ['fryboxes', 'frytray'], cups: ['cups'], syrup: ['nozzle_cola', 'nozzle_orange', 'nozzle_lemon'],
  cones: ['cones'], icemix: ['softserve'], cigs: ['locker0', 'locker1', 'locker2', 'locker3'],
  pitas: ['pitas'], falafelmix: ['kit_falafelmix'], hummus: ['pbin_hummus'], salad: ['pbin_salad'], tahini: ['pbin_tahini'],
  amba: ['pbin_amba'], schug: ['pbin_schug'], eggplant: ['pbin_eggplant'], eggs: ['pbin_egg'], shawarma: ['kit_shawarma'],
  bags: ['pass0', 'pass1', 'pass2', 'pass3', 'pass4', 'pass5'],
};
/** Where a box of `sup` can be unpacked: its kitchen station(s), an extra pan on the burger rack that's free / already
 *  holds it, or an outside storage unit that keeps its kind. */
function unpacksAt(S: State, sup: Supply, st: Station) {
  if (UNPACK[sup].includes(st.id)) return true;
  if (XPAN_IDS.includes(st.id)) return xpanTakes(S, st.id, sup);
  const kind = STORE_OF[sup];
  return st.kind === 'store' && !!kind && !!OUTSIDE[st.arg!]?.stores.includes(kind);
}
/** How much of `sup` fits (the truck + the outside storage units owned; admin free buying: no limit). */
export const capOf = (S: State, sup: Supply) => (S.admin?.freeBuy ? Infinity : stockCap(sup, S.save.upgrades));
/** Units of `sup` already bought but not unpacked: on the way, at the back door, carried or put down. */
export function incoming(S: State, sup: Supply) {
  const q = SUPPLIES[sup].qty, inBox = (it: Item | null | undefined) => (it?.t === 'box' && it.supply === sup ? boxN(it) : 0);
  let n = S.deliveries.filter((d) => d.supply === sup).length * q;
  S.drops.forEach((d, i) => { if (d === sup) n += S.dropN?.[i] ?? q; });
  for (const p of S.players) n += inBox(p.held);
  for (const l of S.loose ?? []) n += inBox(l.item);
  return n;
}

// ------------------------------------------------------------------ boxes: cartons that hold n units
// A carton can be unpacked into its station's stock (as much as fits; the rest stays in it), emptied one unit at a
// time straight into a machine (a patty box onto the grill, a bag of fries into a basket…), poured into another
// box of the same product, or a single unit taken out by hand (right click) and put back.
type Box = Extract<Item, { t: 'box' }>;
/** Units left in a box. */
export const boxN = (b: Box) => b.n ?? SUPPLIES[b.supply].qty;
/** The box lying at back-door spot i (null = none). */
export function dropBox(S: State, i: number): Box | null {
  const s = S.drops[i];
  return s ? { t: 'box', supply: s, n: S.dropN?.[i] ?? SUPPLIES[s].qty } : null;
}
function setDrop(S: State, i: number, b: Box | null) {
  S.drops[i] = b && boxN(b) > 0 ? b.supply : null;
  (S.dropN ??= S.drops.map(() => 0))[i] = b ? boxN(b) : 0;
}
/** One unit of a supply as a thing in the hands (only products that are single pieces). */
function unitOf(sup: Supply): Item | null {
  switch (sup) {
    case 'patties': return { t: 'meat', what: 'patty', s1: 0, s2: 0 };
    case 'bacon': return { t: 'meat', what: 'bacon', s1: 0, s2: 0 };
    case 'buns': return { t: 'bun' };
    case 'cups': return { t: 'cup', ice: false, flavor: null, fill: 0 };
    case 'cones': return { t: 'cone', flavor: null, fill: 0 };
    case 'fryboxes': return { t: 'frybox' };
    case 'fries': case 'falafelmix': case 'shawarma': case 'nuggets': case 'rings': return { t: 'piece', s: sup };
    case 'paper': return { t: 'paper' };
    case 'pitas': return { t: 'flatbread' };
  }
  const l = (Object.keys(LAYERS) as Layer[]).find((k) => LAYERS[k].supply === sup);
  return l && !isBottled(l) ? { t: 'part', l } : null; // a cheese slice, a scoop of hummus… (a sauce comes in bottles)
}
/** The supply a held thing goes back into (untouched pieces only: a raw patty, a plain bun, an empty cup / cone). */
function unitSupply(it: Item | null): Supply | null {
  if (!it) return null;
  if (it.t === 'meat' && it.s1 === 0 && it.s2 === 0) return it.what === 'bacon' ? 'bacon' : 'patties';
  if (it.t === 'bun') return 'buns';
  if (it.t === 'cup' && !it.ice && !it.flavor && it.fill === 0) return 'cups';
  if (it.t === 'cone' && !it.flavor && it.fill === 0) return 'cones';
  if (it.t === 'frybox') return 'fryboxes';
  if (it.t === 'piece') return it.s;
  if (it.t === 'paper') return 'paper';
  if (it.t === 'flatbread') return 'pitas';
  if (it.t === 'part') return LAYERS[it.l].supply;
  return null;
}
/** A machine that takes one unit of `sup` straight in (from a carton in the hands, or the kitchen's own tray /
 *  crate): the prompt (null = it doesn't take it now). The station is on (bought, level reached) by now. */
function directPrompt(S: State, st: Station, sup: Supply): string | null {
  const H = HE.p;
  switch (st.kind) {
    case 'grill':
      return (sup === 'patties' || sup === 'bacon') && !S.fire.on && !S.grill[+st.arg!].item ? H.grillPut : null;
    case 'fryer': return fryOfSupply(sup) && S.baskets[+st.arg!].state === 'empty' && !vesselOut(S, st.id as VesselHome) ? H.fry : null;
    case 'ffryer': return sup === 'falafelmix' && corner(S).ffryer.state === 'empty' ? H.shapeBalls : null;
    case 'pboard': { const pt = corner(S).pita; return sup === 'pitas' && pt.paper && !pt.open ? H.openPita : null; }
    case 'spit': return sup === 'shawarma' && !corner(S).spit!.meat ? H.spitLoad : null;
    case 'ice': return sup === 'cups' && !S.iceTap?.cup ? H.cupUnder : null; // (user s42: every drink starts at the ice tap)
    case 'softserve': return sup === 'cones' && !S.softserve.cone && !S.softserve.cup && S.save.stock.icemix > 0 ? `${H.fillCone} ${FLAVORS[S.softserve.flavor].he}` : null;
  }
  return null;
}
/** One unit of `sup` straight into the machine (the caller takes it from the carton / the stock). */
function directUse(S: State, p: Player, st: Station, sup: Supply) {
  switch (st.kind) {
    case 'grill': { const g = S.grill[+st.arg!]; g.item = { t: 'meat', what: sup === 'bacon' ? 'bacon' : 'patty', s1: 0, s2: 0 }; g.side = 1; g.burntFor = 0; g.by = p.id; fx(S, 'sizzle', st.id); break; }
    case 'fryer': { const k = S.baskets[+st.arg!]; k.state = 'cooking'; k.t = 0; k.by = p.id; k.f = fryOfSupply(sup) ?? 'fries'; if (k.f === 'fries') delete k.f; fx(S, 'fry', st.id); break; }
    case 'ffryer': { const f = corner(S).ffryer; f.state = 'cooking'; f.t = 0; fx(S, 'fry', st.id); break; }
    case 'pboard': { const pt = corner(S).pita; pt.open = true; pt.paper = true; pt.layers = []; break; }
    case 'spit': { const sp = corner(S).spit!; sp.meat = T.spitPortions; sp.t = 0; fx(S, 'sizzle', st.id); break; }
    case 'ice': S.iceTap = { cup: { t: 'cup', ice: false, flavor: null, fill: 0, iceK: 0 }, by: p.id, run: false }; fx(S, 'box', st.id); break; // (user s50: a click starts it)
    case 'softserve': S.save.stock.icemix--; S.softserve.cone = { t: 'cone', flavor: S.softserve.flavor, fill: 0 }; fx(S, 'pour', st.id); break;
  }
}
/** A held box at a machine that takes one unit straight from it: the prompt (null = it doesn't). */
const boxDirect = (S: State, st: Station, b: Box) => directPrompt(S, st, b.supply);
/** One unit out of the held box, straight into the machine. */
function useBoxDirect(S: State, p: Player, st: Station, b: Box) {
  directUse(S, p, st, b.supply);
  b.n = boxN(b) - 1;
  if (b.n <= 0) { p.held = null; fx(S, 'box', st.id); } // the empty carton is folded flat and gone
}

// ------------------------------------------------------------------ the kitchen's containers
// What feeds a machine lives in a tray / crate with a home on the counter (KIT_HOME): the patty tray on the fridge,
// the frozen fries bags by the fryer… What it holds is the truck's stock. Pick it up, look at the machine, left click =
// one unit in (user s39). It's "home" unless somebody holds it or it was put down somewhere.
type Kit = Extract<Item, { t: 'kit' }>;
const isKitOf = (it: Item | null | undefined, s: KitSupply): it is Kit => it?.t === 'kit' && it.s === s;
/** Who has the container of s (null = it's at home; 'loose' = put down somewhere). */
export function kitAway(S: State, s: KitSupply): Player | 'loose' | null {
  const p = S.players.find((q) => isKitOf(q.held, s));
  if (p) return p;
  return (S.loose ?? []).some((l) => isKitOf(l.item, s)) ? 'loose' : null;
}
// ------------------------------------------------------------------ cabinets (user s44)
// Under the counters: a few glass-door freezers (frozen / chilled cartons, loose frozen pieces stacked ≤ CAB_STACK)
// and plain cabinets for dry cartons. What's inside is kept in the save (Save.cabs: cab id → spots → a stack, the top
// last): a carton is one item on its spot. Cartons put away there are a reserve: not counted against the room the
// tablet sells (they're out of the way), only what's at the stations is stock.
/** The stack on a cabinet spot (`make`: created on first use; prompts only read, they're pure). */
function cabStack(S: State, id: string, make = false): Item[] | null {
  const cs = cabSpot(id);
  if (!cs) return null;
  if (!make) return S.save.cabs?.[cs.cab.id]?.[cs.i] ?? [];
  const c = ((S.save.cabs ??= {})[cs.cab.id] ??= []);
  return (c[cs.i] ??= []);
}
/** Something frozen: a carton of it, a loose bag / cone, a raw patty / slice of bacon (user s51: it has to be in a freezer
 *  or the fridge only when the day ends). */
const isFrozen = (it: Item | null | undefined) => (it?.t === 'box' ? FROZEN.includes(it.supply) : it?.t === 'piece' ? FROZEN.includes(it.s) : it?.t === 'meat' && it.s1 === 0 && it.s2 === 0);
/** How high a thing stands on a shelf (m); not here = it isn't put away (tools, trays, a burger being built…). */
const STACK_H: Partial<Record<Item['t'], number>> = { box: CARTON.h, meat: 0.02, bun: 0.06, frybox: 0.1, fries: 0.13, cup: 0.18, burger: 0.09, pita: 0.07, flatbread: 0.015 };
const PIECE_H: Partial<Record<Supply, number>> = { falafelmix: 0.125, shawarma: 0.28 };
export const shelfH = (it: Item): number | undefined => (it.t === 'piece' ? PIECE_H[it.s] ?? 0.062 : STACK_H[it.t]);
/** Two of the same loose thing, so one can lie on the other. */
const samePiece = (a: Item, b: Item) => a.t === b.t && (a.t === 'piece' ? a.s === (b as { s?: string }).s : a.t === 'meat' ? a.what === (b as { what?: string }).what : a.t === 'bun' || a.t === 'frybox' || a.t === 'flatbread');
/** Can this go on that place in a cabinet (user s51: anything, four stacks to a shelf, one on another)? Cartons stand on
 *  cartons as long as there's height; loose things lie on a carton or on more of the same (≤ CAB_STACK). */
export function cabFits(S: State, id: string, it: Item | null | undefined): boolean {
  const cs = cabSpot(id), sp = cs?.cab.spots[cs.i], h = it ? shelfH(it) : undefined;
  if (!sp || !it || h === undefined) return false;
  const stack = S.save.cabs?.[cs!.cab.id]?.[cs!.i] ?? [], top = stack[stack.length - 1];
  if (top && top.t !== 'box' && (!samePiece(it, top) || stack.filter((x) => samePiece(x, it)).length >= CAB_STACK)) return false;
  return stack.reduce((a, x) => a + (shelfH(x) ?? 0.1), 0) + h <= sp.h + 1e-6;
}
/** Where a click puts the thing in the hands when the crosshair meets a cabinet's shelf at x, z: the nearest place on
 *  that shelf it fits on (null = that shelf is full / it doesn't go in a cabinet). */
export function cabAim(S: State, it: Item | null, cabId: string, shelf: number, x: number, z: number): string | null {
  const cab = CAB_BY_ID[cabId];
  let best: string | null = null, bd = 1e9;
  cab?.spots.forEach((sp, i) => {
    const d = Math.hypot(sp.x - x, sp.z - z);
    if (sp.shelf === shelf && d < bd && cabFits(S, `${cabId}_${i}`, it)) { bd = d; best = `${cabId}_${i}`; }
  });
  return best;
}
/** Opens / shuts a door under the counter (user s50: only on a click). */
function setDoor(S: State, id: string, open: boolean, at?: string) {
  if (!!S.doors?.[id] === open) return;
  if (open) (S.doors ??= {})[id] = true; else delete S.doors![id];
  fx(S, 'door', at);
}
/** A carton held at another one that takes it: left click stands it on top (`fits`), right click pours between them
 *  (into the one below while it has room, else the held one is filled from it); no room on top = left pours. */
function stackPrompt(h: Box, b: Box, fits: boolean): Prompt {
  const H = HE.p, r: Prompt = {};
  if (fits) r.main = H.putAway;
  const same = h.supply === b.supply ? boxTargetPrompt(h, b, H.lift) : null, pour = same?.main ?? same?.alt;
  if (pour) { if (fits) r.alt = pour; else r.main = pour; }
  return r;
}
function cabPrompt(S: State, st: Station, h: Item | null): Prompt | null {
  const H = HE.p, stack = cabStack(S, st.id);
  if (!stack) return null;
  if (S.phase === 'staff') return { info: H.staffBoxes };
  const top = stack[stack.length - 1], fits = cabFits(S, st.id, h);
  // (nothing to do = an empty prompt, not null: it can still be aimed at)
  if (!top) return fits ? { main: H.putAway } : {};
  if (top.t === 'box') {
    if (h?.t === 'box') return stackPrompt(h, top, fits);
    return boxTargetPrompt(h, top, H.lift) ?? (fits ? { main: H.putAway } : {}); // (a piece of what's in it goes back into it)
  }
  if (!h) return { main: H.pickUp };
  return fits ? { main: H.putAway } : {};
}
function cabUse(S: State, p: Player, st: Station, alt: boolean) {
  const stack = cabStack(S, st.id, true), h = p.held;
  if (!stack || S.phase === 'staff') return;
  const top = stack[stack.length - 1], fits = cabFits(S, st.id, h);
  const put = () => { stack.push(h!); p.held = null; fx(S, 'box', st.id); };
  if (!top) { if (!alt && fits) put(); return; }
  if (top.t === 'box') {
    const set = (b: Box | null) => { if (b) stack[stack.length - 1] = b; else stack.pop(); };
    if (h?.t === 'box') { if (!alt && fits) put(); else if (h.supply === top.supply) useBoxTarget(S, p, top, boxN(top) >= SUPPLIES[top.supply].qty, set); return; }
    if (h && unitSupply(h) !== top.supply) { if (!alt && fits) put(); return; }
    useBoxTarget(S, p, top, alt, set);
    return;
  }
  if (alt) return;
  if (!h) { p.held = stack.pop()!; return; }
  if (fits) put();
}
/** Cabinets / places that aren't in the truck any more (its size changed), or an older save with one place per shelf
 *  (`all`): what was in them moves to free places, frozen things to the freezers first. What finds no room waits. */
function restow(S: State, all: boolean) {
  const cabs = (S.save.cabs ??= {}), out: Item[] = [];
  for (const id of Object.keys(cabs)) {
    const n = all && id !== 'cabF' ? 0 : CAB_BY_ID[id]?.spots.length ?? 0;
    if (cabs[id].length <= n) continue;
    for (const q of cabs[id].splice(n)) out.push(...(q ?? []));
    if (!n) delete cabs[id];
  }
  if (!out.length) return;
  out.sort((a, b) => +!!isFrozen(b) - +!!isFrozen(a));
  const left: Item[] = [];
  for (const it of out) {
    const fz = isFrozen(it), order = [...CABS].sort((a, b) => (fz ? +b.cold - +a.cold : +a.cold - +b.cold)); // frozen: the cold ones first; the rest: the dry ones
    const at = order.flatMap((c) => c.spots.map((_, i) => `${c.id}_${i}`)).find((q) => cabFits(S, q, it));
    if (at) cabStack(S, at, true)!.push(it); else left.push(it);
  }
  if (left.length) cabs.spare = [left]; // (tried again on the next step)
}

// ------------------------------------------------------------------ the night (user s51: "cooling only matters when the
// day ends, what's gone is gone"): nothing thaws during the shift. When the day is over, every frozen thing that isn't
// in a freezer / the fridge is thrown away: at the back door, on a counter / the floor, in a dry cabinet, in the hands.
// The kitchen's own trays and crates have a home: they go back to it by themselves.
/** The frozen products lying out of the cold now (what the night would take), units of each. */
export function frozenOut(S: State, hands = true): Partial<Record<Supply, number>> {
  const out: Partial<Record<Supply, number>> = {};
  const add = (it: Item | null | undefined) => {
    if (!it || !isFrozen(it)) return;
    const s = it.t === 'box' ? it.supply : unitSupply(it)!;
    out[s] = (out[s] ?? 0) + (it.t === 'box' ? boxN(it) : 1);
  };
  S.drops.forEach((_, i) => add(dropBox(S, i)));
  for (const l of S.loose ?? []) add(l.item);
  if (hands) for (const p of S.players) add(p.held);
  for (const [id, spots] of Object.entries(S.save.cabs ?? {})) if (CAB_BY_ID[id]?.cold === false) for (const q of spots) for (const it of q ?? []) add(it);
  return out;
}
/** The day is over: what was left out of the cold is thrown away (told in the summary: ShiftStats.spoiled). */
function spoilNight(S: State) {
  for (const l of (S.loose ?? []).filter((q) => q.item.t === 'kit')) takeLoose(S, l);
  for (const p of S.players) if (p.held?.t === 'kit') p.held = null;
  const out = frozenOut(S);
  if (!Object.keys(out).length) return;
  S.shift.spoiled = out;
  S.drops.forEach((_, i) => { if (isFrozen(dropBox(S, i))) setDrop(S, i, null); });
  for (const l of (S.loose ?? []).filter((q) => isFrozen(q.item))) takeLoose(S, l);
  for (const p of S.players) if (isFrozen(p.held)) p.held = null;
  for (const [id, spots] of Object.entries(S.save.cabs ?? {})) if (CAB_BY_ID[id]?.cold === false) spots.forEach((q, i) => { if (q) spots[i] = q.filter((it) => !isFrozen(it)); });
}

// ------------------------------------------------------------------ cartons on cartons (user s51: "not to mention stacking a few")
// A carton put down on another one stands on it (`Loose.on`). Taking one out of the middle: the ones above come down.
/** How many cartons stand on each other at most: on a counter / on the floor. */
const PILE = [2, 4];
const pileOver = (S: State, l: Loose) => (S.loose ?? []).find((q) => q.on === l.id);
/** Can a carton go on top of this one? (nothing on it yet, not too high) */
function pileFits(S: State, l: Loose, h: Item | null | undefined): boolean {
  if (h?.t !== 'box' || l.item.t !== 'box' || pileOver(S, l)) return false;
  let n = 1, q: Loose | undefined = l;
  while (q?.on !== undefined && n < 9) { const on: number = q.on; q = (S.loose ?? []).find((x) => x.id === on); if (q) n++; }
  return l.y >= 0 && n < PILE[(q ?? l).y > 0 ? 0 : 1];
}
/** Takes a thing that was put down away; cartons that stood on it come down one. */
function takeLoose(S: State, l: Loose) {
  S.loose = (S.loose ?? []).filter((q) => q !== l);
  const up = S.loose.find((q) => q.on === l.id);
  if (!up) return;
  if (l.on === undefined) delete up.on; else up.on = l.on;
  for (let q: Loose | undefined = up, n = 0; q && n < 9; n++) { q.y -= CARTON.h; const id: number = q.id; q = S.loose.find((x) => x.on === id); }
}
/** Keeps every container's count (for the view) equal to the stock it stands for. */
function syncKits(S: State) {
  const set = (it: Item | null | undefined) => { if (it?.t === 'kit') it.n = S.save.stock[it.s] ?? 0; };
  for (const p of S.players) set(p.held);
  for (const l of S.loose ?? []) set(l.item);
}

/** How many units of the held box fit into the station's stock (truck + outside storage). */
function unpackRoom(S: State, b: Box) { return Math.max(0, Math.min(boxN(b), capOf(S, b.supply) - (S.save.stock[b.supply] ?? 0))); }

/** Prompt for a box target (a box on the floor / counter or at the back door) with `h` in the hands. */
function boxTargetPrompt(h: Item | null, b: Box, pickLabel: string): Prompt | null {
  const H = HE.p, q = SUPPLIES[b.supply].qty, n = boxN(b), name = SUPPLIES[b.supply].he;
  if (!h) {
    const r: Prompt = { main: `${pickLabel} ${name} (${LTR(String(n))})` };
    if (unitOf(b.supply) && n > 0) r.alt = H.takeOne(name);
    return r;
  }
  if (h.t === 'box' && h.supply === b.supply) {
    const r: Prompt = {};
    if (boxN(h) > 0 && n < q) r.main = H.pourBox(Math.min(boxN(h), q - n));
    if (n > 0 && boxN(h) < q) r.alt = H.fillFromBox(Math.min(n, q - boxN(h)));
    return r.main || r.alt ? r : { info: H.boxFull };
  }
  if (unitSupply(h) === b.supply) return n < q ? { main: H.putBack } : { info: H.boxFull };
  return null;
}
/** Use on a box target: pick it up / take one out / pour boxes into each other / put a piece back. `set` stores
 *  the target box again (null = it's gone: picked up or emptied). */
function useBoxTarget(S: State, p: Player, b: Box, alt: boolean, set: (b: Box | null) => void) {
  const h = p.held, q = SUPPLIES[b.supply].qty, n = boxN(b);
  if (!h) {
    if (!alt) { p.held = b; set(null); return; }
    const u = unitOf(b.supply);
    if (!u || n <= 0) return;
    p.held = u; b.n = n - 1; set(b.n > 0 ? b : null);
    return;
  }
  if (h.t === 'box' && h.supply === b.supply) {
    const [from, to] = alt ? [b, h] : [h, b];
    const k = Math.min(boxN(from), q - boxN(to));
    if (k <= 0) return;
    from.n = boxN(from) - k; to.n = boxN(to) + k;
    if (boxN(h) <= 0) p.held = null;
    set(boxN(b) > 0 ? b : null);
    fx(S, 'box', undefined, p.id);
    return;
  }
  if (!alt && unitSupply(h) === b.supply && n < q) { b.n = n + 1; p.held = null; set(b); }
}
/** Falafel corner state (absent in a snapshot from an older build). */
function corner(S: State) {
  S.pita ??= { open: false, layers: [] };
  S.ffryer ??= { state: 'empty', t: 0 };
  S.fballs ??= 0;
  S.spit ??= { meat: 0, t: 0 };
  S.shaw ??= 0;
  return S;
}
/** A layer's stock: pans draw from supplies, the falafel pan from the fried balls, the shawarma pan from the spit. */
const layerStock = (S: State, l: Layer) => (l === 'falafel' ? S.fballs ?? 0 : l === 'shawarma' ? S.shaw ?? 0 : S.save.stock[LAYERS[l].supply!] ?? 0);
/** The right-click label for taking layer l off a board: a sauce goes to the trash. */
const offLayer = (l: Layer) => `${HE.p.takeOff} ${LAYERS[l].he}${SAUCES.includes(l) ? ` ${HE.p.toTrash}` : ''}`;
/** A layer taken off a burger / pita goes back where it came from; a sauce / spread is gone (user s35). */
function layerBack(S: State, l: Layer) { if (!SAUCES.includes(l)) layerAdd(S, l, 1); }
/** k portions of layer l into (k < 0: out of) its pan. */
function layerAdd(S: State, l: Layer, k: number) {
  if (l === 'falafel') S.fballs = (S.fballs ?? 0) + k;
  else if (l === 'shawarma') S.shaw = (S.shaw ?? 0) + k;
  else if (LAYERS[l].supply) S.save.stock[LAYERS[l].supply!] += k;
}

// ------------------------------------------------------------------ building (user s45: "a click on the pan = it goes straight into the burger you're building")
// The paper is laid down by hand anywhere on a counter (that's the burger being built). After that nothing goes
// through the hands: a click on the bun basket puts the bottom bun on it (then the top bun), a click on a topping's pan
// / a sauce's bottle puts one portion on it, a click on a ready patty on the grill flips it straight on. The pita board
// works the same (its paper, a pita from the pile, the fillings from their pans). Right click on the burger takes the
// last thing off (a topping back into its pan, a sauce scraped off, meat into the hand).
/** The burger chef p is building: the sheet they last laid down / touched if it's still open and in reach, else the
 *  nearest open one in reach (not one another chef is on). Null = none (a click on a pan does nothing). */
/** How far the chef's own open burger still takes a click on a pan / the grill / the bun basket (m). */
const BUILD_REACH = 3.4;
export function activeBuild(S: State, p: Player): Loose | null {
  const open = (l: Loose | undefined): l is Loose => !!l && l.item.t === 'build' && !l.item.bd.closed && canReachLoose(p, l);
  const mine = (S.loose ?? []).find((l) => l.id === p.bld);
  // the chef's own burger stays the one being built across the kitchen (grill → pans → the burger on the other counter)
  if (mine && mine.item.t === 'build' && !mine.item.bd.closed && !p.penance && insideTruck(p.x, p.z) === (mine.y >= 0)
    && Math.hypot(mine.x - p.x, mine.z - p.z) <= BUILD_REACH) return mine;
  let best: Loose | null = null, bd = 1e9;
  for (const l of S.loose ?? []) {
    if (!open(l) || S.players.some((q) => q !== p && q.bld === l.id)) continue;
    const d = Math.hypot(l.x - p.x, l.z - p.z);
    if (d < bd) { bd = d; best = l; }
  }
  return best;
}
const buildOf = (lo: Loose) => (lo.item as Extract<Item, { t: 'build' }>).bd;
/** The burger a ready patty from the grill goes straight onto (open, with its bottom bun), or null (into the hand). */
const pattyTo = (S: State, p: Player) => { const lo = activeBuild(S, p); return lo && buildOf(lo).base === 'bun' ? lo : null; };
/** What a click on the bun basket does to the burger being built: the bottom bun, the top bun, or nothing. */
function bunFor(S: State, p: Player): { lo: Loose; top: boolean } | null {
  const lo = activeBuild(S, p);
  if (!lo || S.save.stock.buns <= 0) return null;
  const bd = buildOf(lo);
  if (bd.base === 'none') return { lo, top: false };
  return bd.layers.length ? { lo, top: true } : null;
}
/** The burger a topping from a pan would go on now (open, with its bottom bun), or null. */
function toppingFor(S: State, p: Player, l: Layer): Loose | null {
  const lo = activeBuild(S, p);
  return lo && buildOf(lo).base === 'bun' && layerStock(S, l) > 0 ? lo : null;
}
/** The pita a filling from a pan would go into now (open on the board, not wrapped), or null. */
const pitaOpen = (S: State) => { const pt = corner(S).pita; return pt.open && !pt.wrapped; };
/** A pan of topping l (the burger rack or the pita corner's): the prompt. */
function panPrompt(S: State, p: Player, l: Layer, h: Item | null, pita: boolean): Prompt | null {
  const H = HE.p, name = LAYERS[l].he;
  if (h?.t === 'part' && h.l === l) return { main: H.partBack }; // (one from a carton by hand: back in its pan)
  if (h?.t === 'bottle' && h.l === l) return { main: H.bottleBack }; // (an older snapshot)
  const ok = pita ? pitaOpen(S) && layerStock(S, l) > 0 : !!toppingFor(S, p, l);
  return ok ? { main: `${H.add} ${name}` } : {};
}
function panUse(S: State, p: Player, st: Station, l: Layer, pita: boolean) {
  const h = p.held;
  if ((h?.t === 'part' || h?.t === 'bottle') && h.l === l) { if (h.t === 'part') layerAdd(S, l, 1); p.held = null; return; }
  if (pita) {
    if (!pitaOpen(S) || layerStock(S, l) <= 0) return;
    layerAdd(S, l, -1); corner(S).pita.layers.push(l);
    addFx(S, p, st.id, 'pboard', l);
    return;
  }
  const lo = toppingFor(S, p, l);
  if (!lo) return;
  layerAdd(S, l, -1); buildOf(lo).layers.push(l); p.bld = lo.id;
  addFx(S, p, st.id, `L${lo.id}`, l);
}
function addFx(S: State, p: Player, from: string, to: string, l: Layer | 'bun') {
  ev(S, { e: 'add', pid: p.id, from, to, l });
  if (l !== 'bun' && SAUCES.includes(l)) fx(S, 'squirt', to);
}
/** The bun basket: the bottom bun onto the burger being built, then the top bun. */
function bunUse(S: State, p: Player, st: Station) {
  const h = p.held;
  if (h?.t === 'bun') { S.save.stock.buns++; p.held = null; return; } // (one by hand from a carton: back in the basket)
  const b = bunFor(S, p);
  if (!b) return;
  const bd = buildOf(b.lo);
  S.save.stock.buns--;
  if (b.top) bd.closed = true; else { Object.assign(bd, emptyBoard(), { paper: true, base: 'bun' }); fixBad(bd); }
  p.bld = b.lo.id;
  addFx(S, p, st.id, `L${b.lo.id}`, 'bun');
}
/** The right-click label on an assembly tray: what comes off next (top bun → last topping → bun → paper). */
function boardOff(bd: Board): string | undefined {
  const H = HE.p;
  if (bd.closed) return `${H.takeOff} ${H.topBun}`;
  if (bd.layers.length) return offLayer(bd.layers[bd.layers.length - 1]);
  if (bd.base !== 'none') return `${H.takeOff} ${H.bun}`;
  return bd.paper ? `${H.takeOff} ${H.paper}` : undefined;
}
/** A wrapped burger opened up where it lies: its paper and the stack, closed (the raw / burnt parts still bad). */
function unwrapped(h: Extract<Item, { t: 'burger' }>): Extract<Item, { t: 'build' }> {
  const bd: Board = Object.assign(emptyBoard(), { paper: true, base: 'bun' as const, layers: [...h.layers], closed: true, badIdx: [...(h.bad ?? [])] });
  fixBad(bd);
  return { t: 'build', bd };
}
/** The layer a carton of `sup` adds to a burger (cheese, pickles, ketchup…), if any. */
const layerOfSupply = (sup: Supply) => (Object.keys(LAYERS) as Layer[]).find((k) => LAYERS[k].supply === sup && !BIN_PATTY.includes(k)) ?? null;
const BIN_PATTY: Layer[] = ['patty', 'bacon'];
/** A burger on its sheet: bottom bun / toppings come from the pans (a click there), meat from the hands; a click wraps
 *  it once the top bun is on (it stays there, wrapped) → a click lifts it. Right click = the last thing off. */
function buildPrompt(S: State, bd: Board, h: Item | null): Prompt | null {
  const H = HE.p, off = bd.base === 'none' ? undefined : boardOff(bd);
  if (bd.closed) return h ? null : { main: H.wrap, alt: off };
  if (h?.t === 'box') { // a carton: one bun / one portion of a topping straight on (user s45: every carton works the same)
    const l = layerOfSupply(h.supply);
    if (h.supply === 'buns') return bd.base === 'none' || bd.layers.length ? { main: bd.base === 'none' ? H.putBun : H.bunTop } : {};
    return l && bd.base === 'bun' ? { main: `${H.add} ${LAYERS[l].he}` } : null;
  }
  if (bd.base === 'none') {
    if (h?.t === 'bun') return { main: H.putBun };
    if (h) return null;
    return { main: H.paperUp, alt: off };
  }
  if (h?.t === 'meat') return { main: `${H.add} ${LAYERS[h.what].he}` };
  if (h?.t === 'part') return { main: `${H.add} ${LAYERS[h.l].he}` };
  if (h?.t === 'bottle') return squeezePrompt(S, h.l);
  if (h?.t === 'bun') return bd.layers.length ? { main: H.bunTop } : {};
  if (h) return null;
  return { main: H.buildHere, alt: off }; // a click makes it the burger the pans add to (user s45)
}
function buildUse(S: State, p: Player, lo: Loose, alt: boolean) {
  const bd = buildOf(lo), h = p.held, at = `L${lo.id}`;
  p.bld = lo.id;
  if (!h && alt) { takeOff(S, p, bd); return; }
  if (h?.t === 'box') {
    const l = layerOfSupply(h.supply), n = boxN(h);
    if (n <= 0) return;
    if (h.supply === 'buns') {
      if (bd.base === 'none') Object.assign(bd, emptyBoard(), { paper: true, base: 'bun' });
      else if (bd.layers.length) bd.closed = true;
      else return;
    } else if (l && bd.base === 'bun') bd.layers.push(l);
    else return;
    h.n = n - 1;
    if (h.n <= 0) p.held = null;
    if (l && SAUCES.includes(l)) fx(S, 'squirt', at);
    return;
  }
  if (bd.base === 'none' && !h) { S.loose = S.loose.filter((l) => l !== lo); p.held = { t: 'paper' }; return; } // the empty sheet back into the hand
  if (bd.closed) {
    if (h) return;
    // a wrong / raw / burnt build still wraps, it just won't match any ticket ("wrong build = voided time")
    score(S, p.id, bd.bad ? 'wrong' : 'burgers');
    const b: Extract<Item, { t: 'burger' }> = { t: 'burger', layers: [...bd.layers] };
    if (bd.badIdx?.length) b.bad = [...bd.badIdx];
    lo.item = b; // wrapped, still lying there: the next click lifts it
    fx(S, 'wrap', at);
    return;
  }
  if (bd.base === 'none') {
    if (h?.t !== 'bun') return;
    Object.assign(bd, emptyBoard(), { paper: true, base: 'bun' });
    fixBad(bd);
    p.held = null;
    return;
  }
  if (h?.t === 'meat') { meatOn(bd, h); p.held = null; return; }
  if (h?.t === 'bun' && bd.layers.length) { bd.closed = true; p.held = null; return; } // the top bun
  addFromHand(S, p, bd.layers, at);
}
/** A patty / bacon onto the burger (a raw / burnt one makes it a bad build). */
function meatOn(bd: Board, m: Extract<Item, { t: 'meat' }>) {
  bd.layers.push(m.what);
  if (meatQ(m) !== 'done') (bd.badIdx ??= []).push(bd.layers.length - 1);
  fixBad(bd);
}
/** A squeeze of the held bottle: the prompt (one portion of its stock). */
const squeezePrompt = (S: State, l: Layer): Prompt => (layerStock(S, l) > 0 ? { main: HE.p.squeeze(LAYERS[l].he) } : { info: HE.p.bottleEmpty(LAYERS[l].he) });
/** Something from the hands onto the open burger / pita: a portion, a squeeze of the bottle (true = it went on). */
function addFromHand(S: State, p: Player, layers: Layer[], at: string): boolean {
  const h = p.held;
  if (h?.t === 'part') { layers.push(h.l); p.held = null; return true; }
  if (h?.t === 'bottle' && layerStock(S, h.l) > 0) { layerAdd(S, h.l, -1); layers.push(h.l); fx(S, 'squirt', at); return true; }
  return false;
}
/** The spit's state for prompts / gauges: 'empty' | 'roast' (not ready yet) | 'ready' | 'burnt' (the outer layer). */
export function spitState(S: State): 'empty' | 'roast' | 'ready' | 'burnt' {
  const sp = S.spit;
  if (!sp?.meat) return 'empty';
  return sp.t < T.spitCook ? 'roast' : sp.t < T.spitCook + T.spitBurn ? 'ready' : 'burnt';
}

export function canReach(S: State, p: Player, st: Station) {
  if (!stationOn(S, st) || p.penance) return false; // community service: hands off everything until it's done
  const inside = insideTruck(p.x, p.z);
  if ((st.inside ?? true) !== inside) return false;
  if (st.crew && !inCaravan(p.x, p.z)) return false; // the crew caravan's things: only from inside it
  if (st.kind === 'tv' && p.sit != null) return true; // the remote control, from the couch
  if ((st.kind === 'seat' || st.kind === 'wheel') && !inCab(p.x, p.z) && !CAB_SEATS.includes(p.sit ?? -1)) return false; // user s41b: through the cab's doorway first, never through its wall
  const D = st.kind === 'door' ? DOORS[st.arg!] : undefined;
  if (D) return Math.hypot(Math.max(0, Math.abs(p.x - D.x) - D.w / 2), D.z - p.z) <= T.reach + 0.35; // anywhere on it (user s51)
  const dk = st.kind === 'cab' || st.kind === 'kit' ? doorOf(st) : null; // on a shelf behind a door: as far as the door
  if (dk && DOORS[dk]) return Math.hypot(Math.max(0, Math.abs(p.x - DOORS[dk].x) - DOORS[dk].w / 2), DOORS[dk].z - p.z) <= T.reach + 0.35;
  const d = Math.hypot(st.x - p.x, st.z - p.z);
  if (st.kind === 'trash') return d <= 1.05; // the bin: right next to it (user s41b: food went in by mistake from afar)
  return d <= T.reach + 0.35;
}

// ------------------------------------------------------------------ putting things down anywhere
/** Height (above the kitchen floor) of the surface at x, z: a counter top, the floor, or null (not inside). */
export function surfaceAt(x: number, z: number): number | null {
  const t = TRUCK;
  if (x < t.minX + 0.06 || x > t.maxX - 0.06) return null;
  if (z > t.minZ + 0.06 && z < t.backFront - 0.04) return t.counterH;
  if (z > t.hatchFront + 0.04 && z < t.maxZ - 0.06) return t.counterH;
  if (z >= t.backFront && z <= t.hatchFront) return 0;
  return null;
}
/** How close to a machine's point on the counter nothing can be put down (others: 0.1, right on it), plus the thing's
 *  own footprint. */
const BLOCK: Partial<Record<Station['kind'], number>> = { fryer: 0.22, ffryer: 0.26, frytray: 0.2, spit: 0.22, softserve: 0.16, register: 0.2, pass: 0.15, trays: 0.17, pboard: 0.25, nozzle: 0.12, ice: 0.12, printer: 0.12, paper: 0.09, pitas: 0.1, fryboxes: 0.08, cups: 0.07, cones: 0.07, kit: 0.15 };
/** How much room a thing takes on a counter (a radius, m): two things never overlap (user s45: "anywhere free, just
 *  not on top of other things"). */
export function footR(it: Item): number {
  switch (it.t) {
    case 'box': return CARTON.w / 2;
    case 'kit': return 0.17;
    case 'build': case 'burger': case 'paper': case 'tray': case 'order': return 0.12;
    case 'pita': case 'flatbread': return 0.1;
    case 'cup': case 'cone': case 'frybox': case 'fries': case 'slip': case 'bottle': case 'part': return 0.05;
    default: return 0.08;
  }
}
/** The pan racks standing on the back counter (the burger rack, the pita corner's): x0, z0, x1, z1. */
function racks(S: State): [number, number, number, number][] {
  const out: [number, number, number, number][] = [];
  for (const kind of ['bin', 'pbin'] as const) {
    const on = STATIONS.filter((st) => st.kind === kind && stationOn(S, st));
    if (!on.length) continue;
    const xs = on.map((st) => st.x), z = on[0].z, dx = kind === 'bin' ? BIN_DX : PBIN_DX;
    out.push([Math.min(...xs) - dx / 2 - 0.03, z - BIN_RACK.d / 2 - 0.02, Math.max(...xs) + dx / 2 + 0.03, z + BIN_RACK.d / 2 + 0.02]);
  }
  return out;
}
/** Where a click would put the held thing down for a crosshair at x, z (user s45: anywhere on a counter / the floor
 *  that's free: not on a machine, a rack or another thing; user s46: no assembly trays, the paper goes on the counter), or null. */
export function placeSpot(S: State, p: Player, x: number, z: number): { x: number; y: number; z: number } | null {
  if (!p.held || tool(p.held) || p.held.t === 'vessel' || !insideTruck(p.x, p.z)) return null;
  const y = surfaceAt(x, z);
  if (y === null || Math.hypot(x - p.x, z - p.z) > T.reach + 0.5) return null;
  if ((S.loose ?? []).length >= 40) return null;
  const held = p.held, r = footR(held), m = held.t === 'box' ? 0 : r * 0.7;
  // right where the crosshair is, or a hand's width beside it when something is in the way (user s51)
  const at = (x: number, z: number) => {
    if (y > 0) { // the whole thing stays on the counter: nudged in from its edge
      const [z0, z1] = z < 0 ? [TRUCK.minZ, TRUCK.backFront] : [TRUCK.hatchFront, TRUCK.maxZ], mx = m || CARTON.w / 2, mz = m || CARTON.d / 2;
      z = Math.max(z0 + mz, Math.min(z1 - mz, z)); x = Math.max(TRUCK.minX + mx, Math.min(TRUCK.maxX - mx, x));
      if (Math.abs(x - GRILL.x) < GRILL.w / 2 + r * 0.6 && Math.abs(z - GRILL.z) < GRILL.d / 2 + r * 0.6) return null; // not on the hot plate
      if (racks(S).some(([x0, z0, x1, z1]) => x > x0 - r * 0.6 && x < x1 + r * 0.6 && z > z0 - r * 0.6 && z < z1 + r * 0.6)) return null;
      const onTop = (st: Station) => (st.inside ?? true) && st.y > TRUCK.counterH - 0.12 && st.y < TRUCK.counterH + 0.5 && stationOn(S, st);
      // (a serving place is just counter until a tray stands on it: user s51 "I couldn't put boxes there at all")
      if (STATIONS.some((st) => st.kind !== 'grill' && st.kind !== 'bin' && st.kind !== 'pbin' && (st.kind !== 'pass' || S.pass[+st.arg!]) && Math.hypot(st.x - x, st.z - z) < (BLOCK[st.kind] ?? 0.1) + r * 0.6 && onTop(st))) return null;
    }
    const hits = (l: Loose) => (l.item.t === 'box' && held.t === 'box' ? Math.abs(l.x - x) < CARTON.w + 0.005 && Math.abs(l.z - z) < CARTON.d + 0.004 : Math.hypot(l.x - x, l.z - z) < footR(l.item) + r - 0.02);
    if ((S.loose ?? []).some((l) => l.y >= 0 && (surfaceAt(l.x, l.z) ?? 0) === y && hits(l))) return null;
    return { x, y, z };
  };
  const here = at(x, z);
  if (here) return here;
  for (const d of [0.05, 0.1, 0.15, 0.2]) for (let k = 0; k < 8; k++) {
    const a = (k * Math.PI) / 4, nx = x + Math.cos(a) * d, nz = z + Math.sin(a) * d, q = surfaceAt(nx, nz) === y ? at(nx, nz) : null;
    if (q) return q;
  }
  return null;
}
/** Is a place on the serving counter free of things put down on it (cartons may stand there: user s51)? */
const passClear = (S: State, st: Station) => !(S.loose ?? []).some((l) => l.y > 0 && Math.abs(l.x - st.x) < 0.13 + footR(l.item) && Math.abs(l.z - st.z) < 0.1 + footR(l.item));
/** Can this player put what they hold down at x, z? (in reach, on a surface, not on a machine or on another item) */
export const canPlace = (S: State, p: Player, x: number, z: number) => !!placeSpot(S, p, x, z);
const spillOf = (S: State, id: string) => (id[0] === 'P' ? (S.spills ?? []).find((q) => q.id === +id.slice(1)) : undefined);
export function canReachSpill(p: Player, q: Spill) { return !p.penance && insideTruck(p.x, p.z) === q.inside && Math.hypot(q.x - p.x, q.z - p.z) <= T.reach + 0.2; }
const looseOf = (S: State, id: string) => (id[0] === 'L' ? (S.loose ?? []).find((l) => l.id === +id.slice(1)) : undefined);
export function canReachLoose(p: Player, l: Loose) { return !p.penance && insideTruck(p.x, p.z) === (l.y >= 0) && Math.hypot(l.x - p.x, l.z - p.z) <= T.reach + 0.45; }

// ------------------------------------------------------------------ prompts
export interface Prompt { main?: string; alt?: string; hold?: string; info?: string }

export function prompt(S: State, pid: string, id: string): Prompt | null {
  syncLayout(S);
  if (S.players.find((q) => q.id === pid)?.dead) return null; // lying in the blood
  const sp = spillOf(S, id);
  if (sp) {
    const pl = S.players.find((q) => q.id === pid);
    if (!pl) return null;
    return pl.held?.t === 'mop' ? { hold: HE.p.mopUp } : { info: HE.p.needMop };
  }
  const gl = gullOf(S, id);
  if (gl) {
    const pl = S.players.find((q) => q.id === pid);
    return pl && canReachGull(S, pl, gl) ? { main: HE.p.shoo } : null;
  }
  const cu = custOf(S, id);
  if (cu) {
    const pl = S.players.find((q) => q.id === pid);
    if (!pl || !canSlap(pl, cu, S.time)) return null;
    return pl.held ? { info: HE.p.slapHands } : { main: HE.p.slap };
  }
  const lo = looseOf(S, id);
  if (lo) {
    const pl = S.players.find((q) => q.id === pid);
    if (!pl) return null;
    if (lo.item.t === 'box') {
      if (pl.held?.t === 'box') { const r = stackPrompt(pl.held, lo.item, pileFits(S, lo, pl.held)); return r.main || r.alt ? r : null; }
      return boxTargetPrompt(pl.held, lo.item, HE.p.lift);
    }
    if (lo.item.t === 'kit') { // the kitchen's tray / crate put down somewhere: lift it, one piece out, a piece back
      const s = lo.item.s, n = S.save.stock[s] ?? 0;
      if (pl.held) return unitSupply(pl.held) === s ? { main: HE.p.pieceBack(s) } : null;
      return n > 0 ? { main: HE.p.pickUp, alt: HE.p.takePiece(s) } : { main: HE.p.pickUp };
    }
    if (lo.item.t === 'build') return buildPrompt(S, lo.item.bd, pl.held);
    if (pl.held) return null;
    return lo.item.t === 'burger' ? { main: HE.p.pickUp, alt: HE.p.unwrap } : { main: HE.p.pickUp };
  }
  const p = S.players.find((q) => q.id === pid), st = STATION_BY_ID[id];
  if (!p || !st || !stationOn(S, st)) return null;
  const h = p.held, stock = S.save.stock, H = HE.p;
  const dr = doorOf(st);
  if (dr && !S.doors?.[dr]) return { main: H.openDoor }; // behind a shut door: a click opens it (user s50)
  if (st.kind === 'door') return { main: S.doors?.[st.arg!] ? H.closeDoor : H.openDoor };
  if (h?.t === 'box' && st.kind !== 'drop' && S.phase === 'staff') return st.kind === 'store' || st.kind === 'locker' || unpacksAt(S, h.supply, st) || boxDirect(S, st, h) ? { info: H.staffBoxes } : null;
  if (h?.t === 'box' && st.kind !== 'drop') {
    // a carton: one unit straight into a machine (left), and / or unpack it into the station's stock
    const direct = boxDirect(S, st, h);
    if (unpacksAt(S, h.supply, st)) {
      const have = stock[h.supply] ?? 0, cap = capOf(S, h.supply), s = SUPPLIES[h.supply], k = unpackRoom(S, h);
      const un = k <= 0 ? undefined : k < boxN(h) ? H.unpackSome(s.he, k) : `${H.unpack} ${s.he}`;
      if (direct) return { main: direct, alt: un };
      return un ? { main: un } : { info: H.full(s.he, have, cap) };
    }
    if (direct) return { main: direct };
  }
  if (h?.t === 'kit' && st.kind !== 'kit') {
    // the kitchen's tray / crate in the hands: one unit straight into the machine
    const direct = directPrompt(S, st, h.s);
    if (direct) return stock[h.s] > 0 ? { main: direct } : { info: H.kitEmpty(H.kit[h.s]) };
  }
  if (h?.t === 'piece') { const d = directPrompt(S, st, h.s); if (d) return { main: d }; } // one bag / tub / cone by hand
  switch (st.kind) {
    case 'register': {
      if (S.phase === 'staff') return S.staff?.cook === pid ? staffOrderPrompt(S, p) : null;
      const c = customerAtRegister(S);
      if (!c) return { info: S.phase === 'prep' ? H.closed : H.noCustomer };
      return { main: H.takeOrder };
    }
    case 'sign':
      if (S.phase === 'prep') return { main: S.save.cards?.length ? H.cardFirst : H.open };
      if (S.phase === 'closing') return staffReady(S) ? { main: Object.keys(frozenOut(S)).length ? H.staffFrozen : H.staffStart } : { info: H.lastCustomers };
      if (S.phase === 'staff') return { info: H.staffOn };
      return { info: S.phase === 'open' ? H.isOpen : H.isClosed };
    case 'kiosk': return S.phase === 'staff' ? staffOrderPrompt(S, p) : null;
    case 'basket': {
      if (S.phase !== 'staff' || S.staff?.sub !== 'cook') return null;
      const k = st.arg!;
      if (k === 'joint') return (p.joints ?? 0) >= POCKET_JOINTS ? { info: H.pocketFull } : { main: H.basket.joint };
      if (!h) return { main: H.basket[k] };
      if (h.t === 'throw' && h.what === k && h.n < (STAFF.ammo[k] ?? 1)) return { main: H.basketMore };
      if (h.t === 'spray' && k === 'spray' && h.n < STAFF.sprayUses) return { main: H.basketMore };
      return { info: H.basketName[k] };
    }
    case 'gun': {
      if (!rangeOn(S)) return null;
      const g = st.arg!, name = HE.items.gun[g];
      if (p.gunBan) return { info: H.rifleBanned };
      if (!h) return { main: H.gunTake(name) };
      if (h.t === 'gun') return h.g === g ? { alt: H.gunBack(name) } : { alt: H.gunSwap(name) }; // (left click keeps shooting)
      return { info: name };
    }
    case 'launch':
      if (!rangeOn(S)) return null;
      if (S.range?.launchAt !== undefined && S.time - S.range.launchAt < RANGE.launchGap) return { info: H.launchWait };
      return h?.t === 'gun' ? { alt: H.launch } : { main: H.launch }; // armed: right click (left click shoots)
    case 'horn': return S.phase === 'staff' && S.staff?.sub === 'cook' ? { main: H.horn } : null;
    case 'bell': return S.phase === 'staff' && S.staff?.sub === 'cook' ? { main: H.bell } : null;
    case 'push': {
      if (S.phase !== 'staff' || S.staff?.sub !== 'cook') return null;
      return h ? { info: H.pushHands } : { hold: H.push };
    }
    case 'tablet': return { main: H.tablet };
    case 'couch': case 'seat': {
      const i = +st.arg!;
      if (p.sit === i) return { info: HE.crew.stand };
      if (S.players.some((q) => q.sit === i)) return { info: HE.crew.taken };
      return { main: st.kind === 'couch' ? HE.crew.sit : i === CAB_SEATS[0] ? HE.cab.driver : HE.cab.passenger };
    }
    case 'wheel': return { main: HE.cab.honk };
    case 'coffee': {
      const C = HE.crew, cf = S.coffee;
      if (cf) {
        const left = CREW.brew - (S.time - cf.t);
        if (left > 0) return { info: C.brewing(Math.ceil(left)) };
        return cf.pid === pid ? (h ? { info: C.drink } : { main: C.drink }) : { info: C.notYours };
      }
      const b = coffeeBlock(S, p);
      if (b) return { info: b.why === 'cap' ? C.cap(CREW.perShift) : C.wait(b.secs) };
      return h ? null : { main: C.brew };
    }
    case 'tv': return (S.tv ?? 0) ? { main: HE.crew.tvNext, alt: HE.crew.tvOff } : { main: HE.crew.tvOn };
    case 'radio': {
      if (!RADIO.length) return { info: HE.crew.noSongs };
      return { main: HE.crew.radioOpen, alt: S.radio?.on ? HE.crew.radioOff : HE.crew.radioOn };
    }
    case 'store': {
      const k = OUTSIDE[st.arg!]?.stores ?? [];
      return { info: H.store[k.length > 1 ? 'all' : k[0]] };
    }
    case 'locker': {
      const i = +st.arg!;
      if (i === slotOf(pid)) {
        // your own locker: dress up, or fill your pocket from the crew's cigarettes kept in the lockers
        const r: Prompt = { main: H.locker };
        const have = p.cigs ?? 0;
        if (have < POCKET_CIGS && stock.cigs > 0 && S.phase !== 'staff') r.alt = H.takeCigs(Math.min(stock.cigs, POCKET_CIGS - have));
        return r;
      }
      const o = S.players.find((q) => slotOf(q.id) === i);
      return { info: o ? H.lockerOf(o.name) : H.lockerFree };
    }
    case 'trash': {
      // user s50: it fills up; empty hands take the bag out (to the big bin outside), a full one takes nothing more
      const n = S.save.trash ?? 0, full = trashFull(S);
      if (!h) return n > 0 ? { main: H.bagOut } : { info: H.trashInfo };
      if (h.t === 'vessel') return !h.n ? { info: H.vesselHome[vesselKind(h.m)] } : full ? { info: H.trashFull } : { main: H.trash };
      if (h.t === 'bottle') return { info: H.bottleHome };
      if (h.t === 'tray') return { info: H.trayKeep };
      if (h.t === 'kit') return { info: H.kitBack(H.kit[h.s]) };
      if (tool(h) || h.t === 'trashbag' || h.t === 'stray') return { info: H.trashInfo };
      return full ? { info: H.trashFull } : { main: H.trash };
    }
    case 'dumpster': return h?.t === 'trashbag' ? { main: H.bagIn } : { info: H.dumpster };
    case 'rifle':
      if (h?.t === 'rifle') return { main: H.rifleBack };
      if (!h && S.rifleHome !== false) return p.gunBan ? { info: H.rifleBanned } : { main: H.rifleTake };
      return null;
    case 'extinguisher':
      if (h?.t === 'extinguisher') return { main: H.extBack };
      if (!h && S.extinguisherHome) return { main: H.extTake };
      return null;
    case 'cab': return cabPrompt(S, st, h);
    case 'kit': {
      // a container's home: pick it up / put it back (a raw piece goes back on it)
      const s = st.arg as KitSupply, name = H.kit[s];
      if (isKitOf(h, s)) return { main: H.kitBack(name) };
      if (h && unitSupply(h) === s) return { main: H.pieceBack(s) };
      if (h) return null;
      const away = kitAway(S, s);
      if (away) return { info: away === 'loose' ? H.kitAway(name) : away.id === pid ? H.kitBack(name) : H.kitWith(name, away.name) };
      return (stock[s] ?? 0) > 0 ? { main: H.kitTake(name, stock[s] ?? 0), alt: H.takePiece(s) } : { main: H.kitTake(name, 0) };
    }
    case 'grill': {
      const g = S.grill[+st.arg!];
      if (S.fire.on) return h?.t === 'extinguisher' ? { hold: H.extinguish } : { info: H.fire };
      if (!g.item) return h?.t === 'meat' ? { main: H.grillPut } : h ? null : { info: H.needTray };
      // user s41b: left click = lift it off (any time), right click = flip it (any time); the gauge says when
      const q = meatQ(g.item), state = HE.meat[q];
      if (q === 'burnt') return { main: H.scrape }; // (user s50) the spatula scrapes it into the trash, whatever's in the hand
      if (h?.t === 'kit') return q === 'done' && pattyTo(S, p) ? { main: `${H.add} ${LAYERS[g.item.what].he}`, alt: H.flip } : { alt: H.flip, info: state }; // the tray in one hand, the spatula in the other
      if (h) return { info: state };
      // ready + a burger being built (with its bun) in reach: the click flips it straight on (user s45)
      if (q === 'done' && pattyTo(S, p)) return { main: `${H.add} ${LAYERS[g.item.what].he}`, alt: H.flip };
      return { main: H.take, alt: H.flip };
    }
    case 'bin': { // a pan on the rack: a click puts one straight on the burger being built (user s45)
      const layer = binLayer(S, st);
      if (!layer) return h?.t === 'part' && xpanTakes(S, st.id, LAYERS[h.l].supply!) ? { main: H.partBack } : {}; // an empty extra pan
      if (layer !== 'bun') return panPrompt(S, p, layer, h, false);
      if (h?.t === 'bun') return { main: H.bunBack };
      const b = bunFor(S, p);
      return b ? { main: b.top ? H.bunTop : H.putBun } : {};
    }
    case 'paper': // a pack of wrapping paper: one sheet into the hand (laid down anywhere on a counter); the pita
      // corner's pack lays it straight on the empty pita board (user s45)
      if (h?.t === 'paper') return { main: H.paperBack };
      if (h) return null;
      if (stock.paper <= 0) return { info: H.noStock(SUPPLIES.paper.he) };
      return st.id === 'ppaper' && !pitaPaper(corner(S).pita) ? { main: H.paperDown } : { main: H.takePaper };
    case 'pitas': { // the pile of pitas: one straight onto the board's paper (user s45)
      if (h?.t === 'flatbread') return { main: H.pitaBack };
      const pt = corner(S).pita;
      return pt.paper && !pt.open && stock.pitas > 0 ? { main: H.openPita } : {};
    }
    case 'fryer': {
      const b = S.baskets[+st.arg!], out = vesselOut(S, st.id as VesselHome);
      if (vesselIn(h, 'fryer')) { // a fries basket in the hands: an empty one hangs back on a fryer that has none
        if (!out) return null;
        return h.n ? { info: h.burnt ? H.burntTrash : H.basketPourFirst } : { main: H.basketBack };
      }
      if (out) return { info: H.vesselWith.fryer(out.name) };
      if (b.state === 'empty') return h ? null : { info: H.needFries };
      const ft = fryT(b.f);
      if (b.t < ft.cook) return { info: H.frying };
      if (h) return { info: H.handsFull };
      return { main: b.t < ft.cook + ft.burn ? H.fryUp : H.fryUpBurnt };
    }
    case 'ffryer': { // the balls fry loose in the oil: the spider fishes them out (it can be away while they fry)
      const f = corner(S).ffryer, out = vesselOut(S, 'ffryer'), ready = f.state === 'cooking' && f.t >= T.falafelCook;
      const up = f.t < T.falafelCook + T.falafelBurn ? H.ballsUp : H.ballsBurnt;
      if (vesselIn(h, 'ffryer')) {
        if (h.n) return { info: h.burnt ? H.burntTrash : H.spiderPourFirst };
        return ready ? { main: up, alt: H.spiderBack } : { main: H.spiderBack };
      }
      if (f.state === 'empty') return h ? null : { info: H.needMix };
      if (f.t < T.falafelCook) return { info: H.frying };
      if (out) return { info: H.vesselWith.ffryer(out.name) };
      if (h) return { info: H.ballsReady };
      return { main: up };
    }
    case 'spit': {
      const ss = spitState(corner(S)), out = vesselOut(S, 'spit');
      const shave = ss === 'ready' ? H.spitShave : H.spitBurnt;
      if (vesselIn(h, 'spit')) {
        if (h.n) return { info: h.burnt ? H.burntTrash : H.spitPanPourFirst };
        return ss === 'ready' || ss === 'burnt' ? { main: shave, alt: H.spitPanBack } : { main: H.spitPanBack };
      }
      if (ss === 'empty') return h ? null : { info: H.needShawarma };
      if (h) return null;
      if (ss === 'roast') return { info: H.spitRoast };
      if (out) return { info: H.vesselWith.spit(out.name) };
      return { main: shave };
    }
    case 'pbin': {
      const l = st.arg as Layer;
      if (l === 'falafel' && vesselIn(h, 'ffryer') && h.n) return h.burnt ? { info: H.burntTrash } : S.fballs >= T.fballsMax ? { info: H.panFull } : { main: H.pourBalls };
      if (l === 'shawarma' && vesselIn(h, 'spit') && h.n) return h.burnt ? { info: H.burntTrash } : (S.shaw ?? 0) >= T.shawMax ? { info: H.panFull } : { main: H.pourShaw };
      return panPrompt(S, p, l, h, true);
    }
    case 'pboard': { // paper → a pita from the pile (opened on it) → fillings from the hands → wrap (right click = last off)
      const pt = corner(S).pita;
      const off = pt.layers.length ? offLayer(pt.layers[pt.layers.length - 1]) : pt.open ? `${H.takeOff} ${H.pita}` : pt.paper ? `${H.takeOff} ${H.paper}` : undefined;
      if (pt.wrapped) return h ? null : { main: H.liftPita, alt: H.unwrap }; // wrapped, still on the board: a click lifts it
      if (!pitaPaper(pt)) {
        if (h?.t === 'pita') return { main: H.unwrap };
        if (h?.t === 'paper') return { main: H.paperDown };
        if (h) return buildPart(h) ? { info: H.needPaperPita } : null;
        return { info: H.needPaperHandPita };
      }
      if (!pt.open) {
        if (h?.t === 'flatbread') return { main: H.openPita };
        if (h?.t === 'paper') return { info: H.paperOn };
        if (h) return buildPart(h) ? { info: H.needPita } : null;
        return { info: H.pitaNext, alt: off };
      }
      if (h?.t === 'part') return { main: `${H.add} ${LAYERS[h.l].he}` };
      if (h?.t === 'bottle') return squeezePrompt(S, h.l);
      if (h) return null;
      return pt.layers.length ? { main: H.wrapPita, alt: off } : { alt: off };
    }
    case 'frytray': { // a well under the heat lamp: a basket poured in (one kind at a time), boxes filled from it
      const n = holdN(S, st.id);
      if (vesselIn(h, 'fryer')) return !h.n ? { info: H.vesselHome.fryer } : h.burnt ? { info: H.burntTrash } : n >= T.frytrayMax ? { info: H.holdFull } : n > 0 && holdF(S, st.id) !== (h.f ?? 'fries') ? { info: H.holdOther } : { main: H.pourFries };
      if (h?.t === 'frybox') return n > 0 ? { main: H.boxFries } : { info: H.noFries };
      if (h) return null;
      return { info: n > 0 ? H.needFrybox : H.noFries };
    }
    case 'fryboxes': // a stack of empty fries boxes
      if (h?.t === 'frybox') return { main: H.fryboxBack };
      if (h) return null;
      return stock.fryboxes > 0 ? { main: H.takeFrybox } : { info: H.noStock(SUPPLIES.fryboxes.he) };
    case 'cups':
      if (h) return null;
      return stock.cups > 0 ? { main: H.takeCup } : { info: H.noStock(SUPPLIES.cups.he) };
    case 'trays': // the stack of empty serving trays (user s50): no stock, they come back washed
      return h?.t === 'stray' ? { main: H.trayBack } : h ? null : { main: H.takeTray };
    case 'ice': { // the fountain's first tap (user s42): an empty cup under it fills with ice over time. User s50: the
      // cup only stands there; a click on the tap starts the ice (right click = the cup back out)
      const tap = S.iceTap, cup = tap?.cup;
      if (cup) {
        if (h) return { info: cup.ice ? H.takeCup : H.icing };
        return tap!.run === false && !cup.ice ? { main: H.ice, alt: H.takeCup } : { main: H.takeCup, info: cup.ice ? undefined : H.icing };
      }
      if (h?.t === 'cup' && !h.ice && h.fill === 0) return { main: H.cupUnder };
      return h ? null : { info: H.needCupIce };
    }
    case 'nozzle': { // user s50: a cup under a tap only stands there; a click on the tap pours (right click = the cup back out)
      const n = S.nozzles[st.arg!], f = st.arg as Flavor;
      if (n.cup) {
        if (h) return null;
        if (n.run === false && n.cup.fill < 1) return stock.syrup > 0 ? { main: `${H.pour} ${FLAVORS[f].he}`, alt: H.takeCup } : { alt: H.takeCup, info: H.noStock(SUPPLIES.syrup.he) };
        return { main: H.takeCup };
      }
      if (h?.t === 'cup' && h.fill < 1 && (!h.flavor || h.flavor === f)) return { main: H.cupUnder };
      return null;
    }
    case 'cones':
      if (h) return null;
      return stock.cones > 0 ? { main: H.takeCone } : { info: H.noStock(SUPPLIES.cones.he) };
    case 'softserve': {
      const s = S.softserve, alt = dishOpen(MENU_BY_ID.chocolate, S.save) && !h ? `${H.flavor}: ${FLAVORS[s.flavor].he}` : undefined;
      if (s.cone) return h ? null : { main: s.cone.fill >= 1 ? H.takeIce : H.filling, alt };
      if (s.cup) return h ? null : { main: s.cup.fill >= 1 ? H.takeCup : H.filling, alt };
      if (h?.t === 'cone' && h.fill === 0) return stock.icemix > 0 ? { main: `${H.fillCone} ${FLAVORS[s.flavor].he}` } : { info: H.noStock(SUPPLIES.icemix.he) };
      // a milkshake (user s48): an empty cup (no ice) under the machine
      if (h?.t === 'cup' && !h.ice && !h.iceK && h.fill === 0 && !h.flavor && dishOpen(MENU_BY_ID.shake, S.save)) return stock.icemix > 0 ? { main: H.shake } : { info: H.noStock(SUPPLIES.icemix.he) };
      return alt ? { alt } : null;
    }
    case 'printer': {
      if (h?.t === 'slip') return { main: H.slipBack };
      if (h) return null;
      const n = (S.slips ?? []).length;
      if (n) return { main: H.takeSlip((S.slips ?? [])[0]) };
      const lostSlip = S.tickets.find((t) => t.status === 'open' && !t.staff && !slipOut(S, t.id));
      return lostSlip ? { main: H.reprint(lostSlip.id) } : { info: H.noSlips };
    }
    case 'pass': {
      const i = +st.arg!, it = S.pass[i], ready = readyTicket(S, p);
      // user s50: an empty serving tray from the stack goes on the pass first, then the receipt on it (a takeaway
      // receipt opens a bag on the bare counter)
      if (!it && h && (h.t === 'stray' || h.t === 'slip' || passable(h)) && !passClear(S, st)) return null; // (a carton stands there)
      if (h?.t === 'slip') {
        if (h.go) return it ? null : stock.bags > 0 ? { main: H.putBag(h.tk) } : { info: H.noStock(SUPPLIES.bags.he) };
        return it?.t === 'stray' ? { main: H.putSlip(h.tk) } : it ? null : { info: H.trayFirst };
      }
      if (h?.t === 'stray') return it ? null : { main: H.putTray };
      if (it?.t === 'stray') return h ? null : { main: H.takeBack };
      if (it?.t === 'order') {
        const done = trayDone(it);
        if (h && passable(h)) {
          if (!trayWants(it, h)) return { info: done ? (it.go ? H.bagFull(it.tk) : H.trayFull(it.tk)) : H.notOnTray(it.tk) };
          const w = trayPlan({ ...it, items: [...it.items, h] })[it.items.length], right = itemMatches(h, it.want[w]);
          return { main: right ? (it.go ? H.inBag(it.tk) : H.onTray(it.tk)) : it.go ? H.inBagWrong(it.tk) : H.onTrayWrong(it.tk) };
        }
        if (h) return null;
        const wrong = wrongDishes(it);
        const off = wrong.length ? H.offWrong : it.items.length ? (it.go ? H.offBag : H.offTray) : H.slipOff;
        if (wrong.length) return { info: H.dishWrong(it.tk, !!it.go), alt: off };
        const left = it.want.length - it.items.length;
        if (it.go) return done ? { info: H.bagWait(it.tk, it.go === 'courier'), alt: off } : { info: H.bagMissing(it.tk, left), alt: off };
        return done ? { info: H.trayWait(it.tk), alt: off } : { info: H.trayMissing(it.tk, left), alt: off };
      }
      const who = ready?.tk.staff ? S.players.find((q) => q.id === ready.tk.staff) : undefined;
      const serve = who ? (who.id === pid ? H.serveMe : H.serveTo(who.name)) : undefined; // (the staff meal; a customer takes their own tray)
      if (h && passable(h)) return it ? (serve ? { main: serve } : null) : { main: H.putPass, alt: serve };
      if (!h && it) return { main: serve ?? H.takeBack, alt: serve ? H.takeBack : undefined };
      if (!h && serve) return { main: serve };
      return null;
    }
    case 'table': {
      const tb = S.tables?.[+st.arg!];
      if (!tb) return null;
      if (h?.t === 'tray') return h.who === pid && freeSeat(S, +st.arg!) >= 0 ? { main: H.sitEat } : { info: H.tableFull };
      return tb.dirty ? (h && h.t !== 'mop' ? { info: H.cleanTable } : { hold: H.cleanTable }) : { info: H.tableClean };
    }
    case 'toilet': {
      const i = +st.arg!, tl = S.toilets?.[i];
      if (!tl) return null;
      if (cabinBusy(S, i)) return { info: H.wcBusy };
      if (!tl.mess.length) return { info: H.wcClean };
      return h?.t === 'mop' ? { hold: H.wcCleanIt(tl.mess.length) } : { info: H.wcNeedMop };
    }
    case 'mop':
      if (h?.t === 'mop') return { main: H.mopBack };
      if (!h && S.mopHome !== false) return { main: H.mopTake };
      return null;
    case 'drop': {
      const i = +st.arg!, b = dropBox(S, i);
      if (b) return boxTargetPrompt(h, b, H.lift);
      if (h?.t === 'box') return { main: H.putBox };
      return null;
    }
  }
  return null;
}

export function customerAtRegister(S: State): Customer | undefined {
  if (S.phase !== 'open' && S.phase !== 'closing') return undefined;
  return S.customers.find((c) => c.phase === 'queue' && c.spot === 0 && !!c.want && Math.hypot(c.x - c.tx, c.z - c.tz) < 0.4);
}

// ------------------------------------------------------------------ actions
/** The shared layout (positions) must match the state's truck size before any rule uses a position. */
export function syncLayout(S: State) {
  const c = has(S, CREW_UP), k = has(S, CORNER_UP), w = wellCount(S.save), gc = has(S, 'grill6') ? 4 : 3, xp = xpanCount(S.save);
  if (TRUCK.size !== (S.size ?? 'S') || CREW_ON.on !== c || CORNER_ON.on !== k || WELLS.n !== w || GRILL.cols !== gc || RACK.n !== xp) setLayout(S.size ?? 'S', c, k, w, gc, xp);
}

/** A client's action is untrusted (sent over the wire): wrong shapes / NaN / Infinity / unknown keys are dropped whole. */
const NUMS: Partial<Record<string, string[]>> = {
  throw: ['dx', 'dy', 'dz'], kick: ['dx', 'dy', 'dz'], spray: ['dx', 'dy', 'dz'], place: ['x', 'z'],
  shoot: ['ox', 'oy', 'oz', 'dx', 'dy', 'dz'], fix: ['slot', 'k', 'i'],
};
const own = (o: object, k: unknown) => typeof k === 'string' && Object.prototype.hasOwnProperty.call(o, k);
function sane(A: unknown): A is Action {
  if (!A || typeof A !== 'object' || typeof (A as { a?: unknown }).a !== 'string') return false;
  const X = A as Record<string, unknown>;
  for (const v of Object.values(X)) if (typeof v === 'number' && !Number.isFinite(v)) return false;
  for (const k of NUMS[X.a as string] ?? []) if (typeof X[k] !== 'number') return false;
  if (X.id !== undefined && typeof X.id !== 'string' && !(X.id === null && X.a === 'emote')) return false;
  if ((X.a === 'use' || X.a === 'holdStart' || X.a === 'menu' || X.a === 'card') && typeof X.id !== 'string') return false;
  if (typeof X.id === 'string' && X.id in Object.prototype) return false; // ('constructor', '__proto__'…)
  if (X.a === 'cart') {
    const it = X.items, up = X.ups;
    if (!it || typeof it !== 'object' || Array.isArray(it) || !Object.entries(it).every(([k, n]) => own(SUPPLIES, k) && Number.isInteger(n) && n > 0 && n <= 30)) return false;
    if (up !== undefined && (!Array.isArray(up) || up.length > 60 || !up.every((u) => typeof u === 'string'))) return false;
  }
  if ((X.a === 'order' || X.a === 'staffOrder') && (!Array.isArray(X.items) || X.items.length > 12 || !X.items.every((i) => typeof i === 'string' && i.length < 80 && own(MENU_BY_ID, i.split(':')[0]) && (X.a === 'order' ? lineOk(i) : !i.includes(':'))))) return false;
  if (X.a === 'shift' && !own(SHIFTS, X.type)) return false;
  if (X.a === 'flavor' && !own(FLAVORS, X.flavor)) return false;
  return true;
}

export function act(S: State, pid: string, A: Action) {
  if (!sane(A)) return;
  syncLayout(S);
  const p = S.players.find((q) => q.id === pid);
  if (!p) return;
  const hands = A.a === 'use' || A.a === 'place' || A.a === 'holdStart' || A.a === 'throw' || A.a === 'kick' || A.a === 'spray' || A.a === 'shoot' || A.a === 'fix';
  if (p.dead && (hands || A.a === 'emote')) return; // shot dead: lying in the blood until the respawn
  if (p.giggle && hands) return; // laughing too hard to do anything
  if (slipping(S, p) && hands) return; // on the floor
  switch (A.a) {
    case 'cart': return checkout(S, A.items, A.ups ?? []);
    case 'nextDay': return nextDay(S);
    case 'staffOrder': return staffOrder(S, p, A.items);
    case 'staffEnd': return staffVote(S, p);
    case 'throw': return throwIt(S, p, A.dx, A.dy, A.dz);
    case 'shoot': return shoot(S, p, A.ox, A.oy, A.oz, A.dx, A.dy, A.dz);
    case 'kick': return kickBall(S, p, A.dx, A.dy, A.dz, A.pw, A.chip, A.curl);
    case 'spray': return sprayIt(S, p, A.dx, A.dy, A.dz);
    case 'menu': return setMenu(S, A.id, !!A.on);
    case 'card': return pickCard(S, p, A.id);
    case 'fix': return fixDish(S, p, A.slot, A.k, A.i);
    case 'order': return takeOrder(S, p, A.items, A.go);
    case 'radio': return radioDo(S, p, A.do, A.st);
    case 'shift': {
      const sh = SHIFTS[A.type as ShiftType];
      if (S.phase !== 'prep' || !sh || sh.level > S.save.level) return;
      S.save.shiftType = A.type; S.hour = sh.start;
      return;
    }
    case 'flavor': S.softserve.flavor = A.flavor; return;
    case 'look': p.look = cleanLook(A.look, slotOf(pid)); if ('photo' in A) p.photo = cleanPhoto(A.photo); return;
    case 'emote': return emote(S, p, A.id);
    case 'stand': p.sit = null; return;
    case 'holdEnd': {
      // user s50: "I clicked the stain and it didn't clean". Mopping a stain / a stall and wiping a table go on by
      // themselves once started (walking away or dropping the mop stops them); the extinguisher still needs holding
      const h = p.hold, k = h && STATION_BY_ID[h.id]?.kind;
      if (h && (spillOf(S, h.id) || k === 'table' || k === 'toilet')) return;
      p.hold = null; return;
    }
    case 'holdStart': {
      p.emote = null;
      // hold-to-do: put out a fire, wipe a table, mop a spill
      const pr = prompt(S, pid, A.id);
      if (!pr?.hold) return;
      const st = STATION_BY_ID[A.id], sp = spillOf(S, A.id);
      if (p.hold?.id === A.id) return; // already at it (a 2nd click doesn't start over)
      if ((st && canReach(S, p, st)) || (sp && canReachSpill(p, sp))) p.hold = { id: A.id, t: 0 };
      return;
    }
    case 'place': {
      const at = Number.isFinite(A.x) && Number.isFinite(A.z) ? placeSpot(S, p, A.x, A.z) : null;
      if (!at) return;
      const it: Item = p.held!.t === 'paper' ? { t: 'build', bd: { ...emptyBoard(), paper: true } } : p.held!; // a sheet laid down = a burger can be built on it
      (S.loose ??= []).push({ id: S.nextId++, item: it, x: at.x, y: at.y, z: at.z, yaw: it.t === 'box' ? (at.z < 0 ? 0 : Math.PI) : p.yaw }); // (a carton stands straight, its label to the aisle)
      if (it.t === 'build') { fx(S, 'sheet', `L${S.nextId - 1}`); p.bld = S.nextId - 1; } // the burger this chef builds now
      p.emote = null;
      p.held = null; p.act = S.time;
      return;
    }
    case 'use': {
      const gl = gullOf(S, A.id);
      if (gl) { if (!A.alt) shoo(S, p, gl); return; }
      const cu = custOf(S, A.id);
      if (cu) { if (!A.alt) slap(S, p, cu); return; }
      const lo = looseOf(S, A.id);
      if (lo) {
        if (!canReachLoose(p, lo)) return;
        if (lo.item.t === 'box') {
          const pr = prompt(S, pid, A.id);
          if (!(A.alt ? pr?.alt : pr?.main)) return;
          p.act = S.time; p.emote = null;
          const set = (b: Box | null) => { if (b) lo.item = b; else takeLoose(S, lo); }, h = p.held;
          if (h?.t === 'box') {
            if (!A.alt && pileFits(S, lo, h)) { S.loose.push({ id: S.nextId++, item: h, x: lo.x, y: lo.y + CARTON.h, z: lo.z, yaw: lo.yaw, on: lo.id }); p.held = null; fx(S, 'box', undefined, p.id); }
            else if (h.supply === lo.item.supply) useBoxTarget(S, p, lo.item, boxN(lo.item) >= SUPPLIES[h.supply].qty, set);
            return;
          }
          useBoxTarget(S, p, lo.item, !!A.alt, set);
          return;
        }
        if (lo.item.t === 'kit') {
          const s = lo.item.s, stock = S.save.stock;
          if (p.held) { if (!A.alt && unitSupply(p.held) === s) { stock[s] = (stock[s] ?? 0) + 1; p.held = null; } return; }
          if (A.alt) { if ((stock[s] ?? 0) > 0) { p.held = unitOf(s); stock[s]--; p.act = S.time; p.emote = null; } return; }
        }
        if (lo.item.t === 'build' || (lo.item.t === 'burger' && A.alt)) { // a burger being built on its paper / unwrapped where it lies
          const pr = prompt(S, pid, A.id);
          if (!(A.alt ? pr?.alt : pr?.main)) return;
          p.act = S.time; p.emote = null;
          if (lo.item.t === 'burger') { lo.item = unwrapped(lo.item); fx(S, 'wrap', A.id); return; }
          buildUse(S, p, lo, !!A.alt);
          return;
        }
        if (p.held || A.alt) return;
        p.held = lo.item; takeLoose(S, lo); p.act = S.time; p.emote = null;
        return;
      }
      const st = STATION_BY_ID[A.id];
      if (!st || !canReach(S, p, st)) return;
      const pr = prompt(S, pid, A.id);
      if (!pr) return;
      const label = A.alt ? pr.alt : pr.main;
      if (!label) return;
      p.act = S.time; p.emote = null;
      use(S, p, st, !!A.alt);
    }
  }
}

/** The register screen (user s45): the order typed in for the customer at the register. Refused unless it's exactly
 *  what they asked for (the dishes in any order, and to go or not); then the ticket opens and the printer prints its
 *  receipt. */
function takeOrder(S: State, p: Player, items: unknown, go: unknown) {
  const st = STATION_BY_ID.register, c = customerAtRegister(S);
  if (!st || !c?.want || !canReach(S, p, st) || !Array.isArray(items)) return;
  const a = [...items].map(String).sort().join(), b = [...c.want].sort().join();
  if (a !== b || !!go !== !!c.togo) return;
  const tk: Ticket = { id: S.ticketNum++, customer: c.id, items: [...c.want], born: S.time, status: 'open', t: 0 };
  if (c.togo) tk.togo = 'bag';
  S.tickets.push(tk);
  c.ticket = tk.id;
  c.phase = 'wait';
  c.t = 0;
  const spot = freeWaitingSpot(S);
  c.spot = spot;
  c.tx = CS.waiting[spot].x; c.tz = CS.waiting[spot].z;
  c.max = c.patience = (T.foodPatienceBase + T.foodPatiencePerItem * tk.items.length + T.modPatience * tk.items.reduce((a, l) => a + modsOf(l).length, 0)) * patienceMul(S);
  (S.slips ??= []).push(tk.id); // the kitchen printer prints the receipt
  score(S, p.id, 'orders');
  fx(S, 'order', st.id, p.id);
  fx(S, 'print', 'printer');
}

/** The exploded view of a wrong dish on its tray (user s35): pull out one red layer. A topping flies back to its pan,
 *  a sauce is gone, a good patty / bacon goes into the (free) hand, a raw / burnt one into the trash. */
function fixDish(S: State, p: Player, slot: number, k: number, i: number) {
  if (![slot, k, i].every(Number.isInteger)) return;
  const st = STATION_BY_ID[`pass${slot}`], o = S.pass[slot];
  if (!st || !canReach(S, p, st) || o?.t !== 'order') return;
  const w = wrongDishes(o).find((x) => x.k === k), it = o.items[k];
  if (!w || !isDish(it) || !w.fix.red[i]) return;
  const l = it.layers[i], bad = it.t === 'burger' && !!it.bad?.includes(i), meat = l === 'patty' || l === 'bacon';
  if (meat && !bad && p.held) return; // a good patty comes back into the hand: it has to be free
  it.layers.splice(i, 1);
  if (it.t === 'burger' && it.bad) { it.bad = it.bad.filter((x) => x !== i).map((x) => (x > i ? x - 1 : x)); if (!it.bad.length) delete it.bad; }
  let to: 'pan' | 'hand' | 'trash' | 'poof';
  if (meat) {
    const cook = l === 'bacon' ? T.baconCook : T.pattyCook;
    if (bad) to = 'trash';
    else { p.held = { t: 'meat', what: l, s1: cook, s2: cook }; to = 'hand'; }
  } else { to = SAUCES.includes(l) ? 'poof' : 'pan'; layerBack(S, l); }
  p.act = S.time; p.emote = null;
  ev(S, { e: 'fix', pid: p.id, slot, k, i, l, to, ok: itemMatches(it, o.want[trayPlan(o)[k]] ?? '') });
}

/** The emote wheel: a gesture / dance (hands must be free); smoking takes a cigarette from the pocket. */
function emote(S: State, p: Player, id: string | null) {
  const e = id ? EMOTE_BY_ID[id as EmoteId] : null;
  if (!e) { p.emote = null; return; }
  if (p.held || p.hold) return;
  if (e.dance) p.sit = null; // dancing: up from the couch
  if (e.id === 'joint') {
    if (smoking(p.emote?.id)) return; // already smoking
    if (jointBlock(p)) return; // none in the pocket / banned
    p.joints = (p.joints ?? 0) - 1;
    p.smokeIn = 0;
  }
  if (e.id === 'smoke') {
    if (smoking(p.emote?.id)) return; // already lit
    if (smokeBlock(S, p)) return; // no cigarettes / enough for this shift / just had one
    p.cigs = (p.cigs ?? 0) - 1;
    p.smoked = (p.smoked ?? 0) + 1;
    p.lastSmoke = S.time;
    p.smokeIn = 0;
  }
  p.emote = { id: e.id, t: 0 };
}

/** Being high goes wrong for this chef now and then (only them; every chance scales with how high they are):
 *  the munchies (a bite of the finished food they carry) and a short giggle fit (the hands stop for a moment). */
function highTrouble(S: State, p: Player, dt: number) {
  const k = highK(p);
  if (k <= 0) return;
  const h = p.held;
  if (h && (h.t === 'burger' || h.t === 'fries' || h.t === 'pita') && !h.bit && Math.random() < T.munchRate * k * dt) {
    h.bit = true; p.act = S.time;
    ev(S, { e: 'high', pid: p.id, what: 'munch', item: h.t });
    score(S, p.id, 'bitten');
  }
  if (!p.giggle && !p.emote && (p.giggleAt === undefined || S.time - p.giggleAt >= T.giggleGap) && Math.random() < T.giggleRate * k * dt) {
    p.giggle = T.giggleFor; p.giggleAt = S.time; p.hold = null;
    ev(S, { e: 'high', pid: p.id, what: 'giggle' });
  }
}

/** Why this chef can't light a cigarette now (null = they can): none in the pocket, the shift's cap, or the gap
 *  since the last one (seconds left). Pure: the emote wheel asks it too. */
/** Why this chef can't have a coffee now: enough for this shift, or just had one (secs to wait). */
export function coffeeBlock(S: State, p: Player): null | { why: 'cap' } | { why: 'wait'; secs: number } {
  if ((p.coffees ?? 0) >= CREW.perShift) return { why: 'cap' };
  const left = p.lastCoffee === undefined ? 0 : CREW.gap - (S.time - p.lastCoffee);
  return left > 0 ? { why: 'wait', secs: Math.ceil(left) } : null;
}
export function smokeBlock(S: State, p: Player): null | { why: 'none' | 'cap' | 'banned' } | { why: 'wait'; secs: number } {
  if ((p.strikes ?? 0) >= 2) return { why: 'banned' };
  if ((p.cigs ?? 0) <= 0) return { why: 'none' };
  if ((p.smoked ?? 0) >= T.smokesPerShift) return { why: 'cap' };
  const left = p.lastSmoke === undefined ? 0 : T.smokeGap - (S.time - p.lastSmoke);
  return left > 0 ? { why: 'wait', secs: Math.ceil(left) } : null;
}

/** Why this chef can't light a joint now (null = they can): none in the pocket, or banned (community service). */
export function jointBlock(p: Player): null | { why: 'none' | 'banned' } {
  if ((p.strikes ?? 0) >= 2) return { why: 'banned' };
  return (p.joints ?? 0) <= 0 ? { why: 'none' } : null;
}

/** A customer who smoked a joint after eating at table i leaves the rest on the ground next to it (to be found). */
function dropJoint(S: State, i: number) {
  const t = CS.tables[i];
  if (!t || (S.joints ??= []).length >= T.jointsMax) return;
  for (let k = 0; k < 20; k++) {
    const a = Math.random() * Math.PI * 2, r = 0.95 + Math.random() * 0.5, x = t.x + Math.sin(a) * r, z = t.z + Math.cos(a) * r;
    if (insideTruck(x, z) || inShed(x, z)) continue;
    if (COLLIDERS.some((c) => x > c.x0 - 0.3 && x < c.x1 + 0.3 && z > c.z0 - 0.3 && z < c.z1 + 0.3)) continue; // not under a table / chair
    S.joints.push({ id: S.nextId++, x, z, yaw: Math.random() * Math.PI * 2 });
    return;
  }
}

/** Someone smokes inside: the detector beeps, then the ceiling sprinkler (on a rail along the ceiling) slides over,
 *  shoots the smoker in the face and throws them back. The cigarette is gone (no break), the floor is wet. */
function sprinkle(S: State, p: Player) {
  // the head stops on the rail (z = SPRINKLER_Z) 0.9 m from the smoker along the aisle, on the side they face (or the
  // side with more room behind them), so the jet throws them down the aisle, not into a counter
  const room = (d: number) => (d > 0 ? TRUCK.maxX - p.x : p.x - TRUCK.minX);
  let side = Math.sin(p.yaw) >= 0 ? 1 : -1;
  if (room(-side) < 1.2 && room(side) > room(-side)) side = -side; // no room to fly back: shoot from the other side
  const hx = Math.max(TRUCK.minX + 0.4, Math.min(TRUCK.maxX - 0.4, p.x + side * 0.9));
  let kx = p.x - hx, kz = (p.z - SPRINKLER_Z) * 0.35;
  const l = Math.hypot(kx, kz);
  if (l < 0.2) { kx = -side; kz = 0; } else { kx /= l; kz /= l; }
  p.yaw = Math.atan2(-kx, -kz); // facing the jet
  p.emote = null; p.smokeIn = 0; p.wet = S.time; p.hold = null;
  const strike = p.strikes = (p.strikes ?? 0) + 1;
  score(S, p.id, 'smokeIn');
  ev(S, { e: 'sprinkler', pid: p.id, hx, kx, kz, strike });
  if ((S.spills?.length ?? 0) < 8) addSpill(S, p.x + kx * 0.4, p.z + kz * 0.4, true, 'water');
  if (strike >= 2) penance(S, p, T.penanceButts[Math.min(T.penanceButts.length - 1, strike - 2)]);
}

/** Community service: the pocket is confiscated, whatever was in the hands is dropped, and n butts are thrown around
 *  the promenade. The truck stays locked for this chef (the client keeps them out) until every one is picked up. */
function penance(S: State, p: Player, n: number) {
  p.cigs = 0; p.joints = 0;
  homeTool(S, p.held);
  p.held = null;
  p.penance = { left: n, total: n };
  S.butts = (S.butts ?? []).filter((b) => b.pid !== p.id);
  for (let i = 0, tries = 0; i < n && tries < 400; tries++) {
    const x = (Math.random() - 0.5) * 26, z = -5 + Math.random() * 18;
    if (Math.abs(x) < TRUCK.maxX + 1.2 && z > TRUCK.minZ - 1.2 && z < TRUCK.maxZ + 1.2) continue; // not in / against the truck
    if (Math.hypot(x, z) > 13) continue;
    if (inShed(x, z)) continue;
    if (COLLIDERS.some((c) => x > c.x0 - 0.45 && x < c.x1 + 0.45 && z > c.z0 - 0.45 && z < c.z1 + 0.45)) continue; // not inside a table / palm / wall
    if (S.butts.some((b) => Math.hypot(b.x - x, b.z - z) < 1.5)) continue;
    S.butts.push({ id: S.nextId++, x, z, pid: p.id, yaw: Math.random() * Math.PI * 2 });
    i++;
  }
  p.penance.left = p.penance.total = S.butts.filter((b) => b.pid === p.id).length;
  if (!p.penance.total) p.penance = null;
}

function use(S: State, p: Player, st: Station, alt: boolean) {
  const h = p.held, stock = S.save.stock;
  const dr = doorOf(st);
  if (dr && !S.doors?.[dr]) { if (!alt) setDoor(S, dr, true, st.id); return; }
  if (st.kind === 'door') { if (!alt) setDoor(S, st.arg!, !S.doors?.[st.arg!], st.id); return; }
  if (h?.t === 'box' && st.kind !== 'drop' && S.phase === 'staff') return; // the meal's stock isn't the real one
  if (h?.t === 'box' && st.kind !== 'drop') {
    const direct = boxDirect(S, st, h), un = unpacksAt(S, h.supply, st);
    if (direct && !alt) { useBoxDirect(S, p, st, h); return; }
    if (un && (alt || !direct)) {
      const k = unpackRoom(S, h);
      if (k <= 0) return; // no room (the prompt says so)
      stock[h.supply] = (stock[h.supply] ?? 0) + k;
      if (XPAN_IDS.includes(st.id)) (S.save.pans ??= {})[st.id] = X_LAYERS.find((l) => LAYERS[l].supply === h.supply)!; // its sign comes up (user s50)
      h.n = boxN(h) - k;
      score(S, p.id, 'boxes');
      if (h.n <= 0) p.held = null; // empty: folded flat and gone; else the rest stays in the box
      fx(S, 'box', st.id);
      return;
    }
  }
  if (h?.t === 'piece' && !alt && directPrompt(S, st, h.s)) { directUse(S, p, st, h.s); p.held = null; return; } // one by hand
  if (h?.t === 'kit' && st.kind !== 'kit' && directPrompt(S, st, h.s)) {
    // the kitchen's tray / crate: one unit straight into the machine
    if ((stock[h.s] ?? 0) <= 0) return;
    directUse(S, p, st, h.s);
    stock[h.s]--; h.n = stock[h.s];
    return;
  }
  if (st.kind !== 'tv' && st.kind !== 'couch' && st.kind !== 'seat' && st.kind !== 'wheel') p.sit = null; // getting up to do it
  switch (st.kind) {
    case 'wheel': { // the horn in the middle of the steering wheel: any time, a short gap per chef
      const at = (S.hornAt ??= {});
      if (S.time - (at[p.id] ?? -99) < STAFF.hornGap) return;
      at[p.id] = S.time;
      ev(S, { e: 'honk', pid: p.id, cab: true });
      if (S.phase === 'staff') tally(S, p.id, 'noise');
      return;
    }
    case 'couch': case 'seat': {
      const i = +st.arg!;
      if (S.players.some((q) => q.sit === i)) return;
      p.sit = i; p.emote = EMOTE_BY_ID[p.emote?.id as EmoteId]?.dance ? null : p.emote;
      const at = couchSeat(i); p.x = at.x; p.z = at.z; p.yaw = at.yaw;
      return;
    }
    case 'coffee': {
      const cf = S.coffee;
      if (!cf) { if (!p.held && !coffeeBlock(S, p)) { S.coffee = { t: S.time, pid: p.id }; fx(S, 'pour', st.id); } return; }
      if (cf.pid !== p.id || S.time - cf.t < CREW.brew || p.held) return;
      S.coffee = null;
      p.coffees = (p.coffees ?? 0) + 1; p.lastCoffee = S.time; p.sip = S.time; p.caf = CREW.buzz;
      ev(S, { e: 'coffee', pid: p.id, secs: CREW.buzz });
      return;
    }
    case 'tv': S.tv = alt ? 0 : ((S.tv ?? 0) % CREW.tvChannels) + 1; return;
    case 'radio': {
      if (!RADIO.length) return;
      const r = (S.radio ??= { on: false, st: Math.floor(Math.random() * RADIO.length) });
      r.on = alt ? !r.on : true; // (the main click opens the radio's panel on the clicker's screen; this is a fallback)
      return;
    }
    case 'store': return; // only boxes (above)
    case 'basket': return takeFromBasket(S, p, st.arg!);
    case 'gun': return p.gunBan ? undefined : useGunTable(S, p, st.arg!);
    case 'launch': return launchGulls(S, p);
    case 'horn': case 'bell': {
      const sf = S.staff;
      if (!sf || S.phase !== 'staff') return;
      const at = (sf.noiseAt ??= {}), gap = st.kind === 'horn' ? STAFF.hornGap : STAFF.bellGap;
      const key = `${st.kind}:${p.id}`;
      if (S.time - (at[key] ?? -99) < gap) return;
      at[key] = S.time;
      ev(S, st.kind === 'horn' ? { e: 'honk', pid: p.id } : { e: 'bell', pid: p.id });
      tally(S, p.id, 'noise');
      return;
    }
    case 'locker': {
      if (!alt || +st.arg! !== slotOf(p.id) || S.phase === 'staff') return;
      const n = Math.min(stock.cigs, POCKET_CIGS - (p.cigs ?? 0));
      if (n > 0) { stock.cigs -= n; p.cigs = (p.cigs ?? 0) + n; fx(S, 'box', st.id); }
      return;
    }
    case 'register': return; // the register screen (the client) sends the order typed in: action 'order'
    case 'sign':
      if (S.phase === 'closing') { if (staffReady(S)) startStaff(S); return; }
      if (S.phase !== 'prep') return;
      if (S.save.cards?.length) { ev(S, { e: 'cardAsk', pid: p.id }); return; } // (user s48) the level's card first
      S.phase = 'open'; toast(S, HE.t.opened, 'good'); fx(S, 'ding', st.id); return;
    case 'trash':
      if (!h) { // the full bag out (a fresh one goes in), to be carried to the big bin outside (user s50)
        const n = S.save.trash ?? 0;
        if (n > 0) { p.held = { t: 'trashbag', n }; S.save.trash = 0; fx(S, 'trash', st.id); }
        return;
      }
      if (trashFull(S)) return;
      if (h.t !== 'tray' && h.t !== 'kit' && h.t !== 'trashbag' && h.t !== 'stray' && !tool(h)) {
        if (h.t === 'vessel' && !h.n) return; // an empty basket goes back on its machine
        if (S.phase === 'staff' && FOOD.includes(h.t)) staffCoins(S, p.id, -STAFF.fineTrash, 'trash');
        else if (goodFood(h)) score(S, p.id, 'trash');
        if (h.t === 'vessel') { h.n = 0; h.burnt = false; } else p.held = null; // a basket is emptied, it stays in the hand
        trashAdd(S, 1);
        fx(S, 'trash', st.id);
      }
      return;
    case 'dumpster':
      if (h?.t === 'trashbag') { p.held = null; score(S, p.id, 'clean'); fx(S, 'trash', st.id); }
      return;
    case 'table': {
      // staff meal: sit down at this table with your tray
      const seat = freeSeat(S, +st.arg!);
      if (h?.t !== 'tray' || h.who !== p.id || seat < 0) return;
      p.meal = { seat, t: 0, items: h.items };
      p.held = null; p.emote = null;
      ev(S, { e: 'staff', what: 'sit', pid: p.id });
      return;
    }
    case 'mop':
      if (h?.t === 'mop') { p.held = null; S.mopHome = true; }
      else if (!h && S.mopHome !== false) { p.held = { t: 'mop' }; S.mopHome = false; }
      return;
    case 'rifle':
      if (h?.t === 'rifle') { p.held = null; S.rifleHome = true; }
      else if (!h && S.rifleHome !== false && !p.gunBan) { p.held = { t: 'rifle' }; S.rifleHome = false; }
      return;
    case 'extinguisher':
      if (h?.t === 'extinguisher') { p.held = null; S.extinguisherHome = true; }
      else if (!h && S.extinguisherHome) { p.held = { t: 'extinguisher' }; S.extinguisherHome = false; }
      return;
    case 'cab': return cabUse(S, p, st, alt);
    case 'kit': {
      const s = st.arg as KitSupply;
      if (isKitOf(h, s)) { p.held = null; fx(S, 'box', st.id); return; } // back home
      if (h && unitSupply(h) === s) { stock[s] = (stock[s] ?? 0) + 1; p.held = null; return; } // a raw piece back on the tray
      if (h || kitAway(S, s)) return;
      if (alt) { if ((stock[s] ?? 0) > 0) { p.held = unitOf(s); stock[s]--; } return; } // right click: just one, by hand
      p.held = { t: 'kit', s, n: stock[s] ?? 0 };
      return;
    }
    case 'grill': {
      const g = S.grill[+st.arg!];
      if (S.fire.on) return;
      if (!g.item && h?.t === 'meat') { // back on: the less cooked side down
        g.item = h; g.side = h.s1 <= h.s2 ? 1 : 2; g.burntFor = 0; g.by = p.id; p.held = null; fx(S, 'sizzle', st.id);
        return;
      }
      if (g.item && !alt && meatQ(g.item) === 'burnt') { // scraped into the trash (user s50: burnt ones couldn't be lifted with the tray in hand)
        score(S, g.by ?? p.id, 'burnt'); trashAdd(S, 1);
        ev(S, { e: 'toss', from: st.id, item: g.item });
        g.item = null; g.burntFor = 0; fx(S, 'trash', 'trash');
        return;
      }
      if (g.item && alt && (!h || h.t === 'kit')) { g.side = g.side === 1 ? 2 : 1; fx(S, 'flip', st.id); return; } // flip, ready or not
      if (g.item && h?.t === 'kit' && !alt && meatQ(g.item) === 'done') { // the tray in one hand: a ready one straight onto the burger
        const to = pattyTo(S, p);
        if (!to) return;
        score(S, p.id, 'grill'); meatOn(buildOf(to), g.item); p.bld = to.id; addFx(S, p, st.id, `L${to.id}`, g.item.what);
        g.item = null; g.burntFor = 0;
        return;
      }
      if (g.item && !h) {
        const q = meatQ(g.item), to = q === 'done' ? pattyTo(S, p) : null;
        if (q === 'done') score(S, p.id, 'grill'); else if (q === 'burnt') score(S, g.by ?? p.id, 'burnt');
        if (to) { meatOn(buildOf(to), g.item); p.bld = to.id; addFx(S, p, st.id, `L${to.id}`, g.item.what); } // straight on (user s45)
        else p.held = g.item;
        g.item = null; g.burntFor = 0;
      }
      return;
    }
    case 'bin': {
      const layer = binLayer(S, st);
      if (!layer) { // an empty extra pan: a portion by hand goes in (and the pan is that topping's now)
        if (h?.t === 'part' && xpanTakes(S, st.id, LAYERS[h.l].supply!)) { (S.save.pans ??= {})[st.id] = h.l; layerAdd(S, h.l, 1); p.held = null; }
        return;
      }
      if (layer !== 'bun') panUse(S, p, st, layer, false); else bunUse(S, p, st);
      return;
    }
    case 'paper':
      if (h?.t === 'paper') { stock.paper++; p.held = null; return; }
      if (h || stock.paper <= 0) return;
      stock.paper--;
      if (st.id === 'ppaper' && !pitaPaper(corner(S).pita)) { corner(S).pita.paper = true; fx(S, 'sheet', 'pboard'); return; } // straight on the pita board
      p.held = { t: 'paper' }; fx(S, 'sheet', st.id);
      return;
    case 'pitas': {
      const pt = corner(S).pita;
      if (h?.t === 'flatbread') { stock.pitas++; p.held = null; return; }
      if (!pt.paper || pt.open || stock.pitas <= 0) return;
      stock.pitas--; pt.open = true; pt.layers = [];
      ev(S, { e: 'add', pid: p.id, from: st.id, to: 'pboard', l: 'bun' });
      return;
    }
    case 'fryer': { // done: the basket itself is lifted out, full of fries (→ poured under the heat lamp)
      const b = S.baskets[+st.arg!], m = st.id as VesselHome, out = vesselOut(S, m);
      if (vesselIn(h, 'fryer')) { // an empty basket hangs back on a fryer missing one (theirs, or a swap with the other's)
        if (!out || h.n) return;
        if (out !== p) (out.held as Extract<Item, { t: 'vessel' }>).m = h.m;
        p.held = null; fx(S, 'flip', st.id);
        return;
      }
      const ft = fryT(b.f);
      if (h || out || b.state !== 'cooking' || b.t < ft.cook) return;
      const burnt = b.t >= ft.cook + ft.burn;
      p.held = { t: 'vessel', m, n: ft.n, burnt, ...(b.f ? { f: b.f } : {}) };
      score(S, burnt ? b.by ?? p.id : p.id, burnt ? 'burnt' : 'fries');
      b.state = 'empty'; b.t = 0; delete b.f;
      fx(S, 'flip', st.id);
      return;
    }
    case 'ffryer': {
      const f = corner(S).ffryer, ready = f.state === 'cooking' && f.t >= T.falafelCook;
      const scoop = (v: Extract<Item, { t: 'vessel' }>) => {
        v.n = T.falafelBatch; v.burnt = f.t >= T.falafelCook + T.falafelBurn;
        score(S, p.id, v.burnt ? 'burnt' : 'fried');
        f.state = 'empty'; f.t = 0;
        fx(S, 'flip', st.id);
      };
      if (vesselIn(h, 'ffryer')) { // the empty spider: fish the balls out with it, or hang it back on the rim
        if (h.n) return;
        if (ready && !alt) scoop(h); else p.held = null;
        return;
      }
      if (h || !ready || vesselOut(S, 'ffryer')) return;
      const v: Extract<Item, { t: 'vessel' }> = { t: 'vessel', m: 'ffryer', n: 0, burnt: false };
      p.held = v; scoop(v);
      return;
    }
    case 'spit': {
      const sp = corner(S).spit!, ss = spitState(S), ok = ss === 'ready' || ss === 'burnt';
      const shave = (v: Extract<Item, { t: 'vessel' }>) => { // (loaded from the frozen cones' crate)
        v.n = Math.min(T.shaveBatch, sp.meat); v.burnt = ss === 'burnt';
        score(S, p.id, v.burnt ? 'burnt' : 'fried');
        sp.meat -= v.n; sp.t = 0;
        fx(S, 'flip', st.id);
      };
      if (vesselIn(h, 'spit')) { // the empty pan: shave into it again, or set it back on the spit's base
        if (h.n) return;
        if (ok && !alt) shave(h); else p.held = null;
        return;
      }
      if (h || !ok || vesselOut(S, 'spit')) return;
      const v: Extract<Item, { t: 'vessel' }> = { t: 'vessel', m: 'spit', n: 0, burnt: false };
      p.held = v; shave(v);
      return;
    }
    case 'pbin': {
      const l = st.arg as Layer, pt = corner(S).pita;
      if (l === 'falafel' && vesselIn(h, 'ffryer')) { S.fballs += pourVessel(S, h, S.fballs, T.fballsMax, st.id); return; }
      if (l === 'shawarma' && vesselIn(h, 'spit')) { S.shaw = (S.shaw ?? 0) + pourVessel(S, h, S.shaw ?? 0, T.shawMax, st.id); return; }
      panUse(S, p, st, l, true);
      return;
    }
    case 'pboard': {
      const pt = corner(S).pita;
      if (pt.wrapped) {
        if (h) return;
        if (alt) { pt.wrapped = false; fx(S, 'wrap', st.id); return; } // opened again
        p.held = { t: 'pita', layers: [...pt.layers] };
        Object.assign(pt, { open: false, layers: [], paper: false, wrapped: false });
        return;
      }
      if (!pitaPaper(pt)) {
        if (h?.t === 'pita') { pt.paper = true; pt.open = true; pt.layers = [...h.layers]; p.held = null; fx(S, 'wrap', st.id); } // unwrap
        else if (h?.t === 'paper') { pt.paper = true; p.held = null; fx(S, 'sheet', st.id); }
        return;
      }
      if (!h && alt) { // the last filling off (back in its pan; a sauce is scraped off), then the pita, then the paper (user s45: nothing into the hand)
        if (pt.layers.length) layerBack(S, pt.layers.pop()!);
        else if (pt.open) { pt.open = false; pt.paper = true; stock.pitas++; }
        else { pt.paper = false; stock.paper++; }
        return;
      }
      if (!pt.open) { if (h?.t === 'flatbread') { pt.open = true; pt.paper = true; pt.layers = []; p.held = null; } return; }
      if (addFromHand(S, p, pt.layers, st.id) || h || !pt.layers.length) return;
      score(S, p.id, 'pitas');
      pt.wrapped = true; // wrapped where it is: the next click lifts it (user s41b)
      fx(S, 'wrap', st.id);
      return;
    }
    case 'frytray': {
      const w = wells(S)[wellOf(st.id)], n = w.n;
      if (vesselIn(h, 'fryer')) { // one kind in a well at a time (an empty well takes any)
        if (n > 0 && (w.f ?? 'fries') !== (h.f ?? 'fries')) return;
        const k = pourVessel(S, h, n, T.frytrayMax, st.id);
        if (k > 0) { w.n = n + k; if (h.f) w.f = h.f; else delete w.f; }
        if (!h.n) delete h.f;
        return;
      }
      if (h?.t === 'frybox' && n > 0) { w.n = n - 1; p.held = w.f ? { t: 'fries', f: w.f } : { t: 'fries' }; if (!w.n) delete w.f; fx(S, 'pour', st.id); }
      return;
    }
    case 'fryboxes':
      if (h?.t === 'frybox') { stock.fryboxes++; p.held = null; return; }
      if (!h && stock.fryboxes > 0) { stock.fryboxes--; p.held = { t: 'frybox' }; }
      return;
    case 'cups':
      if (!h && stock.cups > 0) { stock.cups--; p.held = { t: 'cup', ice: false, flavor: null, fill: 0 }; }
      return;
    case 'trays':
      if (h?.t === 'stray') p.held = null; else if (!h) p.held = { t: 'stray' };
      return;
    case 'ice': {
      const tap = (S.iceTap ??= { cup: null });
      if (tap.cup && !h) {
        if (!alt && tap.run === false && !tap.cup.ice) { tap.run = true; tap.by = p.id; fx(S, 'pour', st.id); return; } // the click starts it (user s50)
        p.held = tap.cup; tap.cup = null; tap.run = false; return; // (taken early: the ice so far stays in it)
      }
      if (!tap.cup && h?.t === 'cup' && !h.ice && h.fill === 0) { tap.cup = h; tap.by = p.id; tap.run = false; p.held = null; fx(S, 'box', st.id); }
      return;
    }
    case 'nozzle': {
      const n = S.nozzles[st.arg!];
      if (n.cup && !h) {
        if (!alt && n.run === false && n.cup.fill < 1) { // the click pours (user s50)
          if (stock.syrup <= 0) return;
          stock.syrup--; n.cup.flavor = st.arg as Flavor; n.run = true; n.over = 0; n.by = p.id; fx(S, 'pour', st.id);
          return;
        }
        if (n.cup.fill >= 0.95) score(S, n.by ?? p.id, 'drinks');
        p.held = n.cup; n.cup = null; n.over = 0; n.run = false; return;
      }
      // a cup without ice pours too (a "no ice" drink, user s46); a normal drink still wants its ice
      if (!n.cup && h?.t === 'cup' && h.fill < 1 && (!h.flavor || h.flavor === st.arg)) { n.cup = h; n.over = 0; n.run = false; n.by = p.id; p.held = null; fx(S, 'box', st.id); }
      return;
    }
    case 'cones':
      if (!h && stock.cones > 0) { stock.cones--; p.held = { t: 'cone', flavor: null, fill: 0 }; }
      return;
    case 'softserve': {
      const s = S.softserve;
      if (alt && !h) { s.flavor = s.flavor === 'vanilla' ? 'chocolate' : 'vanilla'; return; }
      if (s.cone && !h && s.cone.fill >= 1) { score(S, p.id, 'drinks'); p.held = s.cone; s.cone = null; return; }
      if (s.cup && !h && s.cup.fill >= 1) { score(S, p.id, 'drinks'); p.held = s.cup; s.cup = null; return; }
      if (s.cone || s.cup) return;
      if (h?.t === 'cone' && h.fill === 0 && stock.icemix > 0) { stock.icemix--; h.flavor = s.flavor; s.cone = h; p.held = null; fx(S, 'pour', st.id); }
      // a milkshake (user s48): an empty cup without ice fills with the machine's flavour
      else if (h?.t === 'cup' && !h.ice && !h.iceK && h.fill === 0 && !h.flavor && stock.icemix > 0 && dishOpen(MENU_BY_ID.shake, S.save)) { stock.icemix--; h.flavor = s.flavor; s.cup = h; p.held = null; fx(S, 'pour', st.id); }
      return;
    }
    case 'printer': {
      if (h?.t === 'slip') { (S.slips ??= []).unshift(h.tk); p.held = null; return; }
      if (h) return;
      let tkId = (S.slips ?? []).shift();
      if (tkId === undefined) { // reprint a slip that got lost (in the trash…)
        const t = S.tickets.find((x) => x.status === 'open' && !x.staff && !slipOut(S, x.id));
        if (!t) return;
        tkId = t.id; fx(S, 'print', st.id);
      }
      const tk = S.tickets.find((x) => x.id === tkId);
      if (tk && tk.status === 'open') p.held = { t: 'slip', tk: tk.id, want: [...tk.items], ...(tk.togo ? { go: tk.togo } : {}) };
      return;
    }
    case 'pass': {
      const i = +st.arg!, ready = readyTicket(S, p), it = S.pass[i];
      if (!it && h && !passClear(S, st)) return;
      if (h?.t === 'stray') { if (!it) { S.pass[i] = h; p.held = null; fx(S, 'box', st.id); } return; } // (user s50)
      if (it?.t === 'stray') { // the receipt goes on the empty tray; empty hands lift it
        if (h?.t === 'slip' && !h.go) { S.pass[i] = { t: 'order', tk: h.tk, want: h.want, items: [], by: p.id }; p.held = null; fx(S, 'sheet', st.id); }
        else if (!h) { p.held = it; S.pass[i] = null; }
        return;
      }
      if (h?.t === 'slip') {
        if (it || !h.go) return; // (a dine-in receipt needs a tray first: user s50)
        if (h.go) { if (stock.bags <= 0) return; stock.bags--; } // takeaway: a paper bag instead of a tray
        S.pass[i] = { t: 'order', tk: h.tk, want: h.want, items: [], by: p.id, ...(h.go ? { go: h.go } : {}) }; p.held = null;
        if (h.go) fx(S, 'wrap', st.id);
        return;
      }
      if (it?.t === 'order') {
        if (h && passable(h)) { if (!alt && trayWants(it, h)) { it.items.push(h); it.by = p.id; p.held = null; } return; }
        if (h) return;
        if (alt) { // take a wrong dish off first, else the last thing; an empty tray: the slip back into the hand
          const wrong = wrongDishes(it);
          if (wrong.length) p.held = it.items.splice(wrong[wrong.length - 1].k, 1)[0];
          else if (it.items.length) p.held = it.items.pop()!;
          else { p.held = { t: 'slip', tk: it.tk, want: it.want, ...(it.go ? { go: it.go } : {}) }; S.pass[i] = it.go ? null : { t: 'stray' }; if (it.go) stock.bags++; } // (the tray stays: user s50)
          return;
        }
        return; // (user s45: the customer comes and takes it once it's complete)
      }
      const wantServe = ready?.tk.staff && ((!alt && (!h || S.pass[i])) || (alt && h && !S.pass[i]));
      if (wantServe) return serveStaff(S, ready!.tk, ready!.slots);
      if (h && !S.pass[i] && passable(h)) { S.pass[i] = h; p.held = null; return; }
      if (!h && S.pass[i]) { p.held = S.pass[i]; S.pass[i] = null; }
      return;
    }
    case 'drop': {
      const i = +st.arg!, b = dropBox(S, i);
      if (b) {
        useBoxTarget(S, p, b, alt, (x) => setDrop(S, i, x));
        return;
      }
      if (h?.t === 'box') { setDrop(S, i, h); p.held = null; }
      return;
    }
  }
}

/** Right click on an assembly tray: the top part comes off into the hand (top bun → last layer → bottom bun → the
 *  paper); a sauce is scraped off (gone). */
function takeOff(S: State, p: Player, bd: Board) {
  if (bd.closed) { S.save.stock.buns++; bd.closed = false; return; } // the top bun back in the basket
  if (bd.layers.length) {
    const i = bd.layers.length - 1, l = bd.layers[i], wasBad = (bd.badIdx ?? []).includes(i);
    if ((l === 'patty' || l === 'bacon') && p.held) return; // meat comes back into the hand: a free one
    bd.layers.pop();
    bd.badIdx = (bd.badIdx ?? []).filter((k) => k !== i);
    fixBad(bd);
    if (l === 'patty' || l === 'bacon') {
      const cook = l === 'bacon' ? T.baconCook : T.pattyCook;
      p.held = { t: 'meat', what: l, s1: cook, s2: wasBad ? 0 : cook };
    } else layerBack(S, l); // a topping back in its pan (user s45: nothing goes through the hands), a sauce is gone
    return;
  }
  if (bd.base !== 'none') { S.save.stock.buns++; Object.assign(bd, emptyBoard(), { paper: true }); return; }
  if (bd.paper && !p.held) { bd.paper = false; p.held = { t: 'paper' }; }
}

/** Where a customer stands at the hatch to take the tray / bag in pass slot i. */
export const pickupSpot = (i: number) => { const st = STATION_BY_ID[`pass${i}`]; return { x: st?.x ?? CS.register.x, z: TRUCK.maxZ + TRUCK.wall + 0.42 }; };
/** User s45: no "serve" click. A tray / bag on the pass with its receipt and everything the order needs on it = its
 *  customer walks up to the hatch and takes it (a courier too, once he's there). Something taken off it on the way =
 *  they go back to wait. */
function stepPickups(S: State) {
  if (S.phase !== 'open' && S.phase !== 'closing') return;
  for (const c of S.customers) {
    if (c.phase !== 'wait' || c.ticket === null) continue;
    const i = trayOf(S, c.ticket), o = i >= 0 ? (S.pass[i] as Extract<Item, { t: 'order' }>) : null;
    const ready = !!o && trayDone(o) && !(S.gulls ?? []).some((g) => g.at.k === 'pass' && g.at.i === i && g.ph === 'perch');
    if (c.pick !== undefined && (!ready || c.pick !== i)) { // not ready any more: back to wait
      c.pick = undefined;
      const w = CS.waiting[c.spot] ?? CS.waiting[0]; c.tx = w.x; c.tz = w.z;
      continue;
    }
    if (c.pick !== undefined || !ready) continue;
    if (c.courier && Math.hypot(c.tx - c.x, c.tz - c.z) > TAKEAWAY.near) continue; // still on his way
    const at = pickupSpot(i);
    c.pick = i; c.tx = at.x; c.tz = at.z;
  }
}
/** The customer at the hatch takes their tray / bag. */
function pickUp(S: State, c: Customer) {
  const i = c.pick!, o = S.pass[i];
  c.pick = undefined;
  const tk = S.tickets.find((t) => t.id === c.ticket && t.status === 'open');
  if (!tk || o?.t !== 'order' || o.tk !== tk.id || !trayDone(o)) return;
  c.carry = JSON.parse(JSON.stringify(o)) as Item; // (the view: in their hands)
  ev(S, { e: 'pickup', id: c.id, tk: tk.id, slot: i });
  serve(S, o.by ?? S.players.find((q) => !q.bot)?.id ?? '', tk, [i]);
}

function serve(S: State, pid: string, tk: Ticket, slots: number[]) {
  const c = S.customers.find((q) => q.id === tk.customer)!;
  const frac = Math.max(0, c.patience / c.max);
  let price = 0, bit = 0;
  for (const k of slots) {
    const on = S.pass[k]!;
    for (const it of on.t === 'order' ? on.items : [on]) {
      if ((it.t === 'burger' || it.t === 'fries' || it.t === 'pita') && it.bit) bit++; // a high chef had a bite
    }
    S.pass[k] = null;
  }
  for (const id of tk.items) price += linePrice(id); // the dish + its add-ons (user s46)
  price = Math.round(price * shiftOf(S).pay);
  let tip = bit ? 0 : Math.round((price * T.tipMax * frac * (has(S, 'tipjar') ? 1.25 : 1)) * (c.courier ? TAKEAWAY.courierTip : 1));
  const ars = c.ars ? arsServed(S, c, frac, true) : null; // a rowdy one: a double tip, or the food thrown back
  if (ars?.refuse) { price = 0; tip = 0; } else if (ars) tip = Math.round(tip * ars.tipK);
  const mess = messCount(S), dirty = mess >= T.dirtyPenalty[0];
  S.save.money += price + tip;
  S.shift.income += price; S.shift.tips += tip; S.shift.served++; S.shift.items += tk.items.length;
  // a messy place (dirty tables, stains) costs stars
  const stars = Math.max(0.5, Math.round((1 + 4 * frac) * 2) / 2 - (mess >= T.dirtyPenalty[1] ? 1 : dirty ? 0.5 : 0) - (bit ? 1 : 0));
  S.shift.stars.push(ars?.refuse ? 0.5 : stars);
  if (!ars?.refuse) review(S, stars, bit ? 'bitten' : dirty && Math.random() < 0.6 ? 'dirty' : frac > 0.75 ? 'fast' : frac > 0.4 ? 'ok' : 'slow');
  S.save.totals.served++;
  tk.status = 'served'; tk.t = 0;
  dropTray(S, tk.id);
  c.phase = 'served'; c.t = 0; c.mood = frac;
  gainXp(S, T.xpPerOrder + T.xpPerItem * tk.items.length);
  if (ars?.refuse) { leave(S, c, false); c.phase = 'angry'; c.mood = 0; return; } // walks off flipping the bird
  score(S, pid, 'served'); scoreCash(S, pid, price + tip);
  fx(S, 'cash', 'register', pid);
  if (ars && ars.tipK > 1 && tip) toast(S, HE.ars.tipX(ars.tipK), 'good'); // (user s43: the money pops by the clock, no toast per order)
  badge(S, 'debut');
  if (S.save.totals.served >= 100) badge(S, 'hundred');
}

/** A customer writes a review; the rating is the average of the latest reviews. */
export const messCount = (S: State) => (S.tables ?? []).filter((t) => t.dirty).length + (S.spills ?? []).length + dirtyToilets(S);
/** Stalls dirty enough to count as a mess (reviews + the task list). */
export const dirtyToilets = (S: State) => (has(S, 'toilets') ? (S.toilets ?? []).filter((t) => t.mess.length >= TOILET.messy).length : 0);
/** Is customer c inside a stall right now (the door's open: they never close it)? */
export const inCabin = (c: Customer) => c.phase === 'toilet' && !!c.wc && c.wc.i >= 0 && !c.wc.gross && (c.wc.st === 'in' || c.wc.st === 'act');
/** Is stall i taken (someone inside)? */
export const cabinBusy = (S: State, i: number) => S.customers.some((c) => c.wc?.i === i && inCabin(c));

export function addSpill(S: State, x: number, z: number, inside: boolean, what: Spill['what']) {
  (S.spills ??= []).push({ id: S.nextId++, x, z, inside, what });
}

/** The radio's panel: power, the next / previous station, or a station by number (a saved one). Only at the radio. */
function radioDo(S: State, p: Player, what: unknown, n: unknown) {
  const st = STATION_BY_ID.radio, N = RADIO.length;
  if (!st || !N || !stationOn(S, st) || !canReach(S, p, st)) return;
  const r = (S.radio ??= { on: false, st: 0 });
  if (what === 'on') r.on = true;
  else if (what === 'off') r.on = false;
  else if (what === 'next') { r.st = (r.st + 1) % N; r.on = true; }
  else if (what === 'prev') { r.st = (r.st + N - 1) % N; r.on = true; }
  else if (what === 'tune' && typeof n === 'number' && Number.isInteger(n) && n >= 0 && n < N) { r.st = n; r.on = true; }
}

/** A chef's Google account photo for their locker door: an https picture from Google's photo host only (else none);
 *  asks for a bigger size than the 96 px default. */
export function cleanPhoto(x: unknown): string | undefined {
  if (typeof x !== 'string' || x.length > 600) return undefined;
  try {
    const u = new URL(x);
    if (u.protocol !== 'https:' || !/(^|\.)googleusercontent\.com$/.test(u.hostname)) return undefined;
  } catch { return undefined; }
  return x.replace(/=s\d+(-c)?$/, '=s256-c');
}

/** An origin-aimed line (HE.curses.byOrigin, written by the user) about a chef on shift whose origin has lines of
 *  this kind, `CURSE_ORIGIN` of the time; null = use the usual lines. */
export function originCurse(S: State, kind: 'shouts' | 'grumbles' | 'reviews'): string | null {
  if (Math.random() >= CURSE_ORIGIN) return null;
  const by = HE.curses.byOrigin, who = S.players.filter((p) => !p.bot && p.look?.origin && by[p.look.origin]?.[kind]?.length);
  if (!who.length) return null;
  const p = who[Math.floor(Math.random() * who.length)], list = by[p.look!.origin!][kind];
  return list[Math.floor(Math.random() * list.length)].split('{name}').join(p.name);
}

export function review(S: State, stars: number, why: 'fast' | 'ok' | 'slow' | 'angry' | 'dirty' | 'bitten' | 'gull' | 'shot' | 'toilet' | 'ars') {
  const pool = HE.reviews[why], names = HE.reviews.names;
  const r: Review = { stars, text: (why === 'angry' || why === 'slow' ? originCurse(S, 'reviews') : null) ?? pool[Math.floor(Math.random() * pool.length)], name: names[Math.floor(Math.random() * names.length)], day: S.save.day };
  const list = (S.save.reviews ??= []);
  list.push(r);
  if (list.length > T.reviewsKept) list.splice(0, list.length - T.reviewsKept);
  // a fresh truck starts at the default rating and moves towards what customers say
  const n = list.length, avg = list.reduce((a, b) => a + b.stars, 0) / n, w = Math.min(1, n / 10);
  S.save.rep = Math.round((T.ratingStart * (1 - w) + avg * w) * 100) / 100;
  ev(S, { e: 'review', review: r });
}

export function gainXp(S: State, xp: number) {
  const sv = S.save;
  if (sv.level >= T.maxLevel) return;
  sv.xp += Math.round(xp * T.xpRatingMul(sv.rep));
  while (sv.level < T.maxLevel && sv.xp >= T.xpFor(sv.level)) {
    sv.xp -= T.xpFor(sv.level);
    sv.level++;
    ev(S, { e: 'level', level: sv.level });
    fx(S, 'levelup');
    (sv.cards ??= []).push({ lvl: sv.level }); // (user s48) 3 cards to choose from, one free
    if (sv.level === 10) badge(S, 'lvl10');
    if (sv.level === T.maxLevel) badge(S, 'lvl20');
  }
}

export function badge(S: State, id: string) {
  if (S.save.badges.includes(id)) return;
  S.save.badges.push(id);
  ev(S, { e: 'badge', id });
}

/** Cartons of `sup` that still fit in the truck (its stock and everything bought but not unpacked counted). */
export function cartRoom(S: State, sup: Supply) {
  const s = SUPPLIES[sup], left = capOf(S, sup) - (S.save.stock[sup] ?? 0) - incoming(S, sup);
  return Math.max(0, Math.min(30, Math.floor(left / s.qty)));
}
/** What a tablet cart costs. */
export const cartCost = (S: State, items: Partial<Record<Supply, number>>, ups: string[]) =>
  price(S, (Object.keys(items) as Supply[]).reduce((a, k) => a + SUPPLIES[k].price * (items[k] ?? 0), 0) + ups.reduce((a, id) => a + (UPGRADES.find((u) => u.id === id)?.price ?? 0), 0));
/** Can this upgrade be bought, with the ones in `also` bought first? */
export function canUpgrade(S: State, id: string, also: string[] = []) {
  const u = UPGRADES.find((x) => x.id === id); // (the kitchen's equipment comes with the level cards)
  return !!u && !u.card && !has(S, id) && u.level <= S.save.level && (!u.needs || has(S, u.needs) || also.includes(u.needs));
}
/** The tablet's cart (user s51: "no buying on a click, a shopping cart for everything"): all of it or nothing. */
function checkout(S: State, items: Partial<Record<Supply, number>>, ups: string[]) {
  const sups = Object.keys(items) as Supply[], cost = cartCost(S, items, ups);
  if ((!sups.length && !ups.length) || S.save.money < cost || new Set(ups).size !== ups.length) return;
  const no = sups.find((k) => !supplyOpen(k, S.save) || items[k]! > cartRoom(S, k));
  if (no) { toast(S, HE.t.noRoom(SUPPLIES[no].he), 'bad'); return; }
  if (!ups.every((u) => canUpgrade(S, u, ups))) return;
  S.save.money -= cost;
  S.shift.spent += cost;
  // the cartons come together (those that find no room at the back door wait outside until there is some)
  for (const k of sups) for (let i = 0; i < items[k]!; i++) S.deliveries.push({ supply: k, eta: T.deliveryTime / (has(S, 'fastdelivery') ? 2 : 1) });
  S.save.upgrades.push(...ups);
  if (ups.length) { toast(S, `${HE.t.upgraded}: ${ups.map((u) => UPGRADES.find((x) => x.id === u)!.he).join(', ')}`, 'good'); fx(S, 'levelup'); }
}

/** The level-up choice (user s48): one of the current round's 3 cards, free. Solo: the chef picks; co-op: the host
 *  (user s48: "the host chooses"). What it gives is there at once: its dishes on the menu, its equipment in the
 *  truck, a gift carton of what's new on its way to the back door. */
export function pickCard(S: State, p: Player, id: string) {
  const sv = S.save, r = sv.cards?.[0], c = CARD_BY_ID[id];
  if (!r?.opts?.includes(id) || !c || p.bot || (humanCount(S) > 1 && p.id !== 'p1')) return;
  const dishes = (sv.dishes ??= dishesByLevel(sv.level, sv.upgrades));
  for (const d of c.dishes ?? []) if (!dishes.includes(d)) dishes.push(d);
  for (const u of c.ups ?? []) if (!sv.upgrades.includes(u)) sv.upgrades.push(u);
  if (c.money) sv.money += bonusMoney(c, r.lvl);
  for (const g of c.gift ?? []) S.deliveries.push({ supply: g, eta: 0.4 }); // (lands at the back door as soon as there's room)
  if (sv.menuOff) sv.menuOff = sv.menuOff.filter((x) => !(c.dishes ?? []).includes(x));
  sv.cards!.shift();
  ev(S, { e: 'card', id, pid: p.id });
  fx(S, 'levelup');
}
/** Admin (user s48): a card given straight (anything in the pool or not), or a choice round now. */
export function giveCard(S: State, id: string) {
  const c = CARD_BY_ID[id];
  if (!c || cardOwned(c, S.save)) return;
  (S.save.cards ??= []).unshift({ lvl: S.save.level, opts: [id] });
  const host = S.players.find((q) => q.id === 'p1') ?? S.players.find((q) => !q.bot);
  if (host) pickCard(S, host, id);
}

function nextDay(S: State) {
  if (S.phase !== 'summary') return;
  S.save.day++;
  S.phase = 'prep';
  dropBots(S); // the crew mates go home
  S.hour = shiftOf(S).start;
  S.shift = emptyStats();
  for (const p of S.players) { p.smoked = 0; delete p.lastSmoke; p.brk = 0; p.strikes = 0; p.penance = null; p.high = 0; p.giggle = 0; p.meal = null; p.ate = false; p.custHits = 0; p.gunBan = false; p.dead = null; p.coffees = 0; delete p.lastCoffee; p.caf = 0; delete p.sip; }
  S.staff = null;
  S.pstats = {}; S.result = null;
  S.butts = [];
  S.customers = [];
  S.tickets = [];
  S.slips = [];
  S.gulls = []; delete S.gullIn;
  S.spawnIn = 3;
  delete S.courierIn;
}

/** The machines that used to come with the level (now bought on the tablet): granted once to an older save. */
const EQUIPMENT = ['softserve', 'falafel', 'spit', 'veggies'].flatMap((id) => UPGRADES.filter((u) => u.id === id));
const patienceMul = (S: State) => (has(S, 'patience') ? 1.2 : 1) * (has(S, 'toilets') ? TOILET.patience : 1) * (S.admin?.patienceK || 1);

export function rollOrder(S: State): string[] {
  const menu = activeMenu(S.save), lvl = S.save.level;
  const maxItems = Math.min(4, T.itemsPerOrder[1] + Math.floor(lvl / 6));
  const n = 1 + Math.floor(Math.random() * maxItems);
  const main = (k: string) => k === 'burger' || k === 'pita'; // a burger or a falafel pita
  const burgers = menu.filter((m) => main(m.kind)), sides = menu.filter((m) => !main(m.kind));
  const out: string[] = [];
  for (let i = 0; i < n; i++) {
    let pool = i === 0 ? (Math.random() < 0.8 ? burgers : sides) : Math.random() < 0.35 ? burgers : sides;
    if (!pool.length) pool = pool === burgers ? sides : burgers; // a menu with no sides (or no mains)
    // newer items a little more likely (they pay more)
    const w = pool.map((m) => 1 + m.level / 6);
    let r = Math.random() * w.reduce((a, b) => a + b, 0), k = 0;
    while (r > w[k] && k < pool.length - 1) r -= w[k++];
    out.push(withMods(S, pool[k].id));
  }
  return out;
}
/** Does this truck have this ingredient for a dish of this kind (its pan on the rack / in the corner, or its machine)? */
export function layerOn(S: State, kind: 'burger' | 'pita', l: Layer): boolean {
  const sv = S.save;
  if (l === 'patty') return true;
  if (l === 'bacon') return supplyOpen('bacon', sv);
  if (l === 'falafel' || l === 'shawarma') return kind === 'pita' && supplyOpen(l === 'falafel' ? 'falafelmix' : 'shawarma', sv);
  if (kind === 'burger') { const id = (BIN_LAYERS as readonly string[]).includes(l) ? `bin_${l}` : (X_LAYERS as readonly string[]).includes(l) && supplyOpen(LAYERS[l].supply!, sv) ? 'x' : null; return !!id; } // (user s50: the base pans always, an extra topping once the truck's dishes use it)
  const st = STATION_BY_ID[`pbin_${l}`];
  return !!st && stationOn(S, st);
}
/** Maybe a change or two on a dish the customer orders (user s46): without something in it, an extra of it, an add-on
 *  the truck has; a drink without ice. */
export function withMods(S: State, id: string): string {
  const m = MENU_BY_ID[id];
  if (!m) return id;
  if (m.kind === 'drink') return Math.random() < T.noIce ? lineId(id, [{ l: 'ice', add: false }]) : id;
  if ((m.kind !== 'burger' && m.kind !== 'pita') || Math.random() >= T.modChance) return id;
  const o = modOptions(m, (l) => layerOn(S, m.kind as 'burger' | 'pita', l)), mods: Mod[] = [];
  const n = Math.random() < T.modTwo ? 2 : 1;
  for (let tries = 0; mods.length < n && tries < 12; tries++) {
    const add = o.add.length > 0 && (Math.random() < T.modAdd || !o.without.length);
    const from: ModL[] = add ? o.add : o.without;
    if (!from.length) break;
    const l = from[Math.floor(Math.random() * from.length)];
    if (mods.some((x) => x.l === l)) continue;
    const next = lineId(id, [...mods, { l, add }]);
    if (lineOk(next)) mods.push({ l, add });
  }
  return lineId(id, mods);
}

function freeWaitingSpot(S: State) {
  for (let i = 0; i < CS.waiting.length; i++) if (!S.customers.some((c) => c.phase === 'wait' && c.spot === i)) return i;
  return Math.floor(Math.random() * CS.waiting.length);
}

// ------------------------------------------------------------------ step
/** Rush curve: 0 quiet … 1 rush (sunset and late evening). */
export function rush(h: number, rushes: [number, number, number][] = SHIFTS.evening.rushes) {
  return Math.min(1, rushes.reduce((a, [c, w, k]) => a + k * Math.exp(-(((h - c) / w) ** 2)), 0));
}

export function step(S: State, dt: number) {
  S.events.length = 0;
  S.time += dt;
  const sv = S.save, cm = cookMul(S);
  S.loose ??= [];
  S.tables ??= CS.tables.map(() => ({ dirty: false }));
  S.spills ??= [];
  if (!S.toilets || S.toilets.length !== STALLS.length || S.toilets.some((t) => t.mess.some((m) => typeof m === 'number'))) S.toilets = STALLS.map(() => ({ mess: [] })); // (an older state: 2 cabins)
  for (const tl of S.toilets) if (tl.busy !== undefined && !S.customers.some((c) => c.id === tl.busy && c.phase === 'toilet')) delete tl.busy;
  S.mopHome ??= true;
  wells(S);
  cardsSave(sv);
  if (sv.cards?.length && !sv.cards[0].opts) sv.cards[0].opts = drawCards(sv, sv.cards[0].lvl); // the next level-up's 3 cards
  // saves from before the shed: storage units bought without it get the shed they now stand in
  if (!sv.upgrades.includes(SHED_UP) && sv.upgrades.some((u) => UPGRADES.find((x) => x.id === u)?.needs === SHED_UP)) sv.upgrades.push(SHED_UP);
  if (sv.starter) { // (user s44) a new truck's carton of patties lived as a loose box in the fridge: now its floor spot
    ((sv.cabs ??= {}).cabF ??= [])[0] ??= [{ t: 'box', supply: 'patties', n: sv.starter }];
    delete sv.starter;
    S.loose = (S.loose ?? []).filter((l) => !l.starter);
  }
  syncLayout(S);
  restow(S, (sv.eq ?? 0) < 6); // (user s51) four places to a shelf: what older cabinets held is put away again
  if ((sv.eq ?? 0) < 6) sv.eq = 6;
  syncKits(S);
  syncPans(S);

  // truck size follows the crew, but only while preparing (never mid-shift)
  if (S.phase === 'prep' && sizeFor(S.players.length) !== S.size) {
    S.size = sizeFor(S.players.length);
    setLayout(S.size);
    S.players.forEach((p, i) => { const sp = PLAYER_SPAWN[i % PLAYER_SPAWN.length]; p.x = sp.x; p.z = sp.z; });
    ev(S, { e: 'resize', size: S.size });
    toast(S, S.size === 'L' ? HE.t.bigTruck : HE.t.smallTruck, 'info');
  }

  if (S.coffee && !S.players.some((q) => q.id === S.coffee!.pid)) S.coffee = null;

  // emotes: gestures run out, dances stop when the chef moves
  for (const p of S.players) {
    if (p.brk) p.brk = Math.max(0, p.brk - dt);
    if (p.caf) p.caf = Math.max(0, p.caf - dt);
    if (S.coffee?.pid === p.id && S.time - S.coffee.t > CREW.brew + 120) S.coffee = null; // a cup nobody came for
    if (p.sip !== undefined && S.time - p.sip > CREW.drink) delete p.sip;
    if (p.sit != null && (p.dead || p.penance || p.meal || (!CAB_SEATS.includes(p.sit) && !has(S, CREW_UP)))) p.sit = null;
    if (p.high) p.high = Math.max(0, p.high - dt);
    if (p.giggle) p.giggle = Math.max(0, p.giggle - dt);
    highTrouble(S, p, dt);
    if (!p.emote) continue;
    const e = EMOTE_BY_ID[p.emote.id];
    p.emote.t += dt;
    if (smoking(p.emote.id)) {
      // the smoke detector: smoking inside the truck → beep → the sprinkler
      if (insideTruck(p.x, p.z)) {
        const was = p.smokeIn ?? 0;
        p.smokeIn = was + dt;
        if (was < T.detectAfter && p.smokeIn >= T.detectAfter) ev(S, { e: 'smokeAlarm', pid: p.id });
        if (p.smokeIn >= T.detectAfter + T.sprinklerAfter) { sprinkle(S, p); continue; }
      } else p.smokeIn = 0;
      // a joint smoked outside: the high builds up with every drag (it stacks, up to highMax)
      if (p.emote.id === 'joint' && e) {
        if (!insideTruck(p.x, p.z)) p.high = Math.min(T.highMax, (p.high ?? 0) + dt * (1 + T.highPerJoint / e.dur));
        if (p.emote.t >= e.dur) {
          ev(S, { e: 'stoned', pid: p.id });
          if (S.phase === 'staff' && !insideTruck(p.x, p.z)) { staffCoins(S, p.id, STAFF.payJoint, 'joint'); tally(S, p.id, 'joints'); }
        }
      }
      // a whole cigarette smoked outside: a short break bonus, smaller for every one after the first
      else if (e && p.emote.t >= e.dur) {
        const secs = T.breakBuff[Math.min(T.breakBuff.length - 1, (p.smoked ?? 1) - 1)] ?? 0;
        if (secs > 0) { p.brk = secs; ev(S, { e: 'break', pid: p.id, secs }); }
      }
    }
    if (!e || (e.dur > 0 && p.emote.t >= e.dur) || (e.dance && p.moving) || p.held) p.emote = null;
  }

  // community service: walking over your own butt picks it up
  if (S.butts?.length) {
    S.butts = S.butts.filter((b) => {
      const p = S.players.find((q) => q.id === b.pid);
      if (!p?.penance) return false; // left the game / done
      if (Math.hypot(p.x - b.x, p.z - b.z) > 0.75) return true;
      p.penance.left--;
      p.act = S.time;
      ev(S, { e: 'butt', pid: p.id, x: b.x, z: b.z, left: p.penance.left });
      if (p.penance.left <= 0) p.penance = null;
      return false;
    });
  }

  // joints on the promenade: walking over one puts it in your pocket (if there's room)
  if (S.joints?.length) {
    S.joints = S.joints.filter((j) => {
      const p = S.players.find((q) => !q.penance && (q.joints ?? 0) < POCKET_JOINTS && Math.hypot(q.x - j.x, q.z - j.z) < 0.6);
      if (!p) return true;
      p.joints = (p.joints ?? 0) + 1;
      p.act = S.time;
      ev(S, { e: 'joint', pid: p.id, x: j.x, z: j.z });
      return false;
    });
  }

  // clock + shift phases
  if (S.phase === 'open' || S.phase === 'closing') {
    S.hour += dt / T.secsPerHour;
    if (S.phase === 'open' && S.hour >= shiftOf(S).end) {
      S.phase = 'closing';
      toast(S, HE.t.closing, 'info');
      for (const c of S.customers) if (c.phase === 'queue' || c.phase === 'arrive' || c.phase === 'wait') leave(S, c, true);
    }
  }

  if (S.phase === 'staff') stepStaff(S, dt);
  if (S.shots?.length) stepShots(S, dt);
  stepGulls(S, dt);
  stepRevenge(S, dt);
  stepArs(S, dt);
  if ((S.phase === 'open' || S.phase === 'closing') && S.loose.length) slipOnJunk(S); // an ars' flip-flop on the kitchen floor

  // spawning
  if (S.phase === 'open' && S.hour < shiftOf(S).lastOrder) {
    S.spawnIn -= dt;
    const queued = S.customers.filter((c) => c.phase === 'arrive' || c.phase === 'queue').length;
    const waiting = S.customers.filter((c) => c.phase === 'wait').length;
    if (S.spawnIn <= 0 && queued < T.maxQueue && waiting < T.maxWaiting) {
      spawnCustomer(S);
      const r = rush(S.hour, shiftOf(S).rushes), crew = Math.max(1, S.players.length);
      const slow = 1 + T.spawnSlowK * Math.max(0, (T.spawnSlowTo - sv.level) / (T.spawnSlowTo - 1)); // fewer at the first levels (user s50)
      const base = (T.spawnEvery[0] + (T.spawnEvery[1] - T.spawnEvery[0]) * r) * slow;
      // the rating brings people: ★1 ≈ 0.7× customers, ★3 ≈ 1×, ★5 ≈ 1.3×; the word spreads a little every day
      const fame = (0.55 + sv.rep * 0.15) * (1 + Math.min(0.25, sv.day * 0.01));
      S.spawnIn = (base / fame / (1 + 0.3 * (crew - 1))) * (0.75 + Math.random() * 0.5) / Math.max(0.05, S.admin?.spawnK ?? 1);
    }
    if (sv.level >= TAKEAWAY.courierLevel) {
      S.courierIn ??= courierGap(S);
      S.courierIn -= dt;
      if (S.courierIn <= 0) {
        S.courierIn = courierGap(S);
        if (S.customers.filter((c) => c.courier && c.phase === 'wait').length < TAKEAWAY.courierMax && waiting < T.maxWaiting) spawnCourier(S);
      }
    }
  }

  // grill
  let burning = false;
  for (const g of S.grill) {
    if (!g.item) continue;
    if (g.side === 1) g.item.s1 += dt * cm; else g.item.s2 += dt * cm;
    if (meatQ(g.item) === 'burnt') {
      if (g.burntFor === 0) fx(S, 'burn');
      g.burntFor += dt;
      if (g.burntFor > T.fireAfterBurnt) { if (!S.fire.on && !burning) score(S, g.by, 'burnt', 2); burning = true; }
    }
  }
  if (burning && !S.fire.on && !S.admin?.noFire) {
    S.fire = { on: true, t: 0, hp: T.extinguish };
    toast(S, HE.t.fire, 'bad');
    if (S.phase === 'staff' && S.staff) staffCoins(S, S.staff.cook, -STAFF.fineFire, 'fire');
    fx(S, 'fire', 'grill0');
  }
  if (S.fire.on) S.fire.t += dt;

  // fryer, drinks, soft serve
  for (const b of S.baskets) if (b.state === 'cooking') {
    const was = b.t;
    b.t += dt * speedK(S, 'fryer');
    const ck = fryT(b.f).cook;
    if (was < ck && b.t >= ck) fx(S, 'ding', 'fryer0');
  }
  const ff = corner(S).ffryer;
  if (ff.state === 'cooking') {
    const was = ff.t;
    ff.t += dt * speedK(S, 'falafel');
    if (was < T.falafelCook && ff.t >= T.falafelCook) fx(S, 'ding', 'ffryer');
    if (was < T.falafelCook + T.falafelBurn && ff.t >= T.falafelCook + T.falafelBurn) fx(S, 'burn', 'ffryer');
  }
  const sp = corner(S).spit!;
  if (sp.meat > 0 && S.phase !== 'summary') {
    const was = spitState(S);
    sp.t += dt * speedK(S, 'spit');
    const now = spitState(S);
    if (was === 'roast' && now === 'ready') fx(S, 'ding', 'spit');
    if (was === 'ready' && now === 'burnt') fx(S, 'burn', 'spit');
  }
  const ice = S.iceTap?.cup;
  if (ice && !ice.ice && S.iceTap!.run !== false) { // the ice tap fills the cup with ice (once its tap was clicked)
    ice.iceK = Math.min(1, (ice.iceK ?? 0) + (dt * speedK(S, 'drinks')) / T.iceFill);
    if (ice.iceK >= 1) { ice.ice = true; fx(S, 'ding', 'ice'); }
  }
  for (const k in S.nozzles) {
    const n = S.nozzles[k];
    if (!n.cup || n.run === false) continue; // (standing under it, not poured yet)
    // a high chef's heavy hand: the cup fills faster and overflows sooner
    const by = n.by ? S.players.find((q) => q.id === n.by) : undefined, hk = highK(by);
    if (n.cup.fill < 1) n.cup.fill = Math.min(1, n.cup.fill + (dt * speedK(S, 'drinks') * (1 + T.highPour * hk)) / T.pour);
    else n.over += dt / (1 - T.highOverflow * hk);
    if (n.over > T.overflow) {
      // left under the nozzle too long: it overflows, the cup is lost and the floor is sticky
      const st = STATION_BY_ID[`nozzle_${k}`];
      n.cup = null; n.over = 0;
      addSpill(S, st.x + (Math.random() - 0.5) * 0.3, TRUCK.hatchFront - 0.25, true, 'soda');
      if (by && hk > 0.25) ev(S, { e: 'high', pid: by.id, what: 'pour' });

    }
  }
  if (S.softserve.cone && S.softserve.cone.fill < 1) S.softserve.cone.fill = Math.min(1, S.softserve.cone.fill + (dt * speedK(S, 'softserve')) / T.softServe);
  if (S.softserve.cup && S.softserve.cup.fill < 1) S.softserve.cup.fill = Math.min(1, S.softserve.cup.fill + (dt * speedK(S, 'softserve')) / T.shake);

  // held actions: wipe a table, mop a spill, put out a fire
  for (const p of S.players) {
    if (!p.hold) continue;
    const sp = spillOf(S, p.hold.id), st = STATION_BY_ID[p.hold.id], hd = dt * (p.brk ? T.breakChores : 1) * (p.caf ? CREW.chores : 1) * (p.high ? T.highChores : 1);
    if (sp) {
      if (p.held?.t !== 'mop' || !canReachSpill(p, sp)) { p.hold = null; continue; }
      p.hold.t += hd;
      if (p.hold.t >= T.mopSpill) { S.spills = S.spills.filter((q) => q !== sp); p.hold = null; fx(S, 'pour'); score(S, p.id, 'clean'); }
      continue;
    }
    if (st?.kind === 'push') {
      if (S.phase !== 'staff' || S.staff?.sub !== 'cook' || p.held || !canReach(S, p, st)) { p.hold = null; continue; }
      p.hold.t += dt;
      continue;
    }
    if (st?.kind === 'toilet') {
      const i = +st.arg!, tl = S.toilets?.[i];
      if (!tl?.mess.length || p.held?.t !== 'mop' || !canReach(S, p, st) || cabinBusy(S, i)) { p.hold = null; continue; }
      p.hold.t += hd;
      if (p.hold.t >= TOILET.clean) {
        tl.mess.pop(); // the newest mess first
        score(S, p.id, 'clean');
        ev(S, { e: 'wc', what: 'clean', i });
        if (tl.mess.length) p.hold.t = 0; // keep holding: the next one
        else { p.hold = null; toast(S, HE.wc.cleaned, 'good'); }
      }
      continue;
    }
    if (st?.kind === 'table') {
      const tb = S.tables[+st.arg!];
      if (!tb?.dirty || !canReach(S, p, st)) { p.hold = null; continue; }
      p.hold.t += hd;
      if (p.hold.t >= T.cleanTable) { tb.dirty = false; p.hold = null; fx(S, 'trash', st.id); score(S, p.id, 'clean'); }
      continue;
    }
    if (!st || !S.fire.on || p.held?.t !== 'extinguisher' || !canReach(S, p, st)) { p.hold = null; continue; }
    p.hold.t += hd;
    S.fire.hp -= hd;
    if (S.fire.hp <= 0) {
      S.fire.on = false;
      for (const g of S.grill) if (g.item && meatQ(g.item) === 'burnt') { g.item = null; g.burntFor = 0; }
      for (const q of S.players) q.hold = null;
      sv.totals.fires++;
      score(S, p.id, 'fires');
      toast(S, HE.t.fireOut, 'good');
      fx(S, 'fireOut', 'grill0');
      badge(S, 'firefighter');
    }
  }

  // deliveries
  for (const d of S.deliveries) d.eta -= dt;
  const came: string[] = [];
  for (const d of S.deliveries.filter((q) => q.eta <= 0)) {
    const i = S.drops.findIndex((x) => !x);
    if (i < 0) break;
    setDrop(S, i, { t: 'box', supply: d.supply });
    S.deliveries.splice(S.deliveries.indexOf(d), 1);
    if (!came.includes(SUPPLIES[d.supply].he)) came.push(SUPPLIES[d.supply].he);
    fx(S, 'box', `drop${i}`);
  }
  if (came.length) toast(S, `${HE.t.delivered}: ${came.slice(0, 3).join(', ')}${came.length > 3 ? ` ${HE.tasks.more(came.length - 3)}` : ''}`, 'info');

  // a door under the counter swings shut once everybody walked away from it (user s51: 1.5 m was less than the reach, so
  // a door opened from a step back slammed at once)
  for (const id of Object.keys(S.doors ?? {})) {
    const d = DOORS[id];
    if (!d || !S.players.some((q) => !q.dead && Math.hypot(q.x - d.x, q.z - d.z) < T.doorShut)) setDoor(S, id, false);
  }
  // a random kitchen spill now and then during service
  if (S.phase === 'open' && Math.random() < dt / T.spillEvery && (S.spills?.length ?? 0) < 4) {
    addSpill(S, TRUCK.minX + 0.8 + Math.random() * (TRUCK.maxX - TRUCK.minX - 1.6), (TRUCK.backFront + TRUCK.hatchFront) / 2 + (Math.random() - 0.5) * 0.4, true, Math.random() < 0.5 ? 'oil' : 'ketchup');
  }

  // tickets
  for (const tk of S.tickets) tk.t += dt;
  S.tickets = S.tickets.filter((tk) => tk.status === 'open' || tk.t < 2.5);

  stepPickups(S);
  stepCustomers(S, dt);
}

const courierGap = (S: State) => {
  const r = rush(S.hour, shiftOf(S).rushes), [q, b] = TAKEAWAY.courierEvery;
  return (b + (q - b) * r) * (0.75 + Math.random() * 0.5) / Math.max(0.05, S.admin?.spawnK ?? 1);
};
/** An online order: the slip prints right away, the courier walks up to the hatch and waits for the bag. */
export function spawnCourier(S: State) {
  const sp = CS.spawns[Math.floor(Math.random() * CS.spawns.length)];
  const items = rollOrder(S), spot = freeWaitingSpot(S);
  const max = (T.foodPatienceBase + T.foodPatiencePerItem * items.length) * patienceMul(S) * TAKEAWAY.courierPatience;
  const c: Customer = {
    id: S.nextId++, look: Math.floor(Math.random() * 1e6), x: sp.x, z: sp.z, yaw: 0, phase: 'wait',
    tx: CS.waiting[spot].x, tz: CS.waiting[spot].z, patience: max, max, ticket: null, t: 0, spot, mood: 0, togo: true, courier: true,
  };
  const tk: Ticket = { id: S.ticketNum++, customer: c.id, items, born: S.time, status: 'open', t: 0, togo: 'courier' };
  c.ticket = tk.id;
  S.customers.push(c); S.tickets.push(tk);
  (S.slips ??= []).push(tk.id);
  fx(S, 'print', 'printer');
  toast(S, HE.takeaway.online(tk.id), 'info');
}

export function spawnCustomer(S: State) {
  const sp = CS.spawns[Math.floor(Math.random() * CS.spawns.length)];
  S.customers.push({
    id: S.nextId++, look: Math.floor(Math.random() * 1e6), x: sp.x, z: sp.z, yaw: 0,
    phase: 'arrive', tx: sp.x, tz: sp.z, patience: T.queuePatience * patienceMul(S), max: T.queuePatience * patienceMul(S),
    ticket: null, t: 0, spot: 0, mood: 0,
  });
  if (rollArs(S)) arsArrive(S, S.customers[S.customers.length - 1]); // a rowdy one (a few a shift)
}

export function leave(S: State, c: Customer, angry: boolean) {
  const tl = c.wc && c.wc.i >= 0 ? S.toilets?.[c.wc.i] : undefined;
  if (tl?.busy === c.id) delete tl.busy;
  if (angry) {
    c.phase = 'angry';
    S.shift.lost++;
    S.shift.stars.push(0);
    const ars = !!c.ars && c.ars.st !== 3;
    review(S, Math.random() < 0.5 ? 0.5 : 1, ars ? 'ars' : 'angry');
    const sh = HE.reviews.shouts;
    if (ars) arsStormOff(S, c);
    else say(S, c, originCurse(S, 'shouts') ?? sh[Math.floor(Math.random() * sh.length)], 'bad');
    const tk = S.tickets.find((t) => t.id === c.ticket);
    if (tk && tk.status === 'open') { tk.status = 'lost'; tk.t = 0; dropTray(S, tk.id); }
    fx(S, 'angry');
  } else c.phase = 'leave';
  c.t = 0;
  const sp = CS.spawns.reduce((a, b) => (Math.hypot(b.x - c.x, b.z - c.z) < Math.hypot(a.x - c.x, a.z - c.z) ? b : a));
  c.tx = sp.x; c.tz = sp.z;
}

// ------------------------------------------------------------------ the restroom
/** A customer who's done (served / ate): from TOILET.level some need the toilet first (a free stall in the restroom,
 *  or the truck's wheel when there's none), the rest go home. */
export function done(S: State, c: Customer, force?: { poo: boolean }) {
  if (c.courier) { leave(S, c, false); return; } // on to the next delivery
  if (force || (S.save.level >= TOILET.level && !c.wc && S.phase !== 'staff' && Math.random() < (has(S, 'toilets') ? TOILET.need : TOILET.needWild))) {
    const poo = force ? force.poo : Math.random() < TOILET.poo;
    if (has(S, 'toilets')) {
      const tl = S.toilets ?? [];
      const free = tl.map((_, i) => i).filter((i) => tl[i].busy === undefined).sort((a, b) => tl[a].mess.length - tl[b].mess.length || Math.random() - 0.5);
      if (free.length) {
        const i = free[0], f = WC_AT.front(i);
        tl[i].busy = c.id;
        c.phase = 'toilet'; c.t = 0;
        c.wc = { i, poo, st: 'go', path: [WC_AT.entry.x, WC_AT.entry.z, f.x, f.z] };
        c.tx = WC_AT.door.x; c.tz = WC_AT.door.z;
        return;
      }
    } else if (!S.customers.some((q) => q.phase === 'toilet' && q.wc?.i === -1)) {
      c.phase = 'toilet'; c.t = 0;
      c.wc = { i: -1, poo, st: 'go', path: [] };
      c.tx = PEE_SPOT.x + (Math.random() - 0.5) * 0.3; c.tz = PEE_SPOT.z + (poo ? 0.25 : 0);
      return;
    }
  }
  leave(S, c, false);
}
/** The customer starts doing it here (facing −z to pee, +z to squat). */
function startAct(S: State, c: Customer, w: Wc) {
  w.st = 'act'; w.t = S.time;
  ev(S, { e: 'wc', what: 'act', i: w.i, id: c.id, poo: w.poo, x: c.x, z: c.z });
}
const actFor = (w: Wc) => (w.gross ? TOILET.disgust : 0) + (w.poo ? TOILET.pooFor : TOILET.peeFor);
/** Messes a finished visit leaves in stall tl. */
function soil(S: State, tl: Toilet, w: Wc) {
  const add = (k: MessKind) => { if (tl.mess.length < TOILET.max) tl.mess.push({ k, s: S.nextId++ }); };
  if (Math.random() < TOILET.messChance) add(w.poo ? 'floor' : 'pee');
  const X = TOILET.extra;
  if (!w.poo) { if (Math.random() < X.splash) add('splash'); return; }
  for (const k of ['poop', 'smear', 'paper', 'wall'] as const) if (Math.random() < X[k]) add(k);
}

/** A customer on their way to / in the toilet (d = distance to where they're walking). */
function stepToilet(S: State, c: Customer, d: number) {
  const w = c.wc!;
  const tl = w.i >= 0 ? S.toilets?.[w.i] : undefined;
  if (w.i >= 0 && (!tl || !has(S, 'toilets'))) { leave(S, c, false); return; }
  if (d <= 0.1 && w.path.length) { // the next waypoint
    c.tx = w.path.shift()!; c.tz = w.path.shift()!;
    if (w.i >= 0 && Math.abs(c.tz - WC_AT.entry.z) < 0.01 && Math.abs(c.tx - WC_AT.entry.x) < 0.01) ev(S, { e: 'wc', what: 'door', i: w.i, x: WC_AT.door.x, z: RESTROOM.z1 });
    return;
  }
  if (w.st === 'act') {
    c.yaw = w.poo ? 0 : Math.PI;
    if (S.time - w.t! < actFor(w)) return;
    // done: the mess stays behind
    if (!tl || w.gross) {
      // on the truck's wheel / the restroom floor in front of a gross stall: a puddle or a pile to mop
      if ((S.spills?.length ?? 0) < 16) addSpill(S, c.x + (Math.random() - 0.5) * 0.1, c.z - (w.poo ? 0.15 : 0.5), false, w.poo ? 'poo' : 'pee');
      if (w.gross) review(S, TOILET.stars, 'toilet');
    } else soil(S, tl, w);
    ev(S, { e: 'wc', what: 'done', i: w.i, id: c.id, poo: w.poo, x: c.x, z: c.z });
    if (w.i < 0) { leave(S, c, false); return; }
    // out of the stall (it's free again), maybe past a sink, out of the door
    if (tl?.busy === c.id) delete tl.busy;
    const stepped = !!tl && !w.gross && tl.mess.some((m) => m.k === 'floor') && Math.random() < TOILET.prints;
    if (stepped && (S.spills?.length ?? 0) < 16) addSpill(S, c.x + 0.45, WC_AT.front(w.i).z, false, 'prints');
    const f = WC_AT.front(w.i), free = SINKS.map((_, k) => k).filter((k) => !S.customers.some((q) => q.wc?.sink === k && q.wc.st === 'wash'));
    w.path = [];
    if (!w.gross) w.path.push(f.x, f.z);
    if (free.length && Math.random() < TOILET.wash) { const k = free[Math.floor(Math.random() * free.length)], sp = WC_AT.sink(k); w.sink = k; w.st = 'wash'; w.path.push(sp.x, sp.z); }
    else w.st = 'out';
    w.path.push(WC_AT.entry.x, WC_AT.entry.z, WC_AT.door.x, WC_AT.door.z);
    if (w.st === 'wash') w.path.splice(w.path.length - 4); // the exit comes after the wash
    delete w.t;
    c.tx = w.path.shift()!; c.tz = w.path.shift()!;
    return;
  }
  if (d > 0.1) return;
  switch (w.st) {
    case 'go': // at the truck's wheel, or at the stall's door: in, or too gross
      if (!tl) { startAct(S, c, w); toast(S, `${pick(w.poo ? HE.wc.wildPoo : HE.wc.wild)}`, 'info'); ev(S, { e: 'wc', what: 'wild', i: -1, id: c.id }); return; }
      if (tl.mess.length >= TOILET.gross) {
        w.gross = true; delete tl.busy;
        say(S, c, pick(HE.wc.gross), 'bad');
        ev(S, { e: 'wc', what: 'gross', i: w.i, id: c.id, x: c.x, z: c.z });
        startAct(S, c, w);
        return;
      }
      { const sp = w.poo ? WC_AT.squat(w.i) : WC_AT.pee(w.i); c.tx = sp.x; c.tz = sp.z; w.st = 'in'; }
      return;
    case 'in': startAct(S, c, w); return;
    case 'wash':
      c.yaw = 0; // facing the mirror
      if (w.t === undefined) { w.t = S.time; ev(S, { e: 'wc', what: 'wash', i: w.sink ?? 0, id: c.id, x: c.x, z: c.z }); return; }
      if (S.time - w.t < TOILET.washFor) return;
      if (Math.random() < TOILET.washSplash && (S.spills?.length ?? 0) < 16) addSpill(S, c.x + (Math.random() - 0.5) * 0.3, c.z - 0.25, false, 'water');
      w.st = 'out'; delete w.t;
      w.path = [WC_AT.entry.x, WC_AT.entry.z, WC_AT.door.x, WC_AT.door.z];
      c.tx = w.path.shift()!; c.tz = w.path.shift()!;
      return;
    case 'out': leave(S, c, false); return;
  }
}
const pick = <X>(a: readonly X[]) => a[Math.floor(Math.random() * a.length)];

function stepCustomers(S: State, dt: number) {
  // queue order = arrival order
  const line = arsLine(S, S.customers.filter((c) => c.phase === 'arrive' || c.phase === 'queue').sort((a, b) => a.id - b.id)); // (an ars cuts in)
  line.forEach((c, i) => {
    c.spot = i;
    c.tx = CS.register.x + CS.queueDir.x * CS.queueGap * i;
    c.tz = CS.register.z + CS.queueDir.z * CS.queueGap * i;
  });
  const fireMul = S.fire.on ? 1.4 : 1;
  for (const c of S.customers) {
    c.t += dt;
    const speed = c.phase === 'angry' || c.phase === 'leave' ? 1.9 : 1.5;
    const d = Math.hypot(c.tx - c.x, c.tz - c.z), stunned = c.ars?.slap !== undefined && S.time - c.ars.slap < ARS.slapDown; // slapped: on his butt
    if (d > 0.05 && !stunned) {
      const k = Math.min(1, (speed * dt) / d);
      c.x += (c.tx - c.x) * k; c.z += (c.tz - c.z) * k;
      c.yaw = Math.atan2(c.tx - c.x, c.tz - c.z);
    } else if (stunned) { /* on his butt, still facing whoever slapped him */ } else if (c.phase === 'queue') c.yaw = Math.atan2(CS.register.x - c.x, 0.95 - c.z); // face the hatch
    else if (c.phase === 'wait' || c.phase === 'served') c.yaw = Math.PI; // face the truck
    switch (c.phase) {
      case 'arrive': if (d < 0.1) { c.phase = 'queue'; c.t = 0; } break;
      case 'queue':
        if (!c.want && c.spot === 0 && d < 0.4 && (S.phase === 'open' || S.phase === 'closing')) { // at the register: what they want (a bubble over their head)
          c.want = rollOrder(S);
          if (S.save.level >= TAKEAWAY.level && !c.ars && Math.random() < TAKEAWAY.chance) { // "to go, please"
            c.togo = true;
            const L = HE.takeaway.ask; say(S, c, L[Math.floor(Math.random() * L.length)], 'info');
          }
        }
      // falls through
      case 'wait':
        if (c.courier && !c.hi && d < 0.1) { c.hi = true; const L = HE.takeaway.courier; say(S, c, L[Math.floor(Math.random() * L.length)](c.ticket ?? 0), 'info'); }
        if (c.pick !== undefined) { if (d < 0.1 && c.t > 0.3) pickUp(S, c); break; } // their tray is ready: on the way to take it
        if (S.admin?.patienceK !== 0) c.patience -= dt * fireMul;
        if (c.patience <= 0) leave(S, c, true);
        else if (!c.grumbled && c.patience / c.max < 0.25) {
          c.grumbled = true;
          if (Math.random() < 0.6) { const g = HE.reviews.grumbles; say(S, c, originCurse(S, 'grumbles') ?? g[Math.floor(Math.random() * g.length)], 'info'); }
        }
        break;
      case 'served':
        if (c.togo && c.t > 1.2) { done(S, c); break; } // takeaway: off with the bag
        if (c.t > 1.6) {
          const table = CS.tables.findIndex((_, i) => !S.tables[i]?.dirty && !S.customers.some((q) => q.phase === 'eat' && q.spot === i));
          if (table >= 0 && Math.random() < 0.55) {
            c.phase = 'eat'; c.spot = table; c.t = 0; c.tx = CS.tables[table].x; c.tz = CS.tables[table].z;
            if (Math.random() < T.jointChance && (S.joints?.length ?? 0) < T.jointsMax) c.joint = true; // lights one after the meal
          }
          else done(S, c);
        }
        break;
      case 'eat':
        if (c.t > 28) {
          const tb = S.tables[c.spot];
          if (tb) tb.dirty = true; // wrappers, cups and crumbs left behind
          if (c.joint) dropJoint(S, c.spot);
          if (Math.random() < 0.25) addSpill(S, c.x + (Math.random() - 0.5) * 1.2, c.z + 0.6 + Math.random() * 0.6, false, 'food');
          done(S, c);
        }
        break;
      case 'toilet': stepToilet(S, c, d); break;
      case 'angry': if (c.t > 1.4 && d < 0.1) c.phase = 'leave'; break;
    }
  }
  S.customers = S.customers.filter((c) => !(c.phase === 'leave' && Math.hypot(c.tx - c.x, c.tz - c.z) < 0.2));
}

// ------------------------------------------------------------------ staff meal
/** Finished food (thrown away by the cook during the meal = a fine). */
const FOOD: Item['t'][] = ['meat', 'bun', 'burger', 'fries', 'vessel', 'pita', 'cup', 'cone'];
/** Finished food that was fine (in the trash = minus points; a burnt / wrong one is the right thing to throw away). */
const goodFood = (h: Item) => (h.t === 'burger' && !spoiled(h)) || h.t === 'fries' || (h.t === 'vessel' && h.n > 0 && !h.burnt) || h.t === 'pita' || ((h.t === 'cup' || h.t === 'cone') && h.fill >= 0.95);
/** The kitchen parts the meal may change: put back exactly as they were when it ends. */
const KITCHEN = ['grill', 'fire', 'iceTap', 'baskets', 'hold', 'nozzles', 'softserve', 'pita', 'ffryer', 'fballs', 'spit', 'shaw', 'pass'] as const;

/** Closing: every customer who still wanted something is gone (the ones eating may stay). */
export const staffReady = (S: State) => S.phase === 'closing' && !S.customers.some((c) => c.phase === 'arrive' || c.phase === 'queue' || c.phase === 'wait' || c.phase === 'served');

/** The save as it should be written to disk: during the meal the real stock is the one put aside. */
export function diskSave(S: State): Save {
  if (S.phase !== 'staff' || !S.staff) return S.save;
  return { ...S.save, stock: JSON.parse(S.staff.snap).stock };
}

/** Seat s = table ⌊s/2⌋, side s % 2 (0 = the chair south of the table, 1 = north). */
export function seatPos(seat: number) {
  const t = CS.tables[Math.floor(seat / 2)], side = seat % 2;
  return { x: t.x, z: side ? t.z - 1.5 : t.z, yaw: side ? 0 : Math.PI };
}
/** A free chair at table i (−1 = none): not taken by a crew member or a customer still eating there. */
export function freeSeat(S: State, i: number): number {
  for (const side of [0, 1]) {
    const s = i * 2 + side;
    if (S.players.some((q) => q.meal?.seat === s)) continue;
    if (side === 0 && S.customers.some((c) => c.phase === 'eat' && c.spot === i)) continue;
    return s;
  }
  return -1;
}

/** Can w take their tray now? Free hands, not eating yet, and (unless they are the one serving) at the hatch. */
function canTakeTray(S: State, w: Player, server?: Player) {
  if (w.held || w.meal || w.ate) return false;
  if (server && w.id === server.id) return true;
  const h = TRUCK.hatch, dx = Math.max(0, h.x0 - w.x, w.x - h.x1), dz = w.z - TRUCK.maxZ;
  return dz > 0 && Math.hypot(dx, dz) <= STAFF.hatchReach;
}

/** The order prompt (kiosk outside, or the register for the cook). */
function staffOrderPrompt(S: State, p: Player): Prompt {
  const H = HE.p;
  if (S.staff?.sub !== 'cook') return { info: H.staffOn };
  const tk = S.tickets.find((t) => t.staff === p.id);
  if (p.ate || p.meal || p.held?.t === 'tray' || tk?.status === 'served') return { info: H.orderDone };
  if (tk) return { info: H.ordered };
  return { main: H.orderStaff };
}

/** The staff meal's draw: anyone but the last meal's cook (a name shared by two chefs: by pid), when there is a choice. */
export function drawCook(S: State) {
  const lc = S.save.lastCook, pl = S.players;
  const was = (p: Player) => !!lc && (pl.filter((q) => q.name === lc.n).length === 1 ? p.name === lc.n : p.id === lc.id);
  const pool = pl.length > 1 && pl.some((p) => !was(p)) ? pl.filter((p) => !was(p)) : pl;
  return pool[Math.floor(Math.random() * pool.length)];
}

export function startStaff(S: State) {
  if (!S.players.length) return;
  dropBots(S);
  const cook = drawCook(S);
  S.save.lastCook = { id: cook.id, n: cook.name };
  const kitchen: Record<string, unknown> = {};
  for (const k of KITCHEN) kitchen[k] = (S as unknown as Record<string, unknown>)[k];
  S.staff = {
    id: Math.floor(Math.random() * 1e9), cook: cook.id, t: 0, sub: 'cook', endT: 0,
    snap: JSON.stringify({ stock: S.save.stock, kitchen }), firstId: S.nextId, coins: {}, log: {}, votes: [],
  };
  // the meal's own stock: everything full and free (cigarettes stay real: the lockers are closed for the meal)
  for (const k of SUPPLY_KEYS) if (k !== 'cigs') S.save.stock[k] = Math.max(S.save.stock[k] ?? 0, STAFF.stock);
  S.fballs = T.fballsMax; S.shaw = T.shawMax;
  S.tickets = [];
  S.phase = 'staff';
  S.ball = { x: BALL_HOME.x, y: BALL.r, z: BALL_HOME.z, vx: 0, vy: 0, vz: 0 };
  S.graffiti = [];
  S.range = { down: {}, holes: [] };
  for (const p of S.players) {
    p.meal = null; p.ate = false; p.hold = null;
    if (p.id === cook.id || !p.held || p.held.t === 'box') continue; // (a carton stays in the hands)
    homeTool(S, p.held);
    p.held = null; // food is dropped: they're going out
  }
  if (S.players.length === 1 && BOTS.count[1] > 0) spawnBots(S); // a solo chef gets a crew
  ev(S, { e: 'staff', what: 'start', cook: cook.id });
}

function staffOrder(S: State, p: Player, items: unknown) {
  const sf = S.staff;
  if (S.phase !== 'staff' || !sf || sf.sub !== 'cook' || !Array.isArray(items)) return;
  if (p.ate || p.meal || S.tickets.some((t) => t.staff === p.id)) return; // one order each
  const menu = unlocked(S).map((m) => m.id);
  if (!items.length || items.length > STAFF.maxItems || !items.every((x) => typeof x === 'string' && menu.includes(x))) return;
  const list = items as string[];
  if (list.filter((id) => MENU_BY_ID[id].kind === 'burger' || MENU_BY_ID[id].kind === 'pita').length > STAFF.maxMains) return;
  S.tickets.push({ id: S.ticketNum++, customer: -1, items: [...list], born: S.time, status: 'open', t: 0, staff: p.id });
  ev(S, { e: 'staff', what: 'order', pid: p.id });
  fx(S, 'order', 'register');
}

/** The cook hands an order over: a tray into its owner's hands. The cook earns coins (+ a speed tip, − fines). */
function serveStaff(S: State, tk: Ticket, slots: number[]) {
  const sf = S.staff!, w = S.players.find((q) => q.id === tk.staff);
  if (!w) return;
  let bit = 0;
  for (const k of slots) { const it = S.pass[k]!; if ((it.t === 'burger' || it.t === 'fries' || it.t === 'pita') && it.bit) bit++; S.pass[k] = null; }
  w.held = { t: 'tray', items: [...tk.items], who: w.id };
  tk.status = 'served'; tk.t = 0;
  const wait = S.time - tk.born, n = tk.items.length, base = STAFF.payItem * n;
  const k = Math.max(0, Math.min(1, 1 - (wait - STAFF.fastSecs) / (STAFF.lateSecs - STAFF.fastSecs)));
  const tip = Math.round(base * STAFF.tipMax * k);
  const fine = (wait > STAFF.lateSecs ? STAFF.fineLate : 0) + (bit ? STAFF.fineBite : 0);
  const lg = (sf.log[sf.cook] ??= { dishes: 0, tips: 0, fines: 0, pranks: 0 });
  lg.dishes += n; lg.tips += tip;
  staffCoins(S, sf.cook, base + tip, 'dish');
  if (fine) staffCoins(S, sf.cook, -fine, bit ? 'bite' : 'late');
  ev(S, { e: 'staff', what: 'served', pid: w.id, cook: sf.cook });
  fx(S, 'ding', 'pass0');
}

/** Count something a crew member did this meal (for the awards). */
function tally(S: State, pid: string | undefined, k: Exclude<keyof StaffLog, 'dishes' | 'tips' | 'fines' | 'pranks'>, n = 1) {
  const sf = S.staff;
  if (!sf || !pid || S.phase !== 'staff') return;
  const lg = (sf.log[pid] ??= { dishes: 0, tips: 0, fines: 0, pranks: 0 });
  lg[k] = (lg[k] ?? 0) + n;
}
/** The awards, in show order: for each stat, the crew member with the most (at least 1; a tie goes to the first). */
export const AWARD_STATS: AwardStat[] = ['dishes', 'range', 'hits', 'goals', 'graffiti', 'swings', 'joints', 'noise', 'slips'];
export function staffAwards(S: State): Award[] {
  const sf = S.staff;
  if (!sf) return [];
  const out: Award[] = [];
  for (const stat of AWARD_STATS) {
    let best: Award | null = null;
    for (const p of S.players) {
      const n = sf.log[p.id]?.[stat] ?? 0;
      if (n > 0 && (!best || n > best.n)) best = { stat, pid: p.id, n };
    }
    if (best) out.push(best);
  }
  return out;
}
/** The ending's line-up: the crew in a row in front of the hatch, facing the sea (and the camera). */
export function lineupPos(i: number, n: number) {
  const T2 = TRUCK, hx = (T2.hatch.x0 + T2.hatch.x1) / 2;
  return { x: hx + (i - (n - 1) / 2) * 1.05, z: T2.maxZ + 2.4, yaw: 0 };
}

/** Coins for (or off) a crew member this meal: never below 0 in total; the fun of the others is capped. */
export function staffCoins(S: State, pid: string, n: number, why: Extract<SimEvent, { e: 'coins' }>['why']) {
  const sf = S.staff;
  if (!sf || !n) return;
  const lg = (sf.log[pid] ??= { dishes: 0, tips: 0, fines: 0, pranks: 0 });
  if (why === 'joint' || why === 'truck' || why === 'cook' || why === 'inside' || why === 'mate' || why === 'rock' || why === 'goal' || why === 'graffiti' || why === 'ballIn' || why === 'range') { n = Math.min(n, STAFF.othersCap - lg.pranks); if (n <= 0) return; lg.pranks += n; }
  const was = sf.coins[pid] ?? 0;
  sf.coins[pid] = Math.max(0, was + n);
  if (n < 0) lg.fines += was - sf.coins[pid];
  ev(S, { e: 'coins', pid, n, why });
}

/** "End shift" (after STAFF.skipAfter): more than half the crew (the host alone settles a tie). */
function staffVote(S: State, p: Player) {
  const sf = S.staff;
  if (S.phase !== 'staff' || !sf || sf.sub !== 'cook' || sf.t < STAFF.skipAfter) return;
  if (!sf.votes.includes(p.id)) sf.votes.push(p.id);
  if (p.bot) return;
  const n = humanCount(S), v = sf.votes.filter((id) => S.players.some((q) => q.id === id && !q.bot));
  ev(S, { e: 'staff', what: 'vote', pid: p.id });
  if (v.length * 2 > n || (v.length * 2 === n && v.includes('p1'))) staffOutro(S);
}

export function staffOutro(S: State) {
  const sf = S.staff!;
  sf.awards = staffAwards(S);
  for (const a of sf.awards) staffCoins(S, a.pid, STAFF.payAward, 'award');
  sf.sub = 'end'; sf.endT = 0;
  // everyone out front in a row (the cook too), hands free, dancing; the truck stops rocking
  const dances = ['groove', 'chicken', 'disco', 'twist', 'belly', 'party'];
  S.players.forEach((p, i) => {
    const at = lineupPos(i, S.players.length);
    p.x = at.x; p.z = at.z; p.yaw = at.yaw;
    p.meal = null; p.hold = null; p.slip = undefined; p.giggle = 0;
    if (p.held && p.held.t !== 'box') { homeTool(S, p.held); p.held = null; }
    p.emote = p.held ? null : { id: dances[(i + sf.id) % dances.length] as EmoteId, t: 0 };
  });
  S.rock = null; S.shots = [];
  ev(S, { e: 'staff', what: 'end', awards: sf.awards });
}

function stepStaff(S: State, dt: number) {
  const sf = S.staff;
  if (!sf) { S.phase = 'closing'; return; }
  sf.t += dt;
  if (!S.players.some((p) => p.id === sf.cook) && S.players.length) sf.cook = (S.players.find((p) => !p.bot) ?? S.players[0]).id; // the cook left: someone takes over
  for (const p of S.players) {
    if (!p.meal) continue;
    p.meal.t += dt;
    if (p.meal.t >= STAFF.eatFor) { p.meal = null; p.ate = true; ev(S, { e: 'staff', what: 'ate', pid: p.id }); }
  }
  slipOnJunk(S);
  if (S.players.some((p) => p.bot)) stepBots(S, dt);
  stepRock(S, dt);
  if (S.ball) stepBall(S, dt);
  stepRange(S);
  if (sf.sub === 'cook') { if (S.players.length && S.players.every((p) => p.ate)) staffOutro(S); return; }
  sf.endT += dt;
  if (sf.sub === 'end' && sf.endT >= STAFF.outro) startPodium(S);
  else if (sf.sub === 'podium' && sf.endT >= PODIUM.t) endStaff(S);
}

/** The very end of the stage: the ranking (shift points + the meal's coins), the crew on the podium, the 1st wins
 *  coins (only against other real players). */
export function startPodium(S: State) {
  const sf = S.staff!;
  sf.sub = 'podium'; sf.endT = 0;
  const R = S.result = stageResult(S, sf.id), on = podiumRows(R), at = podiumAt();
  const first = R.rows[0];
  if (first && !first.gone && !first.bot && humanCount(S) >= 2) { first.prize = PODIUM.prize; staffCoins(S, first.pid, PODIUM.prize, 'podium'); }
  S.players.forEach((p) => { p.emote = null; p.hold = null; p.meal = null; });
  on.forEach((r, i) => {
    const p = S.players.find((q) => q.id === r.pid);
    if (!p) return;
    const sp = podiumSpot(i, at.hx, at.z0);
    p.x = sp.x; p.z = sp.z; p.yaw = sp.yaw;
  });
  ev(S, { e: 'podium' });
}

/** The meal is over: the kitchen goes back to how it was, the food of the meal is gone, then the shift summary. */
export function endStaff(S: State) {
  const sf = S.staff!, snap = JSON.parse(sf.snap) as { stock: Save['stock']; kitchen: Record<string, unknown> };
  S.save.stock = snap.stock;
  for (const k of KITCHEN) (S as unknown as Record<string, unknown>)[k] = snap.kitchen[k];
  S.loose = (S.loose ?? []).filter((l) => l.id < sf.firstId || l.item.t === 'box' || l.item.t === 'mop' || tool(l.item));
  S.spills = (S.spills ?? []).filter((q) => q.id < sf.firstId);
  for (const p of S.players) {
    p.meal = null; p.hold = null;
    if (p.held && FOOD.concat('tray', 'throw', 'spray', 'gun', 'part', 'paper', 'flatbread', 'bottle').includes(p.held.t)) p.held = null;
    p.slip = undefined;
  }
  S.shots = []; S.splats = []; S.rock = null; S.graffiti = []; S.ball = null; S.range = null; // the truck gets a wash (and stands still)
  S.gulls = (S.gulls ?? []).filter((g) => !g.skeet);
  S.tickets = [];
  endShift(S);
}

// ------------------------------------------------------------------ staff meal, stage 2: the prank baskets
/** Is this a piece of junk (lands whole, can be picked up and thrown again) rather than a splatting thing? */
export const isJunk = (w: Throwable) => JUNK.includes(w) || w === 'can';
export const slipping = (S: State, p: Player) => p.slip !== undefined && S.time - p.slip < STAFF.slipFor;

function takeFromBasket(S: State, p: Player, k: string) {
  if (S.phase !== 'staff' || S.staff?.sub !== 'cook') return;
  if (k === 'joint') {
    if ((p.joints ?? 0) >= POCKET_JOINTS) return;
    p.joints = (p.joints ?? 0) + 1; p.act = S.time;
    return;
  }
  const h = p.held, max = STAFF.ammo[k] ?? 1;
  if (k === 'spray') {
    if (h && h.t !== 'spray') return;
    if (h?.t === 'spray') h.n = STAFF.sprayUses;
    else p.held = { t: 'spray', n: STAFF.sprayUses, s: Math.floor(Math.random() * STENCILS.length) };
    p.emote = null; p.act = S.time;
    return;
  }
  if (h && !(h.t === 'throw' && h.what === k)) return;
  if (k === 'junk') {
    if (h) return;
    // the junk lying around is capped: a new piece makes the oldest one vanish
    const junk = (S.loose ?? []).filter((l) => l.item.t === 'throw' && isJunk(l.item.what));
    if (junk.length >= STAFF.junkMax) S.loose = S.loose.filter((l) => l !== junk[0]);
    p.held = { t: 'throw', what: JUNK[Math.floor(Math.random() * JUNK.length)], n: 1 };
  } else if (h?.t === 'throw') h.n = max;
  else p.held = { t: 'throw', what: k as Throwable, n: max };
  p.emote = null; p.act = S.time;
}

/** The shot p would throw along the aim (dx, dy, dz: the camera direction), lofted up a little; null = a bad aim. */
export function aimShot(p: Player, what: Throwable, dx: number, dy: number, dz: number, t0: number, id: number): Shot | null {
  if (![dx, dy, dz].every(Number.isFinite)) return null;
  let l = Math.hypot(dx, dy, dz);
  if (l < 1e-3) return null;
  dx /= l; dz /= l; dy = Math.min(0.97, dy / l + STAFF.throwLoft);
  l = Math.hypot(dx, dy, dz); dx /= l; dy /= l; dz /= l;
  const inT = insideTruck(p.x, p.z), x = p.x + dx * 0.3, z = p.z + dz * 0.3, y = (inT ? FLOOR : 0) + 1.45, v = STAFF.throwSpeed;
  return { id, what, x, y, z, vx: dx * v, vy: dy * v, vz: dz * v, t0, by: p.id, inside: inT && insideTruck(x, z) };
}

/** Throw the held throwable along the aim. */
function throwIt(S: State, p: Player, dx: number, dy: number, dz: number) {
  const h = p.held;
  if (S.phase !== 'staff' || h?.t !== 'throw' || p.meal) return;
  const sh = aimShot(p, h.what, dx, dy, dz, S.time, S.nextId);
  if (!sh) return;
  S.nextId++;
  (S.shots ??= []).push(sh);
  if (--h.n <= 0) p.held = null;
  p.emote = null; p.act = S.time; p.yaw = Math.atan2(sh.vx, sh.vz);
  ev(S, { e: 'throw', pid: p.id, what: h.what });
}

/** The truck's outer body for shots (world coords) and the cab in front of it. */
export function shotBoxes() {
  const T = TRUCK, w = T.wall;
  return {
    body: { x0: T.minX - w, x1: T.maxX + w, y0: 0.25, y1: FLOOR + T.height, z0: T.minZ - w, z1: T.maxZ + w },
    cab: { x0: T.maxX + w, x1: T.maxX + w + 2.3, y0: 0.25, y1: 2.25, z0: T.minZ + 0.02, z1: T.maxZ - 0.02 },
  };
}
type Box3 = ReturnType<typeof shotBoxes>['body'];
export const inBox = (b: Box3, x: number, y: number, z: number) => x > b.x0 && x < b.x1 && y > b.y0 && y < b.y1 && z > b.z0 && z < b.z1;
/** Is (x, y, z) in an opening of the truck's walls: the hatch window (south) or the back door (west)? */
export function inOpening(x: number, y: number, z: number) {
  const T = TRUCK;
  if (z > T.maxZ - 0.35 && x > T.hatch.x0 + 0.03 && x < T.hatch.x1 - 0.03 && y > FLOOR + T.hatch.y0 && y < FLOOR + T.hatch.y1) return true;
  return x < T.minX + 0.35 && z > T.door.z0 + 0.03 && z < T.door.z1 - 0.03 && y > FLOOR && y < FLOOR + 2.1;
}
/** Where a shot ended: on the truck (n = the face it hit), the promenade, the kitchen (floor / counter), a chef. */
export interface ShotEnd { kind: 'truck' | 'ground' | 'floor' | 'counter' | 'player' | 'gone'; x: number; y: number; z: number; n?: Splat['n']; pid?: string; face?: boolean }
export const shotAt = (sh: Shot, t: number) => ({ x: sh.x + sh.vx * t, y: sh.y + sh.vy * t - STAFF.gravity * t * t / 2, z: sh.z + sh.vz * t });

/** Flies a shot from t = a to t = b seconds after it was thrown (small steps, so it can't skip through a wall).
 *  Returns where it ended, or null if it is still in the air. players = who it can hit (empty: only the world).
 *  pts (the aim preview) collects the path. Updates sh.inside when it passes through the hatch / the back door. */
export function flyShot(sh: Shot, a: number, b: number, players: Player[], pts?: { x: number; y: number; z: number }[]): ShotEnd | null {
  const B = shotBoxes(), T = TRUCK, step = 0.01;
  let prev = shotAt(sh, a);
  for (let t = a + step; t <= b + 1e-9; t += step) {
    const q = shotAt(sh, t);
    if (pts) pts.push(q);
    if (t > STAFF.shotLife) return { kind: 'gone', ...q };
    for (const p of players) {
      if (p.id === sh.by || insideTruck(p.x, p.z) !== !!sh.inside || p.meal) continue;
      const g = insideTruck(p.x, p.z) ? FLOOR : 0;
      if (Math.hypot(q.x - p.x, q.z - p.z) < 0.36 && q.y > g + 0.15 && q.y < g + 1.85) return { kind: 'player', ...q, pid: p.id, face: q.y > g + 1.3 };
    }
    if (sh.inside) {
      if (q.y <= FLOOR) return { kind: 'floor', ...q, y: FLOOR };
      const sf = surfaceAt(q.x, q.z);
      if (sf !== null && sf > 0 && q.y <= FLOOR + sf) return { kind: 'counter', ...q, y: FLOOR + sf };
      if (!insideTruck(q.x, q.z) || q.y > FLOOR + T.height) {
        if (inOpening(q.x, q.y, q.z)) sh.inside = false; // flies back out
        else return { kind: 'floor', ...q }; // hit a wall from inside: drops to the floor
      }
    } else {
      if (inBox(B.body, q.x, q.y, q.z)) {
        if (inOpening(q.x, q.y, q.z) && q.y > FLOOR + (q.z > 0 ? T.hatch.y0 : 0)) { sh.inside = true; prev = q; continue; }
        return { kind: 'truck', ...faceHit(B.body, prev, q) };
      }
      if (inBox(B.cab, q.x, q.y, q.z)) return { kind: 'truck', ...faceHit(B.cab, prev, q) };
      if (q.y <= 0) return { kind: 'ground', ...q, y: 0 };
    }
    prev = q;
  }
  return null;
}
/** The point on box b's surface where a shot going prev → q entered it, and that face's outward normal. */
function faceHit(b: Box3, prev: { x: number; y: number; z: number }, q: { x: number; y: number; z: number }): { x: number; y: number; z: number; n: Splat['n'] } {
  const e = 0.012;
  if (prev.y >= b.y1) return { x: q.x, y: b.y1 + e, z: q.z, n: 'y' };
  if (prev.z >= b.z1) return { x: q.x, y: q.y, z: b.z1 + e, n: 'z' };
  if (prev.z <= b.z0) return { x: q.x, y: q.y, z: b.z0 - e, n: '-z' };
  if (prev.x >= b.x1) return { x: b.x1 + e, y: q.y, z: q.z, n: 'x' };
  return { x: b.x0 - e, y: q.y, z: q.z, n: '-x' };
}

function stepShots(S: State, dt: number) {
  const shots = S.shots!;
  S.shots = [];
  for (const sh of shots) {
    const a = S.time - dt - sh.t0, end = flyShot(sh, Math.max(0, a), S.time - sh.t0, S.players);
    if (!end) { S.shots.push(sh); continue; }
    landShot(S, sh, end);
  }
}

/** A paid prank (not for the cook): at most one every prankGap seconds, all of them capped by othersCap. */
function prankPay(S: State, pid: string, n: number, why: 'truck' | 'cook' | 'inside' | 'mate' | 'rock' | 'goal' | 'graffiti' | 'ballIn') {
  const sf = S.staff;
  if (!sf || pid === sf.cook) return;
  const at = (sf.prankAt ??= {});
  if (S.time - (at[pid] ?? -99) < STAFF.prankGap) return;
  at[pid] = S.time;
  staffCoins(S, pid, n, why);
}

function addSplat(S: State, what: Throwable, x: number, y: number, z: number, n: Splat['n']) {
  const list = (S.splats ??= []);
  list.push({ id: S.nextId++, what: what === 'egg' ? 'egg' : what === 'balloon' ? 'balloon' : 'tomato', x, y, z, n, rot: Math.random() * Math.PI * 2 });
  if (list.length > STAFF.splatsMax) list.shift();
}
/** Junk comes to rest: on the kitchen floor / a counter (inside), or on the promenade. */
function dropJunk(S: State, it: Item, x: number, z: number, inside: boolean, counter?: number) {
  const T = TRUCK;
  if (inside) {
    if (counter === undefined) { x = Math.min(T.maxX - 0.2, Math.max(T.minX + 0.2, x)); z = Math.min(T.hatchFront - 0.1, Math.max(T.backFront + 0.1, z)); }
    (S.loose ??= []).push({ id: S.nextId++, item: it, x, y: counter ?? 0, z, yaw: Math.random() * 6.28 });
  } else (S.loose ??= []).push({ id: S.nextId++, item: it, x, y: -FLOOR, z, yaw: Math.random() * 6.28 });
}

function landShot(S: State, sh: Shot, e: ShotEnd) {
  if (e.kind === 'gone') return;
  const junk = isJunk(sh.what), T = TRUCK;
  const it: Item = { t: 'throw', what: sh.what, n: 1 };
  if (e.kind === 'player') {
    const v = S.players.find((q) => q.id === e.pid)!;
    ev(S, { e: 'hit', pid: v.id, by: sh.by, what: sh.what, face: !!e.face, x: e.x, y: e.y, z: e.z });
    tally(S, sh.by, 'hits');
    prankPay(S, sh.by, v.id === S.staff?.cook ? STAFF.payHitCook : STAFF.payHitMate, v.id === S.staff?.cook ? 'cook' : 'mate');
    if (junk) dropJunk(S, it, v.x + (Math.random() - 0.5) * 0.4, v.z + (Math.random() - 0.5) * 0.4, insideTruck(v.x, v.z));
    else if (sh.what === 'balloon' && insideTruck(v.x, v.z)) addSpill(S, v.x, v.z, true, 'water');
    return;
  }
  if (e.kind === 'truck') {
    ev(S, { e: 'splat', what: sh.what, x: e.x, y: e.y, z: e.z, where: 'truck' });
    tally(S, sh.by, 'hits');
    prankPay(S, sh.by, STAFF.payHitTruck, 'truck');
    if (junk) {
      // bounces off and drops to the promenade below (a roof hit stays on the roof: gone)
      if (e.n === 'y') return;
      const ox = e.n === 'x' ? 0.35 : e.n === '-x' ? -0.35 : 0, oz = e.n === 'z' ? 0.35 : e.n === '-z' ? -0.35 : 0;
      dropJunk(S, it, e.x + ox, e.z + oz, false);
    } else addSplat(S, sh.what, e.x, e.y, e.z, e.n!);
    return;
  }
  if (e.kind === 'ground') {
    ev(S, { e: 'splat', what: sh.what, x: e.x, y: 0, z: e.z, where: 'ground' });
    if (junk) dropJunk(S, it, e.x, e.z, false);
    else addSplat(S, sh.what, e.x, 0.004, e.z, 'y');
    return;
  }
  // inside the kitchen: a mess on the counter / the floor for the cook
  ev(S, { e: 'splat', what: sh.what, x: e.x, y: e.y, z: e.z, where: 'inside' });
  tally(S, sh.by, 'hits');
  prankPay(S, sh.by, STAFF.payInside, 'inside');
  if (junk && sh.what !== 'balloon') dropJunk(S, it, e.x, e.z, true, e.kind === 'counter' ? surfaceAt(e.x, e.z)! : undefined);
  else if (e.kind === 'counter' && sh.by[0] !== 'c') addSplat(S, sh.what, e.x, e.y + 0.004, e.z, 'y');
  else if ((S.spills?.length ?? 0) < 14) {
    const z = Math.min(T.hatchFront - 0.15, Math.max(T.backFront + 0.15, e.z)), x = Math.min(T.maxX - 0.3, Math.max(T.minX + 0.3, e.x));
    addSpill(S, x, z, true, sh.what === 'egg' ? 'egg' : sh.what === 'balloon' ? 'water' : sh.what === 'burger' ? 'ketchup' : 'tomato');
  }
}

/** Junk on the kitchen floor: walk over it and you're on your back (the slip is safe for a while after). */
function slipOnJunk(S: State) {
  for (const p of S.players) {
    if (!p.moving || p.meal || !insideTruck(p.x, p.z)) continue;
    if (p.slip !== undefined && S.time - p.slip < STAFF.slipFor + STAFF.slipGap) continue;
    const j = (S.loose ?? []).find((l) => l.y === 0 && l.item.t === 'throw' && Math.hypot(l.x - p.x, l.z - p.z) < 0.3);
    if (!j) continue;
    p.slip = S.time; p.hold = null; p.emote = null;
    ev(S, { e: 'slip', pid: p.id });
    tally(S, p.id, 'slips');
  }
}

// ------------------------------------------------------------------ staff meal, stage 3: football
/** The ball is near p (for a kick): same side of the truck wall, in reach. */
export function ballNear(S: State, p: Player) {
  const b = S.ball;
  if (!b || b.goal !== undefined || p.meal) return false;
  return !!b.inside === insideTruck(p.x, p.z) && Math.hypot(b.x - p.x, b.z - p.z) < BALL.kickReach && b.y < (b.inside ? FLOOR : 0) + 1.2;
}

function kickBall(S: State, p: Player, dx: number, dy: number, dz: number, pw0?: number, chip?: boolean, curl0?: number) {
  const b = S.ball;
  if (S.phase !== 'staff' || !b || p.held || !ballNear(S, p) || ![dx, dy, dz].every(Number.isFinite)) return;
  const pw = typeof pw0 === 'number' && Number.isFinite(pw0) ? Math.max(0, Math.min(1, pw0)) : 0.6;
  const curl = typeof curl0 === 'number' && Number.isFinite(curl0) ? Math.max(-1, Math.min(1, curl0)) : 0;
  if (b.inside) {
    // the cook kicks it out of the kitchen: up and out through the hatch
    const T2 = TRUCK;
    Object.assign(b, { inside: false, x: Math.min(T2.hatch.x1 - 0.3, Math.max(T2.hatch.x0 + 0.3, b.x)), y: FLOOR + T2.hatch.y0 + 0.35, z: T2.maxZ + 0.25, vx: (Math.random() - 0.5) * 2, vy: 3.2, vz: 6.5, by: p.id, spin: 0 });
  } else {
    // along the aim: the power sets the speed; a shot lifts with the aim, a chip (right button) goes up high and slower
    const l = Math.hypot(dx, dz) || 1, up = Math.max(0, Math.min(1, dy / Math.max(1e-3, Math.hypot(dx, dy, dz)) + 0.2));
    const sp = (BALL.kickMin + (BALL.kickMax - BALL.kickMin) * pw) * (chip ? BALL.chipK : 1);
    b.vx = (dx / l) * sp; b.vz = (dz / l) * sp;
    b.vy = chip ? BALL.chipUp[0] + (BALL.chipUp[1] - BALL.chipUp[0]) * pw : (BALL.driveUp[0] + (BALL.driveUp[1] - BALL.driveUp[0]) * up) * (0.5 + 0.5 * pw);
    b.spin = curl * BALL.curl * (0.4 + 0.6 * pw);
    b.by = p.id;
  }
  p.act = S.time; p.emote = null;
  ev(S, { e: 'kick', pid: p.id, x: b.x, y: b.y, z: b.z, hard: true, pw, chip: !!chip });
}

/** The ball's ground: the promenade, the kitchen floor, the truck's roof (and the cab's) when it is over them. */
function ballFloor(b: Ball) {
  const T2 = TRUCK;
  if (b.inside) return FLOOR + BALL.r;
  if (b.x > T2.minX - T2.wall && b.x < T2.maxX + T2.wall && b.z > T2.minZ - T2.wall && b.z < T2.maxZ + T2.wall && b.y > FLOOR + T2.height - 0.3) return FLOOR + T2.height + BALL.r;
  if (b.x >= T2.maxX + T2.wall && b.x < T2.maxX + 2.4 && b.z > T2.minZ && b.z < T2.maxZ && b.y > 1.9) return 2.25 + BALL.r;
  return BALL.r;
}

/** Bounce the ball off box bx (xz, circle vs box), restitution e. */
function ballOffBox(b: Ball, x0: number, z0: number, x1: number, z1: number, e: number) {
  const r = BALL.r, cx = Math.max(x0, Math.min(x1, b.x)), cz = Math.max(z0, Math.min(z1, b.z));
  const dx = b.x - cx, dz = b.z - cz, d = Math.hypot(dx, dz);
  if (d >= r) return false;
  const nx = d > 1e-6 ? dx / d : 0, nz = d > 1e-6 ? dz / d : 1;
  b.x = cx + nx * r; b.z = cz + nz * r;
  const vn = b.vx * nx + b.vz * nz;
  if (vn < 0) { b.vx -= (1 + e) * vn * nx; b.vz -= (1 + e) * vn * nz; }
  return true;
}

function stepBall(S: State, dt: number) {
  const b = S.ball!, T2 = TRUCK;
  if (b.goal !== undefined) {
    b.goal -= dt;
    b.vx *= Math.exp(-dt * 4); b.vz *= Math.exp(-dt * 4);
    b.x += b.vx * dt; b.z += b.vz * dt;
    if (b.goal <= 0) Object.assign(b, { x: BALL_HOME.x, y: BALL.r + 0.6, z: BALL_HOME.z, vx: 0, vy: 0, vz: 0, goal: undefined, by: undefined });
    return;
  }
  // walked / run into = dribbling: a soft touch a bit faster than the chef, mostly where they face, so the ball stays
  // close and turns with them (only a ball on the ground; a ball in the air just bounces off)
  for (const p of S.players) {
    if (!p.moving || p.meal || !!b.inside !== insideTruck(p.x, p.z) || b.y > (b.inside ? FLOOR : 0) + 0.6) continue;
    const dx = b.x - p.x, dz = b.z - p.z, d = Math.hypot(dx, dz);
    if (d > 0.42 || d < 1e-4) continue;
    const run = p.moving === 2, chef = run ? T.run : T.walk, sp = chef * BALL.dribble;
    const fx = Math.sin(p.yaw), fz = Math.cos(p.yaw), front = (fx * dx + fz * dz) / d > -0.2; // ball ahead of the chef
    const k = front ? BALL.dribbleBall : 0;
    let ux = dx / d * (1 - k) + fx * k, uz = dz / d * (1 - k) + fz * k; const ul = Math.hypot(ux, uz) || 1; ux /= ul; uz /= ul;
    const vn = b.vx * ux + b.vz * uz;
    if (vn >= sp * 0.9) continue;
    b.vx = ux * sp; b.vz = uz * sp; b.spin = 0;
    b.by = p.id;
    ev(S, { e: 'kick', pid: p.id, x: b.x, y: b.y, z: b.z, hard: false });
  }
  const px = b.x, py = b.y, pz = b.z;
  // curl: a kick with A / D bends sideways (across its path), fading
  if (b.spin) {
    const v = Math.hypot(b.vx, b.vz);
    if (v > 0.5) { const ax = (-b.vz / v) * b.spin * dt, az = (b.vx / v) * b.spin * dt; b.vx += ax; b.vz += az; }
    b.spin *= Math.exp(-dt * BALL.spinDecay);
    if (Math.abs(b.spin) < 0.05) b.spin = 0;
  }
  b.vy -= STAFF.gravity * dt;
  b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
  const fl = ballFloor(b);
  if (b.y <= fl) {
    b.y = fl;
    b.vy = Math.abs(b.vy) > 1 ? -b.vy * BALL.bounce : 0;
    const k = Math.exp(-dt * BALL.roll);
    b.vx *= k; b.vz *= k;
    // stuck on the roof: it rolls off towards the nearer long edge
    if (fl > 2 && Math.hypot(b.vx, b.vz) < 0.6) b.vz += (b.z >= 0 ? 1 : -1) * 3 * dt;
  }
  if (Math.hypot(b.vx, b.vz) < 0.03 && b.vy === 0) { b.vx = 0; b.vz = 0; }
  if (b.inside) {
    // the kitchen: the aisle between the counters; out of the back door if it rolls there
    if (b.x < T2.minX + 0.15 && b.z > T2.door.z0 && b.z < T2.door.z1) { b.inside = false; b.x = T2.minX - 0.5; b.y = BALL.r + 0.3; return; }
    ballOffBox(b, -99, -99, 99, T2.backFront, BALL.wall); ballOffBox(b, -99, T2.hatchFront, 99, 99, BALL.wall);
    ballOffBox(b, -99, -99, T2.minX, 99, BALL.wall); ballOffBox(b, T2.maxX, -99, 99, 99, BALL.wall);
    return;
  }
  // through the hatch window: into the kitchen (lands in the aisle, knocks the pass)
  const hz = T2.maxZ + T2.wall;
  if (pz >= hz && b.z < hz && b.x > T2.hatch.x0 + 0.1 && b.x < T2.hatch.x1 - 0.1 && b.y > FLOOR + T2.hatch.y0 + 0.1 && b.y < FLOOR + T2.hatch.y1 - 0.1) {
    Object.assign(b, { inside: true, z: (T2.backFront + T2.hatchFront) / 2, y: FLOOR + T2.counterH, vx: b.vx * 0.3, vy: 1.5, vz: -1 });
    ev(S, { e: 'ballIn', pid: b.by });
    if (b.by) prankPay(S, b.by, STAFF.payBallIn, 'ballIn');
    const full = S.pass.map((it, i) => (it ? i : -1)).filter((i) => i >= 0);
    if (full.length) { const i = full[Math.floor(Math.random() * full.length)], st = STATION_BY_ID[`pass${i}`]; (S.loose ??= []).push({ id: S.nextId++, item: S.pass[i]!, x: st.x, y: 0, z: T2.hatchFront - 0.15, yaw: Math.random() * 6.28 }); S.pass[i] = null; }
    return;
  }
  // goals: over the line, between the posts, under the bar
  for (let i = 0; i < GOALS.length; i++) {
    const g = GOALS[i];
    if ((b.x - g.x) * g.dir > BALL.r && (px - g.x) * g.dir <= BALL.r && Math.abs(b.z - g.z) < GOAL.w / 2 - BALL.r && b.y < GOAL.h) {
      b.goal = BALL.goalWait; b.vx *= 0.3; b.vz *= 0.3;
      ev(S, { e: 'goal', pid: b.by, goal: i });
      tally(S, b.by, 'goals');
      if (b.by) prankPay(S, b.by, STAFF.payGoal, 'goal');
      return;
    }
  }
  // walls, counters, the truck, lockers… (under the roof line), the goal frames and the lamp posts
  if (b.y < FLOOR + T2.height - 0.05) {
    const ups = S.save.upgrades;
    for (const c of COLLIDERS) {
      if ((c.needs && !ups.includes(c.needs)) || (c.without && ups.includes(c.without))) continue;
      ballOffBox(b, c.x0, c.z0, c.x1, c.z1, BALL.wall);
    }
  }
  if (b.y < GOAL.h + 0.1) for (const g of GOALS) {
    const xa = Math.min(g.x, g.x + g.dir * GOAL.d), xb = Math.max(g.x, g.x + g.dir * GOAL.d), z0 = g.z - GOAL.w / 2, z1 = g.z + GOAL.w / 2, t = 0.05;
    ballOffBox(b, xa, z0 - t, xb, z0, 0.3); ballOffBox(b, xa, z1, xb, z1 + t, 0.3); // side nets
    const bx = g.x + g.dir * GOAL.d; ballOffBox(b, Math.min(bx, bx + g.dir * t), z0, Math.max(bx, bx + g.dir * t), z1, 0.2); // back net
  }
  for (const [x, z] of POLES) ballOffBox(b, x - 0.07, z - 0.07, x + 0.07, z + 0.07, BALL.wall);
  void py;
}

// ------------------------------------------------------------------ staff meal, stage 3: graffiti
/** Where a spray from p's eye along (dx, dy, dz) lands on the truck: the nearest outer face of the body / cab in reach
 *  (not the roof, not in the hatch / the back door). null = nothing to spray on. */
export function sprayHit(p: { x: number; z: number }, dx: number, dy: number, dz: number): { x: number; y: number; z: number; n: Graffiti['n'] } | null {
  if (![dx, dy, dz].every(Number.isFinite) || insideTruck(p.x, p.z)) return null;
  const l = Math.hypot(dx, dy, dz);
  if (l < 1e-6) return null;
  dx /= l; dy /= l; dz /= l;
  const o = { x: p.x, y: 1.55, z: p.z }, B = shotBoxes();
  let best: { t: number; x: number; y: number; z: number; n: Graffiti['n'] } | null = null;
  for (const b of [B.body, B.cab]) {
    const faces: [Graffiti['n'], 'x' | 'z', number, number][] = [['x', 'x', b.x1, 1], ['-x', 'x', b.x0, -1], ['z', 'z', b.z1, 1], ['-z', 'z', b.z0, -1]];
    for (const [n, ax, v, s] of faces) {
      const d = ax === 'x' ? dx : dz, oo = ax === 'x' ? o.x : o.z;
      if (d * s >= -1e-4) continue; // facing away
      const t = (v - oo) / d;
      if (t <= 0 || t > STAFF.sprayReach + 1.2) continue;
      const x = o.x + dx * t, y = o.y + dy * t, z = o.z + dz * t;
      const inFace = ax === 'x' ? z > b.z0 + 0.15 && z < b.z1 - 0.15 : x > b.x0 + 0.15 && x < b.x1 - 0.15;
      if (!inFace || y < b.y0 + 0.2 || y > b.y1 - 0.2) continue;
      if (!best || t < best.t) best = { t, x, y, z, n };
    }
  }
  if (!best || inOpening(best.x, best.y, best.z) || Math.hypot(best.x - p.x, best.z - p.z) > STAFF.sprayReach) return null;
  const e = 0.014, off = { x: [e, 0], '-x': [-e, 0], z: [0, e], '-z': [0, -e] }[best.n];
  return { x: best.x + off[0], y: best.y, z: best.z + off[1], n: best.n };
}

function sprayIt(S: State, p: Player, dx: number, dy: number, dz: number) {
  const h = p.held;
  if (S.phase !== 'staff' || S.staff?.sub !== 'cook' || h?.t !== 'spray' || p.meal) return;
  const hit = sprayHit(p, dx, dy, dz);
  if (!hit) return;
  const list = (S.graffiti ??= []);
  list.push({ id: S.nextId++, ...hit, s: h.s, c: p.color, by: p.id });
  if (list.length > STAFF.graffitiMax) list.shift();
  h.s = (h.s + 1) % STENCILS.length;
  if (--h.n <= 0) p.held = null;
  p.act = S.time; p.emote = null;
  ev(S, { e: 'spray', pid: p.id, x: hit.x, y: hit.y, z: hit.z });
  tally(S, p.id, 'graffiti');
  prankPay(S, p.id, STAFF.payGraffiti, 'graffiti');
}

// ------------------------------------------------------------------ staff meal, stage 3: rocking the truck
/** Who is pushing the truck now, per side (holding E at a push spot). */
export function pushers(S: State) {
  const n: Player[] = [], s: Player[] = [];
  for (const p of S.players) {
    const st = p.hold ? STATION_BY_ID[p.hold.id] : undefined;
    if (st?.kind === 'push') (st.arg === 'n' ? n : s).push(p);
  }
  return { n, s };
}
/** The most the truck can swing with this many pushers. */
export const rockMax = (n: number) => ROCK.max[Math.min(ROCK.max.length - 1, n)];

/** The truck on its springs: a damped swing about its long axis, pumped by the pushers (each shoves while it swings
 *  away from their side), capped by how many there are. Then what the swinging does inside. */
function stepRock(S: State, dt: number) {
  const { n, s } = pushers(S), all = n.length + s.length;
  const r = (S.rock ??= { a: 0, v: 0 });
  if (!all && Math.abs(r.a) < 1e-4 && Math.abs(r.v) < 1e-3) { S.rock = null; return; }
  const w = (2 * Math.PI) / ROCK.period, max = rockMax(all);
  let f = -w * w * r.a - ROCK.damp * r.v;
  // north pushers shove the roof south (+a), south pushers north (−a): only with the swing, and only while the swing
  // (its amplitude, from the energy in it) is smaller than this many pushers can make it
  const amp = Math.hypot(r.a, r.v / w), room = Math.max(0, Math.min(1, (max - amp) / (max * 0.25)));
  if (n.length && r.v >= -0.02) f += ROCK.push * n.length * room;
  if (s.length && r.v <= 0.02) f -= ROCK.push * s.length * room;
  const v0 = r.v;
  r.v += f * dt; r.a += r.v * dt;
  // a peak (the swing turns): a big one pays the pushers and may knock the cook down
  if (Math.sign(v0) !== Math.sign(r.v) && Math.abs(r.a) >= ROCK.bigAt) {
    if (r.peak === undefined) ev(S, { e: 'rock', what: 'start' });
    r.peak = r.a;
    for (const p of [...n, ...s]) { prankPay(S, p.id, STAFF.payRock, 'rock'); tally(S, p.id, 'swings'); }
    if (Math.abs(r.a) >= ROCK.knockAt && Math.random() < ROCK.knockChance) {
      const cook = S.players.find((q) => q.id === S.staff?.cook);
      if (cook && insideTruck(cook.x, cook.z) && !slipping(S, cook) && !cook.meal) { cook.slip = S.time; cook.hold = null; cook.emote = null; ev(S, { e: 'slip', pid: cook.id, rock: true }); tally(S, cook.id, 'slips'); }
    }
  }
  rockMess(S, dt, r.a);
}

/** The tilt moves things: loose things on the counters slide down it (off an edge: to the floor, or out through the
 *  hatch onto the promenade), things on the pass slide off, cups under the nozzles splash over. */
function rockMess(S: State, dt: number, a: number) {
  const T2 = TRUCK, k = Math.abs(a), dir = Math.sign(a);
  if (k > ROCK.slideAt) {
    const dz = dir * (k - ROCK.slideAt) * ROCK.slide * dt;
    for (const l of S.loose ?? []) {
      if (l.y <= 0 || l.item.t === 'box' || tool(l.item)) continue; // only light things on a counter
      const z = l.z + dz, back = l.z < 0;
      if (back) {
        if (z < T2.minZ + 0.08) { l.z = T2.minZ + 0.08; continue; } // against the wall
        if (z >= T2.backFront - 0.04) { l.z = T2.backFront + 0.15; l.y = 0; ev(S, { e: 'rock', what: 'fall', x: l.x, y: FLOOR, z: l.z }); continue; }
      } else {
        if (z <= T2.hatchFront + 0.04) { l.z = T2.hatchFront - 0.15; l.y = 0; ev(S, { e: 'rock', what: 'fall', x: l.x, y: FLOOR, z: l.z }); continue; }
        if (z > T2.maxZ - 0.08) {
          if (l.x > T2.hatch.x0 + 0.05 && l.x < T2.hatch.x1 - 0.05) { // out of the window, onto the promenade
            l.z = T2.maxZ + 0.45; l.y = -FLOOR; ev(S, { e: 'rock', what: 'out', x: l.x, y: 0, z: l.z }); continue;
          }
          l.z = T2.maxZ - 0.08; continue;
        }
      }
      l.z = z;
    }
  }
  if (k > ROCK.passAt) {
    S.pass.forEach((it, i) => {
      if (!it || Math.random() > ROCK.passRate * dt) return;
      const st = STATION_BY_ID[`pass${i}`];
      S.pass[i] = null;
      if (dir > 0) { (S.loose ??= []).push({ id: S.nextId++, item: it, x: st.x, y: -FLOOR, z: T2.maxZ + 0.45, yaw: Math.random() * 6.28 }); ev(S, { e: 'rock', what: 'out', x: st.x, y: 0, z: T2.maxZ + 0.45 }); }
      else { (S.loose ??= []).push({ id: S.nextId++, item: it, x: st.x, y: 0, z: T2.hatchFront - 0.15, yaw: Math.random() * 6.28 }); ev(S, { e: 'rock', what: 'fall', x: st.x, y: FLOOR, z: T2.hatchFront - 0.15 }); }
    });
  }
  if (k > ROCK.cupAt) {
    for (const f in S.nozzles) {
      const nz = S.nozzles[f];
      if (!nz.cup || nz.cup.fill < 0.2 || Math.random() > ROCK.cupRate * dt) continue;
      nz.cup.fill = Math.max(0, nz.cup.fill - ROCK.cupLoss);
      const st = STATION_BY_ID[`nozzle_${f}`];
      if ((S.spills?.length ?? 0) < 14) addSpill(S, st.x + (Math.random() - 0.5) * 0.3, TRUCK.hatchFront - 0.25, true, 'soda');
      ev(S, { e: 'rock', what: 'spill', x: st.x, y: FLOOR + T2.counterH + 0.1, z: st.z });
    }
  }
}

export function endShift(S: State) {
  S.phase = 'summary';
  spoilNight(S);
  const st = S.shift.stars, avg = st.length ? st.reduce((a, b) => a + b, 0) / st.length : 3;
  if (st.length) gainXp(S, T.xpShiftBonus * avg); // end-of-shift bonus, bigger for a well-rated shift
  if (st.length >= 5 && avg >= 4.75) { S.save.totals.perfect++; badge(S, 'perfect'); }
}

export function shiftStars(S: State) {
  const st = S.shift.stars;
  return st.length ? st.reduce((a, b) => a + b, 0) / st.length : 0;
}

export const BADGES = ['debut', 'firefighter', 'sniper', 'slap', 'perfect', 'hundred', 'lvl10', 'lvl20'] as const;
