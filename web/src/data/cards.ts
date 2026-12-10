// Level-up cards (user s48, docs/research/07-levels.md): every level from 2 to 20 the truck picks 1 of 3 cards, free.
// A card = what the kitchen can make and how much at once: a new dish (its pans / taps / machine come with it, and a
// gift carton of what's new waits at the back door) or kitchen equipment (a basket, a heat-lamp well, grill spots).
// Money on the tablet stays for speed, storage, the customers' comfort, the crew and tools. The cards not picked go
// back into the pool. Everything about a card is here (names / one-liners in HE.cards).
import { MENU_BY_ID, PITA_ON, type Owns, type Supply } from './menu';
import { ARS, GULLS, SHIFTS, TAKEAWAY, TOILET } from './tuning';

export type CardKind = 'dish' | 'gear' | 'bonus';
export interface Card {
  id: string;
  kind: CardKind;
  level: number; // in the pool from this truck level
  dishes?: string[]; // menu dishes it gives
  ups?: string[]; // equipment (upgrade ids) it gives
  after?: string[]; // cards that must be taken first
  gift?: Supply[]; // a carton of each waits at the back door
  money?: number; // a bonus: this much (× the level)
  pita?: boolean; // the falafel corner's (only while PITA_ON)
}

export const CARDS: Card[] = ([
  { id: 'cheese', kind: 'dish', level: 2, dishes: ['cheese'], gift: ['cheese'] },
  { id: 'orange', kind: 'dish', level: 2, dishes: ['orange'] },
  { id: 'fryer2', kind: 'gear', level: 3, ups: ['fryer2'] },
  { id: 'lemon', kind: 'dish', level: 3, dishes: ['lemon'] },
  { id: 'veggie', kind: 'dish', level: 3, dishes: ['veggie'], ups: ['veggies'], gift: ['lettuce', 'tomato', 'onion', 'mustard'] },
  { id: 'nuggets', kind: 'dish', level: 3, dishes: ['nuggets'], gift: ['nuggets'] },
  { id: 'frytray2', kind: 'gear', level: 4, ups: ['frytray2'] },
  { id: 'vanilla', kind: 'dish', level: 4, dishes: ['vanilla'], ups: ['softserve'], gift: ['cones', 'icemix'] },
  { id: 'grill6', kind: 'gear', level: 5, ups: ['grill6'] },
  { id: 'deluxe', kind: 'dish', level: 5, dishes: ['deluxe'], after: ['veggie', 'cheese'] },
  { id: 'double', kind: 'dish', level: 6, dishes: ['double'], after: ['cheese'] },
  { id: 'chocolate', kind: 'dish', level: 6, dishes: ['chocolate'], after: ['vanilla'] },
  { id: 'rings', kind: 'dish', level: 7, dishes: ['rings'], gift: ['rings'] },
  { id: 'bacon', kind: 'dish', level: 8, dishes: ['bacon'], after: ['cheese'], gift: ['bacon'] },
  { id: 'shake', kind: 'dish', level: 9, dishes: ['shake'], after: ['vanilla'] },
  // the falafel corner (hidden for now, user s47): the truck grows when it comes
  { id: 'falafel', kind: 'dish', level: 10, dishes: ['falafel'], ups: ['falafel'], gift: ['pitas', 'falafelmix', 'hummus', 'salad', 'tahini'], pita: true },
  { id: 'falafelHot', kind: 'dish', level: 12, dishes: ['falafelHot'], after: ['falafel'], gift: ['schug'], pita: true },
  { id: 'falafelAmba', kind: 'dish', level: 13, dishes: ['falafelAmba'], after: ['falafel'], gift: ['amba'], pita: true },
  { id: 'sabich', kind: 'dish', level: 16, dishes: ['sabich'], after: ['falafel'], gift: ['eggplant', 'eggs'], pita: true },
  { id: 'shawarma', kind: 'dish', level: 18, dishes: ['shawarma'], ups: ['spit'], after: ['falafel'], gift: ['shawarma'], pita: true },
  { id: 'shawarmaHot', kind: 'dish', level: 19, dishes: ['shawarmaHot'], after: ['shawarma'], pita: true },
] as Card[]).filter((c) => PITA_ON || !c.pita);
/** When the pool has fewer than 3 cards: these fill the choice (money, a free carton of the basics, cigarettes). */
export const BONUS: Card[] = [
  { id: 'cash', kind: 'bonus', level: 1, money: 25 },
  { id: 'stock', kind: 'bonus', level: 1, gift: ['patties', 'buns'] },
  { id: 'smokes', kind: 'bonus', level: 1, gift: ['cigs'] },
];
export const CARD_BY_ID: Record<string, Card> = Object.fromEntries([...CARDS, ...BONUS].map((c) => [c.id, c]));
/** A bonus card's money at this level. */
export const bonusMoney = (c: Card, level: number) => (c.money ?? 0) * (4 + level);

/** The truck already has everything this card gives. */
export const cardOwned = (c: Card, o: Owns) => c.kind !== 'bonus' && (c.dishes ?? []).every((d) => (o.dishes ?? []).includes(d)) && (c.ups ?? []).every((u) => o.upgrades.includes(u));
/** The cards a truck can be offered at this level: not owned yet, the ones it needs first taken. */
export const cardPool = (o: Owns, level: number) => CARDS.filter((c) => c.level <= level && !cardOwned(c, o) && (c.after ?? []).every((a) => cardOwned(CARD_BY_ID[a], o)));

/** Three cards for a level-up: when the pool allows, at least one new dish and one piece of equipment, the third any;
 *  bonus cards fill up when the pool has fewer than 3. `rnd` = Math.random (tests pass their own). */
export function drawCards(o: Owns, level: number, rnd: () => number = Math.random): string[] {
  const pool = cardPool(o, level), out: Card[] = [];
  const pick = (from: Card[]) => { const left = from.filter((c) => !out.includes(c)); if (left.length) out.push(left[Math.floor(rnd() * left.length)]); };
  pick(pool.filter((c) => c.kind === 'dish'));
  pick(pool.filter((c) => c.kind === 'gear'));
  while (out.length < 3 && pool.some((c) => !out.includes(c))) pick(pool);
  for (const b of BONUS) if (out.length < 3) out.push(b);
  // shuffled, so the dish isn't always first
  for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; }
  return out.map((c) => c.id);
}

/** What comes by itself with a level (no card, nothing to buy): shown under the cards, so the crew knows. */
export type AutoKey = 'gulls' | 'morning' | 'allday' | 'takeaway' | 'toilet' | 'ars' | 'ars2' | 'ars3' | 'courier';
export function autoUnlocks(level: number): AutoKey[] {
  const out: AutoKey[] = [];
  if (level === GULLS.level) out.push('gulls');
  if (level === SHIFTS.morning.level) out.push('morning');
  if (level === SHIFTS.allday.level) out.push('allday');
  if (level === TAKEAWAY.level) out.push('takeaway');
  if (level === TOILET.level) out.push('toilet');
  if (level === TAKEAWAY.courierLevel) out.push('courier');
  ARS.perShift.forEach(([lv], i) => { if (lv === level) out.push((['ars', 'ars2', 'ars3'] as const)[i]); });
  return out;
}
/** The dish a card shows (its first), for its picture. */
export const cardDish = (c: Card) => (c.dishes?.length ? MENU_BY_ID[c.dishes[0]] : undefined);
