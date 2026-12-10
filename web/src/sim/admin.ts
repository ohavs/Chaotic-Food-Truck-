// Admin tools (owner + admins they add): change money, level, stock, upgrades, rating, the clock and how customers
// behave. Pure functions over State, run by whoever runs the sim (solo / host). "Back to normal" restores the exact
// state from just before the first admin change (snapshot kept by the caller).
// Play test (user s34): jump straight to a part of the day (the staff meal, its ending, the podium, the summary), make
// something happen now (a rowdy customer, a courier, a gull, a restroom visit, a grill fire, a mess to clean), change
// your own chef (high, coffee, a full pocket, penalties cleared) and run the whole game faster (×2 … ×8).
import { CUSTOMER_SPOTS as CS, TRUCK } from '../data/layout';
import { MENU, START_DISHES, SUPPLIES, SUPPLY_KEYS, UPGRADES, type Supply } from '../data/menu';
import { POCKET_CIGS, POCKET_JOINTS } from '../data/emotes';
import { HE } from '../data/strings';
import { CREW, GULLS, TOILET, TUNING } from '../data/tuning';
import { arsArrive } from './ars';
import { gullsOn, pickTarget, spawnGull } from './gulls';
import { giveCard } from './sim';
import { addSpill, done, endShift, endStaff, ev, shiftOf, spawnCourier, startPodium, startStaff, staffOutro, toast } from './sim';
import type { State } from './types';

export interface AdminMods {
  spawnK: number; // customers per hour ×
  patienceK: number; // patience ×; 0 = endless
  cookK: number; // grill / fryer speed ×
  freeBuy: boolean; // supplies and upgrades cost nothing
  noFire: boolean; // the grill never catches fire
  speed: number; // the whole game runs this much faster (solo / host: more sim steps a frame)
}
export const ADMIN_DEFAULT: AdminMods = { spawnK: 1, patienceK: 1, cookK: 1, freeBuy: false, noFire: false, speed: 1 };

export type AdminJump = 'staff' | 'outro' | 'podium' | 'summary';
export type AdminEvent = 'ars' | 'courier' | 'gull' | 'pee' | 'poo' | 'fire' | 'mess';
export type AdminMe = 'high' | 'caf' | 'pocket' | 'clean';

export type AdminOp =
  | { op: 'money'; add?: number; set?: number }
  | { op: 'level'; level: number }
  | { op: 'xp'; add: number }
  | { op: 'stock'; supply?: Supply; n?: number } // no supply = fill everything
  | { op: 'upgrades'; all: boolean }
  | { op: 'card'; id: string } // (user s48) a level card given straight
  | { op: 'cardRound' } // a choice of 3 cards now
  | { op: 'rating'; rep: number }
  | { op: 'day'; day: number }
  | { op: 'hour'; hour: number }
  | { op: 'open' } // open the truck now (prep → open)
  | { op: 'close' } // jump to closing time
  | { op: 'spawn'; n: number } // customers now
  | { op: 'clearCustomers' }
  | { op: 'mods'; mods: Partial<AdminMods> }
  | { op: 'jump'; to: AdminJump } // play test: straight to a part of the day
  | { op: 'event'; what: AdminEvent } // play test: make it happen now
  | { op: 'me'; what: AdminMe }; // play test: your own chef

/** Everything of the state except the people in it (players keep their place and hands on "back to normal"). */
export function adminSnapshot(S: State): string {
  const { players: _p, events: _e, ...rest } = S;
  return JSON.stringify(rest);
}
export function adminRestore(S: State, snap: string) {
  const old = JSON.parse(snap) as Omit<State, 'players' | 'events'>;
  for (const k of Object.keys(S) as (keyof State)[]) if (k !== 'players' && k !== 'events') delete (S as Partial<State>)[k];
  Object.assign(S, old);
  delete S.admin;
}

/** Which play-test jumps make sense now (the panel greys out the rest). */
export function jumpOk(S: State, to: AdminJump): boolean {
  const ph = S.phase, sub = S.staff?.sub;
  switch (to) {
    case 'staff': return ph === 'prep' || ph === 'open' || ph === 'closing';
    case 'outro': return ph === 'staff' && sub === 'cook';
    case 'podium': return ph === 'prep' || ph === 'open' || ph === 'closing' || (ph === 'staff' && sub !== 'podium');
    case 'summary': return ph !== 'summary';
  }
}
/** Which play-test events can happen now. */
export function eventOk(S: State, what: AdminEvent): boolean {
  const open = S.phase === 'open' || S.phase === 'closing';
  switch (what) {
    case 'ars': case 'courier': case 'gull': return open;
    case 'pee': case 'poo': return open;
    case 'fire': return S.phase !== 'summary' && !S.fire.on;
    case 'mess': return S.phase !== 'summary';
  }
}

/** Everyone out (customers, their orders and slips, gulls): the day's service is over. */
function emptyPromenade(S: State) {
  S.customers = []; S.tickets = []; S.slips = [];
  S.gulls = []; delete S.gullIn;
  for (const t of S.toilets ?? []) delete t.busy;
  S.pass = S.pass.map((it) => (it?.t === 'order' ? null : it)); // the order trays (their customers are gone)
}
function toStaff(S: State) {
  emptyPromenade(S);
  S.hour = shiftOf(S).end;
  S.phase = 'closing';
  startStaff(S);
}

/** Applies one admin change. Returns a short note when it couldn't be done (shown as a toast), else nothing.
 *  me = the admin's own player id (for the 'me' ops). */
export function adminApply(S: State, A: AdminOp, spawn: (S: State) => void, me = 'p1'): string | void {
  const sv = S.save, N = HE.admin.pt;
  switch (A.op) {
    case 'money': sv.money = Math.max(0, Math.round(A.set ?? sv.money + (A.add ?? 0))); return;
    case 'level': sv.level = Math.max(1, Math.min(TUNING.maxLevel, Math.round(A.level))); sv.xp = 0; return;
    case 'xp': sv.xp = Math.max(0, sv.xp + A.add); return;
    case 'stock': {
      const keys = A.supply ? [A.supply] : SUPPLY_KEYS;
      for (const k of keys) sv.stock[k] = Math.max(0, A.supply ? (sv.stock[k] ?? 0) + (A.n ?? SUPPLIES[k].qty) : Math.max(sv.stock[k] ?? 0, SUPPLIES[k].qty * 3));
      return;
    }
    case 'upgrades': sv.upgrades = A.all ? UPGRADES.map((u) => u.id) : []; sv.dishes = A.all ? MENU.map((m) => m.id) : [...START_DISHES]; return; // (dishes come with the cards: all / none too)
    case 'card': giveCard(S, A.id); return;
    case 'cardRound': (sv.cards ??= []).push({ lvl: sv.level }); return;
    case 'rating': sv.rep = Math.max(0, Math.min(5, A.rep)); return;
    case 'day': sv.day = Math.max(1, Math.round(A.day)); return;
    case 'hour': if (S.phase === 'open' || S.phase === 'closing') S.hour = Math.max(shiftOf(S).start, Math.min(shiftOf(S).end - 0.01, A.hour)); return;
    case 'open': if (S.phase === 'prep') { S.phase = 'open'; S.spawnIn = 1; } return;
    case 'close': if (S.phase === 'open') S.hour = shiftOf(S).end; return;
    case 'spawn': if (S.phase === 'open') for (let i = 0; i < Math.min(8, A.n); i++) spawn(S); return;
    case 'clearCustomers': S.customers = []; S.tickets = S.tickets.filter((t) => t.status !== 'open'); return;
    case 'mods': S.admin = { ...ADMIN_DEFAULT, ...S.admin, ...A.mods }; return;
    case 'jump': {
      if (!jumpOk(S, A.to)) return N.notNow;
      if (A.to === 'staff') toStaff(S);
      else if (A.to === 'outro') staffOutro(S);
      else if (A.to === 'podium') { if (S.phase !== 'staff') toStaff(S); startPodium(S); }
      else if (S.phase === 'staff') endStaff(S); // summary: the kitchen goes back to how it was before the meal
      else { emptyPromenade(S); endShift(S); }
      return;
    }
    case 'event': {
      if (!eventOk(S, A.what)) return N.notNow;
      switch (A.what) {
        case 'ars': { spawn(S); const c = S.customers[S.customers.length - 1]; if (c && !c.ars) arsArrive(S, c); return; }
        case 'courier': spawnCourier(S); return;
        case 'gull': {
          if (!gullsOn(S)) return N.gullLevel(GULLS.level);
          let at = pickTarget(S);
          if (!at) { // nothing for it to take: a burger on a free spot of the pass
            const i = S.pass.findIndex((x) => !x);
            if (i < 0) return N.noTarget;
            S.pass[i] = { t: 'burger', layers: ['patty', 'cheese'] };
            at = { k: 'pass', i };
          }
          spawnGull(S, at);
          return;
        }
        case 'pee': case 'poo': {
          spawn(S);
          const c = S.customers[S.customers.length - 1];
          c.ars = undefined;
          done(S, c, { poo: A.what === 'poo' });
          if (c.phase !== 'toilet') { S.customers = S.customers.filter((q) => q !== c); return N.wcBusy; }
          return;
        }
        case 'fire':
          S.fire = { on: true, t: 0, hp: TUNING.extinguish };
          toast(S, HE.t.fire, 'bad');
          ev(S, { e: 'fx', fx: 'fire', at: 'grill0' });
          return;
        case 'mess': {
          const T2 = TRUCK, zIn = (T2.backFront + T2.hatchFront) / 2;
          addSpill(S, T2.minX + 1 + Math.random() * (T2.maxX - T2.minX - 2), zIn, true, 'ketchup');
          addSpill(S, T2.minX + 1 + Math.random() * (T2.maxX - T2.minX - 2), zIn, true, 'oil');
          const tb = CS.tables[Math.floor(Math.random() * CS.tables.length)];
          if (tb) addSpill(S, tb.x + 0.9, tb.z + 0.6, false, 'soda');
          S.tables.forEach((t, i) => { if (i < 2) t.dirty = true; });
          for (const t of S.toilets ?? []) for (let k = 0; k < 3 && t.mess.length < TOILET.max; k++) t.mess.push({ k: (['pee', 'paper', 'poop'] as const)[k], s: S.nextId++ });
          toast(S, HE.t.spill, 'info');
          return;
        }
      }
      return;
    }
    case 'me': {
      const p = S.players.find((q) => q.id === me);
      if (!p) return;
      switch (A.what) {
        case 'high': p.high = TUNING.highMax; return;
        case 'caf': p.caf = CREW.buzz; return;
        case 'pocket': p.cigs = POCKET_CIGS; p.joints = POCKET_JOINTS; return;
        case 'clean':
          p.penance = null; S.butts = (S.butts ?? []).filter((b) => b.pid !== p.id); p.strikes = 0; p.smoked = 0; delete p.lastSmoke; p.brk = 0;
          p.gunBan = false; p.dead = null; p.custHits = 0; p.high = 0; p.giggle = 0;
          p.caf = 0; p.coffees = 0; delete p.lastCoffee;
          return;
      }
    }
  }
}
