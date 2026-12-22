import type { Flavor, FryKind, Layer, Supply } from '../data/menu';
import type { TruckSize } from '../data/layout';
import type { SCORE, ShiftType } from '../data/tuning';

/** Something a player holds or that sits on a counter. Plain JSON (it is sent over the network). */
export type Item =
  | { t: 'meat'; what: 'patty' | 'bacon'; s1: number; s2: number } // s1 / s2 = seconds cooked per side
  | { t: 'bun' } // a bun from the basket (no toaster: user s43)
  | { t: 'burger'; layers: Layer[]; bit?: boolean; bad?: number[] } // wrapped, ready to serve (bit: a high chef took a bite; bad = indexes of raw / burnt meat in layers: it matches no dish)
  | { t: 'fries'; bit?: boolean; f?: FryKind } // a box of fries (f: nuggets / onion rings in it instead, user s48)
  | { t: 'frybox' } // an empty fries box (from the stack by the heat-lamp holding tray): filled at that tray
  | { t: 'vessel'; m: VesselHome; n: number; burnt: boolean; f?: FryKind } // a machine's own cooking vessel lifted off it (user s40): a fryer's wire basket, the falafel fryer's spider strainer, the spit's steel pan, holding n portions (→ poured under the heat lamp / into the balls or shawarma pan, or the trash); empty (n 0) it goes back on its machine
  | { t: 'piece'; s: 'fries' | 'falafelmix' | 'shawarma' | 'nuggets' | 'rings' } // one raw unit by hand (a frozen fries bag, a tub of falafel mix, a frozen shawarma cone): taken from its crate / carton, clicked into its machine
  | { t: 'paper' } // a sheet of wrapping paper (from a paper pack): laid on an assembly tray / the pita board before the bread, wrapped around the dish at the end
  | { t: 'build'; bd: Board } // a sheet of paper lying on a counter / tray with a burger being built on it (user s41b: never held; wrapped = a 'burger' lying there)
  | { t: 'part'; l: Layer } // one portion of a topping / filling taken by hand from its pan (a cheese slice, pickles, a scoop of hummus…): put on the burger / pita, or back in its pan
  | { t: 'bottle'; l: Layer } // a squeeze bottle (ketchup, mustard, tahini, amba, schug) lifted from its pan: a squeeze on the burger / pita uses one portion; back in its pan after (nobody holding it = it's home)
  | { t: 'flatbread' } // a plain pita from the pile (laid open on the paper on the pita board)
  | { t: 'kit'; s: import('../data/menu').KitSupply; n?: number } // the kitchen's own tray / crate of s (patties, fries bags…): what it holds is the truck's stock of s (n = a copy for the view). Picked up, a left click at a machine puts one unit in
  | { t: 'pita'; layers: Layer[]; bit?: boolean } // a wrapped pita (falafel), ready to serve
  | { t: 'cup'; ice: boolean; flavor: Flavor | null; fill: number; iceK?: number } // iceK = how much ice is in it so far (0..1, user s42: the ice tap takes time; ice = full)
  | { t: 'cone'; flavor: Flavor | null; fill: number }
  | { t: 'box'; supply: Supply; n?: number } // a supply carton holding n units (absent = full: SUPPLIES[supply].qty)
  | { t: 'extinguisher' }
  | { t: 'tray'; items: string[]; who: string } // staff meal: a crew member's order on a tray (who = their pid)
  | { t: 'stray' } // (user s50) an empty serving tray from the stack beside the pass: put on the pass, the receipt goes on it
  | { t: 'trashbag'; n: number } // (user s50) the full bag out of the kitchen's trash, for the big bin outside
  | { t: 'slip'; tk: number; want: string[]; go?: ToGo } // an order slip from the kitchen printer (ticket tk; want = its menu ids; go = takeaway)
  | { t: 'order'; tk: number; want: string[]; items: Item[]; go?: ToGo; by?: string } // on the pass: a tray with the slip standing on its edge and the food put on it (go: a paper bag instead; by = who put the last thing on: the customer's pickup scores for them)
  | { t: 'spray'; n: number; s: number } // staff meal: a spray can (n graffiti left; s = the next stencil)
  | { t: 'throw'; what: Throwable; n: number } // staff meal: things to throw (from the baskets outside), n in the hand
  | { t: 'mop' }
  | { t: 'rifle' } // the sniper rifle (upgrade): hangs on its rack inside the back door, shoots the seagulls
  | { t: 'gun'; g: import('../data/layout').GunKind }; // staff meal: a gun from the shooting range's table
/** The machines whose cooking vessel is carried around (station ids): the two fryers' baskets, the falafel fryer's
 *  spider, the shawarma spit's pan. Nobody holding it = it's on its machine. */
export type VesselHome = 'fryer0' | 'fryer1' | 'ffryer' | 'spit';
/** A takeaway order: a customer at the hatch who takes it away ('bag') or a delivery courier ('courier'). */
export type ToGo = 'bag' | 'courier';
/** Staff meal: what can be thrown (tomatoes / eggs splat, the junk lands and can be picked up and thrown again). */
export type Throwable = 'tomato' | 'egg' | 'chicken' | 'roll' | 'flipflop' | 'balloon' | 'can' | 'burger'; // can / burger: thrown by an ars (a rowdy customer)
export const JUNK: Throwable[] = ['chicken', 'roll', 'flipflop', 'balloon'];
/** Something flying (thrown): its path is a pure arc from where / when it was thrown (x, y, z world, t0 sim time). */
export interface Shot { id: number; what: Throwable; x: number; y: number; z: number; vx: number; vy: number; vz: number; t0: number; by: string; inside?: boolean }
/** A splat left by a shot: on the truck (n = the surface's outward normal axis) or on the promenade ('y'). World xyz. */
export interface Splat { id: number; what: 'tomato' | 'egg' | 'balloon'; x: number; y: number; z: number; n: 'x' | '-x' | 'z' | '-z' | 'y'; rot: number }

/** The staff-meal football (world xyz; inside = in the kitchen, through the hatch; goal = seconds left in the net). */
export interface Ball { x: number; y: number; z: number; vx: number; vy: number; vz: number; by?: string; inside?: boolean; goal?: number; spin?: number } // spin: curl (m/s² sideways)
/** A graffiti on the truck: stencil s, the sprayer's colour c, on the face n (outward normal), world xyz. */
export interface Graffiti { id: number; x: number; y: number; z: number; n: 'x' | '-x' | 'z' | '-z'; s: number; c: number; by: string }
export const STENCILS = ['mustache', 'heart', 'stinks', 'crown', 'skull', 'name'] as const;

export interface GrillSlot { item: Extract<Item, { t: 'meat' }> | null; side: 1 | 2; burntFor: number; by?: string } // by = who put it on (the score: a burn is theirs)
/** An assembly tray by the counter (user s41): wrapping paper first, then the bottom bun on it, the toppings one by one
 *  from the hands, the top bun, and a click wraps the paper around it. */
export interface Board {
  paper?: boolean; // a sheet of wrapping paper is laid on the tray (absent in an older snapshot: a bun on it means paper)
  base: 'none' | 'bun'; layers: Layer[]; closed: boolean;
  bad: boolean; // a raw / burnt part is in the stack (the wrapped burger won't match a ticket)
  badIdx?: number[]; // which parts are bad (so taking them off fixes the build)
}
/** An item put down anywhere: on a counter (y = counter height) or the kitchen floor (y = 0). */
export interface Loose { id: number; item: Item; x: number; y: number; z: number; yaw: number; age?: number; starter?: boolean; on?: number } // starter: (old builds) a new truck's carton in the fridge, now Save.cabs; on = the id of the carton this one stands on
/** A stain / spill to mop (inside the kitchen or on the promenade). */
export interface Spill { id: number; x: number; z: number; inside: boolean; what: SpillKind }
export type SpillKind = 'soda' | 'ketchup' | 'oil' | 'food' | 'water' | 'tomato' | 'egg' | 'poop' | 'blood' | 'pee' | 'poo' | 'prints' | 'seeds'; // seeds = sunflower seed shells an ars spat; poo = a human one (a customer who couldn't wait); prints = brown shoe prints
/** A stall in the restroom (upgrade 'toilets'): who it's kept for (a customer id) and the messes left in it, oldest
 *  first (k = what, s = a seed for its look / place). */
export interface Toilet { busy?: number; mess: { k: MessKind; s: number }[] }
/** What a stall collects: pee on the floor, pee splashed on the walls / seat, toilet paper everywhere, poop on the seat,
 *  poop on the floor (flies), smears on the walls, smears on the outside of the door (+ the stink). */
export const MESS_KINDS = ['pee', 'splash', 'paper', 'poop', 'floor', 'smear', 'wall'] as const;
export type MessKind = typeof MESS_KINDS[number];

/** A seagull (from GULLS.level): flies in from the sea to food on the pass or a customer eating at a table, pecks for
 *  a moment, steals it and flies off. Shoo it (click) or shoot it (the rifle). Its position is a pure function of the
 *  sim time (gullAt), so every browser draws the same smooth flight from the snapshot. */
export interface Gull {
  id: number;
  ph: 'in' | 'perch' | 'away' | 'down' | 'dead';
  t0: number; dur: number; // this phase started at sim time t0 and lasts dur seconds
  p: number[]; // in / away: a cubic Bézier (4 × xyz); perch / dead: x, y, z, yaw; down: x, y, z, vx, vy, vz, floor y
  at: { k: 'pass'; i: number } | { k: 'table'; i: number; c: number }; // what it came for (c = the customer's id)
  loot?: Item | null; // flying off with it (in the beak)
  skeet?: boolean; // staff meal: launched from the shooting range's gull launcher (a target)
  inside?: boolean; // perched on the pass (inside the hatch): only the kitchen can shoo it
  poop?: number; // part of the way in at which it drops one (absent = it doesn't)
}
export interface Basket { state: 'empty' | 'cooking'; t: number; by?: string; f?: FryKind } // f = what's frying (absent = fries)
/** A well under the heat lamp (user s48: as many as the truck has fried sides, + the upgrade): n portions of f. */
export interface Well { n: number; f?: FryKind }
export interface Nozzle { cup: Extract<Item, { t: 'cup' }> | null; over: number; by?: string; run?: boolean } // by = who put the cup under it; run false = the cup stands there, not poured yet (user s50: a click pours)

export interface Player {
  id: string;
  name: string;
  color: number;
  x: number; z: number; yaw: number;
  moving: number; // 0 idle, 1 walk, 2 run (for animation)
  crouch?: boolean; // holding C: crouched (lower, slower; for the animation)
  held: Item | null;
  hold: { id: string; t: number } | null; // a held-down action (extinguishing)
  act: number; // last action time (animation)
  look?: import('../data/looks').Look; // the chef's customized look (absent = the slot's default)
  photo?: string; // the chef's Google account photo (locker door portrait; absent = a render of the look)
  emote?: { id: import('../data/emotes').EmoteId; t: number } | null; // a gesture / dance playing (emote wheel)
  cigs?: number; // cigarettes in this chef's pocket
  smoked?: number; // cigarettes lit this shift (capped by smokesPerShift)
  lastSmoke?: number; // sim time the last one was lit (smokeGap)
  smokeIn?: number; // seconds smoked inside the truck (the smoke detector)
  brk?: number; // seconds of the cigarette-break bonus left
  wet?: number; // sim time the sprinkler hit this chef (animation + drips)
  strikes?: number; // times caught smoking inside this shift
  penance?: { left: number; total: number } | null; // community service: butts left to pick up outside
  joints?: number; // joints in the pocket (found on the promenade)
  high?: number; // seconds of being high left (a joint smoked outside)
  giggle?: number; // seconds of a giggle fit left (high): the hands do nothing
  giggleAt?: number; // sim time the last giggle fit started (giggleGap)
  meal?: { seat: number; t: number; items: string[] } | null; // staff meal: sitting at a table (seat = table·2 + side), eating for t s
  ate?: boolean; // staff meal: finished their meal
  bot?: import('./bots').Bot; // staff meal: an NPC crew mate (a solo chef's crew), run by the sim
  slip?: number; // sim time this chef slipped on junk on the kitchen floor (on their back for STAFF.slipFor)
  shotAt?: number; // sim time of this chef's last rifle shot (GULLS.reload)
  custHits?: number; // customers this chef hit with the rifle this shift (REVENGE.accidents)
  dead?: { t: number; by: number; x: number; z: number } | null; // shot dead by a customer (by = id, x/z = the shooter): lying in the blood
  gunBan?: boolean; // shot a customer on purpose: no rifle until the shift ends
  sit?: number | null; // sitting: the crew caravan's couch (seat 0…2) or a cab seat (CAB_SEATS)
  sip?: number; // sim time this chef started drinking a coffee (the mug in the hand for CREW.drink s)
  caf?: number; // seconds of the coffee buzz left
  coffees?: number; // cups drunk this shift (CREW.perShift)
  lastCoffee?: number; // sim time of the last cup (CREW.gap)
  bld?: number; // the burger this chef is building (a loose sheet's id): a click on a pan puts the topping straight on it (user s45)
}
/** A joint a customer left on the promenade (anyone can pick it up by walking over it). */
export interface Joint { id: number; x: number; z: number; yaw: number }
/** A cigarette butt on the promenade: community service for pid (only they pick it up, by walking over it). */
export interface Butt { id: number; x: number; z: number; pid: string; yaw: number }

export type CustomerPhase = 'arrive' | 'queue' | 'wait' | 'served' | 'eat' | 'leave' | 'angry' | 'toilet';
/** A customer who needs the toilet: stall i (−1 = no restroom: the truck's wheel), to poop (poo) or pee. They walk a
 *  path of waypoints (x, z pairs; the current target is the customer's tx / tz), then: st 'go' → (the stall door: too
 *  gross? then they do it right there) → 'act' (t = when it started) → 'wash' at sink `sink` (some) → 'out' → home. */
export interface Wc { i: number; poo: boolean; st: 'go' | 'in' | 'act' | 'wash' | 'out'; path: number[]; t?: number; gross?: boolean; sink?: number }
export interface Customer {
  id: number;
  look: number; // seed for colour / size
  x: number; z: number; yaw: number;
  phase: CustomerPhase;
  tx: number; tz: number; // walking target
  patience: number; max: number;
  ticket: number | null;
  t: number; // time in phase
  spot: number; // queue index / waiting spot / table
  mood: number; // 0..1 happiness when served (for the emote)
  grumbled?: boolean; // already muttered about the wait
  joint?: boolean; // smokes a joint at the table after eating and leaves the rest on the ground
  hit?: number; // sim time a rifle shot hit them (they jump and walk off angry)
  wc?: Wc; // on the way to / in the toilet
  ars?: Ars; // a rowdy customer (sim/ars.ts)
  calmed?: number; // patience a dancing chef gave back (capped by ARS.calmCap)
  calmAt?: number; // sim time a dance last calmed them (the view: dancing along / a note bubble)
  togo?: boolean; // takes the order away (no table)
  courier?: boolean; // a delivery courier picking up an online order
  hi?: boolean; // the courier already called out his order at the hatch
  want?: string[]; // what they ask for at the register (user s45: a bubble over their head, typed into the register screen)
  pick?: number; // their tray / bag on the pass (slot) is ready: walking to the hatch to take it (user s45: no serve click)
  carry?: Item | null; // what they took from the pass (the view: the tray / bag in their hands)
  gun?: { pid: string; t0: number; n: number; tx: number; tz: number }; // hunted: shooting back at chef pid (t0 = the hit, n = shots fired, tx/tz = where they walk off to after)
}

/** A rowdy customer ("ערס"): st 0 = chill, 1 = loud (bangs on the counter, shouts), 2 = throwing, 3 = calm for good
 *  (slapped); next = sim time of his next bang / throw; seeds = piles of shells spat; thrown = things thrown;
 *  slap = sim time a chef slapped him (by = who), bang = sim time of the last bang (animation), said = sim time of
 *  his last line after a slap, cut = already cut the line. */
export interface Ars { st: 0 | 1 | 2 | 3; next: number; seeds: number; seedAt: number; thrown: number; slap?: number; by?: string; bang?: number; said?: number; cut?: boolean }

export interface Ticket {
  id: number;
  customer: number;
  items: string[]; // menu ids
  born: number; // shift time
  status: 'open' | 'served' | 'lost';
  t: number; // time since status change (UI animation)
  staff?: string; // a staff-meal order: the crew member's pid (customer = -1)
  togo?: ToGo; // takeaway: packed in a paper bag (a courier's online order or a customer's to go)
}

export interface Delivery { supply: Supply; eta: number }

export interface Stats { served: number; lost: number; income: number; tips: number; spent: number; items: number; stars: number[]; ars?: number; arsAt?: number; spoiled?: Partial<Record<Supply, number>> } // ars = rowdy customers this shift, arsAt = sim time the last one came

export interface Save {
  money: number; level: number; xp: number; day: number;
  rep: number; // the rating (★0-5) = average of the latest reviews; drives customers per hour + xp speed
  reviews?: Review[]; // newest last
  shiftType?: ShiftType;
  menuOff?: string[]; // the truck's dishes taken off the shift's menu (tablet → menu, prep only)
  dishes?: string[]; // (user s48) the dishes the truck has: the starters + the level cards' (absent = an old save: by its level)
  cards?: CardRound[]; // level-up choices still to make, oldest first (opts drawn when it comes up)
  stock: Record<Supply, number>;
  upgrades: string[];
  badges: string[];
  totals: { served: number; toasted?: number; fires: number; perfect: number; gulls?: number };
  parked?: string[]; // upgrades put aside while their part of the game is switched off (the falafel corner, PITA_ON)
  eq?: number; // 1 = the machines are bought on the tablet, 2 = the vegetables' pans too (older saves get what their level had, once), 3 = the toaster's speed tiers refunded, 4 = the 2nd assembly tray refunded (s46: no trays), 5 = level cards (s48: dishes from the level, the big menu board refunded, catch-up rounds)
  lastCook?: { id: string; n: string }; // the last staff meal's cook (pid + name): not drawn again in the next one
  starter?: number; // (old saves) a new truck's patties left in its one carton in the fridge: moved into `cabs` (s44)
  cabs?: Record<string, Item[][]>; // what's put away in the under-counter cabinets (user s44): cab id → its spots → a stack (top last)
  trash?: number; // (user s50) how full the kitchen's trash is (TUNING.trashMax = full)
  pans?: Record<string, Layer>; // (user s50) what's in each extra pan on the burger rack (bin_x0…): the product that went in first
}

/** A level-up's choice (user s48): 3 cards for the level reached (drawn when it's the next one to make). */
export interface CardRound { lvl: number; opts?: string[] }

/** A customer's review: written when they get their food (or leave angry). */
export interface Review { stars: number; text: string; name: string; day: number }

export type Phase = 'prep' | 'open' | 'closing' | 'staff' | 'summary';

/** The staff meal after closing: one chef (drawn at random) cooks for the crew, the others wait outside. It runs on a
 *  separate, free stock: the kitchen (stock + machines) is snapshotted at the start and put back at the end. */
export interface Staff {
  id: number; // this meal (the client credits its coins once per id)
  cook: string; // pid
  t: number; // seconds since it started
  sub: 'cook' | 'end' | 'podium'; // cooking / eating, then the ending (endT seconds of the outro), then the podium (endT seconds)
  endT: number;
  snap: string; // JSON of the kitchen before the meal (restored at the end)
  firstId: number; // ids from here on were made during the meal (loose items / spills to clear at the end)
  coins: Record<string, number>; // coins earned this meal, per pid
  log: Record<string, StaffLog>;
  awards?: Award[]; // the ending's awards (who did the most of what)
  votes: string[]; // pids who pressed "end shift"
  prankAt?: Record<string, number>; // sim time of each player's last paid prank (STAFF.prankGap)
  noiseAt?: Record<string, number>; // sim time of each player's last honk / bell ring (key: kind:pid)
}

/** A crew member's meal: the cook's dishes / tips / fines, everybody's prank coins and what they did (for the awards). */
export interface StaffLog { dishes: number; tips: number; fines: number; pranks: number; range?: number; hits?: number; goals?: number; graffiti?: number; swings?: number; joints?: number; noise?: number; slips?: number }
export type AwardStat = 'dishes' | 'range' | 'hits' | 'goals' | 'graffiti' | 'swings' | 'joints' | 'noise' | 'slips';
/** The ending's award: pid did the most of stat (n times). */
export interface Award { stat: AwardStat; pid: string; n: number }

export interface State {
  v: number; // schema version
  time: number; // seconds since the session started (sim time)
  phase: Phase;
  size: TruckSize; // S for 1-2 chefs, L for 3-4: chosen during prep from the crew size
  hour: number; // game clock
  save: Save;
  shift: Stats;
  players: Player[];
  customers: Customer[];
  tickets: Ticket[];
  nextId: number;
  ticketNum: number;
  spawnIn: number;
  hornAt?: Record<string, number>; // sim time of each chef's last honk from the cab's steering wheel
  courierIn?: number; // seconds until the next online (delivery) order
  grill: GrillSlot[];
  fire: { on: boolean; t: number; hp: number }; // hp = extinguish progress left (s)
  baskets: Basket[];
  frytray?: number; // (old states) portions waiting in the first well: now hold[0]
  nozzles: Record<string, Nozzle>;
  frytray2?: number; // (old states) the second well: now hold[1]
  hold?: Well[]; // the wells under the heat lamp (stations frytray, frytray2, frytray3, frytray4)
  doors?: Record<string, boolean>; // the doors under the counters that are open (layout DOORS; user s50: a click opens, walking away shuts)
  iceTap?: { cup: Extract<Item, { t: 'cup' }> | null; by?: string; run?: boolean }; // the fountain's ice tap (user s42: ice first, every drink needs it; s50: run false = waits for a click)
  pita: { open: boolean; layers: Layer[]; paper?: boolean; wrapped?: boolean }; // the falafel corner's board: wrapping paper (paper), an open pita on it being filled
  ffryer: { state: 'empty' | 'cooking'; t: number }; // the round falafel fryer
  fballs: number; // portions of fried balls waiting in the balls pan
  spit?: { meat: number; t: number }; // the shawarma spit: portions left on the cone (0 = empty), seconds its outside has roasted since the last shave
  shaw?: number; // portions of shaved shawarma waiting in its pan
  softserve: { cone: Extract<Item, { t: 'cone' }> | null; flavor: Flavor; cup?: Extract<Item, { t: 'cup' }> | null }; // cup: a milkshake filling (user s48)
  pass: (Item | null)[];
  slips?: number[]; // order slips waiting in the kitchen printer (ticket ids, oldest first)
  loose: Loose[]; // items put down anywhere (counters / floor)
  tables: { dirty: boolean }[]; // dining tables on the promenade (dirty after a customer ate)
  spills: Spill[];
  toilets?: Toilet[]; // the restroom's stalls (upgrade 'toilets'): STALLS in the layout
  butts?: Butt[];
  joints?: Joint[];
  mopHome: boolean;
  drops: (Supply | null)[]; // boxes lying at the back door
  dropN?: number[]; // units left in each of those boxes (absent = full)
  deliveries: Delivery[];
  extinguisherHome: boolean;
  coffee?: { t: number; pid: string } | null; // the crew caravan's coffee machine: brewing for pid since t (ready after CREW.brew)
  tv?: number; // the caravan's TV channel (0 / absent = off)
  radio?: { on: boolean; st: number }; // the caravan's radio: on, tuned to STATIONS[st] (what plays = onAir(station, time))
  rifleHome?: boolean; // the rifle is on its rack (absent = yes)
  gulls?: Gull[];
  range?: { down: Record<number, number>; holes: { x: number; y: number; z: number }[]; launchAt?: number } | null; // staff meal shooting range: targets knocked down (index → sim time), bullet holes in the bullseye, the last gull launch
  gullIn?: number; // seconds until the next seagull comes
  events: SimEvent[]; // this step's events (sounds / toasts / fx); cleared every step
  shots?: Shot[]; // staff meal: things in the air
  splats?: Splat[]; // staff meal: tomato / egg / water splats on the truck and the promenade (washed off at the end)
  ball?: Ball | null; // staff meal: the football on the promenade
  graffiti?: Graffiti[]; // staff meal: sprayed on the truck (washed off at the end)
  rock?: { a: number; v: number; peak?: number } | null; // staff meal: the truck rocking (roll angle, rad: + = the roof to the south / hatch side; v rad/s; peak = the last big swing's angle)
  staff?: Staff | null; // the staff meal (phase 'staff'; kept through the summary for its coins)
  admin?: import('./admin').AdminMods; // admin changes to the rules (absent = normal game)
  pstats?: Record<string, PStat>; // this shift: what each chef did (sim/score.ts), by pid (kept if they leave)
  result?: StageResult | null; // the stage's ranking (made when the podium starts; the summary + the leaderboard)
  tname?: string; // the host's truck name (for the leaderboard)
}

/** What a chef did this shift: how many of each scored thing (SCORE), money they took at the pass, and who they are
 *  (name / colour / origin, so it stays if they leave). */
export type ScoreKey = keyof typeof SCORE;
export type PStat = { n: string; c: number; o?: string; cash?: number } & { [K in ScoreKey]?: number };
/** One chef's stage: place, points (shift sp + staff meal mp = pts), the counts, their meal. */
export interface ResRow {
  pid: string; n: string; c: number; o?: string; bot?: boolean; gone?: boolean; // gone: left before the end
  place: number; pts: number; sp: number; mp: number;
  k: { [K in ScoreKey]?: number }; cash: number;
  m?: { cook: boolean; coins: number; aw?: AwardStat[] } & Partial<StaffLog>;
  prize?: number; // the 1st place's coins
}
/** The end of a stage (a shift + its staff meal): the team's numbers and every chef's row, best first. */
export interface StageResult {
  id: number; at: number; day: number; lvl: number; sh: ShiftType; truck?: string; adm?: boolean;
  team: { served: number; lost: number; income: number; tips: number; stars: number };
  rows: ResRow[];
}

export type SimEvent =
  | { e: 'toast'; text: string; kind?: 'good' | 'bad' | 'info' }
  | { e: 'fx'; fx: 'sizzle' | 'flip' | 'ding' | 'burn' | 'fire' | 'fireOut' | 'cash' | 'pour' | 'fry' | 'wrap' | 'trash' | 'angry' | 'levelup' | 'order' | 'box' | 'print' | 'sheet' | 'squirt' | 'door'; at?: string; pid?: string }
  | { e: 'badge'; id: string }
  | { e: 'level'; level: number }
  | { e: 'card'; id: string; pid: string } // a level card was picked (by pid; in co-op the host)
  | { e: 'cardAsk'; pid: string } // pid tried to open the hatch with a level card still to choose: their card screen opens
  | { e: 'review'; review: Review }
  | { e: 'resize'; size: TruckSize } // the truck changed size: everybody goes back to a spawn point
  | { e: 'smokeAlarm'; pid: string } // the smoke detector beeps (someone smokes inside)
  | { e: 'sprinkler'; pid: string; hx: number; kx: number; kz: number; strike: number } // the ceiling sprinkler (head at x = hx) soaks pid, who flies back along kx, kz (strike ≥ 2: then thrown out)
  | { e: 'butt'; pid: string; x: number; z: number; left: number } // a butt picked up (left = still to go)
  | { e: 'coffee'; pid: string; secs: number } // pid drank a coffee in the crew caravan: the buzz
  | { e: 'break'; pid: string; secs: number } // pid finished a cigarette outside: a break bonus
  | { e: 'joint'; pid: string; x: number; z: number } // pid found a joint on the promenade
  | { e: 'stoned'; pid: string } // pid finished a joint (outside): high
  | { e: 'staff'; what: 'start' | 'order' | 'served' | 'sit' | 'ate' | 'end' | 'vote'; pid?: string; cook?: string; awards?: Award[] }
  | { e: 'coins'; pid: string; n: number; why: 'dish' | 'late' | 'trash' | 'fire' | 'bite' | 'joint' | 'truck' | 'cook' | 'inside' | 'mate' | 'rock' | 'goal' | 'graffiti' | 'ballIn' | 'award' | 'range' | 'podium' }
  | { e: 'throw'; pid: string; what: Throwable } // pid threw something (arm animation)
  | { e: 'hit'; pid: string; by: string; what: Throwable; face: boolean; x: number; y: number; z: number } // a shot hit a chef (face: in the head)
  | { e: 'splat'; what: Throwable; x: number; y: number; z: number; where: 'truck' | 'ground' | 'inside' } // a shot landed (fx)
  | { e: 'slip'; pid: string; rock?: boolean } // pid slipped on junk on the kitchen floor (rock: knocked over by the rocking truck)
  | { e: 'goal'; pid?: string; goal: number } // a goal! (pid = the scorer)
  | { e: 'kick'; pid: string; x: number; y: number; z: number; hard: boolean; pw?: number; chip?: boolean } // the ball was kicked (pw: power 0..1)
  | { e: 'ballIn'; pid?: string } // the ball flew into the kitchen through the hatch
  | { e: 'honk'; pid: string; cab?: boolean } | { e: 'bell'; pid: string } // staff meal noise: the horn, the order bell
  | { e: 'spray'; pid: string; x: number; y: number; z: number } // a graffiti sprayed
  | { e: 'rock'; what: 'start' | 'fall' | 'out' | 'spill'; x?: number; y?: number; z?: number } // staff meal: the truck rocks hard (start), something slid off a counter / the pass (fall), out through the hatch (out), a cup splashed (spill)
  | { e: 'gull'; what: 'land' | 'steal' | 'shoo' | 'hit' | 'poop' | 'gone'; id: number; x: number; y: number; z: number; pid?: string; where?: 'pass' | 'table'; loot?: string }
  | { e: 'shot'; pid: string; ox: number; oy: number; oz: number; x: number; y: number; z: number; hit: 'gull' | 'cust' | 'wall' | 'ground' | 'none' | 'target'; gun?: import('../data/layout').GunKind; k?: number } // a rifle / range gun shot (tracer from o to x, y, z; k = the pellet, the sound plays for 0)
  | { e: 'target'; pid: string; i: number; x: number; y: number; z: number; ring?: number } // a range target hit (i = RANGE_TARGETS index; ring: the bullseye's 1-3)
  | { e: 'launch'; pid: string } // the range's gull launcher fired
  | { e: 'custHit'; pid: string; id: number; hunt?: boolean; warn?: boolean } // a rifle shot hit a customer (hunt: they shoot back; warn: the accident, a warning)
  | { e: 'gunshot'; id: number; pid: string; x: number; y: number; z: number; tx: number; ty: number; tz: number } // a hunted customer fires at chef pid
  | { e: 'killed'; pid: string; by: number; fine: number } // a customer shot chef pid dead
  | { e: 'respawn'; pid: string } // back from the dead (in the kitchen)
  | { e: 'wc'; what: 'act' | 'done' | 'gross' | 'wild' | 'clean' | 'wash' | 'door'; i: number; id?: number; poo?: boolean; x?: number; z?: number } // the restroom: a customer starts / finishes in stall i (poo or pee; flush), found it gross / does it on the truck (i = −1), washes hands, walks through the door; a chef cleaned one mess
  | { e: 'say'; id: number; text: string; tone?: 'good' | 'bad' | 'info' } // customer id says a line: a speech bubble over their head (not a toast)
  | { e: 'ars'; what: 'come' | 'cut' | 'bang' | 'throw' | 'slap' | 'curse' | 'sorry' | 'dance' | 'happy' | 'back' | 'kick' | 'finger'; id: number; pid?: string; x: number; z: number; k?: number } // a rowdy customer (k = which slap sound / line)
  | { e: 'high'; pid: string; what: 'munch' | 'giggle' | 'pour'; item?: 'burger' | 'fries' | 'pita' } // being high went wrong for pid
  | { e: 'podium' } // the podium starts (the stage's ranking is in S.result)
  | { e: 'toss'; from: string; item: Item } // (user s50) something flies from a station into the kitchen's trash (a burnt patty scraped off the grill)
  | { e: 'add'; pid: string; from: string; to: string; l: Layer | 'bun' } // a click on a pan put l straight onto the burger / pita being built (from = the pan's station, to = `L<id>` / 'pboard': the view flies a piece over)
  | { e: 'pickup'; id: number; tk: number; slot: number } // customer id took their tray / bag (ticket tk) off the pass
  | { e: 'fix'; pid: string; slot: number; k: number; i: number; l: Layer; to: 'pan' | 'hand' | 'trash' | 'poof'; ok?: boolean }; // pid pulled layer l out of a wrong dish (item k on the tray in pass slot `slot`): back to its pan / into the hand / the trash / a sauce gone (ok: the dish is right now)

export type Action =
  | { a: 'use'; id: string; alt?: boolean } // id = station id, or `L<n>` for a loose item
  | { a: 'place'; x: number; z: number } // put the held item down at a free spot
  | { a: 'holdStart'; id: string }
  | { a: 'holdEnd' }
  | { a: 'cart'; items: Partial<Record<Supply, number>>; ups?: string[] } // the tablet's cart ordered: cartons per product + upgrades (all of it or nothing)
  | { a: 'flavor'; flavor: Flavor }
  | { a: 'nextDay' }
  | { a: 'shift'; type: ShiftType } // choose the shift type (prep only)
  | { a: 'menu'; id: string; on: boolean } // put a dish on / take it off the shift's menu (prep only)
  | { a: 'staffOrder'; items: string[] } // staff meal: this player's order (from the kiosk / the register)
  | { a: 'staffEnd' } // staff meal: vote to end the shift (after STAFF.skipAfter)
  | { a: 'kick'; dx: number; dy: number; dz: number; pw?: number; chip?: boolean; curl?: number } // staff meal: kick the ball along the aim (pw = charge 0..1, chip = right button, curl = A / D −1..1)
  | { a: 'spray'; dx: number; dy: number; dz: number } // staff meal: spray a graffiti where the eye ray hits the truck
  | { a: 'throw'; dx: number; dy: number; dz: number } // throw the held throwable along this aim (camera direction)
  | { a: 'shoot'; ox: number; oy: number; oz: number; dx: number; dy: number; dz: number } // the rifle: a shot from the eye (o) along the aim
  | { a: 'stand' } // get up from the couch
  | { a: 'radio'; do: 'on' | 'off' | 'next' | 'prev' | 'tune'; st?: number } // the caravan's radio (from its focus panel)
  | { a: 'emote'; id: string | null } // play a gesture / dance from the emote wheel (null = stop)
  | { a: 'order'; items: string[]; go?: boolean } // the register screen (user s45): the order typed in for the customer at the register (go = to go; refused unless it's what they asked for)
  | { a: 'fix'; slot: number; k: number; i: number } // a wrong dish on a tray (pass slot, item k): pull out its layer i (only a red one: extra / raw / burnt)
  | { a: 'card'; id: string } // the level-up choice (user s48): one of the current round's cards (solo: the chef, co-op: the host)
  | { a: 'look'; look: unknown; photo?: unknown }; // the player changed their look at the locker (validated by cleanLook) / joined with their Google photo (cleanPhoto)
