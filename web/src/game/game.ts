// The game loop: local player movement + camera, fixed-step simulation, prompts, and syncing the 3D view to the state.
import * as THREE from 'three';
import { CARTON, DOORS, doorOf, MOP_AT, XPAN_IDS, layoutSig, GRILL, WELLS, CAB, CABS, CARAVAN, CCTV, KIT_IN, CREW_ON, CREW_UP, inCaravan, couchSeat, BELL, COLLIDERS, LAUNCHER, RESTROOM, STALL, STALLS, inRestroom, stallX, RANGE_TARGETS, CUSTOMER_SPOTS, GOAL, GOALS, HORN, PLAYER_SPAWN, ROCK_PIVOT, STATIONS, STATION_BY_ID, TRUCK, inShed, insideTruck } from '../data/layout';
import { FROZEN, KIT, KIT_HOME, LAYERS, OUTSIDE, STORE_OF, SUPPLIES, SUPPLY_KEYS, TRUCK_BOXES, stockCap, supplyOpen, type Layer, type Supply } from '../data/menu';
import { HE, LTR } from '../data/strings';
import { CREW, BALL, GULLS, PODIUM, RANGE, REVENGE, ROCK, STAFF, TOILET, TUNING } from '../data/tuning';
import { PodiumView, landAt, podiumPose } from '../view/podium';
import { podiumAt, podiumRows, podiumSpot } from '../sim/score';
import { peePuddle, peeStream, peeStreamTick, pooSpill, poopDrop, poopDropTick, printsSpill, restroomBuilding, type RestroomView } from '../view/toilets';
import { RangeView } from '../view/range';
import { caravanBuilding, drawTvStats, type CaravanView } from '../view/caravan';
import { aim, cctvView, drawFeeds, feedRect, project, type Blip, type CctvView } from '../view/cctv';
import { MY_STATION, STATIONS as RADIO, onAir } from '../data/radio';
import { voiceFor } from '../data/slots';
import { hasOwnSounds, ownSongs, type OwnSong } from '../view/soundStore';
import { creditMeal } from './coins';
import { adminApply, adminRestore, adminSnapshot, type AdminOp } from '../sim/admin';
import { capOf, binLayer, boxN, act, cleanPhoto, activeMenu, addPlayer, aimShot, flyShot, shotAt, slipping, highK, slotOf, spawnCustomer, spawnCourier, cabinBusy, inCabin, placeSpot, canReach, canReachLoose, canReachSpill, dropBox, newSave, newState, prompt, removePlayer, step, stationOn, kitAway, surfaceAt, syncLayout, type Prompt, meatQ, meatSign, diskSave, seatPos, staffReady, pushers, rockMax, ballNear, sprayHit, lineupPos, vesselOut, holdN, WELL_IDS, fryT, customerAtRegister } from '../sim/sim';
import type { Action, Item, Save, Shot, SimEvent, StageResult, State, VesselHome } from '../sim/types';
import { STENCILS } from '../sim/types';
import type { Net } from '../net/net';
import { UI } from '../ui/ui';
import { bubbleSprite, drawBubble, type Clip } from '../view/chars';
import { Bean, FLUNG_T, SLAP_UP } from '../view/bean';
import { sfx, pick, type SfxName } from '../view/sfx';
import { flushTrash, trash } from '../view/trash';
import { flagUrl } from '../data/origins';
import { thumb } from '../ui/lookThumbs';
import { arsLook, courierLook, defaultLook, loadMyLook, randomLook, saveMyLook, seeded, type Look } from '../data/looks';
import { canSlap } from '../sim/ars';
import { modChips } from '../ui/mods';
import { SlotView, courierPack, itemMesh, layerMesh, throwMesh, trayMesh, trayStack } from '../view/items';
import { basketFries, friesHold, fryboxStack } from '../view/kits';
import { ballMesh, burstSprite, goalFrame, graffitiDecal, graffitiTex, splatDecal } from '../view/pranks';
import { pitaOpen, pitaStack } from '../view/falafel';
import { paperPack, paperSheet } from '../view/wraps';
import { Gauges, type GaugeIcon, type GaugeMode } from '../view/gauges';
import { DishFixer } from '../ui/fixer';
import { cupStack, buttMarker, buttMesh, jointMesh, penanceSign, spillMesh, tableMess } from '../view/equip';
import { FLOOR, buildTruck, type TruckView } from '../view/truck';
import { aimDoors, inAisle, Outline, rayBox, sizeOf, type Aim } from '../view/aim';
import { buildWorld, type World } from '../view/world';
import { Fx } from '../view/fx';
import { GullFx, GullView, rifleRack } from '../view/gulls';
import { canReachGull, gullAt, gullBody, spawnGull } from '../sim/gulls';
import { menuThumb } from '../view/thumbs';
import { EMOTE_BY_ID, smoking, type GestureId } from '../data/emotes';

/** Seconds into a customer's meal when a joint smoker lights it (the meal takes 28 s). */
const JOINT_AT = 15;
/** How high a chef is, 0..1 (full strength from highFull seconds left, fading out below). */

const imgs = new Map<string, HTMLImageElement>();
function thumbImg(src: string) {
  let i = imgs.get(src);
  if (!i) { i = new Image(); i.src = src; imgs.set(src, i); }
  return i;
}

const STEP = 1 / 20;
// takes of the same sound (view/sfx.ts), picked at random
const MUMBLES = ['mumble1', 'mumble2', 'mumble3', 'mumble4', 'mumble5', 'mumble6', 'mumble7', 'mumble8', 'mumble9'] as const;
const FARTS = ['fart', 'fart1', 'fart2', 'fart3', 'fart4', 'fart5'] as const;
const PLOPS = ['plop1', 'plop2'] as const, STRAINS = ['strain1', 'strain2'] as const;
const WHOOSH = ['whoosh1', 'whoosh2'] as const, SPLATS = ['splat1', 'splat2'] as const;
const COUGHS = ['cough1', 'cough2', 'cough3'] as const;
const NET_DT = 1 / 10; // snapshots / position updates per second
const params = new URLSearchParams(location.search);

/** Loads a picture (`cors` = from another site: asked for without a referrer, usable on a canvas only if it allows it). */
const loadImage = (src: string, cors = false) => new Promise<HTMLImageElement>((res, rej) => {
  const im = new Image();
  if (cors) { im.crossOrigin = 'anonymous'; im.referrerPolicy = 'no-referrer'; }
  im.onload = () => res(im); im.onerror = rej; im.src = src;
});

export interface GameOpts {
  save: Save;
  name: string;
  net?: Net; // online: host or player
  persist?: (s: Save, backup: Save | null) => void; // solo / host: progress changed (backup = the save before admin changes)
  backup?: Save | null; // this truck's save from before admin changes (kept across sessions until "back to normal")
  truckName?: string;
  record?: (r: StageResult) => void; // a stage ended (the podium's ranking): keep it for the leaderboard
  crew?: number; // the truck's crew size (room cap)
  admin?: { owner: boolean; me: string; list: () => Promise<string[]>; add: (e: string) => Promise<void>; remove: (e: string) => Promise<void> } | null;
  onEnd?: (why: string) => void; // online session ended (host left / connection lost)
  world?: World; // already built for the title screen backdrop
  truck?: TruckView;
  photo?: string | null; // the Google account photo (locker door portrait)
}

const PLAYER_COLORS = [0x3a7bd5, 0xe2463b, 0x2fbf4a, 0xf2a900];


/** How close to a station's point the crosshair ray must pass to aim at it (m; user s41b: precise aiming). Small for
 *  things side by side (pans, grill spots, taps), big for furniture. Others: 0.2. */
const AIM_R: Partial<Record<import('../data/layout').Station['kind'], number>> = {
  bin: 0.1, pbin: 0.08, grill: 0.13, nozzle: 0.11, pass: 0.2, pboard: 0.22, trash: 0.2, paper: 0.13, pitas: 0.14,
  kit: 0.2, cups: 0.14, ice: 0.14, cones: 0.14, fryboxes: 0.14, printer: 0.14, fryer: 0.17, frytray: 0.22,
  table: 0.55, locker: 0.35, toilet: 0.45, push: 0.45, drop: 0.5, store: 0.55, couch: 0.35, tv: 0.45, kiosk: 0.35,
  sign: 0.3, seat: 0.3, basket: 0.3, mop: 0.45, dumpster: 0.6, trays: 0.2, rifle: 0.3, extinguisher: 0.22, ffryer: 0.25, spit: 0.25, softserve: 0.2,
};
/** The only places that still show words when aimed at (user s44: "no 'take cheese', no 'bun first': the orders
 *  already say what to make"). The kitchen speaks through the target ring and the crosshair: no bubble, and a click
 *  that does nothing only shakes the crosshair. Customers (the slap) keep theirs too. */
const TALK = new Set<import('../data/layout').Station['kind']>(['sign', 'locker', 'store', 'kiosk', 'basket', 'horn', 'bell', 'push', 'rifle', 'toilet', 'gun', 'launch', 'seat', 'wheel', 'couch', 'coffee', 'tv', 'radio']);
const quiet = (id: string) => id[0] !== 'C' && !TALK.has(STATION_BY_ID[id]?.kind as never);
/** How close you stand to a stack / holder / carton for its "n/max" bubble (user s50). */
const COUNT_NEAR = 1.4;
/** How long a patty's flip takes on screen (up, over, down). */
const FLIP_SECS = 0.5;

export class Game {
  world: World;
  truck: TruckView;
  S: State;
  me = 'p1';
  ui: UI;
  fx: Fx;
  gauges: Gauges; // world-space indicators (doneness rings, timers, stock pills)
  chars = new Map<string, Bean>();
  custs = new Map<number, { ch: Bean; bub: THREE.Sprite; last: string; pee?: THREE.Object3D; peeKey?: string; poo?: THREE.Object3D }>();
  restroom: RestroomView; // the restroom building (upgrade 'toilets')
  caravan: CaravanView; // the crew caravan (upgrade 'crew')
  private tvRT = new THREE.WebGLRenderTarget(1024, 576);
  private tvCams = CCTV.map(() => new THREE.PerspectiveCamera(62, 16 / 9, 0.1, 40));
  private cctv: CctvView; private cctvKey = '';
  private tvFrame = 0; private tvTurn = 0; private tvSig = ''; private tvT = 0;
  private tvFr = new THREE.Frustum(); private tvSphere = new THREE.Sphere(); private tvM = new THREE.Matrix4();
  private motion = new Map<string, { x: number; y: number; z: number; t: number }>(); // the last place / time each thing moved
  private standSent = 0; // sent a 'stand' (moving while seated) at this time
  private radioEl: HTMLAudioElement | null = null; private radioKey = '';
  /** On this device's own station (the user's songs, the last one on the dial) since radioMineAt; only while the shared
   *  radio stays on station radioMineSt (someone else tuning it takes everybody there). */
  private radioMine = false; private radioMineSt = -1; private radioMineAt = 0;
  private radioVol = Math.max(0, Math.min(1, +(localStorage.getItem('cft-radio-vol') ?? 1) || 0));
  private radioK = 0; // the camera's move in on the radio (0 = normal … 1 = in front of it)
  private crouchK = 0; // the eyes come down while crouching (C), eased
  /** Ctrl let the mouse go (a free cursor for menus and buttons) without the pause menu; Ctrl / a click takes it back. */
  private freeMouse = false;
  /** The user's own radio songs (sound board slots, this device only): played first, then the game's; null = none. */
  private mySongs: OwnSong[] | null = null; private myI = -1;
  private voicedAt = -1e9; // when a speech bubble last came with a recorded voice (the ars' curse then skips its grumble)
  slots: SlotView;
  /** A wrong dish on its tray, opened up to fix (F): ui/fixer.ts. passObjs = what each pass slot shows. */
  fixer!: DishFixer;
  private passObjs: THREE.Object3D[] = [];
  private mouse = { x: innerWidth / 2, y: innerHeight / 2 };
  private noLockAt = -1e9; // a click that pulled a layer out (mouse free) does not lock the pointer
  private fixFreed = false; // the opened dish let the mouse go (it takes it back when it folds)
  // local player
  pos = new THREE.Vector3();
  vy = 0;
  yaw = Math.PI / 2;
  camYaw = Math.PI / 2 + Math.PI; // behind the player, looking east
  camPitch = -0.28;
  dist = localStorage.getItem('cft-cam') === '3' ? 2.6 : 0; // first person by default; V switches
  thirdDist = 2.6;
  keys = new Set<string>();
  locked = false;
  rightDrag = false;
  acc = 0;
  sens = +(localStorage.getItem('cft-sens') ?? 1) || 1;
  /** graphics: 'auto' (steps down by itself when frames are slow) or a fixed level '0' high … '2' low */
  gfxPref = localStorage.getItem('cft-gfx') ?? 'auto';
  gfxQ = 0; gfxFt = 16; gfxLast = 0; gfxCool = 8;
  focus: { id: string; p: Prompt } | null = null;
  holding = false;
  saveT = 0;
  lastMenu = '';
  stockSig = '';
  gatedSig = ''; // level + upgrades the truck's gated parts were last shown for
  truckSize = TRUCK.size; truckLen = TRUCK.maxX; truckSig = layoutSig();
  grillSide: number[] = []; // last seen side per grill spot (a change = a flip to animate)
  glow: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>[] = []; // round each grill spot (syncGauges)
  flipT: number[] = []; // seconds into each spot's flip animation
  placeAt: { x: number; y: number; z: number } | null = null; // where a left click would put the held item down
  /** What the crosshair is on (user s41b): a ring round it, facing the camera, sized by its aim radius. */
  mark = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const g = c.getContext('2d')!;
    g.lineWidth = 5; g.strokeStyle = 'rgba(20,24,30,.3)'; g.beginPath(); g.arc(64, 64, 56, 0, Math.PI * 2); g.stroke();
    g.lineWidth = 2.5; g.strokeStyle = '#ffe27a'; g.beginPath(); g.arc(64, 64, 56, 0, Math.PI * 2); g.stroke();
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthTest: false, depthWrite: false }));
    m.renderOrder = 11; m.visible = false;
    return m;
  })();
  ghost = new THREE.Mesh(new THREE.RingGeometry(0.07, 0.095, 32), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.85, depthTest: false }));
  looseSeen = new Set<number>();
  cabSeen = new Set<string>();
  cabOpen = new Map<string, number>(); // cab id → how open its door is (0…1)
  doorWish = new Map<string, { open: boolean; until: number }>(); // a door just clicked: it moves at once, before the host answers
  sel = new Outline(); // around the door / carton under the crosshair, or where the held thing would go on a shelf
  spillSeen = new Set<number>();
  bloodBorn = new Map<number, number>(); // blood pool id → when it first showed (it spreads)
  buttSeen = new Set<number>();
  jointSeen = new Set<number>();
  hv = new THREE.Vector2(); // walking direction while high (it lags behind the keys and drifts)
  baseFov = 0;
  tripSig = '';
  penSigns = new Map<string, ReturnType<typeof penanceSign>>();
  knock = new THREE.Vector2(); // the sprinkler's push (m/s), fades out
  shakeT = 0; // camera shake left (s)
  alarmT = 0; // the smoke detector screams (s)
  jets: { pid: string; hx: number; t: number }[] = []; // sprinkler shots playing
  flungT = 0; // thrown on the back by the sprinkler: no control until up again
  evictT = 0; // community service: seconds until this chef is put outside
  lockT = 0; // "finish first" toast throttle
  ray = new THREE.Raycaster();
  // staff meal, stage 2: things in the air, splats, the aim preview
  shotViews = new Map<number, { o: THREE.Object3D; seen: number; t: number; spin: THREE.Vector3 }>();
  splatViews = new Map<number, THREE.Object3D>();
  aimDots: THREE.InstancedMesh;
  aimEnd = new THREE.Mesh(new THREE.RingGeometry(0.13, 0.2, 28), new THREE.MeshBasicMaterial({ color: '#ffd23f', transparent: true, opacity: 0.9, depthTest: false, side: THREE.DoubleSide }));
  throwAt = new Map<string, number>(); // pid → when they threw (arm swing)
  hitAt = new Map<string, number>(); // pid → when something hit them (flinch)
  slapAt = new Map<string, number>(); // pid → when they slapped an ars (the swing)
  speech: { id: number; el: HTMLElement; t: number; dur: number; at: THREE.Vector3 | null }[] = []; // customers' speech bubbles
  custAct = new Map<number, number>(); // customer id → when an ars banged on the counter / threw something (arm)
  // staff meal, stage 3: the truck rocking (shown angle, smoothed from the state)
  rockA = 0;
  worldKids = new Set<THREE.Object3D>(); // the scenery (never rocks)
  fewT = 0; // "one alone can't move it" hint throttle
  // football, graffiti, comic bursts
  ball = ballMesh(BALL.r);
  private netShake: Record<number, number> = {};
  goals = new THREE.Group();
  graffitiViews = new Map<number, THREE.Object3D>();
  sprayGhost: THREE.Mesh | null = null;
  bursts: { s: THREE.Sprite; t: number; vy: number }[] = [];
  // the staff meal's ending: a local clock (smooth on every client) + where the camera started
  outroT = -1;
  outroFrom: { p: THREE.Vector3; q: THREE.Quaternion } | null = null;
  lightBase = -1;
  // the podium at the very end of the stage: a local clock, its 3D set (only while it plays) and the moved light
  podT = -1;
  podV: PodiumView | null = null;
  podLight: { p: THREE.Vector3; d: number } | null = null;
  podUi = false;
  recorded = new Set<number>();
  // seagulls + the rifle
  gullViews = new Map<number, GullView>();
  gfx: GullFx;
  gClock = 0; // the gulls' clock on this browser (smooth between snapshots)
  scoped = false; // right mouse held with the rifle
  scopeK = 0;
  recoilT = 0;
  lastShot = -1e9;
  trigger = false; // left mouse held (the uzi fires while it is)
  range!: RangeView; // the staff meal's shooting range
  rifleObj: THREE.Object3D | null = null; // the rifle in my hands (its muzzle starts the tracer)

  net?: Net;
  client = false; // online player (not host): no local sim, state comes from the host
  netT = 0;
  outbox: SimEvent[] = [];

  constructor(container: HTMLElement, private opts: GameOpts) {
    this.world = opts.world ?? buildWorld(container);
    this.gfxQ = this.gfxPref === 'auto' ? 0 : Math.max(0, Math.min(2, +this.gfxPref || 0));
    this.world.setQuality(this.gfxQ);
    if (hasOwnSounds()) void ownSongs().then((u) => { if (u.length) this.mySongs = u; }).catch(() => { /* no storage */ });
    for (const o of this.world.scene.children) this.worldKids.add(o);
    this.truck = opts.truck ?? buildTruck();
    if (!this.truck.group.parent) this.world.scene.add(this.truck.group);
    this.slots = new SlotView(this.world.scene);
    this.fx = new Fx(this.world.scene);
    this.gauges = new Gauges(this.world.scene);
    this.gfx = new GullFx(this.world.scene);
    this.range = new RangeView(HE.staff.rangeSign, HE.p.launch);
    this.world.scene.add(this.range.root);
    this.restroom = restroomBuilding(); this.restroom.group.visible = false; this.world.scene.add(this.restroom.group);
    this.caravan = caravanBuilding(); this.caravan.group.visible = false; this.world.scene.add(this.caravan.group);
    this.cctv = cctvView(); this.cctv.group.visible = false; this.world.scene.add(this.cctv.group);
    this.aimDots = new THREE.InstancedMesh(new THREE.SphereGeometry(0.04, 10, 8), new THREE.MeshBasicMaterial({ color: '#ffe066', transparent: true, opacity: 0.8, depthTest: false }), 48);
    this.aimDots.renderOrder = 11; this.aimDots.frustumCulled = false; this.aimDots.visible = false; this.world.scene.add(this.aimDots);
    this.aimEnd.renderOrder = 11; this.aimEnd.visible = false; this.world.scene.add(this.aimEnd);
    this.ball.visible = false; this.world.scene.add(this.ball);
    for (const gl of GOALS) { const f = goalFrame(GOAL.w, GOAL.h, GOAL.d); f.position.set(gl.x, 0, gl.z); f.rotation.y = gl.dir > 0 ? 0 : Math.PI; this.goals.add(f); }
    this.goals.visible = false; this.world.scene.add(this.goals);
    const net = (this.net = opts.net);
    this.client = !!net && !net.host;
    const save = this.client ? newSave() : opts.save;
    if (params.get('lvl') && !this.client) { save.level = +params.get('lvl')!; save.money = Math.max(save.money, 2000); }
    this.S = newState(save);
    if (opts.truckName && !this.client) this.S.tname = opts.truckName.slice(0, 24); // the leaderboard says which truck
    if (params.get('hour')) this.S.hour = +params.get('hour')!;
    if (net) this.me = net.pid;
    const slot = Math.max(0, Math.min(3, +this.me.slice(1) - 1));
    this.myLook = loadMyLook(slot);
    addPlayer(this.S, this.me, opts.name, PLAYER_COLORS[slot], PLAYER_SPAWN[slot], this.myLook);
    const photo = cleanPhoto(opts.photo), meP = this.S.players.find((p) => p.id === this.me);
    if (meP && photo) meP.photo = photo;
    this.pos.set(PLAYER_SPAWN[slot].x, FLOOR, PLAYER_SPAWN[slot].z);
    if (net) this.wire(net);
    if (this.client) this.send({ a: 'look', look: this.myLook, photo }); // the host learns how this chef looks (+ their photo)
    this.ui = new UI((a) => this.send(a), () => this.lockPointer());
    this.fixer = new DishFixer(this.world.scene, {
      send: (a) => this.send(a),
      anchor: (id) => this.truck.anchor(id),
      passObj: (i) => this.passObjs[i],
      puff: (at, col, n, size) => this.fx.puff(at, col, n, size),
      sound: (name, at, vol, pitch) => sfx.play(name, at, vol ?? 1, 0, pitch ?? 1),
      opened: (on) => { // the layers are clicked with the mouse: let it go while it's open, then take it back
        document.getElementById('ui')?.classList.toggle('fixing', on);
        if (on && this.locked) { this.fixFreed = true; this.freeMouse = true; document.exitPointerLock(); }
        else if (!on && this.fixFreed) { // take it back; if the browser refuses (Esc is no user gesture), the mouse stays free with its hint
          this.fixFreed = false; this.ui.freeMouse(false);
          const r = this.ui.modal || params.has('nolock') ? undefined : this.world.renderer.domElement.requestPointerLock?.() as Promise<void> | undefined;
          r?.catch?.(() => this.ui.freeMouse(this.freeMouse && !this.locked));
        }
      },
    });
    this.ui.pauseHooks = {
      resume: () => { this.ui.closeAll(); },
      quit: () => { this.persist(); this.net?.close?.(); allowLeave(); location.href = location.pathname; },
      view: (first) => { if (first !== this.firstPerson) this.toggleView(); },
      first: () => this.firstPerson,
      sens: (v) => { this.sens = v; localStorage.setItem('cft-sens', String(v)); },
      sensV: () => this.sens,
      gfx: (v) => { this.gfxPref = v; localStorage.setItem('cft-gfx', v); this.gfxQ = v === 'auto' ? 0 : +v; this.gfxCool = 3; this.world.setQuality(this.gfxQ); },
      gfxV: () => this.gfxPref,
      online: () => !!this.net,
      staffEnd: () => (this.S.phase !== 'staff' || this.S.staff?.sub !== 'cook' ? 'hidden' : this.S.staff.t < STAFF.skipAfter ? 'wait' : 'ready'),
      endShift: () => this.send({ a: 'staffEnd' }),
    };
    this.backup = opts.backup ?? null;
    if (opts.admin && !this.client) {
      const a = opts.admin;
      this.ui.setAdmin({ ...a, apply: (op) => this.adminDo(op), revert: () => this.adminRevert(), changed: () => !!(this.adminSnap || this.backup), state: () => this.S });
    }
    this.bindInput(container);
    setTimeout(() => this.ui.wheel.setLook(this.myLook), 4000); // the emote wheel's pictures, drawn in the background
    sfx.listen(this.world.camera);
    (window as unknown as { __game: Game; __sim: unknown; __sfx: unknown }).__game = this;
    (window as unknown as { __sfx: unknown }).__sfx = sfx;
    (window as unknown as { __sim: unknown }).__sim = { step, act, prompt, addPlayer, spawnGull, spawnCustomer, spawnCourier };
    (window as unknown as { __layout: unknown }).__layout = { STATION_BY_ID, TRUCK, DOORS };
  }

  myLook: Look;
  /** The locker: customize this chef; the new look is saved on this device and sent to the room. */
  openLocker() {
    document.exitPointerLock();
    this.ui.openLocker(this.myLook, slotOf(this.me), (l) => {
      this.myLook = l; saveMyLook(l);
      const me = this.S.players.find((p) => p.id === this.me);
      if (me) me.look = l; // shows at once (the host's snapshot confirms it online)
      this.send({ a: 'look', look: l });
      this.ui.toast(HE.locker.saved, 'good');
    });
  }

  send(a: Action) {
    if (this.flungT > 0 && a.a !== 'look') return; // lying on the floor: hands are busy flailing
    if (this.client) { this.net!.raw('A' + JSON.stringify(a)); return; }
    act(this.S, this.me, a); this.events();
  }

  // ------------------------------------------------------------ online
  private wire(net: Net) {
    net.onEnd = (why) => this.opts.onEnd?.(why);
    if (net.host) {
      net.onJoin = (pid, name) => {
        const slot = Math.max(0, Math.min(3, +pid.slice(1) - 1));
        addPlayer(this.S, pid, name, PLAYER_COLORS[slot], PLAYER_SPAWN[slot]);
        this.S.events.push({ e: 'toast', text: HE.online.joined(name), kind: 'good' });
        this.events();
      };
      net.onLeave = (pid) => {
        const p = this.S.players.find((q) => q.id === pid);
        removePlayer(this.S, pid);
        if (p) { this.S.events.push({ e: 'toast', text: HE.online.left(p.name), kind: 'info' }); this.events(); }
      };
      net.onClient = (pid, m) => {
        const p = this.S.players.find((q) => q.id === pid);
        if (!p) return;
        try {
          if (m[0] === 'P') {
            const [x, z, yaw, moving, crouch] = JSON.parse(m.slice(1)) as number[];
            if ([x, z, yaw].every(Number.isFinite)) { p.x = x; p.z = z; p.yaw = yaw; p.moving = moving | 0; if (crouch === 1) p.crouch = true; else delete p.crouch; }
          } else if (m[0] === 'A') { act(this.S, pid, JSON.parse(m.slice(1)) as Action); this.events(); }
        } catch { /* malformed message */ }
      };
    } else {
      net.onSnap = (json) => {
        let msg: { S: State; ev: SimEvent[] };
        try { msg = JSON.parse(json) as { S: State; ev: SimEvent[] }; } catch { return; } // a broken message: wait for the next
        const { S, ev } = msg;
        if (!S?.save || !Array.isArray(S.players)) return;
        // a lean snapshot (see lean()): keep the reviews / looks / photos from the last full one
        const old = this.S;
        if (!S.save.reviews && old.save.reviews) S.save.reviews = old.save.reviews;
        if (!('pstats' in S) || S.pstats === undefined) { if (old.pstats) S.pstats = old.pstats; }
        if (S.result === undefined && old.result && (S.phase === 'staff' || S.phase === 'summary')) S.result = old.result;
        for (const p of S.players) if (!('look' in p)) { const o = old.players.find((q) => q.id === p.id); if (o) { p.look = o.look; if (o.photo) p.photo = o.photo; } }
        const mine = old.players.find((p) => p.id === this.me);
        let me = S.players.find((p) => p.id === this.me);
        if (!me) { if (!mine) return; me = { ...mine }; S.players.push(me); }
        me.x = this.pos.x; me.z = this.pos.z; me.yaw = this.yaw; me.moving = mine?.moving ?? 0; if (mine?.crouch) me.crouch = true; else delete me.crouch;
        S.events = ev;
        this.S = S;
        this.events();
      };
    }
  }

  private leanSig = ''; private leanN = 0;
  /** The snapshot to send: the parts that hardly ever change (the saved reviews, every chef's look and photo) only
   *  when they did, and every 3 s anyway (for someone who just joined); a client keeps its last copy meanwhile. */
  private lean(): State {
    const S = this.S, rv = S.save.reviews ?? [];
    const sig = `${S.result?.id ?? ''}|${rv.length}|${rv[rv.length - 1]?.text ?? ''}|${S.players.map((p) => `${p.id}:${JSON.stringify(p.look ?? null).length}:${p.photo ?? ''}`).join(',')}`;
    if (sig !== this.leanSig || ++this.leanN >= 30) { this.leanSig = sig; this.leanN = 0; return S; }
    return { ...S, save: { ...S.save, reviews: undefined }, players: S.players.map((p) => ({ ...p, look: undefined, photo: undefined })), pstats: undefined, result: undefined };
  }

  private netTick(dt: number) {
    const net = this.net;
    if (!net) return;
    this.netT += dt;
    if (this.netT < NET_DT) return;
    this.netT = 0;
    if (net.host) {
      net.raw('S' + JSON.stringify({ S: this.lean(), ev: this.outbox }));
      this.outbox = [];
    } else {
      const me = this.S.players.find((p) => p.id === this.me)!;
      const r = (v: number) => Math.round(v * 1000) / 1000;
      net.raw('P' + JSON.stringify([r(me.x), r(me.z), r(me.yaw), me.moving, me.crouch ? 1 : 0]));
    }
  }

  // ------------------------------------------------------------ input
  private bindInput(el: HTMLElement) {
    const canvas = this.world.renderer.domElement;
    addEventListener('keydown', (e) => {
      if (e.repeat) return;
      const k = e.code;
      if ((e.target as HTMLElement)?.closest?.('input, textarea')) { if (k === 'Escape') (e.target as HTMLElement).blur(); return; } // typing (shirt print, names)
      if (this.ui.wheel.open) { // the emote wheel takes the keys while it is up
        if (k === 'Escape') this.ui.wheel.close();
        else this.ui.wheel.key(k);
        if (k !== 'KeyG') return;
      }
      if (k === 'Escape' && this.fixer.isOpen && !this.ui.modal) { this.fixer.close(); return; } // (the mouse is free: just fold the dish back)
      if (k === 'Escape') {
        if (performance.now() - this.ui.pauseOpenedAt < 400) return; // the same Esc that released the mouse
        if (this.ui.locker?.open) void this.ui.locker.requestClose(); // asks first if there are unsaved changes
        else if (this.ui.modal) this.ui.closeAll(); else { this.ui.openPause(); document.exitPointerLock(); }
        return;
      }
      if (this.ui.cards.key(k)) return; // the level-up cards: 1 / 2 / 3
      if (k === 'KeyH') { this.ui.toggleHelp(); if (this.ui.helpOpen) document.exitPointerLock(); return; }
      // the pocket: Tab opens / closes it, 1 / 2 light what is in it (also while it is open)
      if (k === 'Tab' && (this.ui.pocket.open || !this.ui.modal)) { e.preventDefault(); this.ui.pocket.toggle(); return; }
      if (k === 'KeyB' && (this.ui.recipe.open || !this.ui.modal)) { this.ui.recipe.toggle(this.S); return; }
      // the stats window: level, money, rating, this shift, the crew's points
      if (k === 'KeyQ' && (this.ui.stats.open || !this.ui.modal)) { this.ui.stats.toggle(this.S, this.me); return; }
      if ((this.ui.pocket.open || !this.ui.modal) && this.ui.pocket.key(k)) return;
      if (this.ui.modal) return;
      if (k === 'ControlLeft' || k === 'ControlRight') { e.preventDefault(); this.toggleMouse(); return; }
      if (e.ctrlKey && /^Key[ASDFPRGHEQT]$/.test(k)) e.preventDefault(); // (Ctrl + a game key: no browser shortcut)
      this.keys.add(k);
      if (k === 'KeyE') this.use(false, true);
      if (k === 'KeyR') this.use(true, true);
      if (k === 'KeyV') this.toggleView();
      if (k === 'KeyF') this.fixer.key();
      if (k === 'KeyT') this.ui.toggleNeeds();
      if (k === 'KeyG') this.openWheel();
      if (k === 'Space') { if (this.onGround()) this.vy = 4.2; e.preventDefault(); }
    });
    addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
      if (e.code === 'KeyE' || e.code === 'KeyR') this.releaseKick(e.code);
      if (e.code === 'KeyE' && this.holding) { this.holding = false; this.send({ a: 'holdEnd' }); }
      if (e.code === 'KeyG') this.ui.wheel.release();
    });
    addEventListener('blur', () => this.keys.clear());
    canvas.addEventListener('click', () => { if (performance.now() - this.noLockAt > 600 && !this.fixer.isOpen) this.lockPointer(); });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    canvas.addEventListener('mousedown', (e) => {
      // locked (playing): left click = use / assemble / put down, right click = take apart / secondary.
      // unlocked: right-drag turns the camera.
      if (this.locked && this.ui.wheel.open) { if (e.button === 0) this.ui.wheel.click(); else this.ui.wheel.close(); return; }
      if (e.button === 0 && !this.ui.modal && this.fixer.click()) { if (!this.locked) this.noLockAt = performance.now(); return; } // a red layer of an opened dish
      if (this.locked && !this.ui.modal) {
        if (e.button === 2 && this.holdsRifle()) { this.scoped = true; return; } // the rifle: right mouse = the scope
        if (e.button === 0) { this.trigger = true; this.use(false, false); } else if (e.button === 2) this.use(true, false);
        return;
      }
      if (e.button === 2) this.rightDrag = true;
    });
    addEventListener('mouseup', (e) => {
      this.releaseKick(e.button === 0 ? 'm0' : e.button === 2 ? 'm2' : '');
      if (e.button === 2) { this.rightDrag = false; this.scoped = false; }
      if (e.button === 0) this.trigger = false;
      if (e.button === 0 && this.holding) { this.holding = false; this.send({ a: 'holdEnd' }); }
    });
    document.addEventListener('pointerlockchange', () => {
      const was = this.locked;
      this.locked = document.pointerLockElement === canvas;
      if (this.locked) this.freeMouse = false;
      this.ui.freeMouse(this.freeMouse && !this.locked);
      if (was && !this.locked && !this.ui.modal && !this.freeMouse) { this.ui.openPause(); this.fixer.close(); } // Esc while playing → pause menu
    });
    addEventListener('mousemove', (e) => {
      this.mouse.x = e.clientX; this.mouse.y = e.clientY;
      if (this.ui.wheel.open) { if (this.locked) this.ui.wheel.move(e.movementX, e.movementY); return; }
      if (!this.locked && !this.rightDrag) return;
      const sens = this.sens * (1 - 0.8 * this.scopeK); // the scope: finer aim
      this.camYaw -= e.movementX * 0.0032 * sens;
      this.camPitch = THREE.MathUtils.clamp(this.camPitch - e.movementY * 0.0028 * sens, -1.35, 1.1);
    });
    canvas.addEventListener('wheel', (e) => {
      this.dist = THREE.MathUtils.clamp(this.dist + Math.sign(e.deltaY) * 0.45, 0, 7);
      if (this.dist < 0.6 && e.deltaY < 0) this.dist = 0;
      else if (this.dist >= 0.6) this.thirdDist = this.dist;
      localStorage.setItem('cft-cam', this.dist < 0.6 ? '1' : '3');
    }, { passive: true });
    void el;
  }
  /** Football: a kick being charged (which button / key holds it; chip = the right one). */
  private kickCh: { t0: number; chip: boolean; key: 'm0' | 'm2' | 'KeyE' | 'KeyR' } | null = null;
  private kickK() { return this.kickCh ? Math.min(1, (performance.now() - this.kickCh.t0) / (BALL.charge * 1000)) : 0; }
  /** The button / key that charges the kick is up: kick along the aim with that power; A / D held = curl. */
  private releaseKick(key: string) {
    const c = this.kickCh;
    if (!c || c.key !== key) return;
    const pw = this.kickK(), d = this.world.camera.getWorldDirection(new THREE.Vector3());
    const curl = (this.keys.has('KeyD') ? 1 : 0) - (this.keys.has('KeyA') ? 1 : 0);
    this.kickCh = null;
    this.send({ a: 'kick', dx: d.x, dy: d.y, dz: d.z, pw, chip: c.chip, curl });
  }
  /** G: the emote wheel, with what this chef can do right now. */
  openWheel() {
    if (this.ui.wheel.open) { this.ui.wheel.close(); return; } // G again closes it
    if (this.ui.modal) return;
    const me = this.S.players.find((p) => p.id === this.me);
    if (!me) return;
    this.ui.wheel.setLook(me.look ?? this.myLook);
    this.ui.wheel.show({ held: !!me.held, playing: smoking(me.emote?.id) ? null : me.emote?.id ?? null });
  }
  /** Emoting: the camera swings out to third person so you can see yourself (and turn around the chef). */
  emoteCam = 0;
  get emoting() { const me = this.S.players.find((p) => p.id === this.me); return !!me?.emote; }

  /** V: first person ↔ third person (remembered). */
  toggleView() {
    this.dist = this.dist < 0.6 ? Math.max(1.4, this.thirdDist) : 0;
    localStorage.setItem('cft-cam', this.dist < 0.6 ? '1' : '3');
  }
  get firstPerson() { return this.dist < 0.6; }
  lockPointer() {
    if (this.ui.modal || params.has('nolock')) return;
    this.world.renderer.domElement.requestPointerLock?.()?.catch?.(() => {});
  }

  holdsRifle() { return this.S.players.find((p) => p.id === this.me)?.held?.t === 'rifle'; }
  /** The shooting range's gun in my hands (staff meal), if any. */
  heldGun() { const h = this.S.players.find((p) => p.id === this.me)?.held; return h?.t === 'gun' ? h.g : null; }
  /** Pull the trigger: the shot goes from the eye along the crosshair (the host checks the reload). */
  private fire() {
    const now = performance.now(), gun = this.heldGun();
    if (now - this.lastShot < (gun ? RANGE.guns[gun].gap : GULLS.reload) * 1000) return;
    this.lastShot = now;
    const cam = this.world.camera, d = cam.getWorldDirection(new THREE.Vector3()), o = cam.position;
    this.send({ a: 'shoot', ox: o.x, oy: o.y, oz: o.z, dx: d.x, dy: d.y, dz: d.z });
    this.recoilT = 0.3;
    const kick = gun === 'shotgun' ? 0.07 : gun === 'uzi' ? 0.012 : gun ? 0.03 : this.scoped ? 0.025 : 0.05;
    this.camPitch = Math.min(1.1, this.camPitch + kick); // the kick
    if (gun === 'uzi') this.camYaw += (Math.random() - 0.5) * 0.012;
  }

  private use(alt: boolean, fromKey: boolean) {
    const me = this.S.players.find((p) => p.id === this.me);
    if (!alt && me?.held?.t === 'gun') { this.fire(); return; } // a range gun: the left button always shoots
    if (!alt && me?.held?.t === 'rifle' && (!this.focus || !this.focus.p.main)) { this.fire(); return; }
    if (!alt && me?.held?.t === 'throw' && (!this.focus || !this.focus.p.main)) {
      const d = this.world.camera.getWorldDirection(new THREE.Vector3());
      this.send({ a: 'throw', dx: d.x, dy: d.y, dz: d.z });
      return;
    }
    if (!alt && me?.held?.t === 'spray' && (!this.focus || !this.focus.p.main)) {
      const d = this.world.camera.getWorldDirection(new THREE.Vector3());
      this.send({ a: 'spray', dx: d.x, dy: d.y, dz: d.z });
      return;
    }
    if (me && !me.held && ballNear(this.S, { ...me, x: this.pos.x, z: this.pos.z }) && (!this.focus || !this.focus.p.main || this.S.ball?.inside)) {
      // football: in the kitchen = out through the hatch at once; outside = hold to charge, release = the kick
      if (this.S.ball?.inside) { if (!alt) { const d = this.world.camera.getWorldDirection(new THREE.Vector3()); this.send({ a: 'kick', dx: d.x, dy: d.y, dz: d.z }); } return; }
      this.kickCh = { t0: performance.now(), chip: alt, key: fromKey ? (alt ? 'KeyR' : 'KeyE') : alt ? 'm2' : 'm0' };
      return;
    }
    if (!alt && this.placeAt && (!this.focus || !this.focus.p.main)) { this.send({ a: 'place', x: this.placeAt.x, z: this.placeAt.z }); return; }
    if (!this.focus) return;
    const { id, p } = this.focus;
    if (!alt && p.hold) { this.holding = true; this.send({ a: 'holdStart', id }); return; }
    if (STATION_BY_ID[id]?.kind === 'tablet' && !alt) { this.ui.openTablet(); document.exitPointerLock(); return; }
    if (!alt && p.main === HE.p.orderStaff) { this.ui.staff.openOrder(this.S); return; } // staff meal: kiosk / register
    if (!alt && STATION_BY_ID[id]?.kind === 'register' && p.main === HE.p.takeOrder) { this.ui.pos.show(this.S); return; } // the register screen (user s45)
    if (STATION_BY_ID[id]?.kind === 'locker' && !alt && p.main === HE.p.locker) { this.openLocker(); return; } // (else: unpack a carton)
    if (STATION_BY_ID[id]?.kind === 'radio' && !alt && p.main === HE.crew.radioOpen) { this.openRadio(); return; }
    const door = STATION_BY_ID[id]?.kind === 'door' && !alt && p.main ? STATION_BY_ID[id].arg! : null;
    if (door) this.doorWish.set(door, { open: !this.doorOpen(door), until: performance.now() + 700 });
    if ((alt && p.alt) || (!alt && p.main)) this.send({ a: 'use', id, alt });
    else if (quiet(id)) this.ui.nope(); // a click that does nothing in the kitchen: the crosshair shakes, no words (user s44)
    else if (p.info) this.ui.whisper(p.info); // elsewhere: why, for a moment (user s43: no instructions up front)
    void fromKey;
  }

  // ------------------------------------------------------------ movement
  groundAt(x: number, z: number) {
    const T = TRUCK;
    if ((x > T.minX - 0.12 && x < T.maxX && z > T.minZ && z < T.maxZ) || insideTruck(x, z)) return FLOOR; // kitchen + cab
    if (z > T.door.z0 && z < T.door.z1 && x <= T.minX && x > T.minX - 1.05) return FLOOR * (1 - (T.minX - x) / 1.05);
    if (CREW_ON.on) { // the crew caravan's floor, the pallet steps up to its door
      const C = CARAVAN;
      if (x > C.x0 && x < C.x1 && z > C.z0 && z < C.z1) return C.floor;
      if (x > C.door.x0 - 0.1 && x < C.door.x1 + 0.1 && z >= C.z1 && z < C.z1 + 0.7) return C.floor * (z < C.z1 + 0.35 ? 1 : 0.5);
    }
    return 0;
  }
  /** Inside the truck, or on its back door ramp. */
  truckZone(x: number, z: number) { const T = TRUCK; return insideTruck(x, z) || (z > T.door.z0 - 0.1 && z < T.door.z1 + 0.1 && x <= T.minX && x > T.minX - 1.15); }
  /** Kept out of the truck: community service, or the staff meal (only the cook stays inside). */
  lockedOut() {
    const me = this.S.players.find((p) => p.id === this.me);
    return !!me?.penance || (this.S.phase === 'staff' && !!this.S.staff && this.S.staff.cook !== this.me && this.S.staff.sub === 'cook');
  }
  /** Community service: out of the truck, onto the promenade by the back door. */
  private evict() {
    const T = TRUCK, me = this.S.players.find((p) => p.id === this.me);
    this.fx.puff(this.pos.clone().add(new THREE.Vector3(0, 0.9, 0)), '#ffffff', 10, 0.4);
    this.pos.set(T.minX - 1.9, 0, (T.door.z0 + T.door.z1) / 2 + 1.1);
    this.vy = 0; this.knock.set(0, 0);
    this.yaw = -Math.PI / 2; this.camYaw = this.yaw + Math.PI;
    this.fx.puff(this.pos.clone().add(new THREE.Vector3(0, 0.9, 0)), '#ffffff', 10, 0.4);
    if (me?.penance) this.ui.banner(HE.smoke.evicted, HE.smoke.evictedSub(me.penance.total));
    else if (this.S.phase === 'staff' && !this.drawing) this.ui.toast(HE.staff.locked, 'info');
  }
  onGround() { return this.pos.y <= this.groundAt(this.pos.x, this.pos.z) + 0.02; }

  private move(dt: number) {
    const fwd = (this.keys.has('KeyW') || this.keys.has('ArrowUp') ? 1 : 0) - (this.keys.has('KeyS') || this.keys.has('ArrowDown') ? 1 : 0);
    const side = (this.keys.has('KeyD') || this.keys.has('ArrowRight') ? 1 : 0) - (this.keys.has('KeyA') || this.keys.has('ArrowLeft') ? 1 : 0);
    const me = this.S.players.find((p) => p.id === this.me)!;
    if (this.podiumOn) {
      const i = this.podiumIdx(this.me), at = podiumAt(), sp = i >= 0 ? podiumSpot(i, at.hx, at.z0) : { x: at.hx - 3, z: at.z0 + 1.5, yaw: 0, y: 0 };
      this.pos.set(sp.x, sp.y, sp.z); this.vy = 0; this.yaw = sp.yaw; this.knock.set(0, 0); this.flungT = 0;
      me.x = sp.x; me.z = sp.z; me.yaw = sp.yaw; me.moving = 0;
      return;
    }
    if (this.outro) {
      const i = Math.max(0, this.S.players.indexOf(me)), at = lineupPos(i, this.S.players.length);
      this.pos.set(at.x, 0, at.z); this.vy = 0; this.yaw = at.yaw; this.knock.set(0, 0); this.flungT = 0;
      me.x = at.x; me.z = at.z; me.yaw = at.yaw; me.moving = 0;
      return;
    }
    if (me.dead) { // shot dead: lying in the blood, facing the shooter (fell back away from them)
      this.vy = 0; this.knock.set(0, 0); this.flungT = 0;
      this.yaw = Math.atan2(me.dead.x - this.pos.x, me.dead.z - this.pos.z);
      me.x = this.pos.x; me.z = this.pos.z; me.yaw = this.yaw; me.moving = 0;
      return;
    }
    if (me.sit != null) { // on the caravan's couch / a cab seat: any move gets you up
      const st = couchSeat(me.sit);
      if ((fwd || side) && performance.now() - this.standSent > 400) { this.standSent = performance.now(); this.send({ a: 'stand' }); }
      if (!(fwd || side) || this.client) {
        this.pos.set(st.x, st.y, st.z); this.vy = 0; this.yaw = st.yaw;
        me.x = st.x; me.z = st.z; me.yaw = st.yaw; me.moving = 0;
        return;
      }
      this.pos.x = st.up.x; this.pos.z = st.up.z; me.x = this.pos.x; me.z = this.pos.z; // up, a step off the seat
    }
    if (me.meal) {
      const st = seatPos(me.meal.seat);
      this.pos.set(st.x, 0, st.z); this.vy = 0; this.yaw = st.yaw;
      me.x = st.x; me.z = st.z; me.yaw = st.yaw; me.moving = 0;
      return;
    }
    let mx = 0, mz = 0;
    const flung = this.flungT > 0;
    if (flung) this.flungT -= dt;
    if ((fwd || side) && !flung) {
      // camera looks along (sin camYaw, cos camYaw) reversed: camera sits behind → forward = -camDir
      const cy = this.camYaw + Math.PI;
      const fx = Math.sin(cy), fz = Math.cos(cy), rx = -fz, rz = fx;
      mx = fx * fwd + rx * side; mz = fz * fwd + rz * side; // r = the camera's right (D)
      const l = Math.hypot(mx, mz); mx /= l; mz /= l;
    }
    // high: the steering floats (lags behind the keys) and drifts off to the sides
    const hk = highK(me);
    if (hk > 0) {
      const t = performance.now() / 1000;
      if (mx || mz) { const w = (Math.sin(t * 0.9) * 0.35 + Math.sin(t * 2.3) * 0.12) * hk, c = Math.cos(w), s = Math.sin(w); [mx, mz] = [mx * c - mz * s, mx * s + mz * c]; }
      this.hv.lerp(new THREE.Vector2(mx, mz), 1 - Math.exp(-dt * (2.2 + 18 * (1 - hk))));
      if (this.hv.lengthSq() < 0.004 && !(mx || mz)) this.hv.set(0, 0);
      mx = this.hv.x; mz = this.hv.y;
    } else this.hv.set(mx, mz);
    const crouch = this.keys.has('KeyC') && !me.dead && me.sit == null;
    const run = !crouch && (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight'));
    let speed = crouch ? TUNING.walk * TUNING.crouchSpeed : run ? TUNING.run : TUNING.walk;
    speed *= 1 - (1 - TUNING.highSpeed) * hk;
    if (me.held?.t === 'box') speed *= TUNING.carryHeavy;
    if (me.brk) speed *= TUNING.breakSpeed; // cigarette break bonus
    if (me.caf) speed *= CREW.speed; // coffee buzz
    // the truck rocks: inside, the floor tilts and the chef slides down it
    const drift = insideTruck(this.pos.x, this.pos.z) ? this.rockA * ROCK.drift : 0;
    // pushing the truck: face it and stay put
    const pushSt = me.hold ? STATION_BY_ID[me.hold.id] : undefined;
    if (pushSt?.kind === 'push') { this.yaw = pushSt.arg === 'n' ? 0 : Math.PI; mx = mz = 0; }
    const nx = this.pos.x + (mx * speed + this.knock.x) * dt, nz = this.pos.z + (mz * speed + this.knock.y + drift) * dt;
    // the jet keeps pushing while it shoots, then the slide on the wet floor slows down
    this.knock.multiplyScalar(Math.exp(-dt * (flung && FLUNG_T - this.flungT < TUNING.jetFor * 0.55 ? 1.1 : 3.6)));
    if (this.knock.lengthSq() < 0.01) this.knock.set(0, 0);
    const r = 0.27;
    let px = nx, pz = nz;
    const ups = this.S.save.upgrades;
    for (let it = 0; it < 2; it++) for (const b of COLLIDERS) {
      if ((b.needs && !ups.includes(b.needs)) || (b.without && ups.includes(b.without))) continue; // an upgrade not bought yet (or replaced)
      const cx = THREE.MathUtils.clamp(px, b.x0, b.x1), cz = THREE.MathUtils.clamp(pz, b.z0, b.z1);
      const dx = px - cx, dz = pz - cz, d = Math.hypot(dx, dz);
      if (d < r) {
        if (d > 1e-5) {
          px = cx + (dx / d) * r; pz = cz + (dz / d) * r;
          // flying into a wall / counter: bounce off it (bonk)
          const nx2 = dx / d, nz2 = dz / d, kn = this.knock.x * nx2 + this.knock.y * nz2;
          if (kn < -1.5) {
            this.knock.x -= 1.5 * kn * nx2; this.knock.y -= 1.5 * kn * nz2;
            this.shakeT = Math.max(this.shakeT, 0.35);
            this.fx.puff(new THREE.Vector3(px - nx2 * 0.3, this.pos.y + 0.9, pz - nz2 * 0.3), '#ffffff', 6, 0.22);
          }
        }
        else { px = this.pos.x; pz = this.pos.z; }
      }
    }
    // community service: the truck (door + ramp included) is locked for this chef until the butts are picked up
    if (this.lockedOut() && this.evictT <= 0 && !this.truckZone(this.pos.x, this.pos.z) && this.truckZone(px, pz)) {
      px = this.pos.x; pz = this.pos.z;
      if (this.lockT <= 0) { this.ui.toast(me.penance ? HE.smoke.locked : HE.staff.locked, 'bad'); this.lockT = 2.5; }
    }
    this.pos.x = px; this.pos.z = pz;
    // gravity + floor
    const gy = this.groundAt(px, pz);
    this.vy -= 14 * dt;
    this.pos.y += this.vy * dt;
    if (this.pos.y <= gy) { this.pos.y = gy; this.vy = 0; }
    const still = this.emoting && !(mx || mz);
    if (flung || pushSt?.kind === 'push') { /* flying / lying: keeps facing the jet; pushing: facing the truck */ }
    else if (still) { /* emoting in place: the camera orbits, the chef keeps facing where they were */ }
    else if (this.locked && this.dist < 0.6) this.yaw = this.camYaw + Math.PI;
    else if (mx || mz) {
      const target = Math.atan2(mx, mz);
      let d = target - this.yaw; d = Math.atan2(Math.sin(d), Math.cos(d));
      this.yaw += d * Math.min(1, dt * 14);
    } else if (this.locked) {
      const target = this.camYaw + Math.PI;
      let d = target - this.yaw; d = Math.atan2(Math.sin(d), Math.cos(d));
      this.yaw += d * Math.min(1, dt * 10);
    }
    me.x = this.pos.x; me.z = this.pos.z; me.yaw = this.yaw;
    me.moving = mx || mz ? (run ? 2 : 1) : 0;
    if (crouch) me.crouch = true; else delete me.crouch;
    this.crouchK += ((crouch ? 1 : 0) - this.crouchK) * Math.min(1, dt * 12);
  }

  /** I was shot dead by a customer (until the respawn). */
  get deadMe() { return this.S.players.find((p) => p.id === this.me)?.dead ?? null; }

  /** The staff meal's ending is playing (the crew lines up, awards, lights off). */
  get outro() { return this.S.phase === 'staff' && this.S.staff?.sub === 'end'; }
  /** The podium is playing (after the ending, before the summary). */
  get podiumOn() { return this.S.phase === 'staff' && this.S.staff?.sub === 'podium'; }
  /** My spot on the podium (−1 = not on it). */
  private podiumIdx(pid: string) { return podiumRows(this.S.result).findIndex((r) => r.pid === pid); }

  /** The ending's camera: from wherever it was, round to the crew dancing in a row in front of the truck, then it
   *  pulls out and up while the lights go off. */
  private outroCam() {
    const cam = this.world.camera, t = this.outroT, T = TRUCK, hx = (T.hatch.x0 + T.hatch.x1) / 2;
    const ss = (a: number, b: number, x: number) => { const k = Math.max(0, Math.min(1, (x - a) / (b - a))); return k * k * (3 - 2 * k); };
    const crew = new THREE.Vector3(hx, 1.0, T.maxZ + 2.4), truck = new THREE.Vector3(hx + 0.8, 1.6, 0);
    const out = ss(STAFF.outroAwards[1], STAFF.outro, t);
    const az = -0.4 + 0.8 * Math.min(1, t / STAFF.outroAwards[1]) + 0.3 * out;
    const dist = 4.6 + 1.6 * ss(0, STAFF.outroAwards[1], t) + 9 * out, h = 0.6 + 0.4 * ss(0, STAFF.outroAwards[1], t) + 4.5 * out;
    const look = crew.clone().lerp(truck, out);
    const pos = new THREE.Vector3(crew.x + Math.sin(az) * dist, crew.y + h, crew.z + Math.cos(az) * dist);
    cam.position.copy(pos); cam.lookAt(look);
    // the first second: a smooth move from where the player's camera was
    const k = ss(0, 1.2, t);
    if (this.outroFrom && k < 1) {
      cam.position.lerpVectors(this.outroFrom.p, pos, k);
      cam.quaternion.slerpQuaternions(this.outroFrom.q, cam.quaternion.clone(), k);
    }
    const mine = this.chars.get(this.me);
    if (mine) mine.root.visible = true;
  }

  /** The podium's camera: from high and wide, slowly down to the crew's eye level in front of the blocks, a gentle
   *  sway, and a little push in when the 1st lands. */
  private podiumCam() {
    const cam = this.world.camera, t = this.podT, at = podiumAt();
    const ss = (a: number, b: number, x: number) => { const k = Math.max(0, Math.min(1, (x - a) / (b - a))); return k * k * (3 - 2 * k); };
    const k = ss(0, landAt(0), t), push = ss(landAt(0) - 0.3, landAt(0) + 1.2, t), sway = Math.sin(Math.max(0, t - landAt(0)) * 0.45);
    const cx = at.hx + 0.75 + 2.6 * (1 - k) + 0.45 * sway, cz = at.z0 + 10.5 - 3.6 * k - 0.6 * push, cy = 3.4 - 1.65 * k - 0.15 * push;
    cam.position.set(cx, cy, cz);
    cam.lookAt(at.hx + 0.6, 1.05 + 0.25 * (1 - k), at.z0);
    const mine = this.chars.get(this.me);
    if (mine) mine.root.visible = true;
  }

  /** The podium: built when it starts (the screen is black then), played on a local clock, thrown away after. */
  private podiumTick(dt: number) {
    const on = this.podiumOn && !!this.S.result, T = this.truck, L = T.interiorLight;
    if (this.podUi !== on) { this.podUi = on; document.getElementById('ui')?.classList.toggle('podiumOn', on); }
    if (!on) {
      if (this.podV) { // over: the summary is up
        this.podV.dispose(); this.podV = null;
        if (this.podLight) { L.position.copy(this.podLight.p); L.distance = this.podLight.d; this.podLight = null; }
        this.ui.podium.hide();
      }
      this.podT = -1;
      return;
    }
    const R = this.S.result!, rows = podiumRows(R), at = podiumAt();
    const last = this.podT;
    if (!this.podV) {
      this.podT = 0;
      this.podV = new PodiumView(at.hx, at.z0, rows.some((r) => r.prize), rows.length);
      this.world.scene.add(this.podV.group); this.worldKids.add(this.podV.group);
      // the truck's interior light (off for the ending) becomes the podium's stage light: no new light in the scene
      this.podLight = { p: L.position.clone(), d: L.distance };
      L.position.copy(L.parent ? L.parent.worldToLocal(new THREE.Vector3(at.hx + 0.6, 4.2, at.z0 + 2.2)) : new THREE.Vector3(at.hx + 0.6, 4.2, at.z0 + 2.2));
      L.distance = 16;
      this.ui.podium.show(R, rows, this.me, rows.map((_, i) => landAt(i)), this.S.players.filter((p) => !p.bot).length < 2);
    } else this.podT += dt;
    const t = this.podT;
    this.podV.update(t, dt, last);
    // the light comes up with the blocks; the truck behind stays dark
    if (this.lightBase < 0) this.lightBase = L.intensity;
    L.intensity = 42 * Math.min(1, t / 1.2) * (1 - Math.max(0, Math.min(1, (t - PODIUM.fadeOut) / 1)));
    T.heatLamps.forEach((h) => { h.visible = false; });
    const fade = t < PODIUM.fadeIn ? 1 - t / PODIUM.fadeIn : Math.max(0, Math.min(1, (t - PODIUM.fadeOut) / (PODIUM.t - PODIUM.fadeOut - 0.25)));
    this.ui.fade(fade);
    // the cards follow their chef's x on the screen
    const cam = this.world.camera, w = innerWidth, v = new THREE.Vector3();
    const xs = rows.map((_, i) => { const sp = podiumSpot(i, at.hx, at.z0); v.set(sp.x, sp.y, sp.z).project(cam); return (v.x * 0.5 + 0.5) * w; });
    this.ui.podium.tick(t, xs, fade);
    // the sounds of each moment
    const hit = (x: number) => last >= 0 && last < x && t >= x;
    const spotV = (i: number) => { const sp = podiumSpot(i, at.hx, at.z0); return new THREE.Vector3(sp.x, sp.y + 1, sp.z); };
    if (hit(PODIUM.rise[0])) sfx.play('shutter', null, 0.35, 0, 1.4);
    rows.forEach((r, i) => {
      if (hit(PODIUM.drop[3 - i])) sfx.play(pick(WHOOSH), spotV(i), 0.7, 0, 0.9 + Math.random() * 0.2);
      if (hit(landAt(i))) {
        sfx.play('thump', spotV(i), 1);
        this.fx.puff(spotV(i).setY(PODIUM.heights[i] + 0.1), '#ffffff', 10, 0.3);
        if (i === 3) sfx.play('laugh1', null, 0.45);
        else if (i > 0) sfx.play('badge', null, 0.7);
        else { sfx.play('fanfare', null, 0.9); sfx.play('cheer', null, 0.8, 0.15); }
      }
      if (i === 0 && r.prize) for (let k = 0; k < 5; k++) if (hit(landAt(0) + 1.1 + k * 0.22)) sfx.play('coin', spotV(0), 0.6, 0, 0.9 + k * 0.06);
    });
  }

  /** The ending, step by step: the truck's lights go off one by one, the shutter comes down, a fade to black. */
  private outroLights(dt: number) {
    const T = this.truck, on = this.outro;
    if (on) { if (this.outroT < 0) { this.outroT = 0; this.outroFrom = { p: this.world.camera.position.clone(), q: this.world.camera.quaternion.clone() }; } else this.outroT += dt; }
    else { this.outroT = -1; this.outroFrom = null; }
    const t = this.outroT, L = STAFF.outroLights;
    if (this.lightBase < 0) this.lightBase = T.interiorLight.intensity;
    if (this.podiumOn) { this.ui.staff.awardsTick(-1); return; } // the podium runs the light and the fade
    T.interiorLight.intensity = on && t > L ? this.lightBase * Math.max(0, 1 - (t - L) * 3) * (t - L < 0.5 ? (Math.random() < 0.5 ? 0.2 : 1) : 1) : this.lightBase;
    T.heatLamps.forEach((h, i) => { h.visible = !(on && t > L + 0.5 + i * 0.25); });
    this.ui.staff.awardsTick(on ? t : -1);
    this.ui.fade(on ? Math.max(0, Math.min(1, (t - STAFF.outroFade) / (STAFF.outro - STAFF.outroFade - 0.3))) : 0);
  }

  private camera() {
    if (this.outro && this.outroT >= 0) { this.outroCam(); return 0; }
    if (this.podiumOn && this.podT >= 0) { this.podiumCam(); return 0; }
    const cam = this.world.camera;
    const dead = this.deadMe;
    this.emoteCam += ((this.emoting || this.flungT > 0 || dead ? 1 : 0) - this.emoteCam) * (this.flungT > 0 || dead ? 0.2 : 0.08);
    const lying = this.flungT > 0 ? 0.6 : dead ? 0.85 : 0; // flung / dead: the camera pulls out and down, so you see yourself on the floor
    const seated = this.S.players.find((p) => p.id === this.me)?.sit != null ? 0.38 : 0; // on a seat: the eyes come down
    const target = new THREE.Vector3(this.pos.x, this.pos.y + 1.55 - seated - this.crouchK * 0.55 - this.emoteCam * (0.5 + lying), this.pos.z); // emoting: lower, to see the whole chef
    if (dead) { const a = Math.atan2(this.pos.x - dead.x, this.pos.z - dead.z); target.x += Math.sin(a) * 0.5; target.z += Math.cos(a) * 0.5; } // the middle of the body (fell back)
    const dir = new THREE.Vector3(Math.sin(this.camYaw) * Math.cos(this.camPitch), -Math.sin(this.camPitch), Math.cos(this.camYaw) * Math.cos(this.camPitch));
    let d = this.scopeK > 0.4 ? 0 : Math.max(this.dist, this.emoteCam * (dead ? 3.6 : 3)); // through the scope: first person
    if (d > 0.05) {
      this.ray.set(target, dir);
      this.ray.far = d + 0.2;
      const hit = this.ray.intersectObjects([...this.truck.solids, ...this.restroom.solids, ...(this.caravan.group.visible ? this.caravan.solids : [])], false).find((x) => shown(x.object));
      if (hit) d = Math.max(0, hit.distance - 0.2);
    }
    const shoulder = d > 0.6 ? 0.35 : 0;
    cam.position.copy(target).addScaledVector(dir, d);
    cam.position.x += Math.cos(this.camYaw) * shoulder * 0; // centred (Roblox-like)
    cam.lookAt(target.clone().addScaledVector(dir, -1));
    const camFloor = this.groundAt(cam.position.x, cam.position.z) + 0.25; // never under the (kitchen) floor
    if (cam.position.y < camFloor) cam.position.y = camFloor;
    if (this.radioK > 0.001) this.radioCam();
    const mine = this.chars.get(this.me);
    if (mine) mine.root.visible = d > 0.5 && this.radioK < 0.3;
    void shoulder;
    return d;
  }
  /** The radio's panel is open: the camera eases in to just in front of the radio, looking a little down at it, so the
   *  radio sits in the top half of the screen above the faceplate. */
  private radioCam() {
    const cam = this.world.camera, R = this.caravan.radio, k = this.radioK * this.radioK * (3 - 2 * this.radioK);
    const at = R.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0, 0.13, 0));
    const front = new THREE.Vector3(0, 0, 1).applyQuaternion(R.getWorldQuaternion(new THREE.Quaternion())).setY(0).normalize();
    const eye = at.clone().addScaledVector(front, 0.78).add(new THREE.Vector3(0, 0.2, 0));
    const look = at.clone().add(new THREE.Vector3(0, -0.2, 0));
    const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(eye, look, new THREE.Vector3(0, 1, 0)));
    cam.position.lerp(eye, k);
    cam.quaternion.slerp(q, k);
  }

  // ------------------------------------------------------------ focus (which station the prompt is on)
  private pickFocus() {
    const S = this.S, me = S.players.find((p) => p.id === this.me)!;
    const cam = this.world.camera;
    if (me.meal || this.ui.radio.open) { this.focus = null; this.placeAt = null; this.ghost.visible = false; this.mark.visible = false; this.sel.hide(); this.ui.prompt(null, 0, 0, 0); return; } // eating / at the radio's panel
    // Roblox-style proximity prompts: of the stations in reach, the one closest to the middle of the screen
    // (and to the player) gets the prompt; off-screen ones never do.
    const look = cam.getWorldDirection(new THREE.Vector3());
    let best = null as { id: string; p: Prompt } | null, bs = 1e9;
    // the crosshair right on a thing (user s41: holding something, a click puts it down where you look; a station only
    // takes it when the crosshair is right on it): the best of those, by the same score

    const aimAt = (a: THREE.Vector3) => { const v = a.clone().sub(cam.position), along = v.dot(look); return along > 0 ? v.addScaledVector(look, -along).length() : 9; };
    // user s41b: precise. A thing is in focus only while the crosshair ray passes within its radius r; the closest
    // to the ray (by r), then the nearest, wins. Nothing under the crosshair = nothing (no guessing from afar)
    let bestR = 0;
    const aim = (id: string, a: THREE.Vector3, pr: Prompt, _score: number, r = 0.2) => {
      const d = aimAt(a);
      if (d >= r) return;
      const sc = d / r + a.distanceTo(cam.position) * 0.12 + (pr.main || pr.alt || pr.hold ? 0 : 0.3);
      if (sc < bs) { bs = sc; best = { id, p: pr }; bestR = r; }
    };
    for (const st of STATIONS) {
      if (st.kind === 'door' || st.kind === 'cab' || !stationOn(S, st) || !canReach(S, me, st) || doorOf(st)) continue; // (doors and what's behind them: aimDoors)
      const a = this.truck.anchor(st.id);
      const ndc = a.clone().project(cam);
      if (ndc.z > 1 || Math.abs(ndc.x) > 0.95 || Math.abs(ndc.y) > 0.95) continue;
      const v = a.clone().sub(cam.position);
      const ang = v.normalize().angleTo(look);
      const dist = Math.hypot(a.x - me.x, a.z - me.z);
      const pr = prompt(S, this.me, st.id);
      if (!pr) continue;
      const actionable = pr.main || pr.alt || pr.hold ? 0 : 0.35;
      const score = ang * 1.2 + dist * 0.45 + actionable;
      aim(st.id, a, pr, score, AIM_R[st.kind] ?? 0.2);
    }
    // doors under the counters + what's behind the open ones, cartons put down: the ray against the whole thing (user s51)
    let solid = aimDoors(S, me, cam.position, look, this.truck.cabs, (id) => this.doorOpen(id), (id) => this.cabOpen.get(id) ?? 0);
    // items put down anywhere are pick-up points too
    const anchors: Record<string, THREE.Vector3> = {};
    for (const l of S.loose ?? []) {
      if (!canReachLoose(me, l)) continue;
      if (l.item.t === 'box') { // a carton: the whole of it (a click on a pile = its top one)
        const y = FLOOR + l.y, z = sizeOf(l.item), t = rayBox(cam.position, look, l.x, y, l.z, z.w, z.h, z.d, l.yaw);
        if (t < 0 || (solid && solid.t <= t)) continue;
        let top = l;
        for (let q: typeof l | undefined = l, n = 0; q && n < 9; n++) { top = q; const id: number = q.id; q = S.loose!.find((w) => w.on === id); }
        const id = `L${top.id}`, pr = prompt(S, this.me, id);
        if (pr) solid = { id, p: pr, t, box: { x: top.x, y: FLOOR + top.y, z: top.z, ...z, yaw: top.yaw } };
        continue;
      }
      const a = new THREE.Vector3(l.x, FLOOR + l.y + 0.06, l.z), id = `L${l.id}`;
      const ndc = a.clone().project(cam);
      if (ndc.z > 1 || Math.abs(ndc.x) > 0.95 || Math.abs(ndc.y) > 0.95) continue;
      const pr = prompt(S, this.me, id);
      if (!pr) continue;
      const score = a.clone().sub(cam.position).normalize().angleTo(look) * 1.2 + Math.hypot(a.x - me.x, a.z - me.z) * 0.45 - 0.05;
      anchors[id] = a; aim(id, a, pr, score, 0.22);
    }
    // stains on the floor (mop them). User s50: aiming at a stain was hard, so the crosshair's spot on the floor
    // counts anywhere on the stain (not just near its middle)
    for (const q of S.spills ?? []) {
      if (!canReachSpill(me, q)) continue;
      const a = new THREE.Vector3(q.x, (q.inside ? FLOOR : 0) + 0.02, q.z), id = `P${q.id}`;
      const ft = (a.y - cam.position.y) / look.y;
      if (ft > 0 && ft < 5 && Math.hypot(cam.position.x + look.x * ft - q.x, cam.position.z + look.z * ft - q.z) < 0.5) {
        const pr = prompt(S, this.me, id);
        if (pr) { anchors[id] = a; const sc = a.distanceTo(cam.position) * 0.12 + (pr.hold ? -0.2 : 0.3); if (sc < bs) { bs = sc; best = { id, p: pr }; bestR = 0.3; } continue; }
      }
      const ndc = a.clone().project(cam);
      if (ndc.z > 1 || Math.abs(ndc.x) > 0.95 || Math.abs(ndc.y) > 0.95) continue;
      const pr = prompt(S, this.me, id);
      if (!pr) continue;
      const score = a.clone().sub(cam.position).normalize().angleTo(look) * 1.2 + Math.hypot(a.x - me.x, a.z - me.z) * 0.45 + (pr.hold ? 0 : 0.35);
      anchors[id] = a; aim(id, a, pr, score, 0.3);
    }
    // a seagull on the pass / a table in reach: shoo it
    for (const g of S.gulls ?? []) {
      if (!canReachGull(S, me, g)) continue;
      const b = gullBody(g, S.time), a = new THREE.Vector3(b.x, b.y, b.z), id = `G${g.id}`;
      const ndc = a.clone().project(cam);
      if (ndc.z > 1 || Math.abs(ndc.x) > 0.95 || Math.abs(ndc.y) > 0.95) continue;
      const pr = prompt(S, this.me, id);
      if (!pr) continue;
      const score = a.clone().sub(cam.position).normalize().angleTo(look) * 1.2 + Math.hypot(a.x - me.x, a.z - me.z) * 0.45 - 0.25;
      anchors[id] = a; aim(id, a, pr, score, 0.35);
    }
    // a rowdy customer in reach outside: slap him
    for (const c of S.customers) {
      if (!c.ars || !canSlap(me, c, S.time)) continue;
      const v = this.custs.get(c.id), a = v ? v.ch.head.getWorldPosition(new THREE.Vector3()) : new THREE.Vector3(c.x, 1.5, c.z), id = `C${c.id}`;
      const ndc = a.clone().project(cam);
      if (ndc.z > 1 || Math.abs(ndc.x) > 0.95 || Math.abs(ndc.y) > 0.95) continue;
      const pr = prompt(S, this.me, id);
      if (!pr) continue;
      const score = a.clone().sub(cam.position).normalize().angleTo(look) * 1.2 + Math.hypot(a.x - me.x, a.z - me.z) * 0.45 - 0.3;
      anchors[id] = a; aim(id, a, pr, score, 0.45);
    }
    // the solid thing wins over whatever is behind it (a pan on the counter over a door…); something in front of it
    // (a stain or a thing on the floor, a stool in the aisle) wins over it
    if (solid) {
      const b = best as { id: string; p: Prompt } | null, door = solid.id[0] !== 'L', ba = b && (anchors[b.id] ?? this.truck.anchor(b.id));
      const nearer = !!b && !!ba && ba.clone().sub(cam.position).dot(look) < solid.t - 0.02 && (!door || !STATION_BY_ID[b.id] || inAisle(b.id));
      if (nearer) solid = null;
      else {
        const at = cam.position.clone().addScaledVector(look, solid.t);
        best = { id: solid.id, p: solid.p }; bestR = 0; anchors[solid.id] = at;
      }
    }
    // holding something: it can be put down where the crosshair meets a counter / the floor. Free placement wins
    // unless the crosshair is right on something that takes it (user s41: no snapping to a tray a hand away)
    this.placeAt = null;
    let hit: { x: number; y: number; z: number } | null = null;
    if (me.held && me.held.t !== 'throw' && me.held.t !== 'spray') {
      const o = cam.position, d = look;
      for (const y of [TRUCK.counterH, 0]) {
        const t = (FLOOR + y - o.y) / d.y;
        if (!(t > 0 && t < 4)) continue;
        const x = o.x + d.x * t, z = o.z + d.z * t;
        if (surfaceAt(x, z) !== y) continue;
        hit = placeSpot(S, me, x, z); // (snaps onto an assembly tray)
        break;
      }
    }
    const busy = !!best && !!(best.p.main || best.p.hold); // a real action wins over putting things down
    const throwing = me.held?.t === 'throw' && !busy && this.S.phase === 'staff';
    this.aimPreview(throwing ? me : null, look);
    this.sprayPreview(me.held?.t === 'spray' && !busy ? me : null, look);
    if (!throwing && me.held?.t !== 'spray') {
      const near = !me.held && ballNear(S, { ...me, x: this.pos.x, z: this.pos.z }) && (!busy || !!S.ball?.inside);
      if (this.kickCh && (S.phase !== 'staff' || me.held || this.ui.modal)) this.kickCh = null;
      this.ui.kickMeter(this.kickCh ? this.kickK() : null, !!this.kickCh?.chip, !!this.kickCh && !ballNear(S, { ...me, x: this.pos.x, z: this.pos.z }));
      const reload = performance.now() - this.lastShot < GULLS.reload * 1000;
      this.ui.aimHint(me.held?.t === 'gun' && !busy ? (me.held.g === 'uzi' ? HE.staff.uziHint : HE.staff.gunHint) : me.held?.t === 'rifle' && !busy && this.scopeK < 0.5 ? (reload ? HE.gull.reload : HE.gull.rifleHint) : near && !this.kickCh ? (S.ball?.inside ? HE.staff.kickOut : HE.staff.kickHint) : null);
    }
    if (hit && !busy && (!solid || solid.id[0] === 'L')) this.placeAt = hit;
    if (this.placeAt && !busy) {
      best = { id: 'PLACE', p: { main: HE.p.place, info: best?.p.info } };
      anchors.PLACE = new THREE.Vector3(this.placeAt.x, FLOOR + this.placeAt.y, this.placeAt.z);
    }
    this.ghost.visible = !!this.placeAt && me.held?.t !== 'box';
    this.outline(solid as Aim | null, me);
    if (this.ghost.visible && this.placeAt) {
      if (!this.ghost.parent) { this.ghost.rotation.x = -Math.PI / 2; this.ghost.renderOrder = 10; this.world.scene.add(this.ghost); }
      this.ghost.position.set(this.placeAt.x, FLOOR + this.placeAt.y + 0.004, this.placeAt.z);
    }
    this.focus = best && best.id !== 'PLACE' ? best : null;
    // the target ring (user s41b: a clear sign of what a click will touch) + the crosshair lights up over an action
    const act = !!this.focus && !!(this.focus.p.main || this.focus.p.alt || this.focus.p.hold);
    if (!this.mark.parent) this.world.scene.add(this.mark);
    this.mark.visible = !!this.focus && bestR > 0 && !this.fixer?.isOpen;
    if (this.focus) {
      const ma = anchors[this.focus.id] ?? this.truck.anchor(this.focus.id);
      this.mark.position.copy(ma); this.mark.scale.setScalar(Math.max(0.08, Math.min(0.36, bestR * 0.95)));
      this.mark.material.opacity = act ? 0.75 : 0.3;
    }
    this.ui.crossOn(act);
    if (best && this.fixer?.isOpen) this.ui.prompt(null, 0, 0, 0); // the opened dish's labels are there
    else if (best) {
      let shown = best.p, up = 0.18;
      const w = this.world.renderer.domElement.clientWidth, h = this.world.renderer.domElement.clientHeight;
      const lo = best.id[0] === 'L' ? S.loose?.find((l) => `L${l.id}` === best!.id) : undefined;
      if (best.p.alt && (lo?.item.t === 'build' || (best.id === 'pboard' && !S.pita?.wrapped))) {
        // a burger on its paper / the pita board: right click takes the last part off, no text, no marker (user s42)
        shown = { ...best.p, alt: undefined };
        const a = lo ? new THREE.Vector3(lo.x, FLOOR + lo.y, lo.z) : this.truck.anchor(best.id), o = this.slots.get(lo ? `loose${lo.id}` : 'pita');
        up = Math.max(up, (o ? new THREE.Box3().setFromObject(o).max.y : a.y) - a.y + 0.12);
      }
      const sp = (anchors[best.id] ?? this.truck.anchor(best.id)).clone().add(new THREE.Vector3(0, up, 0)).project(cam);
      const hid = me.hold?.id ?? '', need = hid[0] === 'P' ? TUNING.mopSpill : STATION_BY_ID[hid]?.kind === 'table' ? TUNING.cleanTable : STATION_BY_ID[hid]?.kind === 'toilet' ? TOILET.clean : TUNING.extinguish;
      const pushing = STATION_BY_ID[hid]?.kind === 'push';
      const holdK = pushing ? Math.min(1, Math.abs(this.rockA) / ROCK.max[ROCK.max.length - 1] + 0.04) : me.hold ? Math.min(1, me.hold.t / need) : 0;
      if (quiet(best.id)) shown = me.hold ? { hold: '' } : {}; // the kitchen: only a hold's progress ring (user s44)
      if (sp.z < 1) this.ui.prompt(shown, (sp.x * 0.5 + 0.5) * w, (-sp.y * 0.5 + 0.5) * h, holdK);
      else this.ui.prompt(null, 0, 0, 0);
    } else this.ui.prompt(null, 0, 0, 0);
  }

  /** Is this door open (a click shows at once, before the host's answer)? */
  private doorOpen(id: string) {
    const w = this.doorWish.get(id);
    if (w && performance.now() < w.until && w.open !== !!this.S.doors?.[id]) return w.open;
    if (w) this.doorWish.delete(id);
    return !!this.S.doors?.[id];
  }
  /** The outline: the door / carton under the crosshair, or a see-through block where the held carton would stand. */
  private outline(a: Aim | null, me: import('../sim/types').Player) {
    const O = this.sel, m = new THREE.Matrix4();
    if (!O.group.parent) this.world.scene.add(O.group);
    O.hide();
    if (this.fixer?.isOpen) return;
    const held = me.held, act = !!a && !!(a.p.main || a.p.alt || a.p.hold);
    if (this.placeAt && held?.t === 'box') { // a carton put down on a counter / the floor
      const z = sizeOf(held);
      O.show(m.makeTranslation(this.placeAt.x, FLOOR + this.placeAt.y, this.placeAt.z), z.w, z.h, z.d, true);
    } else if (a && act && a.leaf) { a.leaf.o.updateWorldMatrix(true, false); O.show(a.leaf.o.matrixWorld, a.leaf.w - 0.01, a.leaf.h - 0.005, 0.035, false, -0.012); }
    else if (a && act && a.box) {
      const b = a.box, lo = a.id[0] === 'L' && held?.t === 'box' && a.p.main === HE.p.putAway; // (onto a carton that was put down)
      m.makeRotationY(b.yaw).setPosition(b.x, b.y + (lo ? b.h : 0), b.z);
      O.show(m, b.w, b.h, b.d, !!b.put || lo);
    }
  }
  /** The cabinets under the counters (user s44): what's put away in each (a carton per spot, or a stack of frozen
   *  pieces). User s50: a door swings open only on a click (`S.doors`), the fridge / freezers' glass doors too. */
  private syncCabs(dt: number) {
    const S = this.S, sl = this.slots, now = new Set<string>();
    for (const id of this.truck.cabs.keys()) {
      const want = this.doorOpen(id);
      const k = this.cabOpen.get(id) ?? 0, nk = want ? Math.min(1, k + dt * 5) : Math.max(0, k - dt * 4.5);
      if (nk !== k) { this.cabOpen.set(id, nk); this.truck.cabs.get(id)?.setOpen(1 - (1 - nk) ** 3); }
    }
    for (const c of CABS) {
      c.spots.forEach((sp, i) => {
        let y = sp.y;
        (S.save.cabs?.[c.id]?.[i] ?? []).forEach((it, j) => {
          const key = `cab:${c.id}:${i}:${j}`; now.add(key);
          const o = sl.item(key, it, new THREE.Vector3(sp.x, FLOOR + y + 0.002, sp.z), (c.side === 'hatch' ? Math.PI : 0) + (it.t === 'box' ? 0 : (j % 2) * 0.3)); // (cartons stand straight, loose things lie a bit askew)
          o.userData.sh ??= new THREE.Box3().setFromObject(o).getSize(new THREE.Vector3()).y;
          y += o.userData.sh as number;
        });
      });
    }
    for (const key of this.cabSeen) if (!now.has(key)) sl.item(key, null, new THREE.Vector3());
    this.cabSeen = now;
  }

  /** Holding something to throw: a dotted arc to where it would land (the same flight the sim does), and a hint. */
  private aimPreview(me: import('../sim/types').Player | null, look: THREE.Vector3) {
    const h = me?.held;
    if (!me || h?.t !== 'throw' || this.flungT > 0) { this.aimDots.visible = this.aimEnd.visible = false; this.ui.aimHint(null); return; }
    this.ui.aimHint(h.n > 1 ? `${HE.staff.throwHint} · ${HE.staff.throwN(h.n)}` : HE.staff.throwHint);
    const sh = aimShot({ ...me, x: this.pos.x, z: this.pos.z }, h.what, look.x, look.y, look.z, 0, -1);
    if (!sh) return;
    const pts: { x: number; y: number; z: number }[] = [];
    const end = flyShot(sh, 0, 3, this.S.players.filter((p) => p.id !== this.me), pts);
    const m = new THREE.Matrix4(), n = this.aimDots.count;
    let k = 0;
    for (let i = 14; i < pts.length && k < n; i += 5) { const q = pts[i]; m.makeTranslation(q.x, q.y, q.z); this.aimDots.setMatrixAt(k++, m); }
    for (; k < n; k++) { m.makeScale(0, 0, 0); this.aimDots.setMatrixAt(k, m); }
    this.aimDots.instanceMatrix.needsUpdate = true;
    this.aimDots.visible = true;
    this.aimEnd.visible = !!end && end.kind !== 'gone';
    if (end) {
      this.aimEnd.position.set(end.x, end.y + 0.01, end.z);
      this.aimEnd.quaternion.copy(this.world.camera.quaternion); // a target ring facing the eye
      (this.aimEnd.material as THREE.MeshBasicMaterial).color.set(end.kind === 'player' ? '#ff5a3c' : end.kind === 'floor' || end.kind === 'counter' ? '#3bd16f' : '#ffd23f');
    }
  }

  /** Holding a spray can: a see-through preview of the next graffiti where the eye ray meets the truck. */
  private sprayPreview(me: import('../sim/types').Player | null, look: THREE.Vector3) {
    const h = me?.held;
    const hit = me && h?.t === 'spray' ? sprayHit({ x: this.pos.x, z: this.pos.z }, look.x, look.y, look.z) : null;
    if (me && h?.t === 'spray') this.ui.aimHint(`${HE.staff.sprayHint} · ${HE.staff.sprayN(h.n)}`);
    if (!hit || !me || h?.t !== 'spray') { if (this.sprayGhost) this.sprayGhost.visible = false; return; }
    const key = `${h.s}|${me.color}|${hit.n}`;
    if (!this.sprayGhost || this.sprayGhost.userData.key !== key) {
      if (this.sprayGhost) this.world.scene.remove(this.sprayGhost);
      this.sprayGhost = graffitiDecal(graffitiTex(STENCILS[h.s], '#' + me.color.toString(16).padStart(6, '0'), me.name, HE.staff.stinks), hit.n, 0.4);
      this.sprayGhost.userData.key = key;
      this.world.scene.add(this.sprayGhost);
    }
    this.sprayGhost.visible = true;
    this.sprayGhost.position.set(hit.x, hit.y, hit.z);
  }

  /** A rowdy customer did something (sim/ars.ts): the slap (sound, comic word, stars), banging, throwing. */
  private arsEvent(e: Extract<SimEvent, { e: 'ars' }>) {
    const v = this.custs.get(e.id), head = v ? v.ch.head.getWorldPosition(new THREE.Vector3()) : new THREE.Vector3(e.x, 1.55, e.z);
    switch (e.what) {
      case 'slap': {
        if (e.pid) this.slapAt.set(e.pid, performance.now());
        sfx.play((['slap', 'slap2', 'slap3'] as const)[(e.k ?? 0) % 3], head, 1.3, 0.2);
        window.setTimeout(() => {
          const w = HE.ars.pow;
          this.burst(w[Math.floor(Math.random() * w.length)], '#ff3b3b', head.clone().add(new THREE.Vector3(0, 0.45, 0)), 1.3);
          this.fx.puff(head, '#ffe37a', 10, 0.18);
          if (e.pid === this.me) this.shakeT = Math.max(this.shakeT, 0.25);
        }, 200);
        const p = this.S.players.find((q) => q.id === e.pid);
        if (p && e.pid !== this.me) this.ui.toast(HE.ars.slapBy(p.name), 'info');
        break;
      }
      case 'bang': case 'throw':
        this.custAct.set(e.id, performance.now());
        if (e.what === 'throw') sfx.play(pick(WHOOSH), head, 0.9);
        if (e.what === 'bang') {
          sfx.play('bang', new THREE.Vector3(e.x, FLOOR + TRUCK.counterH, TRUCK.maxZ), 1, 0, 0.9 + Math.random() * 0.2);
          sfx.play('bang', new THREE.Vector3(e.x, FLOOR + TRUCK.counterH, TRUCK.maxZ), 0.9, 0.28, 0.85 + Math.random() * 0.2);
          this.fx.puff(new THREE.Vector3(e.x, FLOOR + TRUCK.counterH + 0.05, TRUCK.maxZ + 0.15), '#d9d2c3', 4, 0.08);
          const me = this.S.players.find((q) => q.id === this.me);
          if (me && Math.hypot(me.x - e.x, me.z - e.z) < 4) this.shakeT = Math.max(this.shakeT, 0.12);
        }
        break;
      case 'kick': this.fx.puff(new THREE.Vector3(e.x, 0.6, e.z), '#d9d2c3', 8, 0.15); sfx.play('woodhit', new THREE.Vector3(e.x, 0.6, e.z), 1); sfx.play('thump', new THREE.Vector3(e.x, 0.6, e.z), 0.8, 0.08); break;
      case 'curse': if (performance.now() - this.voicedAt > 300) sfx.play(pick(MUMBLES), head, 0.9, 0, 0.8); break;
    }
  }

  /** Customer id says a line: a speech bubble (HTML, so the Hebrew is crisp) that follows their head on the screen
   *  and stays on the screen's edge, pointing at them, when they're out of view. One bubble per speaker. */
  say(id: number, text: string, tone: 'good' | 'bad' | 'info' = 'info') {
    const old = this.speech.find((b) => b.id === id);
    if (old) old.el.remove();
    this.speech = this.speech.filter((b) => b.id !== id);
    const el = document.createElement('div');
    el.className = `say ${tone}`;
    const t = document.createElement('div'); t.className = 'txt'; t.textContent = text; el.appendChild(t);
    document.getElementById('says')?.appendChild(el);
    this.speech.push({ id, el, t: 0, dur: Math.min(5.5, 2.4 + text.length * 0.055), at: null });
    if (this.speech.length > 6) { const b = this.speech.shift()!; b.el.remove(); }
    // the line's recorded voice (sound board slots, data/slots.ts); none yet = a muffled grumble on the bad ones
    const v = this.custs.get(id), head = v?.ch.head.getWorldPosition(new THREE.Vector3()), key = voiceFor(text);
    if (head && key && sfx.slot(key, head, 1)) this.voicedAt = performance.now();
    else if (head && tone === 'bad') sfx.play(pick(MUMBLES), head, 0.75, 0, 0.9 + Math.random() * 0.25);
  }
  /** The customer at the register: a bubble with the dishes they want (pictures, ×2) and a bag if it's to go (user
   *  s45). It stays while they stand there; a line they say goes above it. */
  private ordBub: { id: number; el: HTMLElement; key: string } | null = null;
  private syncOrderBubble() {
    const c = this.S.phase === 'open' || this.S.phase === 'closing' ? customerAtRegister(this.S) : undefined, v = c ? this.custs.get(c.id) : undefined;
    const key = c && v ? `${c.id}|${c.want!.join()}|${c.togo ? 1 : 0}` : '';
    if (this.ordBub && this.ordBub.key !== key) { this.ordBub.el.remove(); this.ordBub = null; }
    if (!c || !v) return;
    if (!this.ordBub) {
      const el = document.createElement('div'), lines: [string, number][] = [];
      for (const id of c.want!) { const l = lines.find((q) => q[0] === id); if (l) l[1]++; else lines.push([id, 1]); }
      el.className = 'say ord';
      el.innerHTML = `<div class="txt">${c.togo ? '<i class="gi bag"></i>' : ''}${lines.map(([id, n]) => `<span class="op"><img src="${menuThumb(id)}" alt="">${n > 1 ? `<i dir="ltr">×${n}</i>` : ''}${id.includes(':') ? `<span class="mods">${modChips(id)}</span>` : ''}</span>`).join('')}</div>`;
      document.getElementById('says')?.appendChild(el);
      this.ordBub = { id: c.id, el, key };
    }
    const at = v.bub.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0, 0.05, 0)), q = at.clone().project(this.world.camera);
    const W = innerWidth, H = innerHeight, off = q.z > 1 || Math.abs(q.x) > 1 || Math.abs(q.y) > 1;
    const x = (q.x * 0.5 + 0.5) * W, y = (-q.y * 0.5 + 0.5) * H, k = Math.max(0.7, Math.min(1.05, 6 / Math.max(1, this.world.camera.position.distanceTo(at))));
    this.ordBub.el.style.display = off ? 'none' : '';
    this.ordBub.el.style.transform = `translate(${x.toFixed(0)}px, ${y.toFixed(0)}px) translate(-50%, -100%) scale(${k.toFixed(3)})`;
  }
  private syncSpeech(dt: number) {
    const cam = this.world.camera, W = innerWidth, H = innerHeight;
    this.syncOrderBubble();
    this.speech = this.speech.filter((b) => {
      b.t += dt;
      const v = this.custs.get(b.id);
      if (v) b.at = v.bub.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0, this.ordBub?.id === b.id ? 0.5 : 0.36, 0)); // above the emoji / patience bubble (and the order bubble)
      if (b.t > b.dur || !b.at) { b.el.remove(); return false; }
      const q = b.at.clone().project(cam), behind = q.z > 1, d = cam.position.distanceTo(b.at);
      let x = (q.x * 0.5 + 0.5) * W, y = (-q.y * 0.5 + 0.5) * H;
      if (behind) { x = W - x; y = H; }
      const m = 70, off = behind || x < m || x > W - m || y < 90 || y > H - 40;
      x = Math.max(m + 40, Math.min(W - m - 40, x)); y = Math.max(110, Math.min(H - 40, y));
      const k = off ? 0.8 : Math.max(0.7, Math.min(1.05, 6 / Math.max(1, d)));
      const fade = Math.min(1, b.t / 0.12, (b.dur - b.t) / 0.35);
      b.el.style.transform = `translate(${x.toFixed(0)}px, ${y.toFixed(0)}px) translate(-50%, -100%) scale(${(k * (0.85 + 0.15 * Math.min(1, b.t / 0.12))).toFixed(3)})`;
      b.el.style.opacity = fade.toFixed(2);
      b.el.classList.toggle('off', off);
      return true;
    });
  }

  /** A click on a pan put a topping straight on the burger / pita (user s45): a copy of it hops over in an arc. */
  private flies: { o: THREE.Object3D; a: THREE.Vector3; b: THREE.Vector3; t: number; dur?: number; arc?: number; puff?: string }[] = [];
  /** A burnt patty scraped off the grill flies into the trash (user s50: "you can't lift the burnt ones"). */
  private flyToss(e: Extract<SimEvent, { e: 'toss' }>) {
    const a = this.truck.anchor(e.from).clone(), b = this.truck.anchor('trash').clone();
    const o = itemMesh(e.item); o.position.copy(a);
    this.world.scene.add(o);
    this.flies.push({ o, a, b, t: 0, dur: 0.5, arc: 0.35, puff: '#3a2a20' });
    if (this.flies.length > 8) { const f = this.flies.shift()!; this.world.scene.remove(f.o); trash(f.o); }
  }
  private flyAdd(e: Extract<SimEvent, { e: 'add' }>) {
    const lo = e.to[0] === 'L' ? this.S.loose?.find((l) => `L${l.id}` === e.to) : undefined;
    const b = lo ? new THREE.Vector3(lo.x, FLOOR + lo.y + 0.05, lo.z) : this.truck.anchor(e.to).clone().add(new THREE.Vector3(0, 0.03, 0));
    const a = this.truck.anchor(e.from).clone();
    const o = e.l === 'bun' ? (e.to === 'pboard' ? itemMesh({ t: 'flatbread' }) : layerMesh(lo?.item.t === 'build' && lo.item.bd.closed ? 'bunTop' : 'bunBottom', null)) : layerMesh(e.l, null);
    o.position.copy(a);
    this.world.scene.add(o);
    this.flies.push({ o, a, b, t: 0 });
    if (this.flies.length > 8) { const f = this.flies.shift()!; this.world.scene.remove(f.o); trash(f.o); }
    if (e.l !== 'ketchup' && e.l !== 'mustard') sfx.play('paper', b, 0.25, 0, 1.6);
  }
  private syncFlies(dt: number) {
    this.flies = this.flies.filter((f) => {
      f.t += dt / (f.dur ?? 0.22);
      const k = Math.min(1, f.t);
      f.o.position.lerpVectors(f.a, f.b, k).y += Math.sin(k * Math.PI) * (f.arc ?? 0.12);
      if (f.arc) f.o.rotation.x += dt * 9;
      if (f.t < 1) return true;
      if (f.puff) this.fx.puff(f.b.clone(), f.puff, 5, 0.08);
      this.world.scene.remove(f.o); trash(f.o);
      return false;
    });
  }
  /** A comic sound word popping up at a point (horn, bell, goal…). */
  burst(text: string, fill: string, at: THREE.Vector3, size = 1) {
    const s = burstSprite(text, fill);
    s.position.copy(at); s.scale.multiplyScalar(size); s.userData.k = size;
    this.world.scene.add(s);
    this.bursts.push({ s, t: 0, vy: 0.5 });
  }
  private syncBursts(dt: number) {
    this.bursts = this.bursts.filter((b) => {
      b.t += dt;
      const k = b.s.userData.k as number, pop = b.t < 0.15 ? 0.6 + (b.t / 0.15) * 0.5 : 1.1 - Math.min(0.1, (b.t - 0.15) * 0.4);
      b.s.scale.set(1.0 * k * pop, 0.625 * k * pop, 1);
      b.s.position.y += b.vy * dt;
      (b.s.material as THREE.SpriteMaterial).opacity = Math.max(0, Math.min(1, (1.1 - b.t) / 0.4));
      if (b.t < 1.1) return true;
      this.world.scene.remove(b.s); b.s.material.dispose();
      return false;
    });
  }

  /** Staff meal football + graffiti: the ball (smoothed between snapshots), the goals, the paint on the truck. */
  private syncFooty(dt: number) {
    const S = this.S, b = S.ball, on = S.phase === 'staff';
    this.goals.visible = on;
    this.ball.visible = !!b && !this.podiumOn;
    if (b) {
      const tgt = new THREE.Vector3(b.x, b.y, b.z), far = this.ball.position.distanceTo(tgt) > 2.5;
      if (far || !this.client) this.ball.position.copy(tgt); else this.ball.position.lerp(tgt, Math.min(1, dt * 14));
      const sp = Math.hypot(b.vx, b.vz);
      if (sp > 0.05) { const ax = new THREE.Vector3(b.vz, 0, -b.vx).normalize(); this.ball.rotateOnWorldAxis(ax, (sp / BALL.r) * dt); }
    }
    // a goal: the back net bulges out and wobbles back
    this.goals.children.forEach((f, i) => {
      const n = f.userData.net as { back: THREE.Object3D; roof: THREE.Object3D; bx: number; rx: number } | undefined, t0 = this.netShake[i];
      if (!n || t0 === undefined) return;
      const t = (performance.now() - t0) / 1000, k = t < 1.4 ? 0.26 * Math.exp(-t * 3.2) * Math.abs(Math.cos(t * 14)) : 0;
      n.back.position.x = n.bx + k; n.roof.position.x = n.rx + k * 0.5;
      if (t >= 1.4) delete this.netShake[i];
    });
    const live = new Set<number>();
    for (const g of S.graffiti ?? []) {
      live.add(g.id);
      if (this.graffitiViews.has(g.id)) continue;
      const who = S.players.find((p) => p.id === g.by)?.name ?? '';
      const o = graffitiDecal(graffitiTex(STENCILS[g.s] ?? 'heart', '#' + g.c.toString(16).padStart(6, '0'), who, HE.staff.stinks), g.n);
      o.position.set(g.x, g.y, g.z); o.rotateZ((g.id % 7 - 3) * 0.05);
      this.world.scene.add(o); this.graffitiViews.set(g.id, o);
    }
    for (const [id, o] of this.graffitiViews) if (!live.has(id)) { this.world.scene.remove(o); trash(o); this.graffitiViews.delete(id); }
    // the bell settles after a ring
    const bl = this.truck.bell;
    bl.position.y += (BELL.y - bl.position.y) * Math.min(1, dt * 10);
    bl.rotation.z *= Math.exp(-dt * 6);
    const hb = this.truck.horn.userData.btn as THREE.Object3D;
    hb.position.z += (0.01 - hb.position.z) * Math.min(1, dt * 10);
  }

  /** Staff meal: things in the air (a pure arc from where / when they were thrown) and the splats they left. */
  private syncShots(dt: number) {
    const S = this.S, now = performance.now(), live = new Set<number>();
    for (const sh of S.shots ?? []) {
      live.add(sh.id);
      let v = this.shotViews.get(sh.id);
      if (!v) {
        const o = throwMesh(sh.what);
        o.scale.setScalar(sh.what === 'tomato' || sh.what === 'egg' ? 1.6 : 1.25);
        this.world.scene.add(o);
        v = { o, seen: now, t: S.time - sh.t0, spin: new THREE.Vector3(Math.random() * 8 - 4, Math.random() * 10 - 5, Math.random() * 8 - 4) };
        this.shotViews.set(sh.id, v);
      }
      const t = v.t + (now - v.seen) / 1000;
      const q = shotAt(sh as Shot, t);
      v.o.position.set(q.x, q.y - 0.04, q.z);
      v.o.rotation.x += v.spin.x * dt; v.o.rotation.y += v.spin.y * dt; v.o.rotation.z += v.spin.z * dt;
    }
    for (const [id, v] of this.shotViews) if (!live.has(id)) { this.world.scene.remove(v.o); trash(v.o); this.shotViews.delete(id); }
    const sp = new Set<number>();
    for (const q of S.splats ?? []) {
      sp.add(q.id);
      if (this.splatViews.has(q.id)) continue;
      const o = splatDecal(q.what, q.n, q.rot, q.id);
      o.position.set(q.x, q.y, q.z);
      this.world.scene.add(o); this.splatViews.set(q.id, o);
    }
    for (const [id, o] of this.splatViews) if (!sp.has(id)) { this.world.scene.remove(o); trash(o); this.splatViews.delete(id); }
  }

  // ------------------------------------------------------------ sim events → UI / fx
  private events() {
    if (this.net?.host) this.outbox.push(...this.S.events);
    for (const e of this.S.events) {
      if (e.e === 'toast') this.ui.toast(e.text, e.kind);
      else if (e.e === 'level') { this.ui.levelUp(e.level); }
      // the level-up cards (user s48): the sign asks for the card first; a card picked = a toast for everyone
      else if (e.e === 'cardAsk') { if (e.pid === this.me) { this.ui.closeAll(); this.ui.cards.show(); } }
      else if (e.e === 'card') {
        const name = HE.cards.name[e.id] ?? e.id, who = this.S.players.find((q) => q.id === e.pid);
        this.ui.toast(e.pid === this.me || !who ? HE.cards.picked(name) : HE.cards.pickedBy(who.name, name), 'good');
        sfx.play('badge', null, 0.4);
      }
      else if (e.e === 'badge') { this.ui.badge(e.id); sfx.play('badge', null, 0.35); }
      else if (e.e === 'review' && (e.review.stars >= 4.5 || e.review.stars <= 1)) this.ui.toast(`${'★'.repeat(Math.max(1, Math.round(e.review.stars)))} ${e.review.name}: “${e.review.text}”`, e.review.stars >= 4.5 ? 'good' : 'bad', TUNING.reviewToast);
      else if (e.e === 'resize') this.toSpawn();
      else if (e.e === 'smokeAlarm') { this.alarmT = 2.6; sfx.play('alarm', this.playerAt(e.pid, 2.3), 0.9, 0, 1); }
      else if (e.e === 'sprinkler') {
        this.jets.push({ pid: e.pid, hx: e.hx, t: 0 });
        sfx.play('sprinkler', this.playerAt(e.pid, 1.8), 1); sfx.play('splash', this.playerAt(e.pid, 1.4), 0.8, 0.25);
        this.alarmT = Math.max(this.alarmT, 1.4);
        if (e.pid === this.me) {
          this.knock.set(e.kx * TUNING.knock, e.kz * TUNING.knock);
          this.vy = TUNING.knockUp; this.shakeT = 0.7; this.flungT = FLUNG_T;
          this.yaw = Math.atan2(-e.kx, -e.kz); // facing the jet, thrown backwards
          this.ui.splash();
          this.ui.banner(HE.smoke.noInside, e.strike >= 2 ? HE.smoke.confiscated : HE.smoke.soaked);
          if (e.strike >= 2) this.evictT = TUNING.evictAfter;
        } else {
          const p = this.S.players.find((q) => q.id === e.pid);
          if (p) this.ui.toast(e.strike >= 2 ? HE.smoke.caughtAgain(p.name) : HE.smoke.caught(p.name), 'bad');
        }
      } else if (e.e === 'coffee') { sfx.play('gulp', this.playerAt(e.pid, 1.5), 0.8); sfx.play('gulp', this.playerAt(e.pid, 1.5), 0.7, 0.45); if (e.pid === this.me) this.ui.toast(HE.crew.buzzToast(e.secs), 'good'); }
      else if (e.e === 'break') { if (e.pid === this.me) this.ui.toast(HE.smoke.breakToast(e.secs), 'good'); }
      else if (e.e === 'joint') {
        this.fx.puff(new THREE.Vector3(e.x, 0.1, e.z), '#cfe6c8', 5, 0.16);
        if (e.pid === this.me) this.ui.toast(HE.joint.found, 'good');
      } else if (e.e === 'high') {
        // being high went wrong: the high chef gets a toast, everybody else a line about them
        const p = this.S.players.find((q) => q.id === e.pid), mine = e.pid === this.me, ch = this.chars.get(e.pid);
        const it = e.item ? HE.high.bite[e.item] : '';
        if (e.what === 'munch') {
          sfx.play('eat', this.playerAt(e.pid, 1.5), 0.9);
          this.ui.toast(mine ? HE.high.munchMe(it) : HE.high.munch(p?.name ?? '', it), 'bad');
          if (ch) this.fx.puff(ch.root.position.clone().add(new THREE.Vector3(0, 1.5, 0)), '#d9a35a', 6, 0.12);
        } else if (e.what === 'giggle') {
          sfx.play(p?.look?.sex === 'f' ? 'laugh2' : 'laugh1', this.playerAt(e.pid, 1.5), 0.85);
          this.ui.toast(mine ? HE.high.giggleMe : HE.high.giggle(p?.name ?? ''), 'info');
          if (mine) this.shakeT = Math.max(this.shakeT, 0.3);
        } else this.ui.toast(mine ? HE.high.pourMe : HE.high.pour(p?.name ?? ''), 'bad');
      } else if (e.e === 'stoned') {
        const p = this.S.players.find((q) => q.id === e.pid);
        sfx.play(pick(COUGHS), this.playerAt(e.pid, 1.5), 0.8); sfx.play(pick(COUGHS), this.playerAt(e.pid, 1.5), 0.6, 1.3);
        if (e.pid === this.me) this.ui.toast(HE.joint.stonedMe, 'info'); else if (p) this.ui.toast(HE.joint.stoned(p.name), 'info');
      }
      else if (e.e === 'staff') this.staffEvent(e);
      else if (e.e === 'gull') this.gullEvent(e);
      else if (e.e === 'wc') this.wcEvent(e);
      else if (e.e === 'shot') this.shotEvent(e);
      else if (e.e === 'custHit') this.custHitEvent(e);
      else if (e.e === 'gunshot') this.gunshotEvent(e);
      else if (e.e === 'target') this.targetEvent(e);
      else if (e.e === 'launch') {
        this.fx.puff(new THREE.Vector3(LAUNCHER.x, 0.9, LAUNCHER.z), '#ffffff', 10, 0.3);
        sfx.play('bolt', new THREE.Vector3(LAUNCHER.x, 0.9, LAUNCHER.z), 1, 0, 0.7);
        sfx.play(pick(WHOOSH), new THREE.Vector3(LAUNCHER.x, 1.2, LAUNCHER.z), 1, 0.05, 0.7);
      }
      else if (e.e === 'killed') this.killedEvent(e);
      else if (e.e === 'respawn') {
        if (e.pid === this.me) {
          sfx.play('respawn', null, 0.6);
          this.fx.puff(this.pos.clone().add(new THREE.Vector3(0, 0.6, 0)), '#ffffff', 10, 0.35);
          this.toSpawn();
          this.fx.puff(this.pos.clone().add(new THREE.Vector3(0, 0.9, 0)), '#ffffff', 12, 0.4);
          this.ui.toast(HE.revenge.respawn, 'info');
        }
      }
      else if (e.e === 'throw') { this.throwAt.set(e.pid, performance.now()); sfx.play(pick(WHOOSH), this.playerAt(e.pid, 1.5), 0.8); }
      else if (e.e === 'ars') this.arsEvent(e);
      else if (e.e === 'say') this.say(e.id, e.text, e.tone);
      else if (e.e === 'add') this.flyAdd(e);
      else if (e.e === 'toss') this.flyToss(e);
      else if (e.e === 'pickup') { const v = this.custs.get(e.id); if (v) sfx.play('paper', v.ch.root.position.clone().setY(1.2), 0.6, 0, 1.2); }
      else if (e.e === 'splat') {
        const col = e.what === 'tomato' || e.what === 'burger' ? '#d42a1c' : e.what === 'egg' ? '#f6e7b8' : e.what === 'balloon' ? '#9fd4f2' : '#e8e2d0';
        this.fx.puff(new THREE.Vector3(e.x, e.y + 0.05, e.z), col, e.what === 'balloon' ? 10 : 6, 0.12);
        this.throwSound(e.what, new THREE.Vector3(e.x, e.y, e.z));
      } else if (e.e === 'hit') {
        this.hitAt.set(e.pid, performance.now());
        this.throwSound(e.what, new THREE.Vector3(e.x, e.y, e.z));
        const col = e.what === 'tomato' ? '#d42a1c' : e.what === 'egg' ? '#f6e7b8' : e.what === 'balloon' ? '#9fd4f2' : '#ffffff';
        this.fx.puff(new THREE.Vector3(e.x, e.y, e.z), col, 8, 0.14);
        const by = this.S.players.find((q) => q.id === e.by), v = this.S.players.find((q) => q.id === e.pid), thing = HE.staff.thing[e.what] ?? '';
        if (e.by[0] === 'c') { // an ars threw it
          if (e.pid === this.me) { this.shakeT = Math.max(this.shakeT, 0.3); if (e.what === 'egg' || e.what === 'burger') this.ui.faceSplat(e.what === 'burger' ? 'tomato' : e.what, STAFF.faceFor * (e.face ? 0.7 : 0.4)); this.ui.toast(HE.ars.hitMe(thing), 'bad'); }
          else if (v) this.ui.toast(HE.ars.hitOther(v.name), 'info');
        } else if (e.pid === this.me) {
          this.shakeT = Math.max(this.shakeT, 0.3);
          if (e.what === 'tomato' || e.what === 'egg' || e.what === 'balloon') this.ui.faceSplat(e.what, e.face ? STAFF.faceFor : STAFF.faceFor * 0.5);
          if (by) this.ui.toast(HE.staff.hitMe(by.name, thing), 'bad');
        } else if (by && v && e.by !== this.me) this.ui.toast(HE.staff.hitBy(by.name, v.name), 'info');
      } else if (e.e === 'slip') {
        const p = this.S.players.find((q) => q.id === e.pid);
        sfx.play('slip', this.playerAt(e.pid, 0.3), 0.45); sfx.play('thump', this.playerAt(e.pid, 0.3), 0.9, 0.45, 0.8);
        if (e.pid === this.me) {
          this.flungT = STAFF.slipFor; this.shakeT = Math.max(this.shakeT, 0.4);
          if (e.rock) this.knock.set(0, Math.sign(this.rockA || 1) * 2.6);
          else this.knock.set(Math.sin(this.yaw) * 2.2, Math.cos(this.yaw) * 2.2);
          this.vy = 2.4;
          this.ui.toast(e.rock ? HE.staff.rockKnock : HE.staff.slipMe, 'bad');
        } else if (p) this.ui.toast(e.rock ? HE.staff.rockKnocked(p.name) : HE.staff.slip(p.name), 'info');
      } else if (e.e === 'goal') {
        const g = GOALS[e.goal], p = this.S.players.find((q) => q.id === e.pid);
        this.netShake[e.goal] = performance.now();
        if (g) this.burst(HE.staff.goal, '#3bd16f', new THREE.Vector3(g.x, GOAL.h + 0.9, g.z), 1.6);
        sfx.play('whistle', g ? new THREE.Vector3(g.x, 1.5, g.z) : null, 0.8); sfx.play('cheer', null, 0.55, 0.3);
        if (g) this.fx.puff(new THREE.Vector3(g.x + g.dir * 0.4, 0.8, g.z), '#ffffff', 14, 0.25);
        this.ui.toast(p ? HE.staff.goalBy(p.name) : HE.staff.goal, e.pid === this.me ? 'good' : 'info');
      } else if (e.e === 'kick') {
        const pw = e.pw ?? 0.6;
        sfx.play('kick', new THREE.Vector3(e.x, e.y, e.z), e.hard ? 0.3 + 0.45 * pw : 0.2, 0, e.hard ? 1.1 - 0.3 * pw : 1.2);
        if (e.hard) this.fx.puff(new THREE.Vector3(e.x, e.y, e.z), '#ffffff', 3 + Math.round(pw * 8), 0.08 + 0.1 * pw);
        if (e.hard) this.throwAt.set(e.pid, performance.now());
      } else if (e.e === 'ballIn') {
        sfx.play('thump', this.truck.anchor('register'), 1, 0, 1.2);
        const cook = this.S.staff?.cook === this.me;
        this.ui.toast(cook ? HE.staff.ballInCook : HE.staff.ballIn, cook ? 'bad' : 'good');
        if (cook) this.shakeT = Math.max(this.shakeT, 0.3);
      } else if (e.e === 'honk') {
        { const at = e.cab ? new THREE.Vector3(CAB.front + 0.3, 1.2, 0) : new THREE.Vector3(HORN.x, 2.15, HORN.z); sfx.play('horn', at, 1, 0, 1); sfx.play('horn', at, 1, 0.3, 1); }
        if (e.cab) { // from the steering wheel: the word pops out of the front of the cab, the pad dips
          this.burst(HE.staff.honk, '#ffd23f', new THREE.Vector3(CAB.front + 0.3, 1.6, 0), 1.1);
          this.truck.cab.press();
        } else {
          this.burst(HE.staff.honk, '#ffd23f', new THREE.Vector3(HORN.x, 2.15, HORN.z + 0.45), 1.1);
          (this.truck.horn.userData.btn as THREE.Object3D).position.z = -0.01;
        }
        if (this.S.staff?.cook === this.me && insideTruck(this.pos.x, this.pos.z)) this.shakeT = Math.max(this.shakeT, 0.15);
      } else if (e.e === 'bell') {
        sfx.play('ding', new THREE.Vector3(BELL.x, BELL.y, BELL.z), 1);
        this.burst(HE.staff.ding, '#4a8cff', new THREE.Vector3(BELL.x, BELL.y + 0.55, BELL.z + 0.1), 0.6);
        this.truck.bell.position.y = BELL.y + 0.035; this.truck.bell.rotation.z = (Math.random() - 0.5) * 0.4;
      } else if (e.e === 'spray') {
        const p = this.S.players.find((q) => q.id === e.pid);
        sfx.play('shake', this.playerAt(e.pid, 1.3), 0.7); sfx.play('spraycan', new THREE.Vector3(e.x, e.y, e.z), 0.9, 0.5);
        this.fx.puff(new THREE.Vector3(e.x, e.y, e.z), p ? '#' + p.color.toString(16).padStart(6, '0') : '#ffffff', 10, 0.18);
        this.throwAt.set(e.pid, performance.now());
      } else if (e.e === 'rock') {
        if (e.what === 'start') sfx.play('truckcreak', this.truck.anchor('register'), 1, 0, 0.9);
        else if (e.x !== undefined) sfx.play(e.what === 'spill' ? 'splash' : 'thump', new THREE.Vector3(e.x, e.y ?? 1, e.z!), 0.7);
        if (e.what === 'start') {
          const cook = this.S.staff?.cook === this.me;
          if (cook) { this.ui.banner(HE.staff.rockCook, ''); this.shakeT = Math.max(this.shakeT, 0.4); }
          else this.ui.toast(HE.staff.rockOut, 'good');
        } else if (e.x !== undefined) this.fx.puff(new THREE.Vector3(e.x, (e.y ?? 0) + 0.08, e.z!), e.what === 'spill' ? '#7a4a2a' : '#ffffff', e.what === 'spill' ? 6 : 4, 0.12);
      }
      else if (e.e === 'coins') {
        if (e.pid === this.me && e.n > 0) sfx.play('coin', null, 0.7);
        if (e.pid === this.me) this.ui.toast(`${LTR(`${e.n > 0 ? '+' : '−'}${Math.abs(e.n)}`)} ${HE.staff.coins} · ${HE.staff.why[e.why] ?? ''}`, e.n > 0 ? 'good' : 'bad');
      }
      else if (e.e === 'butt') {
        this.fx.puff(new THREE.Vector3(e.x, 0.08, e.z), '#c9c9c9', 4, 0.14);
        if (e.pid === this.me && e.left <= 0) this.ui.toast(HE.smoke.done, 'good');
      }
      else if (e.e === 'fix') this.fixer.onFix(e, this.S, this.world.camera.position.clone());
      else if (e.e === 'fx') {
        const at = e.at ? this.truck.anchor(e.at) : null;
        if (at && (e.fx === 'sizzle' || e.fx === 'flip')) this.fx.puff(at, '#ffffff', 4);
        if (at && e.fx === 'box') this.fx.puff(at, '#d8b080', 6);
        if (at && e.fx === 'trash') this.fx.puff(at, '#777777', 5);
        this.fxSound(e.fx, e.at, e.pid);
        if (e.fx === 'cash') this.fx.puff(new THREE.Vector3(this.pos.x, this.pos.y + 2, this.pos.z), '#7ee081', 6);
      }
    }
    this.S.events.length = 0;
  }

  /** How full each outside unit looks: the stock beyond the truck's own room, over the room the yard adds. */
  private yardFill() {
    const S = this.S, ups = S.save.upgrades, out: Record<string, number> = {};
    for (const id of ups) {
      const u = OUTSIDE[id];
      if (!u) continue;
      let over = 0, room = 0;
      for (const k of SUPPLY_KEYS) {
        const st = STORE_OF[k], info = SUPPLIES[k];
        if (!st || !u.stores.includes(st) || info.level > S.save.level) continue;
        const own = TRUCK_BOXES * info.qty;
        over += Math.max(0, (S.save.stock[k] ?? 0) - own);
        room += stockCap(k, ups) - own;
      }
      out[id] = room > 0 ? over / room : 0;
    }
    return out;
  }

  // ------------------------------------------------------------ view sync
  private syncView(dt: number) {
    const S = this.S, T = this.truck, sl = this.slots, up = new THREE.Vector3(0, 0.002, 0);
    // players
    for (const [id, ch] of this.chars) if (!S.players.some((p) => p.id === id)) { this.world.scene.remove(ch.root); ch.dispose(); this.chars.delete(id); this.slots.item(`hand:${id}`, null, up, 0); }
    for (let i = 0; i < 4; i++) { const o = S.players.find((p) => slotOf(p.id) === i); T.setLocker(i, o ? o.name : null, o ? o.color : 0); }
    this.syncPortraits();
    T.setYard(S.save.upgrades, this.yardFill());
    T.setShedInside(inShed(this.pos.x, this.pos.z) && this.dist > 0.5); // third person inside: the roof goes
    const wcOn = S.save.upgrades.includes('toilets'), tt = performance.now() / 1000, RR = this.restroom;
    RR.group.visible = wcOn;
    if (wcOn) {
      RR.set(STALLS.map((i) => ({ mess: S.toilets?.[i]?.mess ?? [], busy: cabinBusy(S, i) })), [0, 1, 2].map((k) => S.customers.some((c) => c.wc?.st === 'wash' && c.wc.t !== undefined && c.wc.sink === k)));
      const camP = this.world.camera.position, rc = new THREE.Vector3((RESTROOM.x0 + RESTROOM.x1) / 2, 1.3, (RESTROOM.z0 + RESTROOM.z1) / 2);
      RR.update(tt, dt, camP.distanceTo(rc) < 6.5);
      const inside = inRestroom(this.pos.x, this.pos.z) && this.dist > 0.5; // third person inside: the roof goes
      for (const r of RR.roofs) r.visible = !inside;
    }
    this.syncCaravan(tt);
    for (const p of S.players) {
      let ch = this.chars.get(p.id);
      // the chef's look: rebuilt when it changes
      const look = p.look ?? defaultLook(slotOf(p.id)), sig = JSON.stringify(look);
      if (!ch || ch.root.userData.sig !== sig) {
        const nc = new Bean(look);
        nc.root.userData.sig = sig;
        if (ch) { nc.root.position.copy(ch.root.position); nc.root.rotation.y = ch.root.rotation.y; nc.root.visible = ch.root.visible; this.world.scene.remove(ch.root); ch.dispose(); }
        ch = nc; this.chars.set(p.id, ch); this.world.scene.add(ch.root);
      }
      const y = p.id === this.me ? this.pos.y : this.groundAt(p.x, p.z);
      if (p.id === this.me || ch.root.position.distanceTo(new THREE.Vector3(p.x, y, p.z)) > 3) {
        ch.root.position.set(p.x, y, p.z);
        ch.root.rotation.y = p.yaw;
      } else smooth(ch.root, p.x, y, p.z, p.yaw, dt);
      const busy = S.time - p.act < 0.6, fresh = ch.root.userData.act !== p.act;
      ch.root.userData.act = p.act;
      const carry = !!p.held;
      const em = p.emote ? EMOTE_BY_ID[p.emote.id] : null, dancing = !!em?.dance && !p.moving;
      if (ch.root.userData.em !== (p.emote?.id ?? null)) {
        ch.root.userData.em = p.emote?.id ?? null;
        if (smoking(p.emote?.id)) sfx.play('lighter', ch.root.position.clone().setY(ch.root.position.y + 1.4), 0.9, 0.35);
      }
      let clip: Clip = p.id === this.me && !this.onGround() ? 'Jump' : p.moving === 2 ? 'Run' : p.moving === 1 ? 'Walk' : busy && !carry ? 'PickUp' : 'Idle';
      if (dancing && clip !== 'Jump') clip = 'Dance';
      if (p.meal || p.sit != null) clip = 'SitDown';
      const wetT = p.wet !== undefined ? S.time - p.wet : 99;
      const thr = (performance.now() - (this.throwAt.get(p.id) ?? -1e9)) / 1000, hit = (performance.now() - (this.hitAt.get(p.id) ?? -1e9)) / 1000;
      if (thr < 0.45 && !p.meal) clip = 'Punch';
      if ((performance.now() - (this.slapAt.get(p.id) ?? -1e9)) / 1000 < 0.8) clip = 'Slap';
      if (hit < 0.6 && !p.meal) clip = 'RecieveHit';
      if (wetT < FLUNG_T || slipping(S, p)) clip = 'Flung';
      if (p.dead) clip = 'Dead';
      const pi = this.podiumOn && this.podT >= 0 ? this.podiumIdx(p.id) : -1, pod = pi >= 0 ? podiumPose(pi, this.podT) : null;
      if (pod) clip = pod.clip;
      const re = clip !== ch.root.userData.clip0 && (clip === 'Punch' || clip === 'RecieveHit' || clip === 'Flung' || clip === 'Dead' || clip === 'Slap');
      ch.root.userData.clip0 = clip;
      ch.play(clip, { carry: !pod && carry && clip !== 'Punch', speed: p.held?.t === 'box' && p.moving ? 0.8 : clip === 'PickUp' ? 1.6 : 1, restart: (clip === 'PickUp' && fresh) || re, dance: pod ? pod.dance : dancing ? em!.id : undefined });
      ch.setGesture(pod ? pod.gesture : em && !em.dance && !p.dead ? (em.id as GestureId) : p.sip !== undefined && !p.dead ? 'coffee' : null);
      ch.crouch = p.crouch && !pod ? 1 : 0;
      // a giggle fit (high): bent over laughing, shaking
      const gig = p.giggle ?? 0, tt = performance.now() / 1000;
      const push = p.hold ? STATION_BY_ID[p.hold.id] : undefined, pushing = push?.kind === 'push';
      if (pushing) { // shoving the truck: arms out, leaning into it, heaving with the swing
        ch.play('Idle', { carry: true });
        ch.root.rotation.y = push!.arg === 'n' ? 0 : Math.PI;
      }
      ch.root.rotation.x = gig > 0 ? 0.22 + Math.sin(tt * 30) * 0.06 : pushing ? (push!.arg === 'n' ? 1 : -1) * (0.32 + Math.abs(this.rockA) * 2.5 + Math.sin(tt * 2 * Math.PI / ROCK.period) * 0.05) : 0;
      ch.root.rotation.z = gig > 0 ? Math.sin(tt * 37) * 0.07 : 0;
      if (pod) { // on the podium: dropping in, landing with a squash, facing the camera
        const at = podiumAt(), sp = podiumSpot(pi, at.hx, at.z0);
        ch.root.position.set(sp.x, pod.y, sp.z); ch.root.rotation.set(0, sp.yaw, 0);
        ch.root.scale.set(1 / Math.sqrt(pod.squash), pod.squash, 1 / Math.sqrt(pod.squash));
        ch.root.visible = pod.show;
      } else if (ch.root.scale.y !== 1) ch.root.scale.set(1, 1, 1);
      if (this.podiumOn && pi < 0) ch.root.visible = false; // not on it (a 5th?): off the stage
      ch.setMood(pod ? pod.mood : p.dead ? 'dead' : wetT < FLUNG_T + 0.6 || hit < 1.2 || slipping(S, p) ? 'shock' : dancing || gig > 0 ? 'happy' : em?.id === 'finger' ? 'angry' : (p.high ?? 0) > 4 ? 'stoned' : 'normal');
      ch.update(dt);
      if (wetT < 5) this.fx.drip(ch.root.position, dt);
      // staff meal: the tray on the table in front of a seated chef
      const seat = p.meal ? seatPos(p.meal.seat) : null, tbl = p.meal ? CUSTOMER_SPOTS.tables[Math.floor(p.meal.seat / 2)] : null;
      sl.show(`meal:${p.id}`, p.meal ? p.meal.items.join(',') : '', () => trayMesh(p.meal!.items),
        seat && tbl ? new THREE.Vector3(tbl.x, 0.77, tbl.z - 0.75 + (p.meal!.seat % 2 ? -0.28 : 0.28)) : up, seat ? seat.yaw + Math.PI : 0);
      // community service: an orange board over the head with the count
      let ps = this.penSigns.get(p.id);
      if (p.penance) {
        if (!ps) { ps = penanceSign(HE.smoke.sign); this.penSigns.set(p.id, ps); this.world.scene.add(ps.sprite); }
        ps.draw(p.penance.total - p.penance.left, p.penance.total);
        ps.sprite.position.copy(ch.root.position).add(new THREE.Vector3(0, 2.25 + Math.sin(performance.now() / 300) * 0.04, 0));
        ps.sprite.visible = !(p.id === this.me && this.firstPerson);
      } else if (ps) { this.world.scene.remove(ps.sprite); ps.sprite.material.map?.dispose(); ps.sprite.material.dispose(); this.penSigns.delete(p.id); }
      let hand = ch.hand.getWorldPosition(new THREE.Vector3());
      const both = p.held?.t === 'kit' || p.held?.t === 'vessel'; // a tray / a machine's basket carried in both hands
      if (p.held?.t === 'box') hand.y -= 0.35;
      if (both) hand.y -= 0.12;
      const fp = p.id === this.me && this.firstPerson, mop = p.held?.t === 'mop';
      if (fp) hand = mop ? this.viewMop() : this.viewHand(p.held?.t === 'box' ? 'box' : both ? 'tray' : 'hand');
      const o = sl.item(`hand:${p.id}`, p.held, hand, p.yaw);
      // first person: smaller (it is close to the eye) and turned to face the camera; the mop leans on the floor ahead
      if (o.userData.s0 === undefined) o.userData.s0 = o.scale.x;
      o.scale.setScalar((o.userData.s0 as number) * (fp && !mop && p.held?.t !== 'box' ? (both ? 0.7 : 0.58) : 1));
      if (fp) {
        o.lookAt(this.world.camera.position.clone().setY(hand.y)); o.rotateY(Math.PI); if (mop) o.rotateX(0.55);
        if (p.held?.t === 'piece' && p.held.s === 'fries') { o.rotateY(Math.PI); o.rotateX(0.75); } // the bag's label to the eye, tilted up
      }
      if (p.held?.t === 'rifle') this.holdRifle(o, fp, p.id === this.me);
      if (p.held?.t === 'gun') this.holdGun(o, fp, p.id === this.me, p.held.g);
    }
    // customers
    const seen = new Set<number>();
    for (const c of S.customers) {
      seen.add(c.id);
      let v = this.custs.get(c.id);
      if (!v) {
        const ch = new Bean(c.ars ? arsLook(seeded(c.look)) : c.courier ? courierLook(seeded(c.look)) : randomLook(seeded(c.look)));
        if (c.courier) { // the thermal delivery backpack
          const tb = ch.partBox('torso'), pack = courierPack();
          pack.position.set(0, tb.min.y + (tb.max.y - tb.min.y) * 0.55, tb.min.z - 0.13); ch.root.add(pack);
        }
        const bub = bubbleSprite();
        bub.position.y = 2.25;
        ch.root.add(bub);
        v = { ch, bub, last: '' };
        this.custs.set(c.id, v);
        this.world.scene.add(ch.root);
      }
      const ch = v.ch, moving = Math.hypot(c.tx - c.x, c.tz - c.z) > 0.08;
      // the toilet: peeing (in a stall it goes everywhere), squatting to poop, washing hands (the door's always open)
      const w = c.phase === 'toilet' ? c.wc : undefined, wcT = w?.st === 'act' && w.t !== undefined ? S.time - w.t : -1;
      const disgust = w?.gross ? TOILET.disgust : 0, doing = wcT > disgust;
      const peeing = doing && !w!.poo, pooing = doing && !!w!.poo, washing = w?.st === 'wash' && w.t !== undefined;
      if (peeing) {
        const stall = w!.i >= 0 && !w!.gross, key = stall ? 'stall' : w!.i < 0 ? 'wheel' : 'floor';
        if (v.peeKey !== key) { if (v.pee) { ch.root.remove(v.pee); trash(v.pee); } v.pee = peeStream(ch.hipY + 0.05, stall ? 0.55 : 0.5, stall ? 0.42 : key === 'wheel' ? 0.25 : 0.02); v.peeKey = key; ch.root.add(v.pee); }
        peeStreamTick(v.pee!, tt, key !== 'wheel');
      }
      if (v.pee) v.pee.visible = peeing;
      if (pooing && !v.poo) { v.poo = poopDrop(); ch.root.add(v.poo); }
      if (v.poo) { v.poo.visible = pooing; if (pooing) poopDropTick(v.poo, (wcT - disgust) / TOILET.pooFor, tt, 0.24); }
      if (this.client && ch.root.position.distanceTo(new THREE.Vector3(c.x, 0, c.z)) < 3) smooth(ch.root, c.x, 0, c.z, null, dt);
      else ch.root.position.set(c.x, 0, c.z);
      let dy = c.yaw - ch.root.rotation.y; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
      ch.root.rotation.y += dy * Math.min(1, dt * 8);
      const fed = c.phase === 'served' || c.phase === 'eat' || (c.phase === 'leave' && c.mood > 0);
      let clip: Clip = moving ? (c.phase === 'angry' || c.phase === 'leave' ? 'Run' : 'Walk') : 'Idle';
      if (!moving) {
        if (c.phase === 'served') clip = c.mood > 0.4 ? 'Victory' : 'Idle';
        if (c.phase === 'eat') clip = 'SitDown';
      }
      if (c.phase === 'angry' && c.t < 2.2) clip = 'Finger'; // walks off flipping the bird
      const shotT = c.hit !== undefined ? S.time - c.hit : 99;
      if (shotT < 0.7) clip = 'RecieveHit'; // a rifle shot
      const gunT = c.gun ? S.time - c.gun.t0 : -1; // hunted: standing their ground, shooting back
      if (c.gun && shotT >= 0.7) clip = 'Idle';
      // a joint after the meal: lit at the table, then they walk off stoned (and the rest lies on the ground)
      const toking = c.joint && c.phase === 'eat' && c.t > JOINT_AT;
      ch.setGesture(gunT > REVENGE.draw ? 'gun' : toking ? 'joint' : null);
      const stoned = c.joint && ((c.phase === 'eat' && c.t > JOINT_AT + 5) || c.phase === 'leave');
      const yuck = !!w?.gross && wcT >= 0 && wcT < disgust;
      if (pooing) clip = 'Squat';
      // a rowdy one (ars): bangs on the counter / throws (arm), dances along with a dancing chef, slapped onto his butt
      const ars = c.ars, slapT = ars?.slap !== undefined ? S.time - ars.slap - 0.2 : -1, slapped = slapT >= 0 && slapT < SLAP_UP + 0.6;
      const along = c.calmAt !== undefined && S.time - c.calmAt < 0.6 && !moving && (c.phase === 'queue' || c.phase === 'wait');
      if (ars && !moving && (performance.now() - (this.custAct.get(c.id) ?? -1e9)) / 1000 < 0.45) clip = 'Punch';
      if (along) clip = 'Dance';
      if (slapped) clip = 'Slapped';
      if (ars) ch.setMark(slapT < 0 ? 0 : Math.max(0.5, 1 - slapT / 40));
      ch.setMood(slapped ? (slapT < 0.5 ? 'shock' : slapT < SLAP_UP ? 'angry' : 'sad') : ars && ars.st && ars.st < 3 && c.phase !== 'served' ? 'angry' : along ? 'happy' : yuck ? 'shock' : pooing ? ((wcT - disgust) / TOILET.pooFor < 0.75 ? 'angry' : 'happy') : peeing ? 'happy' : shotT < (c.gun ? 0.8 : 1.6) ? 'shock' : c.phase === 'angry' || (c.phase === 'leave' && c.mood <= 0) ? 'angry' : stoned ? 'stoned' : c.phase === 'served' || c.phase === 'eat' ? (c.mood > 0.6 ? 'happy' : 'normal') : c.phase === 'wait' && c.patience / c.max < 0.3 ? 'sad' : 'normal');
      const slapRe = slapped && ch.root.userData.slap0 !== ars!.slap; if (slapped) ch.root.userData.slap0 = ars!.slap;
      const punchRe = clip === 'Punch' && ch.playing !== 'Punch';
      ch.play(clip, { carry: washing || (fed && c.phase !== 'eat' && !(c.phase === 'served' && clip === 'Victory')), speed: clip === 'Run' ? 0.9 : 1, restart: slapRe || punchRe, dance: along ? (ars ? 'party' : 'groove') : undefined });
      const carry: Item | null = !fed || c.phase === 'eat' ? null : c.carry ?? (c.togo ? { t: 'order', tk: c.ticket ?? 0, want: [], items: [], go: c.courier ? 'courier' : 'bag' } : { t: 'burger', layers: [] }); // what they took off the pass (user s45)
      sl.item(`cust:${c.id}`, carry, ch.hand.getWorldPosition(new THREE.Vector3()), ch.root.rotation.y);
      ch.update(dt);
      const k = c.patience / c.max;
      const tk = c.phase === 'wait' ? S.tickets.find((t) => t.id === c.ticket) : undefined;
      const e = slapped ? '😵' : along ? '🎶' : ars && ars.st === 2 && (c.phase === 'queue' || c.phase === 'wait') ? '🤬' : ars && ars.st === 1 && (c.phase === 'queue' || c.phase === 'wait') ? '💢' : c.phase === 'queue' ? (c.spot === 0 ? (c.want ? '' : '💬') : '⏳') : c.phase === 'wait' ? (k < 0.3 ? '😠' : '') : c.phase === 'served' ? (c.mood > 0.6 ? '😍' : c.mood > 0.3 ? '🙂' : '😐') : c.phase === 'angry' ? '🤬' : '';
      drawBubble(v.bub, e, c.phase === 'queue' || c.phase === 'wait' ? k : null, tk && k >= 0.3 ? thumbImg(menuThumb(tk.items[0])) : null);
    }
    for (const [id, v] of this.custs) if (!seen.has(id)) { this.world.scene.remove(v.ch.root); v.ch.dispose(); this.custs.delete(id); sl.item(`cust:${id}`, null, new THREE.Vector3()); }

    // grill
    S.grill.forEach((g, i) => {
      const a = T.anchor(`grill${i}`).clone().add(up);
      const o = sl.item(`grill${i}`, g.item, a.setY(a.y + 0.01));
      // a flip (user s41b): it hops up, turns over in the air and lands back on the plate
      const last = this.grillSide[i];
      this.grillSide[i] = g.item ? g.side : 0;
      if (g.item && last && last !== g.side) this.flipT[i] = 0;
      if (g.item && o) {
        const t = this.flipT[i] ?? 9;
        if (t < FLIP_SECS) {
          this.flipT[i] = t + dt;
          const k = Math.min(1, t / FLIP_SECS), e = k * k * (3 - 2 * k), hgt = g.item.what === 'bacon' ? 0.008 : 0.022;
          o.position.y += Math.sin(Math.PI * k) * 0.15 + hgt * (1 - Math.cos(Math.PI * e)) / 2; // (turning over its own middle)
          o.rotation.x = Math.PI * e;
        } else o.rotation.x = 0;
      }
      if (g.item && Math.random() < dt * 2.5) this.fx.puff(a, '#ffffff', 1, 0.2, 0.3); // (thin: a full grill was all fog)
    });
    // fryer baskets
    S.baskets.forEach((b, i) => {
      const bk = T.baskets[i];
      const on = stationOn(S, STATION_BY_ID[`fryer${i}`]);
      bk.visible = on && !vesselOut(S, `fryer${i}` as VesselHome); // the basket is in someone's hands
      if (!on) return;
      const down = b.state === 'cooking';
      bk.position.y = THREE.MathUtils.lerp(bk.position.y, FLOOR + TRUCK.counterH + (down ? -0.06 : 0.1), Math.min(1, dt * 8)) || FLOOR + 1.05;
      const ftk = fryT(b.f), burnt = b.t > ftk.cook + ftk.burn;
      sl.show(`basket${i}`, down ? `${burnt ? 'burnt' : 'ok'}:${b.f ?? ''}` : '', () => basketFries(burnt, b.f), bk.position.clone().add(new THREE.Vector3(0, 0.01, 0)));
      if (down && Math.random() < dt * 10) this.fx.puff(bk.position.clone().add(new THREE.Vector3(0, 0.1, 0)), '#fff8e0', 1, 0.35);
    });
    // falafel corner: the open pita on its board, balls frying in the round fryer
    const pt = S.pita;
    if (pt) {
      const paper = !!pt.paper || pt.open;
      sl.show('pita', pt.wrapped ? `w|${pt.layers.join(',')}` : paper ? `${pt.open}|${pt.layers.join(',')}` : '', () => { // wrapped: the paper cone lying on the board till it's lifted
        if (pt.wrapped) { const w = itemMesh({ t: 'pita', layers: [...pt.layers] }); w.rotation.z = Math.PI / 2; w.position.y = 0.035; const g = new THREE.Group(); g.add(w); return g; }
        const g = new THREE.Group(); g.add(paperSheet(0.28, 0.006)); if (pt.open) { const o = pitaOpen(pt.layers); o.position.y = 0.003; g.add(o); } return g;
      }, T.anchor('pboard').clone().add(new THREE.Vector3(0, 0.027, 0)));
    }
    // the paper packs and the pile of pitas (they shrink with the stock)
    const pk = S.save.stock.paper > 0 ? Math.max(1, Math.ceil(Math.min(1, S.save.stock.paper / SUPPLIES.paper.qty) * 6)) : 0;
    for (const id of ['paper', 'ppaper']) if (stationOn(S, STATION_BY_ID[id])) sl.show(`pack:${id}`, pk ? String(pk) : '', () => paperPack(pk / 6), T.anchor(id).clone().setY(T.anchor(id).y - 0.05 + 0.005)); // (in its tray)
    const npi = S.save.stock.pitas > 0 ? Math.min(8, Math.ceil(S.save.stock.pitas / 2)) : 0;
    if (stationOn(S, STATION_BY_ID.pitas)) sl.show('pitapile', npi ? String(npi) : '', () => pitaStack(npi), T.anchor('pitas').clone().setY(T.anchor('pitas').y - 0.08 + 0.005));
    const ff = S.ffryer, cookF = TUNING.falafelCook;
    const done = ff?.state === 'cooking' ? (ff.t < cookF ? ff.t / cookF : 1 + Math.max(0, ff.t - cookF - TUNING.falafelBurn * 0.5) / (TUNING.falafelBurn * 0.5)) : 0;
    T.ffryer.setBalls(ff?.state === 'cooking' ? 12 : 0, Math.min(2, done));
    T.ffryer.spider.visible = !vesselOut(S, 'ffryer');
    if (ff?.state === 'cooking') {
      const tt = performance.now() / 1000;
      T.ffryer.balls.children.forEach((b, i) => { b.position.y = 0.004 + Math.sin(tt * 7 + i * 1.7) * 0.004; b.rotation.y += dt * (0.6 + (i % 3) * 0.4); });
      if (Math.random() < dt * 9) this.fx.puff(T.anchor('ffryer').clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.2, 0.22, (Math.random() - 0.5) * 0.2)), done > 1.4 ? '#777777' : '#fff8e0', 1, 0.3);
    }
    // the shawarma spit: the cone turns, shrinks as it's shaved, browns (and chars) as it roasts
    const sp = S.spit, spOn = stationOn(S, STATION_BY_ID.spit);
    T.spit.group.visible = spOn;
    T.spit.pan.visible = !vesselOut(S, 'spit');
    if (spOn) {
      const roast = sp?.meat ? (sp.t < TUNING.spitCook ? sp.t / TUNING.spitCook : 1 + Math.max(0, sp.t - TUNING.spitCook - TUNING.spitBurn * 0.5) / (TUNING.spitBurn * 0.5)) : 0;
      T.spit.set((sp?.meat ?? 0) / TUNING.spitPortions, Math.min(2, roast));
      T.spit.cone.rotation.y += dt * 0.5;
      T.spit.heat.emissiveIntensity = 1.2 + Math.sin(performance.now() / 90) * 0.12 + Math.sin(performance.now() / 37) * 0.08;
      if (sp?.meat && Math.random() < dt * (roast > 1.4 ? 6 : 2)) this.fx.puff(T.anchor('spit').clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.1, 0.55, 0.05)), roast > 1.4 ? '#666666' : '#f4ece0', 1, 0.25);
    }
    T.ffryer.oil.position.y = (T.ffryer.oil.userData.y0 as number) + Math.sin(performance.now() / 110) * (ff?.state === 'cooking' ? 0.002 : 0.0005);
    // the fries under the heat lamp, the stack of empty boxes beside it
    WELL_IDS.forEach((id, i) => { // (user s48: as many wells as the truck has; each holds one kind at a time)
      const w = S.hold?.[i], n = w && stationOn(S, STATION_BY_ID[id]) ? Math.min(w.n, TUNING.frytrayMax) : 0;
      sl.show(`frhold${i}`, n > 0 ? `${n}:${w!.f ?? ''}` : '', () => friesHold(n, WELLS.dx - 0.06, 0.28, w!.f), T.anchor(id));
    });
    const nb = S.save.stock.fryboxes > 0 ? Math.min(6, Math.ceil(S.save.stock.fryboxes / 5)) : 0;
    sl.show('frboxes', nb ? String(nb) : '', () => fryboxStack(nb), T.anchor('fryboxes').clone().add(new THREE.Vector3(0, -0.15 + 0.006, -0.03))); // (in its caddy)
    // the kitchen's containers at home on the counter (the patty tray on the fridge, the frozen fries crate…)
    for (const s of KIT) {
      const st = STATION_BY_ID[KIT_HOME[s]], home = !!st && stationOn(S, st) && !kitAway(S, s);
      const at = (st ? T.anchor(st.id) : new THREE.Vector3()).clone().add(new THREE.Vector3(0, -0.05, -0.05));
      if (KIT_IN[s] !== undefined) at.setY(FLOOR + KIT_IN[s]! + 0.006); // on its shelf inside the fridge / freezer
      sl.item(`kit:${s}`, home ? { t: 'kit', s, n: S.save.stock[s] ?? 0 } : null, at);
    }
    // equipment that's not bought yet / pans and valves for what's not unlocked yet: not in the truck at all
    const gSig = `${S.save.level}|${S.save.upgrades.join()}|${(S.save.dishes ?? []).join()}`;
    if (gSig !== this.gatedSig) { this.gatedSig = gSig; for (const q of T.gated) q.o.visible = stationOn(S, STATION_BY_ID[q.id]) !== !!q.not; }
    // drinks + ice cream
    for (const f of ['cola', 'orange', 'lemon']) sl.item(`noz_${f}`, S.nozzles[f].cup, T.anchor(`nozzle_${f}`).clone().add(new THREE.Vector3(0, 0.02, -0.05)));
    sl.item('icetap', S.iceTap?.cup ?? null, T.anchor('ice').clone().add(new THREE.Vector3(0, 0.02, -0.05))); // the cup under the ice tap
    const cupsN = Math.min(16, Math.ceil((S.save.stock.cups ?? 0) / 2)); // the stack of cups gets shorter with the stock
    sl.show('cupstack', String(cupsN), () => cupStack(cupsN), T.anchor('cups').clone().setY(FLOOR + TRUCK.counterH), Math.PI);
    sl.item('softserve', S.softserve.cone, T.anchor('softserve').clone().add(new THREE.Vector3(0, 0.07, -0.14)));
    sl.item('softcup', S.softserve.cup ?? null, T.anchor('softserve').clone().add(new THREE.Vector3(0, 0.0, -0.12))); // a milkshake filling (user s48)
    // pass (customer trays with their slips) + the slips waiting in the kitchen printer (sticking out of its slot)
    S.pass.forEach((it, i) => {
      const at = T.anchor(`pass${i}`).clone().add(up);
      this.passObjs[i] = sl.item(`pass${i}`, it, at);
    });
    const meP = S.players.find((p) => p.id === this.me);
    this.fixer.update(S, meP, dt, this.world.camera, this.locked ? null : this.mouse, this.ui.modal || !!meP?.dead || this.lockedOut());
    const pr = T.anchor('printer'), slips = S.slips ?? [];
    for (let i = 0; i < 3; i++) {
      const tk = slips[i] !== undefined ? S.tickets.find((t) => t.id === slips[i]) : undefined;
      sl.item(`pslip${i}`, tk ? { t: 'slip', tk: tk.id, want: tk.items, go: tk.togo } : null, pr.clone().add(new THREE.Vector3(-0.04 + i * 0.04, -0.02 + i * 0.004, -0.12 + i * 0.03)), Math.PI + (i - 1) * 0.12);
    }
    // things put down anywhere
    const now = new Set<number>();
    for (const l of S.loose ?? []) { now.add(l.id); sl.item(`loose${l.id}`, l.item, new THREE.Vector3(l.x, FLOOR + l.y + 0.002, l.z), l.yaw); }
    for (const id of this.looseSeen) if (!now.has(id)) sl.item(`loose${id}`, null, new THREE.Vector3());
    this.looseSeen = now;
    this.syncCabs(dt);
    this.syncShots(dt);
    this.syncFooty(dt);
    this.syncBursts(dt);
    this.syncFlies(dt);
    this.syncSpeech(dt);
    // deliveries at the back door
    S.drops.forEach((_, i) => sl.item(`drop${i}`, dropBox(S, i), T.anchor(`drop${i}`).clone().setY(0)));
    // stains on the floor
    const spNow = new Set<number>();
    for (const q of S.spills ?? []) {
      spNow.add(q.id);
      const o = sl.show(`spill${q.id}`, q.what, () => (q.what === 'pee' ? peePuddle(q.id, 0.26) : q.what === 'poo' ? pooSpill(q.id) : q.what === 'prints' ? printsSpill(q.id) : spillMesh(q.what, q.id)), new THREE.Vector3(q.x, (q.inside ? FLOOR : 0) + 0.004, q.z), q.id);
      if (q.what === 'blood') { // spreads out from under the body
        if (!this.bloodBorn.has(q.id)) this.bloodBorn.set(q.id, performance.now());
        const k = Math.min(1, (performance.now() - this.bloodBorn.get(q.id)!) / 2500);
        o.scale.setScalar(0.15 + 0.85 * Math.sqrt(k));
      }
    }
    for (const id of this.bloodBorn.keys()) if (!spNow.has(id)) this.bloodBorn.delete(id);
    for (const id of this.spillSeen) if (!spNow.has(id)) sl.show(`spill${id}`, '', () => new THREE.Group(), new THREE.Vector3());
    this.spillSeen = spNow;
    // cigarette butts (community service): still smouldering a little, so they can be found
    const bNow = new Set<number>();
    for (const b of S.butts ?? []) {
      bNow.add(b.id);
      const at = new THREE.Vector3(b.x, 0.002, b.z);
      sl.show(`butt${b.id}`, 'butt', () => buttMesh(), at, b.yaw);
      if (Math.random() < dt * 1.6) this.fx.puff(at.clone().setY(0.06), '#d6d6d6', 1, 0.07);
      sl.show(`buttM${b.id}`, b.pid === this.me ? 'mark' : '', () => buttMarker(), at.clone().setY(0.55 + Math.sin(performance.now() / 250 + b.id) * 0.08));
    }
    for (const id of this.buttSeen) if (!bNow.has(id)) { sl.show(`butt${id}`, '', () => new THREE.Group(), new THREE.Vector3()); sl.show(`buttM${id}`, '', () => new THREE.Group(), new THREE.Vector3()); }
    this.buttSeen = bNow;
    // joints customers left on the promenade: a thin wisp of smoke gives them away
    const jNow = new Set<number>();
    for (const j of S.joints ?? []) {
      jNow.add(j.id);
      const at = new THREE.Vector3(j.x, 0.002, j.z);
      sl.show(`joint${j.id}`, 'joint', () => jointMesh(), at, j.yaw);
      if (Math.random() < dt * 1.2) this.fx.puff(at.clone().setY(0.07).add(new THREE.Vector3(-Math.cos(j.yaw) * 0.12, 0, Math.sin(j.yaw) * 0.12)), '#d9e6d4', 1, 0.08);
    }
    for (const id of this.jointSeen) if (!jNow.has(id)) sl.show(`joint${id}`, '', () => new THREE.Group(), new THREE.Vector3());
    this.jointSeen = jNow;
    // leftovers on dirty tables
    CUSTOMER_SPOTS.tables.forEach((t, i) => {
      sl.show(`mess${i}`, S.tables?.[i]?.dirty ? 'dirty' : '', () => tableMess(() => itemMesh({ t: 'cup', flavor: null, fill: 0, ice: false })), new THREE.Vector3(t.x, 0.76, t.z - 0.75), i * 1.3);
    });
    // the mop in its bucket
    sl.show('mopHome', S.mopHome !== false ? 'mop' : '', () => { const m = itemMesh({ t: 'mop' }); m.rotation.z = 0.18; return m; }, new THREE.Vector3(MOP_AT.x, 0.08, MOP_AT.z));
    // extinguisher on the wall
    sl.item('extHome', S.extinguisherHome ? { t: 'extinguisher' } : null, T.anchor('extinguisher').clone().add(new THREE.Vector3(0.05, -0.25, 0)));
    // the sniper rifle standing in its rack (upgrade)
    const rk = STATION_BY_ID.rifle, rackOn = !!rk && stationOn(S, rk), grip = rk ? new THREE.Vector3(TRUCK.minX + 0.06, FLOOR + TRUCK.counterH + 0.5, rk.z) : new THREE.Vector3();
    sl.show('rifleRack', rackOn ? 'rack' : '', rifleRack, grip);
    const rh = sl.item('rifleHome', rackOn && S.rifleHome !== false ? { t: 'rifle' } : null, grip);
    rh.rotation.set(-Math.PI / 2, 0, -Math.PI / 2); // barrel up, the scope to the kitchen
    this.syncGulls(dt);
    this.syncGauges();
    // fire
    this.fx.fire(S.fire.on, T.anchor('grill1'), dt);
    const me = S.players.find((p) => p.id === this.me);
    if (me?.hold && me.held?.t === 'extinguisher') this.fx.spray(T.anchor(me.hold.id), dt);
    // smoke detector + sprinkler: hunts a smoker once the detector beeps, then shoots
    const chest = (pid: string) => { const c = this.chars.get(pid); return c ? c.root.position.clone().add(new THREE.Vector3(0, 1.15, 0)) : null; };
    this.jets = this.jets.filter((j) => (j.t += dt) < TUNING.jetFor);
    let railX: number | null = null, aim: THREE.Vector3 | null = null, jet = false;
    const hunted = S.players.find((p) => smoking(p.emote?.id) && (p.smokeIn ?? 0) >= TUNING.detectAfter);
    if (this.jets.length) { const j = this.jets[0]; railX = j.hx; aim = chest(j.pid); if (aim && j.t > 0.5) aim.y -= Math.min(0.75, (j.t - 0.5) * 2); jet = !!aim; } // follows them down to the floor
    else if (hunted) { railX = hunted.x + Math.sin(hunted.yaw) * 0.9; aim = chest(hunted.id); }
    T.safety.update(dt, this.alarmT > 0 || !!hunted, railX, aim, jet);
    if (jet && aim) this.fx.jet(T.safety.tip(), aim, dt, FLOOR);
    // truck state
    const open = S.phase === 'open';
    T.setSignIf(open);
    // the sign glows while flipping it is the next thing to do (prep / closing with everyone gone): user s43, a cue in
    // the world instead of a banner
    T.signMat.emissiveIntensity = S.phase === 'prep' || staffReady(S) ? 0.35 + 0.3 * (0.5 + 0.5 * Math.sin(performance.now() / 260)) : 0.15;
    T.kiosk.visible = S.phase === 'staff' && !this.podiumOn;
    T.pranks.visible = S.phase === 'staff' && !this.outro && !this.podiumOn; // the ending: the baskets are cleared for the line-up
    T.pushMarks.visible = S.phase === 'staff' && S.staff?.sub === 'cook';
    const hatchOpen = open || (S.phase === 'staff' && !this.podiumOn && !(this.outro && this.outroT > STAFF.outroLights + 1.4)); // the crew's trays go out through the hatch (and the tomatoes come in)
    T.shutter.position.y = THREE.MathUtils.lerp(T.shutter.position.y, hatchOpen ? FLOOR + TRUCK.hatch.y1 + 0.35 : FLOOR + TRUCK.hatch.y0 + 0.5, Math.min(1, dt * 3));
    T.shutter.scale.y = THREE.MathUtils.lerp(T.shutter.scale.y, hatchOpen ? 0.15 : 1, Math.min(1, dt * 3));
    const menuSig = activeMenu(S.save).map((m) => m.id).join();
    if (this.lastMenu !== menuSig) { this.lastMenu = menuSig; T.setMenu(menuSig.split(',')); }
    T.setOrders(S);
    const bottles = S.players.map((p) => (p.held?.t === 'bottle' ? p.held.l : '')).join(); // a bottle in somebody's hand: one fewer in its pan
    const sig = JSON.stringify(S.save.stock) + (S.fballs ?? 0) + '|' + (S.shaw ?? 0) + '|' + bottles + '|' + S.save.level + S.save.upgrades.length + JSON.stringify(S.save.pans ?? {});
    if (sig !== this.stockSig) {
      this.stockSig = sig;
      for (const id of XPAN_IDS) { // the extra pans (user s50): what's in each, its sign
        const l = S.save.pans?.[id] ?? null, sup = l ? LAYERS[l].supply! : null;
        T.setXPan(id, l, sup ? S.save.stock[sup] ?? 0 : 0, sup ? SUPPLIES[sup].qty : 20);
      }
      for (const id of Object.keys(T.pans)) {
        if (id === 'pbin_falafel') { T.setBin(id, S.fballs ?? 0, TUNING.fballsMax); continue; }
        if (id === 'pbin_shawarma') { T.setBin(id, S.shaw ?? 0, TUNING.shawMax); continue; }
        const l = id.replace(/^p?bin_/, '');
        const sup = (l === 'bun' ? 'buns' : LAYERS[l as Layer]?.supply ?? l) as Supply;
        T.setBin(id, S.save.stock[sup] ?? 0, SUPPLIES[sup]?.qty ?? 20, bottles.split(',').includes(l));
      }
    }
    const t = performance.now() / 1000;
    for (const o of T.oil) o.position.y = (o.userData.y0 as number) + Math.sin(t * 9 + o.id) * 0.002;
  }

  /** World-space indicators: a ring over everything cooking / filling / thawing (orange = cooking, green = ready,
   *  red = burning), a timer over incoming deliveries, a red badge over dirty tables, and count pills over the stock
   *  of the stations near you (always shown when it runs out). */
  /** The restroom: sounds (farts, the stream, the flush, the tap, the door) and puffs. */
  private wcEvent(e: Extract<SimEvent, { e: 'wc' }>) {
    const at = new THREE.Vector3(e.x ?? stallX(Math.max(0, e.i)), 0.6, e.z ?? STALL.front);
    const c = this.S.customers.find((q) => q.id === e.id), gross = !!c?.wc?.gross, d0 = gross ? TOILET.disgust : 0;
    switch (e.what) {
      case 'act':
        if (e.poo) { // a rumble, straining, then a run of farts (different takes, pitched) with plops in between
          sfx.play('rumble', at, 0.8, d0, 0.9 + Math.random() * 0.2);
          sfx.play(pick(STRAINS), at, 0.7, d0 + 0.9, 0.95 + Math.random() * 0.15);
          for (let k = 0, tt = d0 + 2.6; tt < d0 + TOILET.pooFor - 0.6; k++, tt += 0.7 + Math.random() * 1.3) {
            const r = Math.random();
            sfx.play(r < 0.12 ? 'fartlong' : r < 0.25 ? 'fartwet' : pick(FARTS), at, 0.75 + Math.random() * 0.3, tt, 0.8 + Math.random() * 0.45);
            if (Math.random() < 0.35) sfx.play(pick(PLOPS), at, 0.7, tt + 0.5);
          }
        } else for (let tt = d0 + 0.3; tt < d0 + TOILET.peeFor - 0.4; tt += 1.25) sfx.play('pee', at, 0.8, tt, 0.95 + Math.random() * 0.1); // the stream
        break;
      case 'done': if (e.i >= 0 && !gross) sfx.play('flush', at, 0.85); break;
      case 'wash': sfx.play('faucet', at, 0.6); sfx.play('faucet', at, 0.5, 1.6, 0.95); sfx.slot('dryer', new THREE.Vector3(RESTROOM.x1 - RESTROOM.wall - 0.1, 1.1, 0.1), 0.8, TOILET.washFor); break;
      case 'door': sfx.play('door', new THREE.Vector3(e.x ?? 0, 1, e.z ?? 0), 0.6); if (Math.random() < 0.6) sfx.play('creak', new THREE.Vector3(e.x ?? 0, 1.5, e.z ?? 0), 0.5); break;
      case 'clean': this.fx.puff(at.setY(0.4), '#bfe8ff', 8, 0.2); sfx.play('mop', at, 0.7); break;
      case 'gross': this.fx.puff(at.setY(1.8), '#9ccf3a', 12, 0.3); sfx.play('flies', at, 0.6); sfx.play('flies', at, 0.5, 0.7, 1.1); break;
    }
  }

  /** The glowing ring round a patty that needs a hand (one per grill spot). */
  private glowRing() {
    const m = new THREE.Mesh(new THREE.RingGeometry(0.062, 0.088, 40), new THREE.MeshBasicMaterial({ color: '#2bd46c', transparent: true, opacity: 0.9, depthWrite: false, toneMapped: false, side: THREE.DoubleSide }));
    m.rotation.x = -Math.PI / 2; m.renderOrder = 5; m.visible = false; this.world.scene.add(m);
    return m;
  }
  private syncGauges() {
    const S = this.S, T = this.truck, G = this.gauges, U = TUNING, v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
    G.haze = highK(S.players.find((p) => p.id === this.me)); // high: the gauges wobble and fade (the grill's the most)
    G.begin();
    // cooking: a ring fills, then a word says it's ready (red + shaking when it's about to burn)
    const timer = (id: string, pos: THREE.Vector3, t: number, cook: number, burn: number) => {
      if (t < cook) return G.ring(id, pos, t / cook, 'cook');
      return G.word(`w:${id}`, pos, t >= cook + burn ? 'burnt' : 'ready', t >= cook + burn * U.burnWarn, 0.062);
    };
    // the grill (user s51): no bars. Once a side is done a word at the patty's side says what to do, and the patty glows
    S.grill.forEach((g, i) => {
      const gl = (this.glow[i] ??= this.glowRing()), say = g.item && stationOn(S, STATION_BY_ID[`grill${i}`]) && !S.fire.on ? meatSign(g.item, g.side) : null;
      gl.visible = !!say;
      if (!say) return;
      const at = T.anchor(`grill${i}`), t = performance.now() / 1000, vis = 1 - 0.93 * G.haze; // (high: doneness by feel)
      // the word fills the gap to the next patty; from inside nothing covers it (the patty beside it, the guard, the steam)
      const four = GRILL.cols >= 4, w = G.word(`g${i}`, at.clone().add(v(four ? 0.13 : 0.155, 0.05, 0.01)), say.say, say.hot, four ? 0.047 : 0.06).material;
      w.opacity = vis; w.depthTest = !insideTruck(this.pos.x, this.pos.z);
      gl.position.copy(at).add(v(0, 0.004, 0));
      gl.scale.setScalar(1 + Math.sin(t * (say.hot ? 16 : 6)) * 0.05);
      gl.material.color.set(say.say === 'burnt' || say.hot ? '#ff3b24' : say.say === 'flip' ? '#ff9a1f' : '#2bd46c');
      gl.material.opacity = (0.75 + Math.sin(t * (say.hot ? 16 : 6)) * 0.25) * vis;
    });
    S.baskets.forEach((b, i) => { const f = fryT(b.f); if (b.state === 'cooking' && stationOn(S, STATION_BY_ID[`fryer${i}`])) timer(`fry${i}`, T.anchor(`fryer${i}`).clone().add(v(0, 0.4, 0)), b.t, f.cook, f.burn); });
    if (S.spit?.meat && stationOn(S, STATION_BY_ID.spit)) timer('spit', T.anchor('spit').clone().add(v(0, 0.8, 0)), S.spit.t, U.spitCook, U.spitBurn);
    if (S.ffryer?.state === 'cooking') timer('ffry', T.anchor('ffryer').clone().add(v(0, 0.46, 0)), S.ffryer.t, U.falafelCook, U.falafelBurn);
    // filling: drinks + soft serve
    for (const f of Object.keys(S.nozzles)) {
      const n = S.nozzles[f];
      if (!n.cup || n.run === false) continue; // (a cup waiting for its click: no ring)
      const pos = T.anchor(`nozzle_${f}`).clone().add(v(0, 0.34, -0.06));
      if (n.over > 0) G.ring(`noz${f}`, pos, 1, 'burn', 'drop'); // overflowing: take it out!
      else if (n.cup.fill >= 1) G.ring(`noz${f}`, pos, 1, 'ready', 'check');
      else G.ring(`noz${f}`, pos, n.cup.fill, 'fill', 'drop');
    }
    const ic = S.iceTap?.cup; // the ice tap (user s42): ice first, then a drink tap
    if (ic && S.iceTap?.run !== false) G.ring('icetap', T.anchor('ice').clone().add(v(0, 0.34, -0.06)), ic.ice ? 1 : ic.iceK ?? 0, ic.ice ? 'ready' : 'thaw', ic.ice ? 'check' : 'snow');
    if (S.softserve.cone) G.ring('soft', T.anchor('softserve').clone().add(v(0, 0.5, -0.1)), S.softserve.cone.fill, S.softserve.cone.fill >= 1 ? 'ready' : 'fill', S.softserve.cone.fill >= 1 ? 'check' : null);
    // deliveries on the way
    const door = T.anchor('drop0');
    S.deliveries.slice(0, 3).forEach((d, i) => G.ring(`dlv${i}`, v(door.x + 0.55, 1.9 + i * 0.22, door.z + 0.9), 1 - d.eta / U.deliveryTime, 'cook', 'clock', 0.18));
    // staff meal: how far each seated chef is with their meal
    for (const p of S.players) {
      if (!p.meal) continue;
      const c = this.chars.get(p.id);
      if (c) G.ring(`eat${p.id}`, c.root.position.clone().add(v(0, 2.5, 0)), Math.min(1, p.meal.t / STAFF.eatFor), 'fill', 'check', 0.22);
    }
    // a seagull pecking at food: how long until it grabs it
    for (const g of S.gulls ?? []) {
      if (g.ph !== 'perch') continue;
      const b = gullBody(g, this.gClock);
      G.ring(`gull${g.id}`, v(b.x, b.y + 0.55 + Math.sin(performance.now() / 120) * 0.02, b.z), Math.min(1, (this.gClock - g.t0) / g.dur), 'burn', 'gull', 0.2);
    }
    // dirty stalls: a ring over the restroom's roof above each (red once customers won't go in any more)
    if (S.save.upgrades.includes('toilets')) STALLS.forEach((i) => {
      const n = S.toilets?.[i]?.mess.length ?? 0;
      if (n >= 1) G.ring(`wc${i}`, v(stallX(i), RESTROOM.h + 0.6 + Math.sin(performance.now() / 300 + i) * 0.04, (STALL.back + STALL.front) / 2), Math.min(1, n / TOILET.gross), n >= TOILET.gross ? 'burn' : 'warn', 'dirty', 0.3);
    });
    // dirty tables (also seen from inside the truck)
    CUSTOMER_SPOTS.tables.forEach((t, i) => { if (S.tables?.[i]?.dirty) G.ring(`tbl${i}`, v(t.x, 1.55 + Math.sin(performance.now() / 300 + i) * 0.04, t.z - 0.75), 1, 'warn', 'dirty', 0.26); });
    // (user s43: no stock pills: what's left is seen in its holder…; user s50: "but I don't know how many": a small
    // "n/max" bubble, numbers only, over every stack / holder / container / carton while you stand close)
    this.syncCounts();
    G.end();
  }
  private syncCounts() {
    const S = this.S, T = this.truck, G = this.gauges, me = S.players.find((p) => p.id === this.me);
    if (!me || me.dead || S.phase === 'staff') return;
    const near = (x: number, z: number, inside: boolean) => insideTruck(this.pos.x, this.pos.z) === inside && Math.hypot(x - this.pos.x, z - this.pos.z) < COUNT_NEAR;
    const stock = S.save.stock, f = this.focus?.id;
    const at = (id: string, dy: number, n: number, max: number, fills = false) => {
      const st = STATION_BY_ID[id];
      if (!st || !stationOn(S, st) || !near(st.x, st.z, st.inside !== false)) return;
      const a = T.anchor(id).clone(), dr = doorOf(st);
      if (dr) { const d = DOORS[dr]; if (d) a.z = d.z + (d.side === 'back' ? 0.07 : -0.07); } // inside a fridge: over its door
      a.y += dy;
      G.count(`n:${id}`, a, n, max, undefined, fills);
    };
    // stacks + holders
    for (const [id, s, dy] of [['fryboxes', 'fryboxes', 0.2], ['cups', 'cups', 0.3], ['paper', 'paper', 0.16], ['ppaper', 'paper', 0.16], ['pitas', 'pitas', 0.18], ['cones', 'cones', 0.22]] as const) at(id, dy, stock[s] ?? 0, capOf(S, s));
    // the containers in the fridge / freezers (at home)
    for (const s of Object.keys(KIT_HOME) as (keyof typeof KIT_HOME)[]) if (!kitAway(S, s)) at(KIT_HOME[s], 0.16, stock[s] ?? 0, capOf(S, s));
    // the heat-lamp wells (portions)
    (S.hold ?? []).forEach((w, i) => { const id = ['frytray', 'frytray2', 'frytray3', 'frytray4'][i]; if (w.n > 0 || f === id) at(id, 0.16, w.n, TUNING.frytrayMax); });
    // the pan you aim at on the rack (they stand side by side: only that one)
    if (f && (STATION_BY_ID[f]?.kind === 'bin' || STATION_BY_ID[f]?.kind === 'pbin')) {
      const st = STATION_BY_ID[f], l = st.kind === 'bin' ? binLayer(S, st) : (st.arg as Layer), sup = l === 'bun' ? 'buns' : l ? LAYERS[l as Layer]?.supply : undefined;
      if (sup) at(f, 0.12, stock[sup] ?? 0, capOf(S, sup));
    }
    // the kitchen trash (user s50: it fills up)
    at('trash', 0.5, S.save.trash ?? 0, TUNING.trashMax, true);
    // cartons: put down, at the back door
    for (const l of S.loose ?? []) if (l.item.t === 'box' && !S.loose!.some((q) => q.on === l.id) && near(l.x, l.z, l.y >= 0)) G.count(`n:L${l.id}`, new THREE.Vector3(l.x, FLOOR + l.y + CARTON.h + 0.05, l.z), boxN(l.item), SUPPLIES[l.item.supply].qty);
    S.drops.forEach((d, i) => { if (d) at(`drop${i}`, 0.18, S.dropN?.[i] ?? SUPPLIES[d].qty, SUPPLIES[d].qty); });
  }

  /** The rifle in the hands: first person = shouldered on the right, along the view, kicking back on a shot (hidden
   *  through the scope); third person = level in front of the chef. */
  private holdRifle(o: THREE.Object3D, fp: boolean, mine: boolean) {
    if (mine) this.rifleObj = o;
    o.visible = !(fp && this.scopeK > 0.35);
    if (!fp) { o.scale.setScalar(o.userData.s0 as number); return; }
    const cam = this.world.camera, f = cam.getWorldDirection(new THREE.Vector3());
    const right = new THREE.Vector3().crossVectors(f, cam.up).normalize(), down = new THREE.Vector3().crossVectors(right, f).normalize().negate();
    const rk = Math.max(0, this.recoilT / 0.3) ** 2, bob = Math.sin(performance.now() / 260) * 0.004 * (this.keys.size ? 1 : 0.3);
    o.scale.setScalar((o.userData.s0 as number) * 0.8);
    o.position.copy(cam.position).addScaledVector(f, 0.36 - rk * 0.09).addScaledVector(right, 0.17).addScaledVector(down, 0.2 - rk * 0.03 + bob);
    o.quaternion.copy(cam.quaternion);
    o.rotateY(Math.PI + 0.05); o.rotateX(-rk * 0.3);
  }

  /** A range gun in the hands: first person = held out on the right along the view, kicking up on a shot. */
  private holdGun(o: THREE.Object3D, fp: boolean, mine: boolean, g: string) {
    if (mine) this.rifleObj = o;
    if (!fp) { o.scale.setScalar(o.userData.s0 as number); return; }
    const cam = this.world.camera, f = cam.getWorldDirection(new THREE.Vector3());
    const right = new THREE.Vector3().crossVectors(f, cam.up).normalize(), down = new THREE.Vector3().crossVectors(right, f).normalize().negate();
    const long = g === 'shotgun', rk = Math.max(0, this.recoilT / 0.3) ** 2, bob = Math.sin(performance.now() / 260) * 0.004 * (this.keys.size ? 1 : 0.3);
    o.scale.setScalar((o.userData.s0 as number) * (long ? 0.62 : 0.9));
    o.position.copy(cam.position).addScaledVector(f, (long ? 0.26 : 0.3) - rk * 0.06).addScaledVector(right, long ? 0.17 : 0.15).addScaledVector(down, (long ? 0.18 : 0.15) - rk * 0.02 + bob);
    o.quaternion.copy(cam.quaternion);
    o.rotateY(Math.PI + 0.06); o.rotateX(-rk * (long ? 0.4 : 0.55));
  }

  /** Seagulls: a smooth local clock (the host's leftover step / a client's catch-up to the snapshots), every gull posed
   *  from its pure flight. */
  private syncGulls(dt: number) {
    const S = this.S;
    if (!this.client) this.gClock = S.time + this.acc;
    else { this.gClock += dt; const err = S.time - this.gClock; if (Math.abs(err) > 0.5) this.gClock = S.time; else this.gClock += err * Math.min(1, dt * 3); }
    const t = this.gClock, live = new Set<number>(), now = performance.now() / 1000;
    for (const g of S.gulls ?? []) {
      live.add(g.id);
      let v = this.gullViews.get(g.id);
      if (!v) { v = new GullView(); this.gullViews.set(g.id, v); this.world.scene.add(v.root); }
      const q = gullAt(g, t);
      v.root.position.set(q.x, q.y, q.z);
      let dy = q.yaw - v.root.rotation.y; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
      v.root.rotation.y += g.ph === 'in' || g.ph === 'away' ? dy * Math.min(1, dt * 10) : dy;
      v.pose(g.ph === 'perch' || (g.ph === 'in' && !q.fly) ? 'perch' : g.ph === 'down' ? 'down' : g.ph === 'dead' ? 'dead' : 'fly', now, q.roll, g.ph === 'perch');
      v.loot(g.ph === 'away' ? g.loot : null);
    }
    for (const [id, v] of this.gullViews) if (!live.has(id)) { this.world.scene.remove(v.root); trash(v.root); this.gullViews.delete(id); }
  }
  private gullEvent(e: Extract<SimEvent, { e: 'gull' }>) {
    const at = new THREE.Vector3(e.x, e.y, e.z);
    if (e.what === 'land' || e.what === 'steal' || e.what === 'shoo') this.gullCall(at, e.what === 'steal' ? 1 : 0.8);
    else if (e.what === 'hit') sfx.play('gull2', at, 0.9, 0, 1.25);
    if (e.what === 'shoo') sfx.play(pick(WHOOSH), at, 0.8, 0, 0.8);
    if (e.what === 'land') this.ui.toast(e.where === 'pass' ? HE.gull.landPass : HE.gull.landTable, 'info');
    else if (e.what === 'shoo') { this.gfx.feathers(at.clone().setY(e.y + 0.25), 5, 0.8, e.y); this.burst(HE.gull.shooed, '#ffffff', at.clone().setY(e.y + 0.8), 0.7); }
    else if (e.what === 'steal') this.gfx.feathers(at.clone().setY(e.y + 0.25), 3, 0.6, e.y);
    else if (e.what === 'hit') {
      this.gfx.feathers(at, 20, 1.8, insideTruck(e.x, e.z) ? FLOOR : 0);
      this.burst(HE.gull.hit, '#ffd23f', at.clone().setY(e.y + 0.7), e.pid === this.me ? 1 : 0.7);
    } else if (e.what === 'poop') this.gfx.drop(at, 0);
    else if (e.what === 'gone') { this.gfx.feathers(at.clone().setY(e.y + 0.15), 6, 0.5, e.y); this.fx.puff(at.clone().setY(e.y + 0.1), '#ffffff', 6, 0.2); }
  }
  // ------------------------------------------------------------ hunting customers: they shoot back
  private custHitEvent(e: Extract<SimEvent, { e: 'custHit' }>) {
    const p = this.S.players.find((q) => q.id === e.pid), mine = e.pid === this.me, pick = (a: string[]) => a[Math.floor(Math.random() * a.length)];
    this.ui.toast(mine ? HE.gull.custHit : `${p?.name ?? ''}: ${HE.gull.custHit}`, 'bad');
    const v = this.custs.get(e.id);
    if (v) sfx.play(e.id % 2 ? 'scream1' : 'scream2', v.ch.head.getWorldPosition(new THREE.Vector3()), 1);
    if (e.warn) this.say(e.id, pick(HE.gull.custWarn), 'bad'); // the accident: the customer warns you
    if (e.hunt) {
      this.ui.toast(mine ? HE.revenge.huntMe : HE.revenge.hunt(p?.name ?? ''), 'bad');
      this.say(e.id, pick(HE.revenge.draws), 'bad');
    }
  }
  private targetEvent(e: Extract<SimEvent, { e: 'target' }>) {
    const tg = RANGE_TARGETS[e.i], at = new THREE.Vector3(e.x, e.y, e.z), mine = e.pid === this.me;
    if (!tg) return;
    sfx.play(tg.kind === 'bottle' ? 'glass' : tg.kind === 'can' ? 'tin' : tg.kind === 'cutout' ? 'cardboard' : 'woodhit', at, 1);
    if (tg.kind === 'bottle') { this.fx.puff(at, '#7fd17a', 10, 0.08); this.fx.puff(at, '#ffffff', 4, 0.05); }
    else if (tg.kind === 'can') this.fx.puff(at, '#e8e8e8', 6, 0.07);
    else if (tg.kind === 'cutout') this.fx.puff(at, '#c9a26b', 8, 0.1);
    else this.fx.puff(at, '#e0c060', 5, 0.08);
    if (tg.kind === 'bull' && e.ring) this.burst(HE.staff.bull[e.ring - 1], e.ring === 3 ? '#ffd23f' : '#ffffff', at.clone().setY(e.y + 0.7), mine ? 1 : 0.7);
  }
  private gunshotEvent(e: Extract<SimEvent, { e: 'gunshot' }>) {
    const v = this.custs.get(e.id), to = new THREE.Vector3(e.tx, e.ty, e.tz);
    const from = v ? v.ch.muzzle() : new THREE.Vector3(e.x, e.y, e.z);
    if (v) v.ch.recoil = 1;
    this.gfx.tracer(from, to);
    sfx.play('pistol', from, 1);
    this.fx.puff(from, '#ffe3a0', 3, 0.06);
    this.fx.puff(to, '#b3121b', 7, 0.1); // blood
    sfx.play('bullethit', to, 0.8, 0.05);
    if (e.pid === this.me) { this.shakeT = Math.max(this.shakeT, 0.45); this.hitAt.set(e.pid, performance.now()); }
  }
  private killedEvent(e: Extract<SimEvent, { e: 'killed' }>) {
    const p = this.S.players.find((q) => q.id === e.pid);
    sfx.play('deathgasp', this.playerAt(e.pid, 1.4), 1, 0.15);
    if (e.pid === this.me) {
      this.scoped = false;
      const me = this.S.players.find((q) => q.id === this.me), d = me?.dead;
      if (d) { this.camYaw = Math.atan2(this.pos.x - d.x, this.pos.z - d.z) + Math.PI / 2; this.camPitch = -0.75; } // from the side, looking down at the body
      this.shakeT = Math.max(this.shakeT, 0.8);
      this.ui.banner(HE.revenge.banner, HE.revenge.sub(e.fine), 5000);
    } else if (p) this.ui.toast(HE.revenge.killed(p.name), 'info');
  }

  private shotEvent(e: Extract<SimEvent, { e: 'shot' }>) {
    const to = new THREE.Vector3(e.x, e.y, e.z), o = new THREE.Vector3(e.ox, e.oy, e.oz);
    let from: THREE.Vector3;
    let muzzle: THREE.Vector3 | null = null;
    if (e.gun && e.pid === this.me && this.rifleObj) this.rifleObj.traverse((c) => { if (!muzzle && c.userData.muzzle instanceof THREE.Vector3) muzzle = c.localToWorld(c.userData.muzzle.clone()); });
    if (muzzle && this.firstPerson) from = muzzle;
    else if (!e.gun && e.pid === this.me && this.firstPerson && this.rifleObj && this.scopeK < 0.35) from = this.rifleObj.localToWorld(new THREE.Vector3(0, 0.025, 0.95));
    else if (e.pid === this.me && this.scopeK >= 0.35) from = o.clone().add(new THREE.Vector3(0, -0.12, 0)).addScaledVector(to.clone().sub(o).normalize(), 0.6);
    else { const c = this.chars.get(e.pid); from = (c ? c.hand.getWorldPosition(new THREE.Vector3()) : o.clone()).addScaledVector(to.clone().sub(o).normalize(), e.gun === 'shotgun' ? 0.7 : e.gun ? 0.3 : 0.9); }
    this.gfx.tracer(from, to);
    if (!e.k) { // one bang per shot (the shotgun's pellets share it)
      if (e.gun === 'pistol') sfx.play('pistol', from, 0.9);
      else if (e.gun === 'revolver') sfx.play('pistol', from, 1, 0, 0.78); // a deeper boom
      else if (e.gun === 'shotgun') { sfx.play('shotgun', from, 1); sfx.play('bolt', from, 0.6, 0.4, 1.15); } // pump
      else if (e.gun === 'uzi') sfx.play('uzi', from, 0.7);
      else { sfx.play('rifle', from, 1); sfx.play('bolt', from, 0.7, 0.45); } // the sniper rifle: working the bolt for the next round
    }
    if (e.hit === 'target') this.fx.puff(to, '#e8dcc0', 3, 0.06);
    if (e.hit === 'wall' || e.hit === 'ground') this.fx.puff(to, '#c8c2b6', 4, 0.09);
    if (e.pid !== this.me) this.throwAt.set(e.pid, performance.now() - 200); // a small jolt
  }

  /** First person: the held item floats low in front of the camera (like holding it out). */
  /** First person: where the held thing floats (a carton low in both arms, a tray a bit higher so you see what's on it, else in the right hand). */
  private viewHand(how: 'box' | 'tray' | 'hand') {
    const cam = this.world.camera;
    const f = cam.getWorldDirection(new THREE.Vector3());
    const right = new THREE.Vector3().crossVectors(f, cam.up).normalize();
    const down = new THREE.Vector3().crossVectors(right, f).normalize().negate();
    const [fw, dn, rt] = how === 'box' ? [0.8, 0.55, 0] : how === 'tray' ? [0.62, 0.36, 0] : [0.55, 0.3, 0.24];
    return cam.position.clone().addScaledVector(f, fw).addScaledVector(down, dn).addScaledVector(right, rt);
  }

  /** First person with the mop: its head on the floor a step ahead, the handle leaning back towards the eye. */
  private viewMop() {
    const cam = this.world.camera, f = cam.getWorldDirection(new THREE.Vector3()).setY(0).normalize();
    const right = new THREE.Vector3().crossVectors(f, new THREE.Vector3(0, 1, 0)).normalize();
    const floor = insideTruck(this.pos.x, this.pos.z) ? FLOOR : 0;
    return new THREE.Vector3(this.pos.x, floor + 0.01, this.pos.z).addScaledVector(f, 0.75).addScaledVector(right, 0.22);
  }

  /** Back to this player's spawn point (the truck changed size). */
  private toSpawn() {
    const slot = Math.max(0, Math.min(3, +this.me.slice(1) - 1)), sp = PLAYER_SPAWN[slot % PLAYER_SPAWN.length];
    this.pos.set(sp.x, FLOOR, sp.z);
    this.vy = 0;
  }

  /** The lockers' door portraits (user s5): each chef's Google photo, else a picture of their chef, with their origin's
   *  flag pinned on; redrawn only when the owner, their look or photo change. */
  private portraitSig: string[] = [];
  private syncPortraits() {
    const S = this.S;
    for (let i = 0; i < 4; i++) {
      const o = S.players.find((p) => slotOf(p.id) === i);
      const sig = o ? `${o.color}|${o.photo ?? ''}|${JSON.stringify(o.look ?? null)}` : '';
      if (sig === this.portraitSig[i]) continue;
      this.portraitSig[i] = sig;
      const T = this.truck;
      if (!o) { T.setPortrait(i, null, null, null); continue; }
      const look = o.look ?? defaultLook(i), color = o.color, origin = look.origin ?? '';
      const flagP = origin ? loadImage(flagUrl(origin)).catch(() => null) : Promise.resolve(null);
      const draw = (img: HTMLImageElement | null) => void flagP.then((flag) => { if (this.portraitSig[i] === sig && this.truck === T) T.setPortrait(i, img, color, flag); });
      draw(null);
      const fromLook = () => { const u = thumb(look, 'head', (url) => void loadImage(url).then(draw), true); if (u) void loadImage(u).then(draw); };
      if (o.photo) loadImage(o.photo, true).then(draw, fromLook); else fromLook();
    }
  }

  /** The truck model follows the state's size (S for 1-2 chefs, L for 3-4): rebuilt only when it changes. */
  private syncTruck() {
    syncLayout(this.S);
    if (this.truckSig === layoutSig()) return; // (size, crew caravan, wells, grill spots, extra pans: user s50)
    const resized = this.truckSize !== TRUCK.size || this.truckLen !== TRUCK.maxX; // (the falafel corner makes it longer)
    this.truckSize = TRUCK.size; this.truckLen = TRUCK.maxX; this.truckSig = layoutSig();
    this.world.scene.remove(this.truck.group); trash(this.truck.group);
    this.truck = buildTruck();
    this.world.scene.add(this.truck.group);
    this.lastMenu = ''; this.stockSig = ''; this.gatedSig = ''; this.portraitSig = [];
    if (resized && (!insideTruck(this.pos.x, this.pos.z) || this.client)) this.toSpawn();
  }

  /** High: the view sways and breathes, the colours shift, a coloured vignette pulses. */
  private trip(dt: number) {
    const cam = this.world.camera, k = highK(this.S.players.find((p) => p.id === this.me));
    if (!this.baseFov) this.baseFov = cam.fov;
    const fov0 = THREE.MathUtils.lerp(this.baseFov, GULLS.scopeFov, this.scopeK); // the rifle's scope zooms in
    const t = performance.now() / 1000;
    if (k > 0.005) {
      cam.rotateZ((Math.sin(t * 0.7) * 0.07 + Math.sin(t * 1.9) * 0.015) * k);
      cam.rotateX(Math.sin(t * 0.53) * 0.03 * k);
      cam.fov = fov0 + Math.sin(t * 0.8) * 7 * k * (1 - this.scopeK);
      cam.updateProjectionMatrix();
    } else if (cam.fov !== fov0) { cam.fov = fov0; cam.updateProjectionMatrix(); }
    const f = this.deadMe ? 'grayscale(.7) contrast(1.12)' : k > 0.005 ? `saturate(${(1 + 0.9 * k).toFixed(2)}) hue-rotate(${(Math.sin(t * 0.4) * 45 * k).toFixed(0)}deg) contrast(${(1 + 0.08 * k).toFixed(2)})` : '';
    if (f !== this.tripSig) { this.tripSig = f; this.world.renderer.domElement.style.filter = f; }
    const tr = document.getElementById('trip');
    if (tr) tr.style.opacity = (k * 0.8).toFixed(2);
    this.ui.haze(k, t); // the ticket rail wobbles and blurs
    void dt;
  }

  // ------------------------------------------------------------ frame
  frame(dt: number, render = true) {
    dt = Math.max(0, Math.min(dt, 0.05)); // (a rAF timestamp can be older than the last performance.now())
    this.syncTruck();
    if (!this.ui.modal) this.move(dt);
    else { const me = this.S.players.find((p) => p.id === this.me)!; me.moving = 0; }
    this.acc += dt * (this.client ? 1 : Math.max(1, Math.min(8, this.S.admin?.speed ?? 1))); // admin play test: ×2 … ×8
    if ((this.ui.pauseOpen || this.ui.admin?.open || this.ui.cards.open) && !this.net) this.acc = 0; // solo: the pause menu stops the clock
    this.ui.adminBadge(!!(this.adminSnap || this.backup));
    while (this.acc >= STEP) {
      this.acc -= STEP;
      if (!this.client) { step(this.S, STEP); this.events(); }
    }
    this.netTick(dt);
    this.rockA += ((this.S.rock?.a ?? 0) - this.rockA) * Math.min(1, dt * 14);
    this.radioK += ((this.ui.radio.open ? 1 : 0) - this.radioK) * Math.min(1, dt * 5);
    if (this.radioK < 0.001) this.radioK = 0;
    this.outroLights(dt);
    this.podiumTick(dt);
    if (Math.abs(this.rockA) < 1e-4 && !this.S.rock) this.rockA = 0;
    if (!this.holdsRifle() || this.ui.modal) this.scoped = false;
    if (this.trigger && this.locked && !this.ui.modal && this.heldGun() === 'uzi') this.fire(); // full auto
    this.range.update(this.S, this.S.phase === 'staff' && !this.outro && !this.podiumOn, dt);
    const dead = this.deadMe;
    if (dead) this.camYaw += dt * 0.22; // dead: the camera drifts slowly round the body
    this.ui.dead(dead ? Math.max(1, Math.ceil(REVENGE.deadFor - (this.S.time - dead.t))) : 0);
    this.scopeK += ((this.scoped ? 1 : 0) - this.scopeK) * Math.min(1, dt * 14);
    if (this.scopeK < 0.002) this.scopeK = 0;
    this.recoilT = Math.max(0, this.recoilT - dt);
    this.camera();
    this.trip(dt);
    if (this.shakeT > 0) { // the sprinkler's hit
      this.shakeT -= dt;
      const k = this.shakeT * 0.16, c = this.world.camera.position;
      c.x += (Math.random() - 0.5) * k; c.y += (Math.random() - 0.5) * k; c.z += (Math.random() - 0.5) * k;
    }
    this.alarmT = Math.max(0, this.alarmT - dt); this.lockT -= dt;
    if (this.evictT > 0) { this.evictT -= dt; if (this.evictT <= 0) this.evict(); }
    else if (this.lockedOut() && this.truckZone(this.pos.x, this.pos.z)) this.evict(); // (joined / reloaded mid-penance, the staff meal started)
    this.pickFocus();
    this.ui.crosshair(this.locked && !this.ui.modal && this.scopeK < 0.5);
    this.ui.scope(this.scopeK);
    this.syncView(dt);
    this.sounds(dt);
    this.fx.update(dt);
    this.gfx.update(dt);
    this.world.update(this.S.hour, dt);
    this.ui.update(this.S, this.me);
    const inside = insideTruck(this.pos.x, this.pos.z);
    const me = this.S.players.find((p) => p.id === this.me)!;
    const sf = this.S.staff;
    if (this.S.phase === 'summary' && sf) creditMeal(sf.id, sf.coins[this.me] ?? 0);
    const R = this.S.result;
    if (this.S.phase === 'summary' && R && !this.recorded.has(R.id)) { this.recorded.add(R.id); this.opts.record?.(R); }
    this.saveT += dt;
    if (this.saveT > 5) { this.saveT = 0; this.persist(); }
    if (this.lonePush(dt)) this.ui.toast(HE.staff.rockFew, 'info');
    if ((this.trashT += dt) > 0.5) { this.trashT = 0; flushTrash(this.world.scene); } // free what left the scene
    if (render) {
      this.autoGfx();
      this.renderTv(dt);
      const undo = this.rockOn();
      this.world.renderer.render(this.world.scene, this.world.camera);
      undo();
    }
  }

  /** Auto graphics: a smoothed frame time over ~26 ms (under ~38 fps) for a while → one level down (never back up by
   *  itself, so it can't flicker); paused / hidden / hitches (shader compiles, tab switches) don't count. */
  private autoGfx() {
    const now = performance.now(), d = now - this.gfxLast;
    this.gfxLast = now;
    if (this.gfxPref !== 'auto' || document.hidden || d > 250 || this.ui.pauseOpen) return;
    this.gfxFt += (d - this.gfxFt) * 0.03;
    this.gfxCool -= d / 1000;
    if (this.gfxCool <= 0 && this.gfxFt > 26 && this.gfxQ < 3) {
      this.world.setQuality(++this.gfxQ);
      this.gfxCool = 6; this.gfxFt = 18;
    }
  }

  /** One-shot recordings for the kitchen's fx events. */
  private fxSound(f: Extract<SimEvent, { e: 'fx' }>['fx'], id?: string, pid?: string) {
    const lo = id?.[0] === 'L' ? this.S.loose?.find((l) => `L${l.id}` === id) : undefined;
    const at = lo ? new THREE.Vector3(lo.x, FLOOR + lo.y, lo.z) : id ? this.truck.anchor(id).clone() : pid && pid !== this.me ? this.chars.get(pid)?.root.position.clone() ?? null : null;
    switch (f) {
      case 'sizzle': if (id?.startsWith('grill')) sfx.play('sizzle', at, 0.9); break;
      case 'flip': sfx.play('thump', at, 0.45, 0, 1.3); sfx.play('sizzle', at, 0.7, 0.05); break;
      case 'fry': sfx.play('basket', at, 0.7); sfx.play('fryin', at, 0.9, 0.12); break;
      case 'ding': sfx.play('ding', at, 0.9); if (id === 'sign') sfx.play('shutter', this.truck.shutter.getWorldPosition(new THREE.Vector3()), 1, 0.15); break;
      case 'cash': sfx.play('cash', at, 0.9); break;
      case 'print': sfx.play('print', at, 0.9); break;
      case 'pour': if (id === 'coffee') sfx.play('espresso', at, 0.9); else if (id) sfx.play('glug', at, 0.6); else sfx.play('splash', at, 0.35); break;
      case 'box': case 'trash': sfx.play('thump', at, 0.8, 0, f === 'box' ? 0.9 : 1.1); break;
      case 'wrap': sfx.play('paper', at, 0.9, 0, 1.1); break;
      case 'door': sfx.play('door', at, 0.3, 0, 1.5); break; // a door under the counter
      case 'sheet': sfx.play('paper', at, 0.45, 0, 1.45); break; // a sheet of wrapping paper laid down / pulled off the pack
      case 'squirt': sfx.play('splat2', at, 0.3, 0, 1.7); break; // a squeeze of a sauce bottle
      case 'burn': sfx.play('burn', at, 0.9); break;
      case 'fire': sfx.play('ignite', at, 1); break;
      case 'fireOut': sfx.play('extinguish', at, 1); break;
      case 'levelup': sfx.play('fanfare', null, 0.6); break;
    }
  }
  /** Where chef pid is (head height h above their feet), for a sound; null = the camera (unknown chef). */
  private playerAt(pid: string, h: number): THREE.Vector3 | null {
    if (pid === this.me) return this.pos.clone().setY(this.pos.y + h);
    const ch = this.chars.get(pid);
    return ch ? ch.root.position.clone().setY(ch.root.position.y + h) : null;
  }
  /** Something thrown landed / hit: a squelch for food, a pop for a balloon, a thud for junk. */
  private throwSound(what: string, at: THREE.Vector3) {
    if (what === 'balloon') sfx.play('splash', at, 0.8, 0, 1.2);
    else if (what === 'tomato' || what === 'egg' || what === 'burger') sfx.play(pick(SPLATS), at, 0.9, 0, what === 'egg' ? 1.2 : 1);
    else sfx.play('thump', at, 0.8, 0, 1.15);
  }
  /** A gull's cry (one of five recordings, pitch varied). */
  private gullCall(at: THREE.Vector3, vol: number) {
    sfx.play((['gull1', 'gull2', 'gull3', 'gull4', 'gull5'] as const)[Math.floor(Math.random() * 5)], at, vol);
  }
  private gullT = 6;
  private trashT = 0;
  private stepAcc = new Map<string, { x: number; z: number; d: number; i: number }>();
  /** Footsteps: every chef (and customers close by) by the distance they walked, on the floor under their feet:
   *  the kitchen's lino, the caravan's wood, the promenade's tiles, the beach's sand. */
  private footsteps() {
    const S = this.S, me = this.pos, seen = new Set<string>();
    const walk = (id: string, x: number, z: number, y: number, vol: number, run: boolean) => {
      seen.add(id);
      let a = this.stepAcc.get(id);
      if (!a) { this.stepAcc.set(id, (a = { x, z, d: 0, i: 0 })); return; }
      const d = Math.hypot(x - a.x, z - a.z);
      a.x = x; a.z = z;
      if (d > 1.5) { a.d = 0; return; } // a teleport / respawn
      a.d += d;
      const stride = run ? 0.85 : 0.62;
      if (a.d < stride) return;
      a.d = 0; a.i = (a.i + 1 + Math.floor(Math.random() * 2)) % 4;
      const surf = insideTruck(x, z) ? 'lino' : inCaravan(x, z) ? 'wood' : inShed(x, z) || inRestroom(x, z) ? 'tile' : z > 17 ? 'sand' : 'tile';
      sfx.play(`step_${surf}${a.i + 1}` as SfxName, new THREE.Vector3(x, y, z), vol * (run ? 1.15 : 0.85));
    };
    for (const p of S.players) {
      if (p.dead || p.sit != null || p.meal) continue;
      const mine = p.id === this.me, x = mine ? me.x : p.x, z = mine ? me.z : p.z;
      if (!mine && Math.hypot(x - me.x, z - me.z) > 14) continue;
      walk(p.id, x, z, insideTruck(x, z) ? FLOOR : 0, mine ? 0.45 : 0.6, p.moving === 2);
    }
    for (const c of S.customers) {
      if (Math.hypot(c.x - me.x, c.z - me.z) > 7) continue;
      walk(`c${c.id}`, c.x, c.z, 0, 0.3, c.phase === 'angry' || c.phase === 'leave');
    }
    for (const id of this.stepAcc.keys()) if (!seen.has(id)) this.stepAcc.delete(id);
  }
  /** The looping sounds: the sea (muffled indoors), the grill by how much meat is on it (louder on fire), the fryers
   *  while something cooks; now and then a gull over the water. */
  private sounds(dt: number) {
    const S = this.S, x = this.pos.x, z = this.pos.z;
    const indoors = insideTruck(x, z) || inShed(x, z) || inRestroom(x, z) || inCaravan(x, z);
    sfx.hum('sea', 'sea', indoors ? 0.22 : 0.55);
    const meat = S.grill.filter((g) => g.item).length;
    if (meat || S.fire.on) sfx.hum('grill', 'grill', Math.min(1.1, 0.35 + meat * 0.14 + (S.fire.on ? 0.4 : 0)), this.truck.anchor('grill1'));
    S.baskets.forEach((b, i) => { if (b.state === 'cooking') sfx.hum(`fry${i}`, 'fryer', 0.55, this.truck.anchor(`fryer${i}`)); });
    if (S.ffryer?.state === 'cooking') sfx.hum('ffry', 'fryer', 0.6, this.truck.anchor('ffryer'));
    if (S.spit?.meat && stationOn(S, STATION_BY_ID.spit)) sfx.hum('spit', 'grill', 0.3, this.truck.anchor('spit'));
    if (S.fire.on) sfx.hum('fire', 'fire', 1.0, this.truck.anchor('grill1'));
    // people on the promenade: a crowd murmur that grows with the customers around, muffled indoors
    const crowd = S.customers.filter((c) => !c.wc).length;
    if (crowd) sfx.hum('crowd', 'crowd', Math.min(0.55, 0.12 + crowd * 0.045) * (indoors ? 0.45 : 1));
    this.footsteps();
    sfx.tick();
    if ((this.gullT -= dt) <= 0) {
      this.gullT = 9 + Math.random() * 18;
      const h = S.hour;
      if (h > 5.5 && h < 21) { // a gull somewhere over the sea
        const at = new THREE.Vector3(x + (Math.random() - 0.5) * 40, 6 + Math.random() * 8, z + 18 + Math.random() * 25);
        if (Math.random() < 0.25) sfx.play('flock', at, 0.6); else this.gullCall(at, 0.7);
      }
    }
  }

  /** The crew caravan: shown once bought, its roof hidden while you're inside in third person, the coffee machine,
   *  the clock, the radio (real songs from data/radio.ts; none yet = silent). */
  private syncCaravan(tt: number) {
    const S = this.S, V = this.caravan, on = S.save.upgrades.includes(CREW_UP);
    V.group.visible = on;
    const cf = S.coffee, brewing = !!cf && S.time - cf.t < CREW.brew;
    if (on) {
      const inside = inCaravan(this.pos.x, this.pos.z) && this.dist > 0.5;
      for (const r of V.roofs) r.visible = !inside;
      V.update(tt, S.hour, !cf ? 0 : brewing ? 1 : 2, !!this.radioKey);
      if (cf) this.gauges.ring('coffee', this.truck.anchor('coffee').clone().add(new THREE.Vector3(0, 0.25, 0)), Math.min(1, (S.time - cf.t) / CREW.brew), brewing ? 'cook' : 'fill', brewing ? 'clock' : 'check', 0.12);
    }
    this.syncRadio(on);
  }

  /** The caravan's radio: the station everyone hears (S.radio) plays what onAir says for the shared clock, so a song
   *  starts part-way in when you tune in; louder inside the caravan; a burst of static on a new station. This device's
   *  own station plays the user's songs one after another. */
  private syncRadio(on: boolean) {
    const S = this.S, rd = S.radio, N = RADIO.length;
    const live = on && !!rd?.on && N > 0;
    if (this.radioMine) {
      if (!this.mySongs?.length) this.radioMine = false;
      else if (rd?.on) { if (this.radioMineSt < 0) this.radioMineSt = rd.st; else if (rd.st !== this.radioMineSt) this.radioMine = false; }
      else if (performance.now() - this.radioMineAt > 2000) this.radioMine = false; // turned off
    }
    const mine = live && this.radioMine;
    const st = mine ? MY_STATION : live ? RADIO[rd!.st % N] : null;
    const air = live && !mine ? onAir(st!, S.time) : null;
    const key = mine ? 'mine' : air ? `${rd!.st % N}:${air.k}:${air.lap}` : '';
    if (key !== this.radioKey) {
      const tuned = key.split(':')[0] !== this.radioKey.split(':')[0];
      this.radioKey = key;
      this.radioEl?.pause(); this.radioEl = null;
      if (mine) this.playMine();
      else if (air) this.radioPlay(`./assets/audio/radio/${air.song.file}`, air.from);
      if (key && tuned) sfx.play('static', this.truck.anchor('radio'), 0.8); // turning the dial
    } else if (air && this.radioEl && this.radioEl.readyState > 0 && !this.radioEl.paused && (S.admin?.speed ?? 1) <= 1 && Math.abs(this.radioEl.currentTime - air.from) > 4) {
      this.radioEl.currentTime = air.from; // drifted from the shared clock (a paused game, a slow tab): back in step
    }
    this.caravan.setDial(st ? st.fm : null, st?.color);
    if (this.radioEl) { const C = CARAVAN, d = Math.hypot(this.pos.x - (C.x0 + C.x1) / 2, this.pos.z - (C.z0 + C.z1) / 2); this.radioEl.volume = sfx.volume * this.radioVol * (inCaravan(this.pos.x, this.pos.z) ? 0.7 : Math.max(0, 0.35 - d * 0.03)); }
  }

  private radioPlay(url: string, from: number) {
    const a = new Audio(url);
    a.currentTime = from;
    a.play().catch(() => {}); this.radioEl = a;
  }
  /** The next of this device's own songs (its own station), then the one after it, round and round. */
  private playMine() {
    const l = this.mySongs!;
    this.myI = (this.myI + 1) % l.length;
    const a = new Audio(l[this.myI].url);
    a.onended = () => { if (this.radioEl === a) { this.radioEl = null; this.playMine(); } };
    a.play().catch(() => {}); this.radioEl = a;
  }

  /** Ctrl: let the mouse go (a free cursor: click menus, buttons, the HUD; WASD still walks, right-drag still turns)
   *  or take it back. Clicking the game takes it back too. */
  private toggleMouse() {
    if (this.locked) { this.freeMouse = true; document.exitPointerLock(); }
    else { this.freeMouse = false; this.ui.freeMouse(false); this.lockPointer(); }
  }

  /** The radio's panel (E at the radio): the camera moves in close, the faceplate comes up. */
  private openRadio() {
    if (!this.S.save.upgrades.includes(CREW_UP) || !RADIO.length) return;
    const dial = () => (this.mySongs?.length ? [...RADIO, MY_STATION] : RADIO);
    const send = (what: 'on' | 'off' | 'next' | 'prev' | 'tune', st?: number) => this.send({ a: 'radio', do: what, st });
    const cur = () => (this.radioMine && this.mySongs?.length ? RADIO.length : (this.S.radio?.st ?? 0) % RADIO.length);
    const tune = (i: number) => {
      if (i >= RADIO.length) { // this device's own station: the shared radio just has to be on
        this.radioMine = true; this.radioMineSt = this.S.radio?.on ? this.S.radio.st : -1; this.radioMineAt = performance.now();
        if (!this.S.radio?.on) send('on');
      } else { this.radioMine = false; send('tune', i); }
    };
    this.ui.radio.show({
      dial,
      info: () => {
        if (!this.S.save.upgrades.includes(CREW_UP)) return null;
        const rd = this.S.radio, on = !!rd?.on, idx = cur(), el = this.radioEl;
        if (on && this.radioMine && this.mySongs?.length) {
          const l = this.mySongs, i = Math.max(0, this.myI);
          return { on, idx, st: MY_STATION, song: l[i].name, next: l.length > 1 ? l[(i + 1) % l.length].name : null, t: el?.currentTime ?? 0, len: (el && isFinite(el.duration) ? el.duration : 0) || l[i].secs };
        }
        const st = RADIO[idx], air = on ? onAir(st, this.S.time) : null;
        const t = el && el.readyState > 0 ? el.currentTime : air?.from ?? 0;
        return { on, idx, st, song: air?.song.he ?? null, next: air && air.next !== air.song ? air.next.he : null, t, len: air?.song.secs ?? 0 };
      },
      power: () => { if (this.S.radio?.on) { this.radioMine = false; send('off'); } else send('on'); },
      step: (d) => { const n = dial().length; tune((cur() + d + n) % n); },
      tune,
      vol: (v) => { if (v !== undefined) { this.radioVol = v; localStorage.setItem('cft-radio-vol', String(v)); } return this.radioVol; },
    });
    document.exitPointerLock();
  }

  /** The caravan's TV (user s26): real security cameras (`CCTV`) rendered into a texture: all four in a 2×2 split
   *  (they take turns, one feed every `tvEvery` frames) or one full screen, with motion boxes around whatever moves;
   *  or the shift's numbers. Renders only near the caravan with the screen in view, small, without the shadow pass and
   *  with a short far plane, so it costs little. */
  private renderTv(dt: number) {
    const S = this.S, V = this.caravan, tv = V.tv, ch = V.group.visible ? S.tv ?? 0 : 0;
    // the cameras themselves (on the lamps / the truck): there with the caravan, moved when the layout changes
    this.cctv.group.visible = V.group.visible;
    const key = `${TRUCK.size}|${TRUCK.maxX}|${CREW_ON.on}`;
    if (V.group.visible && key !== this.cctvKey) { this.cctvKey = key; this.cctv.place(); }
    if (V.group.visible) this.cctv.update(S.time);
    const C = CARAVAN, near = Math.hypot(this.pos.x - (C.x0 + C.x1) / 2, this.pos.z - (C.z0 + C.z1) / 2) < CREW.tvNear;
    const scr = tv.screen.material as THREE.Material;
    if (!ch) { if (scr !== tv.off) tv.screen.material = tv.off; tv.overlay.visible = false; return; }
    const hh = Math.floor(S.hour % 24), mm = Math.floor((S.hour % 1) * 60), clock = `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
    if (ch === CREW.tvChannels) {
      const sig = `${clock}|${S.save.money}|${S.save.rep.toFixed(1)}|${S.customers.length}|${S.tickets.length}|${S.shift.served}`;
      if (sig !== this.tvSig) {
        this.tvSig = sig;
        const L = HE.crew.stats, open = S.phase === 'open' || S.phase === 'closing';
        drawTvStats(tv.statsTex, [[L.clock, clock], [L.money, String(S.save.money)], [L.rating, `${S.save.rep.toFixed(1)}/5`], [L.line, open ? String(S.customers.filter((c) => c.phase === 'queue' || c.phase === 'arrive').length) : L.closed], [L.tickets, String(S.tickets.length)], [L.served, String(S.shift.served)]], HE.crew.channels[ch]);
      }
      const m = tv.screen.userData.stats ??= new THREE.MeshBasicMaterial({ map: tv.statsTex });
      tv.screen.material = m; tv.overlay.visible = false;
      return;
    }
    const m = tv.screen.userData.cam ??= new THREE.MeshBasicMaterial({ map: this.tvRT.texture });
    tv.screen.material = m; tv.overlay.visible = true;
    if (!near) return;
    // is the screen in the picture at all?
    const cam = this.world.camera;
    this.tvFr.setFromProjectionMatrix(this.tvM.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    tv.screen.geometry.boundingSphere ?? tv.screen.geometry.computeBoundingSphere();
    this.tvSphere.copy(tv.screen.geometry.boundingSphere!).applyMatrix4(tv.screen.matrixWorld);
    if (!this.tvFr.intersectsSphere(this.tvSphere)) return;
    const quad = ch === 1, feeds = quad ? CCTV.map((_, i) => i) : [ch - 2];
    for (const i of feeds) aim(this.tvCams[i], CCTV[i]);
    if (this.tvFrame++ % CREW.tvEvery === 0) {
      const i = quad ? this.tvTurn++ % CCTV.length : feeds[0], rt = this.tvRT, f = feedRect(i, quad);
      const x = f.x * rt.width, w = f.w * rt.width, h = f.h * rt.height, y = rt.height - f.y * rt.height - h; // (GL: bottom-left origin)
      rt.viewport.set(x, y, w, h); rt.scissor.set(x, y, w, h); rt.scissorTest = true;
      const r = this.world.renderer, mine = this.chars.get(this.me), vis = mine?.root.visible;
      if (mine) mine.root.visible = true;
      const roofV = this.truck.roof.visible; if (CCTV[i].mount === 'ceiling') this.truck.roof.visible = true;
      r.shadowMap.autoUpdate = false; // the shadow maps from the last frame do: no extra shadow pass
      const sky = this.world.sky; sky.position.copy(this.tvCams[i].position); sky.scale.setScalar(CCTV[i].far * 0.8 / 300); // (inside the short far plane)
      r.setRenderTarget(rt); r.render(this.world.scene, this.tvCams[i]); r.setRenderTarget(null);
      sky.position.set(0, 0, 0); sky.scale.setScalar(1);
      r.shadowMap.autoUpdate = true;
      this.truck.roof.visible = roofV;
      if (mine && vis !== undefined) mine.root.visible = vis;
    }
    // motion detection: everything that moved lately, boxed in every feed that sees it (a few times a second)
    this.tvT += dt;
    if (this.tvT < 0.15) return;
    const span = this.tvT; this.tvT = 0;
    const now = S.time, things: { key: string; p: THREE.Vector3; h: number; w: number; tag: string; tone: Blip['tone'] }[] = [];
    for (const p of S.players) { const b = this.chars.get(p.id); if (b) things.push({ key: `p${p.id}`, p: b.root.position, h: p.dead ? 0.5 : 1.6, w: p.dead ? 1.5 : 0.8, tag: p.dead ? HE.crew.tag.down : p.name, tone: p.dead ? 'bad' : 'crew' }); }
    for (const c of S.customers) { const v = this.custs.get(c.id); if (v) things.push({ key: `c${c.id}`, p: v.ch.root.position, h: 1.6, w: 0.8, tag: c.gun ? HE.crew.tag.armed : c.wc ? HE.crew.tag.shitter : HE.crew.tag.cust, tone: c.gun ? 'bad' : 'cust' }); }
    for (const [id, g] of this.gullViews) things.push({ key: `g${id}`, p: g.root.position, h: 0.35, w: 0.9, tag: HE.crew.tag.gull, tone: 'gull' });
    const live = new Set<string>(), out = feeds.map((cam) => ({ cam, blips: [] as Blip[] }));
    for (const t of things) {
      live.add(t.key);
      const was = this.motion.get(t.key), p = t.p;
      if (!was) { this.motion.set(t.key, { x: p.x, y: p.y, z: p.z, t: -1e9 }); continue; }
      if (Math.hypot(p.x - was.x, p.y - was.y, p.z - was.z) / span > CREW.motionSpeed) was.t = now;
      was.x = p.x; was.y = p.y; was.z = p.z;
      if (now - was.t > CREW.motionHold) continue;
      for (const f of out) {
        if (!CCTV[f.cam].zone(p.x, p.z)) continue;
        const b = project(this.tvCams[f.cam], t.key[0] === 'g' ? p.clone().setY(p.y - 0.15) : p, t.h, t.w);
        if (b) f.blips.push({ ...b, tag: t.tag, tone: t.tone });
      }
    }
    for (const k of this.motion.keys()) if (!live.has(k)) this.motion.delete(k);
    drawFeeds(tv.overlayTex, out, quad, clock, Math.floor(performance.now() / 600) % 2 === 0);
  }

  /** Pushing alone for a while: a hint that it takes two. */
  private lonePush(dt: number) {
    const { n, s } = pushers(this.S), all = n.length + s.length;
    const mine = [...n, ...s].some((p) => p.id === this.me);
    if (!mine || all > 1 || rockMax(2) <= rockMax(1)) { this.fewT = 0; return false; }
    this.fewT += dt;
    if (this.fewT < 4) return false;
    this.fewT = -20;
    return true;
  }

  /** The truck rocking, for this render only: its body and everything in it (people, food, gauges, puffs) turn about
   *  its long axis; a camera inside rides along but rolls only part of the way, so the kitchen seems to tilt. */
  private rockOn(): () => void {
    const a = this.rockA;
    if (Math.abs(a) < 1e-4) return () => {};
    const T = TRUCK, piv = new THREE.Vector3(0, ROCK_PIVOT, 0);
    const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), a);
    const saved: [THREE.Object3D, THREE.Vector3, THREE.Quaternion][] = [];
    const turn = (o: THREE.Object3D) => {
      saved.push([o, o.position.clone(), o.quaternion.clone()]);
      o.position.sub(piv).applyQuaternion(q).add(piv);
      o.quaternion.premultiply(q);
    };
    const over = (p: THREE.Vector3) => p.y > 0.15 && p.x > T.minX - 0.2 && p.x < T.maxX + 2.6 && p.z > T.minZ - 0.2 && p.z < T.maxZ + 0.2;
    for (const o of this.truck.rockParts) turn(o);
    for (const o of this.world.scene.children) {
      if (o === this.truck.group || this.worldKids.has(o) || (o as THREE.Light).isLight || !o.visible) continue;
      if (over(o.position)) turn(o);
    }
    const cam = this.world.camera, inside = insideTruck(this.pos.x, this.pos.z);
    const c0 = cam.position.clone(), cq = cam.quaternion.clone();
    if (inside) {
      cam.position.sub(piv).applyQuaternion(q).add(piv);
      cam.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), a * ROCK.camRoll));
    }
    return () => {
      for (const [o, p, r] of saved) { o.position.copy(p); o.quaternion.copy(r); }
      cam.position.copy(c0); cam.quaternion.copy(cq);
    };
  }
  drawing = false;
  /** Staff-meal moments: the draw (who cooks), orders, trays, eating, the ending. */
  private staffEvent(e: Extract<SimEvent, { e: 'staff' }>) {
    const S = this.S, O = HE.staff, name = (pid?: string) => S.players.find((q) => q.id === pid)?.name ?? '';
    const mine = e.pid === this.me;
    switch (e.what) {
      case 'start': {
        const solo = S.players.filter((p) => !p.bot).length <= 1, cookMe = e.cook === this.me, bots = S.players.filter((p) => p.bot).length;
        this.drawing = !solo;
        this.ui.closeAll();
        this.ui.staff.draw(S.players.map((p) => p.name), name(e.cook), cookMe, solo, () => {
          this.drawing = false;
          this.ui.banner(solo ? O.title : cookMe ? O.cookMe : O.cookIs(name(e.cook)), solo ? (bots ? O.crewSub(bots) : O.soloSub) : cookMe ? O.cookSubMe : O.cookSub);
        });
        return;
      }
      case 'order': this.ui.toast(mine ? O.orderedMe : O.ordered(name(e.pid)), mine ? 'good' : 'info'); return;
      case 'served':
        if (mine) this.ui.banner(O.servedMe, '');
        else if (e.cook === this.me) this.ui.toast(O.served(name(e.pid)), 'good');
        return;
      case 'sit':
        if (e.pid) for (let k = 0; k < 4; k++) sfx.play('eat', this.playerAt(e.pid, 1.1), 0.6, 1.5 + k * 3.2 + Math.random());
        if (!mine) this.ui.toast(O.sat(name(e.pid)), 'info');
        return;
      case 'ate': if (e.pid) sfx.play('burp', this.playerAt(e.pid, 1.3), 0.9, 0.3); this.ui.toast(mine ? O.ateMe : O.ate(name(e.pid)), 'good'); return;
      case 'vote': if (!mine) this.ui.toast(O.vote(name(e.pid)), 'info'); return;
      case 'end':
        this.ui.closeAll();
        this.ui.banner(O.end2, O.endSub);
        this.ui.staff.awards(e.awards ?? [], (pid) => name(pid), this.me);
        return;
    }
  }

  /** Progress belongs to the truck's owner: solo player or host. */
  persist() { if (!this.client) this.opts.persist?.(diskSave(this.S), this.backup); }

  // ------------------------------------------------------------ admin
  adminSnap: string | null = null; // the whole state just before the first admin change of this session
  backup: Save | null = null; // the save from before the first admin change (also kept in the truck's save slot)
  adminDo(op: AdminOp) {
    if (!this.adminSnap && !this.backup) { this.adminSnap = adminSnapshot(this.S); this.backup = JSON.parse(JSON.stringify(this.S.save)); }
    const why = adminApply(this.S, op, spawnCustomer, this.me);
    if (why) this.ui.toast(why, 'info');
    this.events();
    this.persist();
  }
  adminRevert() {
    if (this.adminSnap) adminRestore(this.S, this.adminSnap);
    else if (this.backup) {
      // changed in an earlier session: back to that save, at the start of its day
      const players = this.S.players;
      this.S = newState(this.backup);
      this.S.players = players;
      if (this.opts.truckName) this.S.tname = this.opts.truckName.slice(0, 24);
      for (const p of players) p.held = null;
    }
    this.adminSnap = null; this.backup = null;
    delete this.S.admin;
    this.ui.toast(HE.admin.reverted, 'good');
    this.persist();
  }
}

/** Leaving the page by accident (Ctrl+W while walking with W, a stray back gesture) asks first; quitting on purpose
 *  (the pause menu, an error screen) calls allowLeave() before it navigates. */
let leaving = false;
export function allowLeave() { leaving = true; }
addEventListener('beforeunload', (e) => { if (!leaving && (window as unknown as { __game?: unknown }).__game) { e.preventDefault(); e.returnValue = ''; } });

/** Eases a view object toward a networked position (snapshots arrive 10× a second). */
function smooth(o: THREE.Object3D, x: number, y: number, z: number, yaw: number | null, dt: number) {
  const k = 1 - Math.exp(-dt * 14);
  o.position.x += (x - o.position.x) * k; o.position.y += (y - o.position.y) * k; o.position.z += (z - o.position.z) * k;
  if (yaw !== null) { let d = yaw - o.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d)); o.rotation.y += d * k; }
}

/** Is this object (and every parent) visible? Hidden walls must not stop the camera. */
function shown(o: THREE.Object3D | null): boolean {
  for (; o; o = o.parent) if (!o.visible) return false;
  return true;
}
