// The crew caravan's radio (upgrade 'crew'). Songs are real recordings the user brings (user s5: no synthesized
// placeholders): drop the mp3 into public/assets/audio/radio/ and add a line here. Empty = the radio says so.
export interface Song { file: string; he: string; secs: number /* length, so every client knows when the next one starts */ }
export const SONGS: Song[] = [];
