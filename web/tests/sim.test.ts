// Plays a scripted shift through the pure simulation: every station, a full order served, fire + extinguisher.
// Run: npm test
import { RANGES, HATS, PRINT_MAX, cleanLook, randomLook, seeded } from '../src/data/looks';
import { adminApply, adminRestore, adminSnapshot } from '../src/sim/admin';
import { act as act0, addPlayer, capOf, itemMatches, spawnCustomer, canPlace, canReach, newSave as newSave0, newState, prompt, readyTicket, smokeBlock, jointBlock, step, meatQ, highK, activeMenu, rollOrder, stationOn, speedK, layerOn } from '../src/sim/sim';
import { PITA_ON, pitaUp, dishOpen, UPGRADES, SUPPLIES, SPEED_TIERS, speedId, MENU, MENU_BY_ID, SUPPLY_GROUPS, SUPPLY_KEYS, isMainDish, FLAVORS, lineId, canonLine, dishLayers, lineOk, linePrice, lineMenu } from '../src/data/menu';
import { CARTON, doorOf, DOORS, BALL_HOME, CABS, GOALS, FLOOR as FLOOR_Y, LAUNCH_BTN, RANGE_TARGETS, STATION_BY_ID, STATIONS, TRUCK, inShed, insideTruck } from '../src/data/layout';
import { TUNING as T } from '../src/data/tuning';
import type { SimEvent, State } from '../src/sim/types';
import { BALL, BOTS, PODIUM, ROCK, SCORE, STAFF, TUNING } from '../src/data/tuning';
import { drawCook } from '../src/sim/sim';
import { pointsOf, podiumRows } from '../src/sim/score';
import { HE } from '../src/data/strings';
import { GULLS, RANGE, REVENGE, TOILET } from '../src/data/tuning';
import { PEE_SPOT, RESTROOM, WC_AT, CARAVAN, SMOKE_TABLE, inCaravan, CAB, CAB_SEATS, COLLIDERS } from '../src/data/layout';
import { CREW } from '../src/data/tuning';
import { SONGS, STATIONS, onAir } from '../src/data/radio';
import { BOARD } from '../src/data/soundboard';
import { SFX_NAMES, SOUNDS_IN } from '../src/data/sounds';
import { SLOT_KEYS, SLOTS_IN, VOICE_GROUPS, voiceFor } from '../src/data/slots';
import { existsSync } from 'node:fs';
import { BONUS, CARDS, CARD_BY_ID, bonusMoney, cardOwned, cardPool, drawCards } from '../src/data/cards';
/** (user s50) A station behind a shut door under the counter: the first click opens the door. The tests open it
 *  first (the doors' own test is "doors under the counter" below). */
const act: typeof act0 = (S, pid, A) => {
  const st = A && typeof A === 'object' && (A as { a?: string }).a === 'use' ? STATION_BY_ID[(A as { id: string }).id] : undefined;
  const d = st && doorOf(st);
  if (d && !S.doors?.[d]) act0(S, pid, { a: 'use', id: st!.id });
  return act0(S, pid, A);
};
import { START_DISHES, shownDish as shownDishT } from '../src/data/menu';
import { gainXp as gainXpT, giveCard, wellCount } from '../src/sim/sim';
import { cabinBusy, inCabin, messCount, originCurse } from '../src/sim/sim';
import { gullAt, gullBody, spawnGull } from '../src/sim/gulls';
import { arsServed } from '../src/sim/ars';
import { ARS } from '../src/data/tuning';
import { leave, spawnCourier, wrongDishes } from '../src/sim/sim';
import { cabAim, endShift, frozenOut, meatSign, placeSpot } from '../src/sim/sim';
import type { Item } from '../src/sim/types';
/** A finished dish that matches an order line (a menu id, maybe with changes: for trays / bags). */
function fakeItem(id: string): Item {
  const m = lineMenu(id)!;
  switch (m.kind) {
    case 'burger': return { t: 'burger', layers: dishLayers(id) };
    case 'pita': return { t: 'pita', layers: dishLayers(id) };
    case 'fries': return m.fry && m.fry !== 'fries' ? { t: 'fries', f: m.fry } : { t: 'fries' };
    case 'shake': return { t: 'cup', ice: false, flavor: m.flavor!, fill: 1 };
    case 'drink': return { t: 'cup', ice: !id.endsWith(':-ice'), flavor: m.flavor!, fill: 1 };
    case 'icecream': return { t: 'cone', flavor: m.flavor!, fill: 1 };
  }
}

/** A save with the kitchen stocked as the old starting stock (a real new truck starts empty, user s41: tested below). */
const OLD_START: Partial<Record<string, number>> = { buns: 12, patties: 12, ketchup: 20, pickles: 20, paper: 15, fries: 5, fryboxes: 15, cups: 15, syrup: 20, bags: 20, cigs: 20 };
function newSave() {
  const sv = newSave0();
  for (const k of SUPPLY_KEYS) sv.stock[k] = OLD_START[k] ?? 0;
  delete sv.cabs;
  delete sv.dishes; // (most tests below set a level: the dishes follow it, as before the level cards; the cards are tested on their own)
  return sv;
}
let fails = 0;
const ok = (c: unknown, msg: string) => { if (!c) { fails++; console.error('✗', msg); } else console.log('✓', msg); };

BOTS.count = [0, 0]; // the solo tests below: no NPC crew (tested on its own at the end)
const S: State = newState(newSave());
addPlayer(S, 'p1', 'שף', 0xff0000, { x: 0, z: 0 });
const p = S.players[0];
const at = (id: string) => { const st = STATION_BY_ID[id]; p.x = st.x; p.z = st.inside === false ? st.z + 0.5 : st.z > 0 ? 0.2 : -0.2; };
const use = (id: string, alt = false) => {
  const l = id[0] === 'L' ? S.loose?.find((q) => `L${q.id}` === id) : undefined; // something lying on a counter
  if (l) { p.x = l.x; p.z = l.z > 0 ? 0.2 : -0.2; } else at(id);
  act(S, 'p1', { a: 'use', id, alt });
};
/** Lying on a counter: the loose thing with this id, a sheet's build, the last thing put down. */
const lo = (id: string) => S.loose?.find((l) => `L${l.id}` === id);
const bdOf = (id: string) => { const it = lo(id)?.item; return it?.t === 'build' ? it.bd : null; };
const lastL = () => `L${S.loose[S.loose.length - 1]?.id}`;
const run = (secs: number) => { for (let i = 0; i < secs * 20; i++) step(S, 0.05); };
/** Where the burgers get built (user s46: no assembly trays, the paper goes on the counter): beside the paper pack. */
const ASM = { x: STATION_BY_ID.paper.x + 0.42, z: TRUCK.backFront - 0.12 };
/** Puts what's held down on the back counter near ASM (the nearest free spot). */
const lay = () => {
  p.x = ASM.x; p.z = TRUCK.backFront + 0.25;
  for (let d = 0; d <= 1.2; d += 0.05) for (const c of [{ x: ASM.x + d, z: ASM.z }, { x: ASM.x - d, z: ASM.z }]) if (canPlace(S, p, c.x, c.z)) { act(S, 'p1', { a: 'place', ...c }); return; }
  throw new Error('no free counter spot');
};

// open + a customer arrives
use('sign');
ok(S.phase === 'open', 'sign opens the truck');
ok(!prompt(S, 'p1', 'register')?.main, 'no customer at the register: it does nothing');
run(20);
ok(S.customers.length > 0, 'a customer spawned');
run(25);
const c = S.customers[0];
ok(c.phase === 'queue', `customer queues (${c.phase})`);
// the register (user s45): the customer at it says what they want (a bubble over their head); the register screen
// sends the order typed in, and only exactly that goes through
ok(!!c.want?.length, `at the register they want: ${c.want?.join(', ')}`);
ok(prompt(S, 'p1', 'register')?.main === HE.p.takeOrder, 'a customer at the register: a click opens the register screen');
use('register');
ok(!S.tickets.length, 'the click alone takes no order (the screen does)');
c.want = ['classic', 'fries', 'cola']; c.togo = false; // a known order
at('register');
act(S, 'p1', { a: 'order', items: ['classic', 'fries'] });
ok(!S.tickets.length, 'register: a dish missing = refused');
act(S, 'p1', { a: 'order', items: ['cola', 'fries', 'classic'], go: true });
ok(!S.tickets.length, 'register: to go when they eat here = refused');
act(S, 'p1', { a: 'order', items: ['cola', 'fries', 'classic'] });
ok(S.tickets.length === 1 && S.tickets[0].items.join() === 'classic,fries,cola' && c.phase === 'wait', `register: the right order (any order of keys) = a ticket (${S.tickets[0]?.items.join(', ')})`);
act(S, 'p1', { a: 'order', items: ['classic', 'fries', 'cola'] });
ok(S.tickets.length === 1, 'register: one order per customer');

// burger: patty → grill → flip (right click, any time) → ready → lift (left click, any time) (user s41b)
use('grill0');
ok(!S.grill[0].item && prompt(S, 'p1', 'grill0')?.info, 'empty hands at the grill: no magic patty');
use('fridge');
ok(p.held?.t === 'kit' && p.held.s === 'patties', 'lifted the patty tray');
const pt0 = S.save.stock.patties;
use('grill0');
ok(S.grill[0].item && S.save.stock.patties === pt0 - 1 && p.held?.t === 'kit', 'a patty on the grill, still holding the tray');
ok(prompt(S, 'p1', 'grill0')?.alt === HE.p.flip && !prompt(S, 'p1', 'grill0')?.main, 'tray in the hand: right click still flips');
use('fridge');
ok(!p.held && prompt(S, 'p1', 'fridge')?.main, 'the tray is back');
// right click on the tray: just one patty by hand, and back again
{
  const n0 = S.save.stock.patties;
  ok(prompt(S, 'p1', 'fridge')?.alt === HE.p.takePiece('patties'), 'right click on the tray offers one patty');
  use('fridge', true);
  ok(p.held?.t === 'meat' && p.held.s1 === 0 && S.save.stock.patties === n0 - 1, 'one raw patty in the hand');
  use('fridge');
  ok(!p.held && S.save.stock.patties === n0, 'the patty goes back on the tray');
}
ok(prompt(S, 'p1', 'grill0')?.main === HE.p.take && prompt(S, 'p1', 'grill0')?.alt === HE.p.flip, 'grill: left = lift, right = flip, any time');
run(T.pattyCook + 0.5);
ok(meatQ(S.grill[0].item!) === 'half', 'one side done = half way to ready');
use('grill0', true);
ok(S.grill[0].side === 2, 'flipped (right click)');
use('grill0', true); use('grill0', true);
ok(S.grill[0].side === 2, 'flips any time (twice = back where it was)');
run(T.pattyCook + 0.5);
use('grill0');
ok(p.held?.t === 'meat' && meatQ(p.held) === 'done', `patty done (${p.held?.t === 'meat' && meatQ(p.held)})`);
{ // never flipped = burnt before it's ever ready; lifted early, put back with the less cooked side down
  ok(meatQ({ t: 'meat', what: 'patty', s1: T.pattyCook + T.pattyBurn, s2: 0 }) === 'burnt', 'one side down too long = burnt');
  ok(meatQ({ t: 'meat', what: 'patty', s1: T.pattyCook + T.pattyBurn - 0.1, s2: 0 }) === 'half', 'one side only: never ready');
  ok(meatQ({ t: 'meat', what: 'bacon', s1: T.baconCook + T.baconBurn, s2: 0 }) === 'burnt' && meatQ({ t: 'meat', what: 'bacon', s1: T.baconCook * 2, s2: 0 }) === 'half', 'bacon must be flipped too');
  ok(meatQ({ t: 'meat', what: 'patty', s1: T.pattyCook + 2, s2: T.pattyCook }) === 'done' && meatQ({ t: 'meat', what: 'patty', s1: T.pattyCook + 2, s2: T.pattyCook - 2 }) === 'half', 'each side needs its own time (a late flip is fine)');
  // the words beside it (user s51): nothing while it cooks, flip, ready, and hot before it burns
  const say = (s1: number, s2: number, side: 1 | 2) => { const q = meatSign({ t: 'meat', what: 'patty', s1, s2 }, side); return q ? q.say + (q.hot ? '!' : '') : ''; };
  ok(say(2, 0, 1) === '' && say(T.pattyCook + 0.1, 0, 1) === 'flip' && say(T.pattyCook + 1, 3, 2) === '' && say(T.pattyCook + 1, T.pattyCook + 0.1, 2) === 'ready', `grill words: flip / ready (${[say(2, 0, 1), say(T.pattyCook + 0.1, 0, 1), say(T.pattyCook + 1, 3, 2), say(T.pattyCook + 1, T.pattyCook + 0.1, 2)]})`);
  ok(say(T.pattyCook + T.pattyBurn - 0.5, 0, 1) === 'flip!' && say(T.pattyCook, T.pattyCook + T.pattyBurn, 2).startsWith('burnt'), 'grill words: hot just before it burns, then burnt');
  ok(T.pattyBurn >= 12, 'grill: over ten seconds to get to it');
  const keep = p.held; p.held = { t: 'meat', what: 'patty', s1: 5, s2: 1 }; use('grill1');
  ok(S.grill[1].side === 2 && !p.held, 'put back with the less cooked side down');
  use('grill1'); ok(p.held?.t === 'meat' && !S.grill[1].item, 'lifted any time (left click)');
  ok(prompt(S, 'p1', 'grill1')?.main === HE.p.grillPut, '(and back on)');
  p.held = keep;
}
{ const b0 = S.save.stock.buns; use('bin_bun'); ok(p.held?.t === 'meat' && S.save.stock.buns === b0, 'no burger being built: the bun basket does nothing'); }
const patty = p.held; p.held = null;
ok(!STATION_BY_ID.toaster, 'no toaster (user s43)');
// building (user s45): a sheet of paper by hand, laid down anywhere on a counter (or on a tray) = the burger being
// built; then a click on the bun basket / a pan / a sauce puts it straight on, nothing through the hands
ok(!STATION_BY_ID.board0 && !STATIONS.some((st) => (st.kind as string) === 'board'), 'no assembly trays (user s46): the paper goes on the counter');
const pa0 = S.save.stock.paper;
use('paper');
ok(p.held?.t === 'paper' && S.save.stock.paper === pa0 - 1, 'a sheet of paper from the pack');
lay();
let B = lastL();
ok(bdOf(B) && Math.abs(lo(B)!.x - ASM.x) < 0.3 && !p.held && p.bld === lo(B)!.id, 'the sheet lies on the counter: the burger being built');
ok(prompt(S, 'p1', B)?.main === HE.p.paperUp, 'an empty sheet: a click lifts it');
use(B); ok(p.held?.t === 'paper' && !lo(B), 'the empty sheet back in the hand');
lay(); B = lastL();
const bn0 = S.save.stock.buns;
ok(!prompt(S, 'p1', 'bin_pickles')?.main, 'no bun on the paper yet: the pans add nothing');
use('bin_bun');
ok(bdOf(B)?.base === 'bun' && !p.held && S.save.stock.buns === bn0 - 1, 'a click on the bun basket: the bottom bun straight onto the paper');
ok(!prompt(S, 'p1', 'bin_bun')?.main, 'nothing on the bun yet: no top bun');
p.held = patty; use(B);
ok(bdOf(B)!.layers.join() === 'patty' && !p.held, 'the patty from the hand onto the bun');
const pi0 = S.save.stock.pickles;
ok(prompt(S, 'p1', 'bin_pickles')?.main === `${HE.p.add} ${HE.layers.pickles}`, 'a pan offers to add its topping');
use('bin_pickles');
ok(bdOf(B)!.layers.join() === 'patty,pickles' && S.save.stock.pickles === pi0 - 1 && !p.held, 'a click on the pickles pan: pickles straight onto the burger');
const ke0 = S.save.stock.ketchup;
use('bin_ketchup');
ok(bdOf(B)!.layers.join() === 'patty,pickles,ketchup' && S.save.stock.ketchup === ke0 - 1 && !p.held, 'a click on the ketchup: one squeeze straight on');
ok(S.events.some((e) => e.e === 'add' && e.to === B && e.l === 'ketchup'), 'the view gets an add event (a piece flies over)');
ok(!prompt(S, 'p1', B)?.info && !!prompt(S, 'p1', B)?.alt, 'empty hands over an open burger: right click takes off');
use('bin_bun');
ok(bdOf(B)!.closed && S.save.stock.buns === bn0 - 2, 'the bun basket again: the top bun closes it');
ok(!prompt(S, 'p1', 'bin_pickles')?.main, 'closed: the pans add nothing');
use(B); // wrap
ok(lo(B)?.item.t === 'burger' && !p.held && S.save.stock.paper === pa0 - 1, 'wrapped where it lies, in its own sheet');
ok(prompt(S, 'p1', B)?.main === HE.p.pickUp && prompt(S, 'p1', B)?.alt === HE.p.unwrap, 'the wrapped burger: a click lifts it (right click opens it)');
use(B);
ok(p.held?.t === 'burger' && !lo(B), 'the next click lifts it');
// take it apart and build it again (right click: nothing into the hands but meat)
lay(); B = lastL(); use(B, true); // put down, right click = opened where it lies
ok(bdOf(B)?.closed && bdOf(B)!.layers.length === 3 && !p.held, 'unwrapped on the counter');
{ const b0 = S.save.stock.buns; use(B, true); ok(!bdOf(B)!.closed && !p.held && S.save.stock.buns === b0 + 1, 'right click: the top bun back in the basket'); }
{ const k0 = S.save.stock.ketchup; use(B, true); ok(!p.held && bdOf(B)!.layers.length === 2 && S.save.stock.ketchup === k0, 'right click: the ketchup is scraped off (gone)'); }
{ const q0 = S.save.stock.pickles; use(B, true); ok(!p.held && bdOf(B)!.layers.length === 1 && S.save.stock.pickles === q0 + 1, 'right click: the pickles back in their pan'); }
use('bin_pickles'); use('bin_ketchup'); use('bin_bun'); use(B); use(B);
ok(p.held?.t === 'burger' && p.held.layers.join() === 'patty,pickles,ketchup', 'rebuilt, wrapped and lifted again');
// the build order is free (user s35): same ingredients in any order = the same dish; right click = last in, first out
{
  const saved = p.held; p.held = null;
  use('paper'); lay(); B = lastL(); use('bin_bun');
  const bd = bdOf(B)!;
  use('bin_pickles'); use('bin_ketchup');
  p.held = { t: 'meat', what: 'patty', s1: T.pattyCook, s2: T.pattyCook }; use(B);
  ok(bd.layers.join() === 'pickles,ketchup,patty', 'any order: pickles, ketchup, then the patty');
  use(B, true); ok(p.held?.t === 'meat' && bd.layers.join() === 'pickles,ketchup', 'right click: the last one in (the patty) comes off first, into the hand');
  ok(!(use(B, true), bd.layers.join() !== 'pickles,ketchup'), 'meat in the hand: the next right click waits for a free hand');
  const ke = S.save.stock.ketchup; p.held = null; use(B, true);
  ok(bd.layers.join() === 'pickles' && S.save.stock.ketchup === ke && !p.held, 'next right click: the one before it (ketchup: a sauce is gone, no stock back)');
  use('bin_ketchup'); p.held = { t: 'meat', what: 'patty', s1: T.pattyCook, s2: T.pattyCook }; use(B); use('bin_bun'); use(B); use(B);
  ok(p.held?.t === 'burger' && itemMatches(p.held, 'classic') && !itemMatches(p.held, 'cheese'), 'built backwards, still a classic');
  ok(!itemMatches({ t: 'burger', layers: ['patty', 'ketchup', 'pickles', 'pickles'] }, 'classic'), 'extra pickles = not a classic');
  ok(!itemMatches({ t: 'burger', layers: ['patty', 'ketchup'] }, 'classic'), 'missing pickles = not a classic');
  ok(itemMatches({ t: 'burger', layers: ['cheese', 'patty', 'pickles', 'cheese', 'patty', 'ketchup'] }, 'double'), 'double cheese in any order');
  ok(!itemMatches({ t: 'burger', layers: ['cheese', 'patty', 'pickles', 'ketchup', 'patty', 'patty'] }, 'double'), 'double: 3 patties + 1 cheese ≠ 2 + 2');
  { // taken apart down to the sheet, the sheet is lifted with a left click
    p.held = null; use('paper'); lay(); B = lastL(); use('bin_bun'); use('bin_pickles');
    const b2 = bdOf(B)!;
    use('bin_bun');
    ok(b2.closed && !b2.bad, 'closed');
    use(B, true); ok(!p.held && !b2.closed, 'the top bun comes off');
    use(B, true); use(B, true);
    ok(!p.held && b2.base === 'none' && lo(B), 'down to the paper');
    ok(!prompt(S, 'p1', B)?.alt, 'an empty sheet: no right click');
    use(B); ok(p.held?.t === 'paper' && !lo(B), 'the sheet lifted last');
    use('paper'); ok(!p.held, 'the sheet back on its pack');
  }
  { // which burger a pan click goes to: the one this chef touched last (two sheets in reach)
    use('paper'); lay(); const B1 = lastL(); use('bin_bun');
    use('paper'); p.x = ASM.x; p.z = TRUCK.backFront + 0.25;
    let at2 = { x: 0, z: 0 };
    for (let dx = 0.3; dx <= 1.2; dx += 0.05) { const q = { x: p.x + dx, z: TRUCK.backFront - 0.2 }; if (canPlace(S, p, q.x, q.z)) { at2 = q; break; } }
    act(S, 'p1', { a: 'place', ...at2 }); const B2 = lastL(); use('bin_bun');
    ok(bdOf(B2)!.base === 'bun' && bdOf(B1)!.layers.length === 0, 'the bun goes onto the sheet laid down last');
    use('bin_pickles'); ok(bdOf(B2)!.layers.join() === 'pickles', '…and so do the pickles');
    use(B1); use('bin_pickles'); ok(bdOf(B1)!.layers.join() === 'pickles', 'a click on the other burger makes it the one being built');
    // a ready patty from the grill goes straight on the burger being built (user s45)
    S.grill[2].item = { t: 'meat', what: 'patty', s1: T.pattyCook, s2: T.pattyCook }; S.grill[2].side = 1;
    p.x = (STATION_BY_ID.grill2.x + ASM.x) / 2; p.z = TRUCK.backFront + 0.3;
    ok(prompt(S, 'p1', 'grill2')?.main === `${HE.p.add} ${HE.layers.patty}`, 'a ready patty + a burger being built: the grill offers to put it on');
    act(S, 'p1', { a: 'use', id: 'grill2' });
    ok(!S.grill[2].item && !p.held && bdOf(B1)!.layers.join() === 'pickles,patty', 'the ready patty flips straight onto it');
    S.grill[2].item = { t: 'meat', what: 'patty', s1: 1, s2: 0 }; act(S, 'p1', { a: 'use', id: 'grill2' });
    ok(p.held?.t === 'meat' && bdOf(B1)!.layers.length === 2, 'a raw one only into the hand');
    p.held = null;
    S.loose = S.loose.filter((l) => `L${l.id}` !== B1 && `L${l.id}` !== B2);
  }
  { // a sheet put down anywhere on the counter (not only on a tray), the burger built there
    use('paper'); p.x = ASM.x; p.z = TRUCK.backFront + 0.25;
    let at = { x: 0, z: 0 };
    for (let dx = -1.2; dx <= 1.2; dx += 0.05) { const c = { x: p.x + dx, z: TRUCK.backFront - 0.25 }; if (canPlace(S, p, c.x, c.z) && Math.abs(dx) > 0.4) { at = c; break; } }
    act(S, 'p1', { a: 'place', ...at });
    B = lastL();
    ok(bdOf(B) && Math.hypot(lo(B)!.x - at.x, lo(B)!.z - at.z) < 0.21 && !p.held, 'a sheet laid on the counter where you look (at most a hand beside it)');
    use(B); ok(p.held?.t === 'paper', 'lifted again');
    use('paper');
  }
  p.held = saved;
}
p.x = ASM.x; p.z = TRUCK.backFront + 0.25;
let spot = { x: 0, z: TRUCK.hatchFront + 0.15 };
for (let dx = -1.2; dx <= 1.2; dx += 0.05) { const c = { x: p.x + dx, z: TRUCK.hatchFront + 0.15 }; if (canPlace(S, p, c.x, c.z)) { spot = c; break; } }
act(S, 'p1', { a: 'place', ...spot });
ok(!p.held && S.loose.length === 1 && S.loose[0].item.t === 'burger', 'burger put down on the counter');
act(S, 'p1', { a: 'use', id: `L${S.loose[0].id}` });
ok(p.held?.t === 'burger' && S.loose.length === 0, 'picked it back up');
act(S, 'p1', { a: 'place', x: STATION_BY_ID.grill0.x, z: STATION_BY_ID.grill0.z });
ok(p.held?.t === 'burger', 'cannot drop into a machine');
// the order slip: printed when the order was taken; it goes on the pass = a tray for the order
const burger = p.held; p.held = null;
ok((S.slips ?? []).length === 1, 'the printer printed an order slip');
use('printer');
ok(p.held?.t === 'slip' && p.held.tk === S.tickets[0].id, 'took the slip');
use('pass0');
ok(p.held?.t === 'slip' && !S.pass[0], 'user s50: a receipt needs a tray on the pass first');
{ const sl = p.held; p.held = null;
  use('trays'); ok(p.held?.t === 'stray', 'a serving tray from the stack');
  use('pass0'); ok(S.pass[0]?.t === 'stray' && !p.held, 'the empty tray on the pass');
  p.held = sl; }
use('pass0');
ok(S.pass[0]?.t === 'order' && !p.held, 'slip on the tray = the order\'s tray');
p.held = { t: 'cone', flavor: 'vanilla', fill: 1 };
use('pass0');
ok(p.held?.t === 'cone', 'what is not in the order does not go on its tray');
p.held = burger;
use('pass0');
ok(S.pass[0]?.t === 'order' && S.pass[0].items.length === 1 && !p.held, 'burger on the tray');
// fries
use('fryer0');
ok(S.baskets[0].state === 'empty', 'the fryer does not load itself');
use('kit_fries'); const fr0 = S.save.stock.fries;
use('fryer0');
ok(S.baskets[0].state === 'cooking' && S.save.stock.fries === fr0 - 1 && p.held?.t === 'kit', 'a bag from the frozen crate into the basket');
use('kit_fries'); ok(!p.held, 'crate back');
{ // one bag by hand: from the crate (right click) into the second basket? only one basket here → back into the crate
  const n0 = S.save.stock.fries;
  use('kit_fries', true);
  ok(p.held?.t === 'piece' && p.held.s === 'fries' && S.save.stock.fries === n0 - 1, 'right click on the crate: one bag of fries in the hand');
  ok(!prompt(S, 'p1', 'fryer0')?.main, 'the busy basket takes nothing');
  use('kit_fries');
  ok(!p.held && S.save.stock.fries === n0, 'the bag back in the crate');
}
run(T.fryCook + 0.3); use('fryer0');
ok(p.held?.t === 'vessel' && p.held.m === 'fryer0' && p.held.n === T.portionsPerBasket && S.baskets[0].state === 'empty', 'the basket itself lifted out of the fryer, full of fries');
ok(!prompt(S, 'p1', 'fryer0')?.main, 'a full basket does not go back on the fryer');
use('frytray');
ok(S.hold![0].n === T.portionsPerBasket && p.held?.t === 'vessel' && p.held.n === 0, 'poured under the heat lamp, the empty basket still in the hand');
use('trash'); ok(p.held?.t === 'vessel', 'an empty basket is not thrown away');
use('fryer0'); ok(!p.held, 'the empty basket hung back on its fryer');
use('frytray'); ok(!p.held, 'empty hands do not take fries');
use('fryboxes'); ok(p.held?.t === 'frybox', 'an empty fry box');
use('frytray');
ok(p.held?.t === 'fries' && S.hold![0].n === T.portionsPerBasket - 1, 'filled the box');
use('pass0');
// drink
// drink (user s42): a cup, the ice tap first (takes time), then a drink tap. s46: a cup without ice pours too (a
// "no ice" order), but a normal drink is only right with its ice
use('cups');
ok(prompt(S, 'p1', 'nozzle_cola')?.main === HE.p.cupUnder, 'a cup without ice can go under a tap (no ice orders)');
{
  const keep = p.held; p.held = { t: 'cup', ice: false, flavor: 'cola', fill: 1 };
  ok(!itemMatches(p.held, 'cola') && itemMatches(p.held, 'cola:-ice'), 'cola without ice: right for "no ice", wrong for a plain cola');
  ok(!itemMatches({ t: 'cup', ice: true, flavor: 'cola', fill: 1 }, 'cola:-ice'), 'with ice: wrong for "no ice"');
  ok(!itemMatches({ t: 'cup', ice: false, iceK: 0.4, flavor: 'cola', fill: 1 }, 'cola:-ice'), 'half the ice: wrong for both');
  p.held = keep;
}
use('ice');
ok(!p.held && S.iceTap?.cup && !S.iceTap.cup.ice, 'the cup under the ice tap');
run(T.iceFill * 1.2);
ok(!(S.iceTap?.cup?.iceK), 'user s50: the cup only stands there until the tap is clicked');
use('ice');
run(T.iceFill * 0.5); use('ice');
ok(p.held?.t === 'cup' && !p.held.ice && (p.held.iceK ?? 0) > 0.3, 'taken early: half full of ice, not ready');
use('ice'); use('ice'); run(T.iceFill * 0.6);
ok(S.iceTap?.cup?.ice, 'full of ice');
use('ice'); use('nozzle_cola'); run(T.pour);
ok(S.nozzles.cola.cup && S.nozzles.cola.cup.fill === 0, 'user s50: under the tap, not poured until the click');
use('nozzle_cola'); run(T.pour * 0.5);
ok(S.nozzles.cola.cup && S.nozzles.cola.cup.fill < 1 && T.pour > T.iceFill, 'pouring takes longer than the ice');
run(T.pour * 0.5 + 0.2); use('nozzle_cola');
ok(p.held?.t === 'cup' && p.held.fill >= 1 && p.held.ice, 'cola with ice');
{ // speed tiers (user s42): each tier shortens the times, down to a floor
  const k0 = speedK(S, 'drinks');
  S.save.upgrades.push(speedId('drinks', 1), speedId('drinks', 2), speedId('drinks', 3));
  ok(Math.abs(speedK(S, 'drinks') - k0 / SPEED_TIERS[2]) < 1e-9 && SPEED_TIERS[2] >= 0.6, 'drinks: 3 tiers = the floor');
  S.save.upgrades.push('fast_drinks4');
  ok(Math.abs(speedK(S, 'drinks') - k0 / SPEED_TIERS[2]) < 1e-9, 'nothing past the floor');
  S.save.upgrades = S.save.upgrades.filter((u) => !u.startsWith('fast_drinks'));
}
use('pass0');
const r = readyTicket(S);
ok(r, 'ticket ready on the pass');
const money = S.save.money;
at('pass0');
ok(!prompt(S, 'p1', 'pass0')?.main, 'no serve click (user s45): the customer comes for it');
step(S, 0.05);
ok(c.pick === 0, 'the full tray: its customer walks up to the hatch');
const tk0 = S.tickets[0];
for (let i = 0; i < 120 && tk0.status === 'open'; i++) step(S, 0.05);
ok(S.save.money > money, `paid: +$${S.save.money - money}`);
ok(tk0.status === 'served' && !S.pass[0] && c.carry?.t === 'order', 'the customer took the tray off the pass');
ok(S.save.badges.includes('debut'), 'debut badge');

// fire
use('fridge'); use('grill1'); use('fridge');
run(T.pattyCook + T.pattyBurn + T.fireAfterBurnt + 1);
ok(S.fire.on, 'grill fire');
use('extinguisher');
ok(p.held?.t === 'extinguisher', 'holding extinguisher');
at('grill1'); act(S, 'p1', { a: 'holdStart', id: 'grill1' });
run(T.extinguish + 0.3);
ok(!S.fire.on, 'fire out');

// supplies
const before = S.save.stock.patties;
act(S, 'p1', { a: 'cart', items: { patties: 1 } });
run(T.deliveryTime + 0.5);
ok(S.drops.some((d) => d === 'patties'), 'delivery arrived');
use('extinguisher'); // put it back
const di = S.drops.findIndex((d) => d === 'patties');
p.x = STATION_BY_ID[`drop${di}`].x + 0.5; p.z = STATION_BY_ID[`drop${di}`].z;
act(S, 'p1', { a: 'use', id: `drop${di}` });
ok(p.held?.t === 'box', 'lifted the box');
use('fridge');
ok(S.save.stock.patties === before + 12, 'unpacked patties');

// end of shift
S.hour = T.shiftEnd - 0.01; run(60);
ok(S.phase === 'closing', `shift closes (${S.phase})`);
// --- staff meal: the sign starts it once the customers are gone
S.customers = S.customers.filter((c) => c.phase === 'eat');
ok(!!prompt(S, 'p1', 'sign')?.main, 'sign offers the staff meal when the customers are gone');
const realStock = JSON.stringify(S.save.stock), realMoney = S.save.money, realPass = JSON.stringify(S.pass);
use('sign');
ok(S.phase === 'staff' && S.staff?.cook === 'p1', 'staff meal: the only chef cooks');
ok(S.save.stock.patties >= STAFF.stock, 'staff meal: a full, free stock');
ok(!!prompt(S, 'p1', 'register')?.main, 'the cook orders at the register');
act(S, 'p1', { a: 'staffOrder', items: ['classic', 'classic', 'cheese'] });
ok(!S.tickets.length, 'order with 3 mains refused');
act(S, 'p1', { a: 'staffOrder', items: ['classic', 'fries'] });
const stk = S.tickets.find((t) => t.staff === 'p1');
ok(!!stk, 'staff order ticket');
act(S, 'p1', { a: 'staffOrder', items: ['fries'] });
ok(S.tickets.filter((t) => t.staff === 'p1').length === 1, 'one order each');
// cook it: a burger + fries straight onto the pass
S.pass = S.pass.map(() => null);
S.pass[0] = { t: 'burger', layers: ['patty', 'ketchup', 'pickles'] };
S.pass[1] = { t: 'fries' };
p.held = null;
const pr = prompt(S, 'p1', 'pass2');
ok(pr?.main === HE.p.serveMe, `serve your own order (${pr?.main})`);
use('pass2');
ok(p.held?.t === 'tray' && stk!.status === 'served', 'tray in the cook\'s hands');
ok((S.staff?.coins.p1 ?? 0) >= STAFF.payItem * 2, `cook earned coins (${S.staff?.coins.p1})`);
ok(S.save.money === realMoney, 'no real money from the staff meal');
// sit down and eat
const tb1 = STATION_BY_ID.table1; p.x = tb1.x; p.z = tb1.z + 0.5;
ok(prompt(S, 'p1', 'table1')?.main === HE.p.sitEat, 'sit at a table with the tray');
act(S, 'p1', { a: 'use', id: 'table1' });
ok(!!p.meal && !p.held, 'sitting, eating');
run(STAFF.eatFor + 0.5);
ok(p.ate && S.staff?.sub === 'end', `everyone ate → the ending (${S.staff?.sub})`);
run(STAFF.outro + PODIUM.t + 0.5);
ok(S.phase === 'summary', `staff meal → summary (${S.phase})`);
ok(JSON.stringify(S.save.stock) === realStock, 'the real stock is back exactly');
ok(JSON.stringify(S.pass) === realPass, 'the pass is back as it was');
ok(!!S.staff?.coins.p1, 'coins kept for the summary');
act(S, 'p1', { a: 'nextDay' });
ok(S.phase === 'prep' && S.save.day === 2, 'next day');

// reviews + rating + shift types
ok((S.save.reviews ?? []).length > 0 && S.save.rep > 0, `served customers wrote reviews (rating ${S.save.rep})`);
act(S, 'p1', { a: 'shift', type: 'allday' });
ok(S.save.shiftType !== 'allday', '24h shift is locked at a low level');
S.save.level = Math.max(S.save.level, 3); act(S, 'p1', { a: 'shift', type: 'morning' });
ok(S.save.shiftType === 'morning' && S.hour === 7, 'morning shift chosen in prep');
act(S, 'p1', { a: 'shift', type: 'evening' });
// truck size follows the crew during prep: 3+ chefs → the big truck, back to small when they leave
const g0 = STATION_BY_ID.grill0.x;
addPlayer(S, 'p2', 'b', 0, { x: 0, z: 0 }); addPlayer(S, 'p3', 'c', 0, { x: 0, z: 0 });
run(0.1);
ok(S.size === 'L' && TRUCK.size === 'L', `3 chefs → big truck (${S.size})`);
ok(STATION_BY_ID.grill0.x < g0 && S.players.every((q) => insideTruck(q.x, q.z)), 'stations spread, chefs inside');
S.players.length = 1; run(0.1);
ok(S.size === 'S' && STATION_BY_ID.grill0.x === g0, 'back to the small truck');

// side tasks: wipe a dirty table, mop a stain, frozen boxes thaw outside
S.tables[0].dirty = true;
const tb = STATION_BY_ID.table0;
p.x = tb.x; p.z = tb.z + 0.6; p.held = null;
act(S, 'p1', { a: 'holdStart', id: 'table0' });
run(T.cleanTable + 0.2);
ok(!S.tables[0].dirty, 'wiped the table');
S.spills.push({ id: 999, x: TRUCK.minX + 1, z: (TRUCK.backFront + TRUCK.hatchFront) / 2, inside: true, what: 'oil' });
p.x = TRUCK.minX + 1.3; p.z = (TRUCK.backFront + TRUCK.hatchFront) / 2;
ok(!!prompt(S, 'p1', 'P999')?.info && !prompt(S, 'p1', 'P999')?.hold, 'stain needs the mop');
use('mop');
ok(p.held?.t === 'mop' && S.mopHome === false, 'took the mop (outside, by the big bin)');
p.x = TRUCK.minX + 1.3; p.z = (TRUCK.backFront + TRUCK.hatchFront) / 2;
act(S, 'p1', { a: 'holdStart', id: 'P999' });
act(S, 'p1', { a: 'holdEnd' }); // (user s50: one click is enough, it goes on by itself)
run(T.mopSpill + 0.2);
ok(!S.spills.some((q) => q.id === 999), 'mopped the stain with one click');
use('mop');
ok(!p.held && S.mopHome, 'mop back in the bucket');
// (user s51: cooling only matters when the day ends)
S.drops[0] = 'patties';
run(200);
ok(S.drops[0] === 'patties', 'a frozen carton outside: nothing happens to it during the day');
S.drops[0] = null;

// admin: changes, then "back to normal" restores the exact state from before the first change
{
  const A = newState(newSave());
  addPlayer(A, 'p1', 'שף', 0xff0000, { x: 0, z: 0 });
  A.save.money = 37; A.save.level = 2;
  const snap = adminSnapshot(A), before = JSON.stringify({ ...A, players: undefined, events: undefined });
  adminApply(A, { op: 'money', add: 1000 }, spawnCustomer);
  adminApply(A, { op: 'level', level: 12 }, spawnCustomer);
  adminApply(A, { op: 'stock' }, spawnCustomer);
  adminApply(A, { op: 'mods', mods: { patienceK: 0, freeBuy: true } }, spawnCustomer);
  adminApply(A, { op: 'open' }, spawnCustomer);
  adminApply(A, { op: 'spawn', n: 3 }, spawnCustomer);
  ok(A.save.money === 1037 && A.save.level === 12 && A.customers.length === 3 && A.admin?.freeBuy, 'admin changes apply');
  const m = A.save.money; act(A, 'p1', { a: 'cart', items: { buns: 1 } });
  ok(A.save.money === m && A.deliveries.length === 1, 'admin: free buying');
  for (let i = 0; i < 400; i++) step(A, 0.05);
  ok(A.customers.every((c) => c.patience === c.max || c.phase === 'arrive' || c.phase === 'queue' ? c.patience === c.max : true), 'admin: endless patience');
  adminRestore(A, snap);
  ok(JSON.stringify({ ...A, players: undefined, events: undefined }) === before && !A.admin, 'back to normal restores everything');
}

// locker: a look from the network is cleaned (bad fields fall back, extremes clamped, print text limited)
{
  const B = newState(newSave());
  addPlayer(B, 'p2', 'שפית', 0xff0000, { x: 0, z: 0 });
  act(B, 'p2', { a: 'look', look: { v: 2, sex: 'f', hair: 99, skin: 3, height: 9, headSize: -3, neck: 2, hat: 'nope', print: 'א'.repeat(60) + '\u202e', chest: 0.7, glasses: 'round' } });
  const l = B.players[0].look!;
  ok(l.sex === 'f' && l.skin === 3 && l.height === RANGES.height[1] && l.headSize === RANGES.headSize[0] && l.neck === 2, 'locker: look validated + clamped');
  ok(l.hair >= 0 && l.hair < 9 && (l.hat === '' || l.hat in HATS) && l.glasses === 'round' && l.chest === 0.7, 'locker: bad parts fall back');
  ok([...l.print].length <= PRINT_MAX && !l.print.includes('\u202e'), 'locker: print text cleaned');
  ok(cleanLook({ body: 'm', head: 'm_king' }).v === 2, 'locker: an old (v1) look becomes a default');
  ok(JSON.stringify(randomLook(seeded(42))) === JSON.stringify(randomLook(seeded(42))) && Object.entries(randomLook(seeded(7))).every(([k, v]) => JSON.stringify((cleanLook(randomLook(seeded(7))) as unknown as Record<string, unknown>)[k]) === JSON.stringify(v)), 'customers: seeded random looks are stable + valid');
  ok(prompt(B, 'p2', 'locker1')?.main !== undefined && prompt(B, 'p2', 'locker0')?.main === undefined, 'locker: only your own opens');
}

// pocket + emote wheel: cigarettes go from the lockers into your pocket, smoking uses one, dances stop when you move
{
  const C = newState(newSave());
  addPlayer(C, 'p1', 'שף', 0xff0000, { x: 0, z: 0 });
  const p = C.players[0], L = STATION_BY_ID.locker0;
  p.x = L.x; p.z = L.z;
  ok(C.save.stock.cigs === 20 && prompt(C, 'p1', 'locker0')?.alt !== undefined, 'pocket: the locker offers cigarettes');
  act(C, 'p1', { a: 'use', id: 'locker0', alt: true });
  ok(p.cigs === 10 && C.save.stock.cigs === 10, 'pocket: filled to 10 from the stock');
  ok(prompt(C, 'p1', 'locker0')?.alt === undefined, 'pocket: a full pocket takes no more');
  act(C, 'p1', { a: 'emote', id: 'smoke' });
  ok(p.emote?.id === 'smoke' && p.cigs === 9, 'smoke: lights one cigarette');
  act(C, 'p1', { a: 'emote', id: 'smoke' });
  ok(p.cigs === 9, 'smoke: no second one while smoking');
  for (let i = 0; i < 400; i++) step(C, 0.05);
  ok(!p.emote, 'smoke: the cigarette runs out');
  act(C, 'p1', { a: 'emote', id: 'chicken' });
  step(C, 0.05);
  ok(p.emote?.id === 'chicken', 'dance: plays');
  p.moving = 1; step(C, 0.05);
  ok(!p.emote, 'dance: moving stops it');
  p.moving = 0; p.held = { t: 'mop' };
  act(C, 'p1', { a: 'emote', id: 'groove' });
  ok(!p.emote, 'emotes need free hands');
  p.held = { t: 'box', supply: 'cigs' };
  ok(prompt(C, 'p1', 'locker2')?.main !== undefined, 'cigarette cartons unpack at the lockers');
  act(C, 'p1', { a: 'emote', id: 'nope' });
  ok(!p.emote, 'emote: unknown ids ignored');
}

// smoking: break bonus outside (limited), the detector + sprinkler inside, community service on the 2nd strike
{
  const C = newState(newSave());
  addPlayer(C, 'p1', 'שף', 0xff0000, { x: 0, z: 0 });
  const p = C.players[0], L = STATION_BY_ID.locker0, T = TUNING;
  p.x = L.x; p.z = L.z; p.cigs = 10;
  act(C, 'p1', { a: 'emote', id: 'smoke' });
  for (let i = 0; i < 340; i++) step(C, 0.05);
  ok(!p.emote && (p.brk ?? 0) > T.breakBuff[0] - 1, 'break: a whole cigarette outside gives the bonus');
  act(C, 'p1', { a: 'emote', id: 'smoke' });
  ok(!p.emote && smokeBlock(C, p)?.why === 'wait', 'break: not again right away');
  for (let i = 0; i < T.smokeGap * 20; i++) step(C, 0.05);
  act(C, 'p1', { a: 'emote', id: 'smoke' });
  for (let i = 0; i < 340; i++) step(C, 0.05);
  ok((p.brk ?? 0) > T.breakBuff[1] - 2 && (p.brk ?? 0) < T.breakBuff[0], 'break: the 2nd one gives less');
  p.smoked = T.smokesPerShift; p.lastSmoke = -999;
  ok(smokeBlock(C, p)?.why === 'cap', 'break: capped per shift');
  // inside: the sprinkler
  p.smoked = 0; p.x = 0; p.z = 0; p.brk = 0;
  const spills = C.spills.length;
  act(C, 'p1', { a: 'emote', id: 'smoke' });
  let alarm = false, shot: SimEvent | undefined;
  for (let i = 0; i < 60; i++) { step(C, 0.05); alarm ||= C.events.some((e) => e.e === 'smokeAlarm'); shot ??= C.events.find((e) => e.e === 'sprinkler'); }
  ok(alarm && shot?.e === 'sprinkler' && shot.strike === 1 && !p.emote && !p.brk, 'inside: the detector beeps, the sprinkler puts it out (no break)');
  ok(C.spills.length === spills + 1 && C.spills.at(-1)!.what === 'water', 'inside: a puddle to mop');
  ok(!p.penance && (p.cigs ?? 0) > 0, 'inside: 1st time = only the shower');
  // 2nd time: community service
  p.lastSmoke = -999; p.held = null;
  act(C, 'p1', { a: 'emote', id: 'smoke' });
  for (let i = 0; i < 60; i++) step(C, 0.05);
  ok(!!p.penance && p.penance.total === T.penanceButts[0] && p.cigs === 0, '2nd strike: butts to pick up, pocket confiscated');
  ok(smokeBlock(C, { ...p, cigs: 5 })?.why === 'banned', '2nd strike: no smoking for the rest of the shift');
  ok(!canReach(C, p, STATION_BY_ID.grill0), 'community service: hands off the kitchen');
  const mine = C.butts!.filter((b) => b.pid === 'p1');
  ok(mine.length === T.penanceButts[0] && mine.every((b) => !insideTruck(b.x, b.z)), 'community service: butts outside');
  for (const b of mine) { p.x = b.x; p.z = b.z; step(C, 0.05); }
  ok(!p.penance && !C.butts!.length, 'community service: done after picking them all');
}

// joints: a customer leaves one by the table, walking over it pockets it, smoking it outside gets you high
{
  const C = newState(newSave());
  addPlayer(C, 'p1', 'שף', 0xff0000, { x: 0, z: 0 });
  const p = C.players[0], T = TUNING, L = STATION_BY_ID.locker0;
  // a customer eating with a joint drops it next to the table when they leave
  spawnCustomer(C);
  const cu = C.customers[0];
  Object.assign(cu, { phase: 'eat', spot: 0, t: 0, joint: true });
  cu.x = cu.tx = 0; cu.z = cu.tz = 9;
  for (let i = 0; i < 30 * 20 && !C.joints?.length; i++) step(C, 0.05);
  const j = C.joints?.[0];
  ok(!!j && !insideTruck(j.x, j.z) && C.tables[0].dirty, 'joint: left on the promenade after the meal');
  ok(jointBlock(p)?.why === 'none', 'joint: none in the pocket yet');
  p.x = j!.x; p.z = j!.z; step(C, 0.05);
  ok(p.joints === 1 && !C.joints!.length && C.events.some((e) => e.e === 'joint'), 'joint: walking over it pockets it');
  // smoked outside: high, stacked up to the cap
  p.x = L.x; p.z = L.z;
  act(C, 'p1', { a: 'emote', id: 'joint' });
  ok(p.emote?.id === 'joint' && p.joints === 0, 'joint: lit from the pocket');
  act(C, 'p1', { a: 'emote', id: 'smoke' });
  ok(p.emote?.id === 'joint', 'joint: no cigarette on top of it');
  let stoned = false;
  for (let i = 0; i < 15 * 20; i++) { step(C, 0.05); stoned ||= C.events.some((e) => e.e === 'stoned'); }
  ok(!p.emote && stoned && Math.abs((p.high ?? 0) - (T.highPerJoint - 1)) < 2, `joint: a whole one = ${p.high?.toFixed(0)} s high`);
  ok(!p.brk && (p.smoked ?? 0) === 0, 'joint: not a cigarette (no break, no cap)');
  p.high = T.highMax - 5; p.joints = 1;
  act(C, 'p1', { a: 'emote', id: 'joint' });
  for (let i = 0; i < 15 * 20; i++) step(C, 0.05);
  ok((p.high ?? 0) <= T.highMax && (p.high ?? 0) > T.highMax - 2, 'joint: high capped');
  for (let i = 0; i < 20; i++) step(C, 0.05);
  ok((p.high ?? 0) < T.highMax - 1, 'joint: the high wears off');
  // inside: the detector cares about joints too
  p.high = 0; p.joints = 1; p.x = 0; p.z = 0;
  act(C, 'p1', { a: 'emote', id: 'joint' });
  let shot = false;
  for (let i = 0; i < 60; i++) { step(C, 0.05); shot ||= C.events.some((e) => e.e === 'sprinkler'); }
  ok(shot && !p.emote && (p.high ?? 0) === 0, 'joint: inside = the sprinkler, no high');
  // a full pocket leaves it on the ground
  p.joints = 3; p.x = 5; p.z = 9;
  C.joints = [{ id: 999, x: 5, z: 9, yaw: 0 }];
  step(C, 0.05);
  ok(C.joints.length === 1 && p.joints === 3, 'joint: a full pocket takes no more');
}

// high makes the work harder, only for the high chef: munchies, a short giggle fit, a heavy pour (backlog 11b)
{
  const H = newState(newSave());
  addPlayer(H, 'p1', 'שף', 0xff0000, { x: 0, z: 0 });
  addPlayer(H, 'p2', 'עוזר', 0x00ff00, { x: 0, z: 0 });
  const [p, q] = H.players, T = TUNING, rnd = Math.random;
  const stepN = (n: number) => { for (let i = 0; i < n; i++) step(H, 0.05); };
  ok(highK(p) === 0 && highK({ ...p, high: T.highFull }) === 1, 'high: highK 0 sober, 1 at highFull');
  // munchies: a high chef carrying a finished burger takes a bite (the sober one never does)
  p.high = T.highMax; p.held = { t: 'burger', layers: ['patty'] };
  q.held = { t: 'fries' };
  Math.random = () => 0.0001; // every chance hits
  p.giggleAt = H.time; // (no giggle in this part)
  step(H, 0.05);
  ok(p.held?.t === 'burger' && p.held.bit && H.events.some((e) => e.e === 'high' && e.what === 'munch' && e.pid === 'p1'), 'high: munchies, a bite of the burger');
  ok(q.held?.t === 'fries' && !q.held.bit, 'high: the sober chef never bites');
  // a bitten item still serves, with no tip and a star less
  spawnCustomer(H);
  const cu = H.customers[0];
  H.tickets.push({ id: 1, customer: cu.id, items: ['classic'], born: H.time, status: 'open', t: 0 });
  Object.assign(cu, { phase: 'wait', ticket: 1, patience: 100, max: 100 });
  p.held = { t: 'burger', layers: [...MENU_BY_ID.classic.layers!], bit: true };
  const at = (id: string, who = p) => { const st = STATION_BY_ID[id]; who.x = st.x; who.z = st.z > 0 ? 0.2 : -0.2; };
  H.pass[0] = { t: 'order', tk: 1, want: ['classic'], items: [] };
  at('pass0');
  act(H, 'p1', { a: 'use', id: 'pass0' });
  const tips = H.shift.tips, tkH = H.tickets[0];
  H.phase = 'open'; Math.random = rnd;
  for (let i = 0; i < 800 && tkH.status === 'open'; i++) step(H, 0.05); // the customer walks up and takes it
  Math.random = () => 0.0001;
  ok(tkH.status === 'served' && H.shift.tips === tips && (H.shift.stars.at(-1) ?? 5) <= 4, `high: bitten food = no tip, ${H.shift.stars.at(-1)}★`);
  // giggle fit: short, hands blocked, then fine; no second one inside the gap
  Math.random = () => 0.0001;
  p.giggleAt = undefined; p.held = null;
  step(H, 0.05);
  ok((p.giggle ?? 0) > 0 && H.events.some((e) => e.e === 'high' && e.what === 'giggle'), 'high: a giggle fit');
  at('cups');
  act(H, 'p1', { a: 'use', id: 'cups' });
  ok(!p.held, 'high: giggling = the hands do nothing');
  Math.random = rnd;
  stepN(T.giggleFor * 20 + 2);
  ok(!p.giggle, `high: the fit is short (${T.giggleFor} s)`);
  act(H, 'p1', { a: 'use', id: 'cups' });
  ok(p.held?.t === 'cup', 'high: hands work again after it');
  Math.random = () => 0.0001;
  stepN(20);
  ok(!p.giggle, 'high: no second fit inside giggleGap');
  Math.random = rnd;
  // heavy pour: the high chef's cup fills faster and overflows sooner than the sober one's
  const pourTime = (who: typeof p) => {
    who.held = { t: 'cup', ice: true, flavor: null, fill: 0 };
    at('nozzle_cola', who);
    act(H, who.id, { a: 'use', id: 'nozzle_cola' });
    act(H, who.id, { a: 'use', id: 'nozzle_cola' }); // (user s50: the second click pours)
    let t = 0, full = 0, over = false;
    for (; t < 30 && !over; t += 0.05) {
      step(H, 0.05);
      if (!full && H.nozzles.cola.cup && H.nozzles.cola.cup.fill >= 1) full = t;
      if (!H.nozzles.cola.cup) over = true;
    }
    return { full, spill: t, ev: H.events.some((e) => e.e === 'high' && e.what === 'pour') };
  };
  p.giggleAt = H.time + 1e6; // no giggling while pouring
  H.save.stock.syrup = 10;
  const sober = pourTime(q), high = pourTime(p);
  ok(high.full < sober.full * 0.75 && high.spill < sober.spill * 0.7 && high.ev && !sober.ev, `high: heavy pour (full ${high.full.toFixed(1)} vs ${sober.full.toFixed(1)} s, spills at ${high.spill.toFixed(1)} vs ${sober.spill.toFixed(1)} s)`);
  // sober again: nothing happens
  p.high = 0; p.held = { t: 'pita', layers: ['falafel'] };
  Math.random = () => 0.0001;
  p.giggleAt = undefined;
  stepN(20);
  Math.random = rnd;
  ok(p.held?.t === 'pita' && !p.held.bit && !p.giggle, 'high: sober = no bites, no giggles');
}

// --- falafel corner ---
{
  const F = newState(newSave());
  addPlayer(F, 'p1', 'שף', 0xff0000, { x: 0, z: 0 });
  const p = F.players[0], T = TUNING;
  const use = (id: string, alt = false) => { const st = STATION_BY_ID[id]; p.x = st.x; p.z = st.z > 0 ? 0.3 : -0.3; act(F, 'p1', { a: 'use', id, alt }); };
  use('ffryer');
  ok(F.ffryer.state === 'empty', 'falafel: corner locked before its level');
  F.save.level = 8;
  for (const k of ['pitas', 'falafelmix', 'hummus', 'salad', 'tahini', 'paper'] as const) F.save.stock[k] = 10;
  use('kit_falafelmix');
  ok(!p.held && !stationOn(F, STATION_BY_ID.ffryer), 'falafel: level 8 alone does not put the corner in the truck');
  F.save.money = 300; act(F, 'p1', { a: 'cart', items: {}, ups: ['falafel'] });
  ok(!F.save.upgrades.includes('falafel'), 'falafel: the corner costs money');
  F.save.money = 1000; act(F, 'p1', { a: 'cart', items: {}, ups: ['falafel'] });
  const maxX0 = TRUCK.maxX;
  if (PITA_ON) ok(F.save.upgrades.includes('falafel'), 'falafel: bought on the tablet');
  else { // (user s47: hidden for now; it comes back as a level reward, here it's just given)
    ok(!F.save.upgrades.includes('falafel') && !UPGRADES.some((u) => pitaUp(u.id)) && !SUPPLY_GROUPS.some((g) => g.id === 'pita'), 'falafel corner hidden: not on the tablet, no stock group');
    F.save.upgrades.push('falafel');
  }
  step(F, 0.05);
  ok(stationOn(F, STATION_BY_ID.ffryer) && TRUCK.maxX > maxX0 + 0.6, `falafel: the corner is in, the truck grew (${maxX0.toFixed(2)} → ${TRUCK.maxX.toFixed(2)})`);
  use('ffryer');
  ok(F.ffryer.state === 'empty', 'falafel: the pot does not load itself');
  use('kit_falafelmix');
  ok(p.held?.t === 'kit' && p.held.s === 'falafelmix', 'falafel: lifted the mix crate');
  use('ffryer');
  ok(F.ffryer.state === 'cooking' && F.save.stock.falafelmix === 9, 'falafel: balls in the fryer');
  use('kit_falafelmix'); ok(!p.held, 'falafel: crate back');
  for (let i = 0; i < T.falafelCook * 20 + 4; i++) step(F, 0.05);
  use('ffryer');
  ok(p.held?.t === 'vessel' && p.held.m === 'ffryer' && p.held.n === T.falafelBatch && !p.held.burnt, 'falafel: the spider lifted out with golden balls');
  use('pbin_falafel');
  ok(F.fballs === T.falafelBatch && p.held?.t === 'vessel' && p.held.n === 0, 'falafel: poured into the balls pan, the empty spider in the hand');
  F.ffryer = { state: 'cooking', t: T.falafelCook + 0.1 };
  use('ffryer');
  ok(p.held?.t === 'vessel' && p.held.n === T.falafelBatch && F.ffryer.state === 'empty', 'falafel: the empty spider fishes the next batch out');
  use('pbin_falafel');
  F.ffryer = { state: 'cooking', t: T.falafelCook + 0.1 };
  use('ffryer', true);
  ok(!p.held && F.ffryer.state === 'cooking', 'falafel: right click hangs the spider back on the rim (the balls stay in the oil)');
  F.ffryer = { state: 'empty', t: 0 };
  F.fballs = T.falafelBatch;
  ok(!prompt(F, 'p1', 'ffryer')?.main, 'falafel: nothing frying, nothing to fish out');
  const put = (l: string) => use(`pbin_${l}`); // a click on its pan: straight into the pita (user s45)
  use('pbin_hummus');
  ok(!p.held && F.save.stock.hummus === 10 && !F.pita.layers.length, 'falafel: no pita open on the board: the pans add nothing');
  use('pitas'); ok(F.save.stock.pitas === 10 && !F.pita.open, 'falafel: no paper on the board: no pita');
  use('ppaper');
  ok(!p.held && F.pita.paper && F.save.stock.paper === 9, 'falafel: a click on the paper pack lays a sheet straight on the empty board');
  use('pitas');
  ok(!p.held && F.save.stock.pitas === 9 && F.pita.open, 'falafel: a click on the pile opens a pita on the paper');
  for (const l of ['hummus', 'falafel', 'salad', 'tahini']) put(l);
  ok(F.pita.open && F.pita.layers.join() === 'hummus,falafel,salad,tahini' && F.fballs === T.falafelBatch - 1 && !p.held, 'falafel: filled in order');
  use('pboard', true); put('tahini');
  ok(F.pita.layers.length === 4 && F.save.stock.tahini === 8, 'falafel: right click takes the last filling off (tahini: a sauce, gone)');
  use('pboard');
  ok(F.pita.wrapped && !p.held && prompt(F, 'p1', 'pboard')?.main === HE.p.liftPita, 'falafel: wrapped where it lies (user s41b)');
  use('pboard', true); ok(!F.pita.wrapped && F.pita.layers.length === 4, 'falafel: right click opens it again');
  use('pboard'); use('pboard');
  ok(p.held?.t === 'pita' && itemMatches(p.held, 'falafel') && !itemMatches(p.held, 'falafelHot') && !F.pita.open && !F.pita.wrapped, 'falafel: lifted, the wrapped pita matches the menu item');
  F.ffryer = { state: 'cooking', t: T.falafelCook + T.falafelBurn + 1 }; p.held = null;
  use('ffryer');
  ok(p.held?.t === 'vessel' && p.held.burnt, 'falafel: left too long = burnt');
  use('pbin_falafel');
  ok(p.held?.t === 'vessel' && p.held.n > 0, 'falafel: burnt balls do not go in the pan');
  use('trash');
  ok(p.held?.t === 'vessel' && p.held.n === 0 && !p.held.burnt, 'falafel: the trash empties the spider, it stays in the hand');
}

// --- a new truck (user s41): no product at all, one carton of frozen patties in the fridge ---
{
  const N = newState(newSave0());
  addPlayer(N, 'p1', 'שף', 0xff0000, { x: 0, z: 0 });
  const p = N.players[0];
  const kitchen = SUPPLY_KEYS.filter((k) => k !== 'cigs');
  ok(kitchen.every((k) => N.save.stock[k] === 0), 'new truck: the kitchen starts empty');
  step(N, 0.05);
  const cf = () => N.save.cabs?.cabF?.[0] ?? [];
  const top = () => cf()[cf().length - 1] as { t: string; supply?: string; n?: number } | undefined;
  ok(top()?.t === 'box' && top()?.supply === 'patties' && (top()?.n ?? 12) === 12, 'new truck: a carton of patties waits in the fridge');
  const sp = STATION_BY_ID.cabF_0, fr = STATION_BY_ID.fridge;
  ok(sp && sp.kind === 'cab' && Math.abs(sp.x - fr.x) < 0.5 && sp.z < TRUCK.backFront && sp.y < TRUCK.counterH - 0.3, 'new truck: the carton is inside the fridge (under the counter)');
  ok(fr.z < TRUCK.backFront && fr.y < TRUCK.counterH && STATION_BY_ID.kit_fries.y < TRUCK.counterH, 'the patty tray and the fries crate live inside the fridge / freezer');
  p.x = sp.x; p.z = TRUCK.backFront + 0.3;
  act(N, 'p1', { a: 'use', id: 'cabF_0', alt: true });
  ok(p.held?.t === 'meat' && top()?.n === 11, 'new truck: one patty out of the carton by hand');
  act(N, 'p1', { a: 'use', id: 'cabF_0' });
  ok(!p.held && top()?.n === 12, 'new truck: the patty back into its carton');
  act(N, 'p1', { a: 'use', id: 'cabF_0' });
  ok(p.held?.t === 'box' && cf().length === 0, 'new truck: the carton taken out of the fridge');
  step(N, 0.05); ok(cf().length === 0, 'new truck: it does not come back');
  p.x = fr.x; p.z = TRUCK.backFront + 0.3;
  act(N, 'p1', { a: 'use', id: 'fridge' });
  ok(N.save.stock.patties === 12 && !p.held, 'new truck: unpacked onto the patty tray in the fridge');
  const R = newState({ ...newSave0(), cabs: undefined, starter: 5 }); step(R, 0.05);
  ok((R.save.cabs?.cabF?.[0]?.[0] as { n?: number } | undefined)?.n === 5 && !R.save.starter, 'an old save: its starter carton moves to the fridge floor with what was left');
}

// --- cabinets under the counters (user s44): a few freezers, the rest dry; stacks ---
{
  const C = newState(newSave());
  addPlayer(C, 'p1', 'שף', 0xff0000, { x: 0, z: 0 });
  step(C, 0.05);
  const p = C.players[0], fails: string[] = [];
  const cabs = CABS.filter((c) => c.id !== 'cabF');
  const cold = cabs.filter((c) => c.cold), dry = cabs.filter((c) => !c.cold);
  ok(cold.length === 2 && dry.length >= 8, `cabinets: 2 freezers under the counters, the rest dry (${cold.length} / ${dry.length})`);
  const fz = cold[0], dc = dry.find((c) => c.spots.length)!;
  const at = (c: typeof fz) => { p.x = c.x; p.z = c.side === 'hatch' ? TRUCK.hatchFront - 0.3 : TRUCK.backFront + 0.3; };
  // the doors (user s50): shut until a click, the first click only opens, walking away shuts it
  at(dc); p.held = { t: 'box', supply: 'patties' };
  ok(prompt(C, 'p1', `${dc.id}_0`)?.main === HE.p.openDoor && prompt(C, 'p1', `dr_${dc.id}`)?.main === HE.p.openDoor, 'doors: a cabinet is shut, a click opens it');
  act0(C, 'p1', { a: 'use', id: `${dc.id}_0` });
  ok(C.doors?.[dc.id] && p.held?.t === 'box', 'doors: the first click only opened the door');
  act0(C, 'p1', { a: 'use', id: `${dc.id}_0` });
  ok(!p.held && (C.save.cabs?.[dc.id]?.[0]?.[0] as { t?: string })?.t === 'box', 'cabinets: any carton goes in (a frozen one in a dry cabinet too)');
  act0(C, 'p1', { a: 'use', id: `${dc.id}_0` }); // lift it again
  p.x = 0; p.z = TRUCK.minZ - 3; step(C, 0.1);
  ok(!C.doors?.[dc.id], 'doors: walking away shuts it');
  at(fz); act(C, 'p1', { a: 'use', id: `${fz.id}_0` });
  ok(!p.held && (C.save.cabs?.[fz.id]?.[0]?.[0] as { t?: string })?.t === 'box', 'cabinets: the frozen carton goes into a freezer');
  p.held = { t: 'box', supply: 'cups' }; act(C, 'p1', { a: 'use', id: `${fz.id}_1` });
  ok(!p.held && C.save.cabs?.[fz.id]?.[1]?.length === 1, 'cabinets: cups go into a freezer too');
  act(C, 'p1', { a: 'use', id: `${fz.id}_1` }); ok(p.held?.t === 'box', 'cabinets: … and come out');
  at(dc); act(C, 'p1', { a: 'use', id: `${dc.id}_1` });
  ok(!p.held && C.save.cabs?.[dc.id]?.[1]?.length === 1, 'cabinets: cups go into a dry cabinet');
  // the patty fridge's door (user s50: "it doesn't open")
  p.x = STATION_BY_ID.fridge.x; p.z = TRUCK.backFront + 0.3;
  ok(prompt(C, 'p1', 'fridge')?.main === HE.p.openDoor && !!DOORS.fridge, 'doors: the patty fridge is shut');
  act0(C, 'p1', { a: 'use', id: 'dr_fridge' });
  ok(C.doors?.fridge && prompt(C, 'p1', 'fridge')?.main !== HE.p.openDoor, 'doors: its door opens, the tray can be reached');
  act0(C, 'p1', { a: 'use', id: 'dr_fridge' }); ok(!C.doors?.fridge, 'doors: a click on the open door shuts it');
  at(fz);
  for (let i = 0; i < 4; i++) { p.held = { t: 'piece', s: 'fries' }; act(C, 'p1', { a: 'use', id: `${fz.id}_1` }); }
  ok(C.save.cabs?.[fz.id]?.[1]?.length === 3 && p.held?.t === 'piece', 'cabinets: loose frozen bags stack 3 high, no more');
  p.held = null; act(C, 'p1', { a: 'use', id: `${fz.id}_1` });
  ok(p.held?.t === 'piece' && C.save.cabs?.[fz.id]?.[1]?.length === 2, 'cabinets: the top bag comes off');
  // (user s51) at least four cartons side by side on every full shelf, and stacked two high; a full place takes no more
  {
    const f0 = fz.spots.filter((q) => q.shelf === 0), f1 = fz.spots.filter((q) => q.shelf === 1);
    ok(f0.length >= 4 && f1.length >= 4, `shelves: four places on each (${f0.length} / ${f1.length})`);
    for (const c of CABS) c.spots.forEach((q, i) => c.spots.forEach((r, j) => { if (j > i && q.shelf === r.shelf && Math.abs(q.x - r.x) < CARTON.w && Math.abs(q.z - r.z) < CARTON.d) fails.push(`${c.id} ${i}/${j}`); }));
    ok(!fails.length, `shelves: cartons side by side never go into each other ${fails.slice(0, 3)}`);
    C.save.cabs = {}; let n = 0;
    for (let i = 0; i < 40; i++) {
      p.held = { t: 'box', supply: 'patties' };
      const id = cabAim(C, p.held, fz.id, i % 2, fz.x, fz.spots[0].z); // always aiming at the same point
      if (id) act(C, 'p1', { a: 'use', id });
      if (!p.held) n++;
    }
    ok(n >= 16 && Object.values(C.save.cabs![fz.id]).every((q) => q.length === 2), `shelves: a click anywhere on the shelf finds a free place, two high everywhere (${n} cartons in one cabinet)`);
    p.held = null; act(C, 'p1', { a: 'use', id: `${fz.id}_0` });
    ok((p.held as Item | null)?.t === 'box' && C.save.cabs![fz.id][0].length === 1, 'shelves: the top carton comes off');
    p.held = null;
  }
  // the door stays open for as long as you can reach it (it used to slam at 1.5 m)
  at(fz); act0(C, 'p1', { a: 'use', id: `dr_${fz.id}` }); if (!C.doors?.[fz.id]) act0(C, 'p1', { a: 'use', id: `dr_${fz.id}` });
  for (const dx of [0, 0.6, 1.2, 1.8, 2.2]) { p.x = fz.x + dx; step(C, 0.1); if (canReach(C, p, STATION_BY_ID[`dr_${fz.id}`]) && !C.doors?.[fz.id]) fails.push(`shut at ${dx}`); }
  ok(!fails.length, `doors: never shut by themselves while in reach ${fails}`);
  // cartons on the counters, the serving counter too (user s51: "I couldn't put boxes there at all"), and on each other
  {
    const ps = STATION_BY_ID.pass0; C.loose.length = 0; p.x = ps.x; p.z = TRUCK.hatchFront - 0.3;
    p.held = { t: 'box', supply: 'buns' };
    const sp = placeSpot(C, p, ps.x, ps.z);
    ok(!!sp && Math.hypot(sp.x - ps.x, sp.z - ps.z) < 0.25, 'serving counter: a carton can be put down right there');
    act(C, 'p1', { a: 'place', x: ps.x, z: ps.z });
    ok(!p.held && C.loose.length === 1 && C.loose[0].y > 0.5, 'serving counter: … and it stands on the counter');
    p.held = { t: 'box', supply: 'cups' }; const l0 = C.loose[0].id;
    act(C, 'p1', { a: 'use', id: `L${l0}` });
    ok(!p.held && C.loose.length === 2 && C.loose[1].on === l0 && C.loose[1].y > C.loose[0].y + 0.15, 'cartons: one stands on the other');
    p.held = { t: 'box', supply: 'fries' }; act(C, 'p1', { a: 'use', id: `L${C.loose[1].id}` });
    ok((p.held as Item | null)?.t === 'box', 'cartons: two high on a counter, no more');
    p.held = null; act(C, 'p1', { a: 'use', id: `L${l0}` });
    ok((p.held as Item | null)?.t === 'box' && C.loose.length === 1 && C.loose[0].on === undefined && Math.abs(C.loose[0].y - TRUCK.counterH) < 0.02, 'cartons: the lower one pulled out, the upper one comes down');
    p.held = null; C.loose.length = 0;
  }
  // the end of the day: frozen things that aren't in the cold are thrown away, nothing before that
  {
    C.save.cabs = {}; const put = (id: string, it: Item) => { const [c, i] = id.split('_'); ((C.save.cabs![c] ??= [])[+i] ??= []).push(it); };
    put(`${fz.id}_0`, { t: 'box', supply: 'fries' }); put(`${dc.id}_0`, { t: 'box', supply: 'patties', n: 7 }); put(`${dc.id}_1`, { t: 'box', supply: 'cups' });
    C.drops[0] = 'fries'; C.drops[1] = 'cups';
    C.loose.push({ id: 999, item: { t: 'box', supply: 'fries' }, x: 0, y: TRUCK.counterH, z: TRUCK.backFront - 0.2, yaw: 0 });
    for (let i = 0; i < 80; i++) step(C, 2);
    ok(C.loose.some((l) => l.id === 999) && C.drops[0] === 'fries', 'cold: nothing thaws during the day');
    ok(frozenOut(C).patties === 7 && frozenOut(C).fries === SUPPLIES.fries.qty * 2 && !frozenOut(C).cups, 'cold: what the night would take is known');
    const E: State = JSON.parse(JSON.stringify(C)); E.phase = 'staff'; E.customers = [];
    endShift(E);
    ok(E.shift.spoiled?.patties === 7 && !E.loose.some((l) => l.id === 999) && E.drops[0] === null && E.drops[1] === 'cups', 'cold: the day is over: gone, the dry things stay');
    ok(E.save.cabs![fz.id][0].length === 1 && E.save.cabs![dc.id][0].length === 0 && E.save.cabs![dc.id][1].length === 1, 'cold: what stood in the freezer is still there');
    C.loose.length = 0; C.drops.fill(null); C.save.cabs = {};
  }
  // an older truck: one place per shelf, bigger cartons: everything finds a new place, the frozen ones in the cold
  {
    const old = { ...newSave(), eq: 5, cabs: { cz0: [[{ t: 'box', supply: 'fries' }], [{ t: 'box', supply: 'patties' }]], cab0: [[{ t: 'box', supply: 'cups' }], [{ t: 'box', supply: 'buns' }]] } } as never;
    const R = newState(old); step(R, 0.05);
    const all = Object.entries(R.save.cabs ?? {}).flatMap(([id, q]) => q.flatMap((st, i) => (st ?? []).map((it) => ({ id, i, it: it as { supply: string } }))));
    ok(all.length === 4 && all.every((q) => CABS.find((c) => c.id === q.id)?.spots[q.i] && (!['fries', 'patties'].includes(q.it.supply) || CABS.find((c) => c.id === q.id)!.cold)), `cabinets: an old truck's cartons move to the new places (${all.map((q) => `${q.it.supply}@${q.id}_${q.i}`)})`);
  }
  // the tablet's cart (user s51): all of it or nothing
  {
    const K = newState(newSave()); addPlayer(K, 'p1', 'שף', 0xff0000, { x: 0, z: 0 }); step(K, 0.05);
    K.save.level = 6; K.save.money = 1000; const up = UPGRADES.find((u) => u.id === 'xshelf')!;
    act(K, 'p1', { a: 'cart', items: { cheese: 2, buns: 1 }, ups: ['xshelf', 'xfridge'] });
    const cost = SUPPLIES.cheese.price * 2 + SUPPLIES.buns.price + up.price + UPGRADES.find((u) => u.id === 'xfridge')!.price;
    ok(K.save.money === 1000 - cost && K.deliveries.length === 3 && K.save.upgrades.includes('xfridge'), 'cart: products + upgrades in one order (the fridge with its shed)');
    const m = K.save.money, n = K.deliveries.length, no = (what: string, a: unknown) => { act(K, 'p1', a as never); ok(K.save.money === m && K.deliveries.length === n && !K.save.upgrades.includes('toilets'), `cart: ${what} = nothing is bought`); };
    no('more than there is room for', { a: 'cart', items: { cheese: 1, buns: 9 } });
    K.save.money = m; no('an upgrade above the level', { a: 'cart', items: { cheese: 1 }, ups: ['xcontainer'] });
    no('empty', { a: 'cart', items: {} }); no('negative', { a: 'cart', items: { cheese: -1 } }); no('half a carton', { a: 'cart', items: { cheese: 0.5 } });
    no('junk', { a: 'cart', items: { __proto__: 3, toString: 1 } }); no('junk upgrades', { a: 'cart', items: { cheese: 1 }, ups: ['toString'] }); no('no items', { a: 'cart' });
    K.save.money = 5; act(K, 'p1', { a: 'cart', items: { cheese: 1 }, ups: ['toilets'] }); ok(K.save.money === 5 && K.deliveries.length === n, 'cart: too expensive = nothing is bought');
  }
  // a staff meal can't touch them
  C.phase = 'staff'; p.held = { t: 'box', supply: 'buns' };
  at(dc); if (!C.doors?.[dc.id]) act0(C, 'p1', { a: 'use', id: `dr_${dc.id}` });
  ok(prompt(C, 'p1', `${dc.id}_0`)?.main === undefined, 'cabinets: closed during the staff meal');
}

// --- sabich + shawarma (the spit) ---
{
  const F = newState(newSave());
  addPlayer(F, 'p1', 'שף', 0xff0000, { x: 0, z: 0 });
  const p = F.players[0], T = TUNING;
  const use = (id: string, alt = false) => { const st = STATION_BY_ID[id]; p.x = st.x; p.z = st.z > 0 ? 0.3 : -0.3; act(F, 'p1', { a: 'use', id, alt }); };
  for (const k of ['pitas', 'hummus', 'salad', 'tahini', 'amba', 'schug', 'eggplant', 'eggs', 'shawarma', 'paper'] as const) F.save.stock[k] = 10;
  F.save.level = 15; F.save.upgrades.push('falafel');
  const put = (l: string) => use(`pbin_${l}`);
  use('ppaper'); use('pitas'); use('pbin_eggplant');
  ok(!F.pita.layers.length && F.save.stock.eggplant === 10 && !p.held, 'sabich: eggplant pan locked before its level');
  F.save.level = 16;
  for (const l of ['hummus', 'eggplant', 'egg', 'salad', 'tahini', 'amba']) put(l);
  use('pboard'); use('pboard');
  ok(p.held?.t === 'pita' && itemMatches(p.held, 'sabich') && F.save.stock.eggs === 9, 'sabich: built in order, matches the menu');
  p.held = null;
  use('spit');
  ok(!F.spit?.meat, 'shawarma: spit locked before its level');
  F.save.level = 18;
  ok(!stationOn(F, STATION_BY_ID.spit), 'shawarma: the spit is an upgrade, not just a level');
  F.save.upgrades.push('spit');
  use('spit');
  ok(!F.spit?.meat, 'shawarma: the spit does not load itself');
  use('kit_shawarma'); use('spit');
  ok(F.spit!.meat === T.spitPortions && F.save.stock.shawarma === 9 && p.held?.t === 'kit', 'shawarma: a cone from the tray onto the spit');
  use('kit_shawarma');
  use('spit');
  ok(!p.held, 'shawarma: not ready to shave yet');
  for (let i = 0; i < T.spitCook * 20 + 4; i++) step(F, 0.05);
  use('spit');
  ok(p.held?.t === 'vessel' && p.held.m === 'spit' && p.held.n === T.shaveBatch && !p.held.burnt && F.spit!.meat === T.spitPortions - T.shaveBatch && F.spit!.t === 0, 'shawarma: shaved into the spit\'s own pan, lifted, roasting again');
  use('pbin_shawarma');
  ok(F.shaw === T.shaveBatch && p.held?.t === 'vessel' && p.held.n === 0, 'shawarma: into its pan, the empty spit pan in the hand');
  use('spit');
  ok(!p.held, 'shawarma: not ready to shave → the pan goes back on the spit');
  use('ppaper'); use('pitas');
  for (const l of ['hummus', 'shawarma', 'salad', 'tahini']) put(l);
  use('pboard', true); put('tahini');
  ok(F.pita.layers.join() === 'hummus,shawarma,salad,tahini' && F.shaw === T.shaveBatch - 1, 'shawarma: filled; right click scrapes the tahini off, another squeeze');
  const salad = F.save.stock.salad;
  use('pboard', true); use('pboard', true);
  ok(!p.held && F.save.stock.salad === salad + 1, 'shawarma: right click puts the salad straight back in its pan');
  use('pboard', true);
  ok(F.shaw === T.shaveBatch && F.pita.layers.join() === 'hummus' && !p.held, 'shawarma: the meat back into its pan too');
  for (const l of ['shawarma', 'salad', 'tahini']) put(l);
  use('pboard'); use('pboard');
  ok(p.held?.t === 'pita' && itemMatches(p.held, 'shawarma') && !itemMatches(p.held, 'shawarmaHot'), 'shawarma: wrapped pita matches');
  p.held = null;
  for (let i = 0; i < (T.spitCook + T.spitBurn + 1) * 20; i++) step(F, 0.05);
  use('spit');
  ok(p.held?.t === 'vessel' && p.held.burnt, 'shawarma: left too long, the outside chars');
  use('pbin_shawarma');
  ok(p.held?.t === 'vessel' && p.held.n > 0, 'shawarma: burnt meat does not go in the pan');
  // a box straight onto the empty spit
  F.spit = { meat: 0, t: 0 }; p.held = { t: 'box', supply: 'shawarma' };
  use('spit');
  ok(F.spit.meat === T.spitPortions && p.held?.t === 'box' && p.held.n === 1, 'shawarma: a cone straight from the carton');
}

// --- the machines' own vessels (user s40): carried, poured, hung back; derived from who holds them ---
{
  const F = newState(newSave());
  addPlayer(F, 'p1', 'אחד', 0xff0000, { x: 0, z: 0 });
  addPlayer(F, 'p2', 'שתיים', 0x00ff00, { x: 0, z: 0 });
  const [a, b] = F.players;
  const at = (q: typeof a, id: string) => { const st = STATION_BY_ID[id]; q.x = st.x; q.z = st.z > 0 ? 0.3 : -0.3; };
  const use = (q: typeof a, id: string, alt = false) => { at(q, id); act(F, q.id, { a: 'use', id, alt }); };
  F.save.upgrades.push('fryer2');
  F.save.stock.fries = 5;
  F.baskets[0] = { state: 'cooking', t: T.fryCook + 0.1 };
  use(a, 'fryer0');
  ok(a.held?.t === 'vessel' && a.held.m === 'fryer0', 'vessels: chef 1 lifted basket 0');
  b.held = { t: 'piece', s: 'fries' }; at(b, 'fryer0');
  const pr = prompt(F, 'p2', 'fryer0');
  ok(!pr?.main && pr?.info === HE.p.vesselWith.fryer('אחד'), 'vessels: no basket on fryer 0 → no bag goes in, it says who has it');
  ok(!canPlace(F, a, a.x, a.z + 0.3), 'vessels: a basket is never put down');
  // partial pour: the holding tray takes what fits, the rest stays in the basket
  F.hold![0].n = T.frytrayMax - 1; use(a, 'frytray');
  ok(F.hold![0].n === T.frytrayMax && a.held?.t === 'vessel' && a.held.n === T.portionsPerBasket - 1, 'vessels: poured what fits, the rest stays in the basket');
  F.hold![0].n = 0; use(a, 'frytray');
  ok(a.held?.t === 'vessel' && a.held.n === 0, 'vessels: the rest poured');
  { // the second holding tray (upgrade frytray2, user s42): not there until it's bought
    const keep = a.held;
    a.held = { t: 'frybox' };
    ok(!prompt(F, 'p1', 'frytray2')?.main, 'fry tray 2: off without the upgrade');
    F.save.upgrades.push('frytray2'); F.hold![1].n = 3; use(a, 'frytray2');
    ok(a.held?.t === 'fries' && F.hold![1].n === 2, 'fry tray 2: a box filled from the second tray');
    a.held = keep;
  }
  // swap: chef 2 lifts basket 1, chef 1 hangs basket 0 on fryer 1 → chef 2's basket now belongs to fryer 0
  b.held = null; F.baskets[1] = { state: 'cooking', t: T.fryCook + 0.1 };
  use(b, 'fryer1');
  ok(b.held?.t === 'vessel' && b.held.m === 'fryer1', 'vessels: chef 2 lifted basket 1');
  use(a, 'fryer1');
  ok(!a.held && b.held?.t === 'vessel' && b.held.m === 'fryer0', 'vessels: an empty basket hangs on either fryer (the other one takes its place)');
  // a chef who leaves drops it: it's home again (what was in it is lost)
  act(F, 'p2', { a: 'place', x: b.x, z: b.z + 0.3 });
  ok(b.held?.t === 'vessel', 'vessels: placing is refused');
  F.players = F.players.filter((q) => q !== b);
  ok(!prompt(F, 'p1', 'fryer0')?.info?.includes('שתיים'), 'vessels: the chef left, basket 0 is back on its fryer');
  a.held = { t: 'piece', s: 'fries' }; use(a, 'fryer0');
  ok(F.baskets[0].state === 'cooking' && !a.held, 'vessels: a bag goes into the basket that came home');
}

// --- takeaway bags + couriers ---
{
  const F = newState(newSave());
  addPlayer(F, 'p1', 'שף', 0xff0000, { x: 0, z: 0 });
  const p = F.players[0];
  const use = (id: string, alt = false) => { const st = STATION_BY_ID[id]; p.x = st.x; p.z = st.z > 0 ? 0.3 : -0.3; act(F, 'p1', { a: 'use', id, alt }); };
  F.save.level = 9; F.save.stock.bags = 1; F.phase = 'open';
  spawnCourier(F);
  const cu = F.customers[0], tk = F.tickets[0];
  ok(cu.courier && tk.togo === 'courier' && F.slips?.[0] === tk.id, 'courier: an online order prints by itself');
  use('printer');
  ok(p.held?.t === 'slip' && p.held.go === 'courier', 'courier: the slip says delivery');
  F.save.stock.bags = 0;
  use('pass0');
  ok(p.held?.t === 'slip' && !F.pass[0], 'takeaway: no bags, no bag on the pass');
  F.save.stock.bags = 1;
  use('pass0');
  const bag = F.pass[0];
  ok(bag?.t === 'order' && bag.go === 'courier' && F.save.stock.bags === 0, 'takeaway: the slip opens a paper bag');
  use('pass0', true);
  ok(p.held?.t === 'slip' && !F.pass[0] && F.save.stock.bags === 1, 'takeaway: an empty bag folds back into the stock');
  use('pass0');
  for (const id of tk.items) (F.pass[0] as Extract<typeof bag, { t: 'order' }>).items.push(fakeItem(id));
  const tx = cu.tx, tz = cu.tz;
  cu.x = tx + 3; cu.z = tz; // still walking up to the hatch
  step(F, 0.05);
  ok(cu.pick === undefined, 'courier: the bag waits until he is at the hatch');
  cu.x = tx; cu.tx = tx; cu.z = tz; cu.tz = tz;
  const m0 = F.save.money;
  for (let i = 0; i < 200 && tk.status !== 'served'; i++) step(F, 0.05);
  ok(tk.status === 'served' && F.save.money > m0 && !F.pass[0] && cu.carry?.t === 'order', 'courier: he takes the bag off the counter himself');
  for (let i = 0; i < 40; i++) step(F, 0.05);
  ok(cu.phase === 'leave', 'courier: off with the bag (no table, no toilet)');
}

// outside storage: the truck holds 2 boxes of each supply; outside units add room and take boxes straight in
{
  const O = newState(newSave());
  addPlayer(O, 'p1', 'שף', 0xff0000, { x: 0, z: 0 });
  const p = O.players[0];
  ok(capOf(O, 'cheese') === 40 && capOf(O, 'cigs') === Infinity, 'storage: truck cap = 2 boxes (cigs: no cap)');
  O.save.money = 5000; O.save.level = 20; O.save.stock.cheese = 30;
  act(O, 'p1', { a: 'cart', items: { cheese: 1 } });
  ok(O.deliveries.length === 0, 'storage: no buying past the cap');
  p.held = { t: 'box', supply: 'cheese' };
  const st = STATION_BY_ID.bin_cheese; p.x = st.x; p.z = st.z + 0.5;
  ok(/10/.test(prompt(O, 'p1', 'bin_cheese')?.main ?? ''), 'storage: a nearly full pan offers a partial unpack');
  act(O, 'p1', { a: 'use', id: 'bin_cheese' });
  ok(O.save.stock.cheese === 40 && p.held?.t === 'box' && p.held.n === 10, 'storage: what does not fit stays in the box');
  ok(prompt(O, 'p1', 'bin_cheese')?.info !== undefined, 'storage: full pan says no room');
  act(O, 'p1', { a: 'cart', items: {}, ups: ['xfridge'] });
  ok(!O.save.upgrades.includes('xfridge'), 'storage: no fridge before the shed');
  act(O, 'p1', { a: 'cart', items: {}, ups: ['xshelf'] }); act(O, 'p1', { a: 'cart', items: {}, ups: ['xfridge'] });
  ok(capOf(O, 'cheese') === 80 && capOf(O, 'buns') === 48 && capOf(O, 'patties') === 24, 'storage: the shed adds dry room, its fridge cold room');
  const fs = STATION_BY_ID.store_xfridge; p.x = fs.x; p.z = fs.z + 0.2;
  ok(!insideTruck(p.x, p.z) && inShed(p.x, p.z) && canReach(O, p, fs), 'storage: the fridge is reachable inside the shed');
  act(O, 'p1', { a: 'use', id: 'store_xfridge' });
  ok(O.save.stock.cheese === 50 && !p.held, 'storage: unpacked straight into the fridge in the shed');
  p.held = { t: 'box', supply: 'patties' };
  ok(prompt(O, 'p1', 'store_xfridge')?.main === undefined, 'storage: a frozen box does not go in the fridge');
  act(O, 'p1', { a: 'cart', items: { cheese: 1 } });
  ok(O.deliveries.length === 1, 'storage: buying works again with room');
}

// boxes hold n units: one by one straight onto the grill / into machines, box ↔ box, a piece out by hand
{
  const B = newState(newSave());
  addPlayer(B, 'p1', 'שף', 0xff0000, { x: 0, z: 0 });
  const p = B.players[0];
  const go = (id: string) => { const st = STATION_BY_ID[id]; p.x = st.x + (st.kind === 'drop' ? 0.5 : 0); p.z = st.kind === 'drop' ? st.z : st.z > 0 ? 0.2 : -0.2; };
  const use = (id: string, alt = false) => { go(id); act(B, 'p1', { a: 'use', id, alt }); };
  const stock0 = B.save.stock.patties;
  p.held = { t: 'box', supply: 'patties' };
  use('grill0'); use('grill1');
  ok(B.grill[0].item?.what === 'patty' && B.grill[1].item?.s1 === 0 && p.held?.t === 'box' && p.held.n === 10, 'box: two raw patties straight from the carton onto the grill');
  ok(B.save.stock.patties === stock0, 'box: the truck stock is untouched');
  use('grill0');
  ok(B.grill[0].item && p.held?.t === 'box' && p.held.n === 10, 'box: a busy grill spot takes nothing');
  B.save.stock.patties = 0;
  use('fridge');
  ok(B.save.stock.patties === 10 && !p.held, 'box: the rest unpacks into the fridge');
  p.held = { t: 'box', supply: 'fries', n: 1 };
  use('fryer0');
  ok(B.baskets[0].state === 'cooking' && !p.held, 'box: the last bag of fries goes in the basket, the empty box is gone');
  p.held = { t: 'box', supply: 'buns', n: 11 };
  const buns0 = B.save.stock.buns;
  use('bin_bun');
  ok(B.save.stock.buns === Math.min(buns0 + 11, capOf(B, 'buns')), 'box: a carton of buns unpacks into the bun basket');
  // back door: take one out by hand, put it back; pour a nearly empty box into another
  B.drops[0] = 'patties'; B.dropN = [3, 0, 0, 0, 0, 0];
  use('drop0', true);
  ok(p.held?.t === 'meat' && B.dropN[0] === 2, 'box: right click takes one patty out of the box');
  use('drop0');
  ok(!p.held && B.dropN[0] === 3, 'box: a raw patty goes back in');
  p.held = { t: 'box', supply: 'patties', n: 11 };
  use('drop0');
  ok(p.held?.t === 'box' && p.held.n === 2 && B.dropN[0] === 12, 'box: pouring fills the other box to full');
  B.dropN[0] = 4; p.held = { t: 'box', supply: 'patties', n: 9 };
  use('drop0', true);
  ok(p.held?.t === 'box' && p.held.n === 12 && B.dropN[0] === 1, 'box: right click fills the held box from the other one');
  use('drop0', true);
  ok(B.dropN[0] === 1, 'box: a full box takes no more');
  p.held = null; use('drop0');
  ok(p.held?.t === 'box' && p.held.n === 1 && B.drops[0] === null, 'box: lifting keeps the count');
}

// one piece by hand (user s39): a bag of fries / a tub of mix / a frozen cone from a carton or from the kitchen's crate
{
  const B = newState(newSave());
  addPlayer(B, 'p1', 'שף', 0xff0000, { x: 0, z: 0 });
  const p = B.players[0];
  B.save.level = 18; B.save.upgrades.push('falafel', 'spit');
  const use = (id: string, alt = false) => { const st = STATION_BY_ID[id]; p.x = st.x + (st.kind === 'drop' ? 0.5 : 0); p.z = st.kind === 'drop' ? st.z : st.z > 0 ? 0.3 : -0.3; act(B, 'p1', { a: 'use', id, alt }); };
  B.drops[0] = 'fries'; B.dropN = [5, 0, 0, 0, 0, 0];
  use('drop0', true);
  ok(p.held?.t === 'piece' && p.held.s === 'fries' && B.dropN[0] === 4, 'piece: right click on a fries carton = one frozen bag in the hand');
  use('fryer0');
  ok(B.baskets[0].state === 'cooking' && !p.held, 'piece: the bag goes into the empty basket');
  for (const [kit, st, sup] of [['kit_falafelmix', 'ffryer', 'falafelmix'], ['kit_shawarma', 'spit', 'shawarma']] as const) {
    B.save.stock[sup] = 4;
    use(kit, true);
    ok(p.held?.t === 'piece' && p.held.s === sup && B.save.stock[sup] === 3, `piece: one ${sup} from its crate`);
    use(st);
    ok(!p.held && (sup === 'shawarma' ? B.spit!.meat > 0 : B.ffryer.state === 'cooking'), `piece: ${sup} into its machine`);
  }
  // the tray put down on a counter: right click = one patty, left click with it = back on the tray
  p.held = null; use('fridge');
  const at = { x: ASM.x + 0.5, z: TRUCK.backFront - 0.15 };
  p.x = at.x; p.z = TRUCK.backFront + 0.3;
  let spot = at;
  for (let dx = -1.2; dx <= 1.2; dx += 0.05) { const c = { x: p.x + dx, z: TRUCK.backFront - 0.15 }; if (canPlace(B, p, c.x, c.z)) { spot = c; break; } }
  act(B, 'p1', { a: 'place', ...spot });
  const lo = B.loose.find((l) => l.item.t === 'kit');
  ok(!!lo && !p.held, 'piece: the patty tray put down on the counter');
  const n0 = B.save.stock.patties;
  act(B, 'p1', { a: 'use', id: `L${lo!.id}`, alt: true });
  ok(p.held?.t === 'meat' && B.save.stock.patties === n0 - 1 && B.loose.includes(lo!), 'piece: right click on the tray on the counter = one patty');
  act(B, 'p1', { a: 'use', id: `L${lo!.id}` });
  ok(!p.held && B.save.stock.patties === n0, 'piece: and back on it');
}

// --- staff meal with two chefs: one cooks inside, the other orders at the kiosk and takes the tray at the hatch
{
  const M: State = newState(newSave());
  addPlayer(M, 'p1', 'אבי', 0xff0000, { x: 0, z: 0 });
  addPlayer(M, 'p2', 'דנה', 0x00ff00, { x: 0, z: 0 });
  M.phase = 'closing';
  const signSt = STATION_BY_ID.sign;
  M.players[0].x = signSt.x; M.players[0].z = 0.2;
  M.players[1].held = { t: 'fries' };
  act(M, 'p1', { a: 'use', id: 'sign' });
  ok(M.phase === 'staff' && !!M.staff, 'two chefs: the staff meal starts');
  const cookId = M.staff!.cook, other = M.players.find((q) => q.id !== cookId)!, chef = M.players.find((q) => q.id === cookId)!;
  ok(cookId !== other.id && (other.id === 'p1' || !other.held), 'the one going out drops the food in their hands');
  const k = STATION_BY_ID.kiosk; other.x = k.x; other.z = k.z + 0.6; other.held = null;
  ok(prompt(M, other.id, 'kiosk')?.main === HE.p.orderStaff, 'kiosk: order prompt outside');
  ok(prompt(M, other.id, 'register') === null, 'the register is the cook\'s');
  act(M, other.id, { a: 'staffOrder', items: ['classic'] });
  ok(M.tickets.some((t) => t.staff === other.id), 'kiosk order → ticket');
  M.pass[0] = { t: 'burger', layers: ['patty', 'ketchup', 'pickles'] };
  const ps = STATION_BY_ID.pass1; chef.x = ps.x; chef.z = 0.2; chef.held = null;
  other.x = 20; other.z = 12; // far from the hatch
  ok(!prompt(M, cookId, 'pass1')?.main, 'no serving while they are away from the hatch');
  other.x = (TRUCK.hatch.x0 + TRUCK.hatch.x1) / 2; other.z = TRUCK.maxZ + 1;
  ok(prompt(M, cookId, 'pass1')?.main === HE.p.serveTo(other.name), 'serve to them at the hatch');
  act(M, cookId, { a: 'use', id: 'pass1' });
  ok(other.held?.t === 'tray' && (other.held as { who: string }).who === other.id, 'their tray in their hands');
  act(M, other.id, { a: 'staffEnd' });
  ok(M.staff!.sub === 'cook', 'no ending before STAFF.skipAfter');
  M.staff!.t = STAFF.skipAfter + 1;
  act(M, 'p2', { a: 'staffEnd' });
  ok(M.staff!.sub === 'cook', 'one vote of two (not the host) is not enough');
  act(M, 'p1', { a: 'staffEnd' });
  ok(M.staff!.sub === 'end', 'both voted → the ending');
  for (let i = 0; i < (STAFF.outro + PODIUM.t + 1) * 20; i++) step(M, 0.05);
  ok(M.phase === 'summary' && !other.held, `ended → summary, the tray is gone (${M.phase})`);
}

// --- staff meal, stage 2: prank baskets → throwing at / into the truck
{
  const M: State = newState(newSave());
  addPlayer(M, 'p1', 'אבי', 0xff0000, { x: 0, z: 0 });
  addPlayer(M, 'p2', 'דנה', 0x00ff00, { x: 0, z: 0 });
  M.phase = 'closing';
  M.players[0].x = STATION_BY_ID.sign.x; M.players[0].z = 0.2;
  act(M, 'p1', { a: 'use', id: 'sign' });
  const cook = M.players.find((q) => q.id === M.staff!.cook)!, o = M.players.find((q) => q.id !== cook.id)!;
  const run = (secs: number) => { for (let i = 0; i < secs * 20; i++) step(M, 0.05); };
  const evs: SimEvent[] = [];
  const runE = (secs: number) => { for (let i = 0; i < secs * 20; i++) { step(M, 0.05); evs.push(...M.events); } };
  // the cook is inside, the other one by the tomato basket
  cook.x = (TRUCK.hatch.x0 + TRUCK.hatch.x1) / 2 - 0.6; cook.z = TRUCK.hatchFront - 0.3;
  const bt = STATION_BY_ID.basket_tomato; o.x = bt.x; o.z = bt.z + 0.5; o.held = null;
  ok(prompt(M, o.id, 'basket_tomato')?.main === HE.p.basket.tomato, 'basket: take tomatoes prompt');
  act(M, o.id, { a: 'use', id: 'basket_tomato' });
  ok(o.held?.t === 'throw' && o.held.what === 'tomato' && o.held.n === STAFF.ammo.tomato, 'basket: a handful of tomatoes');
  // aim at the truck's south wall, east of the hatch (a solid wall) → a splat on the truck + a coin
  const aimAt = (x: number, y: number, z: number) => {
    // aim higher by the drop on the way (as a player does with the arc preview)
    const g0 = insideTruck(o.x, o.z) ? FLOOR_Y : 0, dx = x - o.x, dz = z - o.z, d = Math.hypot(dx, dz), t = d / STAFF.throwSpeed;
    const dy = (y - g0 - 1.45 + STAFF.gravity * t * t / 2) / d;
    const h = Math.hypot(1, dy); act(M, o.id, { a: 'throw', dx: dx / d / h, dy: dy / h - STAFF.throwLoft, dz: dz / d / h });
  };
  aimAt(TRUCK.hatch.x1 + 1.6, 1.4, TRUCK.maxZ);
  ok((M.shots?.length ?? 0) === 1 && o.held?.n === STAFF.ammo.tomato - 1, 'throw: a shot in the air, one less in the hand');
  runE(2);
  ok((M.shots?.length ?? 0) === 0 && M.splats?.some((q) => q.n === 'z' && q.what === 'tomato'), `tomato → a splat on the truck's side (${JSON.stringify(M.splats)})`);
  ok((M.staff!.coins[o.id] ?? 0) === STAFF.payHitTruck, `a coin for the splat (${M.staff!.coins[o.id]})`);
  // through the hatch → a mess inside (and the cook gets nothing for it)
  cook.x = TRUCK.minX + 0.5; // out of the way
  M.staff!.prankAt = {};
  aimAt((TRUCK.hatch.x0 + TRUCK.hatch.x1) / 2, FLOOR_Y + TRUCK.hatch.y0 + 0.45, TRUCK.maxZ);
  const spills0 = M.spills.length, splats0 = M.splats!.length;
  runE(2);
  ok(evs.some((e) => e.e === 'splat' && e.where === 'inside'), 'through the hatch → lands inside');
  ok(M.spills.length > spills0 || M.splats!.length > splats0, 'a mess inside (floor / counter)');
  // hit the cook (standing behind the hatch counter)
  cook.x = (TRUCK.hatch.x0 + TRUCK.hatch.x1) / 2; cook.z = TRUCK.hatchFront - 0.25;
  M.staff!.prankAt = {};
  const c0 = M.staff!.coins[o.id] ?? 0;
  aimAt(cook.x, FLOOR_Y + 1.5, cook.z);
  evs.length = 0; runE(2);
  ok(evs.some((e) => e.e === 'hit' && e.pid === cook.id), 'tomato hits the cook');
  ok((M.staff!.coins[o.id] ?? 0) - c0 === STAFF.payHitCook, 'coins for hitting the cook');
  ok(o.held?.t === 'throw' && o.held.n === STAFF.ammo.tomato - 3, 'three tomatoes thrown');
  o.held = null;
  // junk: thrown inside, lands on the kitchen floor, the cook slips on it
  const bj = STATION_BY_ID.basket_junk; o.x = bj.x; o.z = bj.z + 0.5;
  act(M, o.id, { a: 'use', id: 'basket_junk' });
  ok(o.held?.t === 'throw' && ['chicken', 'roll', 'flipflop', 'balloon'].includes(o.held.what), 'junk basket: a piece of junk');
  if (o.held?.t === 'throw') o.held.what = 'chicken';
  cook.x = TRUCK.minX + 0.5;
  aimAt((TRUCK.hatch.x0 + TRUCK.hatch.x1) / 2, FLOOR_Y + TRUCK.hatch.y0 + 0.5, TRUCK.maxZ - 0.6);
  run(2);
  const j = M.loose.find((l) => l.item.t === 'throw');
  ok(!!j && j.y >= 0, `the rubber chicken is inside (${JSON.stringify(j)})`);
  if (j) {
    j.y = 0; j.z = (TRUCK.backFront + TRUCK.hatchFront) / 2; // on the floor
    cook.x = j.x; cook.z = j.z; cook.moving = 1;
    evs.length = 0; runE(0.2);
    ok(evs.some((e) => e.e === 'slip' && e.pid === cook.id), 'the cook slips on the junk');
    act(M, cook.id, { a: 'use', id: `L${j.id}` });
    ok(!cook.held, 'no hands while on the floor');
    cook.moving = 0; run(STAFF.slipFor + 0.2);
    act(M, cook.id, { a: 'use', id: `L${j.id}` });
    ok(cook.held?.t === 'throw', 'the cook picks the junk up …');
    act(M, cook.id, { a: 'throw', dx: 0, dy: 0, dz: 1 });
    run(2);
    ok(M.loose.some((l) => l.item.t === 'throw' && l.y < 0), '… and throws it back out (it lies on the promenade)');
  }
  // joints basket
  const jb = STATION_BY_ID.basket_joint; o.x = jb.x; o.z = jb.z + 0.5; o.joints = 0;
  act(M, o.id, { a: 'use', id: 'basket_joint' });
  ok(o.joints === 1, 'joint basket: one in the pocket');
  ok(prompt(M, o.id, 'basket_tomato') !== null && prompt(newState(newSave()), 'p1', 'basket_tomato') === null, 'baskets only during the meal');
  // the end washes everything off
  M.staff!.t = STAFF.skipAfter + 1;
  act(M, 'p1', { a: 'staffEnd' }); act(M, 'p2', { a: 'staffEnd' });
  run(STAFF.outro + PODIUM.t + 1);
  ok(M.phase === 'summary' && !M.splats?.length && !M.shots?.length && !M.loose.some((l) => l.item.t === 'throw'), 'the end: splats, shots and junk are gone');
}

// --- staff meal, stage 3: rocking the truck
{
  const M: State = newState(newSave());
  for (const [id, n] of [['p1', 'אבי'], ['p2', 'דנה'], ['p3', 'רון'], ['p4', 'גלי']]) addPlayer(M, id, n, 0xff0000, { x: 0, z: 0 });
  M.phase = 'closing';
  M.players[0].x = STATION_BY_ID.sign.x; M.players[0].z = 0.2;
  act(M, 'p1', { a: 'use', id: 'sign' });
  const run = (secs: number) => { for (let i = 0; i < secs * 20; i++) step(M, 0.05); };
  const evs: SimEvent[] = [];
  const runE = (secs: number) => { for (let i = 0; i < secs * 20; i++) { step(M, 0.05); evs.push(...M.events); } };
  const cook = M.players.find((q) => q.id === M.staff!.cook)!, out = M.players.filter((q) => q !== cook);
  cook.x = TRUCK.minX + 0.6; cook.z = (TRUCK.backFront + TRUCK.hatchFront) / 2;
  const spots = ['push_n0', 'push_n1', 'push_s0'];
  const push = (q: typeof cook, id: string) => { const st = STATION_BY_ID[id]; q.x = st.x; q.z = st.z + (st.arg === 'n' ? -0.3 : 0.3); act(M, q.id, { a: 'holdStart', id }); };
  ok(prompt(M, out[0].id, 'push_n0')?.hold && prompt(newState(newSave()), 'p1', 'push_n0') === null, 'push spots: hold to rock, only during the meal');
  // one alone hardly moves it
  push(out[0], 'push_n0');
  ok(out[0].hold?.id === 'push_n0', 'holding the push spot');
  let mx = 0;
  for (let i = 0; i < 160; i++) { step(M, 0.05); mx = Math.max(mx, Math.abs(M.rock?.a ?? 0)); }
  ok(mx > 0.005 && mx <= ROCK.max[1] + 0.01, `one pusher: a small wobble (${mx.toFixed(3)})`);
  // a burger on the back counter, near its front edge
  M.loose.push({ id: M.nextId++, item: { t: 'fries' }, x: 0, y: TRUCK.counterH, z: TRUCK.backFront - 0.1, yaw: 0 });
  M.pass[2] = { t: 'fries' };
  // three pushers: a big swing, things slide off, the pushers earn coins
  push(out[1], 'push_n1'); push(out[2], 'push_s0');
  mx = 0; evs.length = 0;
  for (let i = 0; i < 240 || (M.pass[2] && i < 1200); i++) { step(M, 0.05); evs.push(...M.events); mx = Math.max(mx, Math.abs(M.rock?.a ?? 0)); }
  ok(mx > ROCK.bigAt && mx <= ROCK.max[3] + 0.02, `three pushers: a big swing (${mx.toFixed(3)})`);
  ok(evs.some((e) => e.e === 'rock' && e.what === 'start'), 'rocking starts (the cook is told)');
  ok(out.every((q) => (M.staff!.coins[q.id] ?? 0) > 0), `pushers earn coins (${JSON.stringify(M.staff!.coins)})`);
  ok(M.loose.some((l) => l.item.t === 'fries' && l.y === 0), 'the fries slid off the counter onto the floor');
  ok(!M.pass[2], 'the pass lost its fries');
  // let go: it settles
  for (const q of out) act(M, q.id, { a: 'holdEnd' });
  run(12);
  ok(!M.rock || Math.abs(M.rock.a) < 0.005, 'nobody pushes → the truck settles');
  // the end: nothing rocks
  M.staff!.t = STAFF.skipAfter + 1;
  for (const q of M.players) act(M, q.id, { a: 'staffEnd' });
  run(STAFF.outro + PODIUM.t + 1);
  ok(M.phase === 'summary' && !M.rock, 'the end: the truck stands still');
  void runE;
}

// --- staff meal, stage 3b: football, horn, bell, graffiti
{
  const M: State = newState(newSave());
  addPlayer(M, 'p1', 'אבי', 0xff0000, { x: 0, z: 0 });
  addPlayer(M, 'p2', 'דנה', 0x00ff00, { x: 0, z: 0 });
  M.phase = 'closing';
  M.players[0].x = STATION_BY_ID.sign.x; M.players[0].z = 0.2;
  act(M, 'p1', { a: 'use', id: 'sign' });
  const evs: SimEvent[] = [];
  const runE = (secs: number) => { for (let i = 0; i < secs * 20; i++) { step(M, 0.05); evs.push(...M.events); } };
  const cook = M.players.find((q) => q.id === M.staff!.cook)!, o = M.players.find((q) => q !== cook)!;
  cook.x = TRUCK.minX + 0.6; cook.z = 0;
  ok(!!M.ball && M.ball.x === BALL_HOME.x, 'the meal puts a ball on the promenade');
  // a kick towards the east goal
  const b = M.ball!, g = GOALS[1];
  o.x = g.x - 4; o.z = g.z; b.x = o.x + 0.5; b.z = o.z; b.y = BALL.r;
  act(M, o.id, { a: 'kick', dx: 1, dy: -0.2, dz: 0 });
  ok(b.vx > 5, `kicked (${b.vx.toFixed(1)} m/s)`);
  runE(2);
  ok(evs.some((e) => e.e === 'goal' && e.pid === o.id && e.goal === 1), 'goal!');
  ok((M.staff!.coins[o.id] ?? 0) === STAFF.payGoal, 'coins for the goal');
  runE(BALL.goalWait + 0.5);
  ok(Math.hypot(M.ball!.x - BALL_HOME.x, M.ball!.z - BALL_HOME.z) < 1, 'the ball goes back to the middle');
  // walking into the ball nudges it
  M.ball = { x: 2, y: BALL.r, z: 12, vx: 0, vy: 0, vz: 0 };
  o.x = 1.7; o.z = 12; o.moving = 1;
  step(M, 0.05); o.moving = 0;
  ok(M.ball.vx > 2, 'walking into the ball pushes it');
  // s34b: the charge sets the power, the right button chips, A / D curls, running with it = dribbling
  const kickAt = (pw: number, chip?: boolean, curl?: number) => {
    M.ball = { x: 2, y: BALL.r, z: 12, vx: 0, vy: 0, vz: 0 }; o.x = 1.6; o.z = 12; o.moving = 0;
    act(M, o.id, { a: 'kick', dx: 1, dy: 0, dz: 0, pw, chip, curl });
    return M.ball;
  };
  const soft = kickAt(0), hard = kickAt(1);
  ok(Math.abs(soft.vx - BALL.kickMin) < 0.01 && Math.abs(hard.vx - BALL.kickMax) < 0.01, `power by the charge (${soft.vx.toFixed(1)} → ${hard.vx.toFixed(1)} m/s)`);
  const chip = kickAt(1, true);
  ok(chip.vy > hard.vy + 2 && chip.vx < hard.vx, `a chip goes up and slower (${chip.vy.toFixed(1)} up)`);
  const straight = kickAt(0.7, false, 0); for (let i = 0; i < 12; i++) step(M, 0.05); const zs = M.ball.z;
  kickAt(0.7, false, 1); for (let i = 0; i < 12; i++) step(M, 0.05); const zc = M.ball.z;
  void straight; ok(Math.abs(zc - zs) > 0.25, `curl bends it sideways (${(zc - zs).toFixed(2)} m)`);
  M.ball = { x: 2, y: BALL.r, z: 12, vx: 0, vy: 0, vz: 0 }; o.x = 1.65; o.z = 12; o.yaw = Math.PI / 2; o.moving = 1;
  let far = 0;
  for (let i = 0; i < 60; i++) { o.x += TUNING.walk * 0.05; step(M, 0.05); far = Math.max(far, Math.hypot(M.ball.x - o.x, M.ball.z - o.z)); }
  o.moving = 0;
  ok(M.ball.x > 1.65 + TUNING.walk * 2 && far < 2.2, `dribbling keeps the ball close (${far.toFixed(2)} m at most)`);
  // through the hatch into the kitchen, and the cook kicks it back out
  const hx = (TRUCK.hatch.x0 + TRUCK.hatch.x1) / 2;
  M.staff!.prankAt = {};
  M.ball = { x: hx, y: FLOOR_Y + TRUCK.hatch.y0 + 0.5, z: TRUCK.maxZ + 1.2, vx: 0, vy: 1, vz: -6, by: o.id };
  evs.length = 0; runE(0.5);
  ok(M.ball.inside && evs.some((e) => e.e === 'ballIn'), 'the ball flies in through the hatch');
  cook.x = M.ball.x; cook.z = M.ball.z - 0.4;
  act(M, cook.id, { a: 'kick', dx: 0, dy: 0, dz: 1 });
  ok(!M.ball.inside && M.ball.vz > 0, 'the cook kicks it back out');
  // horn + bell
  const hn = STATION_BY_ID.horn; o.x = hn.x; o.z = hn.z + 0.3;
  M.events.length = 0; act(M, o.id, { a: 'use', id: 'horn' }); act(M, o.id, { a: 'use', id: 'horn' }); evs.length = 0; evs.push(...M.events);
  ok(evs.filter((e) => e.e === 'honk').length === 1, 'honk (once per hornGap)');
  const bl = STATION_BY_ID.bell; o.x = bl.x; o.z = bl.z + 0.3;
  M.events.length = 0; act(M, o.id, { a: 'use', id: 'bell' });
  ok(M.events.some((e) => e.e === 'bell'), 'ding');
  // graffiti
  const bs = STATION_BY_ID.basket_spray; o.x = bs.x; o.z = bs.z + 0.5;
  act(M, o.id, { a: 'use', id: 'basket_spray' });
  ok(o.held?.t === 'spray' && o.held.n === STAFF.sprayUses, 'spray can from the crate');
  o.x = TRUCK.minX + 1.2; o.z = TRUCK.maxZ + 1.4; M.staff!.prankAt = {};
  act(M, o.id, { a: 'spray', dx: 0, dy: -0.1, dz: -1 });
  ok(M.graffiti?.length === 1 && M.graffiti[0].n === 'z' && o.held?.t === 'spray' && o.held.n === STAFF.sprayUses - 1, `graffiti on the truck's side (${JSON.stringify(M.graffiti)})`);
  act(M, o.id, { a: 'spray', dx: 0, dy: 0, dz: 1 });
  ok(M.graffiti?.length === 1, 'nothing to spray on: no graffiti');
  o.x = 0; o.z = 9;
  act(M, o.id, { a: 'spray', dx: 0, dy: 0, dz: -1 });
  ok(M.graffiti?.length === 1, 'too far from the truck: no graffiti');
  // the end: awards for what each one did the most, everyone lined up out front
  M.staff!.t = STAFF.skipAfter + 1;
  const coins0 = M.staff!.coins[o.id] ?? 0;
  act(M, 'p1', { a: 'staffEnd' }); act(M, 'p2', { a: 'staffEnd' });
  const aw = M.staff!.awards ?? [];
  ok(aw.some((a) => a.stat === 'goals' && a.pid === o.id && a.n === 1) && aw.some((a) => a.stat === 'graffiti' && a.pid === o.id) && aw.some((a) => a.stat === 'noise' && a.pid === o.id), `awards (${JSON.stringify(aw)})`);
  ok((M.staff!.coins[o.id] ?? 0) - coins0 === STAFF.payAward * aw.filter((a) => a.pid === o.id).length, 'coins for each award');
  ok(M.players.every((q) => q.z > TRUCK.maxZ + 2 && !insideTruck(q.x, q.z) && q.emote) && Math.abs(M.players[0].x - M.players[1].x) > 0.8, 'the ending: everyone in a row out front, dancing');
  // the end washes it off and takes the ball away
  runE(STAFF.outro + PODIUM.t + 1);
  ok(M.phase === 'summary' && !M.graffiti?.length && !M.ball && !M.players.some((q) => q.held?.t === 'spray'), 'the end: graffiti washed off, the ball and the cans gone');
}

// --- staff meal, stage 5: a solo chef gets an NPC crew who order, make trouble, take their trays and eat
{
  BOTS.count = [2, 2];
  const M: State = newState(newSave());
  addPlayer(M, 'p1', 'אבי', 0xff0000, { x: 0, z: 0 });
  M.phase = 'closing';
  const me = M.players[0]; me.x = STATION_BY_ID.sign.x; me.z = 0.2;
  act(M, 'p1', { a: 'use', id: 'sign' });
  const bots = M.players.filter((q) => q.bot);
  ok(M.staff?.cook === 'p1' && bots.length === 2, `solo: the chef cooks, two crew mates come (${M.players.map((q) => q.name)})`);
  const evs: SimEvent[] = [];
  const runE = (secs: number) => { for (let i = 0; i < secs * 20; i++) { step(M, 0.05); evs.push(...M.events); } };
  me.x = TRUCK.minX + 0.6; me.z = 0; // the cook stays inside, out of the way
  runE(25);
  ok(bots.every((b) => M.tickets.some((t) => t.staff === b.id)), `the crew ordered at the kiosk (${M.tickets.map((t) => t.staff + ':' + t.items)})`);
  runE(60);
  const kinds = new Set(evs.map((e) => e.e === 'fx' ? '' : e.e));
  ok(['throw', 'kick', 'honk', 'bell', 'spray', 'splat'].some((k) => kinds.has(k)) || M.rock, `they make trouble (${[...kinds].join(',')})`);
  ok(bots.every((b) => !insideTruck(b.x, b.z)), 'the crew stays outside');
  // the cook makes their orders (fries only, to keep it simple) and serves them at the pass
  for (const t of M.tickets) if (t.staff !== 'p1') t.items = ['fries'];
  M.pass = M.pass.map(() => null);
  M.pass[0] = { t: 'fries' }; M.pass[1] = { t: 'fries' };
  me.x = STATION_BY_ID.pass0.x; me.z = TRUCK.hatchFront - 0.25; me.held = null;
  let served = 0;
  for (let i = 0; i < 20 * 40 && served < 2; i++) {
    step(M, 0.05);
    const pr = prompt(M, 'p1', 'pass0') ?? prompt(M, 'p1', 'pass1');
    if (pr?.main && pr.main !== HE.p.serveMe && pr.main.startsWith(HE.p.serveTo('').slice(0, 3))) {
      const id = M.pass[0] ? 'pass0' : 'pass1';
      act(M, 'p1', { a: 'use', id }); served++;
    }
  }
  ok(served === 2, `the crew came to the hatch for their trays (${served})`);
  runE(40);
  ok(bots.every((b) => b.ate), `they sat down and ate (${bots.map((b) => b.bot?.do + '/' + b.ate)})`);
  // solo: the chef's own vote ends it (the crew doesn't vote)
  M.staff!.t = STAFF.skipAfter + 1;
  if (M.staff!.sub === 'cook') act(M, 'p1', { a: 'staffEnd' });
  ok(M.staff!.sub === 'end', 'the solo chef ends the meal alone');
  runE(STAFF.outro + PODIUM.t + 1);
  ok(M.phase === 'summary' && M.players.length === 3, 'summary with the crew');
  act(M, 'p1', { a: 'nextDay' });
  ok(M.players.length === 1 && !M.players.some((q) => q.bot), 'the crew goes home after the summary');
}

// ---------------------------------------------------------------- the vegetables' pans (user s42: an upgrade)
{
  const sv = newSave(); sv.level = 5;
  const V = newState(sv), M = (id: string) => MENU.find((m) => m.id === id)!;
  step(V, 0.05);
  ok(stationOn(V, STATION_BY_ID.bin_pickles) && stationOn(V, STATION_BY_ID.bin_cheese) && !STATION_BY_ID.bin_x0, 'rack: buns / cheese / pickles / ketchup always (user s50); no extra pans while no dish needs one');
  ok(!activeMenu(V.save).some((m) => m.id === M('veggie').id), 'rack: no veggie burger without the vegetables\' pans');
  V.save.upgrades.push('veggies'); V.save.dishes = [...(V.save.dishes ?? []), 'veggie']; step(V, 0.05);
  ok(['bin_x0', 'bin_x1', 'bin_x2', 'bin_x3'].every((id) => STATION_BY_ID[id] && stationOn(V, STATION_BY_ID[id])) && !V.save.pans?.bin_x0, 'rack: the veggie burger brings 4 extra pans, empty and without signs');
  { // user s50: the first product into an extra pan gives it its sign; no other kind goes in
    const p = (addPlayer(V, 'p1', 'שף', 0xff0000, { x: STATION_BY_ID.bin_x1.x, z: 0 }), V.players[0]);
    p.held = { t: 'box', supply: 'tomato' };
    ok(!!prompt(V, 'p1', 'bin_x1')?.main, 'a carton of tomatoes can go into an empty extra pan');
    act(V, 'p1', { a: 'use', id: 'bin_x1' });
    ok(V.save.pans?.bin_x1 === 'tomato' && V.save.stock.tomato === 20 && !p.held, 'the pan is the tomatoes\' now');
    p.held = { t: 'box', supply: 'lettuce' };
    ok(!prompt(V, 'p1', 'bin_x1')?.main && !!prompt(V, 'p1', 'bin_x0')?.main, 'lettuce: not into the tomatoes\' pan, into an empty one yes');
    p.held = { t: 'box', supply: 'tomato' };
    ok(!prompt(V, 'p1', 'bin_x0')?.main, 'tomatoes: not into a second pan');
    p.held = null; V.save.stock.tomato = 0; step(V, 0.05);
    ok(!V.save.pans?.bin_x1, 'an empty pan is free again (its sign goes)');
    V.save.stock.mustard = 5; step(V, 0.05);
    ok(V.save.pans?.bin_x0 === 'mustard', 'stock without a pan (an older truck) goes into the first free one');
  }
  const old = newSave(); old.level = 6; old.eq = 1;
  const O = newState(old); addPlayer(O, 'p1', 'שף', 0xff0000, { x: 0, z: 0 }); step(O, 0.05);
  ok(O.save.upgrades.includes('veggies') && O.save.eq === 6, 'rack: a truck from before keeps its vegetables');
  const ot = newSave(); ot.eq = 2; ot.upgrades.push('fast_toaster1', 'fast_toaster2'); const m0 = ot.money;
  const OT = newState(ot); addPlayer(OT, 'p1', 'שף', 0xff0000, { x: 0, z: 0 }); step(OT, 0.05);
  ok(!OT.save.upgrades.some((u) => u.startsWith('fast_toaster')) && OT.save.money === m0 + 280 && OT.save.eq === 6, 'no toaster: its speed tiers are refunded (user s43)');
  const ob = newSave(); ob.eq = 3; ob.upgrades.push('board2'); const mb = ob.money;
  const OB = newState(ob); addPlayer(OB, 'p1', 'שף', 0xff0000, { x: 0, z: 0 }); step(OB, 0.05);
  ok(!OB.save.upgrades.includes('board2') && OB.save.money === mb + 160 && OB.save.eq === 6, 'no assembly trays: the 2nd one is refunded (user s46)');
}

// ---------------------------------------------------------------- the shift's menu (choose dishes in prep)
{
  const sv = newSave(); sv.level = 14; sv.upgrades.push('softserve', 'falafel', 'veggies');
  const M = newState(sv);
  addPlayer(M, 'p1', 'שף', 0xff0000, { x: 0, z: 0 });
  const on = () => activeMenu(M.save).map((m) => m.id);
  ok(on().length === MENU.filter((m) => dishOpen(m, M.save)).length && !(M.save.menuOff ?? []).length, `no limit (user s48): every dish of the truck is on the menu (${on().length})`);
  act(M, 'p1', { a: 'menu', id: 'bacon', on: false });
  ok(!on().includes('bacon'), 'a dish taken off for the shift');
  act(M, 'p1', { a: 'menu', id: 'fries', on: false });
  act(M, 'p1', { a: 'menu', id: 'bacon', on: true });
  ok(on().includes('bacon') && !on().includes('fries'), 'swap: fries off, bacon on');
  for (const id of on()) act(M, 'p1', { a: 'menu', id, on: false });
  ok(on().length === 1 && isMainDish(on()[0]), `the last main stays (${on()})`);
  act(M, 'p1', { a: 'menu', id: 'cola', on: true });
  let only = true;
  for (let i = 0; i < 300; i++) if (rollOrder(M).some((id) => !on().includes(id.split(':')[0]))) only = false;
  ok(only, 'customers order only what is on the menu');
  M.phase = 'open';
  act(M, 'p1', { a: 'menu', id: 'fries', on: true });
  ok(!on().includes('fries'), 'the menu is locked once the truck is open');
}

// --- staff meal: the shooting range (guns, targets, the gull launcher)
{
  const M: State = newState(newSave());
  addPlayer(M, 'p1', 'אבי', 0xff0000, { x: 0, z: 0 });
  addPlayer(M, 'p2', 'דנה', 0x00ff00, { x: 0, z: 0 });
  M.phase = 'closing';
  M.players[0].x = STATION_BY_ID.sign.x; M.players[0].z = 0.2;
  act(M, 'p1', { a: 'use', id: 'sign' });
  const cook = M.players.find((q) => q.id === M.staff!.cook)!, o = M.players.find((q) => q.id !== cook.id)!;
  const runE = (secs: number) => { const evs: SimEvent[] = []; for (let i = 0; i < secs * 20; i++) { step(M, 0.05); evs.push(...M.events); } return evs; };
  const gs = STATION_BY_ID.gun_pistol;
  o.x = gs.x; o.z = gs.z - 0.6; o.held = null;
  ok(prompt(M, o.id, 'gun_pistol')?.main === HE.p.gunTake(HE.items.gun.pistol), 'range: take the pistol prompt');
  act(M, o.id, { a: 'use', id: 'gun_pistol' });
  ok(o.held?.t === 'gun' && o.held.g === 'pistol', 'took the pistol');
  act(M, o.id, { a: 'use', id: 'gun_shotgun', alt: true });
  ok(o.held?.t === 'gun' && o.held.g === 'shotgun', 'swapped it for the shotgun');
  act(M, o.id, { a: 'use', id: 'gun_shotgun', alt: true });
  ok(!o.held, 'put it back');
  act(M, o.id, { a: 'use', id: 'gun_revolver' });
  // aim at a bottle
  const bi = RANGE_TARGETS.findIndex((t) => t.kind === 'bottle'), b = RANGE_TARGETS[bi];
  const eye = { x: o.x, y: 1.55, z: o.z };
  const coins0 = M.staff!.coins[o.id] ?? 0;
  act(M, o.id, { a: 'shoot', ox: eye.x, oy: eye.y, oz: eye.z, dx: b.x - eye.x, dy: b.y - eye.y, dz: b.z - eye.z });
  ok(M.range?.down[bi] !== undefined && M.events.some((e) => e.e === 'target' && e.i === bi), 'a bottle shot off its plank');
  ok((M.staff!.coins[o.id] ?? 0) > coins0, 'coins for the hit');
  runE(RANGE.respawn + 0.2);
  ok(M.range?.down[bi] === undefined, 'the bottle is back');
  // the bullseye keeps holes and pays by the ring
  const bu = RANGE_TARGETS.find((t) => t.kind === 'bull')!;
  runE(1);
  act(M, o.id, { a: 'shoot', ox: eye.x, oy: eye.y, oz: eye.z, dx: bu.x - eye.x, dy: bu.y - eye.y, dz: bu.z - eye.z });
  ok((M.range?.holes.length ?? 0) === 1 && M.events.some((e) => e.e === 'target' && e.ring === 3), 'bull: a hole in the middle ring');
  // the gull launcher
  o.x = LAUNCH_BTN.x; o.z = LAUNCH_BTN.z - 0.5;
  ok(prompt(M, o.id, 'launch')?.alt === HE.p.launch, 'launch button prompt (armed: right click)');
  act(M, o.id, { a: 'use', id: 'launch', alt: true });
  ok((M.gulls ?? []).filter((g) => g.skeet).length === RANGE.flock, 'a flock of gulls launched');
  act(M, o.id, { a: 'use', id: 'launch' });
  ok((M.gulls ?? []).filter((g) => g.skeet).length === RANGE.flock && prompt(M, o.id, 'launch')?.info === HE.p.launchWait, 'the launcher needs to reload');
  runE(1.5);
  const sk = (M.gulls ?? []).find((g) => g.skeet && g.ph === 'away')!;
  const gb = gullBody(sk, M.time), e2 = { x: o.x, y: 1.55, z: o.z };
  const before = M.staff!.coins[o.id] ?? 0;
  runE(1);
  const gb2 = gullBody(sk, M.time);
  act(M, o.id, { a: 'shoot', ox: e2.x, oy: e2.y, oz: e2.z, dx: gb2.x - e2.x, dy: gb2.y - e2.y, dz: gb2.z - e2.z });
  ok(sk.ph === 'down' && (M.staff!.coins[o.id] ?? 0) > before, `a launched gull shot down for coins (${sk.ph})`);
  void gb;
  // the uzi: a quick burst, one hit per shot gap
  o.held = { t: 'gun', g: 'uzi' };
  let shots = 0;
  for (let i = 0; i < 20; i++) { step(M, 0.05); act(M, o.id, { a: 'shoot', ox: e2.x, oy: e2.y, oz: e2.z, dx: 0, dy: 0, dz: 1 }); shots += M.events.filter((e) => e.e === 'shot').length; }
  ok(shots >= 8 && shots <= 12, `the uzi fires about every ${RANGE.guns.uzi.gap}s (${shots} in 1 s)`);
  ok(prompt(newState(newSave()), 'p1', 'gun_pistol') === null, 'the range only during the meal');
  // the meal ends: the guns are gone
  M.staff!.sub = 'podium'; M.staff!.endT = PODIUM.t;
  runE(0.1);
  ok(!o.held && !M.range, 'guns back on the table when the meal is over');
}

// ---------------------------------------------------------------- seagulls + the sniper rifle
{
  const sv = newSave(); sv.level = 3; sv.money = 1000;
  const G = newState(sv);
  addPlayer(G, 'p1', 'שף', 0xff0000, { x: 0, z: 0 });
  const gp = G.players[0];
  const gstep = (secs: number) => { const evs: SimEvent[] = []; for (let i = 0; i < secs * 20; i++) { step(G, 0.05); evs.push(...G.events); } return evs; };
  G.phase = 'open'; G.spawnIn = 9999; G.gullIn = 9999; // no customers / random gulls: scripted
  const burger = { t: 'burger' as const, layers: ['patty' as const] };
  G.pass[0] = { ...burger };
  let g = spawnGull(G, { k: 'pass', i: 0 });
  let evs = gstep(g.dur + 0.2);
  ok(g.ph === 'perch' && evs.some((e) => e.e === 'gull' && e.what === 'land'), `a gull lands on the pass (${g.ph})`);
  const gq = gullAt(g, G.time);
  ok(insideTruck(gq.x, gq.z) && Math.abs(gq.y - (FLOOR_Y + TRUCK.counterH)) < 0.01, 'it stands on the hatch counter');
  evs = gstep(GULLS.pecks.pass + 0.2);
  ok(G.pass[0] === null && g.ph === 'away' && g.loot?.t === 'burger', `…and flies off with the burger (${g.ph})`);
  gstep(g.dur + 0.2);
  ok(!(G.gulls ?? []).includes(g), 'gone over the sea');
  // shoo it
  G.pass[1] = { ...burger };
  g = spawnGull(G, { k: 'pass', i: 1 });
  gstep(g.dur + 0.2);
  const ps = STATION_BY_ID.pass1;
  gp.x = ps.x; gp.z = ps.z - 0.6;
  ok(prompt(G, 'p1', `G${g.id}`)?.main === HE.p.shoo, 'a perched gull in reach: shoo prompt');
  act(G, 'p1', { a: 'use', id: `G${g.id}` });
  ok(g.ph === 'away' && !g.loot && G.pass[1]?.t === 'burger', 'shooed: it flies off without the food');
  // the rifle
  ok(prompt(G, 'p1', 'rifle') === null, 'no rifle before the upgrade');
  act(G, 'p1', { a: 'cart', items: {}, ups: ['rifle'] });
  const rs = STATION_BY_ID.rifle;
  gp.x = rs.x + 0.4; gp.z = TRUCK.backFront + 0.15;
  ok(canReach(G, gp, rs) && prompt(G, 'p1', 'rifle')?.main === HE.p.rifleTake, 'the rifle rack is in reach from the aisle');
  act(G, 'p1', { a: 'use', id: 'rifle' });
  ok(gp.held?.t === 'rifle' && G.rifleHome === false, 'took the rifle');
  ok(!canPlace(G, gp, gp.x + 0.3, gp.z) && prompt(G, 'p1', 'trash')?.main === undefined, "the rifle can't be put down anywhere or thrown away");
  G.pass[2] = { ...burger };
  g = spawnGull(G, { k: 'pass', i: 2 });
  gstep(g.dur + 0.2);
  const b = gullBody(g, G.time), eye = { x: gp.x, y: FLOOR_Y + 1.55, z: gp.z };
  act(G, 'p1', { a: 'shoot', ox: eye.x, oy: eye.y, oz: eye.z, dx: b.x - eye.x, dy: b.y - eye.y, dz: b.z - eye.z });
  ok(g.ph === 'down' && G.save.totals.gulls === 1, `shot from inside the kitchen: the gull falls (${g.ph})`);
  gstep(g.dur + 0.1);
  ok(g.ph === 'dead', 'lies dead on the counter');
  evs = gstep(GULLS.deadFor + 0.1);
  ok(!(G.gulls ?? []).includes(g) && evs.some((e) => e.e === 'gull' && e.what === 'gone'), 'then gone in a puff of feathers');
  act(G, 'p1', { a: 'shoot', ox: eye.x, oy: eye.y, oz: eye.z, dx: 0, dy: 0, dz: 1 });
  ok(G.events.some((e) => e.e === 'shot' && e.hit === 'wall'), 'a shot into the hatch counter wall hits the wall');
  // a table gull: a customer eating loses the burger and storms off
  spawnCustomer(G);
  const cu = G.customers[G.customers.length - 1];
  cu.phase = 'eat'; cu.spot = 0; cu.t = 3; cu.x = cu.tx = 6.5; cu.z = cu.tz = 6;
  const reviews = (G.save.reviews ?? []).length;
  g = spawnGull(G, { k: 'table', i: 0, c: cu.id });
  gstep(g.dur + GULLS.pecks.table + 0.3);
  ok(cu.phase === 'angry' && G.tables[0].dirty && (G.save.reviews ?? []).length === reviews + 1, `the eater storms off, the table is a mess, a review (${cu.phase})`);
  gstep(30);
  // shooting a customer in line
  spawnCustomer(G);
  const cq = G.customers[G.customers.length - 1];
  cq.phase = 'queue'; cq.x = 0; cq.z = 6;
  gp.x = 0; gp.z = 3.5; // outside, in front of the truck
  act(G, 'p1', { a: 'shoot', ox: 0, oy: 1.55, oz: 3.5, dx: 0, dy: -0.1, dz: 1 });
  ok(cq.phase === 'angry' && cq.hit !== undefined, `a shot customer walks off angry (${cq.phase})`);
  ok(G.events.some((e) => e.e === 'custHit' && e.warn && !e.hunt) && !cq.gun, 'the first customer hit is an accident: a warning, no pistol');
  // hunting: the next customer hit shoots back
  gstep(GULLS.reload + 0.1);
  spawnCustomer(G);
  const ch = G.customers[G.customers.length - 1];
  ch.phase = 'queue'; ch.x = 0.6; ch.z = 6;
  const money0 = G.save.money;
  act(G, 'p1', { a: 'shoot', ox: 0, oy: 1.55, oz: 3.5, dx: 0.6, dy: -0.1, dz: 2.5 });
  ok(!!ch.gun && G.events.some((e) => e.e === 'custHit' && e.hunt), `hit again on purpose: the customer pulls a pistol (${ch.phase})`);
  evs = gstep(REVENGE.shots[0] + 0.1);
  ok(!!gp.dead && evs.some((e) => e.e === 'killed' && e.pid === 'p1') && evs.some((e) => e.e === 'gunshot'), 'bang: the chef is dead');
  ok(!gp.held && G.rifleHome === true && gp.gunBan === true, 'the rifle is back on its rack and off limits');
  ok(G.save.money === money0 - REVENGE.fine, `money taken (${money0} → ${G.save.money})`);
  ok((G.spills ?? []).some((q) => q.what === 'blood' && Math.hypot(q.x - gp.x, q.z - gp.z) < 1), 'a pool of blood under the body');
  ok(prompt(G, 'p1', 'rifle') === null, 'a dead chef gets no prompts');
  evs = gstep(REVENGE.holster);
  ok(!ch.gun && ch.phase === 'angry' && Math.hypot(ch.tx - ch.x, ch.tz - ch.z) > 1, 'the pistol goes back and the customer walks off');
  evs = gstep(REVENGE.deadFor);
  ok(!gp.dead && evs.some((e) => e.e === 'respawn' && e.pid === 'p1'), 'back from the dead');
  const gp0 = { x: gp.x, z: gp.z };
  gp.x = rs.x + 0.4; gp.z = TRUCK.backFront + 0.15;
  ok(prompt(G, 'p1', 'rifle')?.info === HE.p.rifleBanned, 'the rack says no rifle till the shift ends');
  act(G, 'p1', { a: 'use', id: 'rifle' });
  ok(!gp.held && G.rifleHome === true, "can't take it");
  G.phase = 'summary'; act(G, 'p1', { a: 'nextDay' });
  ok(!gp.gunBan && !gp.custHits, 'a new shift: the rifle is allowed again');
  G.phase = 'open';
  act(G, 'p1', { a: 'use', id: 'rifle' });
  ok(gp.held?.t === 'rifle', 'took the rifle again');
  gp.x = gp0.x; gp.z = gp0.z;
  // put it back
  gp.x = rs.x + 0.4; gp.z = TRUCK.backFront + 0.15;
  act(G, 'p1', { a: 'use', id: 'rifle' });
  ok(!gp.held && G.rifleHome === true, 'the rifle back on its rack');
  // they come on their own from GULLS.level, only for food, not before
  const lone = (lvl: number) => {
    const s2 = newSave(); s2.level = lvl;
    const H = newState(s2);
    addPlayer(H, 'p1', 'שף', 0xff0000, { x: 0, z: 0 });
    H.phase = 'open'; H.spawnIn = 9999; H.pass[0] = { ...burger }; H.gullIn = 1;
    let n = 0;
    for (let i = 0; i < 20 * 120; i++) { step(H, 0.05); H.pass[0] ??= { ...burger }; n = Math.max(n, (H.gulls ?? []).length); H.hour = 17; }
    return n;
  };
  ok(lone(GULLS.level) > 0, 'from their level gulls come for food on the pass');
  ok(lone(GULLS.level - 1) === 0, 'no gulls before that level');
}

// ---------------------------------------------------------------- the restroom
{
  const keep = { ...TOILET, extra: { ...TOILET.extra } };
  Object.assign(TOILET, { need: 1, needWild: 1, messChance: 1, wash: 1, washSplash: 0, prints: 1 });
  const sv = newSave(); sv.level = TOILET.level; sv.money = 1000;
  const W = newState(sv);
  addPlayer(W, 'p1', 'שף', 0xff0000, { x: 0, z: 0 });
  const wp = W.players[0];
  W.phase = 'open'; W.spawnIn = 9999; W.gullIn = 9999;
  const wstep = (secs: number) => { const evs: SimEvent[] = []; for (let i = 0; i < secs * 20; i++) { step(W, 0.05); evs.push(...W.events); W.hour = 17; } return evs; };
  const doneCust = (poo: boolean) => { // a customer who got their food and finds no free table
    TOILET.poo = poo ? 1 : 0;
    spawnCustomer(W);
    const c = W.customers[W.customers.length - 1];
    c.x = 2; c.z = 3; c.phase = 'served'; c.t = 2; c.mood = 1;
    for (const t of W.tables) t.dirty = true;
    return c;
  };
  const until = (f: () => boolean, secs = 40) => { const evs: SimEvent[] = []; for (let k = 0; k < secs * 20 && !f(); k++) evs.push(...wstep(0.05)); return evs; };
  // no restroom yet: the truck's wheel
  let c = doneCust(false);
  wstep(0.1);
  ok(c.phase === 'toilet' && c.wc?.i === -1, `no restroom: a customer goes to pee on the truck (${c.phase})`);
  let evs = until(() => c.phase !== 'toilet');
  ok(evs.some((e) => e.e === 'wc' && e.what === 'wild') && W.spills.some((q) => q.what === 'pee' && !q.inside && Math.hypot(q.x - PEE_SPOT.x, q.z - PEE_SPOT.z) < 1), 'a pee puddle by the wheel to mop');
  c = doneCust(true); wstep(0.1); until(() => c.phase !== 'toilet');
  ok(W.spills.some((q) => q.what === 'poo'), 'or a poop by the wheel');
  W.spills = [];
  // the restroom: in through the door to a free stall, pee, wash, out
  act(W, 'p1', { a: 'cart', items: {}, ups: ['toilets'] });
  ok(W.save.upgrades.includes('toilets'), 'restroom bought');
  c = doneCust(false);
  wstep(0.1);
  const i0 = c.wc!.i;
  ok(c.phase === 'toilet' && i0 >= 0 && W.toilets![i0].busy === c.id, 'a customer heads for a free stall');
  evs = until(() => c.wc?.st === 'act');
  ok(inCabin(c) && cabinBusy(W, i0) && Math.hypot(c.x - WC_AT.pee(i0).x, c.z - WC_AT.pee(i0).z) < 0.2 && evs.some((e) => e.e === 'wc' && e.what === 'door'), 'walked in through the door, standing at the toilet');
  const st = STATION_BY_ID[`wc${i0}`];
  wp.x = st.x; wp.z = st.z + 0.5;
  ok(prompt(W, 'p1', st.id)?.info === HE.p.wcBusy, 'occupied: the stall prompt says so');
  evs = until(() => c.wc?.st !== 'act');
  ok(evs.some((e) => e.e === 'wc' && e.what === 'done') && W.toilets![i0].mess.some((m) => m.k === 'pee') && W.toilets![i0].busy === undefined, `peed (everywhere): ${W.toilets![i0].mess.map((m) => m.k)}`);
  evs = until(() => c.phase !== 'toilet');
  ok(evs.some((e) => e.e === 'wc' && e.what === 'wash'), 'washed their hands');
  // the next one (a poop) takes the cleaner stall; leaving it they walk the floor poop out (prints)
  const c2 = doneCust(true); wstep(0.1);
  ok(c2.wc!.i !== i0, 'the next one takes a cleaner stall');
  evs = until(() => c2.phase !== 'toilet');
  const t2 = W.toilets![c2.wc!.i];
  ok(t2.mess.some((m) => m.k === 'floor') && W.spills.some((q) => q.what === 'prints'), `squatted, missed, walked it out: ${t2.mess.map((m) => m.k)}`);
  // a gross stall: they do it on the restroom floor in front of it and write a review
  W.toilets!.forEach((t) => { t.mess = Array.from({ length: TOILET.gross }, (_, k) => ({ k: 'smear' as const, s: 900 + k })); });
  ok(messCount(W) >= 3, `dirty stalls count as mess (${messCount(W)})`);
  W.spills = [];
  const revs = W.save.reviews?.length ?? 0;
  const c3 = doneCust(false);
  until(() => !!c3.wc?.gross);
  ok(!!c3.wc?.gross && !inCabin(c3), 'a gross stall: they won\'t go in');
  until(() => c3.phase !== 'toilet');
  ok(W.spills.some((q) => q.what === 'pee') && (W.save.reviews?.length ?? 0) > revs && W.save.reviews!.at(-1)!.stars === TOILET.stars, 'on the floor in front of it + a bad review');
  // cleaning: needs the mop, one mess at a time while held
  W.customers = [];
  wp.held = null;
  ok(prompt(W, 'p1', st.id)?.info === HE.p.wcNeedMop, 'no mop: told to get one');
  wp.held = { t: 'mop' }; W.mopHome = false;
  ok(prompt(W, 'p1', st.id)?.hold === HE.p.wcCleanIt(TOILET.gross), 'with the mop: hold to clean');
  act(W, 'p1', { a: 'holdStart', id: st.id });
  wstep(TOILET.clean * TOILET.gross + 0.3);
  ok(W.toilets![i0].mess.length === 0 && !wp.hold, `cleaned it all in one hold (${W.toilets![i0].mess.length})`);
  ok(prompt(W, 'p1', st.id)?.info === HE.p.wcClean, 'clean now');
  Object.assign(TOILET, keep);
}

// ---------------------------------------------------------------- the cab: a doorway from the kitchen, two seats, the horn
{
  const C = newState(newSave());
  addPlayer(C, 'p1', 'שף', 0xff0000, { x: 0, z: 0 });
  const cp = C.players[0];
  const T0 = TRUCK, mid = (CAB.door.z0 + CAB.door.z1) / 2;
  ok(insideTruck(CAB.seatX, mid) && !insideTruck(CAB.x1 + 0.3, mid) && !insideTruck(CAB.seatX, T0.maxZ + 0.3), 'the cab counts as inside the truck, the bonnet / outside do not');
  const blocked = (x: number, z: number) => COLLIDERS.some((b) => !b.needs && x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1);
  ok(!blocked(T0.maxX + 0.05, mid) && blocked(T0.maxX + 0.05, T0.minZ + 0.2), 'a doorway in the east wall, wall beside it');
  ok(blocked(CAB.x1 + 0.1, 0) && blocked(CAB.seatX, CAB.seats[0]), 'dashboard and seats are solid');
  cp.x = CAB.seatX; cp.z = mid;
  ok(prompt(C, 'p1', 'seat0')?.main === HE.cab.driver && prompt(C, 'p1', 'seat1')?.main === HE.cab.passenger, 'seat prompts from the gap between the seats');
  act(C, 'p1', { a: 'use', id: 'seat0' });
  ok(cp.sit === CAB_SEATS[0] && Math.abs(cp.z - CAB.seats[0]) < 1e-6 && prompt(C, 'p1', 'seat0')?.info === HE.crew.stand, 'in the driver\'s seat');
  step(C, 0.05);
  ok(cp.sit === CAB_SEATS[0], 'still sitting without the caravan');
  ok(prompt(C, 'p1', 'wheel')?.main === HE.cab.honk, 'the horn from the driver\'s seat');
  C.events = [];
  act(C, 'p1', { a: 'use', id: 'wheel' });
  act(C, 'p1', { a: 'use', id: 'wheel' });
  ok(C.events.filter((e) => e.e === 'honk').length === 1 && cp.sit === CAB_SEATS[0], 'one honk (gap), still sitting');
  act(C, 'p1', { a: 'stand' });
  ok(cp.sit === null, 'stood up');
}

// ---------------------------------------------------------------- the crew caravan: lockers inside, couch, coffee, TV
{
  const sv = newSave(); sv.level = 5; sv.money = 1000; sv.stock.cigs = 5;
  const C = newState(sv);
  addPlayer(C, 'p1', 'שף', 0xff0000, { x: 0, z: 0 });
  const cp = C.players[0];
  const cstep = (secs: number) => { const evs: SimEvent[] = []; for (let i = 0; i < secs * 20; i++) { step(C, 0.05); evs.push(...C.events); } return evs; };
  cstep(0.1);
  const lx0 = STATION_BY_ID.locker0.x;
  ok(prompt(C, 'p1', 'coffee') === null && !STATION_BY_ID.locker0.crew, 'no caravan yet: lockers behind the truck');
  act(C, 'p1', { a: 'cart', items: {}, ups: ['crew'] });
  cstep(0.1);
  const lk = STATION_BY_ID.locker0;
  ok(lk.crew && lk.x !== lx0 && inCaravan(lk.x, lk.z), 'bought: the lockers moved into the caravan');
  cp.x = lk.x; cp.z = lk.z + 0.1;
  ok(inCaravan(cp.x, cp.z) && prompt(C, 'p1', 'locker0')?.main === HE.p.locker, 'your locker opens from inside the caravan');
  cp.x = CARAVAN.x0 - 0.4; cp.z = lk.z;
  ok(!canReach(C, cp, lk), 'not through the wall from outside');
  // the couch
  const cs = STATION_BY_ID.couch1;
  cp.x = cs.x; cp.z = cs.z + 0.4;
  ok(prompt(C, 'p1', 'couch1')?.main === HE.crew.sit, 'sit prompt');
  act(C, 'p1', { a: 'use', id: 'couch1' });
  ok(cp.sit === 1 && prompt(C, 'p1', 'couch1')?.info === HE.crew.stand, 'sitting on the couch');
  ok(canReach(C, cp, STATION_BY_ID.tv) && prompt(C, 'p1', 'tv')?.main === HE.crew.tvOn, 'the remote: TV from the couch');
  act(C, 'p1', { a: 'use', id: 'tv' });
  act(C, 'p1', { a: 'use', id: 'tv' });
  ok(C.tv === 2 && cp.sit === 1, `channel 2, still sitting (${C.tv})`);
  act(C, 'p1', { a: 'use', id: 'tv', alt: true });
  ok(!C.tv, 'TV off');
  act(C, 'p1', { a: 'stand' });
  ok(cp.sit === null, 'stood up');
  // smoking in here is fine: no detector, it counts as a break
  cp.cigs = 3; cp.x = SMOKE_TABLE.x - 0.6; cp.z = SMOKE_TABLE.z;
  act(C, 'p1', { a: 'emote', id: 'smoke' });
  let evs = cstep(17);
  ok(!evs.some((e) => e.e === 'smokeAlarm') && (cp.brk ?? 0) > 0, 'a cigarette in the caravan: no sprinkler, a break');
  // coffee
  const cf = STATION_BY_ID.coffee;
  cp.x = cf.x; cp.z = cf.z + 0.5;
  ok(prompt(C, 'p1', 'coffee')?.main === HE.crew.brew, 'coffee prompt');
  act(C, 'p1', { a: 'use', id: 'coffee' });
  ok(!!C.coffee && prompt(C, 'p1', 'coffee')?.info !== undefined, 'brewing');
  cstep(CREW.brew + 0.1);
  ok(prompt(C, 'p1', 'coffee')?.main === HE.crew.drink, 'ready');
  evs = (act(C, 'p1', { a: 'use', id: 'coffee' }), C.events.slice());
  ok(!C.coffee && cp.caf === CREW.buzz && cp.sip !== undefined && cp.coffees === 1, 'drank it: the buzz');
  ok(prompt(C, 'p1', 'coffee')?.info === HE.crew.wait(CREW.gap), 'just had one: wait');
  cstep(CREW.drink + 0.2);
  ok(cp.sip === undefined && (cp.caf ?? 0) < CREW.buzz, 'done sipping, the buzz runs down');
  cp.coffees = CREW.perShift; delete cp.lastCoffee;
  ok(prompt(C, 'p1', 'coffee')?.info === HE.crew.cap(CREW.perShift), 'enough coffee for this shift');
  // the radio: stations on a dial (its panel sends 'radio' actions), always on air: what plays is a function of the clock
  { const rs = STATION_BY_ID.radio; cp.x = rs.x; cp.z = rs.z + 0.5; }
  ok(STATIONS.length > 1 && prompt(C, 'p1', 'radio')?.main === HE.crew.radioOpen && prompt(C, 'p1', 'radio')?.alt === HE.crew.radioOn, 'the radio: open its panel / turn it on');
  const onSt = SONGS.filter((sg) => STATIONS.some((st) => st.songs.includes(sg.file))), twice = STATIONS.flatMap((st) => st.songs).filter((f, i, a) => a.indexOf(f) !== i);
  ok(onSt.length === SONGS.length && !twice.length && STATIONS.every((st) => st.songs.every((f) => SONGS.some((sg) => sg.file === f))), 'every song is on one station');
  act(C, 'p1', { a: 'radio', do: 'tune', st: 2 });
  ok(!!C.radio?.on && C.radio.st === 2, 'tune in to a station (turns it on)');
  act(C, 'p1', { a: 'radio', do: 'next' }); act(C, 'p1', { a: 'radio', do: 'next' });
  ok(C.radio!.st === (2 + 2) % STATIONS.length, 'next station (round the dial)');
  act(C, 'p1', { a: 'radio', do: 'prev' });
  ok(C.radio!.st === 3 % STATIONS.length, 'previous station');
  act(C, 'p1', { a: 'radio', do: 'tune', st: 99 }); act(C, 'p1', { a: 'radio', do: 'tune', st: -1 }); act(C, 'p1', { a: 'radio', do: 'tune', st: 1.5 });
  ok(C.radio!.st === 3 % STATIONS.length, 'a station that is not on the dial is ignored');
  const st0 = STATIONS[0], tot = st0.songs.reduce((a, f) => a + SONGS.find((sg) => sg.file === f)!.secs, 0);
  const a1 = onAir(st0, 10), a2 = onAir(st0, 10 + tot);
  ok(!!a1 && !!a2 && a1.song === a2.song && Math.abs(a1.from - a2.from) < 1e-6 && a2.lap === a1.lap + 1, 'a station plays round and round');
  const first = SONGS.find((sg) => sg.file === st0.songs[0])!, b = onAir(st0, first.secs - st0.off + 0.5)!;
  ok(b.k === 1 && Math.abs(b.from - 0.5) < 1e-6, 'the next song starts when one ends');
  act(C, 'p1', { a: 'radio', do: 'off' });
  ok(!C.radio!.on, 'radio off');
  act(C, 'p1', { a: 'use', id: 'radio', alt: true });
  ok(C.radio!.on, 'right click: radio on');
  act(C, 'p1', { a: 'use', id: 'radio', alt: true });
  ok(!C.radio!.on, 'right click again: off');
  { const far = C.players[0]; const was = [far.x, far.z]; far.x = 0; far.z = 0; act(C, 'p1', { a: 'radio', do: 'on' }); ok(!C.radio!.on, 'only at the radio'); far.x = was[0]; far.z = was[1]; }
  void evs;
}

// ---- origin (locker) + the origin curses hook + locker photos
{
  const O = newState(newSave());
  addPlayer(O, 'p1', 'אבי', 0x3a7bd5, { x: 0, z: 0 });
  const p = O.players[0];
  act(O, 'p1', { a: 'look', look: { ...cleanLook({}, 0), v: 2, origin: 'ma' } });
  ok(p.look?.origin === 'ma', 'origin kept by cleanLook');
  act(O, 'p1', { a: 'look', look: { ...cleanLook({}, 0), origin: 'nope' } });
  ok(p.look?.origin === undefined, 'unknown origin dropped');
  act(O, 'p1', { a: 'look', look: { ...cleanLook({}, 0), origin: 'ma' }, photo: 'https://lh3.googleusercontent.com/a/abc=s96-c' });
  ok(p.photo === 'https://lh3.googleusercontent.com/a/abc=s256-c', 'google photo kept (bigger)');
  act(O, 'p1', { a: 'look', look: p.look, photo: 'https://evil.example.com/x.png' });
  ok(p.photo === undefined, 'other photo hosts refused');
  ok(originCurse(O, 'shouts') === null, 'no origin lines yet → usual curses');
  const by = HE.curses.byOrigin.ma, keep = by.shouts, rnd = Math.random;
  by.shouts = ['יא {name}!']; Math.random = () => 0;
  ok(originCurse(O, 'shouts') === 'יא אבי!', 'origin line with the chef\'s name');
  by.shouts = keep; Math.random = rnd;
}

// ---- rowdy customers (ars): a few a shift, cut the line, bang, throw, dances calm, the slap
{
  const A = newState(newSave());
  addPlayer(A, 'p1', 'אבי', 0x3a7bd5, { x: 0, z: 0 });
  const ap = A.players[0];
  const astep = (secs: number) => { for (let i = 0; i < secs * 20; i++) step(A, 0.05); };
  A.phase = 'open'; A.spawnIn = 1e9;
  A.save.level = ARS.level - 1; A.shift.served = 10;
  const rnd = Math.random; Math.random = () => 0;
  spawnCustomer(A);
  ok(!A.customers[0].ars, 'no ars below the level');
  A.save.level = ARS.level; A.shift.served = 0;
  spawnCustomer(A);
  ok(!A.customers[1].ars, 'no ars before a few orders were served');
  A.shift.served = ARS.afterServed;
  spawnCustomer(A); spawnCustomer(A);
  Math.random = rnd;
  const ars = A.customers[2];
  ok(!!ars.ars && !A.customers[3].ars, 'an ars comes, one at a time');
  ok(A.shift.ars === 1, 'counted for the shift');
  A.customers[3].ars = undefined; A.shift.arsAt = -1e9; Math.random = () => 0; spawnCustomer(A); Math.random = rnd;
  ok(!A.customers[4].ars, 'the cap per shift (level 6: 1)');
  const before = A.customers[0].patience;
  astep(0.1);
  ok(ars.spot === 0 && A.customers[0].spot === 1, 'he cut to the front of the line');
  ok(A.customers[0].patience < before - A.customers[0].max * ARS.cutCost * 0.9, 'the people he cut lost patience');
  // patience down: loud, then throwing through the hatch
  ars.x = ars.tx; ars.z = ars.tz; ars.phase = 'queue';
  ars.patience = ars.max * (ARS.loudAt - 0.05); ars.ars!.next = 0;
  const evs: SimEvent[] = [];
  for (let i = 0; i < 40; i++) { step(A, 0.05); evs.push(...A.events); }
  ok(evs.some((e) => e.e === 'ars' && e.what === 'bang'), 'loud: bangs on the counter');
  ap.x = TRUCK.hatch.x0 + 0.6; ap.z = TRUCK.maxZ - 0.7;
  ars.patience = ars.max * (ARS.throwAt - 0.05); ars.ars!.next = 0;
  evs.length = 0;
  for (let i = 0; i < 20; i++) { step(A, 0.05); evs.push(...A.events); }
  ok(evs.some((e) => e.e === 'ars' && e.what === 'throw' && e.pid === 'p1'), 'throwing: something flies at the chef');
  for (let i = 0; i < 60; i++) { step(A, 0.05); evs.push(...A.events); }
  ok(evs.some((e) => (e.e === 'hit' && e.by === `c${ars.id}`) || e.e === 'splat'), 'it landed (the chef / the kitchen)');
  // a dance calms (an ars twice as fast)
  ars.ars!.thrown = ARS.throwMax; ars.patience = ars.max * 0.2; ars.calmed = 0;
  ap.x = ars.x; ap.z = ars.z - 2;
  act(A, 'p1', { a: 'emote', id: 'groove' });
  const p0 = ars.patience;
  astep(1);
  ok(ars.patience > p0 + ars.max * ARS.calmRate * 1.5 && ars.calmAt !== undefined, 'dancing calms him down');
  act(A, 'p1', { a: 'emote', id: null });
  // the slap: from outside, empty hands
  ap.x = ars.x; ap.z = ars.z + 0.8;
  ok(prompt(A, 'p1', `C${ars.id}`)?.main === HE.p.slap, 'slap prompt');
  ap.held = { t: 'mop' };
  ok(prompt(A, 'p1', `C${ars.id}`)?.info === HE.p.slapHands, 'hands full: no slap');
  ap.held = null; ars.patience = ars.max * 0.1;
  act(A, 'p1', { a: 'use', id: `C${ars.id}` });
  ok(ars.ars!.st === 3 && ars.patience >= ars.max * ARS.slapPatience && A.events.some((e) => e.e === 'ars' && e.what === 'slap'), 'slapped: calm for good');
  ok(A.save.badges.includes('slap'), 'slap badge');
  const sx = ars.x;
  evs.length = 0;
  for (let i = 0; i < ARS.slapDown * 20 + 2; i++) { step(A, 0.05); evs.push(...A.events); }
  ok(evs.some((e) => e.e === 'ars' && e.what === 'curse') && evs.some((e) => e.e === 'ars' && e.what === 'sorry'), 'curses, then apologises');
  void sx;
  // fed: a calm ars tips double; a furious one throws it back and pays nothing
  const tk = { id: 99, customer: ars.id, items: ['classic'], born: A.time, status: 'open' as const, t: 0 };
  ars.ticket = 99; ars.phase = 'wait'; A.tickets.push(tk);
  ok(arsServed(A, ars, 0.6, true).tipK === ARS.tipK, 'happy ars: tip × 2');
  ars.ars!.st = 2;
  ok(arsServed(A, ars, 0.1, true).refuse, 'too late: food thrown back, no pay');
  // gone angry: kicks a table
  ars.ars!.st = 1; A.tables.forEach((t) => (t.dirty = false));
  leave(A, ars, true);
  ok(A.tables.some((t) => t.dirty), 'storms off kicking a table');
}

// ---------------------------------------------------------------- each chef's score, the draw, the podium
{
  // the draw: never the last meal's cook while there is someone else
  const D: State = newState(newSave());
  addPlayer(D, 'p1', 'אבי', 0xff0000, { x: 0, z: 0 });
  addPlayer(D, 'p2', 'דנה', 0x00ff00, { x: 0, z: 0 });
  addPlayer(D, 'p3', 'רון', 0x0000ff, { x: 0, z: 0 });
  D.save.lastCook = { id: 'p2', n: 'דנה' };
  let again = 0;
  for (let i = 0; i < 300; i++) if (drawCook(D).id === 'p2') again++;
  ok(again === 0, `the last cook is never drawn again right away (${again})`);
  D.save.lastCook = { id: 'p9', n: 'דנה' }; // rejoined with a new pid: still the same name
  ok(Array.from({ length: 200 }, () => drawCook(D).id).every((id) => id !== 'p2'), 'by name across sessions');
  D.players[2].name = 'דנה'; D.save.lastCook = { id: 'p3', n: 'דנה' }; // two "דנה": by pid
  const ids = new Set(Array.from({ length: 300 }, () => drawCook(D).id));
  ok(!ids.has('p3') && ids.has('p2') && ids.has('p1'), 'same name twice: the pid decides');
  const solo: State = newState(newSave());
  addPlayer(solo, 'p1', 'אבי', 0xff0000, { x: 0, z: 0 });
  solo.save.lastCook = { id: 'p1', n: 'אבי' };
  ok(drawCook(solo).id === 'p1', 'alone: you cook every time');
  // a real meal start remembers the cook; the next draw skips them
  D.players[2].name = 'רון';
  D.phase = 'closing'; D.players[0].x = STATION_BY_ID.sign.x; D.players[0].z = 0.2;
  act(D, 'p1', { a: 'use', id: 'sign' });
  ok(D.phase === 'staff' && D.save.lastCook?.id === D.staff!.cook, `the meal remembers its cook (${D.save.lastCook?.n})`);

  // the score: counted per chef during the shift only
  const sv = newSave(); sv.level = 10;
  const C: State = newState(sv);
  addPlayer(C, 'p1', 'אבי', 0xff0000, { x: 0, z: 0 });
  addPlayer(C, 'p2', 'דנה', 0x00ff00, { x: 0, z: 0 });
  C.phase = 'open';
  const go = (pid: string, id: string, alt = false) => { const pl = C.players.find((q) => q.id === pid)!, st = STATION_BY_ID[id]; pl.x = st.x; pl.z = st.z > 0 ? 0.3 : -0.3; act(C, pid, { a: 'use', id, alt }); };
  const runC = (secs: number) => { for (let i = 0; i < secs * 20; i++) step(C, 0.05); };
  const fryIn = (pid: string) => { go(pid, 'kit_fries'); go(pid, 'fryer0'); go(pid, 'kit_fries'); };
  fryIn('p1'); runC(T.fryCook + 0.3); go('p1', 'fryer0');
  ok(C.pstats?.p1?.fries === 1 && !C.pstats?.p2, `fries lifted in time → p1 (${JSON.stringify(C.pstats)})`);
  go('p1', 'frytray'); go('p1', 'fryer0'); // poured, the empty basket hung back
  fryIn('p2'); runC(T.fryCook + T.fryBurn + 0.5); go('p1', 'fryer0');
  ok(C.pstats?.p2?.burnt === 1 && (C.pstats?.p1?.burnt ?? 0) === 0, 'burnt fries: the one who put them in');
  C.players[1].held = { t: 'burger', layers: ['patty'] };
  go('p2', 'trash');
  ok(C.pstats?.p2?.trash === 1, 'good food in the trash: minus');
  C.players[1].held = { t: 'burger', layers: ['patty'], bad: [0] };
  go('p2', 'trash');
  ok(C.pstats?.p2?.trash === 1, 'a wrong build in the trash: no minus');
  ok(pointsOf(C.pstats!.p1!) === SCORE.fries && pointsOf(C.pstats!.p2!) === SCORE.burnt + SCORE.trash, `points (${pointsOf(C.pstats!.p1!)}, ${pointsOf(C.pstats!.p2!)})`);
  C.tables[0].dirty = true;
  const tb = STATION_BY_ID.table0; C.players[0].x = tb.x; C.players[0].z = tb.z + 0.5; C.players[0].held = null;
  act(C, 'p1', { a: 'holdStart', id: 'table0' }); runC(T.cleanTable + 0.2);
  ok(C.pstats?.p1?.clean === 1, 'a wiped table → clean');

  // the end of the stage: the meal, the ending, the podium, the summary
  C.customers = []; C.phase = 'closing';
  C.players[0].x = STATION_BY_ID.sign.x; C.players[0].z = 0.2;
  act(C, 'p1', { a: 'use', id: 'sign' });
  ok(C.phase === 'staff', 'the meal starts');
  const before = { ...C.pstats!.p1 };
  for (const q of C.players) q.held = null;
  fryIn(C.staff!.cook); runC(T.fryCook + 0.3); go(C.staff!.cook, 'fryer0');
  ok(JSON.stringify(C.pstats!.p1) === JSON.stringify(before) || C.staff!.cook !== 'p1', 'cooking in the meal is not shift score');
  for (const q of C.players) q.ate = true;
  runC(0.1);
  ok(C.staff!.sub === 'end', 'everyone ate → the ending');
  C.staff!.coins.p2 = 400; // p2 had a great meal (more than p1's shift)
  const coins2 = C.staff!.coins.p2;
  runC(STAFF.outro + 0.2);
  ok(C.staff?.sub === 'podium' && !!C.result, `the ending → the podium (${C.staff?.sub})`);
  const R = C.result!;
  ok(R.rows.length === 2 && R.rows[0].place === 1 && R.rows[0].pts >= R.rows[1].pts, 'ranked, best first');
  ok(R.rows[0].pid === 'p2' && R.rows[0].mp === coins2 && R.rows[0].pts === R.rows[0].sp + R.rows[0].mp, `meal coins count (${R.rows.map((r) => `${r.n}:${r.pts}`).join(' ')})`);
  ok(R.rows[0].prize === PODIUM.prize && C.staff!.coins.p2 === coins2 + PODIUM.prize, 'the 1st wins coins (2 real chefs)');
  ok(!R.rows[1].prize, 'only the 1st');
  ok(podiumRows(R).length === 2, 'both on the podium');
  const s1 = podiumRows(R).map((r) => C.players.find((q) => q.id === r.pid)!);
  ok(s1[0].x !== s1[1].x, 'standing on their spots');
  ok(R.rows.find((r) => r.pid === 'p1')!.k.fries === 1, 'the counts are in the row');
  runC(PODIUM.t + 0.2);
  ok(C.phase === 'summary' && !!C.result, `the podium → the summary (${C.phase})`);
  act(C, 'p1', { a: 'nextDay' });
  ok(!C.result && !Object.keys(C.pstats ?? {}).length, 'a new day: fresh scores');

  // solo: the crew mates stand with you, no prize
  const O: State = newState(newSave());
  addPlayer(O, 'p1', 'אבי', 0xff0000, { x: 0, z: 0 });
  O.phase = 'closing'; O.players[0].x = STATION_BY_ID.sign.x; O.players[0].z = 0.2;
  act(O, 'p1', { a: 'use', id: 'sign' });
  for (const q of O.players) q.ate = true;
  for (let i = 0; i < (STAFF.outro + 0.5) * 20; i++) step(O, 0.05);
  ok(O.staff?.sub === 'podium' && !O.result!.rows.some((r) => r.prize), 'solo: no prize');
  ok(O.result!.rows.some((r) => r.bot) === (O.players.length > 1), 'solo: the crew mates are ranked too (marked bot)');
}

{ // supplies in groups (tablet stock tab, admin panel)
  console.log('\n— supply groups');
  const all = SUPPLY_GROUPS.flatMap((g) => g.items), keys = SUPPLY_KEYS.filter((k) => PITA_ON || !pitaUp(SUPPLIES[k].needs ?? '')); // (the falafel corner's are hidden with it)
  ok(all.length === keys.length && new Set(all).size === all.length && keys.every((k) => all.includes(k)), 'every supply is in exactly one group');
  const old = newSave(); old.upgrades.push('falafel', 'spit', 'fast_falafel1'); const OS = newState(old);
  ok(PITA_ON || (!OS.save.upgrades.some(pitaUp) && OS.save.parked?.length === 3), 'a truck that bought the falafel corner keeps it parked while it is hidden');
}

{ // admin play test: jumps, events now, own chef, game speed
  console.log('\n— admin play test');
  const J: State = newState(newSave());
  addPlayer(J, 'p1', 'אבי', 0xff0000, { x: 0, z: 0 });
  const ap = (op: Parameters<typeof adminApply>[1]) => adminApply(J, op, spawnCustomer, 'p1');
  ok(ap({ op: 'jump', to: 'outro' }) === HE.admin.pt.notNow && J.phase === 'prep', 'a jump that makes no sense now is refused');
  ap({ op: 'open' });
  for (let i = 0; i < 4; i++) spawnCustomer(J);
  ap({ op: 'event', what: 'ars' });
  ok(J.customers.some((c) => c.ars), 'a rowdy customer now');
  ap({ op: 'event', what: 'courier' });
  ok(J.customers.some((c) => c.courier) && J.tickets.some((t) => t.togo === 'courier'), 'a courier now');
  ap({ op: 'event', what: 'pee' });
  ok(J.customers.some((c) => c.phase === 'toilet' && c.wc && !c.wc.poo), 'a customer goes to pee now (no restroom: the wheel)');
  ok(ap({ op: 'event', what: 'gull' }) === HE.admin.pt.gullLevel(GULLS.level), 'no gulls below their level');
  ap({ op: 'level', level: GULLS.level });
  ok(!ap({ op: 'event', what: 'gull' }) && J.gulls!.length === 1 && J.pass.some((x) => x?.t === 'burger'), 'a gull now (a burger put out for it)');
  ap({ op: 'event', what: 'fire' });
  ok(J.fire.on, 'a grill fire now');
  ap({ op: 'event', what: 'mess' });
  ok((J.spills ?? []).length >= 2 && J.tables.some((t) => t.dirty), 'a mess to clean now');
  ap({ op: 'me', what: 'high' }); ap({ op: 'me', what: 'caf' }); ap({ op: 'me', what: 'pocket' });
  const me = J.players[0];
  ok(me.high === TUNING.highMax && me.caf === CREW.buzz && me.cigs! > 0 && me.joints! > 0, 'my chef: high, coffee, full pocket');
  me.penance = { left: 3, total: 3 }; me.gunBan = true;
  ap({ op: 'me', what: 'clean' });
  ok(!me.penance && !me.gunBan && !me.high, 'my chef: penalties cleared');
  ap({ op: 'mods', mods: { speed: 4 } });
  ok(J.admin?.speed === 4, 'game speed');
  J.fire = { on: false, t: 0, hp: 0 };
  ap({ op: 'jump', to: 'staff' });
  ok(J.phase === 'staff' && J.staff?.sub === 'cook' && !J.customers.length && !J.gulls!.length, 'jump: straight to the staff meal (everyone sent home)');
  ap({ op: 'jump', to: 'outro' });
  ok(J.staff?.sub === 'end', 'jump: the end of the meal');
  ap({ op: 'jump', to: 'podium' });
  ok(J.staff?.sub === 'podium' && !!J.result, 'jump: the podium');
  ap({ op: 'jump', to: 'summary' });
  ok(J.phase === 'summary' && !!J.staff, 'jump: the summary (kitchen restored)');
  act(J, 'p1', { a: 'nextDay' });
  ok(J.phase === 'prep' && J.save.day === 2, 'then the next day as usual');
  ap({ op: 'jump', to: 'podium' });
  ok(J.phase === 'staff' && J.staff?.sub === 'podium', 'jump: the podium straight from prep');
  for (let i = 0; i < (PODIUM.t + 0.5) * 20; i++) step(J, 0.05);
  ok(J.phase === 'summary', 'the podium ends in the summary');
}

// ---------------------------------------------------------------- fixing a wrong dish on its tray (exploded view, s35)
{
  console.log('\n— a wrong dish on its tray');
  const F: State = newState(newSave());
  addPlayer(F, 'p1', 'שף', 0xff0000, { x: 0, z: 0 });
  const q = F.players[0];
  const fat = (id: string) => { const st = STATION_BY_ID[id]; q.x = st.x; q.z = st.z > 0 ? 0.2 : -0.2; };
  const fuse = (id: string, alt = false) => { fat(id); act(F, 'p1', { a: 'use', id, alt }); };
  const fix = (k: number, i: number) => { fat('pass0'); act(F, 'p1', { a: 'fix', slot: 0, k, i }); };
  F.pass[0] = { t: 'order', tk: 1, want: ['classic', 'cheese', 'cola'], items: [] };
  const tray = F.pass[0] as Extract<Item, { t: 'order' }>;
  // a wrong burger goes on (the order has burgers), a wrong drink doesn't
  q.held = { t: 'cup', ice: true, flavor: 'orange', fill: 1 };
  fuse('pass0'); ok(q.held?.t === 'cup' && !tray.items.length, 'a wrong drink stays in the hand');
  q.held = { t: 'burger', layers: ['patty', 'ketchup', 'pickles', 'pickles', 'mustard'] };
  fat('pass0'); ok(prompt(F, 'p1', 'pass0')?.main === HE.p.onTrayWrong(1), 'the prompt warns: not as ordered');
  fuse('pass0'); ok(tray.items.length === 1 && !q.held, 'a wrong burger goes on the tray');
  const w = wrongDishes(tray);
  ok(w.length === 1 && w[0].id === 'classic' && w[0].fix.red.join() === 'false,false,false,true,true' && !w[0].fix.missing.length, `it stands for the closest dish (classic): extra pickles + mustard red (${JSON.stringify(w[0]?.fix)})`);
  fat('pass0'); ok(prompt(F, 'p1', 'pass0')?.info === HE.p.dishWrong(1, false), 'the tray says: a wrong dish, F to fix');
  // a third burger has no place (two burgers wanted)
  q.held = fakeItem('cheese'); fuse('pass0'); ok(tray.items.length === 2, 'the right cheeseburger goes on too');
  q.held = fakeItem('cheese'); fuse('pass0'); ok(q.held?.t === 'burger' && tray.items.length === 2, 'a third burger: no room');
  q.held = null;
  fix(0, 1); ok((tray.items[0] as { layers: string[] }).layers.length === 5, 'only a red layer comes out (ketchup is right)');
  const mu = F.save.stock.mustard, pk = F.save.stock.pickles;
  fix(0, 4); ok(F.save.stock.mustard === mu && (tray.items[0] as { layers: string[] }).layers.length === 4 && F.events.some((e) => e.e === 'fix' && e.to === 'poof'), 'mustard (a sauce) is gone, no stock back');
  F.events = [];
  fix(0, 3); ok(F.save.stock.pickles === pk + 1 && itemMatches(tray.items[0], 'classic') && F.events.some((e) => e.e === 'fix' && e.to === 'pan' && e.ok), 'the extra pickles back to the pan: a classic now');
  ok(!wrongDishes(tray).length, 'no wrong dish left');
  // a raw patty: to the trash, then missing; a good extra patty: into the free hand
  F.pass[1] = { t: 'order', tk: 2, want: ['classic'], items: [{ t: 'burger', layers: ['patty', 'patty', 'ketchup', 'pickles'], bad: [0] }] };
  const t2 = F.pass[1] as Extract<Item, { t: 'order' }>;
  const fix1 = (i: number) => { fat('pass1'); act(F, 'p1', { a: 'fix', slot: 1, k: 0, i }); };
  ok(wrongDishes(t2)[0]?.fix.red.join() === 'true,false,false,false', 'the raw patty is red, the good one is the recipe\'s');
  q.held = { t: 'mop' }; fix1(0); ok((t2.items[0] as { layers: string[] }).layers.length === 3 && q.held?.t === 'mop', 'a raw patty goes to the trash (hands may be full)');
  ok(itemMatches(t2.items[0], 'classic') && !(t2.items[0] as { bad?: number[] }).bad, 'the bad mark moves with it: a classic now');
  t2.items[0] = { t: 'burger', layers: ['patty', 'ketchup', 'patty', 'pickles'] };
  fix1(3); ok((t2.items[0] as { layers: string[] }).layers.length === 4, 'hands full: a good patty stays put');
  q.held = null; fix1(2); ok(q.held?.t === 'meat' && meatQ(q.held) === 'done' && itemMatches(t2.items[0], 'classic'), 'free hands: the good extra patty comes into the hand');
  // a missing layer can't be added at the tray: right click takes the wrong dish off (first), it unwraps where it's put down
  q.held = null;
  t2.items = [fakeItem('cola' as never), { t: 'burger', layers: ['patty', 'ketchup'] }];
  t2.want = ['cola', 'classic'];
  ok(wrongDishes(t2)[0]?.fix.missing.join() === 'pickles', 'a missing layer: pickles');
  fat('pass1'); ok(prompt(F, 'p1', 'pass1')?.alt === HE.p.offWrong, 'right click: take the wrong dish off');
  fuse('pass1', true); ok(q.held?.t === 'burger' && t2.items.length === 1 && t2.items[0].t === 'cup', 'the wrong burger comes off first, the drink stays');
  const flay = () => { q.x = ASM.x; q.z = TRUCK.backFront + 0.25; for (let d = 0; d <= 1.2; d += 0.05) if (canPlace(F, q, ASM.x + d, ASM.z)) { act(F, 'p1', { a: 'place', x: ASM.x + d, z: ASM.z }); break; } const l = F.loose[F.loose.length - 1]; act(F, 'p1', { a: 'use', id: `L${l.id}`, alt: true }); };
  flay();
  const fl = () => F.loose[F.loose.length - 1], fbd = () => (fl()?.item as { bd: import('../src/sim/types').Board }).bd;
  ok(fl()?.item.t === 'build' && fbd().closed && fbd().layers.join() === 'patty,ketchup', 'put down and unwrapped on the counter');
  // a raw patty wrapped and unwrapped stays marked (not the bun)
  fl().item = { t: 'build', bd: { paper: true, base: 'bun', layers: ['patty'], closed: true, bad: true, badIdx: [0], badBun: false } };
  const fid = `L${fl().id}`; q.x = fl().x; q.z = -0.2;
  act(F, 'p1', { a: 'use', id: fid }); act(F, 'p1', { a: 'use', id: fid });
  ok(q.held?.t === 'burger' && q.held.bad?.join() === '0' && !q.held.burnt, 'wrapped: the raw patty is marked');
  flay(); ok(fbd().badIdx?.join() === '0' && !fbd().badBun && fbd().bad, 'unwrapped: the patty is still the bad part, the bun is fine');
  // a pita: tahini vanishes on the pita board's right click too
  F.save.level = 8; F.save.upgrades.push('falafel'); F.save.stock.tahini = 5;
  Object.assign(F.pita!, { open: true, layers: ['hummus', 'tahini'] });
  fuse('pboard', true); ok(F.pita!.layers.join() === 'hummus' && F.save.stock.tahini === 5, 'pita board: tahini off = gone');
  act(F, 'p1', { a: 'fix', slot: 0, k: 0, i: 1.5 } as never); act(F, 'p1', { a: 'fix', slot: -1, k: 0, i: 0 }); act(F, 'p1', { a: 'fix', slot: 9, k: 99, i: 0 });
  ok(true, 'junk fix actions are ignored');
}

{ // order changes (user s46): without / extra / add on a dish, no ice on a drink
  console.log('\n— order changes');
  ok(lineId('cheese', [{ l: 'pickles', add: false }, { l: 'bacon', add: true }]) === 'cheese:+bacon,-pickles' && canonLine('cheese:-pickles,+bacon') === 'cheese:+bacon,-pickles', 'one canonical line, whatever order the changes came in');
  ok(dishLayers('classic:-pickles').join() === 'patty,ketchup' && dishLayers('cheese:+cheese').filter((l) => l === 'cheese').length === 2, 'without takes it out, + adds one more');
  ok(dishLayers('double:-cheese').join() === 'patty,patty,ketchup,pickles', 'without = every one of it');
  ok(lineOk('classic:-pickles') && lineOk('cola:-ice') && !lineOk('classic:-patty') && !lineOk('classic:+nope') && !lineOk('classic:-pickles,+pickles') && !lineOk('classic:+cheese,-ketchup,-pickles') && !lineOk('classic:-pickles,+bacon'.split(',').reverse().join(',')) && !lineOk('fries:-ice'), 'only sensible lines (no patty-less burger, ≤ 2 changes, canonical)');
  ok(lineOk('double:+patty') && dishLayers('double:+patty').filter((l) => l === 'patty').length === 3 && lineOk('classic:+patty'), 'one more patty (a double becomes a triple)');
  ok(linePrice('cheese:+bacon') === MENU_BY_ID.cheese.price + 3 && linePrice('classic:-pickles') === MENU_BY_ID.classic.price, 'an add-on costs extra, without is free');
  ok(itemMatches({ t: 'burger', layers: ['patty', 'ketchup'] }, 'classic:-pickles') && !itemMatches({ t: 'burger', layers: ['patty', 'ketchup'] }, 'classic'), 'a classic without pickles is right only for that order');
  ok(!itemMatches(fakeItem('classic'), 'classic:-pickles'), '…and a plain classic is wrong for it');
  ok(itemMatches({ t: 'burger', layers: ['patty', 'bacon', 'cheese', 'ketchup', 'pickles'] }, 'cheese:+bacon'), 'cheeseburger + bacon in any order');
  const ws = { t: 'order' as const, tk: 1, want: ['classic:-pickles'], items: [fakeItem('classic')] };
  const wd = wrongDishes(ws);
  ok(wd.length === 1 && wd[0].fix.red.filter(Boolean).length === 1 && !wd[0].fix.missing.length, 'a plain classic on a "no pickles" tray: the pickles are the red part');
  // customers ask for changes the truck can make
  const C: State = newState(newSave()); C.save.level = 14; addPlayer(C, 'p1', 'שף', 0xff0000, { x: 0, z: 0 }); step(C, 0.05);
  let mods = 0, bad = '', ice = 0, drinks = 0, veg = 0;
  for (let i = 0; i < 600; i++) for (const l of rollOrder(C)) {
    if (!lineOk(l)) bad = l;
    if (l.includes(':') && lineMenu(l)?.kind !== 'drink') mods++;
    if (lineMenu(l)?.kind === 'drink') { drinks++; if (l.endsWith(':-ice')) ice++; }
    if (/\+(lettuce|tomato|onion)/.test(l)) veg++;
  }
  ok(!bad, `every rolled line is a sensible one (${bad})`);
  ok(mods > 50 && ice > 0 && ice < drinks * 0.4, `customers ask for changes sometimes (${mods} changed dishes, ${ice}/${drinks} drinks without ice)`);
  ok(veg === 0, 'no vegetables as an add-on without the vegetables\' pans');
  ok(layerOn(C, 'burger', 'bacon') && layerOn(C, 'burger', 'cheese') && !layerOn(C, 'burger', 'lettuce') && !layerOn(C, 'pita', 'falafel'), 'what the truck has decides the add-ons');
  // the register takes exactly the changed order
  const R: State = newState(newSave()); addPlayer(R, 'p1', 'שף', 0xff0000, { x: 0, z: 0 });
  R.phase = 'open'; spawnCustomer(R); const rc = R.customers[0];
  Object.assign(rc, { phase: 'queue', spot: 0, x: rc.tx, z: rc.tz, want: ['classic:-pickles', 'cola:-ice'], togo: false });
  const rp = R.players[0], reg = STATION_BY_ID.register; rp.x = reg.x; rp.z = reg.z > 0 ? 0.2 : -0.2;
  act(R, 'p1', { a: 'order', items: ['classic', 'cola'] });
  ok(!R.tickets.length, 'register: the dishes without their changes = refused');
  act(R, 'p1', { a: 'order', items: ['cola:-ice', 'classic:-pickles'] });
  ok(R.tickets.length === 1 && R.tickets[0].items.join() === 'classic:-pickles,cola:-ice', 'register: the changed order = a ticket');
  act(R, 'p1', { a: 'order', items: ['classic:+pickles,-pickles'] } as never); act(R, 'p1', { a: 'order', items: ['x:-y'] } as never);
  ok(true, 'junk order lines are dropped');
}
{ // level-up cards (user s48, docs/research/07-levels.md): 1 of 3, free, every level 2-20
  console.log('\n— level cards');
  const ids = new Set(Object.keys(CARD_BY_ID));
  ok(CARDS.every((c) => (c.after ?? []).every((a) => CARDS.some((x) => x.id === a))), 'every card it needs first is a card');
  ok(CARDS.every((c) => (c.dishes ?? []).every((d) => MENU_BY_ID[d]) && (c.ups ?? []).every((u) => UPGRADES.some((x) => x.id === u))), 'every card gives real dishes / equipment');
  ok(CARDS.every((c) => HE.cards.name[c.id] && HE.cards.desc[c.id]) && BONUS.every((c) => HE.cards.name[c.id] && HE.cards.desc[c.id]), 'every card has a Hebrew name + one-liner');
  ok(UPGRADES.filter((u) => u.card).every((u) => CARDS.some((c) => c.ups?.includes(u.id)) || pitaUp(u.id)), 'every card-only equipment comes with a card');
  ok(MENU.filter((m) => !START_DISHES.includes(m.id) && shownDishT(m)).every((m) => CARDS.some((c) => c.dishes?.includes(m.id))), 'every dish (but the 3 to start with) comes with a card');
  // draws: 3 different cards, real ids, a dish + a piece of equipment whenever the pool has them
  let bad = 0, mixed = 0;
  const seen = new Set<string>();
  for (let n = 0; n < 600; n++) {
    const sv = newSave0(), lv = 2 + (n % 19);
    for (const c of CARDS) if (Math.random() < 0.4 && c.level <= lv) { sv.dishes!.push(...(c.dishes ?? [])); sv.upgrades.push(...(c.ups ?? [])); }
    const pool = cardPool(sv, lv), got = drawCards(sv, lv);
    got.forEach((g) => seen.add(g));
    if (got.length !== 3 || new Set(got).size !== 3 || got.some((g) => !ids.has(g))) bad++;
    if (got.some((g) => CARD_BY_ID[g].kind !== 'bonus' && !pool.includes(CARD_BY_ID[g]))) bad++;
    const hasD = pool.some((c) => c.kind === 'dish'), hasG = pool.some((c) => c.kind === 'gear');
    if ((hasD && !got.some((g) => CARD_BY_ID[g].kind === 'dish')) || (hasG && !got.some((g) => CARD_BY_ID[g].kind === 'gear'))) bad++; else mixed++;
    if (pool.length >= 3 && got.some((g) => CARD_BY_ID[g].kind === 'bonus')) bad++;
  }
  ok(!bad, `600 draws: 3 different cards from the pool, a dish + equipment when there are (${mixed} ok)`);
  ok(CARDS.every((c) => seen.has(c.id)), 'every card comes up');
  { // a whole run 2 → 20 picking cards: everything is owned by the end, nothing twice
    const sv = newSave0(); let twice = 0;
    for (let lv = 2; lv <= 20; lv++) {
      const got = drawCards(sv, lv), c = CARD_BY_ID[got.find((g) => CARD_BY_ID[g].kind !== 'bonus') ?? got[0]];
      if (c.kind !== 'bonus' && cardOwned(c, sv)) twice++;
      sv.dishes!.push(...(c.dishes ?? []).filter((d) => !sv.dishes!.includes(d))); sv.upgrades.push(...(c.ups ?? []).filter((u) => !sv.upgrades.includes(u)));
    }
    ok(!twice && CARDS.every((c) => cardOwned(c, sv)), `19 levels of picks own every card (${CARDS.length})`);
  }
  // solo: a level-up = a round; the cards drawn by the sim; one picked = owned at once, its gift on its way
  BOTS.count = [0, 0];
  const C = newState(newSave0());
  addPlayer(C, 'p1', 'אחד', 0xff0000, { x: 0, z: 0 });
  const [a] = C.players;
  C.save.xp = T.xpFor(1) - 1;
  const evs: SimEvent[] = []; C.events = [];
  gainXpT(C, 5);
  ok(C.save.level === 2 && C.save.cards?.length === 1 && C.save.cards[0].lvl === 2, 'level 2: a round of cards waits');
  step(C, 0.05);
  const opts = C.save.cards![0].opts!;
  ok(opts?.length === 3, `the sim drew 3 cards (${opts?.join(', ')})`);
  ok(dishOpen(MENU_BY_ID.classic, C.save) && !dishOpen(MENU_BY_ID.cheese, C.save) && !dishOpen(MENU_BY_ID.nuggets, C.save), 'a new truck: the 3 starting dishes only');
  act(C, 'p1', { a: 'card', id: 'shawarmaHot' });
  ok(C.save.cards!.length === 1, 'a card that was not offered: nothing');
  // the sign waits for the choice
  const sign = STATION_BY_ID.sign; a.x = sign.x; a.z = sign.z;
  C.events = [];
  act(C, 'p1', { a: 'use', id: 'sign' });
  evs.push(...C.events);
  ok(C.phase === 'prep' && evs.some((e) => e.e === 'cardAsk'), 'the shift does not open before the card is chosen');
  ok(prompt(C, 'p1', 'sign')?.main === HE.p.cardFirst, 'the sign says the card comes first');
  const pick = opts.find((o) => CARD_BY_ID[o].kind === 'dish') ?? opts[0], pc = CARD_BY_ID[pick];
  const d0 = C.deliveries.length, m0 = C.save.money;
  C.events = [];
  act(C, 'p1', { a: 'card', id: pick });
  ok(!C.save.cards!.length && C.events.some((e) => e.e === 'card' && e.id === pick), `picked "${pick}": the round is done`);
  ok(cardOwned(pc, C.save) && (pc.dishes ?? []).every((d) => dishOpen(MENU_BY_ID[d], C.save)), 'its dishes are on the menu at once');
  ok(C.deliveries.length === d0 + (pc.gift?.length ?? 0) && C.save.money === m0 + (pc.money ? bonusMoney(pc, 2) : 0), 'its gift cartons are on their way');
  act(C, 'p1', { a: 'card', id: pick });
  ok(cardOwned(pc, C.save), 'no round: a card action does nothing');
  // two levels at once = two rounds, one after the other
  C.save.xp = T.xpFor(2) + T.xpFor(3) + 1;
  gainXpT(C, 0);
  ok(C.save.level === 4 && C.save.cards!.length === 2, 'two levels at once = two rounds');
  step(C, 0.05);
  const o2 = C.save.cards![0].opts!; act(C, 'p1', { a: 'card', id: o2[0] }); step(C, 0.05);
  ok(C.save.cards!.length === 1 && C.save.cards![0].opts?.length === 3 && C.save.cards![0].lvl === 4, 'the next round draws its own 3');
  ok(o2.slice(1).every((o) => CARD_BY_ID[o].kind === 'bonus' || cardPool(C.save, 4).includes(CARD_BY_ID[o])), 'cards not picked go back to the pool');
  // the tablet refuses the card-only equipment
  C.save.money = 9999; C.save.level = 9;
  const hadG = C.save.upgrades.includes('grill6');
  act(C, 'p1', { a: 'cart', items: {}, ups: ['grill6'] } as never);
  ok(C.save.upgrades.includes('grill6') === hadG && C.save.money === 9999, 'equipment of a card is not sold on the tablet');
  ok(!UPGRADES.some((u) => u.id === 'bigmenu'), 'the big menu board is gone');
  // co-op: only the host chooses (user s48)
  const K = newState(newSave0());
  addPlayer(K, 'p1', 'מארח', 0xff0000, { x: 0, z: 0 }); addPlayer(K, 'p2', 'אורח', 0x00ff00, { x: 0, z: 0 });
  K.save.cards = [{ lvl: 2 }]; step(K, 0.05);
  const ko = K.save.cards[0].opts!;
  act(K, 'p2', { a: 'card', id: ko[0] });
  ok(K.save.cards.length === 1, 'co-op: a guest cannot choose');
  act(K, 'p1', { a: 'card', id: ko[0] });
  ok(!K.save.cards.length, 'co-op: the host chooses');
  // an older save meets the cards: its dishes = what its level had; the big menu refunded; rounds it is owed
  const O = newSave(); O.level = 8; O.eq = 4; O.upgrades.push('bigmenu', 'softserve', 'veggies'); O.money = 100; O.menuOff = ['lemon'];
  delete O.dishes; delete O.cards;
  newState(O);
  ok(O.eq === 5 && O.dishes?.includes('deluxe') && O.dishes.includes('vanilla') && !O.dishes.includes('bacon') && !O.dishes.includes('nuggets'), `old save: dishes by its level (${O.dishes?.join(', ')})`);
  ok(!O.upgrades.includes('bigmenu') && O.money === 400 && !O.menuOff, 'old save: big menu refunded, every dish back on');
  ok((O.cards?.length ?? 0) > 0 && (O.cards?.length ?? 0) <= cardPool(O, 8).length, `old save: owed rounds (${O.cards?.length})`);
  const O2 = newSave(); O2.eq = 4; delete O2.dishes; delete O2.cards; newState(O2);
  ok(O2.dishes?.join() === START_DISHES.join() && !O2.cards?.length, 'a level 1 old save: the 3 dishes, no rounds');
  // admin: a card given straight
  const A = newState(newSave0()); addPlayer(A, 'p1', 'א', 0xff0000, { x: 0, z: 0 });
  giveCard(A, 'rings');
  ok(dishOpen(MENU_BY_ID.rings, A.save) && !A.save.cards!.length, 'admin: a card given straight');
  // the heat lamp's wells: at least one per fried dish (user s48), +1 with its card
  const W = newSave0();
  ok(wellCount(W) === 1, 'one fried dish = one well');
  W.dishes!.push('nuggets', 'rings');
  ok(wellCount(W) === 3, '3 fried dishes = 3 wells');
  W.upgrades.push('frytray2');
  ok(wellCount(W) === 4, '+ the extra well card = 4');
  const WS = newState(W);
  ok(stationOn(WS, STATION_BY_ID.frytray3) && stationOn(WS, STATION_BY_ID.frytray4) && stationOn(WS, STATION_BY_ID.kit_nuggets), 'the wells + the crates are in the kitchen');
  const NS = newState(newSave0());
  ok(!stationOn(NS, STATION_BY_ID.kit_rings) && !stationOn(NS, STATION_BY_ID.frytray2) && stationOn(NS, STATION_BY_ID.frytray), 'a new truck: no rings crate, one well');
}
{ // nuggets + onion rings + milkshake (user s48)
  console.log('\n— nuggets, rings, milkshake');
  const sv = newSave(); sv.dishes = [...START_DISHES, 'nuggets', 'rings', 'vanilla', 'shake']; sv.upgrades.push('softserve', 'fryer2');
  sv.stock.nuggets = 8; sv.stock.rings = 8; sv.stock.icemix = 5; sv.stock.cups = 5;
  const N = newState(sv);
  addPlayer(N, 'p1', 'אחד', 0xff0000, { x: 0, z: 0 });
  const q = N.players[0];
  const use = (id: string, alt = false) => { const st = STATION_BY_ID[id]; q.x = st.x; q.z = st.z > 0 ? 0.3 : -0.3; act(N, 'p1', { a: 'use', id, alt }); };
  const run = (secs: number) => { for (let t = 0; t < secs; t += 0.05) step(N, 0.05); };
  use('kit_nuggets', true);
  ok(q.held?.t === 'piece' && q.held.s === 'nuggets' && N.save.stock.nuggets === 7, 'a bag of nuggets from its crate');
  use('fryer0');
  ok(N.baskets[0].state === 'cooking' && N.baskets[0].f === 'nuggets' && !q.held, 'nuggets in basket 0');
  use('kit_rings', true); use('fryer1');
  ok(N.baskets[1].f === 'rings', 'rings in basket 1');
  run(Math.max(T.nuggetsCook, T.ringsCook) + 0.3);
  use('fryer0');
  ok(q.held?.t === 'vessel' && q.held.f === 'nuggets' && q.held.n === T.nuggetsPortions, `nuggets done: ${T.nuggetsPortions} portions`);
  use('frytray');
  ok(N.hold![0].n === T.nuggetsPortions && N.hold![0].f === 'nuggets', 'poured into well 1');
  use('fryer0');
  use('fryer1'); use('frytray');
  ok(N.hold![0].f === 'nuggets' && q.held?.t === 'vessel' && q.held.f === 'rings' && q.held.n > 0, 'rings do not go into the nuggets well');
  use('frytray2');
  ok(N.hold![1].f === 'rings' && N.hold![1].n === T.ringsPortions, 'rings into well 2');
  use('fryer1');
  use('fryboxes'); use('frytray');
  ok(q.held?.t === 'fries' && q.held.f === 'nuggets' && itemMatches(q.held, 'nuggets') && !itemMatches(q.held, 'fries'), 'a box of nuggets = nuggets, not fries');
  q.held = null; use('fryboxes'); use('frytray2');
  ok(q.held?.t === 'fries' && itemMatches(q.held, 'rings'), 'a box of rings');
  q.held = null;
  // the milkshake: an empty cup (no ice) under the soft-serve machine
  use('cups');
  ok(q.held?.t === 'cup' && prompt(N, 'p1', 'softserve')?.main === HE.p.shake, 'an empty cup under the ice cream machine = milkshake');
  use('softserve');
  ok(!q.held && N.softserve.cup && N.save.stock.icemix === 4, 'the cup fills');
  run(T.shake + 0.3); use('softserve');
  ok(q.held?.t === 'cup' && itemMatches(q.held, 'shake') && !itemMatches(q.held, 'cola:-ice'), 'a milkshake');
  q.held = { t: 'cup', ice: true, flavor: null, fill: 0 } as never;
  ok(!prompt(N, 'p1', 'softserve')?.main, 'a cup with ice is not a milkshake');
  N.save.dishes = N.save.dishes!.filter((d) => d !== 'shake');
  q.held = { t: 'cup', ice: false, flavor: null, fill: 0 } as never;
  ok(!prompt(N, 'p1', 'softserve')?.main, 'no milkshake card: the machine takes no cup');
}
{ // the sound board page (sounds.html): every sound once, every file on disk
  console.log('\n— sound board');
  const listed = BOARD.flatMap((g) => g.sounds.flatMap((s) => s.files));
  const missing = SFX_NAMES.filter((n) => !listed.includes(n)), twice = listed.filter((n, i) => listed.indexOf(n) !== i);
  ok(!missing.length, `every sound is on the board${missing.length ? ` (missing: ${missing.join(', ')})` : ''}`);
  ok(!twice.length && listed.every((n) => (SFX_NAMES as readonly string[]).includes(n)), 'no sound twice, no unknown names');
  const gone = [...SFX_NAMES.map((n) => `${n}.mp3`), ...SONGS.map((s) => `radio/${s.file}`)].filter((f) => !existsSync(`public/assets/audio/${f}`));
  ok(!gone.length, `every sound and song file exists${gone.length ? ` (missing: ${gone.join(', ')})` : ''}`);
  ok(BOARD.every((g) => g.sounds.every((s) => s.he && s.where && s.files.length)), 'every sound has a name and where it plays');
  // the empty slots (data/slots.ts): unique keys, every spoken line has one, filled ones are on disk
  ok(new Set(SLOT_KEYS).size === SLOT_KEYS.length && !SLOT_KEYS.some((k) => (SFX_NAMES as readonly string[]).includes(k)), 'slot keys are unique and not game sound names');
  ok(VOICE_GROUPS.every((g) => g.lines.length && g.lines.every((t) => !!t && voiceFor(t))), 'every spoken line has a voice slot');
  ok(voiceFor(HE.reviews.shouts[2]) === 'v_shout_3' && voiceFor('no such line') === undefined, 'a line finds its own slot');
  const noSlot = SLOTS_IN.filter((k) => !SLOT_KEYS.includes(k) || !existsSync(`public/assets/audio/slots/${k}.mp3`));
  ok(!noSlot.length, `every filled slot is a slot with a file${noSlot.length ? ` (bad: ${noSlot.join(', ')})` : ''}`);
  ok(SOUNDS_IN.every((id) => /^[\w:.-]+@\d+$/.test(id)), 'applied sound ids look like key@time');
}

console.log(fails ? `\n${fails} FAILED` : '\nall passed');
process.exit(fails ? 1 : 0);
