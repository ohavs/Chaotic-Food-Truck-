// The emote wheel (G): gestures and dances. A gesture is played on the arms only (you can walk while you do it);
// a dance is the whole body and stops when you move. Smoking needs a cigarette from your pocket (filled at your
// locker from the cigarette cartons bought on the tablet); a joint needs one found on the promenade (customers leave
// them by the tables) and gets you high.

export type EmoteId = 'wave' | 'finger' | 'smoke' | 'joint' | 'groove' | 'chicken' | 'disco' | 'twist' | 'belly' | 'party';
export type GestureId = 'wave' | 'finger' | 'smoke' | 'joint' | 'gun' | 'coffee'; // gun: a customer you hunted shoots back; coffee: a cup from the crew caravan (not on the wheel)

export interface Emote {
  id: EmoteId;
  he: string;
  dance: boolean; // whole body, cancelled by moving
  dur: number; // seconds (0 = until you move or pick another)
  bpm?: number; // dances: beats per minute
  shot: number; // the moment (s) shown on the wheel's picture
}

export const EMOTES: Emote[] = [
  { id: 'wave', he: 'נפנוף', dance: false, dur: 2.4, shot: 0.4 },
  { id: 'finger', he: 'אצבע משולשת', dance: false, dur: 3, shot: 0.6 },
  { id: 'smoke', he: 'סיגריה', dance: false, dur: 16, shot: 1 },
  { id: 'joint', he: "ג'וינט", dance: false, dur: 14, shot: 1 },
  { id: 'groove', he: 'גרוב', dance: true, dur: 0, bpm: 112, shot: 0.27 },
  { id: 'chicken', he: 'ריקוד התרנגולת', dance: true, dur: 0, bpm: 126, shot: 1.3 },
  { id: 'disco', he: 'דיסקו', dance: true, dur: 0, bpm: 108, shot: 0.12 },
  { id: 'twist', he: 'טוויסט', dance: true, dur: 0, bpm: 120, shot: 2.3 },
  { id: 'belly', he: 'ריקוד בטן', dance: true, dur: 0, bpm: 96, shot: 0.3 },
  { id: 'party', he: 'קפיצות מסיבה', dance: true, dur: 0, bpm: 128, shot: 0.22 },
];
export const EMOTE_BY_ID = Object.fromEntries(EMOTES.map((e) => [e.id, e])) as Record<EmoteId, Emote>;

/** Cigarettes a pocket holds (an upgrade can raise it later). */
export const POCKET_CIGS = 10;
/** Joints a pocket holds (found on the promenade). */
export const POCKET_JOINTS = 3;
/** A cigarette or a joint: the smoke detector cares about both. */
export const smoking = (id?: string | null) => id === 'smoke' || id === 'joint';
