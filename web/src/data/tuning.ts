// Every timing / balance number in one place, so the screenshots of the original can be matched fast.
// Seconds are real seconds unless noted.

export const TUNING = {
  // --- shift clock (game hours) ---
  shiftStart: 16, // the hatch opens at 16:00
  shiftEnd: 24, // closes at midnight
  sunset: 19.25, // promenade lights on
  lastOrder: 23.5, // no new customers after this
  secsPerHour: 55, // 8 game hours ≈ 7.3 real minutes

  // --- grill (per side) ---
  pattyCook: 9, // one side (the flip bar); ready = 2 × this, both sides together (user s41b)
  pattyBurn: 7, // a side down past cook by this, or the total past ready by this = burnt
  baconCook: 5,
  baconBurn: 4, // (s41b: one side down 9 s = burnt, before the 10 s of ready: bacon gets flipped too)
  fireAfterBurnt: 5, // a burnt thing left on the grill this long → grill fire (user s50: was 9, nobody saw a fire)
  extinguish: 2.2, // seconds of spraying to put a fire out

  // --- fryer ---
  fryCook: 12, // user s40: longer than it was (8)
  fryBurn: 10,
  portionsPerBasket: 4, // one frozen bag = one basket = a tray of this many portions
  frytrayMax: 12, // portions a heat-lamp holding well takes (3 baskets)
  // nuggets / onion rings (user s48, level cards): the same fryer baskets, the same wells under the heat lamp
  nuggetsCook: 10, nuggetsBurn: 9, nuggetsPortions: 3, // a bag = a basket = 3 boxes of 6
  ringsCook: 8, ringsBurn: 8, ringsPortions: 4,

  // --- drinks / ice cream ---
  iceFill: 1.6, // s under the ice tap until the cup is full of ice (user s42: ice first, then the drink)
  pour: 4.2, // s under a drink tap (longer than the ice)
  overflow: 5, // left under the nozzle this long after full → spills (cup lost)
  ice: 0.6,
  softServe: 3,
  shake: 4.5, // s a milkshake takes to fill a cup at the soft serve machine (user s48)

  // --- customers ---
  queuePatience: 80, // waiting to order at the hatch (user s50: was 50, too short)
  foodPatienceBase: 110, // waiting for food after ordering (user s50: was 75)
  foodPatiencePerItem: 25, // (was 18)
  spawnEvery: [26, 14] as [number, number], // seconds between customers: [quiet, rush]; rush around sunset
  // user s50: "at the first level there are quite many": the gap between customers is × (1 + slowK) at level 1, back
  // to × 1 at level slowTo
  spawnSlowK: 0.7, spawnSlowTo: 6,
  trashMax: 12, // things the kitchen's trash takes before its bag has to go out to the big bin (user s50)
  reviewToast: 6, // s a customer's review stays at the top of the screen (user s50: was 2.3)
  maxQueue: 5,
  maxWaiting: 6,
  itemsPerOrder: [1, 3] as [number, number], // grows with level up to 4
  // order changes (user s46): a burger / pita line gets one or two changes (without X / extra X / add X) this often;
  // a drink is ordered without ice this often; every change gives the customer this much more patience (s)
  modChance: 0.3, modTwo: 0.3, modAdd: 0.45, noIce: 0.15, modPatience: 4,

  // --- money / xp ---
  startMoney: 120,
  tipMax: 0.5, // fraction of the price at full patience
  xpPerOrder: 12,
  xpPerItem: 4,
  // levels come slowly (≈ 3 shifts per level around level 10); the rating multiplies the xp you earn
  xpFor: (level: number) => Math.round(60 * Math.pow(level, 1.5)), // xp needed to go from level → level+1
  xpRatingMul: (rating: number) => 0.6 + rating * 0.16, // ★0 → ×0.6, ★3 → ×1.08, ★5 → ×1.4
  xpShiftBonus: 40, // end of shift: × average stars of the shift
  // --- rating (reviews) ---
  reviewsKept: 40, // the rating is the average of the last N reviews
  ratingStart: 3,
  maxLevel: 20,

  // --- chores ---
  cleanTable: 1.3, // seconds of wiping
  mopSpill: 1.6,
  thawWarn: 45, // a frozen box (patties / bacon / fries / ice-cream mix) left outside this long starts to thaw
  thawSpoil: 120, // … and is thrown away after this long
  dirtyPenalty: [2, 4] as [number, number], // dirty tables + spills ≥ n → every review −0.5 / −1 ★
  spillEvery: 420, // seconds (on average) between random kitchen spills during a shift

  // --- falafel corner ---
  falafelCook: 10, // seconds a batch of balls fries in the round fryer (s40: was 7, like the fries)
  falafelBurn: 10, // … then this long until they burn
  falafelBatch: 3, // pitas' worth of balls one batch makes (1 falafel mix)
  fballsMax: 9, // the balls pan holds this many portions
  // --- shawarma spit (level 18) ---
  spitPortions: 12, // portions one cone of meat gives
  spitCook: 10, // seconds the outside of the cone roasts until it can be shaved (again)
  spitBurn: 16, // … then this long until that outer layer chars (shaved burnt = the trash)
  shaveBatch: 3, // portions one shave takes off (into the shawarma pan)
  shawMax: 9, // the shawarma pan holds this many portions

  // --- smoking (a crew break: emote wheel → cigarette) ---
  smokesPerShift: 3, // cigarettes one chef may light in a shift
  smokeGap: 90, // seconds between two cigarettes
  breakBuff: [45, 30, 15] as number[], // seconds of "break" after a whole cigarette smoked OUTSIDE: 1st / 2nd / 3rd of the shift
  breakSpeed: 1.15, // walk / run × while on a break
  breakChores: 1.3, // wipe / mop / extinguish × while on a break
  detectAfter: 1.2, // seconds smoking inside the truck before the smoke detector beeps
  sprinklerAfter: 1.1, // … then the ceiling sprinkler finds the smoker and shoots
  knock: 11, // m/s the water jet throws the smoker back (they fly, land on their back, get up: FLUNG_T in bean.ts)
  knockUp: 4.6, // m/s up
  jetFor: 1.4, // seconds the jet keeps shooting (and pushing) the smoker
  // 2nd time in a shift and on: thrown out of the truck to pick up cigarette butts on the promenade ("community
  // service"); the pocket is confiscated, no more smoking this shift, the truck is locked for them until it's done
  penanceButts: [8, 12] as number[], // butts to pick up: 2nd strike, 3rd+
  // --- joints: customers who ate at a table sometimes leave one on the ground; walk over it to pocket it, smoke it
  // OUTSIDE (emote wheel) to get high: slower, floaty steering, a swaying / colourful view, slower chores
  jointChance: 0.2, // per customer who eats at a table (they light it after the meal: JOINT_AT s in, see the view)
  jointsMax: 3, // joints lying on the promenade at most
  highPerJoint: 90, // seconds of high a whole joint gives (stacks)
  highMax: 200, // seconds of high at most
  highSpeed: 0.8, // walk / run × at full high
  highChores: 0.75, // wipe / mop / extinguish × while high
  highFull: 60, // seconds of high left at which the effects are at full strength (they fade out below)
  // … and it makes the work harder, only for the high chef (every chance is at full high, scaled down by highK):
  munchRate: 0.08, // per second carrying a finished burger / fries / pita: takes a bite (bitten = no tip, −1★)
  giggleRate: 0.025, // per second: a giggle fit (the hands do nothing for a moment)
  giggleFor: 1, // seconds a giggle fit lasts
  giggleGap: 15, // seconds at least between two giggle fits
  highPour: 0.6, // the high chef's cup fills (1 + highPour)× faster at the nozzle …
  highOverflow: 0.55, // … and overflows after overflow × (1 − highOverflow)
  evictAfter: 2.3, // seconds after the jet before the smoker is put outside

  // --- deliveries ---
  deliveryTime: 14, // seconds from buying to the box at the back door

  // --- player ---
  walk: 2.5, // m/s (user s39: 3.4 was much too fast in the small kitchen)
  run: 3.9,
  crouchSpeed: 0.45, // walk × while crouching (C)
  carryHeavy: 0.75, // speed factor while carrying a supply box
  reach: 1.7, // interact distance (m)
};

/** Shift types (the original has morning / evening / 24h; best guess at hours and unlock levels).
 *  Hours past 24 are the next day (the 24h shift runs 06:00 → 06:00). rushes = [centre hour, width, strength]. */
export type ShiftType = 'evening' | 'morning' | 'allday';
export const SHIFTS: Record<ShiftType, { start: number; end: number; lastOrder: number; level: number; pay: number; rushes: [number, number, number][] }> = {
  evening: { start: 16, end: 24, lastOrder: 23.5, level: 1, pay: 1, rushes: [[19.5, 1.3, 1], [22, 0.8, 0.7]] },
  morning: { start: 7, end: 15, lastOrder: 14.5, level: 3, pay: 1, rushes: [[8.5, 1, 0.7], [12.5, 1.2, 1]] },
  allday: { start: 6, end: 30, lastOrder: 29.5, level: 12, pay: 1.25, rushes: [[8.5, 1, 0.6], [12.5, 1.2, 0.9], [19.5, 1.3, 1], [22, 0.8, 0.7], [25.5, 1, 0.4]] },
};

/** Each chef's own score for a shift (sim/score.ts): points for every thing they did (count × this). The shift's
 *  points + the coins they made in the staff meal = their score for the stage (the podium, the leaderboard). */
export const SCORE = {
  orders: 4, // took an order at the register
  served: 6, // handed an order out at the pass
  burgers: 8, // wrapped a burger (built right)
  pitas: 8, // wrapped a pita
  grill: 2, // took a patty / bacon off the grill done right
  fries: 4, // lifted a basket of fries in time
  fried: 4, // falafel balls / shaved shawarma in time
  drinks: 3, // a full drink / ice-cream cone
  clean: 3, // wiped a table, mopped a stain, cleaned a toilet mess
  fires: 12, // put out a grill fire
  boxes: 2, // unpacked a delivery box
  gulls: 3, // shooed / shot a seagull
  calm: 6, // slapped a rowdy customer quiet
  burnt: -3, // let something burn (the one who put it on)
  wrong: -4, // wrapped a wrong / raw / burnt build
  trash: -2, // threw food in the trash
  smokeIn: -10, // caught smoking inside
  custShot: -15, // shot a customer
  dead: -5, // got shot dead
  bitten: -5, // took a bite out of an order (munchies)
};
/** The podium at the very end of the stage (after the staff meal's ending, before the summary): the crew on blocks
 *  1-2-3, the 4th beside them, dropping in from the 4th up to the 1st, points under each; the 1st wins coins. */
export const PODIUM = {
  t: 13.5, // seconds of the podium before the summary
  fadeIn: 1.1, // from black (the staff meal's ending faded out)
  rise: [0.5, 1.7], // the blocks grow out of the ground
  drop: [2.1, 3.4, 4.7, 6.2], // the 4th, 3rd, 2nd, 1st drop in (s)
  fall: 0.55, // seconds of the drop
  fadeOut: 12.3, // to black again → the summary
  prize: 20, // coins for the 1st (only with 2+ real players)
  heights: [0.95, 0.66, 0.42, 0], // standing height of the 1st, 2nd, 3rd, 4th (on the ground)
};

/** The staff meal after closing (one chef cooks for the crew on a free, separate stock; personal coins). */
export const STAFF = {
  maxItems: 3, // items per crew order …
  maxMains: 2, // … of them burgers / pitas at most
  stock: 99, // every pan / bin during the meal (the real stock is put back after)
  skipAfter: 300, // seconds before the "end shift" button works
  eatFor: 15, // seconds sitting at a table to finish a meal
  outro: 13, // seconds of the ending (the crew lines up and dances, the awards, the truck's lights go off) before the summary
  outroAwards: [1.6, 8.6], // the awards are shown over this part of the ending (s) …
  outroLights: 9, // … then the lights go off one by one, the shutter comes down …
  outroFade: 11.5, // … and it fades to black
  payAward: 3, // coins for each award
  hatchReach: 3.2, // a crew member must stand this close to the hatch to take their tray
  // the cook's pay, per order
  payItem: 4, // coins per item served
  fastSecs: 60, // full speed tip when served within this many seconds of ordering …
  lateSecs: 180, // … falling to none here; later than this = a fine
  tipMax: 0.5, // speed tip = payItem × items × tipMax at best
  fineLate: 2, // served after lateSecs
  fineTrash: 1, // food thrown in the trash during the meal
  fineFire: 3, // the grill caught fire
  fineBite: 2, // served a bitten order (munchies)
  // the others: a little for every bit of fun (capped per meal)
  payJoint: 2, // a joint smoked outside
  othersCap: 25,
  // stage 2: the prank baskets outside (tomatoes, eggs, junk, joints) — throwing at / into the truck
  ammo: { tomato: 4, egg: 3 } as Record<string, number>, // taken from the basket in one go (junk: one piece)
  throwSpeed: 11.5, // m/s along the aim …
  throwLoft: 0.16, // … tilted up a bit (an underarm lob, so a straight aim still arcs)
  gravity: 9.8,
  shotLife: 4, // a shot that hits nothing in this many seconds is gone
  payHitTruck: 1, // a splat on the truck
  payHitCook: 3, // hit the cook
  payHitMate: 1, // hit another crew member
  payInside: 2, // a splat / a piece of junk inside the kitchen (through the hatch / the back door)
  prankGap: 1.2, // seconds between paid pranks per player (no spamming for coins)
  splatsMax: 40, // splats on the truck / promenade (the oldest go)
  junkMax: 10, // junk lying around (inside + outside); a new piece over it makes the oldest vanish
  slipFor: 2.1, // stepping on junk on the kitchen floor: on your back for this long (= the Flung clip) …
  slipGap: 4, // … then safe from slipping again for this long
  faceFor: 6, // a hit in the face: the splat stays on the screen this long
  payRock: 1, // stage 3: every big swing of the truck, for each one pushing it
  payGoal: 3, // a goal (the last one to kick the ball)
  payGraffiti: 2, // a graffiti on the truck
  payBallIn: 2, // the ball into the kitchen through the hatch
  sprayUses: 4, // graffiti per spray can
  graffitiMax: 16, // on the truck at once (the oldest is painted over)
  sprayReach: 2.6, // how far from the truck you can spray
  hornGap: 0.7, // seconds between honks / bell rings per player
  bellGap: 0.25,
};

/** Staff meal football: a ball on the promenade, two goals. Kicked by walking / running into it, or a left click. */
export const BALL = {
  r: 0.11,
  // a kick (s34b): hold the button to charge (pw 0..1), release = kick along the aim
  kickMin: 4.5, // m/s: a tap = a pass …
  kickMax: 17, // … a full charge = a rocket
  charge: 0.9, // seconds of holding for a full kick
  driveUp: [0.6, 6], // a shot's lift (m/s up), from a flat to a steep aim (× 0.5..1 with the power)
  chipK: 0.6, // right button = a chip: this much of the speed forward …
  chipUp: [4.5, 9.5], // … and this much up (by power)
  curl: 9, // m/s² sideways at full curl (A / D held while kicking), fading with spinDecay
  spinDecay: 1.3,
  dribble: 1.3, // running into the ball: it is pushed this much faster than the chef (× walk / run speed) → stays close
  dribbleBall: 0.62, // how much the touch follows where the chef faces (vs straight away from the chef)
  kickReach: 1.3, // m from the ball
  roll: 0.85, // rolling friction (per second, exponential)
  bounce: 0.5, // off the ground …
  wall: 0.6, // … and walls / posts
  goalWait: 2.8, // seconds in the net before it goes back to the middle
};

/** Staff meal, stage 3: rocking the truck. The crew holds E at the push spots on its long sides; each pusher shoves
 *  while the truck swings away from them, so it pumps up like a swing. Angles in radians (roll about the long axis). */
export const ROCK = {
  period: 1.5, // seconds for one full swing (the springs of the truck)
  damp: 0.9, // how fast it settles once nobody pushes
  push: 0.55, // shove per pusher (rad/s²) while it swings away from them
  max: [0, 0.022, 0.065, 0.1, 0.13], // the most it can swing with 0, 1, 2, 3, 4 pushers (one alone hardly moves it)
  bigAt: 0.05, // a swing this big pays the pushers (STAFF.payRock) and is "rocking" (toast for the cook)
  slideAt: 0.04, // over this, loose things on the counters slide down the tilt …
  slide: 9, // … at (tilt − slideAt) × this m/s (and fall off an edge: onto the floor, or out through the hatch)
  passAt: 0.075, // over this, things on the pass can slide off (a chance per second each) …
  passRate: 0.35,
  cupAt: 0.07, // … and a cup under a nozzle splashes over (a chance per second; it loses some of its drink)
  cupRate: 0.4,
  cupLoss: 0.35,
  knockAt: 0.11, // a swing this big (3+ pushers) can knock the cook off their feet …
  knockChance: 0.3, // … at each peak
  drift: 5, // the cook slides along the floor: tilt × this m/s (client)
  camRoll: 0.45, // the cook's camera rolls by this part of the tilt (the rest shows as the kitchen tilting)
};

/** Staff meal, stage 5: the NPC crew mates of a solo chef (1-3 bean characters who order and make trouble). */
export const BOTS = {
  count: [1, 3], // how many come
  speed: 0.85, // × the chefs' walk / run speed
  colors: [0x2f7bff, 0x38c35a, 0xff5fb0],
  aimError: 0.12, // how far off their throws go (direction noise)
  throwGap: [1.2, 2.4], // seconds between throws
  pushFor: [6, 11], // seconds of pushing the truck
  helpPush: 0.65, // the chance an idle mate comes to help push
  giveUp: 25, // seconds on one prank before trying something else
};

/** Seagulls (backlog 12): from `level` on they fly in from the sea during the shift, land by food (the pass inside
 *  the hatch, a customer eating at a table), peck for a while, steal it and fly off. Shoo one (click on it) or shoot
 *  it with the sniper rifle (upgrade `rifle`). */
export const GULLS = {
  level: 3, // the first shift they come
  every: [70, 30] as [number, number], // seconds between gulls: at `level` → at level 14+
  max: [1, 3] as [number, number], // in the air / perched at once: at `level` → at level 14+
  retry: 6, // nothing to steal: look again this many seconds later
  speed: 7, // m/s flying
  pecks: { pass: 4.5, table: 5.5 }, // seconds perched before it grabs the food
  poopChance: 0.45, // per gull, a dropping on the way in (on the promenade / a table)
  poopsMax: 6, // poop stains outside at once
  angry: 1, // ★ in a review from a customer whose burger a gull took
  // the rifle
  reload: 1.1, // seconds between shots (bolt action)
  range: 60, // m
  hitR: 0.34, // a gull's hit sphere (generous: it's a cartoon gull at 30 m)
  xp: 3, // xp per gull shot
  deadFor: 3.5, // a shot gull lies on the ground this long, then it's gone in a puff of feathers
  custStars: 0.5, // ★ from a customer you shot (rubber bullets, but still)
  sniperBadge: 10, // gulls shot for the badge
  scopeFov: 14, // degrees through the scope (right mouse)
};

/** Staff meal shooting range (user s23): guns on a table by the sea wall, targets on the beach and a button that
 *  launches seagulls into the air. Coins come from the same capped pot as the pranks (STAFF.othersCap). */
export const RANGE = {
  guns: { // gap = seconds between shots (the uzi fires while the button is held), pellets per shot, spread (radians)
    pistol: { gap: 0.3, pellets: 1, spread: 0.008, auto: false },
    revolver: { gap: 0.6, pellets: 1, spread: 0.002, auto: false },
    shotgun: { gap: 0.95, pellets: 7, spread: 0.05, auto: false },
    uzi: { gap: 0.09, pellets: 1, spread: 0.035, auto: true },
  },
  range: 45, // m a bullet flies
  respawn: 4, // s a bottle / can / cutout stays down
  pay: { bottle: 1, can: 1, cutout: 2, gull: 3 } as Record<string, number>, // coins per hit
  bullPay: [1, 2, 3], // the bullseye: outer ring … the bull
  bullRings: [0.55, 0.32, 0.12], // ring radii (m)
  flock: 3, // gulls per press of the launcher's button …
  flockGap: 0.45, // … this far apart (s)
  launchGap: 3.5, // s between launches (anyone)
  holesMax: 30, // bullet holes kept in the bullseye
};

/** Hunting customers with the rifle (user s23): the first customer a chef hits in a shift is an accident (an angry
 *  review, the order is lost, and a warning). Every customer they hit after that pulls a pistol out of their pocket
 *  and shoots back: the chef drops dead in a pool of blood, respawns in the kitchen, loses some money and may not
 *  touch the rifle again until the shift ends. */
export const REVENGE = {
  accidents: 1, // customer hits a shift that still count as an accident
  draw: 0.8, // s after the hit: the pistol comes out of the pocket
  shots: [1.45, 1.75, 2.05], // s after the hit: bang, bang, bang (the first one kills)
  holster: 3.1, // s after the hit: the pistol goes back, they walk off flipping the bird
  deadFor: 6, // s lying in the blood before the respawn
  fine: 25, // money off the truck (never below 0)
};

/** The restroom (user s5 / s24): from `level` some customers who are done (served / ate) need to go. With the
 *  `toilets` upgrade they walk into the restroom building east of the truck, into a free stall, and pee (everywhere)
 *  or squat and poop (and miss), never closing the door; some wash their hands after. Every visit leaves the stall
 *  dirtier (MESS_KINDS); a chef with the mop cleans it, one mess at a time. A stall past `gross` is too much: they do
 *  it on the restroom floor in front of it and write a review. Without the restroom they go on the truck's wheel. */
export const TOILET = {
  level: 4, // customers start needing to go (the upgrade unlocks at the same level)
  need: 0.35, // chance per customer who's done: needs the toilet
  needWild: 0.12, // … without the restroom: goes on the truck's front wheel (a puddle / a pile to mop)
  poo: 0.45, // chance it's a poop (else a pee)
  peeFor: 5, // s peeing
  pooFor: 7.5, // s squatting
  disgust: 1.6, // s of "eww" at a gross stall before they do it on the floor
  wash: 0.4, // chance they wash their hands after
  washFor: 3, // s at the sink
  washSplash: 0.3, // chance washing leaves water on the floor
  messChance: 0.9, // a visit leaves its main mess (pee / poop on the floor)
  extra: { splash: 0.4, poop: 0.3, smear: 0.45, paper: 0.35, wall: 0.18 }, // … and these, each with its chance (splash after a pee, the rest after a poop)
  max: 10, // messes a stall holds at most
  gross: 5, // messes at which the next customer won't go in
  messy: 2, // messes at which a stall counts as a mess for the reviews (dirtyPenalty) and the task list
  prints: 0.8, // chance a customer leaving a stall with poop on the floor walks it out (brown shoe prints)
  clean: 1.4, // s of mopping per mess
  stars: 1, // ★ in the review from a customer who found a gross stall
  patience: 1.1, // customers' patience × with the upgrade (there's a toilet to go to)
};

/** The crew caravan (upgrade 'crew'): the coffee machine brews a cup (`brew` s) that the chef drinks on the spot (a
 *  sip loop for `drink` s): a short coffee buzz (faster walk, faster chores), a few cups a shift with a gap between. */
export const CREW = {
  brew: 6, // s the machine takes to make a cup
  drink: 5, // s of sipping (the mug in the hand; you can walk)
  buzz: 50, // s of the coffee buzz
  speed: 1.1, // walk × while buzzing
  chores: 1.2, // hold-to-do chores × while buzzing
  perShift: 3, // cups a chef can have in a shift
  gap: 60, // s between two cups
  tvChannels: 6, // 1 = all 4 cameras (2×2), 2-5 = one camera full screen, 6 = the shift's numbers (0 = off)
  tvNear: 9, // m from the caravan's middle: the TV's cameras only render this close (and when the screen is in view)
  tvEvery: 2, // render one camera feed every this many frames (the split screen takes turns: each feed ¼ of that)
  motionSpeed: 0.3, // m/s: moving faster than this shows a motion box on the TV
  motionHold: 0.8, // s a motion box stays after the thing stops
};

/** How often an angry customer uses an origin-aimed line (HE.curses.byOrigin) instead of a usual one, when a chef on
 *  shift has an origin whose list isn't empty. */
export const CURSE_ORIGIN = 0.5;

/** Takeaway (user backlog 21): some customers want their order to go (a paper bag instead of a tray, then they walk
 *  off with it: no table), and from courierLevel delivery couriers come for online orders: the slip prints by itself,
 *  the courier shows up a little later and waits at the hatch. */
export const TAKEAWAY = {
  level: 4, // customers start asking for takeaway (bags on the tablet from this level)
  chance: 0.22, // of the orders taken at the register
  courierLevel: 9,
  courierEvery: [80, 170] as [number, number], // seconds between online orders (quiet … rush; random ±25%)
  courierMax: 2, // couriers waiting at once
  courierPatience: 1.25, // × a normal customer's food patience (the slip prints before he even arrives)
  courierTip: 0.6, // couriers tip less (it's not their food)
  near: 0.6, // metres from his spot: he takes the bag only once he's at the hatch
};

/** Rowdy customers, "ערסים" (user s27): from `level` a few customers a shift come as an ars (never more than
 *  `perShift`, one at a time, a gap between them). He cuts the line, spits sunflower seed shells on the promenade,
 *  bangs on the hatch and shouts once his patience drops, then throws stuff (a flip-flop, a can, an egg) through the
 *  hatch at the chefs (and at a chef who comes out). Fed fast he tips big; fed very late he throws the food back and
 *  pays nothing; gone angry he kicks a table on the way. Calm him: dance (any customer in range gets patience back,
 *  an ars twice as much and he dances along), or walk out and slap him (left click): his head spins, he lands on his
 *  butt, curses for a moment and is a gentleman from then on. A chef's middle finger makes customers angrier. */
export const ARS = {
  level: 6, // they start coming at this truck level
  perShift: [[6, 1], [10, 2], [15, 3]] as [number, number][], // [from level, ars a shift at most]
  chance: 0.2, // chance a new customer is an ars (when one is allowed)
  gap: 150, // s of sim time between two ars
  afterServed: 3, // the first one comes after this many orders were served in the shift
  cutCost: 0.12, // × max patience the people he cut in front of lose
  seedsEvery: 14, // s between two piles of seed shells (outside, at his feet)
  seedsMax: 2,
  loudAt: 0.55, // patience fraction: bangs on the counter and shouts
  bangEvery: [4, 6.5] as [number, number],
  throwAt: 0.3, // patience fraction: throws things through the hatch
  throwEvery: [3.5, 6] as [number, number],
  throwMax: 5,
  throwRange: 9, // m: chefs he aims at (else at the kitchen through the hatch)
  aimErr: 0.35, // m of random miss on the target
  tipK: 2, // fed while still patient (≥ happyAt): the tip × this
  happyAt: 0.5,
  backAt: 0.18, // fed this late (and not calmed): throws the food back, pays nothing
  calmR: 7, // m: a dancing chef calms customers this close
  calmRate: 0.06, // × max patience per s a dance gives back (an ars: × 2) …
  calmCap: 0.45, // … at most this × max for one customer
  calmBelow: 0.75, // only customers under this patience fraction need calming
  slapReach: 1.5, // m: walk up to him outside and slap (empty hands)
  slapPatience: 0.8, // a slapped ars' patience goes back up to at least this fraction
  slapDown: 2.6, // s on his butt (the 'Slapped' clip) …
  slapCurse: 1.2, // … the curse comes this long after the slap, the apology after slapDown
  fingerCost: 0.15, // a chef's middle finger: customers in calmR lose this × max patience (an ars: goes straight to throwing)
};
