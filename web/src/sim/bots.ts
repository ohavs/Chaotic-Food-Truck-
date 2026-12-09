// Staff meal, stage 5: the NPC crew for a solo chef. 1-3 bean crew mates join the meal: they order at the kiosk,
// make trouble outside while they wait (tomatoes, the ball, the horn / bell, graffiti, rocking the truck, a joint,
// a dance), take their tray at the hatch, eat at a table. Pure rules over the State like the rest of the sim (the
// host runs them); a bot is a Player with a `bot` brain, so everything the crew does goes through act().
import { cleanLook, randomLook, seeded } from '../data/looks';
import { COLLIDERS, CUSTOMER_SPOTS as CS, FLOOR, GOALS, RANGE_AT, RANGE_GUNS, RANGE_TARGETS, STATION_BY_ID, TRUCK, insideTruck } from '../data/layout';
import { MENU, dishOpen } from '../data/menu';
import { BOTS, RANGE, STAFF, TUNING as T } from '../data/tuning';
import { gullBody } from './gulls';
import { HE } from '../data/strings';
import { act, addPlayer, aimShot, ballNear, flyShot, freeSeat, matchTicket, sprayHit } from './sim';
import type { Player, State, Throwable } from './types';

export type BotTask = 'order' | 'idle' | 'collect' | 'eat' | 'throw' | 'ball' | 'push' | 'horn' | 'bell' | 'spray' | 'joint' | 'dance' | 'range';
/** A bot's brain: what it is doing (do), for how long (t), and a few notes for that task. */
export interface Bot { do: BotTask; t: number; n?: number; at?: number; id?: string; x?: number; z?: number; g?: number }

const DANCES = ['groove', 'chicken', 'disco', 'twist', 'belly', 'party'];
const humans = (S: State) => S.players.filter((p) => !p.bot);
const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const pick = <X>(xs: X[]) => xs[Math.floor(Math.random() * xs.length)];

/** A solo chef's staff meal: a few bean crew mates turn up on the promenade. */
export function spawnBots(S: State) {
  const n = BOTS.count[0] + Math.floor(Math.random() * (BOTS.count[1] - BOTS.count[0] + 1));
  const taken = new Set(S.players.map((q) => q.name));
  const names = HE.bots.filter((x) => !taken.has(x)).sort(() => Math.random() - 0.5);
  for (let i = 0; i < n; i++) {
    const id = `b${i + 1}`, seed = Math.floor(Math.random() * 1e9);
    const at = { x: (TRUCK.hatch.x0 + TRUCK.hatch.x1) / 2 + (i - 1) * 2.2, z: TRUCK.maxZ + 7 + Math.random() };
    addPlayer(S, id, names[i % names.length], BOTS.colors[i % BOTS.colors.length], at, cleanLook(randomLook(seeded(seed), 0.6), i));
    const p = S.players.find((q) => q.id === id)!;
    p.yaw = Math.PI; p.ate = false; p.meal = null;
    p.bot = { do: 'order', t: -i * 2.5 }; // they come to the kiosk one after another
  }
}
/** The crew mates go home after the summary. */
export function dropBots(S: State) { S.players = S.players.filter((p) => !p.bot); }
export const humanCount = (S: State) => humans(S).length;

/** Walk towards (x, z) (pushed out of walls / counters / tables); true once there. */
function walk(S: State, p: Player, x: number, z: number, dt: number, run = false) {
  const dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz);
  if (d < 0.25) { p.moving = 0; return true; }
  const sp = (run ? T.run : T.walk) * BOTS.speed, step = Math.min(d, sp * dt);
  let nx = p.x + (dx / d) * step, nz = p.z + (dz / d) * step;
  const ups = S.save.upgrades, r = 0.27;
  for (const b of COLLIDERS) {
    if ((b.needs && !ups.includes(b.needs)) || (b.without && ups.includes(b.without))) continue;
    const cx = Math.max(b.x0, Math.min(b.x1, nx)), cz = Math.max(b.z0, Math.min(b.z1, nz)), ex = nx - cx, ez = nz - cz, e = Math.hypot(ex, ez);
    if (e < r && e > 1e-6) {
      nx = cx + (ex / e) * r; nz = cz + (ez / e) * r;
      // slide along it: a little sideways nudge so it doesn't stick on a corner
      nx += (-ez / e) * step * 0.5; nz += (ex / e) * step * 0.5;
    }
  }
  if (insideTruck(nx, nz)) { p.moving = 0; return true; } // never into the truck
  p.x = nx; p.z = nz;
  const yaw = Math.atan2(dx, dz);
  let dy = yaw - p.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
  p.yaw += dy * Math.min(1, dt * 10);
  p.moving = run ? 2 : 1;
  return false;
}
/** In front of a station (on the promenade side), where a bot can use it. */
function spotOf(id: string, out = 0.45) {
  const st = STATION_BY_ID[id];
  if (!st) return null;
  const s = st.z > TRUCK.maxZ ? 1 : st.z < TRUCK.minZ ? -1 : 1;
  return { x: st.x, z: st.z + s * out };
}
const face = (p: Player, x: number, z: number) => { p.yaw = Math.atan2(x - p.x, z - p.z); };

/** The aim (camera direction) that lands a throw nearest to (tx, ty, tz): a few lofts tried through the real arc. */
function aimAt(p: Player, what: Throwable, tx: number, ty: number, tz: number) {
  const hx = tx - p.x, hz = tz - p.z, l = Math.hypot(hx, hz) || 1, err = BOTS.aimError;
  const dx = hx / l + (Math.random() - 0.5) * err, dz = hz / l + (Math.random() - 0.5) * err;
  let best: { dx: number; dy: number; dz: number; d: number } | null = null;
  for (let dy = -0.35; dy <= 0.75; dy += 0.1) {
    const sh = aimShot(p, what, dx, dy, dz, 0, -1);
    if (!sh) continue;
    const e = flyShot(sh, 0, 3, []);
    if (!e) continue;
    const d = Math.hypot(e.x - tx, e.y - ty, e.z - tz);
    if (!best || d < best.d) best = { dx, dy, dz, d };
  }
  return best;
}

/** What to do next (weighted), given what's going on. */
function nextTask(S: State, p: Player): BotTask {
  const b = S.ball, ballOk = !!b && !b.inside && b.goal === undefined && b.z > TRUCK.maxZ + 0.6;
  const w: [BotTask, number][] = [['throw', 3], ['ball', ballOk ? 2.2 : 0], ['push', 1.6], ['horn', 0.8], ['bell', 0.8], ['spray', 1.4], ['joint', p.high ? 0 : 0.6], ['dance', 1], ['range', p.gunBan ? 0 : 2]];
  let r = Math.random() * w.reduce((a, [, k]) => a + k, 0);
  for (const [t, k] of w) { if ((r -= k) <= 0) return t; }
  return 'dance';
}
function setTask(p: Player, t: BotTask) { p.bot = { do: t, t: 0 }; }

/** The bots think and move (called every sim step during the meal, only while there are bots). */
export function stepBots(S: State, dt: number) {
  const sf = S.staff;
  if (!sf) return;
  for (const p of S.players) {
    const B = p.bot;
    if (!B) continue;
    B.t += dt;
    if (sf.sub !== 'cook' || p.meal) { p.moving = 0; continue; } // the ending / eating: the sim has them
    if (p.slip !== undefined && S.time - p.slip < STAFF.slipFor) continue;
    // the tray first: our order is ready on the pass → go and wait at the hatch; tray in hand → a table
    const tk = S.tickets.find((t) => t.staff === p.id && t.status === 'open');
    if (p.held?.t === 'tray' && B.do !== 'eat') { stopHolding(S, p); setTask(p, 'eat'); }
    else if (tk && B.do !== 'collect' && B.do !== 'order' && matchTicket(S, tk)) { stopHolding(S, p); p.held = null; setTask(p, 'collect'); }
    if (B.t > BOTS.giveUp && B.do !== 'collect' && B.do !== 'eat' && B.do !== 'order') { stopHolding(S, p); p.held = p.held?.t === 'tray' ? p.held : null; setTask(p, 'idle'); }
    think(S, p, p.bot!, dt);
  }
}
function stopHolding(S: State, p: Player) { if (p.hold) act(S, p.id, { a: 'holdEnd' }); if (p.emote) act(S, p.id, { a: 'emote', id: null }); }

function think(S: State, p: Player, B: Bot, dt: number) {
  switch (B.do) {
    case 'order': {
      if (B.t < 0) return;
      const at = spotOf('kiosk', 0.4)!;
      if (!walk(S, p, at.x + (p.id === 'b2' ? 0.7 : p.id === 'b3' ? -0.7 : 0), at.z, dt)) return;
      face(p, STATION_BY_ID.kiosk.x, STATION_BY_ID.kiosk.z);
      if (B.t < 2.5 + (B.at ??= rnd(0, 2))) return; // reading the menu
      act(S, p.id, { a: 'staffOrder', items: botOrder(S) });
      setTask(p, 'idle');
      return;
    }
    case 'idle': {
      if (p.ate === false && !S.tickets.some((t) => t.staff === p.id) && !p.held) { setTask(p, 'order'); return; }
      if (B.t > (B.at ??= rnd(0.3, 1.5))) setTask(p, nextTask(S, p));
      p.moving = 0;
      return;
    }
    case 'collect': {
      const tk = S.tickets.find((t) => t.staff === p.id && t.status === 'open');
      if (!tk) { setTask(p, p.held?.t === 'tray' ? 'eat' : 'idle'); return; }
      const h = TRUCK.hatch, x = (B.x ??= rnd(h.x0 + 0.4, h.x1 - 0.4));
      if (walk(S, p, x, TRUCK.maxZ + 0.85, dt, true)) face(p, x, TRUCK.maxZ);
      if (!matchTicket(S, tk) && B.t > 6) setTask(p, 'idle'); // it went off the pass again
      return;
    }
    case 'eat': {
      if (p.held?.t !== 'tray') { setTask(p, 'idle'); return; }
      if (B.g === undefined) {
        const free = CS.tables.map((_, i) => i).filter((i) => freeSeat(S, i) >= 0);
        if (!free.length) return;
        B.g = pick(free);
      }
      const st = STATION_BY_ID[`table${B.g}`];
      if (!walk(S, p, st.x + 0.9, st.z + 0.2, dt)) return;
      if (freeSeat(S, B.g) < 0) { B.g = undefined; return; }
      act(S, p.id, { a: 'use', id: `table${B.g}` });
      return;
    }
    case 'throw': {
      const h = p.held;
      if (!h || h.t !== 'throw') {
        if ((B.n ?? 0) > 0) { setTask(p, 'idle'); return; } // out of things to throw
        const k = B.id ??= pick(['tomato', 'tomato', 'egg', 'junk']);
        const at = spotOf(`basket_${k}`, 0.5)!;
        if (!walk(S, p, at.x, at.z, dt)) return;
        act(S, p.id, { a: 'use', id: `basket_${k}` });
        B.n = 1;
        return;
      }
      // a throwing spot facing the hatch, then one every so often
      const hx = (TRUCK.hatch.x0 + TRUCK.hatch.x1) / 2;
      const x = (B.x ??= hx + rnd(-3, 3)), z = (B.z ??= TRUCK.maxZ + rnd(3, 6));
      if (!walk(S, p, x, z, dt)) return;
      if (S.time < (B.at ?? 0)) return;
      B.at = S.time + rnd(BOTS.throwGap[0], BOTS.throwGap[1]);
      const cook = S.players.find((q) => q.id === S.staff?.cook);
      const r = Math.random();
      let tx: number, ty: number, tz: number;
      if (r < 0.4 && cook && insideTruck(cook.x, cook.z)) { tx = cook.x; ty = FLOOR + 1.35; tz = cook.z; } // the cook
      else if (r < 0.75) { tx = hx + rnd(-1, 1); ty = FLOOR + TRUCK.hatch.y0 + 0.2; tz = TRUCK.maxZ - 0.6; } // in through the hatch
      else { tx = rnd(TRUCK.minX + 0.4, TRUCK.maxX - 0.2); ty = rnd(0.7, 2.6); tz = TRUCK.maxZ + TRUCK.wall; } // the truck
      const aim = aimAt(p, h.what, tx, ty, tz);
      if (aim) { face(p, tx, tz); act(S, p.id, { a: 'throw', dx: aim.dx, dy: aim.dy, dz: aim.dz }); }
      return;
    }
    case 'range': {
      // take a gun, stand at the table facing the beach, shoot at the targets (and the gulls when someone launches
      // a flock; sometimes they press the button themselves), then put the gun back
      const h = p.held;
      if (h?.t !== 'gun') {
        if ((B.n ?? 0) > 0 || h) { setTask(p, 'idle'); return; }
        const g = (B.id ??= pick([...RANGE_GUNS]));
        if (!walk(S, p, STATION_BY_ID[`gun_${g}`].x, RANGE_AT.z - RANGE_AT.d / 2 - 0.35, dt)) return;
        act(S, p.id, { a: 'use', id: `gun_${g}` });
        B.n = 1; B.g = Math.floor(rnd(6, 14)); // shots to fire
        if (Math.random() < 0.35) act(S, p.id, { a: 'use', id: 'launch', alt: true }); // armed: right click
        return;
      }
      const x = (B.x ??= RANGE_AT.x + rnd(-1.2, 1.4)), z = (B.z ??= RANGE_AT.z - RANGE_AT.d / 2 - rnd(0.3, 0.7));
      if (!walk(S, p, x, z, dt)) return;
      if ((B.n ?? 1) > (B.g ?? 8)) { // done: back to the table with it
        const st = STATION_BY_ID[`gun_${h.g}`];
        if (!walk(S, p, st.x, RANGE_AT.z - RANGE_AT.d / 2 - 0.35, dt)) return;
        act(S, p.id, { a: 'use', id: st.id, alt: true });
        setTask(p, 'idle');
        return;
      }
      if (S.time < (B.at ?? 0)) return;
      B.at = S.time + RANGE.guns[h.g].gap + rnd(0.15, h.g === 'uzi' ? 0.25 : 1.1);
      const flying = (S.gulls ?? []).filter((g) => g.skeet && g.ph === 'away' && S.time > g.t0);
      const tg = flying.length && Math.random() < 0.7 ? gullBody(pick(flying), S.time + 0.15) : (() => { const t = pick(RANGE_TARGETS); return { x: t.x, y: t.y, z: t.z }; })();
      const eye = { x: p.x, y: 1.55, z: p.z }, err = 0.04;
      const dx = tg.x - eye.x + rnd(-1, 1) * err * 10, dy = tg.y - eye.y + rnd(-1, 1) * err * 6, dz = tg.z - eye.z;
      face(p, tg.x, tg.z);
      act(S, p.id, { a: 'shoot', ox: eye.x, oy: eye.y, oz: eye.z, dx, dy, dz });
      B.n = (B.n ?? 1) + 1;
      return;
    }
    case 'ball': {
      const b = S.ball;
      if (!b || b.inside || b.goal !== undefined || b.z < TRUCK.maxZ + 0.6 || (B.n ?? 0) >= (B.at ??= Math.floor(rnd(2, 5)))) { setTask(p, 'idle'); return; }
      const g = GOALS[(B.g ??= Math.random() < 0.5 ? 0 : 1)], gx = g.x + g.dir * 0.4, gz = g.z + rnd(-0.6, 0.6);
      const l = Math.hypot(gx - b.x, gz - b.z) || 1, ux = (gx - b.x) / l, uz = (gz - b.z) / l;
      // run round behind the ball, then kick it towards the goal
      if (ballNear(S, p) && (p.x - b.x) * ux + (p.z - b.z) * uz < 0) {
        act(S, p.id, { a: 'kick', dx: ux + rnd(-0.12, 0.12), dy: l > 8 ? 0.15 : -0.1, dz: uz + rnd(-0.12, 0.12) });
        B.n = (B.n ?? 0) + 1;
        return;
      }
      walk(S, p, b.x - ux * 0.55, b.z - uz * 0.55, dt, true);
      return;
    }
    case 'push': {
      const id = (B.id ??= pick(['push_s0', 'push_s1']));
      if (!p.hold) {
        const at = spotOf(id, 0.35)!;
        if (!walk(S, p, at.x, at.z, dt)) return;
        act(S, p.id, { a: 'holdStart', id });
        B.at = S.time + rnd(BOTS.pushFor[0], BOTS.pushFor[1]);
        // the others come and help (one alone hardly moves it)
        for (const q of S.players) if (q.bot && q !== p && q.bot.do === 'idle' && !q.held && Math.random() < BOTS.helpPush) { setTask(q, 'push'); q.bot!.id = id === 'push_s0' ? 'push_s1' : 'push_s0'; }
        return;
      }
      p.moving = 0;
      if (S.time > (B.at ?? 0)) { act(S, p.id, { a: 'holdEnd' }); setTask(p, 'idle'); }
      return;
    }
    case 'horn': case 'bell': {
      const at = spotOf(B.do, 0.3)!;
      if (!walk(S, p, at.x, at.z, dt)) return;
      if (S.time < (B.at ?? 0)) return;
      act(S, p.id, { a: 'use', id: B.do });
      B.at = S.time + rnd(0.35, 0.9);
      if ((B.n = (B.n ?? 0) + 1) >= (B.g ??= Math.floor(rnd(3, 7)))) setTask(p, 'idle');
      return;
    }
    case 'spray': {
      const h = p.held;
      if (!h || h.t !== 'spray') {
        if ((B.n ?? 0) > 0) { setTask(p, 'idle'); return; }
        const at = spotOf('basket_spray', 0.5)!;
        if (!walk(S, p, at.x, at.z, dt)) return;
        act(S, p.id, { a: 'use', id: 'basket_spray' });
        B.n = 1;
        return;
      }
      const x = (B.x ??= rnd(TRUCK.minX + 0.6, TRUCK.maxX + 1.6)), z = TRUCK.maxZ + 1.5;
      if (!walk(S, p, x, z, dt)) return;
      if (S.time < (B.at ?? 0)) return;
      B.at = S.time + rnd(0.8, 1.6);
      const tx = x + rnd(-1, 1), ty = rnd(0.8, 2.4), tz = TRUCK.maxZ + TRUCK.wall;
      const dx = tx - p.x, dy = ty - 1.55, dz = tz - p.z;
      if (sprayHit(p, dx, dy, dz)) { face(p, tx, tz); act(S, p.id, { a: 'spray', dx, dy, dz }); }
      else B.x = undefined; // try another spot
      if (B.t > 12) { p.held = null; setTask(p, 'idle'); }
      return;
    }
    case 'joint': {
      if (p.emote?.id === 'joint') { p.moving = 0; return; }
      if ((B.n ?? 0) > 0) { setTask(p, 'idle'); return; }
      if (!(p.joints ?? 0)) {
        const at = spotOf('basket_joint', 0.5)!;
        if (!walk(S, p, at.x, at.z, dt)) return;
        act(S, p.id, { a: 'use', id: 'basket_joint' });
        return;
      }
      act(S, p.id, { a: 'emote', id: 'joint' });
      B.n = 1;
      return;
    }
    case 'dance': {
      if (!p.emote) {
        if ((B.n ?? 0) > 0) { setTask(p, 'idle'); return; }
        act(S, p.id, { a: 'emote', id: pick(DANCES) });
        B.n = 1; B.at = S.time + rnd(4, 8);
        return;
      }
      p.moving = 0;
      if (S.time > (B.at ?? 0)) { act(S, p.id, { a: 'emote', id: null }); setTask(p, 'idle'); }
      return;
    }
  }
}

/** A crew order: 1-3 things off the menu (at most 2 burgers / pitas). */
function botOrder(S: State): string[] {
  const menu = MENU.filter((m) => dishOpen(m, S.save.level, S.save.upgrades)), mains = menu.filter((m) => m.kind === 'burger' || m.kind === 'pita'), sides = menu.filter((m) => !(m.kind === 'burger' || m.kind === 'pita'));
  const out = [pick(mains.length ? mains : menu).id];
  let nMains = mains.length ? 1 : 0;
  const n = Math.floor(Math.random() * STAFF.maxItems);
  for (let i = 0; i < n; i++) {
    const main = Math.random() < 0.3 && nMains < STAFF.maxMains && mains.length;
    const m = main ? pick(mains) : sides.length ? pick(sides) : null;
    if (!m) continue;
    if (main) nMains++;
    out.push(m.id);
  }
  return out.slice(0, STAFF.maxItems);
}
