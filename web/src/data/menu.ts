// Menu, ingredients and supplies. EVERYTHING here is a best guess from the research (docs/research/01-…)
// and is meant to be swapped quickly once the user sends screenshots of the original truck: names, recipes,
// prices, unlock levels. Keys are stable; Hebrew names are what the player sees.
import { HE } from './strings';

/** Burger layers (between the buns). Any build order counts (sim `sameLayers`); the last one in comes off first. */
export type Layer = 'patty' | 'cheese' | 'lettuce' | 'tomato' | 'onion' | 'pickles' | 'ketchup' | 'mustard' | 'bacon'
  | 'hummus' | 'falafel' | 'salad' | 'tahini' | 'amba' | 'schug' // the falafel corner (pita fillings)
  | 'eggplant' | 'egg' | 'shawarma'; // sabich (fried eggplant, hard-boiled egg) and shawarma (shaved off the spit)

export const LAYERS: Record<Layer, { he: string; color: string; supply: Supply | null }> = {
  patty: { he: 'קציצה', color: '#6b3b1f', supply: null }, // comes from the grill (supply = patties, used at the fridge)
  bacon: { he: 'בייקון', color: '#c0503a', supply: null }, // from the grill too
  cheese: { he: 'גבינה', color: '#ffc531', supply: 'cheese' },
  lettuce: { he: 'חסה', color: '#5fbf3a', supply: 'lettuce' },
  tomato: { he: 'עגבנייה', color: '#e8412c', supply: 'tomato' },
  onion: { he: 'בצל', color: '#e9d7f0', supply: 'onion' },
  pickles: { he: 'חמוצים', color: '#7a9a2e', supply: 'pickles' },
  ketchup: { he: 'קטשופ', color: '#d3201b', supply: 'ketchup' },
  mustard: { he: 'חרדל', color: '#f2c200', supply: 'mustard' },
  hummus: { he: 'חומוס', color: '#d9b98a', supply: 'hummus' },
  falafel: { he: 'פלאפל', color: '#8a5a24', supply: null }, // fried balls from the falafel fryer (State.fballs)
  salad: { he: 'סלט', color: '#4fa83a', supply: 'salad' },
  tahini: { he: 'טחינה', color: '#efe4c8', supply: 'tahini' },
  amba: { he: 'עמבה', color: '#f0a21c', supply: 'amba' },
  schug: { he: 'סחוג', color: '#3f8f2a', supply: 'schug' },
  eggplant: { he: 'חציל', color: '#5a2d5c', supply: 'eggplant' },
  egg: { he: 'ביצה', color: '#f6d24a', supply: 'eggs' },
  shawarma: { he: 'שווארמה', color: '#a0582a', supply: null }, // shaved off the spit (State.shaw)
};
/** Sauces / spreads: taken off a burger / pita they're gone (no stock back); every other layer goes back to its pan. */
export const SAUCES: Layer[] = ['ketchup', 'mustard', 'hummus', 'tahini', 'amba', 'schug'];
/** Sauces in squeeze bottles (user s41): the bottle is lifted from its pan, squeezed on (one portion of stock a squeeze)
 *  and put back. Every other topping is taken by hand from its pan, one portion at a time. */
export const BOTTLED: Layer[] = ['ketchup', 'mustard', 'tahini', 'amba', 'schug'];
export const isBottled = (l: Layer) => BOTTLED.includes(l);
/** Pita fillings, in the falafel corner's pans (left → right as the cook faces them). */
export const PITA_LAYERS: Layer[] = ['hummus', 'falafel', 'shawarma', 'eggplant', 'egg', 'salad', 'tahini', 'amba', 'schug'];
/** The falafel corner opens at this level. */
export const FALAFEL_LEVEL = 8;
/** Sabich's pans (eggplant, egg) and the shawarma spit open at these levels. */
export const SABICH_LEVEL = 16;
export const SHAWARMA_LEVEL = 18;
/** The level a pita filling's pan opens at. */
export const panLevel = (l: Layer) => (l === 'shawarma' ? SHAWARMA_LEVEL : l === 'eggplant' || l === 'egg' ? SABICH_LEVEL : FALAFEL_LEVEL);

export type MenuKind = 'burger' | 'fries' | 'drink' | 'icecream' | 'pita' | 'shake';
/** What a fryer basket fries (user s48: nuggets and onion rings came with the level cards): the same baskets, the same
 *  wells under the heat lamp, the same paper boxes. */
export type FryKind = 'fries' | 'nuggets' | 'rings';
export type Flavor = 'cola' | 'orange' | 'lemon' | 'vanilla' | 'chocolate';

export interface MenuItem {
  id: string;
  kind: MenuKind;
  he: string;
  icon: string;
  price: number;
  level: number; // unlocks at this truck level
  needs?: string; // and only once this equipment (upgrade) is bought on the tablet
  layers?: Layer[]; // burgers: bottom → top, between the buns; pitas: into the pita, in this order
  flavor?: Flavor; // drinks / ice cream / milkshake
  fry?: FryKind; // a fried side (kind 'fries'): what's in the box (absent = fries)
}

export const MENU: MenuItem[] = [
  { id: 'classic', kind: 'burger', he: 'המבורגר קלאסי', icon: '🍔', price: 6, level: 1, layers: ['patty', 'ketchup', 'pickles'] },
  { id: 'fries', kind: 'fries', he: "צ'יפס", icon: '🍟', price: 3, level: 1 },
  { id: 'cola', kind: 'drink', he: 'קולה', icon: '🥤', price: 2, level: 1, flavor: 'cola' },
  { id: 'cheese', kind: 'burger', he: "צ'יזבורגר", icon: '🍔', price: 7, level: 2, layers: ['patty', 'cheese', 'ketchup', 'pickles'] },
  { id: 'orange', kind: 'drink', he: 'תפוזים', icon: '🥤', price: 2, level: 3, flavor: 'orange' },
  { id: 'veggie', kind: 'burger', he: 'המבורגר ירקות', icon: '🍔', price: 8, level: 4, needs: 'veggies', layers: ['patty', 'lettuce', 'tomato', 'onion', 'mustard'] },
  { id: 'vanilla', kind: 'icecream', he: 'גלידת וניל', icon: '🍦', price: 3, level: 5, needs: 'softserve', flavor: 'vanilla' },
  { id: 'lemon', kind: 'drink', he: 'סודה', icon: '🥤', price: 2, level: 6, flavor: 'lemon' },
  { id: 'deluxe', kind: 'burger', he: 'דלוקס', icon: '🍔', price: 10, level: 7, needs: 'veggies', layers: ['patty', 'cheese', 'lettuce', 'tomato', 'onion', 'ketchup', 'mustard'] },
  { id: 'falafel', kind: 'pita', he: 'פלאפל בפיתה', icon: '🧆', price: 7, level: 8, needs: 'falafel', layers: ['hummus', 'falafel', 'salad', 'tahini'] },
  { id: 'chocolate', kind: 'icecream', he: 'גלידת שוקולד', icon: '🍦', price: 3, level: 9, needs: 'softserve', flavor: 'chocolate' },
  { id: 'falafelHot', kind: 'pita', he: 'פלאפל חריף', icon: '🧆', price: 8, level: 10, needs: 'falafel', layers: ['hummus', 'falafel', 'salad', 'tahini', 'schug'] },
  { id: 'double', kind: 'burger', he: "דאבל צ'יז", icon: '🍔', price: 12, level: 11, layers: ['patty', 'cheese', 'patty', 'cheese', 'ketchup', 'pickles'] },
  { id: 'falafelAmba', kind: 'pita', he: 'פלאפל עמבה', icon: '🧆', price: 9, level: 13, needs: 'falafel', layers: ['hummus', 'falafel', 'salad', 'amba', 'tahini'] },
  { id: 'bacon', kind: 'burger', he: 'בייקון בורגר', icon: '🍔', price: 11, level: 14, layers: ['patty', 'bacon', 'cheese', 'ketchup', 'mustard'] },
  { id: 'sabich', kind: 'pita', he: 'סביח', icon: '🍆', price: 12, level: 16, needs: 'falafel', layers: ['hummus', 'eggplant', 'egg', 'salad', 'tahini', 'amba'] },
  { id: 'shawarma', kind: 'pita', he: 'שווארמה בפיתה', icon: '🥙', price: 14, level: 18, needs: 'spit', layers: ['hummus', 'shawarma', 'salad', 'tahini'] },
  { id: 'shawarmaHot', kind: 'pita', he: 'שווארמה חריפה', icon: '🥙', price: 15, level: 19, needs: 'spit', layers: ['hummus', 'shawarma', 'salad', 'amba', 'schug'] },
  // user s48: new sides that come with the level cards
  { id: 'nuggets', kind: 'fries', he: 'נאגטס', icon: '🍗', price: 5, level: 3, fry: 'nuggets' },
  { id: 'rings', kind: 'fries', he: 'טבעות בצל', icon: '🧅', price: 4, level: 7, fry: 'rings' },
  { id: 'shake', kind: 'shake', he: 'מילקשייק', icon: '🥤', price: 5, level: 9, needs: 'softserve', flavor: 'vanilla' },
];
/** A fried side's things: its frozen bag (supply), its dish, the boxes a basket gives, cook / burn seconds (tuning). */
export const FRY_KINDS: FryKind[] = ['fries', 'nuggets', 'rings'];
export const FRY_SUPPLY: Record<FryKind, Supply> = { fries: 'fries', nuggets: 'nuggets', rings: 'rings' };
export const fryOfSupply = (s: Supply | string): FryKind | null => (FRY_KINDS as string[]).includes(s) ? s as FryKind : null;
/** The fried side a menu dish is (null = not one). */
export const fryOf = (m: MenuItem | undefined): FryKind | null => (m?.kind === 'fries' ? m.fry ?? 'fries' : null);
export const MENU_BY_ID = Object.fromEntries(MENU.map((m) => [m.id, m])) as Record<string, MenuItem>;
/** The falafel corner: pitas, sabich, shawarma (user s47: "keep it, just don't show it for now"). Off = nothing of it is
 *  offered anywhere (tablet, menu tab, stock, level screens, the admin panel); a truck that bought it keeps it parked
 *  (`Save.parked`) until it's back. The truck has the corner's extra 1.3 m only while the corner is owned, so it grows
 *  when the corner comes (later: a level reward, docs/research/07-levels.md). The code stays; the tests keep it working. */
export const PITA_ON = false;
/** An upgrade that belongs to the falafel corner (the corner, the spit, their speed tiers). */
export const pitaUp = (id: string) => id === 'falafel' || id === 'spit' || /^fast_(falafel|spit)\d$/.test(id);
/** A dish shown anywhere in the game (the falafel corner's only while it's on). */
export const shownDish = (m: MenuItem) => PITA_ON || m.kind !== 'pita';

export const FLAVORS: Record<Flavor, { he: string; color: string }> = {
  cola: { he: 'קולה', color: '#3a1d0e' },
  orange: { he: 'תפוזים', color: '#ff8a1c' },
  lemon: { he: 'סודה', color: '#dff1f7' }, // (user s42: cola, orange, soda; the id stays for old saves)
  vanilla: { he: 'וניל', color: '#fff4d6' },
  chocolate: { he: 'שוקולד', color: '#6b3a1e' },
};

/** Stock kept in the truck. Every bin / machine draws from one of these. */
export type Supply = 'buns' | 'patties' | 'bacon' | 'cheese' | 'lettuce' | 'tomato' | 'onion' | 'pickles' | 'ketchup' | 'mustard'
  | 'paper' | 'fries' | 'fryboxes' | 'cups' | 'syrup' | 'cones' | 'icemix' | 'cigs'
  | 'pitas' | 'falafelmix' | 'hummus' | 'salad' | 'tahini' | 'amba' | 'schug'
  | 'eggplant' | 'eggs' | 'shawarma' | 'bags'
  | 'nuggets' | 'rings'; // (user s48) frozen bags for the fryer

/** One supply box bought on the tablet: qty units for price. `level` = shows from this level; `needs` = only once
 *  that equipment (upgrade) is bought (nowhere to keep / use it before). */
/** start = what a new truck has (user s41: no product at all, only one carton of frozen patties in the fridge, Save.starter;
 *  the crew's cigarettes are not kitchen stock). */
export const SUPPLIES: Record<Supply, { he: string; icon: string; qty: number; price: number; start: number; level: number; needs?: string }> = {
  buns: { he: 'לחמניות', icon: '🍞', qty: 12, price: 6, start: 0, level: 1 },
  patties: { he: 'קציצות', icon: '🥩', qty: 12, price: 12, start: 0, level: 1 },
  ketchup: { he: 'קטשופ', icon: '🍅', qty: 30, price: 2, start: 0, level: 1 },
  pickles: { he: 'חמוצים', icon: '🥒', qty: 30, price: 2, start: 0, level: 1 },
  paper: { he: 'נייר עטיפה', icon: '📜', qty: 30, price: 2, start: 0, level: 1 },
  fries: { he: "צ'יפס קפוא (שקיות)", icon: '🥔', qty: 8, price: 6, start: 0, level: 1 },
  fryboxes: { he: "קופסאות צ'יפס", icon: '📦', qty: 30, price: 2, start: 0, level: 1 },
  cups: { he: 'כוסות', icon: '🥤', qty: 30, price: 2, start: 0, level: 1 },
  syrup: { he: 'סירופ', icon: '🧃', qty: 40, price: 6, start: 0, level: 1 },
  cheese: { he: 'גבינה', icon: '🧀', qty: 20, price: 5, start: 0, level: 2 },
  lettuce: { he: 'חסה', icon: '🥬', qty: 20, price: 3, start: 0, level: 4, needs: 'veggies' },
  tomato: { he: 'עגבניות', icon: '🍅', qty: 20, price: 3, start: 0, level: 4, needs: 'veggies' },
  onion: { he: 'בצל', icon: '🧅', qty: 20, price: 2, start: 0, level: 4, needs: 'veggies' },
  mustard: { he: 'חרדל', icon: '🟡', qty: 30, price: 2, start: 0, level: 4 },
  cones: { he: 'גביעים', icon: '🍦', qty: 20, price: 3, start: 0, level: 5, needs: 'softserve' },
  icemix: { he: 'תערובת גלידה', icon: '🥛', qty: 20, price: 6, start: 0, level: 5, needs: 'softserve' },
  pitas: { he: 'פיתות', icon: '🫓', qty: 12, price: 5, start: 0, level: 8, needs: 'falafel' },
  falafelmix: { he: 'עיסת פלאפל', icon: '🧆', qty: 8, price: 8, start: 0, level: 8, needs: 'falafel' }, // 1 = one batch in the falafel fryer
  hummus: { he: 'חומוס', icon: '🥣', qty: 20, price: 4, start: 0, level: 8, needs: 'falafel' },
  salad: { he: 'סלט ירקות', icon: '🥗', qty: 20, price: 3, start: 0, level: 8, needs: 'falafel' },
  tahini: { he: 'טחינה', icon: '🥛', qty: 30, price: 3, start: 0, level: 8, needs: 'falafel' },
  schug: { he: 'סחוג', icon: '🌶️', qty: 30, price: 2, start: 0, level: 10, needs: 'falafel' },
  amba: { he: 'עמבה', icon: '🥭', qty: 30, price: 3, start: 0, level: 13, needs: 'falafel' },
  bacon: { he: 'בייקון', icon: '🥓', qty: 12, price: 10, start: 0, level: 14 },
  eggplant: { he: 'חציל מטוגן', icon: '🍆', qty: 20, price: 5, start: 0, level: 16, needs: 'falafel' },
  eggs: { he: 'ביצים קשות', icon: '🥚', qty: 20, price: 4, start: 0, level: 16, needs: 'falafel' },
  shawarma: { he: 'גוש שווארמה', icon: '🍖', qty: 2, price: 20, start: 0, level: 18, needs: 'spit' }, // 1 = a whole cone on the spit
  bags: { he: 'שקיות טייק אווי', icon: '🛍️', qty: 20, price: 3, start: 0, level: 4 },
  nuggets: { he: 'נאגטס קפוא (שקיות)', icon: '🍗', qty: 8, price: 10, start: 0, level: 3 },
  rings: { he: 'טבעות בצל קפואות (שקיות)', icon: '🧅', qty: 8, price: 8, start: 0, level: 7 },
  cigs: { he: 'סיגריות', icon: '🚬', qty: 20, price: 8, start: 20, level: 1 }, // for the crew: kept in the lockers, not the kitchen
};
export const SUPPLY_KEYS = Object.keys(SUPPLIES) as Supply[];
/** What the truck has (user s48: the level cards): its dishes, its equipment, its level. A Save is one. */
export interface Owns { level: number; upgrades: string[]; dishes?: string[] }
/** The dishes a truck had before the level cards (old saves): everything its level had opened. */
export const dishesByLevel = (level: number, ups: string[]) => MENU.filter((m) => m.level <= level && !CARD_ONLY.includes(m.id) && (!m.needs || ups.includes(m.needs))).map((m) => m.id);
/** Dishes that only ever came with a level card (an old save doesn't get them by its level). */
export const CARD_ONLY = ['nuggets', 'rings', 'shake'];
/** The dishes a new truck starts with. */
export const START_DISHES = ['classic', 'fries', 'cola'];
/** A dish this truck has (from a level card, or a starter) and can make (its machine is in the truck). */
export const dishOpen = (m: MenuItem, o: Owns) => (o.dishes ?? dishesByLevel(o.level, o.upgrades)).includes(m.id) && (!m.needs || o.upgrades.includes(m.needs)); // (the falafel corner's need its upgrade: parked while it's hidden)
/** Supplies that belong to no dish: bought from their level (the takeaway bags, the crew's cigarettes). */
const LOOSE_SUPPLIES: Supply[] = ['bags', 'cigs'];
const usedCache = new Map<string, Set<Supply>>();
/** The supplies the truck's dishes use (what the stock / the pans / the taps follow). */
export function suppliesUsed(o: Owns): Set<Supply> {
  const key = `${(o.dishes ?? []).join()}|${o.dishes ? '' : o.level}|${o.upgrades.join()}`;
  let set = usedCache.get(key);
  if (!set) {
    set = new Set(MENU.filter((m) => dishOpen(m, o)).flatMap(suppliesOf));
    if (usedCache.size > 50) usedCache.clear();
    usedCache.set(key, set);
  }
  return set;
}
/** A supply that can be bought now: a dish of the truck uses it (bags / cigarettes: from their level). */
export const supplyOpen = (s: Supply, o: Owns) => (LOOSE_SUPPLIES.includes(s) ? SUPPLIES[s].level <= o.level : suppliesUsed(o).has(s));
/** The supplies a dish uses (for the low-stock warnings: only what the shift's menu needs). */
export function suppliesOf(m: MenuItem): Supply[] {
  const layer = (l: Layer): Supply | null => (l === 'patty' ? 'patties' : l === 'bacon' ? 'bacon' : l === 'falafel' ? 'falafelmix' : l === 'shawarma' ? 'shawarma' : LAYERS[l].supply);
  switch (m.kind) {
    case 'burger': return ['buns', 'paper', ...m.layers!.map(layer).filter((x): x is Supply => !!x)];
    case 'pita': return ['pitas', 'paper', ...m.layers!.map(layer).filter((x): x is Supply => !!x)];
    case 'fries': return [FRY_SUPPLY[m.fry ?? 'fries'], 'fryboxes'];
    case 'drink': return ['cups', 'syrup'];
    case 'icecream': return ['cones', 'icemix'];
    case 'shake': return ['cups', 'icemix'];
  }
}
/** A main dish: a burger or a falafel pita (the menu keeps at least one). */
export const isMainDish = (id: string) => MENU_BY_ID[id]?.kind === 'burger' || MENU_BY_ID[id]?.kind === 'pita';

/** Supplies by what they're for (user s34: a long list of everything at once is hard to read): the tablet's stock tab
 *  and the admin panel show them in these groups. Every supply is in exactly one (a test checks). */
export const SUPPLY_GROUPS: { id: string; he: string; icon: Supply; items: Supply[] }[] = ([
  { id: 'burger', he: 'המבורגר', icon: 'patties', items: ['buns', 'patties', 'bacon', 'cheese'] },
  { id: 'veg', he: 'ירקות ורטבים', icon: 'tomato', items: ['lettuce', 'tomato', 'onion', 'pickles', 'ketchup', 'mustard'] },
  { id: 'sides', he: 'טיגון, שתייה וגלידה', icon: 'fries', items: ['fries', 'nuggets', 'rings', 'fryboxes', 'cups', 'syrup', 'cones', 'icemix'] },
  { id: 'pita', he: 'פלאפל, סביח ושווארמה', icon: 'falafelmix', items: ['pitas', 'falafelmix', 'hummus', 'salad', 'tahini', 'schug', 'amba', 'eggplant', 'eggs', 'shawarma'] },
  { id: 'pack', he: 'אריזות וצוות', icon: 'paper', items: ['paper', 'bags', 'cigs'] },
] as { id: string; he: string; icon: Supply; items: Supply[] }[]).filter((g) => PITA_ON || g.id !== 'pita');

/** Frozen supplies: delivered in a frozen box that thaws if left at the back door. */
export const FROZEN: Supply[] = ['patties', 'bacon', 'fries', 'icemix', 'shawarma', 'nuggets', 'rings'];
/** The kitchen's containers (user s39: nothing goes into a machine by itself): what feeds a machine sits in a tray /
 *  crate on the counter (its home station `KIT_HOME`). Pick it up, look at the machine, left click = one unit in.
 *  What the container holds is the truck's stock of that supply. */
export type KitSupply = 'patties' | 'bacon' | 'fries' | 'falafelmix' | 'shawarma' | 'nuggets' | 'rings';
export const KIT: KitSupply[] = ['patties', 'bacon', 'fries', 'falafelmix', 'shawarma', 'nuggets', 'rings'];
export const KIT_HOME: Record<KitSupply, string> = { patties: 'fridge', bacon: 'kit_bacon', fries: 'kit_fries', falafelmix: 'kit_falafelmix', shawarma: 'kit_shawarma', nuggets: 'kit_nuggets', rings: 'kit_rings' };
export const isKit = (s: string): s is KitSupply => (KIT as string[]).includes(s);
/** Supplies that are not kitchen stock (no low-stock warning). */
export const CREW_SUPPLIES: Supply[] = ['cigs'];

/** Storage: every kitchen supply is kept cold, frozen or dry. The truck itself holds `TRUCK_BOXES` boxes of each;
 *  the storage units (upgrades, inside the shed behind the truck) add room for more boxes of their kinds. */
export type Store = 'cold' | 'frozen' | 'dry';
export const STORE_OF: Record<Supply, Store | null> = {
  patties: 'frozen', bacon: 'frozen', fries: 'frozen', icemix: 'frozen', nuggets: 'frozen', rings: 'frozen',
  cheese: 'cold', lettuce: 'cold', tomato: 'cold', onion: 'cold', pickles: 'cold', ketchup: 'cold', mustard: 'cold',
  hummus: 'cold', salad: 'cold', tahini: 'cold', amba: 'cold', schug: 'cold', falafelmix: 'cold',
  eggplant: 'cold', eggs: 'cold', shawarma: 'frozen', bags: 'dry',
  buns: 'dry', paper: 'dry', fryboxes: 'dry', cups: 'dry', syrup: 'dry', cones: 'dry', pitas: 'dry',
  cigs: null, // the crew's, kept in the lockers: no limit
};
export const TRUCK_BOXES = 2;
/** Outside storage units: upgrade id → the kinds it stores and how many more boxes of each supply it fits. */
export const OUTSIDE: Record<string, { stores: Store[]; boxes: number }> = {
  xshelf: { stores: ['dry'], boxes: 2 },
  xfridge: { stores: ['cold'], boxes: 2 },
  xfreezer: { stores: ['frozen'], boxes: 2 },
  xcontainer: { stores: ['cold', 'frozen', 'dry'], boxes: 3 },
};
/** How many units of `s` fit (truck + the outside units owned). */
export function stockCap(s: Supply, upgrades: string[]): number {
  const st = STORE_OF[s];
  if (!st) return Infinity;
  let boxes = TRUCK_BOXES;
  for (const u of upgrades) if (OUTSIDE[u]?.stores.includes(st)) boxes += OUTSIDE[u].boxes;
  return boxes * SUPPLIES[s].qty;
}

/** Upgrades bought on the tablet (best guess; the original has upgrades unlocked by level). */
export interface Upgrade { id: string; he: string; desc: string; price: number; level: number; needs?: string /* bought after this one */; speed?: SpeedArea; tier?: number; card?: boolean /* (user s48) comes with a level card, not sold on the tablet */ }
/** Prep-time areas (user s42): every machine's times are set in tuning; speed tiers bought on the tablet shorten them. */
export type SpeedArea = 'grill' | 'fryer' | 'drinks' | 'softserve' | 'falafel' | 'spit';
/** Time × this with 1 / 2 / 3 tiers of an area. The last one is the floor: nothing ever gets faster than that. */
export const SPEED_TIERS = [0.85, 0.72, 0.62];
/** The speed lines: name, the equipment it needs, the level and price of each tier (the grill's first tier keeps the
 *  old 'fastgrill' id, so old saves keep it). */
type SpeedLine = { area: SpeedArea; he: string; levels: [number, number, number]; prices: [number, number, number]; needs?: string; ids?: string[] };
export const SPEED_LINES: SpeedLine[] = ([
  { area: 'grill', he: 'גריל', levels: [3, 7, 12], prices: [140, 300, 540], ids: ['fastgrill', 'fast_grill2', 'fast_grill3'] },
  { area: 'fryer', he: 'טגנון', levels: [3, 7, 12], prices: [120, 280, 520] },
  { area: 'drinks', he: 'מכונת שתייה', levels: [4, 8, 13], prices: [100, 240, 460] },
  { area: 'softserve', he: 'מכונת גלידה', levels: [6, 10, 15], prices: [120, 260, 480], needs: 'softserve' },
  { area: 'falafel', he: 'סיר פלאפל', levels: [9, 13, 17], prices: [150, 320, 560], needs: 'falafel' },
  { area: 'spit', he: 'שיפוד שווארמה', levels: [18, 19, 20], prices: [200, 380, 600], needs: 'spit' },
] as SpeedLine[]).filter((l) => PITA_ON || !pitaUp(l.needs ?? ''));
export const speedId = (area: SpeedArea, tier: number) => SPEED_LINES.find((l) => l.area === area)?.ids?.[tier - 1] ?? `fast_${area}${tier}`;
export const UPGRADES: Upgrade[] = [
  // equipment (user s39: nothing locked stands in the truck; once the level allows it, it's bought here and appears)
  // (user s48) the kitchen's equipment comes with the level cards (data/cards.ts): kept here for its name / picture
  { id: 'softserve', he: 'מכונת גלידה', desc: 'מכונת סופט עם גביעים ליד הדלפק', price: 180, level: 5, card: true },
  { id: 'falafel', he: 'פינת פלאפל', desc: 'טגנון פלאפל עגול, קרש פיתות ומגשי מילוי בקצה המשאית. מנות פיתה בתפריט', price: 400, level: 8, card: true },
  { id: 'spit', he: 'שיפוד שווארמה', desc: 'שיפוד אנכי בפינת הפלאפל: טוענים גוש קפוא, צולים, פורסים למגש. שווארמה בפיתה בתפריט', price: 450, level: 18, needs: 'falafel', card: true },
  { id: 'grill6', he: 'גריל רחב', desc: '8 מקומות על הגריל במקום 6', price: 150, level: 3, card: true },
  { id: 'veggies', he: 'מגשי ירקות', desc: 'עוד מגשים במעמד התוספות. המוצר הראשון שנכנס למגש קובע את השלט שלו', price: 150, level: 4, card: true },
  { id: 'fryer2', he: 'סל טיגון שני', desc: 'שני סלים בטגנון', price: 120, level: 4, card: true },
  { id: 'frytray2', he: 'מגש חימום נוסף', desc: 'עוד מגש מתחת למנורת החימום: עוד סל מוכן בלי לחכות', price: 130, level: 5, card: true },
  { id: 'patience', he: 'רמקול מוזיקה', desc: 'לקוחות סבלניים יותר ב-20%', price: 200, level: 10 },
  { id: 'tipjar', he: 'צנצנת טיפים', desc: 'טיפים גדולים יותר ב-25%', price: 220, level: 12 },
  { id: 'rifle', he: 'רובה צלפים', desc: 'נגד השחפים: תלוי ליד הדלת האחורית. קליק ימני לכוונת, שמאלי לירות', price: 140, level: 3 },
  { id: 'toilets', he: 'מבנה שירותים', desc: 'שירותים ללקוחות ליד המשאית: 3 תאים ו-3 כיורים. לקוחות סבלניים יותר ב-10% ולא עושים על הגלגל. מישהו יצטרך לנקות', price: 220, level: 4 },
  { id: 'crew', he: 'קרוואן צוות', desc: 'קרוואן לצוות ליד המשאית: הלוקרים עוברים אליו, ספה, טלוויזיה עם מצלמות, מכונת קפה (מהירות לזמן קצר), רדיו. ומותר לעשן בפנים', price: 350, level: 5 },
  { id: 'fastdelivery', he: 'משלוח אקספרס', desc: 'הארגזים מגיעים פי 2 מהר', price: 180, level: 7 },
  // storage: a shed in the yard behind the truck holds more stock (boxes can be unpacked straight into its units)
  { id: 'xshelf', he: 'מחסן', desc: 'מחסן בחצר עם מדף: עוד 2 ארגזים מכל מוצר יבש (לחמניות, כוסות, נייר…)', price: 160, level: 3 },
  { id: 'xfridge', he: 'מקרר במחסן', desc: 'עוד 2 ארגזים מכל מוצר קר: גבינה, ירקות, רטבים…', price: 220, level: 5, needs: 'xshelf' },
  { id: 'xfreezer', he: 'מקפיא במחסן', desc: "עוד 2 ארגזים מכל מוצר קפוא: קציצות, צ'יפס, גלידה…", price: 260, level: 6, needs: 'xshelf' },
  // speed tiers (user s42): one line per area, each tier after the one before (the tablet shows a line as one card)
  ...SPEED_LINES.flatMap((l) => [1, 2, 3].map((t) => ({ id: speedId(l.area, t), he: `${l.he}: מהירות ${t}`, desc: `זמני ההכנה ב${l.he}: ${Math.round(SPEED_TIERS[t - 1] * 100)}% מהזמן הרגיל`, price: l.prices[t - 1], level: l.levels[t - 1], needs: t > 1 ? speedId(l.area, t - 1) : l.needs, speed: l.area, tier: t }))),
  { id: 'xcontainer', he: 'הרחבת המחסן', desc: 'המחסן גדל: מדף, מקרר ומקפיא נוספים. עוד 3 ארגזים מכל מוצר', price: 600, level: 15, needs: 'xshelf' },
].filter((u) => PITA_ON || !pitaUp(u.id));

// ------------------------------------------------------------------ order changes (user s46: "both: changing a dish
// and adding to it; it's a food truck, it should all be very logical")
/** One change to a dish: without an ingredient (every one of it), or one more of it (an extra of something already in
 *  it, or an add-on). Drinks: without ice. */
export type ModL = Layer | 'ice';
export interface Mod { l: ModL; add: boolean }
/** A line of an order: a menu id, or a menu id with its changes after a colon (`cheese:+bacon,-pickles`). Tokens are
 *  sorted, so the same order typed in any order compares equal. */
export const baseId = (line: string) => line.split(':')[0];
/** The menu dish of an order line (its base). */
export const lineMenu = (line: string): MenuItem | undefined => MENU_BY_ID[baseId(line)];
export function modsOf(line: string): Mod[] {
  const i = line.indexOf(':');
  if (i < 0) return [];
  return line.slice(i + 1).split(',').filter(Boolean).map((t) => ({ l: t.slice(1) as ModL, add: t[0] === '+' }));
}
const tok = (m: Mod) => `${m.add ? '+' : '-'}${m.l}`;
/** The canonical order line for a dish with these changes. */
export function lineId(base: string, mods: Mod[]): string {
  const t = [...new Set(mods.map(tok))].sort();
  return t.length ? `${base}:${t.join(',')}` : base;
}
/** The same line, its changes in canonical order (for lines that came from outside). */
export const canonLine = (line: string) => lineId(baseId(line), modsOf(line));
/** Never "without" these: it's the dish itself (a burger without its patty, a falafel without falafel…). */
const CORE: Layer[] = ['patty', 'falafel', 'shawarma', 'eggplant'];
/** What can go on as an add-on / extra. Burgers: toppings off the rack + more meat; pitas: the fillings + the dish's
 *  own main filling again. */
const BURGER_ADDS: Layer[] = ['cheese', 'bacon', 'patty', 'pickles', 'onion', 'tomato', 'lettuce', 'ketchup', 'mustard'];
const PITA_ADDS: Layer[] = ['hummus', 'salad', 'tahini', 'amba', 'schug', 'egg'];
/** An add-on costs extra (veggies and sauces are free). */
export const ADD_PRICE: Partial<Record<Layer, number>> = { patty: 4, bacon: 3, cheese: 1, falafel: 2, shawarma: 4, egg: 1 };
/** The most of one ingredient a changed dish may have. */
export const MOD_MAX_OF = 3;
/** The changes a customer could ask for on this dish: `on` says which ingredients this truck has (pan / machine). */
export function modOptions(m: MenuItem, on: (l: Layer) => boolean): { without: ModL[]; add: Layer[] } {
  if (m.kind === 'drink') return { without: ['ice'], add: [] };
  if (m.kind !== 'burger' && m.kind !== 'pita') return { without: [], add: [] };
  const own = [...new Set(m.layers!)];
  const without = own.filter((l) => !CORE.includes(l));
  const add = m.kind === 'burger' ? BURGER_ADDS.filter((l) => on(l)) : [...own.filter((l) => l === 'falafel' || l === 'shawarma'), ...PITA_ADDS.filter((l) => on(l))];
  return { without, add };
}
/** The ingredients of an order line: the dish's recipe with its changes (without = every one of it out, + = one more). */
export function dishLayers(line: string): Layer[] {
  const m = lineMenu(line);
  if (!m?.layers) return [];
  const mods = modsOf(line);
  const out = m.layers.filter((l) => !mods.some((x) => !x.add && x.l === l));
  for (const x of mods) if (x.add && x.l !== 'ice') out.push(x.l);
  return out;
}
/** What an order line costs: the dish + its add-ons. */
export const linePrice = (line: string) => (lineMenu(line)?.price ?? 0) + modsOf(line).reduce((a, x) => a + (x.add ? ADD_PRICE[x.l as Layer] ?? 0 : 0), 0);
/** Is this a sensible line? (a real dish, each change one it can have, no ingredient twice the other way, ≤ 2 changes) */
export function lineOk(line: string, on: (l: Layer) => boolean = () => true): boolean {
  const m = lineMenu(line), mods = modsOf(line);
  if (!m || mods.length > 2 || canonLine(line) !== line) return false;
  if (!mods.length) return true;
  const o = modOptions(m, on);
  if (mods.some((x) => (x.add ? !o.add.includes(x.l as Layer) : !o.without.includes(x.l)))) return false;
  if (mods.some((x) => mods.some((y) => y !== x && y.l === x.l))) return false;
  if (!m.layers) return true; // a drink without ice
  const ls = dishLayers(line);
  return ls.length > 0 && !ls.some((l) => ls.filter((q) => q === l).length > MOD_MAX_OF);
}
/** The words for one change (HE.mods): without pickles, extra cheese (already in it), add bacon (new), no ice. */
export function modLabel(x: Mod, base?: MenuItem): string {
  const W = HE.mods;
  if (x.l === 'ice') return W.noIce;
  const he = LAYERS[x.l].he;
  if (!x.add) return W.without(he);
  if (x.l === 'patty') return W.morePatty;
  return base?.layers?.includes(x.l) ? W.extra(he) : W.add(he);
}
/** A line's name with its changes: the dish · change · change. */
export const lineName = (line: string) => [lineMenu(line)?.he ?? line, ...modsOf(line).map((x) => modLabel(x, lineMenu(line)))].join(' · ');
