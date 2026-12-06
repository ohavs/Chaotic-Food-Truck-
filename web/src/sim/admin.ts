// Admin tools (owner + admins they add): change money, level, stock, upgrades, rating, the clock and how customers
// behave. Pure functions over State, run by whoever runs the sim (solo / host). "Back to normal" restores the exact
// state from just before the first admin change (snapshot kept by the caller).
import { SUPPLIES, SUPPLY_KEYS, UPGRADES, type Supply } from '../data/menu';
import { TUNING } from '../data/tuning';
import { shiftOf } from './sim';
import type { State } from './types';

export interface AdminMods {
  spawnK: number; // customers per hour ×
  patienceK: number; // patience ×; 0 = endless
  cookK: number; // grill / fryer / toaster speed ×
  freeBuy: boolean; // supplies and upgrades cost nothing
  noFire: boolean; // the grill never catches fire
}
export const ADMIN_DEFAULT: AdminMods = { spawnK: 1, patienceK: 1, cookK: 1, freeBuy: false, noFire: false };

export type AdminOp =
  | { op: 'money'; add?: number; set?: number }
  | { op: 'level'; level: number }
  | { op: 'xp'; add: number }
  | { op: 'stock'; supply?: Supply; n?: number } // no supply = fill everything
  | { op: 'upgrades'; all: boolean }
  | { op: 'rating'; rep: number }
  | { op: 'day'; day: number }
  | { op: 'hour'; hour: number }
  | { op: 'open' } // open the truck now (prep → open)
  | { op: 'close' } // jump to closing time
  | { op: 'spawn'; n: number } // customers now
  | { op: 'clearCustomers' }
  | { op: 'mods'; mods: Partial<AdminMods> };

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

export function adminApply(S: State, A: AdminOp, spawn: (S: State) => void) {
  const sv = S.save;
  switch (A.op) {
    case 'money': sv.money = Math.max(0, Math.round(A.set ?? sv.money + (A.add ?? 0))); return;
    case 'level': sv.level = Math.max(1, Math.min(TUNING.maxLevel, Math.round(A.level))); sv.xp = 0; return;
    case 'xp': sv.xp = Math.max(0, sv.xp + A.add); return;
    case 'stock': {
      const keys = A.supply ? [A.supply] : SUPPLY_KEYS;
      for (const k of keys) sv.stock[k] = Math.max(0, A.supply ? (sv.stock[k] ?? 0) + (A.n ?? SUPPLIES[k].qty) : Math.max(sv.stock[k] ?? 0, SUPPLIES[k].qty * 3));
      return;
    }
    case 'upgrades': sv.upgrades = A.all ? UPGRADES.map((u) => u.id) : []; return;
    case 'rating': sv.rep = Math.max(0, Math.min(5, A.rep)); return;
    case 'day': sv.day = Math.max(1, Math.round(A.day)); return;
    case 'hour': if (S.phase === 'open' || S.phase === 'closing') S.hour = Math.max(shiftOf(S).start, Math.min(shiftOf(S).end - 0.01, A.hour)); return;
    case 'open': if (S.phase === 'prep') { S.phase = 'open'; S.spawnIn = 1; } return;
    case 'close': if (S.phase === 'open') S.hour = shiftOf(S).end; return;
    case 'spawn': if (S.phase === 'open') for (let i = 0; i < Math.min(8, A.n); i++) spawn(S); return;
    case 'clearCustomers': S.customers = []; S.tickets = S.tickets.filter((t) => t.status !== 'open'); return;
    case 'mods': S.admin = { ...ADMIN_DEFAULT, ...S.admin, ...A.mods }; return;
  }
}
