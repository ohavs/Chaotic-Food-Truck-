# 04 — Character customization + locker (plan)

User asks (2026-12-06): full, **goofy** customization — every clothing item, jewelry, eyes, nose, mouth, hair — with
real modular assets and **nothing broken** (no clipping, no floating parts). It happens at a **personal locker** per
player, in / next to the truck. No Roblox look.

## Rig and assets
- Keep one humanoid rig for every chef so all animations (and the coming dance wheel) are shared.
- Candidate CC0 sources reachable from GitHub mirrors (asset sites are blocked in this sandbox):
  - **Quaternius Ultimate Modular Characters** (CC0): separate head / torso / legs / feet meshes, several outfits,
    hair pieces, same skeleton family as the UAL animations already in the game. First choice.
  - **KayKit Adventurers / Character packs** (CC0): hats, helmets, accessories that attach to head / hand bones.
  - Kenney **Mini Characters** + **Blocky characters** (CC0): extra hats / accessories if style fits.
- Face = **decal layers** on the head (eyes, brows, nose, mouth, blush, freckles, moustache): drawn on a canvas texture
  per player, so any mix works without meshes clipping. Goofy sets: googly eyes, cross-eyes, one huge eye, crooked
  teeth, tongue out, big clown nose, Groucho glasses, unibrow.
- Body parts as **slots**: hair, hat, glasses, earrings, necklace, top, apron, bottom, shoes, gloves, back (backpack /
  cape), hand prop (spatula / rubber chicken). Each item lists which slots it hides (e.g. a full helmet hides hair) and
  which bone it attaches to, so two items never fight over a spot.
- Sliders: height, head size, body width, skin / hair / cloth colours (palette + free picker). Extreme values allowed
  (goofy), but clamped so feet stay on the floor and the camera height follows.

## Locker
- A row of lockers on the outside wall of the truck (one per player slot, the player's name on the door).
- Interact → camera moves to an orbit view of your chef in front of a mirror; tabs per slot on the side, live preview,
  random button ("goofy dice"), save.
- Online: the look is a small JSON (`Look`) in the player's save (cloud save already exists) and is sent once on join;
  the host stores it in `State.players[i].look`, every browser builds the mesh.

## Steps
1. Fetch Quaternius modular characters, check skeleton = UAL animations (retarget if not).
2. `src/view/avatar.ts`: build a chef from a `Look` (slots + colours + face canvas).
3. Locker station + orbit camera + UI tabs.
4. Save / online sync; unlock some items by level / badges (progression).
5. Test: every item on every body size from front / side / back screenshots (Playwright) — no clipping.

## Locker door portrait (user, s5)
Every player's locker shows a big, nicely framed picture on its door: the player's **Google account photo**
(`photoURL` from Firebase auth, already available in `src/net/cloud.ts`). No photo (guest / no Google login) → a
portrait rendered from the player's own customized character (thumbs.ts-style offscreen render), or the default
character if they haven't customized yet. Same frame and size either way. In co-op, the photo URL travels with the
player's join info so every browser can draw every locker.
