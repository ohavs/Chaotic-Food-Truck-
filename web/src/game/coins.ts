// The player's own coins ("מטבעות צוות"), earned in staff meals. Personal (this device), not the truck's money.
// Spent later (skins / looks: not decided yet). Each meal is credited once (by its id).
const KEY = 'cft-coins', DONE = 'cft-coins-meals';

export function myCoins(): number { return Math.max(0, Math.floor(+(localStorage.getItem(KEY) ?? 0) || 0)); }

/** Adds a meal's coins once; returns true when it was new. */
export function creditMeal(id: number, n: number): boolean {
  let done: number[] = [];
  try { done = JSON.parse(localStorage.getItem(DONE) ?? '[]'); } catch { done = []; }
  if (done.includes(id)) return false;
  done.push(id);
  localStorage.setItem(DONE, JSON.stringify(done.slice(-30)));
  localStorage.setItem(KEY, String(myCoins() + Math.max(0, Math.floor(n))));
  return true;
}
