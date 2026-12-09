// Every sound effect the game plays (files: public/assets/audio/<name>.mp3). Shared by the game (view/sfx.ts) and
// the sound board page (sounds.html), so a new sound needs a line in data/soundboard.ts too (a test checks).
export const SFX_NAMES = ['rifle', 'bolt', 'pistol', 'shotgun', 'uzi', 'click', 'fart', 'rumble', 'flush', 'faucet', 'door', 'slap', 'slap2', 'slap3',
  'sizzle', 'fryin', 'basket', 'cash', 'print', 'ding', 'glug', 'splash', 'shutter', 'thump', 'coin', 'espresso',
  'gull1', 'gull2', 'gull3', 'gull4', 'gull5', 'flock', 'grill', 'fryer', 'sea', 'fire',
  'step_lino1', 'step_lino2', 'step_lino3', 'step_lino4', 'step_tile1', 'step_tile2', 'step_tile3', 'step_tile4',
  'step_sand1', 'step_sand2', 'step_sand3', 'step_sand4', 'step_wood1', 'step_wood2', 'step_wood3', 'step_wood4',
  'fart1', 'fart2', 'fart3', 'fart4', 'fart5', 'fartlong', 'fartwet', 'plop1', 'plop2', 'strain1', 'strain2', 'pee', 'creak', 'flies',
  'mumble1', 'mumble2', 'mumble3', 'mumble4', 'mumble5', 'mumble6', 'mumble7', 'mumble8', 'mumble9',
  'scream1', 'scream2', 'deathgasp', 'bullethit', 'laugh1', 'laugh2', 'cough1', 'cough2', 'cough3', 'eat', 'burp', 'gulp',
  'burn', 'ignite', 'extinguish', 'alarm', 'sprinkler', 'lighter', 'mop', 'fanfare', 'badge', 'paper', 'static',
  'whoosh1', 'whoosh2', 'splat1', 'splat2', 'slip', 'kick', 'horn', 'whistle', 'shake', 'spraycan', 'truckcreak',
  'glass', 'tin', 'cardboard', 'woodhit', 'bang', 'respawn', 'cheer', 'crowd'] as const;
export type SfxName = typeof SFX_NAMES[number];
/** Looping recordings: the file holds a seamless body of LOOPS[n] seconds with LOOP_PAD seconds of wrap-around on
 *  both sides (so the MP3's encoder delay never lands inside the loop). */
export const LOOPS: Partial<Record<SfxName, number>> = { grill: 3.2, fryer: 8.0292, sea: 19.5388, fire: 12.0, crowd: 24.0 };
export const LOOP_PAD = 0.3;
/** When Claude last put the user's sounds from the sound board into the game (their export time): replacements on the
 *  user's device older than this are already in, so the board deletes them and the game ignores them. */
export const SOUNDS_STAMP = '2026-01-01T00:00:00Z';
