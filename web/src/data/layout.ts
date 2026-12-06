// Where everything is. Shared by the simulation (interaction points, colliders) and the 3D view (models).
// Frame: truck centred at the origin, +x = east (front of the truck / cab), +z = south = the hatch side, facing the
// promenade and the sea. Metres. The inside floor is y = 0.

export const TRUCK = {
  minX: -3.4, maxX: 3.4, // inside walls
  minZ: -1.2, maxZ: 1.2,
  wall: 0.1,
  height: 2.5,
  counterH: 0.95,
  northDepth: 0.6, // counters along the back wall → front edge at z = -0.6
  southDepth: 0.5, // counter under the hatch → front edge at z = 0.7
  hatch: { x0: -2.6, x1: 0.6, y0: 1.05, y1: 2.05 }, // window in the south wall
  door: { z0: -0.35, z1: 0.55 }, // back door in the west wall
};

export type StationKind =
  | 'register' | 'pass' | 'sign' | 'tablet' | 'trash' | 'extinguisher'
  | 'fridge' | 'grill' | 'toaster' | 'bin' | 'board'
  | 'fryer' | 'frytray' | 'cups' | 'ice' | 'nozzle' | 'cones' | 'softserve' | 'drop';

export interface Station {
  id: string;
  kind: StationKind;
  x: number; y: number; z: number; // the interaction point (prompt shows here)
  arg?: string; // bin layer, nozzle flavor, slot index…
  needs?: string; // upgrade id that must be owned for this station to exist
  inside?: boolean; // default true: only reachable from inside the truck
}

const NZ = -0.85; // back counter interaction line
const SZ = 0.95; // hatch counter line
const TOP = TRUCK.counterH + 0.05;

export const GRILL = { x: -1.7, z: NZ, w: 1.1, d: 0.5 };
export const BOARDS = [{ x: -0.1, z: -0.72 }, { x: 0.62, z: -0.72, needs: 'board2' }];
export const BIN_LAYERS = ['bun', 'cheese', 'lettuce', 'tomato', 'onion', 'pickles', 'ketchup', 'mustard'] as const;
export const BIN_X0 = -0.6, BIN_DX = 0.2, BIN_Z = -1.05;
export const PASS = { x0: -1.6, x1: 0.35, z: SZ, slots: 6 };
export const DROP = { x: -4.7, z: 0.1 }; // deliveries land outside the back door

function grillSlots(): Station[] {
  const out: Station[] = [];
  for (let i = 0; i < 6; i++) {
    const col = i % 3, row = Math.floor(i / 3);
    out.push({ id: `grill${i}`, kind: 'grill', arg: String(i), x: GRILL.x - 0.36 + col * 0.36, y: TOP, z: GRILL.z - 0.12 + row * 0.24, needs: i >= 4 ? 'grill6' : undefined });
  }
  return out;
}

export const STATIONS: Station[] = [
  // back counter, west → east
  { id: 'fridge', kind: 'fridge', x: -2.75, y: 1.0, z: -0.75 },
  ...grillSlots(),
  { id: 'toaster', kind: 'toaster', x: -0.82, y: TOP, z: NZ },
  ...BOARDS.map((b, i) => ({ id: `board${i}`, kind: 'board' as const, arg: String(i), x: b.x, y: TOP, z: b.z, needs: b.needs })),
  ...BIN_LAYERS.map((l, i) => ({ id: `bin_${l}`, kind: 'bin' as const, arg: l, x: BIN_X0 + i * BIN_DX, y: TOP + 0.1, z: BIN_Z })),
  { id: 'fryer0', kind: 'fryer', arg: '0', x: 1.55, y: TOP, z: NZ },
  { id: 'fryer1', kind: 'fryer', arg: '1', x: 1.95, y: TOP, z: NZ, needs: 'fryer2' },
  { id: 'frytray', kind: 'frytray', x: 2.55, y: TOP, z: NZ },
  { id: 'trash', kind: 'trash', x: 3.1, y: 0.6, z: -0.1 },
  // hatch counter, west → east
  { id: 'tablet', kind: 'tablet', x: -3.05, y: 1.25, z: SZ },
  { id: 'sign', kind: 'sign', x: -2.55, y: 1.3, z: SZ + 0.15 },
  { id: 'register', kind: 'register', x: -2.15, y: TOP + 0.15, z: SZ },
  ...Array.from({ length: PASS.slots }, (_, i) => ({ id: `pass${i}`, kind: 'pass' as const, arg: String(i), x: PASS.x0 + (i + 0.5) * (PASS.x1 - PASS.x0) / PASS.slots, y: TOP, z: SZ })),
  { id: 'cups', kind: 'cups', x: 0.75, y: TOP + 0.1, z: SZ },
  { id: 'ice', kind: 'ice', x: 1.05, y: TOP + 0.25, z: SZ + 0.05 },
  { id: 'nozzle_cola', kind: 'nozzle', arg: 'cola', x: 1.35, y: TOP, z: SZ },
  { id: 'nozzle_orange', kind: 'nozzle', arg: 'orange', x: 1.6, y: TOP, z: SZ },
  { id: 'nozzle_lemon', kind: 'nozzle', arg: 'lemon', x: 1.85, y: TOP, z: SZ },
  { id: 'softserve', kind: 'softserve', x: 2.45, y: TOP, z: SZ },
  { id: 'cones', kind: 'cones', x: 2.85, y: TOP + 0.1, z: SZ },
  { id: 'extinguisher', kind: 'extinguisher', x: -3.3, y: 1.0, z: -0.55 },
  // outside
  ...Array.from({ length: 6 }, (_, i) => ({ id: `drop${i}`, kind: 'drop' as const, arg: String(i), x: DROP.x - (i % 2) * 0.7, y: 0.3, z: DROP.z - 0.9 + Math.floor(i / 2) * 0.9, inside: false })),
];
export const STATION_BY_ID = Object.fromEntries(STATIONS.map((s) => [s.id, s])) as Record<string, Station>;

/** Axis-aligned boxes the players can't walk through (xz only). */
export interface Box { x0: number; z0: number; x1: number; z1: number }
const T = TRUCK;
export const COLLIDERS: Box[] = [
  { x0: T.minX - T.wall, z0: T.minZ - T.wall, x1: T.maxX + T.wall, z1: T.minZ }, // north wall
  { x0: T.minX - T.wall, z0: T.maxZ, x1: T.maxX + T.wall, z1: T.maxZ + T.wall }, // south wall (hatch is above the counter)
  { x0: T.maxX, z0: T.minZ, x1: T.maxX + T.wall, z1: T.maxZ }, // east wall
  { x0: T.minX - T.wall, z0: T.minZ, x1: T.minX, z1: T.door.z0 }, // west wall, beside the door
  { x0: T.minX - T.wall, z0: T.door.z1, x1: T.minX, z1: T.maxZ },
  { x0: T.minX, z0: T.minZ, x1: T.maxX, z1: -0.6 }, // back counters
  { x0: T.minX, z0: 0.7, x1: T.maxX, z1: T.maxZ }, // hatch counter
  { x0: T.maxX + T.wall, z0: T.minZ - T.wall, x1: T.maxX + 2.3, z1: T.maxZ + T.wall }, // the cab
  // promenade edges
  { x0: -30, z0: -9, x1: 30, z1: -8 },
  { x0: -30, z0: 22, x1: 30, z1: 23 },
  { x0: -24, z0: -9, x1: -23, z1: 23 },
  { x0: 23, z0: -9, x1: 24, z1: 23 },
];

export function insideTruck(x: number, z: number) {
  return x > T.minX && x < T.maxX && z > T.minZ && z < T.maxZ;
}

/** Customers: where they queue, wait and eat. */
export const CUSTOMER_SPOTS = {
  register: { x: -2.15, z: 1.85 },
  queueDir: { x: -0.35, z: 1 }, // queue grows away from the hatch
  queueGap: 0.95,
  waiting: Array.from({ length: 8 }, (_, i) => ({ x: -1.2 + (i % 4) * 0.9, z: 2.3 + Math.floor(i / 4) * 0.9 })),
  spawns: [{ x: -21, z: 9 }, { x: 21, z: 9 }, { x: -21, z: 14 }, { x: 21, z: 14 }],
  tables: [
    { x: 6.5, z: 6 }, { x: 9.5, z: 7.5 }, { x: 6.5, z: 9.5 }, { x: -7, z: 7 }, { x: -10, z: 8.5 },
  ],
};
export const PLAYER_SPAWN = [{ x: -1.5, z: 0.05 }, { x: 0.0, z: 0.05 }, { x: 1.5, z: 0.05 }, { x: -2.8, z: 0.05 }];
