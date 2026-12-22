# Chaotic Food Truck — CLAUDE.md (living doc)

> Update at every milestone and **before** telling the user they can `/clear`. Keep it short: status + decisions + next.

## The game
Browser co-op (up to **4** players) food-truck game **"ההמבורגר של אמאש'ך"** (user s6; `strings.ts` `title`), **Hebrew, RTL from day one**. Stage 1 = rebuild the **food truck mode** of
Roblox *Burger Planet: Fast Food Simulator* (Hidden Pickle Games) **1:1 in gameplay** (management, prep, orders, logic) —
not its look / name / characters. Stage 3 = our twist: chaos and mess — **only the user's ideas** (`docs/research/03-chaos-ideas.md`), built when the user
says so; until then keep copying the original 1:1 and polish UI / visuals. Research: `docs/research/01-…md` (what is known,
what is guessed, the screenshot checklist), assets: `docs/research/02-…md`.

## Working with the user (same method as Porkour)
- **Every reply in Hebrew**, short. Code / docs in English. User has no game-dev experience.
- At the end of every stage: commit + push, **merge to main (= auto deploy)**, update this file, say whether it is safe to `/clear`.
- **Hebrew text must be correct** (user s5): punctuation at the logical end (left), no icons that look like
  punctuation at a line's start, every Latin / number run inside Hebrew (×1.25, 16:00–24:00, codes) wrapped with
  `LTR()` (strings.ts) or `dir="ltr"`; canvas text through `rtlText`. Screenshot every screen you touch and read it.
- **Pending checks**: every final reply ends with the full "Pending user checks" list below until the user reports on an item.
- **Work autonomously.** Ask only what's needed, in short questions. When something is needed from the user: the exact link +
  exactly what to click / copy / paste.
- **Secrets → GitHub Actions secrets** (never in the repo). **Never touch the Porkour repo** (user 2026-12-06; read-only is OK).
- **GitHub: Claude handles it**: push the session branch, PR → merge to `main` (`gh api -X PUT …/pulls/N/merge` works);
  Pages deploys from `main`. Repo-settings / Pages API writes are blocked by the proxy → the user does those by hand.
  Site: https://ohavs.github.io/Chaotic-Food-Truck-/
- **Quick swap after screenshots**: all guessed content lives in `web/src/data/` (menu / recipes / prices / supplies / upgrades
  in `menu.ts`, every timing in `tuning.ts`, station positions in `layout.ts` (parametric: `setLayout('S'|'L')`), every
  Hebrew string in `strings.ts`).
  When the user sends screenshots of the original truck → update those files first.
- **Look (user 2026-12-06):** as close to the original as possible, or at least as good as possible — real assets and
  designed UI, not simple primitives Claude generates. UI and designed elements are the current focus.
- Sounds (Porkour rule): real recordings only, no Kenney audio / synthesized placeholders. s23: gunshots (rifle + bolt,
  pistol, shotgun, uzi = trimmed pistol, click) from freesound via github.com/stujones11/shooter (CC0 / CC BY, credited),
  `public/assets/audio/*.mp3`, played by `view/sfx.ts` (Web Audio, distance + pan from the camera, unlocks on first input).
  s24: toilet sounds (fart, rumble from Minetest "pooping"/"pooper", CC BY-SA 3.0; flush, faucet = also the pee stream,
  door from Minetest homedecor, CC BY-SA 4.0); pitch varied per play. s27: 3 face slaps (freesound CC0, via
  github.com/FujiwaraChoki/supoclip `fx_assets`). s28: kitchen + beach (grill sizzle + loop, fryer drop + loop, basket,
  receipt printer, ding, cash register, glug, splash, espresso, hatch shutter, thump, coin, 5 gull cries + a flock, sea
  loop). s29: footsteps by surface (Presence Footsteps, WTFPL: lino in the truck, wood in the caravan, tile on the
  promenade / shed / restroom, sand on the beach; `footsteps()` in game.ts, stride 0.62 / 0.85 m) + grill-fire loop.
  **s31 (user: private game for 4 friends → any licence OK incl. non-commercial; if it's ever published, swap them)**:
  66 more (`tools/audio_proc2.py`): farts ×6 + long / wet, plops, straining, pee stream, door creak, flies (restroom);
  muffled grumbles `mumble1-9` on every 'bad' speech bubble + ars curses (stand-in for Hebrew curse voices); screams,
  death gasp, bullet hit, laughs (giggle), coughs (joint), eating / burp / gulp; paper wrap, burn, fire whoosh,
  extinguisher, smoke alarm, sprinkler, lighter (emote start), mop, level fanfare, badge; staff meal: whoosh, splats,
  slip, kick, whistle + crowd cheer (goal), car horn ×2, spray can, truck creak; range: glass / tin / cardboard / wood;
  ars bang / table kick; `crowd` loop (customers count, muffled indoors); radio = 12 Goonstation radio tracks
  (`data/radio.ts`, static on change, follows the volume slider). Sources: **Goonstation** `sound/` (CC BY-NC-SA,
  farts / voices / impacts / radio), **/tg/station** `sound/` (muffspeech, coughs, laughs, alarms), SS14, **Moodist**
  (github.com/remvze/moodist: crowd, cafe, restaurant, paper, radio tuning…). Only GitHub (+ npm) is reachable here.
  **Best licensed sources** (raw.githubusercontent / sparse `git clone` work, `gh api` on other repos doesn't):
  Space Station 14 + forks (`Resources/Audio/**/attributions.yml`, license + freesound link per file; avoid entries that
  only say "/tg/station") and Dynamic Surroundings (`CREDITS.md`, freesound CC0 / CC BY). Pipeline: trim + mono +
  `loudnorm` to MP3; loops = crossfaded body with 0.3 s wrap padding both sides, `LOOPS` lengths in sfx.ts
  (`loopStart`/`loopEnd` skip the MP3 encoder delay). `sfx.hum(key, name, vol, at)` each frame + `sfx.tick()` =
  loops (game.ts `sounds()`: sea muffled indoors, grill by meat count / fire, fryers while cooking, random gulls over
  the sea); `fxSound()` maps sim `fx` events to one-shots. Volume slider in the pause menu (`cft-vol`); hidden tab =
  audio suspended. Test hook `window.__sfx`. opengameart / freesound are blocked here.
  **Sound board** (s33, user): `sounds.html` (2nd Vite page, `src/soundboard/`; s34: reachable only by its link, not from the game, `noindex`) lists
  every effect + radio song with a Hebrew name, where it plays, the file name, play / play-all / loops / search /
  volume. Names + loop lengths live in `data/sounds.ts` (shared with `view/sfx.ts`); descriptions in
  `data/soundboard.ts` — **a new sound needs a line there** (sim.test checks every name once + every file exists).
  **Own sounds** (s33c-d, user): on the board every card has "החלפה" (file / drag onto the card or a chip / record with
  the mic). **Empty slots** section first ("מקומות ריקים", `data/slots.ts`): a voice per spoken line (`VOICE_GROUPS`
  = the HE arrays the sim's `say()` picks from, key `v_<group>_<n>`, `voiceFor(text)`; courier / origin lines have
  none), radio songs `song_1..30`, missing effects `SFX_SLOTS` (hand dryer, played after a wash in `wcEvent`), plus
  "צליל חדש" for anything else. Stored only on that device: IndexedDB `cft-sounds`/`files` (`view/soundStore.ts`,
  kinds replace / slot / new; `gain` = RMS matched). The game uses them at once on that device: `sfx.ts` opens IndexedDB
  only when localStorage `cft-snd` is set (no cost for anyone else); `sfx.slot(key)` loads a slot lazily (cache of 24)
  and `Game.say` plays the line's voice instead of the mumble; own songs play first on the caravan radio (local
  playlist, not cut by the shared clock). Download = zip `sounds-for-claude-*.zip` (all, or one item via its ⬇):
  `replace/`, `slots/`, `songs/`, `new/` + `list.json` (every entry has an `id` = key@time) + Hebrew `list.txt`.
  **When the user sends a zip** (chat or Drive): ffmpeg trim + mono + `loudnorm` to MP3: replacements over
  `public/assets/audio/<sound>.mp3` (loops: crossfade + `LOOPS`); voice / effect slots → `public/assets/audio/slots/
  <key>.mp3` + key into `SLOTS_IN`; songs → `radio/` + `data/radio.ts` `SONGS` (with `secs`; ask whether they replace
  the Goonstation tracks); `new` → a new name in `SFX_NAMES` + `soundboard.ts` + wire it. Then add every `id` to
  `data/sounds.ts` `SOUNDS_IN`, so the board deletes those local copies and the game ignores them. Format: MP3 for
  everything (every browser incl. iPhone; decoded once, so playback costs the same as any format).
- **Spoken lines = speech bubbles** (user s27): anything a character says (curses, grumbles, an ars' lines, warnings)
  goes in a bubble over the speaker's head (sim `say(S, c, text)` → event `say` → `Game.say` / `syncSpeech`, HTML
  `#says`, follows the head, clamps to the screen edge when out of view), never a toast. Toasts = game notes only.
- **Buildings are closed** (user s24): the restroom, the shed, the crew rest area… = walls + roof + a door; the roof hides
  while you're inside in third person.

## Tech (`web/`)
TypeScript + Vite 6 + three 0.170, no physics engine (circle vs AABB). `npm test` = scripted shift through the pure sim
(`tests/sim.test.ts`), `npm run build`, CI `.github/workflows/pages.yml` (test + build + Pages on push to main).
- `src/sim/` — **all rules, pure functions over a JSON `State`** (`step`, `act`, `prompt`): built to be host-authoritative
  online (host steps, players send `Action`s + their own position, state snapshots go back). `prompt()` is pure so every
  browser computes its own prompts.
- `src/data/` — menu, tuning, layout (truck frame: +x = cab, +z = hatch / sea; kitchen floor `FLOOR` = 0.5 m), strings.
- `src/view/` — `world.ts` (sky shader, sea, promenade, palms, festoons, day/night, RoomEnvironment reflections),
  `truck.ts` (truck shell + where each machine goes; `anchor(id)` = station point), `exterior.ts` (designed outside:
  extruded cab, lathe wheels, canvas livery per side with holes, marquee sign, lights, gas bottles), `equip.ts` (**designed kitchen
  machines**: griddle, twin fryer + wire baskets, open ingredient pans filled with real food models (pieces = stock),
  soda fountain, ice bin, cup dispenser, soft serve, POS, manager tablet, heat lamps, boards, doors),
  **`bean.ts` = the one base character for everybody** (procedural, round PEAK / gnome style, no models): superellipse
  torso (belly / chest / butt / bulge bumps), rubber-hose noodle arms + legs growing out of the body, a real hand with
  jointed fingers (poses: relaxed / grip / fist / open / MIDDLE / SMOKE), face drawn on the head canvas (eyes, brows,
  nose, mouth, lips, lashes, makeup, glasses, wonky eyes), hair / beard meshes, hats (`HATS`: built or Kenney `wear/`),
  shirt print fitted on the shirt in a chosen font. Clips = same names as before + `Finger` (middle finger, angry
  customers leave with it) + `Smoke` (cigarette, smoke puffs). Floppy springs on head / belly / hat / hands.
  `setMood`, `dispose`. `chars.ts` now only has `Clip` + speech bubbles.
  `items.ts` (item meshes + burger stack + `SlotView`; `dishOf(it)` = the menu dish a burger / pita matches),
  `wraps.ts` (s37: wrapped burger = cream paper with pinwheel folds + a red gingham band, a red sticker with the
  truck's stamp + the dish name on top; the pita's paper cone the same; the takeaway bag's slip is stapled flat to
  its top corner), `boxes.ts` (delivery cartons: label with product icon + Hebrew
  name + ×qty on every side and top — user s6 asked for both; branded tape, blue for frozen), `thumbs.ts` (UI icons rendered from the 3D models), `fx.ts`.
- **Truck size** = crew: `State.size` 'S' (1-2 chefs) / 'L' (3-4), switched only in prep (`sim.ts` step → `setLayout`,
  event `resize`); one plan, stations by id, same rules/save/levels for both. game.ts rebuilds the truck view on change.
- **Robustness (s29)**: `act()` drops malformed actions whole (`sane`: shapes, NaN / Infinity, unknown keys,
  prototype names); the main loop books the next frame first and catches + logs frame errors (`main.ts` `safe`);
  removed meshes go through `view/trash.ts` (`trash(o)` → `flushTrash(scene)` every 0.5 s disposes geometries /
  materials no longer in the scene; textures kept); host snapshots are lean (`lean()`: reviews + looks only when
  changed or every 3 s). `tests/fuzz.ts` = 4 chefs mashing random + junk actions through shifts, staff meal, summary
  (part of `npm test`). **Graphics** (pause menu, `cft-gfx`): auto / high / medium / low (`World.setQuality`: pixel
  ratio, shadow map size + filter, shadows off at 3); auto steps down when frames stay > 26 ms, never back up.
- Camera: first person by default, **V** toggles third person (saved `cft-cam`). **C** (hold) = crouch (`Player.crouch`,
  5th value of the `P` message, bean `crouch`, eyes −0.55 m, `TUNING.crouchSpeed`; Shift is run). **Ctrl** = let the
  mouse go without the pause menu (`freeMouse`, hint `#freeMouse`; Ctrl / a click takes it back). `beforeunload` asks
  before leaving (Ctrl+W while walking); quitting on purpose calls `allowLeave()`.
- **UI rule (user s34)**: never a wall of small pills: group into categories, bigger tiles with big icons. Rows with
  details = a short name + the details in small type under it. **No unstyled native control anywhere** (s34b):
  `ui/controls.css` (game + sound board) styles scrollbars (sun pill), sliders (pill filled by the knob's wide shadow,
  `--rc` colour / `--rh` height; the locker's `.lkSl` keeps its own), checkboxes (= switches), search clear, focus ring.
  Help (H) = `HE.help.groups` (drawn icon per group, rows `[keys, name, detail]`, text right / keys left as CSS keycaps
  `.kc`, mouse pictures; ' + ' = both keys, ' / ' = either).
- **Inventory** (s37, user; `ui/pocket.ts` `#inv`, bottom-right): the hand slot (drawn hand badge, the held item's
  picture + short name under it, a faint hand when empty; replaced the old bottom-centre "ביד: …" text; burgers /
  pitas are named by their dish) + the pocket slots under it (greyed + dashed when empty).
- **Shift panel + stats** (s38, user): top right = `ui/shiftbar.ts` `ShiftBar` (sky dial, time, phase, rush tag
  "שעת עומס" / "עומס מתקרב", day, stats button) + the shift **timeline** (SVG, opening on the right, closing on the
  left: the sim's own `rush()` curve with a flame + "עומס" over each peak, hours, hatched last-order zone, fill +
  marker for now; hidden in the staff meal / summary); side tasks under it in `#rcol`. Level / money / rating left
  the HUD → **stats window Q** (`ui/stats.ts`: level ring + xp bar + next unlocks, money + shift profit, rating;
  this shift's tiles; every chef's points from `S.pstats`); a money change pops "+12" / "−40" left of the panel.
  Room code box = top centre (`#ui.roomOn` pushes the hint / toasts / staff HUD down).
- **Pocket** (s34b, user; `ui/pocket.ts`): cigarettes + joints are NOT on the emote wheel any more. The pocket slots
  of the inventory (picture, count, key number, ember glow while lit, wait ring, "+1" pop);
  **1 / 2** light it (again = put out), **Tab** = the whole pocket (big tiles: status / why not now, the rules, where
  to get more). Future pocket things = a line in `SLOTS` there. Uses the sim's `emote` action as before.
- **Recipe window** (s34c, user; `data/recipes.ts` `recipeSteps(menuId)` = steps with a picture (item / layer / product /
  fryer basket thumbs), title, small detail, optional ingredient chips (any order, ×2 grouped); `ui/recipe.ts` `RecipeBook`): click a
  dish on a HUD ticket (lines show a "?" on hover / when the mouse is free; a hint under the rail until the first open,
  `cft-rhint`) or **B** (opens on the oldest open ticket's first dish, `cft-recipe` = last one). Left: every unlocked
  dish in groups. A new menu kind needs a case in `recipeSteps` + strings in `HE.recipe`.
- **Fixing a wrong dish** (s36, `ui/fixer.ts`, strings `HE.fix`): see backlog 26. s37: F frees the mouse while
  the dish is open (`opened` hook in game.ts, `#ui.fixing` hides the Ctrl hint) and locks it again when it folds
  back (if the browser refuses, e.g. after Esc, the mouse stays free with its hint).
- `src/game/game.ts` — loop: local movement + Roblox-like camera (click = pointer lock, right-drag, wheel zoom to 1st
  person, ray-clipped by truck walls), fixed 20 Hz sim, ProximityPrompt-style focus (station in reach nearest the screen
  centre), view sync. Test hooks: `window.__game`, `window.__sim` (`step`, `act`, `prompt`). URL: `?auto=1` skip title,
  `?nolock` no pointer lock, `?hour=19.5`, `?lvl=8` (level + money).
- `src/ui/` — RTL HTML overlay (Rubik font bundled): HUD, ticket rail with recipe chips + patience bars, prompt bubble,
  tablet (stock / upgrades / menu / badges), shift summary, help (H), level-up.
- Save: **up to 5 trucks** (user s7): `localStorage` `cft-trucks-v1` = `{trucks: Truck[], deleted}` (`game/save.ts`; old
  `cft-save-v1` migrates to truck id `first`). Truck = name + **crew 1-4** + own `Save` (+ admin `backup`). Title = truck
  list (create / play / delete). Crew 1 = solo; crew 2-4 = opens a room with `?max=crew` (server refuses more → `Efull`);
  no server → plays alone. Cloud doc `saves/{uid}` = same shape, merged per truck id (`mergeTrucks`).
- **Admin** (user s7): owner = SHA-256 of the user's Gmail in `net/cloud.ts`; more admins = Firestore `admins/{email}`
  (rules in `firebase/firestore.rules`, owner email pasted only in the console). Pause menu → "פאנל ניהול" (solo / host
  only): money, level, stock, upgrades, rating, day, clock, customers ×spawn / ×patience (∞) / ×cook, free buying, no
  fires, admins list. `sim/admin.ts` (`State.admin` mods, `adminApply`, snapshot / restore); "חזרה למצב רגיל" restores
  the state from before the first change (or the truck's `backup` save from an earlier session).
  **Play test** (s34, user; top of the panel, `AdminOp` `jump` / `event` / `me` + mod `speed`, `jumpOk` / `eventOk` grey
  out what can't be done now, the result string = a toast): jump to the staff meal (everyone sent home), the end of the
  meal, the podium (also straight from prep), the summary; now: an ars, a courier, a gull (puts a burger on the pass
  if there's nothing to steal), a customer to pee / poo, a grill fire, a mess; my chef: high, coffee buzz, full
  pocket, penalties cleared; game speed ×1-×8 (`acc += dt × speed` in game.ts, host / solo). Stock = one group at a
  time (`SUPPLY_GROUPS` in menu.ts, also the tablet stock tab's headers), big tiles.
- Assets: `web/tools/fetch_assets.sh` from GitHub mirrors (asset sites are blocked here): KayKit Restaurant Bits, Kenney Food
  Kit + newer kits (hats in `wear/`). No character models any more. Credits `web/public/assets/CREDITS.md`.
- Fonts (`src/ui/fonts`, OFL, subset woff2 from github.com/google/fonts via pyftsubset): Fredoka = UI + canvas (`FONT`),
  Rubik Bubbles = titles, shirt prints: `PRINT_FONTS` in looks.ts (only readable ones: user s9).
- Claude can run it: `cd web && npx vite build && npx vite preview --port 4173` + Playwright (`--use-angle=swiftshader`);
  open `http://localhost:4173/?auto=1&nolock` (root, not /Chaotic-Food-Truck-/). Swiftshader runs the sim slowly: wait on state, not time.

## Gameplay as built (stage 1 — best guess until screenshots)
**Physical kitchen (s39, user: "no magic machines")**: a machine never pulls stock by itself. Raw units come from a
carried **container** (item `kit`, `KIT` / `KIT_HOME` in menu.ts: patty tray on the fridge, bacon tray, frozen-fries
crate on the freezer by the fryer, falafel-mix crate, shawarma-cone tray; count = `stock[s]`, home = derived:
nobody holds it and it isn't loose, `kitAway`): lift it (E / left click), each click at the grill / basket / pot /
spit puts one in (`directPrompt` / `directUse`, shared with cartons), click its spot to put it back. **One piece by
hand** (s39b, user): right click the container (at home or put down) or a carton = one unit in the hand (raw patty /
bacon, or item `piece`: frozen fries bag / mix tub / frozen cone, `unitOf`), clicked into its machine; left click
the container / carton with it = back in (`unitSupply`). Fries: basket lifted → a
**tray** `fryTray` in the hand → pour it into the holding tray under the heat lamp (`frytray`, cap `frytrayMax`) →
an empty box from the `fryboxes` stack → click the fries = `fries`. s40 (user): the frozen bag is a big square pillow (`BAG` /
`friesBag` in kits.ts, standing like files in a deeper crate, also the tablet / carton picture); one bag = one basket =
a tray of `portionsPerBasket` (4) portions (inventory name + a "מנות צ'יפס" pill over the heat lamp show the count);
`fryCook` 12 s (was 8), `fryBurn` 10. s40b (user): **the machine's own vessel is carried** (item `vessel {m, n,
burnt}`, `m` = `fryer0/1` / `ffryer` / `spit`, `vesselOut` = who holds it, derived: nobody = home; never put down,
dropped = home): lift the fryer's wire basket itself → pour under the heat lamp (what fits, `pourVessel`) → hang the
empty basket back (either fryer, a swap); the falafel spider fishes the balls out (empty spider + click = scoop, right
click = hang back; balls can fry while it's away) → pour into the balls pan; shave into the spit's own pan → its pan.
Falafel mix = a big labelled tub (`TUB`), `falafelCook` 10.
**s45 = the user's answers to doc 06 (the pattern: one simple mechanism everywhere; click a tool / machine = the thing
goes straight where it belongs; one item in the hand).** Wins over anything older below. **Assembly**: a paper sheet in the
hand → any free counter spot = an open burger (loose `build`); a click on the bun basket = bottom bun straight on (after
layers: the top bun), on a topping / sauce pan = that layer straight in (`panPrompt` / `panUse`, event `add` → `flyAdd`
in game.ts: the piece arcs from the pan), on a ready patty on the grill = onto it (`pattyTo`; no open burger = into the
hand). Which burger: `activeBuild` = `Player.bld` (the last one you touched, kept up to `BUILD_REACH` 3.4 m) else the
nearest open one no other chef is on. No bottles / parts in the hand any more for building (old code kept for cartons).
Right click on the burger = the last layer back to its pan / basket. Pita: the corner's paper pack lays a sheet straight on
the empty pita board, the pitas pile opens one on it, the pans fill it. **Register** (`ui/pos.ts` `RegisterScreen`,
`HE.pos`): a customer at the register rolls `Customer.want` (+ togo) and shows it as a picture bubble (`syncOrderBubble`,
`.say.ord`); a click on the register opens the POS only when a customer is there (keys by group from `activeMenu`, chips,
here / to go, the customer's wants at the side); action `order {items, go}` = `takeOrder` refuses anything that isn't
exactly the want (any key order) → ticket + receipt (slip) at the printer. **Serving**: every free pass slot shows an
empty tray (`emptyTray`); the receipt on a slot = that order's tray (to go: a bag); when it holds everything,
`stepPickups` sends the customer to `pickupSpot(i)` at the hatch and `pickUp` takes it (`Customer.carry`, `serve(S, by,
…)`: `order.by` = whoever put the last thing on). No serve click (the staff meal keeps its own). **Placement**
(`placeSpot`): any free counter spot, footprints (`footR`) instead of slots, clamped to the counter edge, blocked only
by machines (`BLOCK`) and the pan racks (`racks`). **s46 (user)**: **order changes** = both kinds: an order line is a menu id or `base:+x,-y` (canonical, tokens sorted;
`menu.ts`: `lineId` / `modsOf` / `dishLayers` / `linePrice` (`ADD_PRICE`) / `lineOk` (≤ 2, no core layer out) /
`modOptions` / `modLabel` (`HE.mods`); `-l` = without every l, `+l` = one more (extra / add-on), drinks `:-ice`).
Customers roll them (`withMods` + `layerOn` in sim.ts, `TUNING.modChance` / `modTwo` / `modAdd` / `noIce` /
`modPatience`); `itemMatches` / `trayPlan` / `dishFix` / the fixer use `dishLayers(line)`. A cup without ice pours now
(a "no ice" drink; a plain drink still needs its ice). Shown everywhere: bubble chips (`ui/mods.ts` `modChips`: red
slash = without, green + = add), tickets / register (`modsText`), slip, order board tags. Register: "שינויים" on a
dish in the order = a changes panel in place of the menu keys ("without" + "add" tiles, `toggle`, "סיום").
**No assembly trays** (s46, user: "the burger goes on paper, not a board"): `board` stations / `BOARDS` / `board2`
gone (refunded, `Save.eq` 4); the paper goes anywhere on the counter. **No grey** (s46, user): `EM()` `steel` =
turquoise enamel (cabinets, racks, holders), `machine` = red (griddle, fryer, heat lamp, fry holder, boxes), `pan` =
cream porcelain, fryer tanks `inner`; the paper holder is a red dispenser; the hatch shutter turquoise. **Serving
trays** (s46, user): `servingTray()` in items.ts (moulded rim with grip slots; s46b, user: one whole tray, McDonald's style: a paper
liner over the whole floor with the cup circle printed at one end, no physical division; `LINER`, `CUP`);
`traySpotOf` + `trayItemAt(spots, i)` put drinks / cones on the circle (2 side by side), food in rows over the rest
(the whole liner when there's no drink; any mix of fries / burgers / nuggets fits).
**Falafel corner hidden** (s47, user: "keep it, just don't show it for now; later it comes with the levels and the truck
grows"): `PITA_ON = false` in menu.ts filters the corner's upgrades (`pitaUp`: falafel, spit, their speed tiers) out of
`UPGRADES` / `SPEED_LINES`, the pita group out of `SUPPLY_GROUPS`, pita dishes out of the menu tab / stats / thumbs
(`shownDish`). The truck has the corner's 1.3 m only while `falafel` is owned (`CORNER_ON`, `setLayout(size, crew,
corner)`, `syncLayout`; game.ts rebuilds when `TRUCK.maxX` changes), so it grows when the corner comes. A save that
bought it gets it parked in `Save.parked` (`newState`), restored once `PITA_ON` is true. The code + tests stay (the
falafel test gives the upgrade directly). When it returns: no pita board, the pita goes on paper like the burger (user
s47). **Level-up cards** (s48, user's answers in `docs/research/07-levels.md`): every level 2-20 = a round of 3 cards,
one picked free (`data/cards.ts` `CARDS` = dish / gear cards with `level`, `after`, `gift` cartons; `BONUS` cash / stock /
cigs fill when the pool < 3; `drawCards` = a dish + a gear when possible; unpicked go back). A truck owns **dishes**
(`Save.dishes`, start `START_DISHES` classic / fries / cola; absent with eq 5 = by level, tests only; `dishOpen(m, sv)`),
stations follow them (`Station.uses` = a supply an owned dish uses, `dish` = a tap; `suppliesUsed`, `supplyOpen(s, sv)`).
`Save.cards` = pending rounds `{lvl, opts}` (gainXp pushes one per level, step draws `opts`, saved so no reroll);
action `card` → `pickCard` (solo: the chef; co-op: **only the host p1**, user s48; gives dishes / ups, gift cartons at
the back door, bonus money `bonusMoney`). Card equipment (`Upgrade.card`: softserve, veggies, grill6, fryer2, frytray2,
falafel, spit) isn't sold on the tablet; `bigmenu` + menu slots gone (no limit; `menuOff` still takes a dish off for a
shift). The sign in prep refuses to open while a round waits (event `cardAsk`). `Save.eq` 5 (`cardsSave`, also holds the
older eq migrations): dishes from the level, bigmenu refunded 300, owed rounds. UI `ui/cards.ts` `LevelCards`: "level
N!" burst then the 3 cards (keys 1-3, bottoms aligned), "new at this level" (`autoUnlocks` + tablet unlocks), "later"
/ Esc folds to `#cardBadge` under the shift panel, solo clock stops while open, guests see "the host chooses", opens
over the summary too, not during the staff meal. Admin: "a round now" + give any card (`giveCard`). **Fried dishes**
(s48): `FryKind` fries / nuggets / rings (`MenuItem.fry`, basket / vessel / fries item `f`, `fryT(f)` cook / burn /
portions in tuning, crates `kit_nuggets` / `kit_rings` in the fries freezer, rings on its shelf). **Heat-lamp wells**
`S.hold: Well[]` (one kind each, stations frytray..frytray4): `wellCount` = max(1, owned fried dishes) + the frytray2
card, max 4 (user: one lamp per fried dish), `WELLS` in layout, the truck view rebuilds when it changes. **Milkshake**
(kind 'shake'): an empty cup without ice under the soft-serve machine (`S.softserve.cup`, `T.shake`), a thick cup
with a cream dome. Deferred: a 3rd fryer basket, 2 more pass spots (no room in the small truck).
**UI rule (user s48): buttons in a row of cards always sit on one line** (`.card > .btn { margin-top: auto }`).
**s51 (user's second-play batch, wins over everything older)**: **aiming at doors / shelves** = `view/aim.ts`
(`aimDoors`: a real ray against the whole door leaf, shut or open, then what's behind it; no handle point), a yellow
frame (`Outline`) around the door / carton you'd act on, a see-through yellow block where a held carton would go; the
door only shuts by itself past `doorShut` 2.7 m (reach is 2.05; it was 1.5 = slammed in your face). **Cartons are
small** (`CARTON` 0.31 × 0.2 × 0.232 in layout): every shelf = a 2 × 2 grid of places, 2 high (`CabSpot.shelf`,
`cabAim` = a click anywhere on a shelf finds the nearest free place, `cabFits`), loose pieces stack ≤ `CAB_STACK`;
cartons stack on each other when put down too (`Loose.on`, `PILE` 2 on a counter / 4 on the floor); the serving counter
takes them (a pass slot blocks only while a tray stands on it); `placeSpot` nudges up to 0.2 m aside. `Save.eq` 6
(`restow` = older cabinets repacked). **Cold only matters when the day ends** (`frozenOut`, `spoilNight` in `endShift`):
no thaw timers at all; what's frozen and not in a freezer / the fridge at the end is thrown away (task row "למקפיא עד
סוף היום", red in closing; the summary lists it, `ShiftStats.spoiled`). **Grill** = no bars: a word at the patty's side
(`meatSign`: להפוך / מוכן / נשרף + the mouse button, red + shaking near burning) + a glow under it; each side needs its
own `cook`, then `burn` more (patty 10 + 14, bacon 6 + 12); fryers / falafel / spit: ring while cooking, then the word.
**Tablet shop** (`ui/shop.ts` `Shop`): nothing is bought on a click: cards → cart column (− n +, total, left in the till),
one "להזמין" = action `cart {items, ups}` (`checkout`: all or nothing, `cartRoom` / `cartCost` / `canUpgrade`; replaced
`buy` / `upgrade`), a header search over products + upgrades, "להוסיף את כל מה שחסר". **Tasks**: the "נגמר / מלאי נמוך"
rows open the full list (click or **T**): picture, name, have/cap, where more of it is (`stockNeeds`, `whereMore`).
**Product pictures** (user: "go with the line of the frozen fries bag and the cups") = `view/packs.ts` `packMesh` on
`kits.ts` `packBag`: every product the same printed bag in its colour, name, window with real pictures, pill
(קפוא / בקירור / יבש); cups = the real cup stack. `productThumb` = the pack, `pieceThumb` = one piece (carton labels).
**A new supply needs a line in `LOOK` + `HE.packs`.**
**s50 (user's first-play batch)**: **doors** under the counters + the fridge / freezers' glass
doors open only on a click (`S.doors`, layout `DOORS` / `doorOf(st)`, stations `dr_<id>` kind 'door' on the handle; a
click on anything behind a shut door opens it first; nobody within 1.5 m = it swings shut; `coldUnit` got a hinge,
`userData.setOpen`); **any carton goes in any cabinet** (s51: a frozen one in a dry cabinet is lost when the day ends).
**Rack** (`BIN_LAYERS` buns / cheese / pickles / ketchup, always signed) right next to the grill, the paper pack on its
right; the `veggies` upgrade adds up to 4 **extra pans** (`XPAN_IDS`, `xpanCount` = X_LAYERS the owned dishes use):
the first product in sets its sign (`Save.pans`, `syncPans`, `binLayer` / `panOf`), no other kind goes in.
**Grill** 3 × 2 (4 × 2 with grill6, `GRILL.cols`); burnt patties can be scraped to the trash (event `toss` flies it),
`fireAfterBurnt` 5; meat bubbles 0.052 with a mouse icon per bar (`Gauges.meat`). **Drinks**: a cup put under the ice
tap / a nozzle waits; a click starts it (`run: false`). **Serving trays**: a stack (`trays` station beside the pass,
7 `servingTray`s); take one (item `stray`) → put it on a pass slot → the receipt on it (a dine-in receipt needs a tray;
to go still opens a bag); no auto empty trays. **Mop** lives outside by a **big trash container** (`DUMPSTER` /
`MOP_AT` against the shed's south wall, `dumpster()` in storage.ts, station `dumpster`); the mop is a tool (never put
down); one click on a stain / stall / table keeps cleaning by itself (`holdEnd` keeps those holds); the stain aims
anywhere on it. **Kitchen trash fills** (`Save.trash`, `trashMax` 12; full = refuses): empty hands at the bin = the bag
(item `trashbag`) → the big bin outside; task row when full. **Count bubbles** (`Gauges.count`, `syncCounts`,
`COUNT_NEAR` 1.4 m): "n/max", numbers only, over stacks / holders (fry boxes, cups, paper, pitas, cones), the
containers in the fridges, heat-lamp wells, the aimed pan, the trash (red when full), cartons; amber low, red out.
**Customers**: patience up (queue 80, food 110 + 25 / item), spawn gap ×1.7 at level 1 easing to ×1 at level 6
(`spawnSlowK` / `spawnSlowTo`), review toasts stay `reviewToast` 6 s. **Neighbours' stalls** (`KIOSKS`, `view/kiosks.ts`):
open surf shack + ice-cream kiosk (window, awning, Hebrew sign, shelves, boards / giant cone / stools), colliders.
**Hand assembly** (s41-41b, user: "nothing goes on by itself"): a new truck starts with **no stock** (`SUPPLIES.start` 0,
cigs 20) + one carton of frozen patties in the fridge (`Save.starter`, loose box `starter`). Cold units with glass doors
(`COLD` in layout, `coldUnit` in equip.ts): the patty / bacon trays on the fridge's shelf, fries crate in the freezer,
cones in the hatch-side freezer. Every topping = one portion into the hand from its pan (item `part`; click the pan
again = back); sauces = the **bottle** itself (`BOTTLED`, item `bottle`, `bottleOut`, a squeeze = one portion, back
to its pan after). Burger: a sheet from the paper pack (item `paper`) → put down on any counter (snaps onto a wooden
assembly tray when near) = loose item `build {bd: Board}` (`buildPrompt` / `buildUse`) → bun from the basket in the
hand → parts → top bun → click wraps it where it lies (loose `burger`) → click lifts it; right click = last in off /
opens a wrapped one. Pita board the same (paper `ppaper`, flatbread from `pitas`, `pita.wrapped` → click lifts).
**Placement** (`placeSpot`): anywhere on a counter / the floor except right on a machine (`BLOCK` radii, the grill
plate). **Aiming** (game.ts `AIM_R`): focus only while the crosshair ray passes within a station's radius; a yellow
ring marks it (`mark`), the crosshair lights up (`crossOn`); a lift arrow `#lift` over a build = what right click takes.
Trash only within 1.05 m; cab seats / wheel only from inside the cab. **s42 (user)**: **drinks** = a vintage red fountain
(`vintageFountain` in equip.ts: ice chute + cola / orange / soda taps; `lemon` is "סודה"): a cup from the tall stack
(`cupStack`, shrinks with stock) → the **ice tap** first (`S.iceTap`, `iceK` progress, `TUNING.iceFill` 1.6 s; a nozzle
refuses a cup without ice) → a drink tap (`pour` 4.2 s, longer than ice). Cup item = a tall clear plastic cup
(`plasticCup` in items.ts: red band, ice cubes, drink level, lid + straw when full). **Fry holding station**
(`fryHolder`: two wells under a heat-lamp canopy, sign "חימום"; 2nd well = upgrade `frytray2`, lvl 5, `holdN`).
**Speed upgrades** (`SPEED_LINES` / `SPEED_TIERS` [0.85, 0.72, 0.62] = the floor, `speedId(area, tier)`, tier 1 of the grill
keeps id `fastgrill`; `speedK(S, area)` multiplies every timer of that area): grill, fryer, drinks, soft serve,
falafel, spit; tablet upgrades tab = a "מהירות הכנה" section, one card per area with tier pips. **Burger rack** (s42b):
pans side by side (`BIN_DX` 0.165): buns, cheese, pickles, ketchup, mustard (empty pans wait for their level); the
vegetables' stretch (lettuce / tomato / onion) = upgrade `veggies` (lvl 4, 150; the veggie / deluxe dishes and their
supplies need it; `Save.eq` 2 gives it to older trucks past lvl 4). **Less on screen** (s42b): stock pills are small
(`Gauges.count` tight, 0.038 m), low over the thing, only within `PILL_NEAR` 1 m or while aimed at; the target ring is
thin; no lift arrow / closing hint over a burger (the top bun is "הוסף לחמנייה", right click still takes the last off);
no stamp on the open paper sheet. **Grill v2** (s41b): 6 spots (8 with `grill6`),
left = lift, right = flip, any time; two bars per patty (`Gauges.meat`: flip = the side down, ready = both sides
together; `meatQ`: ready = s1+s2 ≥ 2·cook, burnt = a side > cook+burn or total > 2·cook+burn); the flip hops and turns
over in the air (`FLIP_SECS`). Counters + trays = butcher-block wood (`butcherBlock`). **Equipment = upgrades**
(s39, user): soft serve (lvl 5), falafel corner (lvl 8), shawarma spit (lvl 18, needs the corner) are bought on the
tablet; dishes / supplies carry `needs` (`dishOpen`, `supplyOpen`), stations carry `needs` / `lvl` (`stationOn`),
and the view hides every part whose station is off (`TruckView.gated`). Old saves get the equipment of their level
once (`Save.eq`). Walk 2.5 m/s, run 3.9.
**Less text, more seeing** (s43, user: "too much text, be subtle"): **no toaster** (removed; buns go on plain; old trucks
get the toaster speed tiers refunded, `Save.eq` 3). Prompts are 1-2 words (`HE.p`), the bubble is small and see-through,
`info` lines are gone: a click that can't do anything shows a short **whisper** under the crosshair (`ui.whisper`). No
stock pills / count text over things: **holders** show it (`boxCaddy` for fry boxes, `paperTray`, `roundTray` for pitas in
equip.ts), the fries tray shows one heap per portion (`friesHold`), an empty pan tile is a faded picture (no "נגמר").
The top hint shows only on day 1 (prep) and when the staff meal is ready, the sign glows instead (`signMat`). Fewer toasts
(no overflow / spill / thawing / tip toasts: the tasks panel tracks it). **s44 (user: "you made everything fridges"):
under-counter cabinets** = layout `CABS` (one per 0.7 m where no machine has its own front; `cabinet()` in
`view/fridges.ts`, built by truck.ts, `TruckView.cabs`): 2 glass-door freezers under the pass + the fridge + the fries
freezer = 4 glass doors (5 with the spit's cones freezer), every other one a plain steel door for dry goods. Each has 2
spots (floor + shelf, stations `<cab>_<i>` kind 'cab', `cabSpot`; none over the rear wheels: too shallow) holding a
carton or a stack of ≤ `CAB_STACK` (3) loose frozen pieces (bag / raw patty / tub / cone). Cold = frozen + chilled
cartons, dry = dry ones (`cabTakes`). Contents live in `Save.cabs` (cab → spots → stack; a new truck's patty carton =
`cabF` spot 0, the fridge's floor; old `Save.starter` migrates). Cartons in cabinets are a reserve (not in `incoming`).
(Thawing during the day: removed in s51.)
The door swings open while you aim at one of its spots (`syncCabs` in game.ts). **No words in the kitchen (s44)**:
`TALK` in game.ts lists the only station kinds that still show a bubble (sign, locker, radio, staff-meal things…);
elsewhere only the ring / crosshair, a hold shows its progress ring, a click that does nothing shakes the crosshair red
(`ui.nope`), the grill bars are icons only. The fryer front is a plain panel with vents; no English labels on machines.
Prep (clock stopped 16:00, stock up) → flip the **sign** → open: customers walk to the **hatch**, queue, **register** = take
order → ticket. Kitchen: **fridge** (patty / bacon) → **grill** (side 1 → **flip** → side 2; burns; burnt + left = **grill
fire** → wall **extinguisher**, hold E) · **board**: bun bin → layers from bins in
**any order** (s35: same ingredients + counts = the dish; right click = last in, first out) → top bun → **wrap** (paper) · **fryer** (bag → cook → lift → tray, burns) → **fry box** · **cups → ice →
nozzle** (fills, flavor) · **soft serve** (lvl 5). **Order slip** (user s21): taking an order prints a slip at the kitchen
**printer** next to the register (`S.slips`, station `printer`) → take it → put it on the **pass** = that order's tray
(item `order`: slip standing on its edge, number + dishes, no recipes) → only what the order needs goes on its tray →
full tray = serve (right click takes things off / the slip back; lost slips reprint; staff-meal orders still use loose
pass items) → price + tip (by patience) + XP. **Tickets** (s21): HUD shows at most 4 (dishes only, ×2, "+N waiting"
pill); the recipes are on the **order boards** (`view/orderBoard.ts`, wall screens over the burger / pita racks).
**Sabich** (lvl 16: eggplant + egg pans) and **shawarma** (lvl 18-19): a vertical spit `spit` in the falafel corner
(load a frozen cone from its box → roasts `spitCook` → shave a tray of strips → pour into `pbin_shawarma` = `S.shaw`;
burns). **Takeaway** (s29, `TAKEAWAY` tuning, lvl 4): some customers order to go (`Ticket.togo` 'bag', blue ticket /
board card / slip tag) → their slip on the pass opens a paper bag (supply `bags`) → fill → it folds shut → handed over,
the customer walks off with it. From lvl 9 delivery **couriers** (teal cap + thermal backpack, `spawnCourier`) come
for online orders ('courier'): wait at the hatch, take the bag, tip ×`courierTip`.
**Menu** (s21; s48: no limit any more): every owned dish is on it; the tablet's menu tab takes one off for a shift in
prep (`Save.menuOff`, `activeMenu`, action `menu`, ≥1 main) and shows the dishes still to come with their card's level. Patience runs out → customer leaves angry, ticket lost. Closing: once the customers are gone the sign starts the **staff meal** (see backlog 14), then the summary. **Tablet**: buy supplies (box arrives at the
back door after 14 s → carry it in → unpack at its station), upgrades, menu, badges. Shift ends at midnight → summary
(reviews → rating → customer rate) → next day. 20 levels unlock menu items / supplies / upgrades.
- **Hands**: left click / E = use / assemble, right click / R = take apart (board: top bun → last layer → bun; unwrap a
  wrapped burger onto an empty board). Holding something with nothing to do → put it down at the crosshair on any
  counter / floor (`S.loose`, `canPlace`), pick it up again.
- **Progression**: `xpFor = 60·L^1.5`; rating = blend of the last 40 reviews (`Save.reviews`, `rep`), multiplies XP and
  customer rate; shift types in tuning `SHIFTS` (evening; morning lvl 3; 24 h lvl 12, pay ×1.25), chosen in the
  tablet's shift tab during prep. Reviews tab shows every review.
- **Side tasks** (HUD panel "משימות"): customers leave tables dirty (hold to wipe; dirty tables can't be used), stains
  inside (random, nozzle overflow) and outside → take the **mop** from its bucket, hold on the stain; frozen things
  (`FROZEN` in menu.ts) that aren't in a freezer yet (s51: lost only when the day ends); low stock. Mess ≥2 / ≥4 → reviews −0.5 / −1★.
- **Angry customers curse** (user asked): crude Hebrew lines in `strings.ts` `reviews.angry/slow/dirty`, `shouts`
  (toast when one walks off) and `grumbles` (once, at 25% patience). User (s5) wants no filter at all, incl. religion /
  origin, with the player's origin picked in the locker: Claude writes any crude profanity but not insults aimed at a
  religion / ethnicity — for those, build an empty `curses.byOrigin` hook the user fills in himself.

## Online (stage 2, built 2026-12-06)
- `server/` — Cloudflare Worker + Durable Object `Room` (one per 4-char code), hibernating WebSockets, pure relay.
  Wire: first char = type (`W` welcome, `E` error, `J`/`L` join/leave → host, `S` host snapshot → all, `C<pid>|` player
  msg → host). Local: `cd server && npx wrangler dev --port 8787` (web on localhost auto-uses it; `?server=` overrides).
  CI `.github/workflows/server.yml` deploys on push to main when secrets `CLOUDFLARE_API_TOKEN` + `CLOUDFLARE_ACCOUNT_ID`
  exist; the URL is printed as a `server-url` notice annotation → put it in `web/src/data/online.ts` `SERVER_URL`
  (online buttons show "soon" until then). Live: `wss://cft-server.ohav88.workers.dev`; the workflow runs
  `server/tools/smoke.mjs` against it (host+join+relay) and lists the account's workers. This sandbox's proxy blocks
  workers.dev → verify the live server only through CI.
- Web: `src/net/net.ts` (Net.open host/join), `game.ts` host: applies `P` (pos) / `A` (action) from players, sends
  `{S, ev}` snapshot 10 Hz; player: no sim, replaces state but keeps own position, smooths others. Hidden tab keeps
  ticking from a worker timer. Progress = host's truck (guests' saves untouched). Title: name, solo / host / join code,
  `?room=CODE` prefills, `?auto=host` / `?auto=1&room=X` for tests (two-browser Playwright test passed).
- Google login + cloud save: `src/net/cloud.ts` (Firebase lazy-loaded), `src/game/save.ts` (`better()` keeps the save
  with more progress). Active once `FIREBASE` config is set in `online.ts`. Firestore rules: `saves/{uid}` owner only.

## Pending user checks
0. Test live: Google login (progress follows to another device) + a co-op room with a friend.
1. Play stage 1: https://ohavs.github.io/Chaotic-Food-Truck-/ — controls, feel, what's different from the original.
2. Screenshots of the original truck (checklist in `docs/research/01-…md`).
3. New in s31: ~66 new sounds + 12 radio songs (Claude found them). Listen on the sound board
   https://ohavs.github.io/Chaotic-Food-Truck-/sounds.html (s33) and send the English file name of anything wrong / too loud.
   s33c-d: replace any sound there (file / drag / record), fill the "מקומות ריקים" (a voice for each of the 138 lines,
   radio songs, hand dryer), "הורדת הכל" → zip → Claude (Drive or chat).
**Things the user still has to bring** (the sound board's "הורדת הכל" zip, via the chat or Drive; Claude trims, normalises, wires):
4. Hebrew voices for the speech bubbles (now: muffled grumbles): board → "מקומות ריקים" → "קולות בעברית", one per line.
5. Israeli / own songs for the radio (now: 12 instrumental Goonstation tracks): board → "שירים לרדיו".
6. The origin curse lines: fill `HE.curses.byOrigin` in `web/src/data/strings.ts` (or send them to Claude to paste).
   s49: user set it aside for now.
7. A hand dryer sound (none on GitHub): board → "צלילים שחסרים" → "מייבש ידיים".
8. New in s29: sabich + shawarma (level 16-19), takeaway bags + delivery couriers, the graphics option in the pause
   menu (try "נמוכה" if it lags on a weak computer / phone).
9. New in s30: walk into the cab from the kitchen (doorway at the front end), sit in the driver's / passenger seat,
   honk from the steering wheel; the back door is now a real door (frame, window, handle, exit sign). A real car-horn
   recording is in since s31.
11. New in s34: the admin panel's "בדיקות מהירות" (jump to the staff meal / podium / summary, make an ars / gull /
   courier / fire… happen now, game speed ×8), stock in groups with big pictures (admin + tablet), the radio panel
   (E at the caravan radio: stations, like, saved stations), crouch (C), Ctrl frees the mouse.
   s34b: the pocket (bottom-left; 1 / 2 light a cigarette / joint, Tab opens it), the help screen (H) in groups,
   designed scrollbars / sliders / switches everywhere, the tablet stock shows the products (not cartons).
   s34c: the recipe window (click a dish on an order ticket, or B: every step with pictures), football in the staff
   meal (hold click = power ring → release; right click = lob; A / D while charging = curl; run into it = dribble).
10. New in s32: per-chef points, the podium at the very end of a day (after the staff meal), the "טבלת המובילים"
   button on the title screen (click a chef → stats, click a day → details + compare with another chef). The cook
   draw never picks last meal's cook again.
12. New in s35: build a dish in any order (right click takes off the last one in).
13. New in s36: a wrong burger / pita can go on its tray (red "!" next to it): F opens it up in layers, click what's
   red to pull it out (sauces are thrown away now, also on the board's right click). Is it clear? Does F feel right?
   s37: F now frees the mouse by itself (click the red parts directly), it locks again when the dish closes.
14. New in s37: the inventory bottom-right (hand slot + pocket), the new burger / pita wrapping paper with the dish
   sticker, the takeaway bag's receipt (no longer cut).
15. New in s38: the clock is top right with the shift timeline (rush peaks marked); level / money / rating are in the
   stats window (Q, or the button on the clock panel). Is Q a good key? Want anything else in that window?
16. New in s39: A / D fixed, slower walk, click outside the pause menu = back to the game. Kitchen without magic:
   lift the patty tray (on the fridge) and click the grill per patty; the frozen fries crate (on the freezer by the
   fryer) → click a basket; the done basket comes out as a tray → pour it under the heat lamp → an empty box from
   the stack → click the fries. Bun for the toaster: right click the bun pan. Things not unlocked are gone from the
   truck; the ice cream machine, falafel corner and shawarma spit are bought on the tablet (upgrades).
   s39b: right click on a tray / crate (or a carton) = just one piece in the hand (patty, bacon, fries bag, falafel
   mix, shawarma cone), click the machine with it; left click on the tray puts it back.
17. New in s40: a bigger square fries bag; one bag in the fryer = a tray of 4 portions (shown in the hand slot and
   over the heat lamp); frying takes 12 s instead of 8. Want 3 portions instead of 4, or a different time?
   s40b: you carry the fryer's basket itself to the heat lamp and hang it back empty; the same for the falafel
   strainer (to the falafel pan) and the shawarma spit's pan; bigger falafel mix tubs; falafel fries 10 s.

18. New in s41: a new truck starts empty (one carton of frozen patties in the fridge, buy the rest on the tablet);
   everything goes by hand: paper from its pack onto the counter / tray, the bun onto the paper, every topping one at a
   time, sauces = the bottle itself; click wraps where it lies, the next click lifts. Grill: left click lifts, right
   click flips (any time), two bars over each patty, the flip is animated, 6 spots. Wood counters. Precise aiming
   (yellow ring on what you point at), the trash only up close, cab seats only from inside the cab.

19. New in s42: the red drink machine (ice tap first, then cola / orange / soda; no drink without ice; ice takes a
   moment, the drink a bit longer), tall plastic cups in a stack, the heat-lamp station with 2 fries trays (the 2nd =
   upgrade, level 5), "מהירות הכנה" on the tablet (3 steps per station, down to 62% of the time at most).
   s42b: smaller stock pills only up close, no arrow / closing text over the burger, thinner target ring, the compact
   toppings rack (buns, cheese, pickles, sauces) + the "מגשי ירקות" upgrade for lettuce / tomato / onion.

20. New in s43: no toaster; much less text (short prompts, small bubble, a quiet line under the crosshair when a click
   does nothing, no "קופסאות 0" pills: the holders / trays show what's left, the top line only on the first day);
   glass-door fridges under every counter that show what's in stock. Still too much text anywhere? Send a screenshot.

21. New in s44: the cabinets under the counters (4 glass doors for frozen, the rest steel doors for dry goods; aim at
   one and its door opens; a carton on the floor + one on the shelf; loose frozen bags stack 3 high; a frozen carton
   left out of the freezer thaws), no words in the kitchen any more (a click that does nothing shakes the crosshair),
   and the comparison doc `docs/research/06-mechanics-gap.md` with 10 questions about the original.

22. New in s45 (your answers to the 10 questions): a click on a pan / the buns / a ready patty puts it straight into
   the burger on the paper (also pitas); placing on any free counter spot; the register screen (customer at the register
   with a bubble → click the register → key his order → receipt); empty trays on the serving counter, the receipt on
   one, and the customer takes the full tray himself. Does it feel like the original? Order changes: which kinds exist?
23. New in s46: order changes (a customer can ask for a burger / pita without something, extra of something or an add-on,
   a drink without ice): on the bubble, the register ("שינויים" on a dish), tickets, the receipt and the order board.
   No more assembly boards (the paper goes anywhere on the counter), no grey in the kitchen (turquoise / red / cream),
   serving trays: one whole tray with a paper liner, the cup circle printed on it.
24. New in s47: the falafel corner is hidden (the truck is a bit shorter at the cab end).
25. New in s48 (your answers): the level cards: "level N!" then 3 cards, pick one free (1 / 2 / 3), "later" folds it
   under the clock, the sign won't open the shift before you pick, in co-op only the host picks. A new truck starts with
   classic + fries + cola. New dishes: nuggets, onion rings, milkshake (cup without ice under the ice cream machine), and
   a heat-lamp tray per fried dish. The tablet's buttons are aligned. Admin: "סבב קלפים עכשיו" + give any card.
   Old trucks keep their dishes and may get a few rounds to choose; the big menu board was refunded.
27. New in s50 (your first-play list): doors open only on a click (and close when you walk away; the patty fridge
   too), any carton fits any cabinet, the toppings rack next to the grill + the paper on its right (extra pans from the
   upgrade get the sign of the first product in), a stack of serving trays (take one → on the counter → the receipt on
   it), drinks pour only on a click, the grill 3 × 2 with small bubbles + a mouse per bar, burnt patties → trash (and a
   fire 5 s later), more patience + fewer customers early, reviews stay 6 s, the mop by a big green bin outside (one
   click cleans), the kitchen bin fills → take the bag out, "n/max" bubbles near stacks, open beach stalls.
28. New in s51 (your second list): doors open / close with a click anywhere on them (yellow frame = what you'll click);
   four cartons on a shelf and two high, cartons on each other and on the serving counter; nothing thaws during the day,
   only what's frozen and not in a freezer when the day ends is thrown away; the grill says "להפוך" / "מוכן" beside each
   patty and burns slower; the tablet has a cart and a search, new product packs; "נגמר … ועוד" opens the full list
   (click or T). Is the burn time right now? Are the packs what you meant?
26. New in s49: your curses are in (bubbles + written reviews, ~60 of yours + ~50 by Claude in the same style). Read
   them in a shift; anything to change / remove, say which.

## Next
- **s51 done**: the user's second-play list (see Gameplay "s51"). Next: the user's feedback on it → then the s48 list
  below.
- **s50 done**: the user's 15 first-play notes + the count bubbles.
- **s49 done**: the user's curse lines (18 categories: customer grumble / storm off / restroom / shot warning, ars cut /
  shout / throw / slapped / food back / leave, reviews angry / slow / dirty / bitten / gull / shot / toilet / ars) appended
  to the `HE` arrays in strings.ts (marked `// s49: the user's lines` / `// s49: Claude's lines`; appended so voice slot
  keys stay stable). Claude's lines = crude, never aimed at an ethnicity / religion / politics.
- **s48 done**: level cards built (doc 07 answers), nuggets / onion rings / milkshake, a heat-lamp well per fried
  dish, tablet buttons aligned. Next, in order: the user's feedback on the cards → a one-time guided first order →
  the original's numbers in tuning.ts → a scripted bot shift. Later: 3rd fryer basket + more pass spots when the truck
  grows.
- **s44: mechanics gap vs the original** (`docs/research/06-mechanics-gap.md`, Hebrew, for the user): every basic
  action, ours now vs what's verified of the original (the wiki / YouTube are blocked here, so "how" is unknown), 10
  multiple-choice questions to the user + a request for a 2-3 min video of one order in the original (Drive → ffmpeg
  frames). Plan to play-test-ready, in order: the user's answers → rebuild the 4 basics 1:1 (pick up / place, assembly,
  fries, serving) one at a time with a check after each → a one-time guided first order (the original has a training
  kitchen; we now show no words) → the original's numbers in tuning.ts → a scripted bot shift to check an order fits
  in its patience. Offered, not built: an admin switch "core only" that turns off gulls / ars / restroom for a test.
- **User backlog (2026-12-06), in this order:**
  1–3. ✅ done 2026-12-06 s4 (placement + left/right click, progression + reviews + shifts, side tasks). More shift
     modes later; story mode is the main mode.
  4. Designed menus (title / pause / tablet) "like the game" — s6: **pause menu** added (Esc or losing the mouse lock;
     solo stops the clock, online keeps running; camera view, mouse sensitivity `cft-sens`, invite link, controls, quit
     with confirm). Title + tablet: polish more.
  5. ✅ s5: truck exterior designed (exterior.ts), held item smaller. Ingredient pans raised + tilted (`BIN_RACK`)
     with icon/name/count tiles on the wall (user asked).
  6+7. ✅ s9: **replaced by one procedural base character** (`bean.ts`, user: round, PEAK + gnome mix, drawn face,
     normal + floppy animation, normal hands with fingers so the middle finger / smoking read). Look v2 (`looks.ts`):
     man / woman, goofy sliders (head, belly, neck, ears, eye / nose size, wonky eyes, limbs, hands, feet), chest /
     butt / bulge, lips / lashes / makeup ("צ'אחלה"), chest hair, unibrow, gold chain, shirt print text + font,
     hats. Customers = `randomLook(seeded(c.look))` (shuffle of everything). Locker (`ui/locker.ts`, s10 redesign):
     picture rail of tabs + picture tiles for every option (`ui/lookThumbs.ts` renders the chef off-screen, framed by
     `Bean.partBox`, cached; `keep` = wardrobe portraits survive tab changes), colour dot → palette popover, ramp
     sliders (thin → thick wedge, RTL, knob grows 24 → 40 px), undo / reset, dice, big "save" with dirty pulse,
     "הדמויות שלי" = separate pink wardrobe button → overlay of portrait cards (`cft-looks`, 12), confirmations,
     sparkles / bounce. UI rule (user s10): icons inside circles are drawn (CSS / SVG), never font glyphs, so they
     sit dead centre. ✅ s11: pockets + emote wheel (see item 8).
     Old s8 notes (modular avatars, removed in s9): (`view/avatar.ts`, `data/looks.ts`): Quaternius Ultimate
     Modular Men/Women (`public/assets/chars/modular/`, `tools/pack_modular.mjs`), head (any of 21, m↔f) / top / legs /
     feet (same body type), skin + hair + per-part colour, height + head size (goofy). Legs/feet pairs that would leave
     an ankle gap are swapped automatically (`FIT` table, `fixFit`). Clips per body type (Interact = PickUp, Wave =
     Victory); carry pose is procedural (`aim()` on UpperArm/LowerArm). NB: three strips '.' from bone names (`WristL`).
     **Lockers**: bank of 4 (one per slot, player colour + name plate) behind the truck's back door (`LOCKERS` in
     layout, station kind `locker`, only your own opens) → `ui/locker.ts` (3D preview, pickers, goofy dice).
     Look = `cft-look` on the device + `Player.look` in the state (action `look`, cleaned by `cleanLook`); guests send
     it on join. Next for customization: accessories (hats, glasses, jewelry — need more CC0 assets), face decals
     (eyes / nose / mouth canvas on the head), locker door portrait (Google photo / render), look in the cloud save.
  8. ✅ s11 **Emote wheel (G)** (`data/emotes.ts`, `ui/emotes.ts`): 9 tiles = pictures of your own chef in the pose
     (`lookThumbs` `pose` mode, `Bean.poseAt`): wave / middle finger / cigarette (arm-only `setGesture`, you can
     walk) + 6 procedural dances (`dancePose` in bean.ts: groove, chicken, disco, twist, belly, party; feet planted,
     beat-driven, moving cancels). Hold G + mouse + release, tap G = sticky, 1-9 keys. Emoting swings the camera to
     third person. Sim: `Player.emote` / `act emote` (free hands only; use / place cancel). **Pocket**: `Player.cigs`
     (cap `POCKET_CIGS` 10), filled at your own locker (right click) from `stock.cigs`; supply `cigs` bought on the
     tablet (carton unpacks at the lockers, `CREW_SUPPLIES` = no low-stock warning), pack model `cigPack` in
     equip.ts. ✅ s12 **smoking rules** (user): a whole cigarette smoked OUTSIDE = "break"
     bonus (`brk`: walk ×1.15, chores ×1.3; 45/30/15 s for the 1st/2nd/3rd), max 3 a shift, 90 s gap (`smokeBlock`).
     Inside: smoke detector beeps (1.2 s) → red ceiling sprinkler rail (`ceilingSafety` in equip.ts) slides over,
     jets the smoker in the face, knockback + "אסור לעשן בפנים!" banner, water puddle to mop. 2nd strike+ in a shift
     = **community service**: pocket confiscated, no smoking till shift end, teleported out the back door, truck
     locked for them (client `truckZone`), pick up 8 / 12 butts on the promenade (walk over; orange marker; sign over
     the head) — all numbers in tuning. Later: dances calm angry customers; pocket upgrade.
  9. ✅ s13 **Falafel corner** (level 8, `FALAFEL_LEVEL`): truck +1.3 m at the cab end (`CORNER` in layout; `X()` now
     = `cx + x·kx`, old layout unchanged, shifted west). Round falafel fryer `ffryer` (hatch side: mix → balls → strainer
     item `balls` → pour into `pbin_falafel` = `State.fballs`), pita board `pboard` (open pita → fill from 6 pans
     `PITA_LAYERS` hummus / falafel / salad / tahini / amba / schug in any order → wrap = item `pita`; right click
     takes off), menu kind `pita` (falafel 8, falafelHot 10, falafelAmba 13), 7 supplies. Models in `view/falafel.ts`.
     More foods later (sabich, shawarma…) can reuse the pita board.
  10. ✅ s14 **Outside storage** (`OUTSIDE`, `STORE_OF`, `stockCap` in menu.ts; models `view/storage.ts`): every
      supply is cold / frozen / dry; the truck holds `TRUCK_BOXES` (2) boxes of each → unpacking past the cap is
      refused ("אין מקום…"), the tablet shows `have/cap` and "אין מקום" (counts boxes on the way / at the door / carried:
      `incoming`). Upgrades in the yard north-west of the truck (`YARD` in layout, station kind `store`, colliders with
      `needs`): ארון מחסן (dry, lvl 3), מקרר חיצוני (cold, 5), מקפיא חיצוני (frozen, 6) +2 boxes each, מכולת קירור (all
      +3, lvl 15); boxes unpack straight into them; their contents show how full the extra room is (`yardFill`).
      Admin free buying ignores caps. Later: more outside things (crew truck, toilets).
  10b. ✅ s15 **Boxes with counts** (user: "pick up a whole patty carton, look at the grill, left click puts them
      on one by one"; nothing public documents more, so this is built from the user's description): `Item box.n`
      (absent = full), `State.dropN` for the back door (`dropBox` / `setDrop`). Held box + left click at a machine =
      one unit straight in (`boxDirect` / `useBoxDirect`: patties / bacon → grill spot, buns → toaster / empty board,
      fries → basket, falafel mix → falafel fryer, pitas → pita board, cups → under a nozzle (pours), cones → soft
      serve); right click there = unpack. Unpack puts in what fits, the rest stays in the box. Box ↔ box (floor /
      counter / back door): left = pour held into it, right = fill the held one from it. Empty hands + right click on
      a box = take one piece out (patty, bacon, bun, cup, cone); left click with that untouched piece = put it back.
      Empty boxes vanish. Opened cartons (`boxes.ts` `openBox`) show the pieces left (`productMesh`).
      ✅ s15 **Storage shed** (`SHED` in layout, `shedBuilding` in storage.ts): `xshelf` = "מחסן" (building with
      the dry shelf inside); fridge / freezer / extension need it (`Upgrade.needs`, tablet shows "קודם צריך");
      `xcontainer` = "הרחבת המחסן" (shed 2.8 m longer west, one more shelf + fridge + freezer: `shedExtension`).
      Walls are colliders (`needs` / `without`), door near the east end of the south wall, lamp + point light inside,
      roof hidden in third person while you're inside (`setShedInside`); hidden solids don't stop the camera
      (`shown`). Old saves with a unit but no shed get the shed.
  12. (s5, all "in progression") **Crew truck** parked outside (locker, couches; hub for later) · **locker portrait** =
      Google photo, else a render of the player's character (`04-customization.md`) · **origin** choice in the locker ·
      **outdoor toilets** that get dirty with very visual cartoon pee / poop (smears) → cleaning task · **seagulls &
      animals** that steal / wreck → **sniper rifle** · curse **audio** + **radio** songs (user brings the recordings).
      User s22 order: seagulls + rifle first (✅ s22), then toilets, crew truck, origin + locker portrait.
      ✅ s22 **Seagulls + sniper rifle** (`sim/gulls.ts`, `view/gulls.ts`, `GULLS` tuning, level 3): gulls fly in from
      the sea to finished food on the pass (land on the hatch counter) or a customer eating at a table, peck
      (`pecks`, red ring with a gull icon) then steal it (pass item / tray's last food; the eater storms off, table
      dirty, review pool `gull`); some poop on the way (`SpillKind 'poop'`, `birdPoop` in equip.ts; on a table =
      dirty). Position = pure `gullAt(g, t)` (Bézier in / away, ballistic down), clients draw it from a smoothed
      clock. Counter: click a perched gull = shoo (`G<id>` ids like `L` / `P`), or upgrade `rifle` (140, lvl 3):
      rack on the west wall north of the back door (station `rifle`, item `rifle`, `rifleHome`, a tool like the
      extinguisher: never put down / trashed). Rifle: right mouse = scope (`#scope`, FOV `scopeFov`, finer aim, forces
      first person), left = shot (action `shoot` from the camera, `rifleRay` marches through the truck's walls /
      hatch / back door, `reload` 1.1 s): a gull tumbles down (feathers, "!בול", lies dead 3.5 s), xp + badge
      `sniper` (10); a customer hit (`Customer.hit`, RecieveHit clip) storms off (review pool `shot`, in line = the
      order is lost). Next for animals: cats at the bins, gull flocks at higher levels.
      ✅ s23 **Hunting customers** (user): the first customer a chef hits in a shift = accident (`REVENGE.accidents`,
      a warning shout `HE.gull.custWarn`). Every hit after that: the customer flinches, pulls a pistol (`Customer.gun`,
      bean gesture `gun` + pistol mesh in the hand, `recoil`), stands facing the chef and fires 3 shots (`gunshot`
      events, tracers); the first kills: `Player.dead` (clip `Dead`, X-eyes mood `dead`, spill `blood` = a growing
      pool to mop, `bloodPool` in equip.ts), rifle back on its rack, money −`REVENGE.fine`, `Player.gunBan` till the
      shift ends (rack prompt `rifleBanned`), banner "אסור לירות בלקוחות!", red/grey screen + countdown (`ui.dead`),
      camera orbits the body; respawn at the kitchen spawn after `deadFor` (`stepRevenge` in sim/gulls.ts). Then the
      customer walks off flipping the bird. Pistol = `pistolMesh` in `view/guns.ts` (also shotgun / uzi / revolver).
      ✅ s23 **Shooting range** in the staff meal (user): `sim/range.ts`, `view/range.ts`, `RANGE` tuning, layout
      `RANGE_AT` / `LAUNCH_BTN` / `LAUNCHER` / `RANGE_TARGETS` (by the sea wall west of the middle, targets on the
      beach): gun table (stations `gun_<kind>`, item `gun`: pistol / revolver / shotgun (7 pellets) / uzi (hold = full
      auto)), bottles + cans (knocked off, back after `respawn`), 2 cardboard customers (tip back), bullseye (rings
      1-3 coins, holes stay). Big red button `launch` = a flock of `skeet` gulls flung from the launcher crate on the
      sand (shot = coins). Holding a gun: left click always shoots, right click = put back / swap / launch. Coins
      `why: 'range'` from the pranks' capped pot, award `range` ("אקדוחן הערב"). Range shots hit real customers too
      (hunting rules apply), `gunBan` blocks the range. Bots: task `range`.
      Tone: satirical and funny on top of solid gameplay, little goofy physics. Roles: Claude recommends none in
      stage 1 (original has none), real roles in the second mode — user undecided.
  13. ✅ s13 (`view/gauges.ts`, `Game.syncGauges`): rings over grill / fryers / toaster (orange cooking, green ready
     with flip / check, red + fire past half the burn time), drink + soft-serve fill, frozen-box thaw (snowflake),
     delivery clocks at the back door, red splat over dirty tables, stock pills (`PILLS`) near you or when out.
     Original ask: **Indicators everywhere** (user s5 liked the pan tiles' count): world-space feedback on what's happening —
      doneness ring over each patty on the grill, fryer timer ring, drink fill gauge at the nozzle, thaw / delivery
      timers over boxes, toaster progress, stock bars on cups / cones / fry boxes / paper, mess level on toilets
      and tables. Same visual language as the pan tiles (icon + number / bar, red when bad).
  11. ✅ s16 **Joints** (user idea): a customer who eats at a table sometimes (`jointChance` 0.2, `Customer.joint`)
      smokes one after the meal (gesture `joint`, then walks off stoned) and leaves it on the ground by the table
      (`S.joints`, max 3, a thin smoke wisp; `jointMesh` in equip.ts). Walking over it pockets it (`Player.joints`,
      `POCKET_JOINTS` 3; community service confiscates them). Emote wheel tile 10 "ג'וינט" (key 0, `jointBlock`):
      smoked OUTSIDE it builds `Player.high` (90 s a joint, stacks to 200); inside = the same detector + sprinkler.
      High (`highK` in game.ts, full from 60 s left): walk ×0.8, steering floats + drifts, camera rolls / FOV
      breathes, canvas hue / saturation shift + `#trip` vignette, chores ×0.75, HUD `#high` ring, bean mood
      `stoned` (red half-closed eyes, dopey grin). All numbers in tuning. User s16: **no upside for now.**
  11b. ✅ s17 **High makes the work harder — only for the smoker** (sim `highTrouble` + exported `highK`, all numbers in
      tuning, `SimEvent` `high` → a toast for the chef, a line about them for the others): **munchies** (carrying a
      finished burger / fries / pita: `munchRate`/s → `Item.bit`, a round bite clipped out of the mesh (`bitten` in
      items.ts, renderer `localClippingEnabled`); served bitten = no tip, −1★, review pool `bitten`) · **giggle fit**
      (`giggleRate`, 1 s, `giggleGap` 15 s: `Player.giggle` blocks use / place / hold; bent over, shaking, happy face) ·
      **can't read** (client: `ui.haze` blurs + sways the ticket rail, `Gauges.haze` wobbles / fades every gauge, the
      grill's doneness rings almost vanish) · **heavy pour** (`Nozzle.by`: the high chef's cup fills ×1.6 and
      overflows ×0.45 sooner). Tests in sim.test.ts. User s16: still **no upside** to being high.
  14. **Staff meal** (user s18, plan `docs/research/05-staff-meal.md`, 4 stages). ✅ s18 **stage 1** (core):
      closing + every customer gone → the sign offers "סגרנו! לארוחת צוות" (no more auto summary) → phase `staff`
      (`State.staff`: cook drawn at random, a draw reel in co-op, `snap` = real stock + kitchen machines put aside;
      the meal runs on a free stock `STAFF.stock`, cigs stay real, boxes can't be unpacked, `diskSave` writes the real
      stock). Non-cooks are locked out of the truck (`Game.lockedOut`, same as community service). Orders: the order
      kiosk outside (`orderKiosk` in equip.ts, station `kiosk`, shown only in the meal) or the register for the cook →
      `ui/staff.ts` order screen (max `STAFF.maxItems` 3, `maxMains` 2) → purple ticket with the name. Cook serves at
      the pass → item `tray` (trayMesh) into the owner's hands (others must stand at the hatch, `hatchReach`) → use a
      table = sit (`Player.meal`, seats `seatPos`, `SitDown`, tray on the table, eating ring) → `eatFor` 15 s →
      everyone ate (or the end-shift vote after `skipAfter` 300 s: pause menu button; majority, host breaks a tie) →
      outro (dances + banner, `outro` 7 s) → kitchen restored exactly → summary with a "ארוחת צוות" block.
      **Coins** (`game/coins.ts`, `cft-coins`, credited once per meal id): cook `payItem` per item + speed tip −
      fines (late, food in the trash, fire, bitten); others: joints smoked outside (capped `othersCap`).
      ✅ s19 **stage 2** (prank baskets, `view/pranks.ts`, sim "staff meal, stage 2"): 4 baskets facing the hatch
      (tomatoes / eggs / junk / joints), item `throw`, left click throws along the camera with a dotted arc
      (`aimShot`/`flyShot` shared), `S.shots` (pure arcs) → `S.splats` on the truck / promenade / counters, stains
      inside, junk lands inside (cook slips on it, `Player.slip`) or outside (pick up, throw again), face splat
      (`ui.faceSplat`), prank coins (`prankAt` gap, `othersCap`). The hatch shutter stays open during the meal.
      ✅ s20 **stage 3**: rocking the truck (push spots, `S.rock`, `ROCK` tuning, client `rockOn` render pass), football
      (`S.ball`, `GOALS`, kick by walking / left click, ball through the hatch), horn + order bell (comic bursts),
      graffiti (spray crate, `S.graffiti`, `sprayHit`, stencils in pranks.ts). Details in 05-staff-meal.md.
      ✅ s20 **stage 4**: the ending (line-up + dances, camera move, award cards from `StaffLog` stats + coins, lights
      off, shutter, fade) and the awards in the summary.
      ✅ s20 **stage 5 = NPC crew for solo** (`sim/bots.ts`, `BOTS` tuning): 1-3 bean crew mates (Players with a
      `bot` brain) order at the kiosk, prank (throw, ball, horn / bell, graffiti, push, joint, dance), take their
      tray at the hatch, eat; no votes; gone after the summary.
  15. ✅ s21 **Menu choice** (see Gameplay). More foods (sabich, shawarma…) only at advanced levels, later.
  15b. ✅ s21 compact HUD tickets + kitchen order boards + order slips / trays at the pass (user asked).
  - Backlog 4 (menus polish): user s18 says the menus look OK → dropped unless asked. More foods → last.
  16. ✅ s24 **Restroom** (upgrade `toilets` "מבנה שירותים", lvl 4, 220; `RESTROOM` / `STALL` / `SINKS` / `WC_AT` in
      layout, `TOILET` tuning, sim "the restroom" in sim.ts, `view/toilets.ts`): a closed building east of the cab, 3
      stalls (porcelain toilets, laminate partitions, doors customers never close), 3 sinks + one real mirror
      (`Reflector`, only rendered when the camera is within 6.5 m). From lvl 4 some done customers (`need`) walk in
      (path of waypoints, `Customer.wc`), pee (stream sprays everywhere) or squat (clip `Squat`) and poop (it drops,
      the pile grows, they miss), flush, some wash hands, walk out. Each visit adds messes to the stall (`MESS_KINDS`:
      pee, splash, paper, poop, floor + flies, smear, wall + stink); stepping in floor poop leaves brown shoe prints
      (spill `prints`). Stall ≥ `gross` messes: they do it on the floor in front of it (spill `pee` / `poo`) + 1★
      review. No restroom: they go on the cab's front wheel (`PEE_SPOT`). Clean = hold with the mop at the stall (one
      mess per 1.4 s); rings over the roof, task row, dirty stalls count for `dirtyPenalty`. Sounds in `wcEvent`.
  17. ✅ s25 **Crew caravan** (upgrade `crew` "קרוואן צוות", lvl 5, 350; `CARAVAN` / `COUCH` / `KITCHENETTE` / `TV` /
      `SMOKE_TABLE` in layout, `CREW` tuning, `view/caravan.ts`): an Israeli site caravan on blocks north of the truck,
      floor 0.32 m up (pallet steps, `groundAt`), roof hides inside in third person. The **lockers move in** once it's
      bought (`setLayout(size, crew)`, `CREW_ON`, `syncLayout` checks both; truck view rebuilds). Stations with `crew:
      true` work only from inside (`inCaravan`). **Couch** (3 seats, `Player.sit`, SitDown, any move = action
      `stand`), **TV** (1.5 m; `S.tv`: 1 = 2×2 split of 4 real security cameras, 2-5 one camera, 6 the shift's
      numbers; usable from the couch = the remote). s26: cameras `CCTV` in layout (hatch + tables on the promenade's
      street lamps, kitchen ceiling, back door on its own pole `CCTV_POLE`), models + overlay in `view/cctv.ts`; the
      real scene renders into one target (feeds take turns, one every `tvEvery` frames, only near + screen in view, no
      shadow pass, short far plane, sky pulled in) so everyone (crew, customers, gulls) shows; **motion detection** =
      boxes + tags (name / לקוח / חמוש / שחף) around things moving > `motionSpeed` in a camera's `zone`, **espresso** (`S.coffee` brews 6 s → drink = `p.sip`
      mug gesture `coffee` + `p.caf` buzz 50 s: walk ×1.1, chores ×1.2, 3 a shift, 60 s gap, HUD `#caf`), **radio**
      (s34: **stations** `STATIONS` in `data/radio.ts`, every song on one (a test checks); always on air: `onAir(station,
      S.time)` = song + offset, so tuning in lands mid-song; `S.radio = {on, st}`, action `radio` (on / off / next /
      prev / tune). E at the radio = **focus panel** `ui/radio.ts` (camera eases in `radioCam`, LCD with FM / station /
      song / progress / next, tuning dial, power / prev / next / like, saved stations = localStorage `cft-radio-likes`,
      own volume `cft-radio-vol`); right click = on / off. The 3D display shows the FM number. The device's own songs =
      `MY_STATION` at the end of the dial, this device only), smoking table + "כאן מותר לעשן" (it's not the kitchen, so smoking = a break), a wall
      clock with the game hour.
  18. ✅ s26 **Origin + locker portrait**: `data/origins.ts` (26 origins, flags drawn as SVG, `flagUrl`), `Look.origin`
      (optional; cleanLook keeps known ids; dice / reset keep it), locker tab "מוצא" (flag tiles). Hook:
      `HE.curses.byOrigin[id] = { shouts, grumbles, reviews }` (all empty; the user fills them, `{name}` = the chef),
      `originCurse` in sim.ts uses them `CURSE_ORIGIN` (0.5) of the time when a chef on shift has that origin.
      Locker door portrait (gold frame, `drawLockerPortrait` in equip.ts, `Game.syncPortraits`): `Player.photo` =
      Google photo (`GameOpts.photo`, sent with the `look` action, `cleanPhoto`: googleusercontent only, =s256),
      loaded with CORS, else a `lookThumbs` 'head' render; origin flag pinned in the corner.
  19. ✅ s27 **Rowdy customers "ערסים"** (`sim/ars.ts`, `ARS` tuning, `Customer.ars`, look `arsLook` in looks.ts): from
      lvl 6, few a shift (`perShift`: 1 → 2 at lvl 10 → 3 at 15), one at a time, `gap` between, after 3 served. He cuts
      the line (others lose patience), spits sunflower seed shells (spill `seeds`), < 55% patience bangs the counter +
      shouts, < 30% throws a flip-flop / can / egg through the hatch at the nearest chef (`S.shots`, by `c<id>`; junk
      on the kitchen floor = slipping, now also in the shift). Fed ≥ 50% = tip ×2; fed < 18% = throws the burger back,
      pays nothing; leaves angry = kicks a table (dirty) + review pool `ars`. **Calming** (user): any dancing chef
      within 7 m gives customers patience back (ars ×2, they dance along); **slap** (user s27): walk out to him, empty
      hands, left click (`C<id>` target) → chef `Slap` clip, ars `Slapped` clip in bean.ts (head whips round, lands on
      his butt, dizzy stars, red hand print `setMark` on the cheek), real CC0 slap sounds (`slap*.mp3`), comic word,
      he curses then apologises, calm for good (`st` 3), badge `slap`. Chef's middle finger near customers = −15%
      patience (an ars starts throwing). Lines are speech bubbles over him (user s27).
  20. ✅ s28 polish + sounds (user picked): real kitchen / beach / gull sounds with loops, volume slider, low-stock
      task rows merged into "נגמר" + "מלאי נמוך" (2 names + "ועוד N"), title credit line fixed.
  21. ✅ s29 more foods (sabich, shawarma spit), takeaway bags + couriers, footsteps + fire sounds, full pass (fuzz,
      leak fix, lean snapshots, co-op 3-browser test incl. rejoin + host leaving, graphics quality).
  22. ✅ s30 **Walk-in cab** (user): doorway in the kitchen's east wall (`CAB` in layout: door, seats, wheel; `inCab`,
      `insideTruck` now includes the cab), hollow cab shell in exterior.ts (side panels with window holes, roof,
      bonnet, see-through glass), inside in `view/cab.ts` (van seats, dashboard with gauges / radio / vents / glove box,
      steering wheel whose pad dips on a honk, pedals, gear stick, mirror + air freshener, visors, dome lamp). Seats =
      stations `seat0/1` (kind `seat`, `Player.sit` = `CAB_SEATS` 10 / 11, `couchSeat()` handles both, eyes lower when
      seated), `wheel` = honk any time (`S.hornAt`, event `honk` with `cab`). Trash moved beside the doorway, the
      falafel sign over it. Back door: frame, hinged leaf with a window, kick plate, handle, lit "יציאה" sign.
  23. ✅ s32 **Per-chef score + podium + leaderboard** (user). **Score** (`sim/score.ts`, `SCORE` tuning = points per
      thing): `score(S, pid, k)` counters in `S.pstats` (prep / open / closing only, never bots), hooked where each
      chef does the thing (register, serve, wrap, grill / fryer / spit by whoever put it on: `GrillSlot.by`,
      `Basket.by`, drinks, toast, clean, fires, boxes, gulls, slap; minus: burnt, wrong, good food in the trash,
      smoking inside, shooting customers, dying, bitten). Day points = shift points + staff-meal coins. **Draw**:
      `drawCook` skips `Save.lastCook` (by name, by pid when names repeat; solo = no choice). **Podium** = staff
      sub `'podium'` after the outro (`PODIUM` tuning, 13.5 s): `startPodium` → `S.result = stageResult()` (rows,
      places, meal, team), prize `PODIUM.prize` coins to 1st only with ≥2 humans; players pinned on `podiumSpot`.
      View: `view/podium.ts` (carpet, 3 blocks + crooked "4" sign, light beams, confetti + coin InstancedMeshes,
      `podiumPose`: drop in order 4→1, Victory → dances, 4th sulks + finger), built only while it runs and
      disposed after; the truck's `interiorLight` is borrowed as the stage light (no new light = no shader
      recompile). `ui/podium.ts` cards (count-up points, split, best thing, prize), `#ui.podiumOn` hides the HUD.
      Summary gets a ranking block (`rankSummary`). **Leaderboard**: `game/board.ts` (`cft-board-v1`, last 120 days,
      bots dropped, `mergeBoard` by id), written once per day (`GameOpts.record`), cloud field `board` in
      `saves/{uid}` (all cloud writes now `merge: true`), `ui/leaderboard.ts` = lazy chunk (table by name with
      truck filter + sort, player page with tiles / category bars / days, day page with team strip + ranking +
      side-by-side compare). Lean snapshots strip `pstats` / `result` (result goes once, in the sig).
  24. ✅ s34c recipe steps window (see Tech, "Recipe window") + **football depth** (`BALL` tuning, `kickBall` in sim.ts,
      client `kickCh` / `releaseKick` in game.ts): hold left click / E near the ball = charge (`charge` s, ring `#kickM`
      under the crosshair, `kickMin` → `kickMax`), release = kick along the camera (low drive, rises with power);
      right click / R = chip (`chipK`, `chipUp`); A / D held at release = curl (`Ball.spin`, sideways force that decays
      `spinDecay`); running into it = dribble (ball pushed just ahead at `dribble` × your speed, towards your facing).
      Kick sound / puff by power, goal net shakes (`netShake`, `userData.net` from `goalFrame`).
      Next: whatever the user asks; open ideas: order-board E → recipe, more pocket items.
  25. ✅ s35 build order is free (user): a burger / pita = the right ingredients in any order; right click = last in,
      first out.
  26. ✅ s36 **Fix a wrong dish on its tray / bag ("exploded view", user s35).** Sim: `trayPlan` (exact matches
      first, then a wrong burger / pita takes the closest free wanted dish of its kind), `dishFix` (red = raw / burnt
      meat or more than the recipe, top ones first; missing in recipe order), `wrongDishes`; `trayWants` = every item
      keeps a wanted dish (a wrong drink / fries / ice cream is still refused, a 3rd burger for 2 too); prompt
      `onTrayWrong` / `dishWrong` (F), right click takes the wrong dish off first. Burger item: `bad` (raw / burnt
      layer indexes) + `burnt` (bun) instead of the old '✗' marker (`spoiled()`; unwrap keeps which part is bad).
      Action `fix {slot, k, i}` (only a red layer, reach, a good patty needs a free hand) → event `fix` (to pan /
      hand / trash / poof, `ok`). `SAUCES` (ketchup, mustard, hummus, tahini, amba, schug) vanish when taken off
      (also the board / pita board right click, prompt "לפח"); the rest go back (`layerBack`). View `ui/fixer.ts`
      (`DishFixer`, local only): red badge "!" (+ F keycap on the one in reach nearest the crosshair; clickable with
      the mouse free), F / badge = open: the wrapped dish hides (`userData.dishK` in `orderTray` / `orderBag`,
      `trayItemAt`), the paper opens, parts lift into a column (`BIG`, `GAP`, shrinks to fit under the HUD), labels
      left of it (ok green / red with what a click does / dashed ghost "חסר: …"), title + hint box; hover = crosshair
      or mouse (label or part), click = pull (layer flies to its pan / the trash / your hand, sauces poof); no red
      left and nothing missing → folds back, wraps, "המנה תוקנה". F / Esc / walking away closes it. Missing layers:
      right click the dish off → empty board → add (as before). Help (H) row "תיקון מנה".
- Swap content to match the screenshots. Better characters (the mannequin is a placeholder). Sounds (real recordings).

## Log
- 2026-12-06 s1: research (`docs/research`), gamedev skills installed (`.claude/skills`), stage 1 solo build: full truck loop.
  Merged to main (PR #1); build job green, deploy waits for Pages to be enabled.
- 2026-12-06 s2: user enabled Pages; deploy re-run rejected by github-pages environment branch rule (pending check 0).
  Pages deploy fixed (env branch rule → none), site live. Stage 2 built: co-op server + client, Google login/cloud save
  code (waits for Firebase config + Cloudflare secrets).
- 2026-12-06 s2b: Firebase wired (Google provider, domain, Firestore verified), Cloudflare secrets set by user, relay
  deployed + live smoke test green. Stage 2 complete pending the user's live test.
  User deleted the stray `chaotic-food-truck` worker; only `cft-server` remains.
- 2026-12-06 s3: UI redesign (beach-diner theme, icons from 3D models, Kenney icons/keys), Quaternius characters (no
  Roblox look), first person + V, truck size by crew (S/L), Kenney palms/props fetched, designed kitchen equipment
  (equip.ts) + environment reflections, real bacon/pickles/sauce layers.
- 2026-12-06 s4: tablet pics bigger, designed pans/fryer/machines; free placement + left/right click; slow progression
  (reviews, rating, shift types morning/evening/24 h); side tasks (tables, stains + mop, thawing, task panel); angry
  customers curse; customization plan written. Merged (PR #9–#11). Next: backlog item 4 (menus) + 5 (truck exterior).
- 2026-12-06 s5b: Hebrew text fixes (prep hint "!" at the end, LTR() isolation, qty badges, prompt clamped on
  screen); backlog 12–13 added. Name ideas given to the user (pending check 3).
- 2026-12-06 s6: name → "ההמבורגר של אמאש'ך" (title, truck livery, marquee; `rtlText` `fit`), delivery cartons with
  icon + name labels (`boxes.ts`), pause menu (`ui.ts` `openPause`, hooks set in game.ts).
- 2026-12-06 s7: tablet / title polish (3D upgrade pictures, badge medals) PR #17; 5 truck save slots with crew size +
  room cap, admin panel with back-to-normal PR #18. Customization started (assets only).
- 2026-12-06 s8: user pasted the admin Firestore rules. Modular chef avatars + lockers + locker UI (customization
  first pass), co-op look sync tested with two browsers.
- 2026-12-06 s9: procedural base character (bean.ts) for chefs + customers, look v2, new locker (tabs, colour
  popover, presets, undo, confirms), game fonts (Fredoka / Rubik Bubbles + print fonts), middle finger + smoking
  gestures, old Quaternius character assets removed (−7 MB).
- 2026-12-06 s10: locker redesign (pictures instead of words, wardrobe button + portraits, ramp sliders, game feel).
- 2026-12-06 s11: emote wheel (G) with 6 procedural dances + gestures, cigarettes on the tablet → pocket → smoking.
- 2026-12-06 s12: smoking rules (break bonus + limits, detector + sprinkler, community service with butts); fixed a
  negative first-frame dt that froze the clock for a moment.
- 2026-12-06 s13: sprinkler v2 (thick scrolling jet, mist, the smoker flies down the aisle, bounces off walls, lands
  on the back `Flung` clip, camera pulls out), falafel corner, world-space indicators.
- 2026-12-06 s14: outside storage (stock caps + 4 yard units: shelf, fridge, chest freezer, reefer container).
- 2026-12-06 s15: boxes with counts (one by one onto the grill / into machines, partial unpack, box ↔ box, a piece by
  hand), storage shed with its units inside + extension.
- 2026-12-06 s16: joints (customers leave them by the tables, pocket, smoke outside → high: floaty steering,
  swaying colourful view, stoned face), emote wheel 10 tiles.
- 2026-12-06 s17: high makes it harder for the smoker (munchies with a visible bite, short giggle fit, blurry
  tickets / fading gauges, heavy pour).
- 2026-12-06 s18: plan for the staff meal + menu choice (05-staff-meal.md).
- 2026-12-06 s18b: staff meal stage 1 (closing → draw → orders at the kiosk → cook → trays → eat → summary, coins).
- 2026-12-06 s19: staff meal stage 2 (prank baskets: tomatoes / eggs / junk thrown at and into the truck, splats,
  slipping on junk, face splats, prank coins); rocking the truck written into stage 3 (user asked).
- 2026-12-06 s20: staff meal stage 3 (rocking the truck, football + goals, horn + bell, graffiti), stage 4 (ending
  with a line-up, awards, lights off), stage 5 (NPC crew for a solo chef).
- 2026-12-07 s21: compact tickets + order boards on the kitchen wall, menu choice per shift (backlog 15), order slips
  from a printer → trays at the pass.
- 2026-12-07 s22: seagulls (steal from the pass / eating customers, poop, shoo) + sniper rifle upgrade (rack, scope,
  shots, feathers, badge).
- 2026-12-07 s23: hunting customers → they shoot back (death in a pool of blood, respawn, fine, no rifle till the
  shift ends); a real-looking pistol; gunshot sounds (first real recordings); staff-meal shooting range (4 guns,
  targets, gull launcher, bots use it).
- 2026-12-07 s24: restroom building (3 stalls, 3 sinks + mirror) with customers peeing everywhere / squatting to poop,
  messes per stall, mop cleaning, shoe prints, wheel peeing without it; first toilet sounds (farts, flush, tap, door).
- 2026-12-07 s26: TV v2: bigger, 4 real security cameras (models on lamps / pole / ceiling), split screen, motion
  detection boxes with tags. Origin choice in the locker (flags) + the empty origin-curses hook; locker door portraits.
- 2026-12-07 s27: rowdy customers (ערסים): cut the line, seeds, banging, throwing through the hatch, double tip /
  food thrown back, table kick; dances calm customers; the slap (animation, hand print, real slap sounds).
- 2026-12-07 s25: crew caravan (lockers move in, couch, TV with security cameras, espresso buzz, radio waiting for
  songs, smoking corner).
- 2026-12-07 s28: real sounds for the kitchen and the beach (sizzle / fryer loops, printer, register, bell, gulls, sea),
  pause-menu volume, compact low-stock tasks, title credits.
- 2026-12-07 s29: sabich + shawarma spit, takeaway bags + delivery couriers, footsteps + fire sounds; full pass:
  fuzz test with junk actions (fixed crashes on malformed actions), GPU leak fix (trash.ts), lean snapshots,
  crash-proof frame loop, graphics quality setting; co-op tested with 3 browsers (actions, rejoin, host leaving).
- 2026-12-07 s31: sounds pass (user: any licence is fine, private game): 66 new sounds from Goonstation / tgstation /
  SS14 / Moodist wired to almost every event, crowd loop, 12 radio songs.
- 2026-12-08 s32: per-chef score, podium at the end of the day (animated, prize for 1st), leaderboard from the
  title screen (stats, per-day details, compare), cook draw never repeats the last cook.
- 2026-12-09 s33: podium cards count up from the place below (1st never shows less than 2nd mid-count); sound board
  page `sounds.html` (every sound + song, Hebrew name, where it plays, file name). s33c: replace / record / add sounds
  on the board, used at once in the game on that device, exported as one zip for Claude to put in for everyone.
  s33d: empty slots on the board (a voice for every spoken line, radio songs, hand dryer) that work in the game at
  once on that device, a download per item + "download all"; applied sounds tracked by id (`SOUNDS_IN`).
- 2026-12-09 s34: sound board only by link; admin play test (jumps, events now, my chef, game speed); radio stations +
  focus panel (like, saved stations); stock in groups with big tiles (admin + tablet); crouch (C), Ctrl frees the mouse.
  s34b: help (H) in groups with icons; designed scrollbars / sliders / switches (controls.css); the pocket hotbar +
  Tab panel (cigarettes / joints off the emote wheel); tablet stock pictures = the products themselves.
  s34c: recipe steps window (ticket click / B), football depth (charged kick, chip, curl, dribble, power ring, net shake).
- 2026-12-09 s35: free build order (any order matches, LIFO take-off), recipe window chips grouped ×2. Planned the tray
  fix-up / exploded view with the user (backlog 26), not built.
- 2026-12-09 s36: fixing a wrong dish on its tray (exploded view: badge, F, red layers out, ghosts for missing,
  fold back + wrap); sauces vanish when taken off; burger `bad` / `burnt` replaces the '✗' marker.
- 2026-12-09 s37: user feedback on s36: takeaway slip stapled flat (was cut), F frees the mouse, inventory panel
  bottom-right (hand + pocket), designed wrapping paper + dish stickers (burger, pita).
- 2026-12-09 s38: clock moved top right with a shift timeline (rush peaks, hours, last-order zone); level / money /
  rating moved to a new stats window (Q) with this shift's numbers + the crew's points; money pops beside the clock.
- 2026-12-09 s39: user's first minute of play: A / D were swapped (fixed), walking slower, a click outside the
  pause panel resumes; physical kitchen (patty tray, frozen fries crate, fry tray → heat lamp → empty box, bun in
  the hand for the toaster, mix crate, cone tray; no machine pulls stock), locked things out of the truck and
  soft serve / falafel corner / spit bought on the tablet. s39b: one piece by hand from any tray / crate / carton.
- 2026-12-09 s40: fries bag big + square (crate of standing bags, tablet picture), portions count on the tray / heat
  lamp, frying 12 s. s40b: the machines' own vessels are carried (fryer basket, falafel spider, spit pan).
- 2026-12-09 s41: hand assembly (paper / parts / bottles), empty start + patty carton, fridges with glass doors;
  s41b: build on paper anywhere (trays snap), wrap stays → lift, free placement, grill v2 (two bars, flip any time,
  flip animation, 6 spots), precise aiming + target ring, wood counters, trash / cab reach.
- 2026-12-09 s42: red vintage drink fountain with an ice tap first + timed pours, tall plastic cups, heat-lamp fry
  station (2nd tray upgrade), per-station speed upgrades with a floor. s42b: compact toppings rack + vegetables
  upgrade, small near-only stock pills, no lift arrow / closing hint, thinner target ring.
- 2026-12-10 s43: user's screenshot: toaster removed, text diet (prompts, pills, hints, toasts), holders for fry
  boxes / paper / pitas, portion heaps under the heat lamp, glass-door reach-ins under the counters with visible stock.
- 2026-12-10 s44: user's first real play: "mechanics far from the original". Mechanics gap doc (06) with questions;
  cabinets under the counters (few freezers, dry steel doors, cartons put away, stacks of 3, thawing out of the
  freezer, `Save.cabs`); no words in the kitchen (TALK list, crosshair shake, icon-only grill bars).
- 2026-12-10 s45: the user's answers to doc 06: click a pan = straight into the burger, free placement (no invisible
  slots on the pass), register screen with the customer's order bubble, empty trays + receipt, customers take full trays.
- 2026-12-10 s46: order changes (without / extra / add, no ice) at the register, on tickets, slips, the order board;
  assembly boards removed; kitchen recoloured (no grey); serving trays (s46b: one tray with a
  paper liner, the cup circle printed on it, McDonald's style).
- 2026-12-10 s47: falafel corner hidden for now (code kept; the truck grows by the corner once it's owned; old buyers
  parked), plan for the level-up cards (docs/research/07-levels.md).
- 2026-12-10 s48: level-up cards (3 free cards per level, host picks in co-op, gifts, bonus cards, later badge, sign
  waits, admin), dishes owned per truck, nuggets / onion rings / milkshake, heat-lamp wells per fried dish, tablet card
  buttons aligned, big menu board removed (refunded).
- 2026-12-10 s49: the user's own curse lines (+ Claude's top-ups, ars reviews) in every bubble / review pool.
- 2026-12-10 s50: first-play fixes: click-only doors, any carton in any cabinet, rack by the grill + extra pans with
  their own signs, tray stack, click-to-pour drinks, 3 × 2 grill + small bubbles with mouse icons, burnt → trash + fire,
  patience / spawn tuning, longer review toasts, mop + big bin outside, trash bag mechanic, n/max count bubbles, open
  beach stalls.
- 2026-12-22 s51: second-play fixes: whole-door aiming + frames, small cartons 2 × 2 × 2 on every shelf and stacked
  anywhere (serving counter too), cold only checked at the end of the day, grill words instead of bars + slower burning,
  tablet cart + search, printed packs for every product, the missing-stock list (T).
- 2026-12-07 s30: walk-in cab (driver's seat + wheel + horn, passenger seat, dashboard), real back door.
- 2026-12-06 s5: truck exterior designed, raised tilted pan rack with icon tiles, new ideas logged (03-chaos-ideas,
  04-customization). Next: backlog 4 (title / pause / tablet menus), then 6–7 (customization + locker).
