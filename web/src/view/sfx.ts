// Sound effects: real recordings only (CREDITS.md), played through Web Audio. A sound with a world position is
// quieter with distance and panned left / right from the camera; the audio starts on the first click / key (the
// browser's autoplay rule). Files: public/assets/audio/<name>.mp3.
import * as THREE from 'three';

const NAMES = ['rifle', 'bolt', 'pistol', 'shotgun', 'uzi', 'click', 'fart', 'rumble', 'flush', 'faucet', 'door', 'slap', 'slap2', 'slap3',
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
export type SfxName = typeof NAMES[number];
/** Looping recordings: the file holds a seamless body of LOOPS[n] seconds with LOOP_PAD seconds of wrap-around on
 *  both sides (so the MP3's encoder delay never lands inside the loop). */
const LOOPS: Partial<Record<SfxName, number>> = { grill: 3.2, fryer: 8.0292, sea: 19.5388, fire: 12.0, crowd: 24.0 };
const LOOP_PAD = 0.3;
interface Hum { src: AudioBufferSourceNode; g: GainNode; pan: StereoPannerNode | null; seen: number }

class Sfx {
  private ctx: AudioContext | null = null;
  private out: GainNode | null = null;
  private bufs = new Map<SfxName, AudioBuffer | null>();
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
      for (const n of NAMES) void this.load(n);
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
  }
  private async load(n: SfxName) {
    if (this.bufs.has(n) || !this.ctx) return;
    this.bufs.set(n, null);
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
      src.buffer = buf; src.loop = true; src.loopStart = LOOP_PAD; src.loopEnd = LOOP_PAD + L;
      const g = ctx.createGain(); g.gain.value = 0;
      const pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
      if (pan) { src.connect(pan); pan.connect(g); } else src.connect(g);
      g.connect(this.out);
      src.start(ctx.currentTime, LOOP_PAD + Math.random() * L); // somewhere inside, so two loops never line up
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
    const ctx = this.ctx, buf = this.bufs.get(n);
    if (!ctx || !buf || !this.out || ctx.state !== 'running') return;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = rate * (0.94 + Math.random() * 0.12);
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
