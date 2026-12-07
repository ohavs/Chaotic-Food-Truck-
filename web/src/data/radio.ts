// The crew caravan's radio (upgrade 'crew'). Songs are real recordings (user s5: no synthesized placeholders), now
// tracks from Goonstation's radio station (CC BY-NC-SA 3.0, CREDITS.md); the user can add their own: drop the mp3
// into public/assets/audio/radio/ and add a line here (secs = its length).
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
