// Sounds the user dropped in or recorded on the sound board (sounds.html), kept on this device (IndexedDB) until Claude
// puts them into the game for everyone. 'replace' = plays instead of a game sound right away, on this device only;
// 'slot' = fills an empty slot (data/slots.ts: a spoken line, a missing effect, a radio song), also right away here;
// 'new' / 'song' = waiting for Claude to wire them in. The game opens the store only when the board set the flag, so
// for everybody else it costs nothing. Entries listed in SOUNDS_IN (data/sounds.ts) are already in the game.
import { SOUNDS_IN } from '../data/sounds';

export type MineKind = 'replace' | 'slot' | 'new' | 'song';
export interface SoundOverride {
  key: string; // replace: the game sound's name (fart3); slot: its key (v_shout_3, dryer, song_2); new / song: 'new:<time>'
  kind: MineKind;
  name: string; // replace: the same name; slot: the line / effect / song name; new / song: the user's Hebrew name for it
  where?: string; // new: where it should play (the user's words)
  blob: Blob; // the file as dropped / recorded
  file: string; // its file name
  gain: number; // loudness match (applied after trimming)
  at: number; // when it was added (ms)
  secs?: number; // a song's length
}

const DB = 'cft-sounds', ST = 'files', FLAG = 'cft-snd';
const DONE = new Set(SOUNDS_IN);
/** Already in the game for everyone (Claude listed its id). */
export const applied = (o: SoundOverride) => DONE.has(soundId(o));
/** The id that goes into the zip's list.json (and, once it's in the game, into SOUNDS_IN). */
export const soundId = (o: SoundOverride) => `${o.key}@${o.at}`;

function open(): Promise<IDBDatabase> {
  return new Promise((res, rej) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => { if (!r.result.objectStoreNames.contains(ST)) r.result.createObjectStore(ST, { keyPath: 'key' }); };
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}
function tx<T>(mode: IDBTransactionMode, run: (s: IDBObjectStore) => IDBRequest<T> | void): Promise<T | undefined> {
  return open().then((db) => new Promise<T | undefined>((res, rej) => {
    const t = db.transaction(ST, mode), req = run(t.objectStore(ST));
    t.oncomplete = () => { db.close(); res(req ? req.result : undefined); };
    t.onerror = () => { db.close(); rej(t.error); };
  }));
}
/** Every sound on this device; with `fresh`, the ones already in the game are left out. */
export async function listSounds(fresh = true): Promise<SoundOverride[]> {
  const all = ((await tx<SoundOverride[]>('readonly', (s) => s.getAll() as IDBRequest<SoundOverride[]>)) ?? []);
  return all.filter((o) => o && o.blob && (!fresh || !applied(o))).sort((a, b) => a.at - b.at);
}
export async function putSound(o: SoundOverride) { await tx('readwrite', (s) => { s.put(o); }); await setFlag(); }
export async function delSound(key: string) { await tx('readwrite', (s) => { s.delete(key); }); await setFlag(); }
/** Deletes the ones Claude already put into the game; returns how many. */
export async function dropApplied(): Promise<number> {
  const old = (await listSounds(false)).filter(applied);
  for (const o of old) await tx('readwrite', (s) => { s.delete(o.key); });
  if (old.length) await setFlag();
  return old.length;
}
async function setFlag() {
  const n = (await listSounds()).filter((o) => o.kind === 'replace' || o.kind === 'slot').length;
  if (n) localStorage.setItem(FLAG, String(n)); else localStorage.removeItem(FLAG);
}
/** The game's check: this device has sounds the game should use (replacements / filled slots). */
export const hasOwnSounds = () => +(localStorage.getItem(FLAG) ?? 0) > 0;
/** The user's own radio songs on this device (slots song_1…), in order, as playable URLs. */
export interface OwnSong { url: string; name: string; secs: number }
export async function ownSongs(): Promise<OwnSong[]> {
  const l = (await listSounds()).filter((o) => o.kind === 'slot' && /^song_\d+$/.test(o.key));
  return l.sort((a, b) => +a.key.slice(5) - +b.key.slice(5)).map((o) => ({ url: URL.createObjectURL(o.blob), name: o.name, secs: o.secs ?? 0 }));
}

/** Longest a replaced one-shot plays in the game (s); loops can be longer. */
export const MAX_SECS = 12, MAX_LOOP_SECS = 60;
/** Typical loudness of the game's sounds (RMS), for new ones with nothing to compare to. */
const TARGET_RMS = 0.1;

/** Where the sound really is: past the silence at both ends (samples). */
function span(b: AudioBuffer) {
  let peak = 0;
  const chs = Array.from({ length: b.numberOfChannels }, (_, i) => b.getChannelData(i));
  for (const d of chs) for (let i = 0; i < d.length; i++) { const v = Math.abs(d[i]); if (v > peak) peak = v; }
  const thr = Math.max(0.002, peak * 0.03), loud = (i: number) => chs.some((d) => Math.abs(d[i]) > thr);
  let a = 0, z = b.length - 1;
  while (a < z && !loud(a)) a++;
  while (z > a && !loud(z)) z--;
  return { a: Math.max(0, a - Math.round(b.sampleRate * 0.005)), z: Math.min(b.length, z + Math.round(b.sampleRate * 0.04)), peak };
}
/** Loudness of the sounding part: RMS (all channels) and peak. */
export function loudness(b: AudioBuffer) {
  const { a, z, peak } = span(b);
  let sum = 0, n = 0;
  for (let c = 0; c < b.numberOfChannels; c++) { const d = b.getChannelData(c); for (let i = a; i < z; i++) { sum += d[i] * d[i]; n++; } }
  return { rms: n ? Math.sqrt(sum / n) : 0, peak };
}
/** The gain that makes `mine` about as loud as `orig` (or as the game's usual loudness), never clipping. */
export function matchGain(mine: AudioBuffer, orig?: AudioBuffer | null) {
  const m = loudness(mine), want = orig ? loudness(orig).rms : TARGET_RMS;
  if (!m.rms || !m.peak) return 1;
  return Math.min(Math.max(want / m.rms, 0.2), 5, 0.98 / m.peak);
}
/** Ready to play: decoded, silence cut off both ends, gain applied, at most `max` seconds (short fade at a cut). */
export async function prepBuffer(ctx: BaseAudioContext, data: ArrayBuffer, gain: number, max = MAX_SECS): Promise<AudioBuffer> {
  const b = await ctx.decodeAudioData(data);
  const { a, z } = span(b), len = Math.max(1, Math.min(z - a, Math.round(max * b.sampleRate)));
  const out = ctx.createBuffer(b.numberOfChannels, len, b.sampleRate), fade = z - a > len ? Math.round(b.sampleRate * 0.2) : 0;
  for (let c = 0; c < b.numberOfChannels; c++) {
    const src = b.getChannelData(c), dst = out.getChannelData(c);
    for (let i = 0; i < len; i++) {
      const f = fade && i > len - fade ? (len - i) / fade : 1;
      dst[i] = Math.max(-1, Math.min(1, src[a + i] * gain * f));
    }
  }
  return out;
}
