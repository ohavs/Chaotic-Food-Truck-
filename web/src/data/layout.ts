import { LAYERS, PITA_LAYERS, type KitSupply, type Layer } from './menu';
/** The product a pan of l holds (what a dish of the truck must use for the pan to be there). */
const panUses = (l: Layer) => (l === 'falafel' ? 'falafelmix' : l === 'shawarma' ? 'shawarma' : l === 'patty' ? 'patties' : l === 'bacon' ? 'bacon' : LAYERS[l].supply ?? undefined);

// Where everything is. Shared by the simulation (interaction points, colliders) and the 3D view (models).
// Frame: truck centred at the origin, +x = east (front of the truck / cab), +z = south = the hatch side, facing the
// promenade and the sea. Metres. The inside floor is y = 0.

/** Truck size: S for 1-2 chefs, L for 3-4 (switched only between shifts). Same stations, same rules, more room. */
export type TruckSize = 'S' | 'L';
interface Dims { half: number; minZ: number; maxZ: number; backFront: number; hatchFront: number }
/** The falafel corner: this many metres at the cab end of the kitchen (the rest is laid out as before). The truck has
 *  them only while the corner is owned (user s47: the truck grows when the corner comes; `CORNER_ON`). */
export const CORNER = 1.3;
export const CORNER_UP = 'falafel';
const DIMS: Record<TruckSize, Dims> = { // half = the kitchen without the corner
  S: { half: 3.6, minZ: -1.3, maxZ: 1.3, backFront: -0.7, hatchFront: 0.8 }, // aisle 1.5 m
  L: { half: 4.9, minZ: -1.65, maxZ: 1.65, backFront: -1.05, hatchFront: 1.15 }, // aisle 2.2 m, 2.6 m longer
};
const BASE_HALF = 3.4; // x positions below are written for a 6.8 m kitchen and spread out to the real length (minus the corner)

export const TRUCK = {
  size: 'S' as TruckSize,
  minX: -3.6, maxX: 3.6, // inside walls
  minZ: -1.3, maxZ: 1.3,
  wall: 0.1,
  height: 2.5,
  counterH: 0.95,
  backFront: -0.7, // front edge of the counters along the back wall
  hatchFront: 0.8, // front edge of the counter under the hatch
  hatch: { x0: -2.6, x1: 0.6, y0: 1.05, y1: 2.05 }, // window in the south wall
  door: { z0: -0.35, z1: 0.55 }, // back door in the west wall
  kx: 1, // x spread factor (this length without the corner / 6.8 m)
  cx: 0, // where design-time x = 0 lands (the corner shifts the rest west)
  corner: { x0: 0, x1: 0 }, // the falafel corner (east end of the kitchen)
};
/** Spreads a design-time x (6.8 m kitchen) to the current truck length (the part west of the falafel corner). */
export const X = (x: number) => TRUCK.cx + x * TRUCK.kx;

export type StationKind =
  | 'register' | 'printer' | 'pass' | 'sign' | 'tablet' | 'trash' | 'extinguisher'
  | 'kit' // the home of a kitchen container (arg = its supply: the patty tray on the fridge, the fries bags…)
  | 'grill' | 'bin'
  | 'paper' | 'pitas' // a pack of wrapping paper (burger trays / the pita board), the pile of pitas
  | 'fryer' | 'frytray' | 'fryboxes' | 'cups' | 'ice' | 'nozzle' | 'cones' | 'softserve' | 'drop' | 'table' | 'mop' | 'locker'
  | 'store' // an outside storage unit (upgrade; arg = its upgrade id)
  | 'kiosk' // the staff-meal order kiosk outside by the hatch (only there during the meal)
  | 'basket' // staff meal: a basket of things to throw at the truck (arg = what: tomato / egg / junk / joint)
  | 'horn' | 'bell' // staff meal: the truck's horn (cab window, from outside) and the order bell on the hatch sill
  | 'push' // staff meal: a spot on a long side of the truck to rock it from (arg = 'n' north / 's' south side)
  | 'rifle' // the sniper rifle's rack (upgrade 'rifle')
  | 'toilet' // an outdoor toilet cabin's door (upgrade 'toilets'; arg = its index)
  | 'gun' | 'launch' // staff meal shooting range: a gun on its table (arg = the gun), the gull launcher's button
  | 'ffryer' | 'pboard' | 'pbin' | 'spit' // falafel corner: round falafel fryer, pita board, filling pans, the shawarma spit
  | 'seat' | 'wheel' // the cab: a seat (arg = its seat number, CAB_SEATS), the steering wheel (horn)
  | 'cab' // an under-counter cabinet's spot (CABS): cartons are put away there (cold ones: frozen / chilled, else dry)
  | 'trays' // (user s50) the stack of empty serving trays beside the pass
  | 'door' // (user s50) an under-counter door (arg = its cab / cold unit id): a click opens / closes it
  | 'dumpster' // (user s50) the big trash bin outside, the kitchen trash's full bag goes in it
  | 'couch' | 'coffee' | 'tv' | 'radio'; // the crew caravan (upgrade 'crew'): a couch seat (arg = seat), the coffee machine, the TV, the radio

export interface Station {
  id: string;
  kind: StationKind;
  x: number; y: number; z: number; // the interaction point (prompt shows here)
  arg?: string; // bin layer, nozzle flavor, slot index…
  needs?: string; // upgrade id that must be owned for this station to exist
  uses?: string; // (user s48) and a dish of the truck uses this product (a pan / a crate for something no dish needs isn't there)
  dish?: string; // and the truck has this dish (a drink's tap)
  inside?: boolean; // default true: only reachable from inside the truck
  crew?: boolean; // only reachable from inside the crew caravan
}

/** cols = columns of spots (user s50: two full rows, so a patty in front never blocks the one behind it: 3 × 2, the
 *  upgrade 'grill6' makes it 4 × 2; set by setLayout, the truck view is rebuilt when it changes). */
export const GRILL = { x: 0, z: 0, w: 1.1, d: 0.5, cols: 3 };
/** Spot stations on the grill: 8 (grill0…7); the first 2 × cols are on (6 / 8 with 'grill6'). */
export const GRILL_SPOTS = 8;
/** Under-counter cold units with glass doors (user s41: what's kept cold lives inside, not on top): the fridge (the
 *  patty / bacon trays on its shelf, a new truck's carton of patties under it), the frozen fries' freezer, the frozen
 *  cones' freezer under the hatch counter. x = middle, w = width, h = door height (from y0 over the floor); side =
 *  the counter it's built into ('back' opens to +z, 'hatch' to −z). */
export interface ColdUnit { x: number; w: number; h: number; y0: number; side: 'back' | 'hatch'; temp: string; shelf?: number; needs?: string }
export const COLD: Record<'fridge' | 'freezer' | 'cones', ColdUnit> = {
  fridge: { x: 0, w: 0.84, h: 0.8, y0: 0.08, side: 'back', temp: '3°C', shelf: 0.5 },
  freezer: { x: 0, w: 0.6, h: 0.72, y0: 0.1, side: 'back', temp: '-18°C', shelf: 0.43 },
  cones: { x: 0, w: 0.5, h: 0.66, y0: 0.1, side: 'hatch', temp: '-18°C', needs: 'spit' },
};
/** Where a container lives inside its cold unit: the height of its bottom over the kitchen floor. */
export const KIT_IN: Partial<Record<KitSupply, number>> = { patties: 0.5, bacon: 0.5, fries: 0.1, nuggets: 0.1, rings: 0.45, shawarma: 0.12 };
/** The freezer by the fryer has a shelf (the onion rings' crate over the fries'). */
export const FREEZER_SHELF = 0.43;
/** Under-counter cabinets (user s44: "4-6 fridge doors, the rest regular doors for dry products"): one per 0.7 m of
 *  counter where no machine has its own front (the fridge, the fryer, the freezers). `cold` = a glass-door freezer for
 *  frozen / chilled cartons, else a plain door for dry ones. Inside (user s51: "only one fits, it snaps to the middle; at
 *  least four, and stacked"): a floor and a shelf (`shelf` 0 / 1), each a grid of places (2 across × 2 deep; one row
 *  over the rear wheels), a stack on each (`spots`: x, z = its middle, y = its bottom over the kitchen floor, h = the
 *  room over it: 2 cartons high). Loose pieces of a kind stack ≤ CAB_STACK (user s44: "2-3, no more"). Each spot is a
 *  station `<cab id>_<i>` (kind 'cab', arg = the cab's id). 'cabF' = the fridge's floor (a new truck's carton). */
export interface CabSpot { x: number; y: number; z: number; h: number; shelf: number }
export interface Cab { id: string; x: number; side: 'back' | 'hatch'; w: number; d: number; cold: boolean; front: number; spots: CabSpot[] }
export const CABS: Cab[] = [];
export const CAB_BY_ID: Record<string, Cab> = {};
export const CAB_W = 0.68, CAB_SHELF = 0.455, CAB_STACK = 3;
/** A supply carton's outer size (user s51: small enough for four on a shelf, two high; it was one per shelf). */
export const CARTON = { w: 0.31, h: 0.2, d: 0.232 };
/** The grid of places on a surface `w` wide and `d` deep behind a front at z = `front` (into = −1: the inside is
 *  towards −z, the back counter; 1: the hatch counter), its middle at x. */
function grid(x: number, w: number, front: number, into: number, d: number, y: number, h: number, shelf: number): CabSpot[] {
  const cols = Math.floor((w - 0.02) / (CARTON.w + 0.01)), rows = Math.floor((d - 0.02) / CARTON.d), pw = (w - 0.03) / cols;
  const out: CabSpot[] = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) out.push({ x: x + (c - (cols - 1) / 2) * pw, y, z: front + into * (0.012 + CARTON.d / 2 + r * (CARTON.d + 0.002)), h, shelf });
  return out;
}
/** The rear wheels poke into the counters there (exterior.ts: axle at X(-2.35), r 0.42): shallower cabinets. */
export const overWheel = (x: number, w: number) => Math.abs(x - X(-2.35)) < 0.42 + w / 2;
/** The doors under the counters (user s50: "they open by themselves when you look at them: only on a click"): a
 *  cabinet's (id = its cab id) and the cold units' (fridge / freezer / cones). x, z = the middle of its front, side =
 *  the counter. A door station `dr_<id>` (kind 'door') sits on its handle. */
export const DOORS: Record<string, Door> = {};
/** w = the door's width, y0 … y1 = its height over the kitchen floor. */
export interface Door { x: number; z: number; w: number; y0: number; y1: number; side: 'back' | 'hatch'; needs?: string }
/** The containers' shelf in a cold unit: which of its kits a point at x, y (over the floor) belongs to (the fridge: the
 *  patty tray's half / the bacon's, the freezer's floor: fries / nuggets, its shelf: rings; user s51: a click anywhere
 *  on its part of the shelf). Several = the nearest first. */
export function kitsAt(door: string, x: number, y: number): Station[] {
  const u = COLD[door as keyof typeof COLD];
  if (!u) return [];
  const up = u.shelf !== undefined && y >= u.shelf - 0.01;
  return STATIONS.filter((st) => st.kind === 'kit' && doorOf(st) === door && (u.shelf === undefined || (st.y >= u.shelf) === up)).sort((a, b) => Math.abs(a.x - x) - Math.abs(b.x - x));
}
/** The door you have to open to reach a station inside a cabinet / cold unit (null = not behind a door). */
export function doorOf(st: Station): string | null {
  if (st.kind === 'cab') { const cs = cabSpot(st.id); return cs ? (cs.cab.id === 'cabF' ? 'fridge' : cs.cab.id) : null; }
  if (st.kind === 'kit' && st.y < TRUCK.counterH) {
    for (const k of ['fridge', 'freezer', 'cones'] as const) { const u = COLD[k]; if (Math.abs(st.x - u.x) <= u.w / 2 + 0.01 && (u.side === 'hatch') === (st.z > 0)) return k; }
  }
  return null;
}
/** The cabinet + spot a 'cab' station stands for. */
export const cabSpot = (id: string): { cab: Cab; i: number } | null => {
  const k = id.lastIndexOf('_'), cab = CAB_BY_ID[id.slice(0, k)];
  return cab ? { cab, i: +id.slice(k + 1) } : null;
};
/** The burger rack (user s42: small, pans side by side; s50: right next to the grill, the paper on its right): the
 *  base pans with their signs (buns, cheese, pickles, ketchup), then the extra pans the truck's dishes need (user s50:
 *  "every extra pan an upgrade opens: the product that goes in first gets its sign, no other kind goes in it"):
 *  `bin_x0…` (RACK.n of them, set by setLayout), what's in each = Save.pans. */
export const BIN_LAYERS = ['bun', 'cheese', 'pickles', 'ketchup'] as const;
/** Toppings that live in the extra pans (one pan each, any pan). */
export const X_LAYERS = ['mustard', 'lettuce', 'tomato', 'onion'] as const;
export const XPAN_IDS = ['bin_x0', 'bin_x1', 'bin_x2', 'bin_x3'];
export const RACK = { n: 0 };
export const BIN_DX = 0.165;
/** Falafel corner pans (behind the pita board) are a bit narrower. */
export const PBIN_DX = 0.16;
/** The ingredient pans sit on a raised stand, tilted towards the cook. */
export const BIN_RACK = { lift: 0.13, tilt: 0.42, d: 0.28 };
export const PASS = { x0: 0, x1: 0, z: 0, slots: 6 };
/** The heat lamp's wells (user s48: one per fried side the truck has + the upgrade; sim `wellCount`): how many, their
 *  pitch along the counter, the first one's x. Set by setLayout (the holder is built that wide). */
export const WELLS = { n: 1, dx: 0.24, x0: 0 };
export const DROP = { x: 0, z: 0 }; // deliveries land outside the back door
/** The staff-meal order kiosk: on the promenade east of the hatch, its screen facing the sea (+z). */
export const KIOSK = { x: 0, z: 0 };
/** The kitchen floor is this high above the promenade (world y). */
export const FLOOR = 0.5;
/** Staff meal: the prank baskets, in a row on the promenade facing the hatch (a good throw away from it). */
export const BASKET_KINDS = ['tomato', 'egg', 'junk', 'joint', 'spray'] as const;
export type BasketKind = typeof BASKET_KINDS[number];
export const BASKETS: { kind: BasketKind; x: number; z: number }[] = [];
/** Staff meal shooting range: a gun table on the promenade by the sea wall (shooters stand north of it and aim south,
 *  over the wall, at the targets on the beach), the gull launcher's big button on a post by the table and the launcher
 *  itself out on the sand. Targets: y = their middle, r = hit radius (cutout: a standing board, r = half its width). */
export const RANGE_GUNS = ['pistol', 'revolver', 'shotgun', 'uzi'] as const;
export type GunKind = typeof RANGE_GUNS[number];
export const RANGE_AT = { x: -9.6, z: 15.5, w: 1.9, d: 0.62, h: 0.92 };
export const LAUNCH_BTN = { x: -8.15, z: 15.35 };
export const LAUNCHER = { x: -9.8, z: 22.5 };
export type TargetKind = 'bottle' | 'can' | 'cutout' | 'bull';
export const RANGE_TARGETS: { kind: TargetKind; x: number; y: number; z: number; r: number }[] = [
  ...[-0.45, -0.15, 0.15, 0.45].map((dx) => ({ kind: 'bottle' as const, x: -13 + dx, y: 1.04, z: 21.5, r: 0.11 })), // on a plank over two crates
  ...[-0.5, -0.17, 0.17, 0.5].map((dx) => ({ kind: 'can' as const, x: -6.6 + dx, y: 0.74, z: 23, r: 0.11 })), // on a driftwood log
  { kind: 'cutout', x: -11.3, y: 0.95, z: 27, r: 0.32 }, { kind: 'cutout', x: -7.6, y: 0.95, z: 28, r: 0.32 }, // cardboard customers
  { kind: 'bull', x: -14.8, y: 1.2, z: 26, r: 0.55 }, // a bullseye on a hay bale
];
/** Staff meal: where the crew pushes to rock the truck, two spots on each long side (hand prints on the wall). */
export const PUSH: { id: string; side: 'n' | 's'; x: number; z: number }[] = [];
/** Staff meal football: two small goals on the promenade (mouth line at x, facing the middle; the net is out = dir), the
 *  ball's kick-off spot between them, and the lamp posts it bounces off (the same posts world.ts draws). */
export const GOALS = [{ x: -16, z: 12.5, dir: -1 }, { x: 16, z: 12.5, dir: 1 }];
export const GOAL = { w: 2.6, h: 1.3, d: 0.9 };
export const BALL_HOME = { x: 0, z: 12.5 };
export const POLES: [number, number][] = [[3.5, 4.5], [12.5, 4.5], [12.5, 11], [3.5, 11], [-4.5, 5], [-12.5, 5], [-12.5, 11], [-4.5, 11]];
/** The horn button (cab, south side) and the order bell (hatch sill), world xyz. */
export const HORN = { x: 0, y: 1.45, z: 0 };
export const BELL = { x: 0, y: 0, z: 0 };
/** The cab (user s30): a doorway in the kitchen's east wall (in the aisle) into the driver's cab, the driver's seat on
 *  the north side (left, facing +x), the steering wheel in front of it, the passenger seat on the south side. Its floor
 *  = the kitchen floor. x0 = the back of the cab (outer face of the kitchen's east wall), x1 = the dashboard's face
 *  (how far you can walk), half = the inner half width, front = the nose of the cab. Seat z = its middle. */
export const CAB = { x0: 0, x1: 0, half: 0, front: 0, door: { z0: 0, z1: 0, h: 2.0 }, seatX: 0, seats: [0, 0], seatW: 0.52, wheel: { x: 0, y: 1.08, z: 0 } };
/** Seat numbers (`Player.sit`) of the cab's two seats: the driver's, the passenger's (the caravan's couch = 0…2). */
export const CAB_SEATS = [10, 11];
export const inCab = (x: number, z: number) => x >= TRUCK.maxX && x < CAB.x1 && z > -CAB.half && z < CAB.half;
/** The truck rocks about its long axis through this point (axle height, world y; z = 0). */
export const ROCK_PIVOT = 0.35;
/** The crew's lockers: a bank of 4 on the promenade behind the truck, doors facing the back door (+x). */
export const LOCKERS = { x: 0, z: 0, w: 0.52, d: 0.5, n: 4 };
/** The storage shed (מחסן) in the yard north-west of the truck: bought as the first storage upgrade (`SHED_UP`, it comes
 *  with a dry-goods shelf); the other storage units stand inside it. The extension (`SHED_EXT`) makes it longer to the
 *  west, with more units in it. Outer walls: x0 … x1 (xExt = the extension's west end), z0 (north) … z1 (south, the
 *  door, near the east end, faces the back door area). */
export const SHED = { x0: 0, x1: 0, xExt: 0, z0: 0, z1: 0, h: 2.4, wall: 0.1, door: { x0: 0, x1: 0, h: 2.1 } };
export const SHED_UP = 'xshelf', SHED_EXT = 'xcontainer';
/** The big trash bin outside (user s50): against the shed's south wall, west of its door (the kitchen trash's full
 *  bag goes in it), with the mop's bucket beside it (the mop lives outside now). x, z = its middle, w × d × h. */
export const DUMPSTER = { x: 0, z: 0, w: 1.3, d: 0.8, h: 1.1 };
export const MOP_AT = { x: 0, z: 0 };
/** The two neighbours' stalls on the promenade (decor; user s50: open now): x, z = the middle of the floor. */
export const KIOSKS = [{ kind: 'surf' as const, x: -18, z: 2, col: '#4fb3e8' }, { kind: 'icecream' as const, x: 18, z: 2, col: '#ff9ad5' }];
/** Storage units inside the shed, backs to its north wall, fronts facing the door side (+z). x = centre, w × d × h. */
export const YARD: { id: string; x: number; z: number; w: number; d: number; h: number }[] = [];
const YARD_UNITS: [string, number, number, number, number][] = [
  // id, centre: distance west of the shed's east wall (xcontainer: of its base west wall, into the extension), w, d, h
  ['xshelf', 0.8, 1.15, 0.5, 1.95], ['xfridge', 1.95, 0.85, 0.75, 2.05], ['xfreezer', 3.1, 1.15, 0.72, 0.92], ['xcontainer', 1.4, 2.6, 0.75, 2.05],
];
const SHED_W = 4.3, SHED_EXT_W = 2.8;
/** The restroom (upgrade 'toilets'): a closed building on the promenade east of the cab. 3 stalls along its north wall
 *  (a toilet at the back of each, the door in front), 3 sinks with mirrors along the south wall, the entrance at the
 *  east end of the south wall. Fixed world coordinates (the same for both truck sizes). */
export const RESTROOM = { x0: 9.8, x1: 14.4, z0: -1.7, z1: 1.7, h: 2.6, wall: 0.1, door: { x0: 13.25, x1: 14.15, h: 2.15 } };
/** Stalls: width, the back (inner face of the north wall) and the front line (the stall doors), door opening width. */
export const STALL = { w: 1.05, back: RESTROOM.z0 + RESTROOM.wall, front: -0.2, door: 0.64, h: 2.05, wall: 0.04 };
/** Centre x of stall i. */
export const stallX = (i: number) => RESTROOM.x0 + RESTROOM.wall + STALL.w * (i + 0.5);
export const STALLS = [0, 1, 2];
/** Sinks on the south wall (centre x), the counter's depth / height; mirrors above. */
export const SINKS = [10.5, 11.45, 12.4];
export const SINK = { d: 0.5, h: 0.86, front: RESTROOM.z1 - RESTROOM.wall - 0.5 };
/** Where customers walk: outside the entrance, just inside it, in front of stall i, at sink i. Inside a stall:
 *  standing to pee (facing the toilet, −z) or squatting (facing the door, +z) — the toilet is at `bowl`. */
export const WC_AT = {
  door: { x: (RESTROOM.door.x0 + RESTROOM.door.x1) / 2, z: RESTROOM.z1 + 0.65 },
  entry: { x: (RESTROOM.door.x0 + RESTROOM.door.x1) / 2, z: 0.7 },
  front: (i: number) => ({ x: stallX(i), z: STALL.front + 0.4 }),
  pee: (i: number) => ({ x: stallX(i), z: STALL.back + 0.85 }),
  squat: (i: number) => ({ x: stallX(i), z: STALL.back + 0.62 }),
  bowl: (i: number) => ({ x: stallX(i), z: STALL.back + 0.3 }),
  sink: (i: number) => ({ x: SINKS[i], z: SINK.front - 0.38 }),
};
export const inRestroom = (x: number, z: number) => x > RESTROOM.x0 && x < RESTROOM.x1 && z > RESTROOM.z0 && z < RESTROOM.z1;
/** No restroom: a customer pees on the cab's front wheel (hatch side), standing here, facing the truck (−z). */
export const PEE_SPOT = { x: 0, z: 0 };
export const inShed = (x: number, z: number) => x > SHED.xExt && x < SHED.x1 && z > SHED.z0 && z < SHED.z1;
/** The crew caravan (upgrade 'crew', user s5 / s24: the crew's own place outside: the lockers, a couch and more): a
 *  site caravan parked on blocks on the promenade north of the truck, its door in the south wall (facing the truck),
 *  the floor `floor` m up (two steps at the door). Inside, west → east: the lockers on the west wall (doors facing +x),
 *  the couch along the north wall facing the TV on the south wall, the kitchenette in the east end (coffee machine,
 *  radio) with a smoking table (smoking is allowed here: it isn't the kitchen). Fixed world coordinates. */
export const CREW_UP = 'crew';
export const CARAVAN = { x0: -3.4, x1: 3.6, z0: -7.4, z1: -4.5, h: 2.35, floor: 0.32, wall: 0.08, door: { x0: -2.25, x1: -1.35, h: 2.0 } };
/** The couch (outer box), its seats (the sitting spot, facing +z), the coffee table, the kitchenette counter (east end,
 *  along the north wall), the smoking table, the TV on the south wall. */
export const COUCH = { x0: -1.55, x1: 0.95, z0: CARAVAN.z0 + CARAVAN.wall, z1: CARAVAN.z0 + CARAVAN.wall + 0.85, seats: [-0.95, -0.3, 0.35] };
export const CTABLE = { x: -0.3, z: -5.85, w: 1.0, d: 0.5 };
export const KITCHENETTE = { x0: 1.75, x1: CARAVAN.x1 - CARAVAN.wall, z0: CARAVAN.z0 + CARAVAN.wall, z1: CARAVAN.z0 + CARAVAN.wall + 0.58, h: 0.9 };
export const SMOKE_TABLE = { x: 2.85, z: -5.2, r: 0.32 };
export const TV = { x: -0.3, y: 1.42, z: CARAVAN.z1 - CARAVAN.wall - 0.05, w: 1.5, h: 0.84 };
/** The security cameras the caravan's TV shows (user s26: real cameras, split screen, motion detection). `at` = the
 *  lens, `look` = what it points at, `fov` vertical, `far` = how far it renders (shorter = fewer draw calls), `mount`
 *  = what holds it (a street lamp's pole, a bracket on a wall), `zone` = where a moving thing counts as seen (xz). */
export interface Cctv { at: { x: number; y: number; z: number }; look: { x: number; y: number; z: number }; fov: number; far: number; mount: 'lamp' | 'pole' | 'ceiling'; zone: (x: number, z: number) => boolean }
export const CCTV: Cctv[] = [];
/** The back door camera's own pole (the others hang on the promenade's street lamps / the kitchen ceiling). */
export const CCTV_POLE = { x: 0, z: 0, h: 3.15 };
function cctv(): Cctv[] {
  const T = TRUCK, hx = (T.hatch.x0 + T.hatch.x1) / 2, out = (x: number, z: number) => !insideTruck(x, z) && !inRestroom(x, z) && !inShed(x, z) && !inCaravan(x, z);
  return [
    // 1 the hatch + the queue, from the street lamp west of the middle
    { at: { x: -4 + 0.12, y: 3.55, z: 13.5 - 0.16 }, look: { x: hx + 0.6, y: 1.0, z: T.maxZ + 1.2 }, fov: 44, far: 40, mount: 'lamp', zone: (x, z) => out(x, z) && z > T.maxZ },
    // 2 the kitchen, from the ceiling corner over the cab end
    { at: { x: T.maxX - 0.22, y: FLOOR + 2.3, z: T.maxZ - 0.22 }, look: { x: T.minX + 1.2, y: FLOOR + 0.5, z: -0.2 }, fov: 62, far: 14, mount: 'ceiling', zone: insideTruck },
    // 3 the back door + the deliveries, from its own pole south-west of the truck
    { at: { x: CCTV_POLE.x + 0.14, y: 3.0, z: CCTV_POLE.z - 0.14 }, look: { x: T.minX - 0.9, y: 0.5, z: (T.door.z0 + T.door.z1) / 2 - 0.5 }, fov: 58, far: 30, mount: 'pole', zone: (x, z) => out(x, z) && x < T.minX && z < T.maxZ + 1.5 },
    // 4 the east tables + the restroom's door, from the street lamp east of the middle
    { at: { x: 4 + 0.12, y: 3.55, z: 13.5 - 0.16 }, look: { x: 9, y: 0.4, z: 4 }, fov: 58, far: 40, mount: 'lamp', zone: (x, z) => out(x, z) && x > T.maxX - 1 && z > -2.5 },
  ];
}
/** Where you sit on seat i (world xz + the floor's y, the way you face, where you stand up to): the caravan's couch
 *  (0…2, facing +z) or the cab's seats (CAB_SEATS, facing the windscreen, +x). */
export function couchSeat(i: number) {
  const c = CAB_SEATS.indexOf(i);
  if (c >= 0) return { x: CAB.seatX, z: CAB.seats[c], yaw: Math.PI / 2, y: FLOOR, up: { x: CAB.seatX + 0.05, z: Math.sign(CAB.seats[c]) * 0.12 - 0.1 } };
  const x = COUCH.seats[i] ?? 0, z = COUCH.z0 + 0.55;
  return { x, z, yaw: 0, y: CARAVAN.floor, up: { x, z: z + 0.45 } };
}
export const inCaravan = (x: number, z: number) => x > CARAVAN.x0 + CARAVAN.wall * 0.5 && x < CARAVAN.x1 && z > CARAVAN.z0 && z < CARAVAN.z1 - CARAVAN.wall * 0.5;
/** The two steps up to the caravan's door (outside the south wall): z from the wall out. */
export const CARAVAN_STEPS = 0.7;
export const STATIONS: Station[] = [];
export const STATION_BY_ID: Record<string, Station> = {};

/** Lays the cabinets out under both counters (see CABS) and returns a station per spot. */
function cabinets(): Station[] {
  const T = TRUCK;
  CABS.length = 0;
  for (const k in CAB_BY_ID) delete CAB_BY_ID[k];
  const fy = X(1.75); // the fryers (their own front) + the cold units: no cabinet there
  const busy = [[COLD.fridge.x - 0.7, COLD.fridge.x + 0.77], [fy - 0.2 - 0.6, fy + 0.2 + 0.6], [COLD.freezer.x - 0.62, COLD.freezer.x + 0.62]];
  const all: { x: number; side: 'back' | 'hatch' }[] = [];
  for (let x = T.minX + 0.35; x + CAB_W / 2 <= T.maxX + 0.02; x += 0.7) {
    if (!busy.some(([a, b]) => x > a && x < b)) all.push({ x, side: 'back' });
    if (!CORNER_ON.on || Math.abs(x - COLD.cones.x) >= COLD.cones.w / 2 + 0.32) all.push({ x, side: 'hatch' }); // (the cones' freezer is the corner's)
  }
  // the cold ones: the two hatch-side cabinets after the corner by the back door (the mop stands at the first one)
  const cold = all.filter((c) => c.side === 'hatch' && c.x > T.minX + 0.6 && !overWheel(c.x, CAB_W)).slice(0, 2);
  all.forEach((c, i) => {
    const hatch = c.side === 'hatch', front = hatch ? T.hatchFront : T.backFront;
    const d = (hatch ? T.maxZ - T.hatchFront : T.backFront - T.minZ) - 0.01 - (overWheel(c.x, CAB_W) ? 0.3 : 0);
    const g = (y: number, h: number, shelf: number) => grid(c.x, CAB_W, front, hatch ? 1 : -1, d, y, h, shelf);
    const spots = [...g(0.014, CAB_SHELF - 0.03, 0), ...g(CAB_SHELF + 0.002, T.counterH - 0.04 - CAB_SHELF - 0.035, 1)];
    CABS.push({ id: cold.includes(c) ? `cz${cold.indexOf(c)}` : `cab${i}`, x: c.x, side: c.side, w: CAB_W, d, cold: cold.includes(c), front, spots });
  });
  // the fridge's floor, under the patty / bacon trays (a new truck's carton of patties waits there)
  CABS.push({ id: 'cabF', x: COLD.fridge.x, side: 'back', w: COLD.fridge.w, d: T.backFront - T.minZ, cold: true, front: T.backFront, spots: grid(COLD.fridge.x, COLD.fridge.w - 0.04, T.backFront - 0.03, -1, T.backFront - T.minZ - 0.04, 0.026, COLD.fridge.shelf! - 0.04, 0) });
  for (const c of CABS) CAB_BY_ID[c.id] = c;
  // the doors (user s50): every cabinet with room inside + the cold units; the station is on the handle (cabinets:
  // a bar on the free edge, the hinge on the left as you face it; cold units: a bar along the top)
  for (const k in DOORS) delete DOORS[k];
  const doors: Station[] = [], ch = T.counterH - 0.04;
  for (const c of CABS) {
    if (c.id === 'cabF' || !c.spots.length) continue;
    const s = c.side === 'back' ? 1 : -1;
    DOORS[c.id] = { x: c.x, z: c.front, w: c.w, y0: 0.06, y1: ch, side: c.side };
    doors.push({ id: `dr_${c.id}`, kind: 'door', arg: c.id, x: c.x + s * (c.w / 2 - 0.055), y: 0.06 + (ch - 0.06) * 0.62, z: c.front + s * 0.05 });
  }
  for (const k of ['fridge', 'freezer', 'cones'] as const) {
    const u = COLD[k], s = u.side === 'back' ? 1 : -1, front = u.side === 'back' ? T.backFront : T.hatchFront;
    if (k === 'cones' && !CORNER_ON.on) continue;
    DOORS[k] = { x: u.x, z: front, w: u.w, y0: 0, y1: ch, side: u.side, needs: u.needs };
    doors.push({ id: `dr_${k}`, kind: 'door', arg: k, x: u.x, y: ch - 0.03, z: front + s * 0.06, needs: u.needs });
  }
  return [...doors, ...CABS.flatMap((c) => c.spots.map((sp, i) => ({ id: `${c.id}_${i}`, kind: 'cab' as const, arg: c.id, x: sp.x, y: sp.y + 0.1, z: sp.z })))];
}

function stations(): Station[] {
  const T = TRUCK, top = T.counterH + 0.05;
  const NZ = T.backFront - 0.25; // back counter interaction line
  const SZ = T.hatchFront + 0.25; // hatch counter line
  Object.assign(GRILL, { x: X(-1.7), z: NZ });
  const binX0 = GRILL.x + GRILL.w / 2 + 0.05 + BIN_DX / 2, nPans = BIN_LAYERS.length + RACK.n; // the rack starts at the grill (user s50)
  const paperX = binX0 + (nPans - 0.5) * BIN_DX + 0.06 + 0.27 / 2; // the paper holder right of the rack
  const binZ = T.backFront - 0.45;
  const inZ = (T.minZ + T.backFront) / 2 + 0.02, inHz = (T.hatchFront + T.maxZ) / 2 - 0.02; // inside the counters' cold units
  COLD.fridge.x = T.minX + 0.65;
  COLD.freezer.x = X(1.75) + 1.53;
  COLD.cones.x = T.corner.x0 - 0.17;
  const cabs = cabinets();
  Object.assign(PASS, { x0: X(-1.6), x1: X(0.35), z: SZ });
  Object.assign(DROP, { x: T.minX - 1.3, z: (T.door.z0 + T.door.z1) / 2 });
  Object.assign(KIOSK, { x: T.hatch.x1 + 0.9, z: T.maxZ + 0.75 });
  const hx = (T.hatch.x0 + T.hatch.x1) / 2;
  BASKETS.length = 0;
  BASKET_KINDS.forEach((kind, i) => BASKETS.push({ kind, x: hx + (i - 2) * 1.2, z: T.maxZ + 4.3 }));
  Object.assign(HORN, { x: T.maxX + 1.25, z: T.maxZ + T.wall + 0.02 });
  const cabHalf = T.maxZ + T.wall - 0.12, cx0 = T.maxX + T.wall;
  Object.assign(CAB, { x0: cx0, x1: cx0 + 1.0, half: cabHalf, front: cx0 + 2.45, door: { z0: -0.45, z1: 0.25, h: 2.0 }, seatX: cx0 + 0.42, seats: [-(cabHalf - 0.36), cabHalf - 0.36] });
  CAB.wheel = { x: cx0 + 0.86, y: 1.08, z: CAB.seats[0] };
  Object.assign(BELL, { x: T.hatch.x1 - 0.3, y: FLOOR + T.hatch.y0 + 0.02, z: T.maxZ + T.wall + 0.12 });
  Object.assign(PEE_SPOT, { x: T.maxX + T.wall + 1.5, z: T.maxZ + T.wall + 0.55 });
  if (CREW_ON.on) Object.assign(LOCKERS, { x: CARAVAN.x0 + CARAVAN.wall + LOCKERS.d / 2 + 0.02, z: (CARAVAN.z0 + CARAVAN.z1) / 2 - 0.12 }); // in the caravan, on its west wall
  else Object.assign(LOCKERS, { x: T.minX - 3.7, z: DROP.z });
  PUSH.length = 0;
  for (const side of ['n', 's'] as const) [X(-1.9), X(-0.6)].forEach((x, i) => PUSH.push({ id: `push_${side}${i}`, side, x: side === 'n' ? x + 0.6 : x, z: side === 'n' ? T.minZ - T.wall - 0.42 : T.maxZ + T.wall + 0.42 }));
  const x1 = T.minX - 0.75, z0 = T.minZ - 4.4;
  Object.assign(SHED, { x1, x0: x1 - SHED_W, xExt: x1 - SHED_W - SHED_EXT_W, z0, z1: z0 + 2.8, door: { x0: x1 - 1.45, x1: x1 - 0.4, h: 2.1 } });
  Object.assign(DUMPSTER, { x: SHED.x0 + 1.4, z: SHED.z1 + DUMPSTER.d / 2 + 0.06 });
  Object.assign(MOP_AT, { x: DUMPSTER.x - DUMPSTER.w / 2 - 0.42, z: DUMPSTER.z + 0.05 });
  YARD.length = 0;
  for (const [id, dx, w, d, h] of YARD_UNITS) YARD.push({ id, x: (id === SHED_EXT ? SHED.x0 : x1) - dx, z: z0 + SHED.wall + 0.06 + d / 2, w, d, h });
  const fry = X(1.75), drinks = X(1.45), ss = X(2.65);
  WELLS.x0 = fry + 0.56;
  // falafel corner: pita board in front of a rack of 6 filling pans (back counter), the round fryer across the aisle
  const cc = (T.corner.x0 + T.corner.x1) / 2 + 0.05, pb0 = cc - (PITA_LAYERS.length - 1) * PBIN_DX / 2;
  const grill: Station[] = [];
  const gc = GRILL.cols, pitch = gc >= 4 ? 0.26 : 0.32;
  for (let i = 0; i < GRILL_SPOTS; i++) {
    const col = i % gc, row = Math.floor(i / gc) % 2; // (3 columns: spots 6 + 7 wait for the upgrade)
    grill.push({ id: `grill${i}`, kind: 'grill', arg: String(i), x: GRILL.x + (col - (gc - 1) / 2) * pitch, y: top, z: GRILL.z + 0.11 - row * 0.22, needs: i >= 6 ? 'grill6' : undefined });
  }
  return [
    // back counter, west → east
    // the patty / bacon trays on the fridge's shelf (their home, user s41): pick one up, left click on the grill = a patty on it
    { id: 'fridge', kind: 'kit', arg: 'patties', x: COLD.fridge.x - 0.2, y: KIT_IN.patties! + 0.1, z: inZ },
    { id: 'kit_bacon', kind: 'kit', arg: 'bacon', x: COLD.fridge.x + 0.2, y: KIT_IN.bacon! + 0.1, z: inZ, uses: 'bacon' },
    { id: 'paper', kind: 'paper', x: paperX, y: top, z: binZ + 0.08 }, // the wrapping paper pack: a sheet from it goes down anywhere on the counter (user s46: no assembly trays; s50: right of the rack)
    ...grill,
    ...BIN_LAYERS.map((l, i) => ({ id: `bin_${l}`, kind: 'bin' as const, arg: l, x: binX0 + i * BIN_DX, y: top + 0.22, z: binZ })), // (always there, with their signs: user s50)
    ...XPAN_IDS.slice(0, RACK.n).map((id, i) => ({ id, kind: 'bin' as const, x: binX0 + (BIN_LAYERS.length + i) * BIN_DX, y: top + 0.22, z: binZ })), // what's in them: Save.pans
    { id: 'fryer0', kind: 'fryer', arg: '0', x: fry - 0.2, y: top, z: NZ },
    { id: 'fryer1', kind: 'fryer', arg: '1', x: fry + 0.2, y: top, z: NZ, needs: 'fryer2' },
    // the holding station's wells under the heat lamp (user s42; s48: as many as the truck's fried sides + the upgrade)
    ...['frytray', 'frytray2', 'frytray3', 'frytray4'].map((id, i) => ({ id, kind: 'frytray' as const, x: WELLS.x0 + i * WELLS.dx, y: top, z: NZ })),
    { id: 'fryboxes', kind: 'fryboxes', x: WELLS.x0 + WELLS.n * WELLS.dx + 0.02, y: top + 0.1, z: NZ }, // a stack of empty fries boxes
    // the frozen bags in crates inside the freezer: fries + nuggets on its floor, onion rings on its shelf
    { id: 'kit_fries', kind: 'kit', arg: 'fries', x: COLD.freezer.x - 0.15, y: KIT_IN.fries! + 0.2, z: inZ },
    { id: 'kit_nuggets', kind: 'kit', arg: 'nuggets', x: COLD.freezer.x + 0.15, y: KIT_IN.nuggets! + 0.2, z: inZ, uses: 'nuggets' },
    { id: 'kit_rings', kind: 'kit', arg: 'rings', x: COLD.freezer.x - 0.15, y: KIT_IN.rings! + 0.2, z: inZ, uses: 'rings' },
    { id: 'pboard', kind: 'pboard', x: cc, y: top, z: T.backFront - 0.12, needs: 'falafel' },
    { id: 'pitas', kind: 'pitas', x: cc - 0.34, y: top + 0.03, z: T.backFront - 0.09, needs: 'falafel' }, // the pile of pitas
    { id: 'ppaper', kind: 'paper', x: cc - 0.68, y: top, z: T.backFront - 0.15, needs: 'falafel' }, // the pita corner's paper pack
    ...PITA_LAYERS.map((l, i) => ({ id: `pbin_${l}`, kind: 'pbin' as const, arg: l, x: pb0 + i * PBIN_DX, y: top + 0.22, z: binZ, needs: l === 'shawarma' ? 'spit' : 'falafel', uses: panUses(l) })),
    { id: 'kit_falafelmix', kind: 'kit', arg: 'falafelmix', x: cc + 0.42, y: top, z: T.backFront - 0.16, needs: 'falafel' }, // the falafel mix tubs
    { id: 'ffryer', kind: 'ffryer', x: T.corner.x1 - 0.55, y: top, z: SZ, needs: 'falafel' },
    { id: 'spit', kind: 'spit', x: T.corner.x0 + 0.3, y: top, z: SZ, needs: 'spit' },
    { id: 'kit_shawarma', kind: 'kit', arg: 'shawarma', x: COLD.cones.x, y: KIT_IN.shawarma! + 0.15, z: inHz, needs: 'spit' }, // the frozen cones (in the freezer under the hatch counter)
    { id: 'trash', kind: 'trash', x: T.maxX - 0.26, y: 0.6, z: T.hatchFront - 0.25 }, // beside the cab doorway
    // hatch counter, west → east
    { id: 'tablet', kind: 'tablet', x: T.minX + 0.35, y: 1.25, z: SZ },
    { id: 'sign', kind: 'sign', x: X(-2.55), y: 1.3, z: SZ + 0.15 },
    { id: 'register', kind: 'register', x: X(-2.15), y: top + 0.15, z: SZ },
    { id: 'printer', kind: 'printer', x: X(-1.83), y: top + 0.1, z: SZ }, // the kitchen order printer: a slip per order
    ...Array.from({ length: PASS.slots }, (_, i) => ({ id: `pass${i}`, kind: 'pass' as const, arg: String(i), x: PASS.x0 + (i + 0.5) * (PASS.x1 - PASS.x0) / PASS.slots, y: top, z: SZ })),
    { id: 'trays', kind: 'trays', x: PASS.x1 + 0.24, y: top + 0.08, z: SZ + 0.02 }, // the stack of serving trays (user s50)
    { id: 'cups', kind: 'cups', x: drinks - 0.6, y: top + 0.1, z: SZ },
    { id: 'ice', kind: 'ice', x: drinks - 0.26, y: top, z: SZ }, // the fountain's first tap: ice (user s42)
    { id: 'nozzle_cola', kind: 'nozzle', arg: 'cola', x: drinks, y: top, z: SZ },
    { id: 'nozzle_orange', kind: 'nozzle', arg: 'orange', x: drinks + 0.25, y: top, z: SZ, dish: 'orange' },
    { id: 'nozzle_lemon', kind: 'nozzle', arg: 'lemon', x: drinks + 0.5, y: top, z: SZ, dish: 'lemon' },
    { id: 'softserve', kind: 'softserve', x: ss - 0.2, y: top, z: SZ, needs: 'softserve' },
    { id: 'cones', kind: 'cones', x: ss + 0.2, y: top + 0.1, z: SZ, needs: 'softserve' },
    { id: 'extinguisher', kind: 'extinguisher', x: T.minX + 0.1, y: 1.0, z: T.backFront + 0.05 },
    { id: 'mop', kind: 'mop', x: MOP_AT.x, y: 0.75, z: MOP_AT.z + 0.05, inside: false }, // mop + bucket outside, by the big bin (user s50)
    { id: 'dumpster', kind: 'dumpster', x: DUMPSTER.x, y: DUMPSTER.h - 0.05, z: DUMPSTER.z + DUMPSTER.d / 2 - 0.05, inside: false }, // the big trash bin
    ...cabs,
    { id: 'rifle', kind: 'rifle', x: T.minX + 0.12, y: 1.72, z: (T.minZ + T.door.z0) / 2 - 0.05, needs: 'rifle' }, // on the west wall over the back counter, north of the door
    // the cab
    ...CAB_SEATS.map((n, i) => ({ id: `seat${i}`, kind: 'seat' as const, arg: String(n), x: CAB.seatX + 0.12, y: 0.75, z: CAB.seats[i] })),
    { id: 'wheel', kind: 'wheel', x: CAB.wheel.x, y: CAB.wheel.y, z: CAB.wheel.z },
    // outside
    { id: 'kiosk', kind: 'kiosk', x: KIOSK.x, y: 1.25, z: KIOSK.z + 0.35, inside: false },
    { id: 'horn', kind: 'horn', x: HORN.x, y: HORN.y, z: HORN.z + 0.3, inside: false },
    { id: 'bell', kind: 'bell', x: BELL.x, y: BELL.y + 0.1, z: BELL.z + 0.15, inside: false },
    ...PUSH.map((q) => ({ id: q.id, kind: 'push' as const, arg: q.side, x: q.x, y: 1.15, z: q.z, inside: false })),
    ...BASKETS.map((b) => ({ id: `basket_${b.kind}`, kind: 'basket' as const, arg: b.kind, x: b.x, y: 0.75, z: b.z, inside: false })),
    ...RANGE_GUNS.map((g, i) => ({ id: `gun_${g}`, kind: 'gun' as const, arg: g, x: RANGE_AT.x + (i - 1.5) * 0.45, y: RANGE_AT.h + 0.05, z: RANGE_AT.z - 0.05, inside: false })),
    ...STALLS.map((i) => ({ id: `wc${i}`, kind: 'toilet' as const, arg: String(i), needs: 'toilets', x: stallX(i), y: 1.25, z: STALL.front + 0.05, inside: false })),
    { id: 'launch', kind: 'launch', x: LAUNCH_BTN.x, y: 1.05, z: LAUNCH_BTN.z, inside: false },
    ...CUSTOMER_SPOTS.tables.map((t, i) => ({ id: `table${i}`, kind: 'table' as const, arg: String(i), x: t.x, y: 0.8, z: t.z - 0.75, inside: false })),
    ...Array.from({ length: LOCKERS.n }, (_, i) => ({ id: `locker${i}`, kind: 'locker' as const, arg: String(i), x: LOCKERS.x + LOCKERS.d / 2 + 0.25, y: 1.15 + (CREW_ON.on ? CARAVAN.floor : 0), z: lockerZ(i), inside: false, crew: CREW_ON.on || undefined })),
    ...COUCH.seats.map((x, i) => ({ id: `couch${i}`, kind: 'couch' as const, arg: String(i), needs: CREW_UP, x, y: CARAVAN.floor + 0.55, z: COUCH.z1 - 0.2, inside: false, crew: true })),
    { id: 'coffee', kind: 'coffee', needs: CREW_UP, x: KITCHENETTE.x0 + 0.45, y: CARAVAN.floor + KITCHENETTE.h + 0.2, z: KITCHENETTE.z1 - 0.12, inside: false, crew: true },
    { id: 'radio', kind: 'radio', needs: CREW_UP, x: KITCHENETTE.x1 - 0.45, y: CARAVAN.floor + KITCHENETTE.h + 0.15, z: KITCHENETTE.z1 - 0.18, inside: false, crew: true },
    { id: 'tv', kind: 'tv', needs: CREW_UP, x: TV.x, y: CARAVAN.floor + TV.y, z: TV.z - 0.08, inside: false, crew: true },
    ...YARD.map((u) => ({ id: `store_${u.id}`, kind: 'store' as const, arg: u.id, needs: u.id, x: u.x, y: Math.min(1.1, u.h * 0.8), z: u.z + u.d / 2 + 0.3, inside: false })),
    ...Array.from({ length: 6 }, (_, i) => ({ id: `drop${i}`, kind: 'drop' as const, arg: String(i), x: DROP.x - (i % 2) * 0.7, y: 0.3, z: DROP.z - 0.9 + Math.floor(i / 2) * 0.9, inside: false })),
  ];
}

/** Centre z of locker i (0 = the player 1's, northmost). */
export const lockerZ = (i: number) => LOCKERS.z + (i - (LOCKERS.n - 1) / 2) * LOCKERS.w;

/** Axis-aligned boxes the players can't walk through (xz only). */
export interface Box { x0: number; z0: number; x1: number; z1: number; needs?: string /* only there with this upgrade */; without?: string /* gone with this one */ }
export const COLLIDERS: Box[] = [];
function colliders(): Box[] {
  const T = TRUCK;
  return [
    { x0: T.minX - T.wall, z0: T.minZ - T.wall, x1: T.maxX + T.wall, z1: T.minZ }, // north wall
    { x0: T.minX - T.wall, z0: T.maxZ, x1: T.maxX + T.wall, z1: T.maxZ + T.wall }, // south wall (hatch is above the counter)
    { x0: T.maxX, z0: T.minZ, x1: T.maxX + T.wall, z1: CAB.door.z0 }, // east wall, beside the doorway into the cab
    { x0: T.maxX, z0: CAB.door.z1, x1: T.maxX + T.wall, z1: T.maxZ },
    { x0: T.minX - T.wall, z0: T.minZ, x1: T.minX, z1: T.door.z0 }, // west wall, beside the door
    { x0: T.minX - T.wall, z0: T.door.z1, x1: T.minX, z1: T.maxZ },
    { x0: T.minX, z0: T.minZ, x1: T.maxX, z1: T.backFront }, // back counters
    { x0: T.minX, z0: T.hatchFront, x1: T.maxX, z1: T.maxZ }, // hatch counter
    // the cab: its sides, the dashboard + the bonnet, the two seats (you sit on them from the gap between them)
    { x0: CAB.x0, z0: T.minZ - T.wall, x1: CAB.front, z1: -CAB.half }, { x0: CAB.x0, z0: CAB.half, x1: CAB.front, z1: T.maxZ + T.wall },
    { x0: CAB.x1, z0: -CAB.half, x1: CAB.front, z1: CAB.half },
    ...CAB.seats.map((z) => ({ x0: CAB.x0, z0: z - CAB.seatW / 2, x1: CAB.seatX + 0.3, z1: z + CAB.seatW / 2 })),
    { x0: T.minX - T.wall - 0.4, z0: T.minZ - T.wall, x1: T.minX - T.wall, z1: T.door.z0 - 0.12 }, // gas bottles at the back
    ...KIOSKS.map((k) => ({ x0: k.x - 1.5, z0: k.z - 1.2, x1: k.x + 1.5, z1: k.z + 1.2 })), // the neighbours' stalls
    { x0: DUMPSTER.x - DUMPSTER.w / 2, z0: DUMPSTER.z - DUMPSTER.d / 2, x1: DUMPSTER.x + DUMPSTER.w / 2, z1: DUMPSTER.z + DUMPSTER.d / 2 }, // the big trash bin
    { x0: LOCKERS.x - LOCKERS.d / 2, z0: lockerZ(0) - LOCKERS.w / 2 - 0.04, x1: LOCKERS.x + LOCKERS.d / 2, z1: lockerZ(LOCKERS.n - 1) + LOCKERS.w / 2 + 0.04 }, // lockers
    ...YARD.map((u) => ({ x0: u.x - u.w / 2, z0: u.z - u.d / 2, x1: u.x + u.w / 2, z1: u.z + u.d / 2, needs: u.id })), // storage units
    ...shedWalls(),
    ...restroomWalls(),
    ...caravanWalls(),
    { x0: CCTV_POLE.x - 0.1, z0: CCTV_POLE.z - 0.1, x1: CCTV_POLE.x + 0.1, z1: CCTV_POLE.z + 0.1, needs: CREW_UP }, // the back door camera's pole
    // promenade edges
    { x0: -30, z0: -9, x1: 30, z1: -8 },
    { x0: -30, z0: 22, x1: 30, z1: 23 },
    { x0: -24, z0: -9, x1: -23, z1: 23 },
    { x0: 23, z0: -9, x1: 24, z1: 23 },
  ];
}

/** The restroom's walls (a gap for the entrance), the stall partitions / fronts (gaps for the stall doors), the sinks. */
function restroomWalls(): Box[] {
  const R = RESTROOM, t = R.wall, n = 'toilets', out: Box[] = [
    { x0: R.x0, z0: R.z0, x1: R.x1, z1: R.z0 + t }, { x0: R.x0, z0: R.z0, x1: R.x0 + t, z1: R.z1 }, { x0: R.x1 - t, z0: R.z0, x1: R.x1, z1: R.z1 },
    { x0: R.x0, z0: R.z1 - t, x1: R.door.x0, z1: R.z1 }, { x0: R.door.x1, z0: R.z1 - t, x1: R.x1, z1: R.z1 },
    { x0: R.x0 + t, z0: SINK.front, x1: SINKS[SINKS.length - 1] + 0.5, z1: R.z1 - t }, // the sink counter
  ];
  for (const i of STALLS) {
    const x0 = stallX(i) - STALL.w / 2, x1 = stallX(i) + STALL.w / 2, w = STALL.wall;
    out.push({ x0: x1 - w / 2, z0: STALL.back, x1: x1 + w / 2, z1: STALL.front }); // the partition on its east side
    out.push({ x0, z0: STALL.front - w / 2, x1: stallX(i) - STALL.door / 2, z1: STALL.front + w / 2 }, { x0: stallX(i) + STALL.door / 2, z0: STALL.front - w / 2, x1, z1: STALL.front + w / 2 });
  }
  return out.map((b) => ({ ...b, needs: n }));
}

/** The crew caravan's walls (a gap for the door), the steps' sides, the couch, the coffee table, the kitchenette, the
 *  smoking table (all only with the upgrade). */
function caravanWalls(): Box[] {
  const C = CARAVAN, t = C.wall, K = KITCHENETTE, n = CREW_UP;
  return [
    { x0: C.x0, z0: C.z0, x1: C.x1, z1: C.z0 + t }, { x0: C.x0, z0: C.z0, x1: C.x0 + t, z1: C.z1 }, { x0: C.x1 - t, z0: C.z0, x1: C.x1 + 0.9, z1: C.z1 }, // (east: + the hitch)
    { x0: C.x0, z0: C.z1 - t, x1: C.door.x0, z1: C.z1 }, { x0: C.door.x1, z0: C.z1 - t, x1: C.x1, z1: C.z1 },
    { x0: COUCH.x0, z0: COUCH.z0, x1: COUCH.x1, z1: COUCH.z1 - 0.38 }, // the couch's back (you sit on the front part)
    { x0: CTABLE.x - CTABLE.w / 2, z0: CTABLE.z - CTABLE.d / 2, x1: CTABLE.x + CTABLE.w / 2, z1: CTABLE.z + CTABLE.d / 2 },
    { x0: K.x0, z0: K.z0, x1: K.x1, z1: K.z1 },
    { x0: SMOKE_TABLE.x - SMOKE_TABLE.r, z0: SMOKE_TABLE.z - SMOKE_TABLE.r, x1: SMOKE_TABLE.x + SMOKE_TABLE.r, z1: SMOKE_TABLE.z + SMOKE_TABLE.r },
  ].map((b) => ({ ...b, needs: n }));
}

/** The shed's walls (a gap for the door; the base west wall is gone once the extension is built). */
function shedWalls(): Box[] {
  const S = SHED, t = S.wall, up = SHED_UP, ext = SHED_EXT;
  return [
    { x0: S.x0, z0: S.z0, x1: S.x1, z1: S.z0 + t, needs: up }, // north
    { x0: S.x1 - t, z0: S.z0, x1: S.x1, z1: S.z1, needs: up }, // east
    { x0: S.x0, z0: S.z1 - t, x1: S.door.x0, z1: S.z1, needs: up }, // south, west of the door
    { x0: S.door.x1, z0: S.z1 - t, x1: S.x1, z1: S.z1, needs: up }, // south, east of the door
    { x0: S.x0, z0: S.z0, x1: S.x0 + t, z1: S.z1, needs: up, without: ext }, // west (until the extension)
    { x0: S.xExt, z0: S.z0, x1: S.x0, z1: S.z0 + t, needs: ext }, // the extension: north, south, west
    { x0: S.xExt, z0: S.z1 - t, x1: S.x0, z1: S.z1, needs: ext },
    { x0: S.xExt, z0: S.z0, x1: S.xExt + t, z1: S.z1, needs: ext },
  ];
}

/** The ceiling sprinkler's rail runs along the truck at this z (the smoke detector is on the ceiling too). */
export const SPRINKLER_Z = -0.35;

/** In the kitchen or the cab (its floor, its rules: inside the truck). */
export function insideTruck(x: number, z: number) {
  const T = TRUCK;
  return (x > T.minX && x < T.maxX && z > T.minZ && z < T.maxZ) || inCab(x, z);
}

/** Customers: where they queue, wait and eat. */
export const CUSTOMER_SPOTS = {
  register: { x: 0, z: 0 },
  queueDir: { x: -0.35, z: 1 }, // queue grows away from the hatch
  queueGap: 0.95,
  waiting: [] as { x: number; z: number }[],
  spawns: [{ x: -21, z: 9 }, { x: 21, z: 9 }, { x: -21, z: 14 }, { x: 21, z: 14 }],
  tables: [
    { x: 6.5, z: 6 }, { x: 9.5, z: 7.5 }, { x: 6.5, z: 9.5 }, { x: -7, z: 7 }, { x: -10, z: 8.5 },
  ],
};
export const PLAYER_SPAWN: { x: number; z: number }[] = [];

/** Whether the crew caravan is there (the lockers move into it). */
export const CREW_ON = { on: false };
/** Whether the truck is built with the falafel corner (its upgrade is owned). */
export const CORNER_ON = { on: false };
/** Rebuilds every position for a truck size (and whether the crew caravan is bought: the lockers move into it), in
 *  place (imports stay valid). Call before building the 3D truck. */
export function setLayout(size: TruckSize, crew = CREW_ON.on, corner = CORNER_ON.on, wells = WELLS.n, grillCols = GRILL.cols, xpans = RACK.n) {
  const d = DIMS[size], T = TRUCK, k = corner ? CORNER : 0, half = d.half + k / 2;
  CREW_ON.on = crew; CORNER_ON.on = corner; WELLS.n = wells; GRILL.cols = grillCols; RACK.n = xpans;
  Object.assign(T, { size, minX: -half, maxX: half, minZ: d.minZ, maxZ: d.maxZ, backFront: d.backFront, hatchFront: d.hatchFront, kx: d.half / BASE_HALF, cx: -k / 2, corner: { x0: half - CORNER - 0.35, x1: half - 0.05 } });
  T.hatch = { x0: X(-2.6), x1: X(0.6), y0: 1.05, y1: 2.05 };
  T.door = { z0: d.backFront + 0.3, z1: d.hatchFront - 0.25 };
  STATIONS.length = 0;
  STATIONS.push(...stations());
  for (const k of Object.keys(STATION_BY_ID)) delete STATION_BY_ID[k];
  for (const st of STATIONS) STATION_BY_ID[st.id] = st;
  Object.assign(CCTV_POLE, { x: T.minX - 3.3, z: T.maxZ + 1.9 });
  COLLIDERS.length = 0;
  COLLIDERS.push(...colliders());
  CCTV.length = 0;
  CCTV.push(...cctv());
  const CS = CUSTOMER_SPOTS;
  CS.register = { x: X(-2.15), z: d.maxZ + 0.65 };
  CS.waiting = Array.from({ length: 8 }, (_, i) => ({ x: X(-1.2) + (i % 4) * 0.9, z: d.maxZ + 1.1 + Math.floor(i / 4) * 0.9 }));
  const mid = (d.backFront + d.hatchFront) / 2;
  PLAYER_SPAWN.length = 0;
  PLAYER_SPAWN.push({ x: X(-1.5), z: mid }, { x: X(0), z: mid }, { x: X(1.5), z: mid }, { x: X(-2.8), z: mid });
}
setLayout('S');

/** Everything the truck's 3D view is built from that can change (game.ts rebuilds the view when this does). */
export const layoutSig = () => `${TRUCK.size}|${CREW_ON.on}|${TRUCK.maxX}|${WELLS.n}|${GRILL.cols}|${RACK.n}`;

/** Truck size for a crew. */
export const sizeFor = (players: number): TruckSize => (players >= 3 ? 'L' : 'S');
