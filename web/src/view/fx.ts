// Small particle effects: steam / smoke puffs, grill fire, extinguisher spray. Pooled sprites.
import * as THREE from 'three';

const soft = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d')!, gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.5, 'rgba(255,255,255,.5)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
})();

interface P { s: THREE.Sprite; v: THREE.Vector3; life: number; max: number; grow: number; size: number; alive: boolean }

export class Fx {
  private pool: P[] = [];
  private fireT = 0;
  constructor(private scene: THREE.Scene) {}
  private spawn(pos: THREE.Vector3, color: string, size: number, life: number, v: THREE.Vector3, additive = false, grow = 1.6) {
    let p = this.pool.find((q) => !q.alive);
    if (!p) {
      if (this.pool.length > 260) return;
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: soft, transparent: true, depthWrite: false }));
      this.scene.add(s);
      p = { s, v: new THREE.Vector3(), life: 0, max: 1, grow: 1, size: 1, alive: false };
      this.pool.push(p);
    }
    const m = p.s.material as THREE.SpriteMaterial;
    m.color.set(color);
    m.blending = additive ? THREE.AdditiveBlending : THREE.NormalBlending;
    p.s.position.copy(pos);
    p.v.copy(v); p.life = 0; p.max = life; p.size = size; p.grow = grow; p.alive = true;
    p.s.visible = true;
  }
  puff(pos: THREE.Vector3, color: string, n = 3, size = 0.25) {
    for (let i = 0; i < n; i++) {
      const v = new THREE.Vector3((Math.random() - 0.5) * 0.3, 0.4 + Math.random() * 0.4, (Math.random() - 0.5) * 0.3);
      this.spawn(pos.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.1, 0.05, (Math.random() - 0.5) * 0.1)), color, size * (0.6 + Math.random() * 0.6), 0.9 + Math.random() * 0.5, v);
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
  /** The sprinkler's jet: fast droplets from → to, a splash where it hits. */
  jet(from: THREE.Vector3, to: THREE.Vector3, dt: number) {
    const d = to.clone().sub(from), L = d.length(), v = d.normalize().multiplyScalar(9);
    for (let i = 0; i < Math.ceil(dt * 120); i++) {
      const j = new THREE.Vector3((Math.random() - 0.5) * 0.5, (Math.random() - 0.5) * 0.5, (Math.random() - 0.5) * 0.5);
      this.spawn(from.clone(), '#8fd2ff', 0.08 + Math.random() * 0.06, L / 9, v.clone().add(j), false, 1.2);
    }
    for (let i = 0; i < Math.ceil(dt * 70); i++) {
      const a = Math.random() * Math.PI * 2, s = 1 + Math.random() * 2;
      this.spawn(to.clone(), '#e6f6ff', 0.08 + Math.random() * 0.08, 0.35 + Math.random() * 0.2, new THREE.Vector3(Math.cos(a) * s, 0.5 + Math.random() * 1.5, Math.sin(a) * s), false, 1.5);
    }
  }
  /** A soaked chef drips. */
  drip(at: THREE.Vector3, dt: number) {
    if (Math.random() > dt * 14) return;
    const p = at.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.45, 0.4 + Math.random() * 1.1, (Math.random() - 0.5) * 0.45));
    this.spawn(p, '#8fd0ff', 0.035, 0.45, new THREE.Vector3(0, -2.6, 0), false, 0.1);
  }
  update(dt: number) {
    for (const p of this.pool) {
      if (!p.alive) continue;
      p.life += dt;
      if (p.life >= p.max) { p.alive = false; p.s.visible = false; continue; }
      const k = p.life / p.max;
      p.s.position.addScaledVector(p.v, dt);
      const sc = p.size * (1 + k * p.grow);
      p.s.scale.set(sc, sc, sc);
      (p.s.material as THREE.SpriteMaterial).opacity = (1 - k) * 0.75;
    }
  }
}
