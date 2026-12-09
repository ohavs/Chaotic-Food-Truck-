// Sound effects: real recordings only (CREDITS.md), played through Web Audio. A sound with a world position is
// quieter with distance and panned left / right from the camera; the audio starts on the first click / key (the
// browser's autoplay rule). Files: public/assets/audio/<name>.mp3.
import * as THREE from 'three';
import { SFX_NAMES as NAMES, LOOPS, LOOP_PAD, type SfxName } from '../data/sounds';
import { SLOTS_IN } from '../data/slots';
import { MAX_LOOP_SECS, MAX_SECS, hasOwnSounds, listSounds, prepBuffer } from './soundStore';
export type { SfxName };
interface Hum { src: AudioBufferSourceNode; g: GainNode; pan: StereoPannerNode | null; seen: number }

class Sfx {
  private ctx: AudioContext | null = null;
  private out: GainNode | null = null;
  private bufs = new Map<SfxName, AudioBuffer | null>();
  /** Sounds the user replaced / slots they filled on the sound board (this device only): looked up once, only if
   *  there are any. */
  private mine: Promise<Map<string, { blob: Blob; gain: number }>> | null = null;
  private mineNow: Map<string, { blob: Blob; gain: number }> | null = null;
  private own = new Set<SfxName>();
  /** Slot recordings (data/slots.ts: spoken lines, the hand dryer), loaded the first time they're needed; the last
   *  few stay decoded. */
  private slotBufs = new Map<string, Promise<AudioBuffer | null>>();
  private cam: THREE.Camera | null = null;
  /** The player's volume (pause menu), 0..1, kept on the device. */
  volume = Math.min(1, Math.max(0, +(localStorage.getItem('cft-vol') ?? 0.8)));
  setVolume(v: number) {
    this.volume = v; localStorage.setItem('cft-vol', String(v));
    if (this.out && this.ctx) this.out.gain.setTargetAtTime(v, this.ctx.currentTime, 0.03);
  }

  constructor() {
    const start = () => { this.unlock(); };
    window.addEventListener('pointerdown', start, { capture: true });
    window.addEventListener('keydown', start, { capture: true });
    document.addEventListener('visibilitychange', () => { // a hidden tab goes quiet (the loops would hang on otherwise)
      if (!this.ctx) return;
      if (document.hidden) void this.ctx.suspend(); else void this.ctx.resume();
    });
  }
  private unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.out = this.ctx.createGain(); this.out.gain.value = this.volume; this.out.connect(this.ctx.destination);
      if (hasOwnSounds()) {
        this.mine = listSounds().then((l) => new Map(l.filter((o) => o.kind === 'replace' || (o.kind === 'slot' && !o.key.startsWith('song_'))).map((o) => [o.key, o] as const))).catch(() => new Map());
        void this.mine.then((m) => { this.mineNow = m; });
      }
      for (const n of NAMES) void this.load(n);
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
  }
  private async load(n: SfxName) {
    if (this.bufs.has(n) || !this.ctx) return;
    this.bufs.set(n, null);
    const o = this.mine && (await this.mine).get(n);
    if (o) try { // the user's own take instead (trimmed, loudness matched); a file that won't decode = the game's own
      this.bufs.set(n, await prepBuffer(this.ctx, await o.blob.arrayBuffer(), o.gain, LOOPS[n] !== undefined ? MAX_LOOP_SECS : MAX_SECS));
      this.own.add(n);
      return;
    } catch { /* fall through */ }
    try {
      const r = await fetch(`./assets/audio/${n}.mp3`);
      if (!r.ok) return;
      this.bufs.set(n, await this.ctx.decodeAudioData(await r.arrayBuffer()));
    } catch { /* no sound then */ }
  }
  private hums = new Map<string, Hum>();
  private frame = 0;
  /** How loud a sound at `at` is from the camera (0..1) and where it sits left / right. */
  private place(at: THREE.Vector3 | null | undefined) {
    if (!at || !this.cam) return { k: 1, pan: 0 };
    const cp = this.cam.getWorldPosition(new THREE.Vector3()), d = cp.distanceTo(at);
    const right = new THREE.Vector3(1, 0, 0).applyQuaternion(this.cam.getWorldQuaternion(new THREE.Quaternion()));
    return { k: 1 / Math.pow(1 + d / 7, 1.3), pan: THREE.MathUtils.clamp(at.clone().sub(cp).normalize().dot(right) * Math.min(1, d / 3), -0.85, 0.85) };
  }
  /** Keeps the looping sound `key` (recording `n`) playing this frame at `vol` (0 = fade out), from `at` if given.
   *  Call every frame while it should sound; `tick()` fades out the ones nobody asked for. */
  hum(key: string, n: SfxName, vol: number, at?: THREE.Vector3 | null) {
    const ctx = this.ctx, buf = this.bufs.get(n), L = LOOPS[n];
    if (!ctx || !buf || !this.out || ctx.state !== 'running' || L === undefined) return;
    let h = this.hums.get(key);
    if (!h) {
      if (vol < 0.01) return;
      const src = ctx.createBufferSource();
      const own = this.own.has(n), a = own ? 0 : LOOP_PAD, len = own ? buf.duration : L; // the user's loop: the whole file
      src.buffer = buf; src.loop = true; src.loopStart = a; src.loopEnd = a + len;
      const g = ctx.createGain(); g.gain.value = 0;
      const pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
      if (pan) { src.connect(pan); pan.connect(g); } else src.connect(g);
      g.connect(this.out);
      src.start(ctx.currentTime, a + Math.random() * len); // somewhere inside, so two loops never line up
      h = { src, g, pan, seen: 0 };
      this.hums.set(key, h);
    }
    const pl = this.place(at);
    h.seen = this.frame;
    h.g.gain.setTargetAtTime(vol * pl.k, ctx.currentTime, 0.12);
    if (h.pan) h.pan.pan.setTargetAtTime(pl.pan, ctx.currentTime, 0.05);
  }
  /** Once a frame, after the hum() calls: fades out and ends the loops that weren't asked for. */
  tick() {
    const ctx = this.ctx;
    if (!ctx) return;
    for (const [key, h] of this.hums) {
      if (h.seen === this.frame) continue;
      h.g.gain.setTargetAtTime(0, ctx.currentTime, 0.15);
      if (this.frame - h.seen > 90) { try { h.src.stop(); } catch { /* already */ } h.src.disconnect(); h.g.disconnect(); this.hums.delete(key); }
    }
    this.frame++;
  }
  /** The ears: the game's camera. */
  listen(cam: THREE.Camera) { this.cam = cam; }
  /** Plays `n` (at a world point: distance + panning), a little random pitch so repeats don't sound copied. */
  play(n: SfxName, at?: THREE.Vector3 | null, vol = 1, delay = 0, rate = 1) {
    this.out1(this.bufs.get(n), at, vol, delay, rate * (0.94 + Math.random() * 0.12));
  }
  /** Is there a recording for slot `key` (the user's on this device, or one Claude put in)? */
  hasSlot(key: string) { return !!this.mineNow?.has(key) || SLOTS_IN.includes(key); }
  /** Plays slot `key` (a spoken line, the hand dryer…) as is (no pitch change); false = no recording for it. The first
   *  time it's loaded, then played if that took under a second. */
  slot(key: string, at?: THREE.Vector3 | null, vol = 1, delay = 0): boolean {
    const ctx = this.ctx;
    if (!ctx || !this.hasSlot(key)) return false;
    let p = this.slotBufs.get(key);
    if (!p) {
      const o = this.mineNow?.get(key);
      p = (o ? o.blob.arrayBuffer().then((b) => prepBuffer(ctx, b, o.gain, MAX_SECS))
        : fetch(`./assets/audio/slots/${key}.mp3`).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(key)))).then((b) => ctx.decodeAudioData(b))).catch(() => null);
      if (this.slotBufs.size >= 24) this.slotBufs.delete(this.slotBufs.keys().next().value!);
    } else this.slotBufs.delete(key); // most recent last
    this.slotBufs.set(key, p);
    const t0 = performance.now(), pos = at?.clone();
    void p.then((buf) => { if (performance.now() - t0 < 1000) this.out1(buf, pos, vol, delay, 1); });
    return true;
  }
  private out1(buf: AudioBuffer | null | undefined, at: THREE.Vector3 | null | undefined, vol: number, delay: number, rate: number) {
    const ctx = this.ctx;
    if (!ctx || !buf || !this.out || ctx.state !== 'running') return;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = rate;
    const g = ctx.createGain();
    let chain: AudioNode = src;
    if (at && this.cam) {
      const cp = this.cam.getWorldPosition(new THREE.Vector3()), d = cp.distanceTo(at);
      vol *= 1 / Math.pow(1 + d / 7, 1.3);
      if (ctx.createStereoPanner) {
        const right = new THREE.Vector3(1, 0, 0).applyQuaternion(this.cam.getWorldQuaternion(new THREE.Quaternion()));
        const p = ctx.createStereoPanner();
        p.pan.value = THREE.MathUtils.clamp(at.clone().sub(cp).normalize().dot(right) * Math.min(1, d / 3), -0.85, 0.85);
        src.connect(p); chain = p;
      }
    }
    if (vol < 0.01) return;
    g.gain.value = vol;
    chain.connect(g); g.connect(this.out);
    src.start(ctx.currentTime + delay);
  }
}

export const sfx = new Sfx();
/** One of several takes, at random (so repeats don't sound copied). */
export const pick = <T,>(a: readonly T[]): T => a[Math.floor(Math.random() * a.length)];
