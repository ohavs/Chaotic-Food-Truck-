// Characters: the Quaternius UAL mannequin (CC0) with our own look — tinted body, googly-ish eyes, chef hat + apron
// for the crew, random clothes / hats for the beach crowd. One mixer each, cross-faded clips.
import * as THREE from 'three';
import { clone as skClone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { characterGltf } from './assets';

export type Clip = 'Idle_Loop' | 'Walk_Loop' | 'Jog_Fwd_Loop' | 'Sprint_Loop' | 'Jump_Loop' | 'Counter_Idle_Loop' | 'Counter_Give'
  | 'Counter_Angry' | 'Counter_Show' | 'Interact' | 'PickUp_Table' | 'Idle_Talking_Loop' | 'Idle_LookAround_Loop' | 'Celebration'
  | 'Drink' | 'Sitting_Idle_Loop' | 'Dance_Loop' | 'Idle_Tired_Loop';

const HEIGHT = 1.72;

export class Character {
  root = new THREE.Group();
  body: THREE.Object3D;
  mixer: THREE.AnimationMixer;
  private actions = new Map<string, THREE.AnimationAction>();
  private current: THREE.AnimationAction | null = null;
  private currentName = '';
  hand = new THREE.Group(); // where held items go (in front of the chest, follows the body yaw)
  head: THREE.Object3D | null = null;
  bubble: THREE.Sprite | null = null;

  constructor(opts: { color: number; skin?: number; chef?: boolean; hat?: number; scale?: number }) {
    const g = characterGltf();
    this.body = skClone(g.scene);
    // size: the mannequin is ~1.8 units tall → our height
    const box = new THREE.Box3().setFromObject(this.body), s = new THREE.Vector3();
    box.getSize(s);
    const k = (HEIGHT * (opts.scale ?? 1)) / s.y;
    this.body.scale.setScalar(k);
    this.body.position.y = -box.min.y * k;
    const skin = new THREE.MeshStandardMaterial({ color: opts.skin ?? 0xf1c9a5, roughness: 0.7 });
    const cloth = new THREE.MeshStandardMaterial({ color: opts.color, roughness: 0.75 });
    this.body.traverse((o) => {
      const m = o as THREE.SkinnedMesh;
      if (m.isMesh) {
        m.castShadow = true; m.receiveShadow = false;
        m.frustumCulled = false;
        const pick = (mm: THREE.Material) => (mm.name === 'M_Joints' ? skin : cloth);
        m.material = Array.isArray(m.material) ? m.material.map(pick) : pick(m.material);
      }
      if (o.name === 'Head') this.head = o;
    });
    this.root.add(this.body);
    this.mixer = new THREE.AnimationMixer(this.body);
    for (const clip of g.animations) this.actions.set(clip.name, this.mixer.clipAction(clip));

    // face + hats on the head bone (bone space: the head bone's scale is the body scale)
    if (this.head) {
      const inv = 1 / k;
      const face = new THREE.Group();
      face.scale.setScalar(inv);
      this.head.add(face);
      const eyeW = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.3 }), eyeB = new THREE.MeshStandardMaterial({ color: '#111' });
      for (const sx of [-1, 1]) {
        const e = new THREE.Mesh(new THREE.SphereGeometry(0.035, 12, 8), eyeW);
        e.position.set(sx * 0.045, 0.1, 0.1);
        const p = new THREE.Mesh(new THREE.SphereGeometry(0.018, 8, 6), eyeB);
        p.position.set(0, 0, 0.026); e.add(p);
        face.add(e);
      }
      if (opts.chef) {
        const hatM = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.8 });
        const band = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.09, 16), hatM); band.position.set(0, 0.2, 0.01); face.add(band);
        const puff = new THREE.Mesh(new THREE.SphereGeometry(0.13, 16, 10), hatM); puff.position.set(0, 0.3, 0.01); puff.scale.y = 0.8; face.add(puff);
      } else if (opts.hat !== undefined) {
        const hatM = new THREE.MeshStandardMaterial({ color: opts.hat, roughness: 0.8 });
        const cap = new THREE.Mesh(new THREE.SphereGeometry(0.11, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), hatM); cap.position.set(0, 0.17, 0.0); face.add(cap);
        const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.015, 16), hatM); brim.position.set(0, 0.17, 0.0); face.add(brim);
      }
    }
    this.hand.position.set(0, 1.02, 0.36);
    this.root.add(this.hand);
    this.play('Idle_Loop');
  }

  play(name: Clip, opts: { once?: boolean; fade?: number; speed?: number } = {}) {
    if (this.currentName === name && !opts.once) return;
    const a = this.actions.get(name);
    if (!a) return;
    a.reset();
    a.setLoop(opts.once ? THREE.LoopOnce : THREE.LoopRepeat, Infinity);
    a.clampWhenFinished = !!opts.once;
    a.timeScale = opts.speed ?? 1;
    a.enabled = true;
    a.play();
    if (this.current && this.current !== a) a.crossFadeFrom(this.current, opts.fade ?? 0.2, false);
    this.current = a;
    this.currentName = name;
  }
  get playing() { return this.currentName; }
  done() { return !this.current || (!this.current.isRunning() && this.current.loop === THREE.LoopOnce); }

  update(dt: number) { this.mixer.update(dt); }
}

/** Speech / emote bubble over a head (emoji + optional patience ring), drawn on a small canvas. */
export function bubbleSprite() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: true, transparent: true }));
  s.scale.set(0.55, 0.55, 1);
  s.userData.key = '';
  return s;
}
export function drawBubble(s: THREE.Sprite, emoji: string, ring: number | null) {
  const key = `${emoji}|${ring === null ? '' : Math.round(ring * 24)}`;
  if (s.userData.key === key) return;
  s.userData.key = key;
  const t = (s.material as THREE.SpriteMaterial).map as THREE.CanvasTexture;
  const c = t.image as HTMLCanvasElement, g = c.getContext('2d')!;
  g.clearRect(0, 0, 128, 128);
  if (!emoji) { t.needsUpdate = true; return; }
  g.beginPath(); g.arc(64, 64, 50, 0, Math.PI * 2); g.fillStyle = 'rgba(255,255,255,.95)'; g.fill();
  if (ring !== null) {
    g.lineWidth = 10;
    g.beginPath(); g.arc(64, 64, 55, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * ring);
    g.strokeStyle = ring > 0.5 ? '#3bc45a' : ring > 0.25 ? '#f2b705' : '#e5372b';
    g.stroke();
  }
  g.font = '56px "Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(emoji, 64, 68);
  t.needsUpdate = true;
}
