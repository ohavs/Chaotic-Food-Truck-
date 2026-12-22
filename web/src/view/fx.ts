// Small particle effects: steam / smoke puffs, grill fire, extinguisher spray. Pooled sprites.
import * as THREE from 'three';

const soft = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d')!, gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.5, 'rgba(255,255,255,.5)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
})();

interface P { s: THREE.Sprite; v: THREE.Vector3; life: number; max: number; grow: number; size: number; alive: boolean; g: number; floor: number; op: number }

export class Fx {
  private pool: P[] = [];
  private fireT = 0;
  /** Particles with gravity stop (and die) at this height: the kitchen floor while the jet runs. */
  floorY = -9;
  constructor(private scene: THREE.Scene) {}
  private spawn(pos: THREE.Vector3, color: string, size: number, life: number, v: THREE.Vector3, additive = false, grow = 1.6, grav = 0, op = 0.75) {
    let p = this.pool.find((q) => !q.alive);
    if (!p) {
      if (this.pool.length > 700) return;
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: soft, transparent: true, depthWrite: false }));
      this.scene.add(s);
      p = { s, v: new THREE.Vector3(), life: 0, max: 1, grow: 1, size: 1, alive: false, g: 0, floor: -9, op: 0.75 };
      this.pool.push(p);
    }
    const m = p.s.material as THREE.SpriteMaterial;
    m.color.set(color);
    m.blending = additive ? THREE.AdditiveBlending : THREE.NormalBlending;
    p.s.position.copy(pos);
    p.v.copy(v); p.life = 0; p.max = life; p.size = size; p.grow = grow; p.alive = true; p.g = grav; p.op = op; p.floor = this.floorY;
    p.s.visible = true;
  }
  puff(pos: THREE.Vector3, color: string, n = 3, size = 0.25, op = 0.75) {
    for (let i = 0; i < n; i++) {
      const v = new THREE.Vector3((Math.random() - 0.5) * 0.3, 0.4 + Math.random() * 0.4, (Math.random() - 0.5) * 0.3);
      this.spawn(pos.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.1, 0.05, (Math.random() - 0.5) * 0.1)), color, size * (0.6 + Math.random() * 0.6), 0.9 + Math.random() * 0.5, v, false, 1.6, 0, op);
    }
  }
  fire(on: boolean, at: THREE.Vector3, dt: number) {
    if (!on) return;
    this.fireT += dt;
    while (this.fireT > 0.02) {
      this.fireT -= 0.02;
      const p = at.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.9, 0.05, (Math.random() - 0.5) * 0.4));
      const c = Math.random() < 0.5 ? '#ff7a1a' : Math.random() < 0.5 ? '#ffcf3a' : '#ff3a1a';
      this.spawn(p, c, 0.25 + Math.random() * 0.25, 0.5 + Math.random() * 0.3, new THREE.Vector3(0, 1.2 + Math.random(), 0), true, 0.4);
      if (Math.random() < 0.3) this.spawn(p.clone().add(new THREE.Vector3(0, 0.5, 0)), '#333333', 0.4, 1.6, new THREE.Vector3((Math.random() - 0.5) * 0.3, 0.8, 0), false, 2.5);
    }
  }
  spray(at: THREE.Vector3, dt: number) {
    for (let i = 0; i < Math.ceil(dt * 60); i++) this.spawn(at.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.6, 0.3 + Math.random() * 0.2, 0.3)), '#f4f8ff', 0.3, 0.6, new THREE.Vector3((Math.random() - 0.5) * 0.6, -0.2, -0.8), false, 2.2);
  }
  /** The sprinkler's jet: pressure droplets from → to (some fall out of the stream), a crown of splash + a cloud of
   *  mist where it hits, and drops raining down from there onto the floor (floor = y of the floor). */
  jet(from: THREE.Vector3, to: THREE.Vector3, dt: number, floor = 0) {
    this.floorY = floor;
    const d = to.clone().sub(from), L = d.length(), dir = d.clone().normalize(), v = dir.clone().multiplyScalar(11);
    const n = (k: number) => Math.ceil(dt * k);
    for (let i = 0; i < n(160); i++) { // the jet itself: fast droplets
      const j = new THREE.Vector3((Math.random() - 0.5) * 0.7, (Math.random() - 0.5) * 0.7, (Math.random() - 0.5) * 0.7);
      this.spawn(from.clone().addScaledVector(dir, Math.random() * 0.2), Math.random() < 0.4 ? '#ffffff' : '#8fd2ff', 0.07 + Math.random() * 0.07, L / 11, v.clone().add(j), false, 1.0, 0, 0.9);
    }
    for (let i = 0; i < n(40); i++) { // drops falling out of the stream
      const at = from.clone().addScaledVector(dir, Math.random() * L);
      this.spawn(at, '#a8dcff', 0.04 + Math.random() * 0.03, 0.9, dir.clone().multiplyScalar(1.5).add(new THREE.Vector3((Math.random() - 0.5) * 0.8, 0, (Math.random() - 0.5) * 0.8)), false, 0.1, 9, 0.9);
    }
    for (let i = 0; i < n(150); i++) { // the splash crown: thrown sideways / back, falls
      const a = Math.random() * Math.PI * 2, sp = 1.5 + Math.random() * 3;
      const side = new THREE.Vector3(Math.cos(a) * sp, 0.6 + Math.random() * 2.4, Math.sin(a) * sp).addScaledVector(dir, -1.2 * Math.random());
      this.spawn(to.clone(), Math.random() < 0.5 ? '#ffffff' : '#9fd6ff', 0.07 + Math.random() * 0.09, 0.6 + Math.random() * 0.4, side, false, 0.3, 9, 0.95);
    }
    for (let i = 0; i < n(26); i++) { // mist around the hit
      const j = new THREE.Vector3((Math.random() - 0.5) * 0.5, (Math.random() - 0.3) * 0.5, (Math.random() - 0.5) * 0.5);
      this.spawn(to.clone().add(j), '#eef9ff', 0.25 + Math.random() * 0.25, 0.7 + Math.random() * 0.5, j.multiplyScalar(1.2), false, 2.2, 0, 0.45);
    }
    // a burst of white spray right out of the nozzle
    for (let i = 0; i < n(30); i++) this.spawn(from.clone(), '#ffffff', 0.08, 0.16, dir.clone().multiplyScalar(4).add(new THREE.Vector3((Math.random() - 0.5) * 2, (Math.random() - 0.5) * 2, (Math.random() - 0.5) * 2)), false, 2.5, 0, 0.6);
  }
  /** A soaked chef drips. */
  drip(at: THREE.Vector3, dt: number) {
    if (Math.random() > dt * 14) return;
    const p = at.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.45, 0.4 + Math.random() * 1.1, (Math.random() - 0.5) * 0.45));
    this.spawn(p, '#8fd0ff', 0.035, 0.45, new THREE.Vector3(0, -2.6, 0), false, 0.1, 0, 0.75);
  }
  update(dt: number) {
    for (const p of this.pool) {
      if (!p.alive) continue;
      p.life += dt;
      if (p.life >= p.max) { p.alive = false; p.s.visible = false; continue; }
      const k = p.life / p.max;
      if (p.g) {
        p.v.y -= p.g * dt;
        if (p.s.position.y + p.v.y * dt < p.floor) { p.life = Math.max(p.life, p.max - 0.08); p.v.multiplyScalar(0.2); p.v.y = 0; } // lands: a quick fade
      }
      p.s.position.addScaledVector(p.v, dt);
      const sc = p.size * (1 + k * p.grow);
      p.s.scale.set(sc, sc, sc);
      (p.s.material as THREE.SpriteMaterial).opacity = (1 - k) * p.op;
    }
  }
}
