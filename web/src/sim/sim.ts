// The whole game rules: pure functions over a plain JSON State. In co-op the host runs step() / act() and sends the
// state to the players; prompt() is pure, so every browser can compute its own prompts from the state it has.
import { FLAVORS, LAYERS, MENU, MENU_BY_ID, SUPPLIES, SUPPLY_KEYS, UPGRADES, type Flavor, type Layer, type Supply } from '../data/menu';
import { CUSTOMER_SPOTS as CS, PLAYER_SPAWN, STATIONS, STATION_BY_ID, TRUCK, insideTruck, setLayout, sizeFor, type Station } from '../data/layout';
import { TUNING as T } from '../data/tuning';
import type { Action, Board, Customer, Item, Player, Save, SimEvent, State, Ticket } from './types';
import { HE } from '../data/strings';

export const SCHEMA = 1;

// ------------------------------------------------------------------ setup
export function newSave(): Save {
  const stock = {} as Record<Supply, number>;
  for (const k of SUPPLY_KEYS) stock[k] = SUPPLIES[k].start;
  return { money: T.startMoney, level: 1, xp: 0, day: 1, rep: 3, stock, upgrades: [], badges: [],
    totals: { served: 0, toasted: 0, fires: 0, perfect: 0 } };
}

export function newState(save: Save): State {
  return {
    v: SCHEMA, time: 0, phase: 'prep', size: 'S', hour: T.shiftStart, save, shift: emptyStats(),
    players: [], customers: [], tickets: [], nextId: 1, ticketNum: 1, spawnIn: 3,
    grill: Array.from({ length: 6 }, () => ({ item: null, side: 1 as const, burntFor: 0 })),
    fire: { on: false, t: 0, hp: 0 },
    toaster: { bun: null },
    boards: [emptyBoard(), emptyBoard()],
    baskets: [{ state: 'empty', t: 0 }, { state: 'empty', t: 0 }],
    frytray: 0,
    nozzles: { cola: { cup: null, over: 0 }, orange: { cup: null, over: 0 }, lemon: { cup: null, over: 0 } },
    softserve: { cone: null, flavor: 'vanilla' },
    pass: Array.from({ length: 6 }, () => null),
    drops: Array.from({ length: 6 }, () => null),
    deliveries: [],
    extinguisherHome: true,
    events: [],
  };
}

const emptyStats = () => ({ served: 0, lost: 0, income: 0, tips: 0, spent: 0, items: 0, stars: [] as number[] });
const emptyBoard = (): Board => ({ base: 'none', layers: [], closed: false, bad: false });

export function addPlayer(S: State, id: string, name: string, color: number, at: { x: number; z: number }) {
  if (S.players.some((p) => p.id === id)) return;
  S.players.push({ id, name, color, x: at.x, z: at.z, yaw: Math.PI / 2, moving: 0, held: null, hold: null, act: 0 });
}
export function removePlayer(S: State, id: string) {
  const p = S.players.find((q) => q.id === id);
  if (p?.held?.t === 'extinguisher') S.extinguisherHome = true;
  S.players = S.players.filter((q) => q.id !== id);
}

// ------------------------------------------------------------------ helpers
const has = (S: State, up: string) => S.save.upgrades.includes(up);
export const stationOn = (S: State, st: Station) => !st.needs || has(S, st.needs);
const unlocked = (S: State) => MENU.filter((m) => m.level <= S.save.level);
const ev = (S: State, e: SimEvent) => S.events.push(e);
const fx = (S: State, f: Extract<SimEvent, { e: 'fx' }>['fx'], at?: string, pid?: string) => ev(S, { e: 'fx', fx: f, at, pid });
const toast = (S: State, text: string, kind: 'good' | 'bad' | 'info' = 'info') => ev(S, { e: 'toast', text, kind });
const cookMul = (S: State) => (has(S, 'fastgrill') ? 1.33 : 1);

export type MeatQ = 'raw' | 'half' | 'done' | 'burnt';
export function meatQ(m: Extract<Item, { t: 'meat' }>): MeatQ {
  const cook = m.what === 'bacon' ? T.baconCook : T.pattyCook, burn = m.what === 'bacon' ? T.baconBurn : T.pattyBurn;
  if (m.s1 >= cook + burn || m.s2 >= cook + burn) return 'burnt';
  if (m.s1 >= cook && m.s2 >= cook) return 'done';
  if (m.s1 > 0.5 || m.s2 > 0.5) return 'half';
  return 'raw';
}
export const bunQ = (b: Extract<Item, { t: 'bun' }>) => (b.toast >= T.toast + T.toastBurn ? 'burnt' : b.toast >= T.toast ? 'toasted' : b.toast > 0.3 ? 'warm' : 'plain');

/** Is this item a finished menu item, and which ids could it be? */
export function itemMatches(it: Item, menuId: string): boolean {
  const m = MENU_BY_ID[menuId];
  if (!m) return false;
  switch (m.kind) {
    case 'burger': return it.t === 'burger' && sameLayers(it.layers, m.layers!);
    case 'fries': return it.t === 'fries';
    case 'drink': return it.t === 'cup' && it.ice && it.flavor === m.flavor && it.fill >= 0.95;
    case 'icecream': return it.t === 'cone' && it.flavor === m.flavor && it.fill >= 0.95;
  }
}
const sameLayers = (a: Layer[], b: Layer[]) => a.length === b.length && a.every((l, i) => l === b[i]);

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
export function readyTicket(S: State): { tk: Ticket; slots: number[] } | null {
  for (const tk of S.tickets) {
    if (tk.status !== 'open') continue;
    const c = S.customers.find((q) => q.id === tk.customer);
    if (!c || c.phase !== 'wait') continue;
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
    out[tk.id] = tk.items.map((id) => {
      const i = S.pass.findIndex((it, k) => it && !used.has(k) && itemMatches(it, id));
      if (i >= 0) used.add(i);
      return i >= 0;
    });
  }
  return out;
}

function nearestBoard(S: State, p: Player): number {
  let best = 0, bd = 1e9;
  S.boards.forEach((_, i) => {
    const st = STATION_BY_ID[`board${i}`];
    if (!stationOn(S, st)) return;
    const d = (st.x - p.x) ** 2 + (st.z - p.z) ** 2;
    if (d < bd) { bd = d; best = i; }
  });
  return best;
}

/** Which station kinds take which supply box. */
const UNPACK: Record<Supply, string[]> = {
  buns: ['bin_bun', 'toaster'], patties: ['fridge'], bacon: ['fridge'], cheese: ['bin_cheese'], lettuce: ['bin_lettuce'],
  tomato: ['bin_tomato'], onion: ['bin_onion'], pickles: ['bin_pickles'], ketchup: ['bin_ketchup'], mustard: ['bin_mustard'],
  paper: ['board0', 'board1'], fries: ['fryer0', 'fryer1'], fryboxes: ['frytray'], cups: ['cups'], syrup: ['nozzle_cola', 'nozzle_orange', 'nozzle_lemon'],
  cones: ['cones'], icemix: ['softserve'],
};

export function canReach(S: State, p: Player, st: Station) {
  if (!stationOn(S, st)) return false;
  const inside = insideTruck(p.x, p.z);
  if ((st.inside ?? true) !== inside) return false;
  return Math.hypot(st.x - p.x, st.z - p.z) <= T.reach + 0.35;
}

// ------------------------------------------------------------------ prompts
export interface Prompt { main?: string; alt?: string; hold?: string; info?: string }

export function prompt(S: State, pid: string, id: string): Prompt | null {
  syncLayout(S);
  const p = S.players.find((q) => q.id === pid), st = STATION_BY_ID[id];
  if (!p || !st || !stationOn(S, st)) return null;
  const h = p.held, stock = S.save.stock, H = HE.p;
  const unpack = h?.t === 'box' && UNPACK[h.supply].includes(id) ? `${H.unpack} ${SUPPLIES[h.supply].he}` : undefined;
  if (unpack) return { main: unpack };
  switch (st.kind) {
    case 'register': {
      const c = customerAtRegister(S);
      if (!c) return { info: S.phase === 'prep' ? H.closed : H.noCustomer };
      return { main: H.takeOrder };
    }
    case 'sign':
      if (S.phase === 'prep') return { main: H.open };
      return { info: S.phase === 'open' ? H.isOpen : H.isClosed };
    case 'tablet': return { main: H.tablet };
    case 'trash': return h && h.t !== 'extinguisher' ? { main: H.trash } : { info: H.trashInfo };
    case 'extinguisher':
      if (h?.t === 'extinguisher') return { main: H.extBack };
      if (!h && S.extinguisherHome) return { main: H.extTake };
      return null;
    case 'fridge': {
      if (h) return null;
      const r: Prompt = stock.patties > 0 ? { main: H.takePatty } : { info: H.noStock(SUPPLIES.patties.he) };
      if (S.save.level >= 14) r.alt = stock.bacon > 0 ? H.takeBacon : undefined;
      return r;
    }
    case 'grill': {
      const g = S.grill[+st.arg!];
      if (S.fire.on) return h?.t === 'extinguisher' ? { hold: H.extinguish } : { info: H.fire };
      if (!g.item) return h?.t === 'meat' ? { main: H.grillPut } : null;
      const q = meatQ(g.item);
      if (h) return { info: q };
      if (q === 'burnt') return { main: H.takeBurnt };
      if (g.side === 1) return { main: H.flip, alt: H.take };
      return { main: H.take };
    }
    case 'toaster': {
      const b = S.toaster.bun;
      if (b) return h ? null : { main: bunQ(b) === 'burnt' ? H.takeBurntBun : H.takeBun };
      if (h) return null;
      return stock.buns > 0 ? { main: H.toast } : { info: H.noStock(SUPPLIES.buns.he) };
    }
    case 'bin': {
      const layer = st.arg as Layer | 'bun', bi = nearestBoard(S, p), bd = S.boards[bi];
      if (h) return null;
      if (layer === 'bun') {
        if (bd.base === 'none') return stock.buns > 0 ? { main: H.bunBottom } : { info: H.noStock(SUPPLIES.buns.he) };
        if (!bd.closed && bd.layers.length) return { main: H.bunTop };
        return { info: HE.layers.bun };
      }
      const sup = LAYERS[layer].supply!;
      if (S.save.stock[sup] <= 0) return { info: H.noStock(SUPPLIES[sup].he) };
      if (bd.base === 'none' || bd.closed) return { info: H.needBun };
      return { main: `${H.add} ${LAYERS[layer].he}` };
    }
    case 'board': {
      const bd = S.boards[+st.arg!];
      if (h?.t === 'meat') return bd.base !== 'none' && !bd.closed ? { main: `${H.add} ${LAYERS[h.what].he}` } : { info: H.needBun };
      if (h?.t === 'bun') return bd.base === 'none' ? { main: H.putBun } : null;
      if (h) return null;
      if (bd.closed) return stock.paper > 0 ? { main: H.wrap, alt: H.clear } : { info: H.noStock(SUPPLIES.paper.he), alt: H.clear };
      if (bd.base === 'none') return { info: H.needBun };
      return bd.layers.length ? { main: H.bunTop, alt: H.clear } : { alt: H.clear };
    }
    case 'fryer': {
      const b = S.baskets[+st.arg!];
      if (h) return null;
      if (b.state === 'empty') return stock.fries > 0 ? { main: H.fry } : { info: H.noStock(SUPPLIES.fries.he) };
      if (b.t < T.fryCook) return { info: H.frying };
      if (b.t < T.fryCook + T.fryBurn) return { main: H.fryUp };
      return { main: H.fryTrash };
    }
    case 'frytray':
      if (h) return null;
      if (S.frytray <= 0) return { info: H.noFries };
      return stock.fryboxes > 0 ? { main: H.boxFries } : { info: H.noStock(SUPPLIES.fryboxes.he) };
    case 'cups':
      if (h) return null;
      return stock.cups > 0 ? { main: H.takeCup } : { info: H.noStock(SUPPLIES.cups.he) };
    case 'ice':
      return h?.t === 'cup' && !h.ice && h.fill === 0 ? { main: H.ice } : null;
    case 'nozzle': {
      const n = S.nozzles[st.arg!], f = st.arg as Flavor;
      if (S.save.level < (MENU.find((m) => m.flavor === f)?.level ?? 1)) return { info: H.locked };
      if (n.cup) return h ? null : { main: H.takeCup };
      if (h?.t === 'cup' && h.fill < 1 && (!h.flavor || h.flavor === f)) return stock.syrup > 0 ? { main: `${H.pour} ${FLAVORS[f].he}` } : { info: H.noStock(SUPPLIES.syrup.he) };
      return null;
    }
    case 'cones':
      if (h || S.save.level < 5) return S.save.level < 5 ? { info: H.locked } : null;
      return stock.cones > 0 ? { main: H.takeCone } : { info: H.noStock(SUPPLIES.cones.he) };
    case 'softserve': {
      if (S.save.level < 5) return { info: H.locked };
      const s = S.softserve, alt = S.save.level >= 9 && !h ? `${H.flavor}: ${FLAVORS[s.flavor].he}` : undefined;
      if (s.cone) return h ? null : { main: s.cone.fill >= 1 ? H.takeIce : H.filling, alt };
      if (h?.t === 'cone' && h.fill === 0) return stock.icemix > 0 ? { main: `${H.fillCone} ${FLAVORS[s.flavor].he}` } : { info: H.noStock(SUPPLIES.icemix.he) };
      return alt ? { alt } : null;
    }
    case 'pass': {
      const i = +st.arg!, it = S.pass[i], ready = readyTicket(S);
      const serve = ready ? `${H.serve} #${ready.tk.id}` : undefined;
      if (h && h.t !== 'extinguisher' && h.t !== 'box') return it ? (serve ? { main: serve } : null) : { main: H.putPass, alt: serve };
      if (!h && it) return { main: serve ?? H.takeBack, alt: serve ? H.takeBack : undefined };
      if (!h && serve) return { main: serve };
      return null;
    }
    case 'drop': {
      const i = +st.arg!, s = S.drops[i];
      if (s && !h) return { main: `${H.lift} ${SUPPLIES[s].he}` };
      if (!s && h?.t === 'box') return { main: H.putBox };
      return null;
    }
  }
  return null;
}

function customerAtRegister(S: State): Customer | undefined {
  if (S.phase !== 'open' && S.phase !== 'closing') return undefined;
  return S.customers.find((c) => c.phase === 'queue' && c.spot === 0 && Math.hypot(c.x - c.tx, c.z - c.tz) < 0.4);
}

// ------------------------------------------------------------------ actions
/** The shared layout (positions) must match the state's truck size before any rule uses a position. */
export function syncLayout(S: State) { if (TRUCK.size !== (S.size ?? 'S')) setLayout(S.size ?? 'S'); }

export function act(S: State, pid: string, A: Action) {
  syncLayout(S);
  const p = S.players.find((q) => q.id === pid);
  if (!p) return;
  switch (A.a) {
    case 'buy': return buy(S, A.supply);
    case 'upgrade': return upgrade(S, A.id);
    case 'nextDay': return nextDay(S);
    case 'flavor': S.softserve.flavor = A.flavor; return;
    case 'holdEnd': p.hold = null; return;
    case 'holdStart': {
      const st = STATION_BY_ID[A.id];
      if (st && canReach(S, p, st) && st.kind === 'grill' && S.fire.on && p.held?.t === 'extinguisher') p.hold = { id: A.id, t: 0 };
      return;
    }
    case 'use': {
      const st = STATION_BY_ID[A.id];
      if (!st || !canReach(S, p, st)) return;
      const pr = prompt(S, pid, A.id);
      if (!pr) return;
      const label = A.alt ? pr.alt : pr.main;
      if (!label) return;
      p.act = S.time;
      use(S, p, st, !!A.alt);
    }
  }
}

function use(S: State, p: Player, st: Station, alt: boolean) {
  const h = p.held, stock = S.save.stock;
  if (h?.t === 'box' && UNPACK[h.supply].includes(st.id)) {
    stock[h.supply] += SUPPLIES[h.supply].qty;
    p.held = null;
    fx(S, 'box', st.id);
    return;
  }
  switch (st.kind) {
    case 'register': {
      const c = customerAtRegister(S);
      if (!c) return;
      const items = rollOrder(S);
      const tk: Ticket = { id: S.ticketNum++, customer: c.id, items, born: S.time, status: 'open', t: 0 };
      S.tickets.push(tk);
      c.ticket = tk.id;
      c.phase = 'wait';
      c.t = 0;
      const spot = freeWaitingSpot(S);
      c.spot = spot;
      c.tx = CS.waiting[spot].x; c.tz = CS.waiting[spot].z;
      c.max = c.patience = (T.foodPatienceBase + T.foodPatiencePerItem * items.length) * patienceMul(S);
      fx(S, 'order', st.id, p.id);
      return;
    }
    case 'sign': S.phase = 'open'; toast(S, HE.t.opened, 'good'); fx(S, 'ding', st.id); return;
    case 'trash': if (h) { p.held = null; fx(S, 'trash', st.id); } return;
    case 'extinguisher':
      if (h?.t === 'extinguisher') { p.held = null; S.extinguisherHome = true; }
      else if (!h && S.extinguisherHome) { p.held = { t: 'extinguisher' }; S.extinguisherHome = false; }
      return;
    case 'fridge':
      if (h) return;
      if (alt) { if (stock.bacon > 0) { stock.bacon--; p.held = { t: 'meat', what: 'bacon', s1: 0, s2: 0 }; } }
      else if (stock.patties > 0) { stock.patties--; p.held = { t: 'meat', what: 'patty', s1: 0, s2: 0 }; }
      return;
    case 'grill': {
      const g = S.grill[+st.arg!];
      if (S.fire.on) return;
      if (!g.item && h?.t === 'meat') {
        const cook = h.what === 'bacon' ? T.baconCook : T.pattyCook;
        g.item = h; g.side = h.s1 >= cook ? 2 : 1; g.burntFor = 0; p.held = null; fx(S, 'sizzle', st.id);
        return;
      }
      if (g.item && !h) {
        if (g.side === 1 && !alt && meatQ(g.item) !== 'burnt') { g.side = 2; fx(S, 'flip', st.id); return; }
        p.held = g.item; g.item = null; g.burntFor = 0;
      }
      return;
    }
    case 'toaster':
      if (S.toaster.bun && !h) { p.held = S.toaster.bun; S.toaster.bun = null; return; }
      if (!S.toaster.bun && !h && stock.buns > 0) { stock.buns--; S.toaster.bun = { t: 'bun', toast: 0 }; fx(S, 'sizzle', st.id); }
      return;
    case 'bin': {
      if (h) return;
      const layer = st.arg as Layer | 'bun', bd = S.boards[nearestBoard(S, p)];
      if (layer === 'bun') {
        if (bd.base === 'none' && stock.buns > 0) { stock.buns--; bd.base = 'bun'; bd.layers = []; bd.closed = false; bd.bad = false; }
        else if (bd.base !== 'none' && !bd.closed && bd.layers.length) bd.closed = true;
        return;
      }
      const sup = LAYERS[layer].supply!;
      if (bd.base === 'none' || bd.closed || stock[sup] <= 0) return;
      stock[sup]--;
      bd.layers.push(layer);
      return;
    }
    case 'board': {
      const bd = S.boards[+st.arg!];
      if (h?.t === 'meat' && bd.base !== 'none' && !bd.closed) {
        bd.layers.push(h.what);
        if (meatQ(h) !== 'done') bd.bad = true;
        p.held = null;
        return;
      }
      if (h?.t === 'bun' && bd.base === 'none') {
        const q = bunQ(h);
        bd.base = q === 'toasted' ? 'toasted' : 'bun'; bd.layers = []; bd.closed = false; bd.bad = q === 'burnt';
        p.held = null;
        return;
      }
      if (h) return;
      if (alt) { if (bd.base !== 'none') fx(S, 'trash', st.id); Object.assign(bd, emptyBoard()); return; }
      if (bd.closed && stock.paper > 0) {
        stock.paper--;
        // a wrong / raw / burnt build still wraps, it just won't match any ticket ("wrong build = voided time")
        const layers = bd.bad ? [...bd.layers, '✗' as Layer] : [...bd.layers];
        p.held = { t: 'burger', layers, toasted: bd.base === 'toasted' };
        Object.assign(bd, emptyBoard());
        fx(S, 'wrap', st.id);
        return;
      }
      if (bd.base !== 'none' && !bd.closed && bd.layers.length) bd.closed = true;
      return;
    }
    case 'fryer': {
      const b = S.baskets[+st.arg!];
      if (h) return;
      if (b.state === 'empty' && stock.fries > 0) { stock.fries--; b.state = 'cooking'; b.t = 0; fx(S, 'fry', st.id); return; }
      if (b.state === 'cooking' && b.t >= T.fryCook) {
        if (b.t < T.fryCook + T.fryBurn) S.frytray += T.portionsPerBasket;
        else fx(S, 'trash', st.id);
        b.state = 'empty'; b.t = 0;
      }
      return;
    }
    case 'frytray':
      if (!h && S.frytray > 0 && stock.fryboxes > 0) { S.frytray--; stock.fryboxes--; p.held = { t: 'fries' }; }
      return;
    case 'cups':
      if (!h && stock.cups > 0) { stock.cups--; p.held = { t: 'cup', ice: false, flavor: null, fill: 0 }; }
      return;
    case 'ice':
      if (h?.t === 'cup' && !h.ice && h.fill === 0) { h.ice = true; fx(S, 'pour', st.id); }
      return;
    case 'nozzle': {
      const n = S.nozzles[st.arg!];
      if (n.cup && !h) { p.held = n.cup; n.cup = null; n.over = 0; return; }
      if (!n.cup && h?.t === 'cup' && stock.syrup > 0) { stock.syrup--; h.flavor = st.arg as Flavor; n.cup = h; n.over = 0; p.held = null; fx(S, 'pour', st.id); }
      return;
    }
    case 'cones':
      if (!h && stock.cones > 0) { stock.cones--; p.held = { t: 'cone', flavor: null, fill: 0 }; }
      return;
    case 'softserve': {
      const s = S.softserve;
      if (alt && !h) { s.flavor = s.flavor === 'vanilla' ? 'chocolate' : 'vanilla'; return; }
      if (s.cone && !h && s.cone.fill >= 1) { p.held = s.cone; s.cone = null; return; }
      if (!s.cone && h?.t === 'cone' && h.fill === 0 && stock.icemix > 0) { stock.icemix--; h.flavor = s.flavor; s.cone = h; p.held = null; fx(S, 'pour', st.id); }
      return;
    }
    case 'pass': {
      const i = +st.arg!, ready = readyTicket(S);
      const wantServe = ready && ((!alt && (!h || S.pass[i])) || (alt && h && !S.pass[i]));
      if (wantServe) return serve(S, p, ready!.tk, ready!.slots);
      if (h && !S.pass[i] && h.t !== 'extinguisher' && h.t !== 'box') { S.pass[i] = h; p.held = null; return; }
      if (!h && S.pass[i]) { p.held = S.pass[i]; S.pass[i] = null; }
      return;
    }
    case 'drop': {
      const i = +st.arg!;
      if (S.drops[i] && !h) { p.held = { t: 'box', supply: S.drops[i]! }; S.drops[i] = null; return; }
      if (!S.drops[i] && h?.t === 'box') { S.drops[i] = h.supply; p.held = null; }
      return;
    }
  }
}

function serve(S: State, p: Player, tk: Ticket, slots: number[]) {
  const c = S.customers.find((q) => q.id === tk.customer)!;
  const frac = Math.max(0, c.patience / c.max);
  let price = 0, toasted = 0;
  for (const k of slots) {
    const it = S.pass[k]!;
    if (it.t === 'burger' && it.toasted) toasted++;
    S.pass[k] = null;
  }
  for (const id of tk.items) price += MENU_BY_ID[id].price;
  const tip = Math.round(price * T.tipMax * frac * (has(S, 'tipjar') ? 1.25 : 1) + toasted * T.toastBonus);
  S.save.money += price + tip;
  S.shift.income += price; S.shift.tips += tip; S.shift.served++; S.shift.items += tk.items.length;
  const stars = Math.round((1 + 4 * frac) * 2) / 2;
  S.shift.stars.push(stars);
  S.save.totals.served++; S.save.totals.toasted += toasted;
  tk.status = 'served'; tk.t = 0;
  c.phase = 'served'; c.t = 0; c.mood = frac;
  gainXp(S, T.xpPerOrder + T.xpPerItem * tk.items.length);
  fx(S, 'cash', undefined, p.id);
  toast(S, `+$${price + tip}${tip ? ` (${HE.t.tip} $${tip})` : ''}`, 'good');
  badge(S, 'debut');
  if (S.save.totals.toasted >= 10) badge(S, 'golden');
  if (S.save.totals.served >= 100) badge(S, 'hundred');
}

function gainXp(S: State, xp: number) {
  const sv = S.save;
  if (sv.level >= T.maxLevel) return;
  sv.xp += xp;
  while (sv.level < T.maxLevel && sv.xp >= T.xpFor(sv.level)) {
    sv.xp -= T.xpFor(sv.level);
    sv.level++;
    ev(S, { e: 'level', level: sv.level });
    fx(S, 'levelup');
    if (sv.level === 10) badge(S, 'lvl10');
    if (sv.level === T.maxLevel) badge(S, 'lvl20');
  }
}

function badge(S: State, id: string) {
  if (S.save.badges.includes(id)) return;
  S.save.badges.push(id);
  ev(S, { e: 'badge', id });
}

function buy(S: State, sup: Supply) {
  const s = SUPPLIES[sup];
  if (S.save.money < s.price || s.level > S.save.level) return;
  if (S.deliveries.length + S.drops.filter(Boolean).length >= S.drops.length) { toast(S, HE.t.dropFull, 'bad'); return; }
  S.save.money -= s.price;
  S.shift.spent += s.price;
  S.deliveries.push({ supply: sup, eta: T.deliveryTime / (has(S, 'fastdelivery') ? 2 : 1) });
}

function upgrade(S: State, id: string) {
  const u = UPGRADES.find((x) => x.id === id);
  if (!u || has(S, id) || S.save.money < u.price || u.level > S.save.level) return;
  S.save.money -= u.price;
  S.shift.spent += u.price;
  S.save.upgrades.push(id);
  toast(S, `${HE.t.upgraded}: ${u.he}`, 'good');
  fx(S, 'levelup');
}

function nextDay(S: State) {
  if (S.phase !== 'summary') return;
  S.save.day++;
  S.phase = 'prep';
  S.hour = T.shiftStart;
  S.shift = emptyStats();
  S.customers = [];
  S.tickets = [];
  S.spawnIn = 3;
}

const patienceMul = (S: State) => (has(S, 'patience') ? 1.2 : 1);

function rollOrder(S: State): string[] {
  const menu = unlocked(S), lvl = S.save.level;
  const maxItems = Math.min(4, T.itemsPerOrder[1] + Math.floor(lvl / 6));
  const n = 1 + Math.floor(Math.random() * maxItems);
  const burgers = menu.filter((m) => m.kind === 'burger'), sides = menu.filter((m) => m.kind !== 'burger');
  const out: string[] = [];
  for (let i = 0; i < n; i++) {
    const pool = i === 0 ? (Math.random() < 0.8 ? burgers : sides) : Math.random() < 0.35 ? burgers : sides;
    // newer items a little more likely (they pay more)
    const w = pool.map((m) => 1 + m.level / 6);
    let r = Math.random() * w.reduce((a, b) => a + b, 0), k = 0;
    while (r > w[k] && k < pool.length - 1) r -= w[k++];
    out.push(pool[k].id);
  }
  return out;
}

function freeWaitingSpot(S: State) {
  for (let i = 0; i < CS.waiting.length; i++) if (!S.customers.some((c) => c.phase === 'wait' && c.spot === i)) return i;
  return Math.floor(Math.random() * CS.waiting.length);
}

// ------------------------------------------------------------------ step
/** Rush curve: 0 quiet … 1 rush (sunset and late evening). */
export function rush(h: number) {
  const bump = (c: number, w: number) => Math.exp(-(((h - c) / w) ** 2));
  return Math.min(1, bump(19.5, 1.3) + 0.7 * bump(22, 0.8));
}

export function step(S: State, dt: number) {
  S.events.length = 0;
  S.time += dt;
  const sv = S.save, cm = cookMul(S);
  syncLayout(S);

  // truck size follows the crew, but only while preparing (never mid-shift)
  if (S.phase === 'prep' && sizeFor(S.players.length) !== S.size) {
    S.size = sizeFor(S.players.length);
    setLayout(S.size);
    S.players.forEach((p, i) => { const sp = PLAYER_SPAWN[i % PLAYER_SPAWN.length]; p.x = sp.x; p.z = sp.z; });
    ev(S, { e: 'resize', size: S.size });
    toast(S, S.size === 'L' ? HE.t.bigTruck : HE.t.smallTruck, 'info');
  }

  // clock + shift phases
  if (S.phase === 'open' || S.phase === 'closing') {
    S.hour += dt / T.secsPerHour;
    if (S.phase === 'open' && S.hour >= T.shiftEnd) {
      S.phase = 'closing';
      toast(S, HE.t.closing, 'info');
      for (const c of S.customers) if (c.phase === 'queue' || c.phase === 'arrive' || c.phase === 'wait') leave(S, c, true);
    }
    if (S.phase === 'closing' && !S.customers.some((c) => c.phase !== 'leave' && c.phase !== 'eat')) endShift(S);
  }

  // spawning
  if (S.phase === 'open' && S.hour < T.lastOrder) {
    S.spawnIn -= dt;
    const queued = S.customers.filter((c) => c.phase === 'arrive' || c.phase === 'queue').length;
    const waiting = S.customers.filter((c) => c.phase === 'wait').length;
    if (S.spawnIn <= 0 && queued < T.maxQueue && waiting < T.maxWaiting) {
      spawnCustomer(S);
      const r = rush(S.hour), crew = Math.max(1, S.players.length);
      const base = T.spawnEvery[0] + (T.spawnEvery[1] - T.spawnEvery[0]) * r;
      S.spawnIn = (base / (0.75 + sv.rep * 0.08) / (1 + 0.3 * (crew - 1))) * (0.75 + Math.random() * 0.5);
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
      if (g.burntFor > T.fireAfterBurnt) burning = true;
    }
  }
  if (burning && !S.fire.on) {
    S.fire = { on: true, t: 0, hp: T.extinguish };
    toast(S, HE.t.fire, 'bad');
    fx(S, 'fire', 'grill0');
  }
  if (S.fire.on) S.fire.t += dt;

  // toaster, fryer, drinks, soft serve
  if (S.toaster.bun) S.toaster.bun.toast += dt;
  for (const b of S.baskets) if (b.state === 'cooking') {
    const was = b.t;
    b.t += dt;
    if (was < T.fryCook && b.t >= T.fryCook) fx(S, 'ding', 'fryer0');
  }
  for (const k in S.nozzles) {
    const n = S.nozzles[k];
    if (!n.cup) continue;
    if (n.cup.fill < 1) n.cup.fill = Math.min(1, n.cup.fill + dt / T.pour);
    else n.over += dt;
  }
  if (S.softserve.cone && S.softserve.cone.fill < 1) S.softserve.cone.fill = Math.min(1, S.softserve.cone.fill + dt / T.softServe);

  // held actions (extinguisher)
  for (const p of S.players) {
    if (!p.hold) continue;
    const st = STATION_BY_ID[p.hold.id];
    if (!S.fire.on || p.held?.t !== 'extinguisher' || !canReach(S, p, st)) { p.hold = null; continue; }
    p.hold.t += dt;
    S.fire.hp -= dt;
    if (S.fire.hp <= 0) {
      S.fire.on = false;
      for (const g of S.grill) if (g.item && meatQ(g.item) === 'burnt') { g.item = null; g.burntFor = 0; }
      for (const q of S.players) q.hold = null;
      sv.totals.fires++;
      toast(S, HE.t.fireOut, 'good');
      fx(S, 'fireOut', 'grill0');
      badge(S, 'firefighter');
    }
  }

  // deliveries
  for (const d of S.deliveries) d.eta -= dt;
  for (const d of S.deliveries.filter((q) => q.eta <= 0)) {
    const i = S.drops.findIndex((x) => !x);
    if (i < 0) break;
    S.drops[i] = d.supply;
    S.deliveries.splice(S.deliveries.indexOf(d), 1);
    toast(S, `${HE.t.delivered}: ${SUPPLIES[d.supply].he}`, 'info');
    fx(S, 'box', `drop${i}`);
  }

  // tickets
  for (const tk of S.tickets) tk.t += dt;
  S.tickets = S.tickets.filter((tk) => tk.status === 'open' || tk.t < 2.5);

  stepCustomers(S, dt);
}

function spawnCustomer(S: State) {
  const sp = CS.spawns[Math.floor(Math.random() * CS.spawns.length)];
  S.customers.push({
    id: S.nextId++, look: Math.floor(Math.random() * 1e6), x: sp.x, z: sp.z, yaw: 0,
    phase: 'arrive', tx: sp.x, tz: sp.z, patience: T.queuePatience * patienceMul(S), max: T.queuePatience * patienceMul(S),
    ticket: null, t: 0, spot: 0, mood: 0,
  });
}

function leave(S: State, c: Customer, angry: boolean) {
  if (angry) {
    c.phase = 'angry';
    S.shift.lost++;
    S.shift.stars.push(0);
    const tk = S.tickets.find((t) => t.id === c.ticket);
    if (tk && tk.status === 'open') { tk.status = 'lost'; tk.t = 0; }
    fx(S, 'angry');
  } else c.phase = 'leave';
  c.t = 0;
  const sp = CS.spawns.reduce((a, b) => (Math.hypot(b.x - c.x, b.z - c.z) < Math.hypot(a.x - c.x, a.z - c.z) ? b : a));
  c.tx = sp.x; c.tz = sp.z;
}

function stepCustomers(S: State, dt: number) {
  // queue order = arrival order
  const line = S.customers.filter((c) => c.phase === 'arrive' || c.phase === 'queue').sort((a, b) => a.id - b.id);
  line.forEach((c, i) => {
    c.spot = i;
    c.tx = CS.register.x + CS.queueDir.x * CS.queueGap * i;
    c.tz = CS.register.z + CS.queueDir.z * CS.queueGap * i;
  });
  const fireMul = S.fire.on ? 1.4 : 1;
  for (const c of S.customers) {
    c.t += dt;
    const speed = c.phase === 'angry' || c.phase === 'leave' ? 1.9 : 1.5;
    const d = Math.hypot(c.tx - c.x, c.tz - c.z);
    if (d > 0.05) {
      const k = Math.min(1, (speed * dt) / d);
      c.x += (c.tx - c.x) * k; c.z += (c.tz - c.z) * k;
      c.yaw = Math.atan2(c.tx - c.x, c.tz - c.z);
    } else if (c.phase === 'queue') c.yaw = Math.atan2(CS.register.x - c.x, 0.95 - c.z); // face the hatch
    else if (c.phase === 'wait' || c.phase === 'served') c.yaw = Math.PI; // face the truck
    switch (c.phase) {
      case 'arrive': if (d < 0.1) { c.phase = 'queue'; c.t = 0; } break;
      case 'queue':
      case 'wait':
        c.patience -= dt * fireMul;
        if (c.patience <= 0) leave(S, c, true);
        break;
      case 'served':
        if (c.t > 1.6) {
          const table = CS.tables.findIndex((_, i) => !S.customers.some((q) => q.phase === 'eat' && q.spot === i));
          if (table >= 0 && Math.random() < 0.55) { c.phase = 'eat'; c.spot = table; c.t = 0; c.tx = CS.tables[table].x; c.tz = CS.tables[table].z; }
          else leave(S, c, false);
        }
        break;
      case 'eat': if (c.t > 28) leave(S, c, false); break;
      case 'angry': if (c.t > 1.4 && d < 0.1) c.phase = 'leave'; break;
    }
  }
  S.customers = S.customers.filter((c) => !(c.phase === 'leave' && Math.hypot(c.tx - c.x, c.tz - c.z) < 0.2));
}

function endShift(S: State) {
  S.phase = 'summary';
  const st = S.shift.stars, avg = st.length ? st.reduce((a, b) => a + b, 0) / st.length : 3;
  S.save.rep = Math.max(0, Math.min(5, S.save.rep * 0.7 + avg * 0.3));
  if (st.length >= 5 && avg >= 4.75) { S.save.totals.perfect++; badge(S, 'perfect'); }
}

export function shiftStars(S: State) {
  const st = S.shift.stars;
  return st.length ? st.reduce((a, b) => a + b, 0) / st.length : 0;
}

export const BADGES = ['debut', 'golden', 'firefighter', 'perfect', 'hundred', 'lvl10', 'lvl20'] as const;
