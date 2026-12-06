// Progress save: this browser (localStorage) + the cloud when signed in with Google (src/net/cloud.ts).
import { SUPPLY_KEYS } from '../data/menu';
import { newSave } from '../sim/sim';
import type { Save } from '../sim/types';

const SAVE_KEY = 'cft-save-v1';

/** Fills fields missing in an older / partial save. */
export function normalize(s: Partial<Save> | null | undefined): Save | null {
  if (!s || typeof s.money !== 'number') return null;
  const fresh = newSave();
  const stock = { ...fresh.stock };
  for (const k of SUPPLY_KEYS) if (typeof s.stock?.[k] === 'number') stock[k] = s.stock[k];
  return { ...fresh, ...s, stock, totals: { ...fresh.totals, ...s.totals } } as Save;
}

export function loadLocal(): Save {
  try { return normalize(JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null')) ?? newSave(); }
  catch { return newSave(); }
}
export function writeLocal(s: Save) { try { localStorage.setItem(SAVE_KEY, JSON.stringify(s)); } catch { /* private mode */ } }

/** Which of two saves has more progress (never lose levels when a new device signs in). */
export function better(a: Save, b: Save): Save {
  const key = (s: Save) => [s.level, s.xp, s.day, s.totals.served, s.money];
  const ka = key(a), kb = key(b);
  for (let i = 0; i < ka.length; i++) if (ka[i] !== kb[i]) return ka[i] > kb[i] ? a : b;
  return a;
}
