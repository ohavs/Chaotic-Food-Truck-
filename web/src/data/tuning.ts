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
  pattyCook: 9, // one side raw → done
  pattyBurn: 7, // extra seconds on a side before it burns
  baconCook: 5,
  baconBurn: 6,
  fireAfterBurnt: 9, // a burnt thing left on the grill this long → grill fire
  extinguish: 2.2, // seconds of spraying to put a fire out

  // --- toaster ---
  toast: 4,
  toastBurn: 10, // extra seconds in the toaster → burnt bun

  // --- fryer ---
  fryCook: 8,
  fryBurn: 9,
  portionsPerBasket: 4,

  // --- drinks / ice cream ---
  pour: 3,
  overflow: 5, // left under the nozzle this long after full → spills (cup lost)
  ice: 0.6,
  softServe: 3,

  // --- customers ---
  queuePatience: 50, // waiting to order at the hatch
  foodPatienceBase: 75, // waiting for food after ordering
  foodPatiencePerItem: 18,
  spawnEvery: [26, 14] as [number, number], // seconds between customers: [quiet, rush]; rush around sunset
  maxQueue: 5,
  maxWaiting: 6,
  itemsPerOrder: [1, 3] as [number, number], // grows with level up to 4

  // --- money / xp ---
  startMoney: 120,
  tipMax: 0.5, // fraction of the price at full patience
  toastBonus: 1, // $ per toasted burger
  xpPerOrder: 12,
  xpPerItem: 4,
  xpFor: (level: number) => Math.round(80 * Math.pow(level, 1.45)), // xp needed to go from level → level+1
  maxLevel: 20,

  // --- deliveries ---
  deliveryTime: 14, // seconds from buying to the box at the back door

  // --- player ---
  walk: 3.4,
  run: 5.2,
  carryHeavy: 0.75, // speed factor while carrying a supply box
  reach: 1.7, // interact distance (m)
};
