# 05 — Staff meal (after the shift) + menu choice

User idea, 2026-12-06 s18. Plan only; numbers go to `tuning.ts` (`STAFF`), strings to `strings.ts`.

## A. Menu choice per shift (do later, when it gets crowded)

- New foods (sabich, shawarma, …) only at **advanced levels** (≥ 15), after the current list.
- `MENU_SLOTS` in tuning (start: **8** dishes). While the unlocked dishes fit, all are on the menu (as now).
- Once unlocked > slots: the tablet's **menu tab** in prep gets on / off toggles (`Save.menuOn: string[]`,
  action `menu`, prep only, max `MENU_SLOTS`, at least 1 main). New unlocks start **off** if the menu is full
  (toast "נפתחה מנה חדשה — אפשר להכניס אותה בתפריט").
- `rollOrder` uses only `menuOn`; stock warnings / pan tiles for dishes that are off fade out.
- Later: an upgrade "לוח תפריט גדול" +2 slots.

## B. Staff meal ("ארוחת צוות") — a mini mode after closing

### Flow (new phase `staff` between `closing` and `summary`)
1. **Closing** as now: no new customers, the last ones leave. The closing chores (dirty tables, stains, boxes)
   are listed in the task panel. When every customer is gone, a big button on the sign / HUD:
   **"סגרנו! לארוחת צוות"** (or it starts by itself 20 s after the last customer left).
2. **Draw**: a slot-machine roll over the chefs' names → one **cook** (`S.staff.cook`). Everybody else is
   teleported out the back door; the truck is **locked for them** (same as community service: `truckZone`).
3. **Order**: an **order kiosk** outside by the hatch (station `kiosk`, active only in `staff`). Each player opens a
   kiosk screen (pictures of the shift's dishes, ± per dish) and sends an order: max **3 items, max 2 mains**
   (`STAFF.maxItems`, `STAFF.maxMains`). The cook orders too, from the POS inside. A staff ticket = the player's
   name + their chef's face on the ticket rail (gold border, "צוות").
4. **Cook**: the cook makes everything with the normal stations. **Separate stock**: on entering `staff` the
   real stock + machine states are snapshotted (`S.staff.backup`), every pan / bin is full and free; on leaving,
   the snapshot is restored → the real truck is untouched (no stock used, no money, no reviews, no XP from food).
   No deliveries / spoiling / fires-to-pay; a fire can still happen (fun) but is cleared at the end.
5. **Serve**: the cook puts a finished order on the pass → the hungry player walks to the hatch and takes it
   (or the cook throws it?—no: take it) → sits at a table (all tables are clean for the meal) → eats.
   The cook serves their own order to themselves, then walks out to the table.
6. **Eat together**: when everyone has food and sits, a short eating scene (~15 s: munch, cheers, burps).
7. **Ending animation**: everyone stands, group cheer / dance, truck lights switch off one by one, camera pulls
   out to a wide shot of the truck at night, title card "המשמרת נגמרה!" → shift summary (with a new
   "ארוחת צוות" block: coins per player + funny awards: "הכי מעצבן", "שף השבוע", "הכי מסטול").

### "End shift" button
- On the HUD from the start of the staff meal, **disabled** with a countdown until `STAFF.skipAfter` = **300 s**.
- After that: solo → ends at once; co-op → a vote (more than half of the players; host's press counts double
  for 2 players) → straight to the ending animation (short version) → summary.

### What the others do outside (while waiting)
All from **baskets outside the truck** (staff mode only; nothing from the real stock), each action pays a few
coins (with a cooldown + a cap per meal so spamming doesn't farm):
- **Throw tomatoes / eggs** at the truck (aim + left click, arc): a splat decal on the truck skin (washes off at
  the end); through the hatch / window → splat on the cook's screen (wipe with hold E) or a red splash on the
  counter.
- **Throw junk into the truck** through the hatch / back window: rubber chicken, toilet roll, flip-flop, water
  balloon. Lands as a `loose` junk item inside: the cook has to step around / clear it (left click = throw it
  back out; it can come back…). Water balloon = a puddle to mop.
- **Joints**: a basket of joints (staff mode) → smoke outside as usual (high, coins for each one).
- **Football**: a ball on the promenade, kick it by walking into it / left click (simple physics: velocity +
  friction + bounce off the truck / tables); two small goals on the sand → goal = coins + cheer. Kicking it at the
  hatch is allowed.
- **Honk the horn** (truck cab, from outside) and **ring the order bell** at the hatch nonstop.
- **Rock the truck** (2+ players pushing on the same side) → the camera inside wobbles, things on the counter slide.
- **Spray graffiti** on the livery (a few stencils: mustache on the logo, heart, "השף מסריח"); washes off at the end.
- Emote wheel dances / middle finger at the cook as usual.
(more later: water pistol, firecracker under the truck, stealing the cook's fries from the pass.)

### Money = "מטבעות צוות" (personal, not the truck's)
- A personal wallet per player (`cft-coins` on the device, later in the cloud save), shown on the summary and
  the HUD during the meal. Spent later (skins / looks / hats — decided later).
- **Cook**: per dish `STAFF.payDish` (5) + speed tip (full when served within `STAFF.fastSecs` of the order,
  falling to 0 at `STAFF.lateSecs`) − **fine** when late past `lateSecs` (−2), wrong item served (−3), burnt / raw
  part (−2), food dropped on the floor (−1). Never below 0 per meal.
- **Others**: tomato / egg hit on the truck 1, hit on the cook 3, junk inside 2, goal 3, joint smoked 2,
  graffiti 2, horn 0 (just noise) — cooldowns + `STAFF.othersCap` (25 per meal).

### Solo (one chef)
Same flow, but nobody is drawn: you order at the POS, cook, take it out to a table, eat, ending animation.
✅ s20 (stage 5): **1-3 NPC crew mates** come (`src/sim/bots.ts`, `BOTS` in tuning): bean characters with random
looks and Hebrew names (`HE.bots`), Players with a `bot` brain run by the sim (host). They order at the kiosk, then
pick pranks at random (throw tomatoes / eggs / junk at the cook, the hatch or the truck with real arcs, kick the
ball at a goal, honk / ring, spray graffiti, push the truck together, smoke a joint, dance); when their order is
on the pass they wait at the hatch for the tray, then sit and eat. They don't vote (the solo chef ends it alone)
and go home after the summary.

### Tech
- `Phase` + `'staff'`; `State.staff = { cook, t, sub: 'draw'|'order'|'cook'|'eat'|'end', orders, backup,
  thrown[], splats[], ball, votes, coins: Record<pid, number> }`.
- Reuse tickets (`Ticket.staff = pid`), serve logic (`matchTicket`), customers' table / eating code for players.
- Throwing: generic `projectile` list in sim (pos, vel, kind), stepped at 20 Hz, events for splats.
- Network: all in `State` as usual; coins are applied on each client from a `coins` event for its own pid.
- Tests: `sim.test.ts` scripted staff meal (draw, orders, stock restored exactly, coins, skip after 300 s).

### Build order (stages)
1. ✅ s18: Phase + draw + lock outside + kiosk orders + separate stock + serve + eat + summary coins (playable core).
   Built as planned, except: the meal starts from the sign (no auto start), food is handed over as a tray item.
2. ✅ s19: Baskets: tomatoes / eggs / junk throwing + splats; joints basket. Built: 4 baskets in a row on the
   promenade facing the hatch (`BASKETS` in layout, station kind `basket`), item `throw` (tomatoes ×4, eggs ×3, one
   piece of junk: rubber chicken / toilet roll / flip-flop / water balloon), left click throws along the camera with
   a dotted arc preview (`aimShot` + `flyShot` shared by sim and client). Shots fly as a pure arc in `S.shots`; splats
   on the truck / promenade / counters (`S.splats`, decals with drips), through the hatch or the back door → a stain
   on the kitchen floor (mop) or the junk lands inside; the cook slips on junk on the floor (`slipFor`) and can throw
   it back out; hits on chefs → a splat on their screen. Coins: truck 1, inside 2, cook 3, mate 1 (`prankGap`, capped).
   Everything washes off at the end.
3. ✅ s20: **Rocking the truck**: 4 push spots (hand prints, `PUSH` in layout, station kind `push`), hold E; the truck
   is a damped swing (`S.rock` a / v, `ROCK` in tuning) pumped by every pusher while it swings away from them, capped by
   the swing's amplitude per pusher count (one alone only wobbles it). Inside: the kitchen tilts (client render pass
   `Game.rockOn`: the truck body + everything over it turn about the long axis for that render; the cook's camera rides
   along and rolls part of the way), the cook slides, light things slide off the counters (onto the floor, or out of
   the hatch onto the promenade), things on the pass fall, cups splash, a 3+ pusher swing can knock the cook over.
   Coins per big swing. **Football**: a ball (`S.ball`, pure physics in `stepBall`: walk / run into it, left click =
   lofted kick along the aim), two goals (`GOALS`), goal = coins + "גול!" burst, through the hatch = the ball lands in
   the kitchen (knocks something off the pass), the cook kicks it back out. **Horn** (button on the cab door) and the
   **order bell** (hatch sill): comic word bursts (no sounds yet: real recordings only). **Graffiti**: a 5th crate of
   spray cans (4 sprays a can), left click on the truck sprays the next stencil (mustache, heart, "השף מסריח", crown,
   skull, your name) in your colour, with a preview; washes off at the end.
4. ✅ s20: **Ending + awards**: the ending (`STAFF.outro` 13 s) lines everyone up in a row in front of the hatch
   (`lineupPos`, the cook comes out too, dancing; the baskets are cleared), the camera swings round to them
   (`Game.outroCam`), award cards one after another (`staffAwards`: for each stat in `StaffLog`, who did the most:
   dishes, hits, goals, graffiti, swings, joints, noise, slips; +`payAward` coins each), then the camera pulls out
   and up, the truck's lights go off one by one, the shutter comes down, fade to black → the summary (awards listed
   in the staff block). The cards and the lights run on a local clock (`outroT`), not timers.
