// Sound effects: real recordings only (CREDITS.md), played through Web Audio. A sound with a world position is
// quieter with distance and panned left / right from the camera; the audio starts on the first click / key (the
// browser's autoplay rule). Files: public/assets/audio/<name>.mp3.
import * as THREE from 'three';

export type SfxName = 'rifle' | 'bolt' | 'pistol' | 'shotgun' | 'uzi' | 'click' | 'fart' | 'rumble' | 'flush' | 'faucet' | 'door' | 'slap' | 'slap2' | 'slap3';

class Sfx {
  private ctx: AudioContext | null = null;
  private out: GainNode | null = null;
  private bufs = new Map<SfxName, AudioBuffer | null>();
  private cam: THREE.Camera | null = null;
  volume = 0.8;

  constructor() {
    const start = () => { this.unlock(); };
    window.addEventListener('pointerdown', start, { capture: true });
    window.addEventListener('keydown', start, { capture: true });
  }
  private unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.out = this.ctx.createGain(); this.out.gain.value = this.volume; this.out.connect(this.ctx.destination);
      for (const n of ['rifle', 'bolt', 'pistol', 'shotgun', 'uzi', 'click', 'fart', 'rumble', 'flush', 'faucet', 'door', 'slap', 'slap2', 'slap3'] as SfxName[]) void this.load(n);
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
