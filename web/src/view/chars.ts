// Characters: Quaternius "Ultimate Animated Character Pack" (CC0). The crew are chefs (their neckerchief takes the
// player's colour); the beach crowd is picked from 20 different people with re-tinted clothes, skin and hair, so no two
// look the same. All share one armature, so one set of clips (anims.glb) drives everybody.
import * as THREE from 'three';
import { clone as skClone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { animClips, person, PEOPLE_CUSTOMERS } from './assets';

export type Clip = 'Idle' | 'Walk' | 'Run' | 'Jump' | 'PickUp' | 'Victory' | 'Defeat' | 'Punch' | 'SitDown' | 'RecieveHit' | 'Roll';
const ONCE = new Set<Clip>(['PickUp', 'Victory', 'Defeat', 'Punch', 'SitDown', 'RecieveHit', 'Roll', 'Jump']);

const HEIGHT = 1.78;
const SKINS = ['#f6d7b8', '#eac096', '#d6a57a', '#b57d52', '#8d5a36', '#5e3a22', '#f1c9a5', '#c68e5e'];
const HAIRS = ['#1d1410', '#3b2414', '#6b4423', '#a7742f', '#d9b25f', '#8a8a8a', '#e8e2d6', '#b8432c'];
const KEEP = new Set(['Face', 'Skin', 'Black', 'Eyes', 'Eye']); // never re-tinted as clothes ("Skin" = skin, exported black)

const ARM = /Shoulder|UpperArm|LowerArm|Fist/;
const clipSets = new Map<string, { full: THREE.AnimationClip; legs: THREE.AnimationClip }>();
let carryArms: THREE.AnimationClip | null = null;
function clips() {
  if (clipSets.size) return;
  for (const c of animClips()) {
    // "legs" = everything but the arms, so the carry pose can own the arms while walking / idling
    clipSets.set(c.name, { full: c, legs: new THREE.AnimationClip(`${c.name}_legs`, c.duration, c.tracks.filter((t) => !ARM.test(t.name))) });
  }
  const wc = animClips().find((c) => c.name === 'Walk_Carry');
  if (wc) carryArms = new THREE.AnimationClip('carry_arms', wc.duration, wc.tracks.filter((t) => ARM.test(t.name)));
}

const rnd = (seed: number, n: number) => (((seed >>> n) & 255) / 255);

export class Character {
  root = new THREE.Group();
  body: THREE.Object3D;
  mixer: THREE.AnimationMixer;
  private actions = new Map<string, THREE.AnimationAction>();
  private current: THREE.AnimationAction | null = null;
  private currentKey = '';
  private arms: THREE.AnimationAction | null = null;
  private carrying = false;
  private fists: THREE.Object3D[] = [];
  hand = new THREE.Group(); // where held items go: between the hands, follows the body
  head: THREE.Object3D | null = null;

  /** chef: player colour for the neckerchief. look: random seed for a customer. */
  constructor(opts: { chef?: { color: number; female?: boolean }; look?: number; scale?: number }) {
    clips();
    const kind = opts.chef ? (opts.chef.female ? 'chef_female' : 'chef_male') : PEOPLE_CUSTOMERS[(opts.look ?? 0) % PEOPLE_CUSTOMERS.length];
    this.body = skClone(person(kind));
    const box = new THREE.Box3().setFromObject(this.body), s = new THREE.Vector3();
    box.getSize(s);
    const k = (HEIGHT * (opts.scale ?? 1)) / s.y;
    this.body.scale.setScalar(k);
    this.body.position.y = -box.min.y * k;
    const seed = opts.look ?? 0;
    const skin = SKINS[Math.floor(rnd(seed, 3) * SKINS.length)], hair = HAIRS[Math.floor(rnd(seed, 11) * HAIRS.length)];
    const mats = new Map<string, THREE.Material>();
    this.body.traverse((o) => {
      const m = o as THREE.SkinnedMesh;
      if (o.name === 'Head') this.head = o;
      if (o.name === 'Fist.L' || o.name === 'Fist.R') this.fists.push(o);
      if (!m.isMesh) return;
      m.castShadow = true; m.receiveShadow = false; m.frustumCulled = false;
      const pick = (src: THREE.Material) => {
        let mm = mats.get(src.name);
        if (mm) return mm;
        const c = (src as THREE.MeshStandardMaterial).clone();
        c.roughness = 0.75; c.metalness = 0;
        const n = src.name;
        if (n === 'Skin') c.color.set(opts.chef ? (opts.chef.female ? '#e9b48a' : '#f1c9a5') : skin);
        else if (n === 'Hair' && !opts.chef) c.color.set(hair);
        else if (opts.chef && n === 'Band') c.color.setHex(opts.chef.color);
        else if (opts.chef && (n === 'Hair' || n === 'Clothes')) c.color.set(n === 'Hair' ? '#fbfbf6' : '#eeebe2'); // hat + jacket: chef white
        else if (!opts.chef && !KEEP.has(n) && n !== 'Hair') {
          // clothes: shift the hue a little per person (keeps the outfit readable, but nobody is a twin)
          const hsl = { h: 0, s: 0, l: 0 };
          c.color.getHSL(hsl);
          const h = (hsl.h + (rnd(seed, 17 + n.length) - 0.5) * 0.5 + 1) % 1;
          const sat = hsl.s < 0.08 ? hsl.s : Math.min(1, hsl.s * (0.8 + rnd(seed, 5) * 0.6));
          c.color.setHSL(h, sat, Math.min(0.85, hsl.l * (0.85 + rnd(seed, 21) * 0.4)));
        }
        mats.set(src.name, c);
        return c;
      };
      m.material = Array.isArray(m.material) ? m.material.map(pick) : pick(m.material);
    });
    this.root.add(this.body);
    this.mixer = new THREE.AnimationMixer(this.body);
    if (carryArms) {
      this.arms = this.mixer.clipAction(carryArms);
      this.arms.setEffectiveWeight(0).play();
    }
    this.hand.position.set(0, 1.0, 0.34);
    this.root.add(this.hand);
    this.play('Idle');
  }

  private action(name: Clip, legs: boolean) {
    const key = `${name}|${legs}`;
    let a = this.actions.get(key);
    if (!a) {
      const set = clipSets.get(name);
      if (!set) return null;
      a = this.mixer.clipAction(legs ? set.legs : set.full);
      this.actions.set(key, a);
    }
    return a;
  }

  /** Plays a clip (cross-faded). carry = arms hold something in front (overrides the clip's arms). */
  play(name: Clip, opts: { carry?: boolean; fade?: number; speed?: number; restart?: boolean } = {}) {
    const carry = !!opts.carry, key = `${name}|${carry}`;
    if (carry !== this.carrying) {
      this.carrying = carry;
      if (this.arms) {
        if (carry) { this.arms.reset(); this.arms.setEffectiveWeight(1); this.arms.play(); this.arms.fadeIn(0.18); }
        else this.arms.fadeOut(0.18);
      }
    }
    if (this.currentKey === key && !opts.restart) { if (this.current) this.current.timeScale = opts.speed ?? 1; return; }
    const a = this.action(name, carry);
    if (!a) return;
    const once = ONCE.has(name);
    a.reset();
    a.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat, Infinity);
    a.clampWhenFinished = once;
    a.timeScale = opts.speed ?? 1;
    a.enabled = true;
    a.setEffectiveWeight(1);
    a.play();
    if (this.current && this.current !== a) a.crossFadeFrom(this.current, opts.fade ?? 0.2, false);
    this.current = a;
    this.currentKey = key;
  }
  get playing() { return this.currentKey.split('|')[0]; }
  done() { return !this.current || (!this.current.isRunning() && this.current.loop === THREE.LoopOnce); }

  update(dt: number) {
    this.mixer.update(dt);
    // the held item sits between the two hands (in root space)
    if (this.fists.length === 2) {
      this.root.updateMatrixWorld(true);
      const a = this.fists[0].getWorldPosition(new THREE.Vector3()), b = this.fists[1].getWorldPosition(new THREE.Vector3());
      const mid = a.add(b).multiplyScalar(0.5);
      const local = this.root.worldToLocal(mid);
      if (this.carrying) this.hand.position.set(0, local.y + 0.02, Math.max(0.28, local.z + 0.06));
      else this.hand.position.set(0, 1.0, 0.34);
    }
  }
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
/** Draws the bubble: an image (rendered food icon) or emoji, with an optional patience ring. */
export function drawBubble(s: THREE.Sprite, emoji: string, ring: number | null, img?: HTMLImageElement | null) {
  const key = `${emoji}|${img?.src.length ?? 0}|${ring === null ? '' : Math.round(ring * 24)}`;
  if (s.userData.key === key) return;
  s.userData.key = key;
  const t = (s.material as THREE.SpriteMaterial).map as THREE.CanvasTexture;
  const c = t.image as HTMLCanvasElement, g = c.getContext('2d')!;
  g.clearRect(0, 0, 128, 128);
  if (!emoji && !img) { t.needsUpdate = true; return; }
  // speech bubble with a little tail
  g.fillStyle = 'rgba(255,255,255,.96)';
  g.beginPath(); g.arc(64, 60, 48, 0, Math.PI * 2); g.fill();
  g.beginPath(); g.moveTo(52, 100); g.lineTo(64, 124); g.lineTo(76, 100); g.fill();
  if (ring !== null) {
    g.lineWidth = 9; g.lineCap = 'round';
    g.beginPath(); g.arc(64, 60, 53, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * ring);
    g.strokeStyle = ring > 0.5 ? '#3bc45a' : ring > 0.25 ? '#f2b705' : '#e5372b';
    g.stroke();
  }
  if (img && img.complete) g.drawImage(img, 22, 18, 84, 84);
  else {
    g.font = '54px "Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(emoji, 64, 64);
  }
  t.needsUpdate = true;
}
