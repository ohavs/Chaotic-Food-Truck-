// The crew caravan's radio (upgrade 'crew'). Songs are real recordings (user s5: no synthesized placeholders), now
// tracks from Goonstation's radio station (CC BY-NC-SA 3.0, CREDITS.md); the user can add their own: drop the mp3
// into public/assets/audio/radio/ and add a line here (secs = its length) AND put it on a station below (a test checks).
// Stations (user s34): like a real radio each one is always on air, so tuning in lands in the middle of a song; where
// a station is now is a pure function of the shared clock (onAir), the same on every computer. S.radio = on + which.
export interface Song { file: string; he: string; secs: number /* length, so every client knows when the next one starts */ }
export const SONGS: Song[] = [
  { file: 'beaches.mp3', he: 'חופים', secs: 267.5 },
  { file: 'funkadelic.mp3', he: 'פאנקדליק', secs: 159.1 },
  { file: 'groovy.mp3', he: 'גרובי', secs: 146.1 },
  { file: 'lunch.mp3', he: 'הפסקת צהריים', secs: 125.9 },
  { file: 'upbeat-1.mp3', he: 'אנרגיה', secs: 178.4 },
  { file: 'after-party.mp3', he: 'אפטר פארטי', secs: 177.1 },
  { file: 'key-lime.mp3', he: 'פאי ליים', secs: 134.7 },
  { file: 'disco-poo.mp3', he: 'דיסקו קקי', secs: 71.7 },
  { file: 'upbeat-2.mp3', he: 'עוד אנרגיה', secs: 203.0 },
  { file: 'fart-elise.mp3', he: 'לאליזה בנפיחות', secs: 169.1 },
  { file: 'chill-1.mp3', he: "צ'יל", secs: 105.5 },
  { file: 'riverdancer.mp3', he: 'ריקוד הנהר', secs: 111.7 },
];

export interface Station { id: string; he: string; tag: string; fm: string; color: string; off: number; songs: string[] /* SONGS files, in order */ }
export const STATIONS: Station[] = [
  { id: 'beach', he: 'גלי החוף', tag: "צ'יל של שקיעה", fm: '88.5', color: '#2bc4d0', off: 0, songs: ['beaches.mp3', 'chill-1.mp3', 'key-lime.mp3', 'lunch.mp3'] },
  { id: 'funk', he: 'פאנק בפיתה', tag: 'גרוב לטיגון', fm: '91.3', color: '#ff8a3d', off: 77, songs: ['funkadelic.mp3', 'groovy.mp3', 'after-party.mp3'] },
  { id: 'turbo', he: 'רדיו טורבו', tag: 'לשעות העומס', fm: '99.0', color: '#ff4d6d', off: 143, songs: ['upbeat-1.mp3', 'upbeat-2.mp3', 'riverdancer.mp3'] },
  { id: 'fart', he: 'רדיו נפיחה', tag: 'מוזיקה עם ריח', fm: '104.2', color: '#9b6bff', off: 31, songs: ['disco-poo.mp3', 'fart-elise.mp3'] },
];
/** This device's own songs (sound board → "שירים לרדיו") as one more station at the end of the dial, only here. */
export const MY_STATION: Station = { id: 'mine', he: 'התחנה שלי', tag: 'השירים שלך, רק במחשב הזה', fm: '107.7', color: '#ffd23f', off: 0, songs: [] };

const BY_FILE = new Map(SONGS.map((s) => [s.file, s]));
/** What a station plays at shared clock time t: the song, how far into it, which song of the list (k) and lap. */
export function onAir(st: Station, t: number): { song: Song; next: Song; from: number; k: number; lap: number } | null {
  const list = st.songs.map((f) => BY_FILE.get(f)).filter((s): s is Song => !!s);
  const tot = list.reduce((a, s) => a + s.secs, 0);
  if (!tot) return null;
  const x0 = Math.max(0, t + st.off), lap = Math.floor(x0 / tot);
  let x = x0 - lap * tot;
  for (let k = 0; k < list.length; k++) {
    if (x < list[k].secs) return { song: list[k], next: list[(k + 1) % list.length], from: x, k, lap };
    x -= list[k].secs;
  }
  return { song: list[0], next: list[1 % list.length], from: 0, k: 0, lap: lap + 1 };
}
