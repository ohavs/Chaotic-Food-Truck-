# Chaos & mess — the user's ideas (stage 3, NOT built yet)

> User, 2026-12-06: "I haven't specified the chaos yet — keep copying the original perfectly. Focus on UI and designed elements for now."
> Do not invent chaos mechanics on our own; build these when the user says so, and ask before adding others.

Rough direction from the user:
- Customers get **angry after a while** (escalating behaviour as patience drops).
- **Rowdy / thug customers ("ערסים")** who go wild.
- Customers who **throw food at you**.
- **Reviews with curses** (end-of-shift / live reviews).
- **Cigarettes and smoke breaks** — cigarettes are ordered from the tablet together with the supplies.
- The chef can **give the middle finger** (an emote), "and more".
- Joints customers leave behind: the player can find them, smoke them and get high, which affects how they play (user 2026-12-06).
  Built s16. User s16: no upside for now; being high should make cooking and every basic truck action a little harder,
  only for the smoker — Claude picks creative ways (list in CLAUDE.md backlog 11b).
- Dances that calm angry customers (later, together with the dance wheel).

User, 2026-12-06 (s5) — all of these "in progression" (unlocked over levels), not all at once:
- **Curses with no filter** — every kind of crude Hebrew profanity. The user also wants insults about religion /
  origin, and the **locker lets the player pick their origin** so customers' insults can target it. Claude writes the
  crude profanity; Claude will NOT write the religion / ethnicity insults themselves — the hook is built
  (`strings.ts` `curses.byOrigin[origin]`, empty by default) and the user fills those lines in themselves.
- **Curse audio** (user will bring recordings later) and a **radio** with songs (user will bring them).
- **Seagulls and other animals** that come to steal / wreck stuff (food on the pass, the bins, tables) → a **sniper
  rifle** to shoot them (cartoon, ragdoll / feathers). Seagulls + rifle built s22 (CLAUDE.md backlog 12); other
  animals (cats at the bins…) later.
- The user liked the ideas Claude suggested before the /clear (not written down at the time — ask again if needed).
- **Crew truck** (user, s5): a second truck parked outside, belonging to the players — locker (customization),
  couches and more. Mostly a hub for later expansions.
- **Outdoor customer toilets** that get dirty with pee and poop — very visual, properly drawn cartoon pee / poop,
  smeared poop on the walls etc. → a cleaning side task.
- **Tone** (user, s5): not goofy-physics (little or none), but very satirical and funny, on top of a game that works
  properly: progression, gameplay, clear tasks.
- **Clear crew roles** (cashier / grill / fries & drinks …): the user isn't sure — the original has none. Claude's
  recommendation: keep stage 1 role-free (1:1 with the original) and make roles part of the second mode, where they
  matter; at most an optional "role hint" in co-op later.
