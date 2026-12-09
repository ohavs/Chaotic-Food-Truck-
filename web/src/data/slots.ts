// Empty slots for sounds the game doesn't have yet (user s33): on the sound board (sounds.html) the user fills them
// (file / drag / record) and the game plays them at once on that device; "download" sends them to Claude, who puts
// them in for everyone: voices + effects → public/assets/audio/slots/<key>.mp3 and the key into SLOTS_IN below;
// songs → public/assets/audio/radio/ + data/radio.ts.
import { HE } from './strings';

/** Spoken lines: one slot per line a character says in a speech bubble, so the voice says exactly what the bubble
 *  shows. A line with no recording keeps the muffled grumble (bad lines) or stays silent. */
export interface VoiceGroup { id: string; he: string; who: 'customer' | 'ars'; lines: readonly string[] }
export const VOICE_GROUPS: VoiceGroup[] = [
  { id: 'grumble', he: 'לקוח מאבד סבלנות', who: 'customer', lines: HE.reviews.grumbles },
  { id: 'shout', he: 'לקוח עוזב בעצבים', who: 'customer', lines: HE.reviews.shouts },
  { id: 'togo', he: 'לקוח מזמין טייק אווי', who: 'customer', lines: HE.takeaway.ask },
  { id: 'gross', he: 'לקוח נגעל בשירותים', who: 'customer', lines: HE.wc.gross },
  { id: 'warn', he: 'לקוח שנפגע מירייה (אזהרה)', who: 'customer', lines: HE.gull.custWarn },
  { id: 'draw', he: 'לקוח שולף אקדח', who: 'customer', lines: HE.revenge.draws },
  { id: 'acut', he: 'ערס נדחף לתור', who: 'ars', lines: HE.ars.cut },
  { id: 'ashout', he: 'ערס צועק ודופק על הדלפק', who: 'ars', lines: HE.ars.shouts },
  { id: 'athrow', he: 'ערס זורק משהו לחלון', who: 'ars', lines: HE.ars.throws },
  { id: 'afinger', he: 'ערס שקיבל אצבע משולשת', who: 'ars', lines: [HE.ars.fingerArs] },
  { id: 'acurse', he: 'ערס חוטף סטירה ומקלל', who: 'ars', lines: HE.ars.curses },
  { id: 'asorry', he: 'ערס מתנצל אחרי הסטירה', who: 'ars', lines: HE.ars.sorry },
  { id: 'aback', he: 'ערס מחזיר את האוכל', who: 'ars', lines: HE.ars.back },
  { id: 'ahappy', he: 'ערס מרוצה', who: 'ars', lines: HE.ars.happy },
  { id: 'aleave', he: 'ערס עוזב בעצבים', who: 'ars', lines: HE.ars.leave },
];
export const voiceKey = (g: string, i: number) => `v_${g}_${i + 1}`;
const BY_TEXT = new Map<string, string>();
for (const g of VOICE_GROUPS) g.lines.forEach((t, i) => { if (!BY_TEXT.has(t)) BY_TEXT.set(t, voiceKey(g.id, i)); });
/** The slot of a spoken line (the text the speech bubble shows), if it has one. */
export const voiceFor = (text: string) => BY_TEXT.get(text);

/** Sound effects the game has a place for but no recording yet. */
export interface SfxSlot { key: string; he: string; where: string }
export const SFX_SLOTS: SfxSlot[] = [
  { key: 'dryer', he: 'מייבש ידיים', where: 'לקוח ששטף ידיים בשירותים מייבש אותן במייבש שליד הכניסה (בערך 3 שניות)' },
];

/** Radio songs of the user's own: song_1 … song_N (as many as they add, up to this). */
export const SONG_SLOTS = 30;
export const songKey = (n: number) => `song_${n}`;

/** Every voice / effect slot key. */
export const SLOT_KEYS: string[] = [...VOICE_GROUPS.flatMap((g) => g.lines.map((_, i) => voiceKey(g.id, i))), ...SFX_SLOTS.map((s) => s.key)];
/** Slots Claude already filled for everyone (files in public/assets/audio/slots/<key>.mp3; a test checks). */
export const SLOTS_IN: string[] = [];
