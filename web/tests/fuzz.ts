// Soak / fuzz test: 4 chefs pressing random buttons at random stations for many shifts at the top level with every
// upgrade, through the staff meal and the summary. Fails on an exception, a non-finite position, or something that
// keeps growing (loose items, spills, tickets…). Run: npx tsx tests/fuzz.ts [days]
import { act, addPlayer, newSave, newState, step } from '../src/sim/sim';
import { STATIONS, STATION_BY_ID } from '../src/data/layout';
import { SUPPLY_KEYS, UPGRADES } from '../src/data/menu';
import { EMOTES } from '../src/data/emotes';
import type { State } from '../src/sim/types';

const DAYS = +(process.argv[2] ?? 3);
let seed = 12345;
Math.random = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const R = Math.random, pick = <X>(a: readonly X[]) => a[Math.floor(R() * a.length)];

const sv = newSave();
sv.level = 20; sv.money = 1e6; sv.upgrades = UPGRADES.map((u) => u.id);
for (const k of SUPPLY_KEYS) sv.stock[k] = 30;
const S: State = newState(sv);
const pids = ['p1', 'p2', 'p3', 'p4'];
pids.forEach((id, i) => addPlayer(S, id, `שף ${i}`, 0xff0000, { x: 0, z: 0 }));
S.size = 'L';
const ids = STATIONS.map((s) => s.id);
const max: Record<string, number> = {};
const track = (k: string, n: number) => { max[k] = Math.max(max[k] ?? 0, n); };
let t = 0, days = 0, maxJson = 0, steps = 0;
const phases: Record<string, number> = {};
const t0 = Date.now();
try {
  while (days < DAYS) {
    for (const pid of pids) {
      const p = S.players.find((q) => q.id === pid)!;
      if (R() < 0.15) { // walk to a random station and use it
        const st = STATION_BY_ID[pick(ids)];
        p.x = st.x + (R() - 0.5) * 0.3; p.z = st.z + (st.z > 0 ? -0.3 : 0.3) * (st.inside === false ? -1 : 1);
        act(S, pid, { a: 'use', id: st.id, alt: R() < 0.3 });
      } else if (R() < 0.01) act(S, pid, { a: 'place', x: p.x + (R() - 0.5), z: p.z + (R() - 0.5) });
      else if (R() < 0.005) act(S, pid, { a: 'emote', id: pick(EMOTES).id });
      else if (R() < 0.005) act(S, pid, { a: 'throw', dx: R() - 0.5, dy: 0.3, dz: R() - 0.5 });
      else if (R() < 0.004) act(S, pid, { a: 'shoot', ox: p.x, oy: 1.6, oz: p.z, dx: R() - 0.5, dy: R() * 0.2, dz: R() - 0.5 });
      else if (R() < 0.004) act(S, pid, { a: 'kick', dx: R() - 0.5, dy: 0.2, dz: R() - 0.5 });
      else if (R() < 0.003) act(S, pid, { a: 'spray', dx: R() - 0.5, dy: 0, dz: R() - 0.5 });
      else if (R() < 0.003) act(S, pid, { a: 'cart', items: { [pick(SUPPLY_KEYS)]: 1 + Math.floor(R() * 3) }, ups: R() < 0.2 ? [pick(UPGRADES).id] : undefined });
      else if (R() < 0.006) act(S, pid, { a: 'fix', slot: Math.floor(R() * 6), k: Math.floor(R() * 4), i: Math.floor(R() * 6) });
      else if (R() < 0.01) act(S, pid, { a: 'holdStart', id: pick(ids) });
      else if (R() < 0.01) act(S, pid, { a: 'holdEnd' });
      else if (R() < 0.003) { // junk from a broken / hostile client: the host must shrug it off
        const junk = [{ a: 'nope' }, { a: 'use', id: 'ghost' }, { a: 'use' }, { a: 'place', x: NaN, z: 1e9 }, { a: 'cart' }, { a: 'cart', items: { x: 1 } }, { a: 'cart', items: 'cheese' }, { a: 'cart', items: { cheese: NaN } }, { a: 'cart', items: { cheese: 1e9 } }, { a: 'cart', items: {}, ups: 'x' }, { a: 'cart', items: { cheese: 1 }, ups: [null] },
          { a: 'menu', id: 'zzz', on: 'yes' }, { a: 'shoot', ox: NaN }, { a: 'emote', id: 99 }, { a: 'look', look: null }, {}, null,
          { a: 'use', id: 'C999' }, { a: 'use', id: 'G-1' }, { a: 'throw', dx: Infinity, dy: 0, dz: 0 }, { a: 'kick' }, { a: 'spray', dx: 'a' }, { a: 'emote', id: 'constructor' }, { a: 'menu', id: '__proto__', on: true },
          { a: 'cart', items: {}, ups: ['toString'] }, { a: 'flavor', flavor: 'x' }, { a: 'shift', type: 'hasOwnProperty' }, { a: 'staffOrder', items: 'x' },
          { a: 'fix' }, { a: 'fix', slot: 0.5, k: 0, i: 0 }, { a: 'fix', slot: '0', k: 0, i: 0 }, { a: 'fix', slot: 0, k: -1, i: NaN }];
        act(S, pid, pick(junk) as never);
      }
      else if (S.phase === 'staff' && R() < 0.01) act(S, pid, { a: 'staffOrder', items: ['classic', 'fries'] });
      else if (S.phase === 'staff' && R() < 0.002) act(S, pid, { a: 'staffEnd' });
    }
    if (S.phase === 'prep' && R() < 0.02) act(S, 'p1', { a: 'use', id: 'sign' });
    if (S.phase === 'closing' && R() < 0.01) act(S, 'p1', { a: 'use', id: 'sign' });
    if (S.phase === 'summary') { act(S, 'p1', { a: 'nextDay' }); days++; for (const k of SUPPLY_KEYS) S.save.stock[k] = Math.max(S.save.stock[k], 20); console.log('day', days, 'served', S.save.totals.served, 'money', Math.round(S.save.money)); }
    step(S, 0.05); t += 0.05; steps++; phases[S.phase] = (phases[S.phase] ?? 0) + 1;
    for (const p of S.players) if (!Number.isFinite(p.x) || !Number.isFinite(p.z)) throw new Error(`player ${p.id} at NaN`);
    for (const c of S.customers) if (!Number.isFinite(c.x) || !Number.isFinite(c.z) || !Number.isFinite(c.patience)) throw new Error(`customer ${c.id} NaN (${c.phase})`);
    track('customers', S.customers.length); track('tickets', S.tickets.length); track('loose', S.loose.length); track('spills', S.spills.length);
    track('gulls', S.gulls?.length ?? 0); track('shots', S.shots?.length ?? 0); track('splats', S.splats?.length ?? 0); track('slips', S.slips?.length ?? 0);
    track('events', S.events.length); track('reviews', S.save.reviews?.length ?? 0); track('joints', S.joints?.length ?? 0); track('graffiti', S.graffiti?.length ?? 0);
    if (steps % 200 === 0) { const n = JSON.stringify(S).length; maxJson = Math.max(maxJson, n); }
    if (t > 3600 * 6) throw new Error(`stuck: phase ${S.phase} at hour ${S.hour.toFixed(2)}`);
    if (S.phase === 'prep') t = 0;
  }
} catch (e) {
  console.error('CRASH', e, '\nphase', S.phase, 'hour', S.hour);
  process.exit(1);
}
console.log('seconds per phase', JSON.stringify(Object.fromEntries(Object.entries(phases).map(([k, v]) => [k, Math.round(v * 0.05)]))));
console.log('max sizes', JSON.stringify(max));
if (max.loose > 60 || max.spills > 80 || max.tickets > 60 || max.events > 200) { console.error('something keeps growing'); process.exit(1); }
console.log('max snapshot bytes', maxJson, 'sim speed', Math.round(steps * 0.05 / ((Date.now() - t0) / 1000)), 'x realtime');
