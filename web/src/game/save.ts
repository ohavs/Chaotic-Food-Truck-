// Progress saves. Up to 5 separate food trucks ("slots"), each with its own crew size (1-4 chefs) and its own progress:
// this browser (localStorage) + the cloud when signed in with Google (src/net/cloud.ts, doc saves/{uid}).
import { SUPPLY_KEYS } from '../data/menu';
import { newSave } from '../sim/sim';
import type { Save } from '../sim/types';

export const MAX_TRUCKS = 5;
const OLD_KEY = 'cft-save-v1'; // one save, before trucks existed: becomes the first truck
const KEY = 'cft-trucks-v1';

export interface Truck {
  id: string;
  name: string;
  crew: number; // 1 = solo truck; 2-4 = a room for that many chefs
  created: number;
  save: Save;
  /** Admin: the save as it was before the first admin change (the "back to normal" point). */
  backup?: Save | null;
}
export interface Trucks { trucks: Truck[]; deleted: string[] }

/** Fills fields missing in an older / partial save. */
export function normalize(s: Partial<Save> | null | undefined): Save | null {
  if (!s || typeof s.money !== 'number') return null;
  const fresh = newSave();
  const stock = { ...fresh.stock };
  for (const k of SUPPLY_KEYS) if (typeof s.stock?.[k] === 'number') stock[k] = s.stock[k];
  return { ...fresh, ...s, stock, totals: { ...fresh.totals, ...s.totals } } as Save;
}

function normTruck(t: Partial<Truck> | null | undefined): Truck | null {
  const save = normalize(t?.save);
  if (!t || !save || typeof t.id !== 'string') return null;
  return {
    id: t.id, name: String(t.name ?? '').slice(0, 24) || 'משאית', crew: Math.max(1, Math.min(4, Math.round(t.crew ?? 1))),
    created: t.created ?? Date.now(), save, backup: t.backup ? normalize(t.backup) : null,
  };
}
export function normTrucks(x: unknown): Trucks {
  const o = (x ?? {}) as Partial<Trucks>;
  const trucks = (Array.isArray(o.trucks) ? o.trucks : []).map(normTruck).filter((t): t is Truck => !!t).slice(0, MAX_TRUCKS);
  return { trucks, deleted: Array.isArray(o.deleted) ? o.deleted.filter((d) => typeof d === 'string').slice(-50) : [] };
}

export const newTruckId = () => Math.random().toString(36).slice(2, 10);
export function makeTruck(name: string, crew: number): Truck {
  return { id: newTruckId(), name: name.trim().slice(0, 24) || 'משאית', crew: Math.max(1, Math.min(4, crew)), created: Date.now(), save: newSave(), backup: null };
}

export function loadLocal(): Trucks {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return normTrucks(JSON.parse(raw));
    // first run after the update: the old single save becomes truck #1 (a 4-chef truck, so it works solo and online)
    const old = normalize(JSON.parse(localStorage.getItem(OLD_KEY) ?? 'null'));
    const T: Trucks = { trucks: [], deleted: [] };
    if (old && (old.level > 1 || old.day > 1 || old.totals.served > 0)) T.trucks.push({ ...makeTruck('המשאית הראשונה', 4), id: 'first', save: old });
    return T;
  } catch { return { trucks: [], deleted: [] }; }
}
export function writeLocal(T: Trucks) { try { localStorage.setItem(KEY, JSON.stringify(T)); } catch { /* private mode */ } }

/** Which of two saves has more progress (never lose levels when a new device signs in). */
export function better(a: Save, b: Save): Save {
  const key = (s: Save) => [s.level, s.xp, s.day, s.totals.served, s.money];
  const ka = key(a), kb = key(b);
  for (let i = 0; i < ka.length; i++) if (ka[i] !== kb[i]) return ka[i] > kb[i] ? a : b;
  return a;
}

/** Local + cloud truck lists → one: same truck on both sides keeps the save with more progress; deleted stays deleted. */
export function mergeTrucks(a: Trucks, b: Trucks): Trucks {
  const deleted = [...new Set([...a.deleted, ...b.deleted])].slice(-50);
  const out: Truck[] = [];
  for (const t of [...a.trucks, ...b.trucks]) {
    if (deleted.includes(t.id)) continue;
    const i = out.findIndex((o) => o.id === t.id);
    if (i < 0) { out.push(t); continue; }
    const o = out[i], best = better(o.save, t.save) === o.save ? o : t;
    out[i] = { ...best, backup: best.backup ?? null };
  }
  return { trucks: out.slice(0, MAX_TRUCKS), deleted };
}
