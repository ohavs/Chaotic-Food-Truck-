// A chef built from a Look (data/looks.ts): head / top / legs / feet skinned meshes taken from different Quaternius
// modular outfits and bound to one skeleton, re-coloured (skin, hair, clothes), with goofy height / head size.
// Same API as Character (chars.ts) so game.ts drives both the same way. The modular pack has no carry clip, so the
// arms are posed procedurally (aimed forward from the shoulders) while holding something.
import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { clone as skClone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { HAIRS, SKINS, TINTS, lookFiles, type Look, type Part } from '../data/looks';
import type { Clip } from './chars';

const files = new Map<string, Promise<GLTF>>();
const ready = new Map<string, GLTF>();
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
function file(name: string) {
  let p = files.get(name);
  if (!p) {
    p = loader.loadAsync(`./assets/chars/modular/${name}.glb`).then((g) => { ready.set(name, g); return g; });
    p.catch(() => files.delete(name));
    files.set(name, p);
  }
  return p;
}
/** Loads every file a look needs (cached). */
export const loadLook = (l: Look) => Promise.all(lookFiles(l).map(file)).then(() => {});
export const lookReady = (l: Look) => lookFiles(l).every((f) => ready.has(f));

/** Our clip names → the modular pack's. */
const CLIP: Record<Clip, string> = {
  Idle: 'Idle', Walk: 'Walk', Run: 'Run', Jump: 'Run', PickUp: 'Interact', Victory: 'Wave', Defeat: 'Death', Punch: 'Punch_Right',
  SitDown: 'Idle', RecieveHit: 'HitRecieve', Roll: 'Roll',
};
const ONCE = new Set(['Interact', 'Wave', 'Death', 'Punch_Right', 'HitRecieve', 'Roll', 'Kick_Left']);
const BASE_H = 1.72;

const PART_RE: Record<Part, RegExp> = { head: /_Head$/, top: /_Body$/, legs: /_(Legs|Pants)$/, feet: /_Feet$/ };
const isSkin = (n: string) => n === 'Skin' || n === 'Skin_Darker';
const isHair = (n: string) => n.startsWith('Hair') || n === 'Eyebrows' || n === 'Moustache';
const isFixed = (n: string) => n === 'Eye' || n === 'Eyes' || n === 'Visor';

/** The part's node: a skinned mesh, or a group of them (one per material) as GLTFLoader builds multi-material meshes. */
function partNode(g: GLTF, part: Part): THREE.Object3D | null {
  let found: THREE.Object3D | null = null;
  g.scene.traverse((o) => { if (!found && !(o as THREE.Bone).isBone && PART_RE[part].test(o.name)) found = o; });
  return found;
}
const meshesOf = (o: THREE.Object3D) => { const r: THREE.SkinnedMesh[] = []; o.traverse((x) => { if ((x as THREE.SkinnedMesh).isSkinnedMesh) r.push(x as THREE.SkinnedMesh); }); return r; };
const partOf = (o: THREE.Object3D): Part | null => {
  for (let x: THREE.Object3D | null = o; x; x = x.parent) for (const p of Object.keys(PART_RE) as Part[]) if (PART_RE[p].test(x.name)) return p;
  return null;
};

export class Avatar {
  root = new THREE.Group();
  body: THREE.Object3D;
  mixer: THREE.AnimationMixer;
  hand = new THREE.Group();
  head: THREE.Object3D | null = null;
  private bones = new Map<string, THREE.Bone>();
  private actions = new Map<string, THREE.AnimationAction>();
  private current: THREE.AnimationAction | null = null;
  private currentKey = '';
  private carry = 0; // 0..1 blend of the carry pose
  private carrying = false;
  private clips: THREE.AnimationClip[];

  constructor(public look: Look) {
    const base = ready.get(look.top)!;
    const body = (this.body = skClone(base.scene));
    // keep only the top's body mesh from the base file (drop its head / legs / feet / props)
    const drop: THREE.Object3D[] = [];
    body.traverse((o) => {
      if ((o as THREE.Bone).isBone) this.bones.set(o.name, o as THREE.Bone);
      if ((o as THREE.Mesh).isMesh && partOf(o) !== 'top') drop.push(o);
    });
    for (const o of drop) o.removeFromParent();
    const armature = body.getObjectByName('CharacterArmature') ?? body;
    // the other parts: cloned from their files and re-bound to this skeleton by bone name
    for (const part of ['head', 'legs', 'feet'] as Part[]) {
      const src = partNode(ready.get(look[part])!, part);
      if (!src) continue;
      const copy = src.clone(true), srcM = meshesOf(src), dstM = meshesOf(copy);
      dstM.forEach((m, i) => {
        const sk = srcM[i].skeleton;
        const bones = sk.bones.map((b) => this.bones.get(b.name) ?? this.bones.get('Root')!);
        m.bind(new THREE.Skeleton(bones, sk.boneInverses.map((x) => x.clone())), srcM[i].bindMatrix.clone());
      });
      armature.add(copy);
    }
    this.head = this.bones.get('Head') ?? null;
    // materials: own copies, recoloured
    const skin = new THREE.Color(SKINS[look.skin] ?? SKINS[0]), hair = new THREE.Color(HAIRS[look.hair] ?? HAIRS[0]);
    const all = meshesOf(body), main = new Map<Part, string>();
    for (const part of ['top', 'legs', 'feet'] as Part[]) main.set(part, mainMaterial(all.filter((m) => partOf(m) === part)));
    for (const m of all) {
      m.castShadow = true; m.receiveShadow = false; m.frustumCulled = false;
      const part = partOf(m) ?? 'top';
      const tintI = part === 'head' ? -1 : look.tint[part];
      const pick = (src: THREE.Material) => {
        const c = (src as THREE.MeshStandardMaterial).clone();
        c.roughness = 0.72; c.metalness = /Metal|Gold/.test(src.name) ? 0.35 : 0;
        if (src.name === 'Skin') c.color.copy(skin);
        else if (src.name === 'Skin_Darker') c.color.copy(skin).multiplyScalar(0.82);
        else if (isHair(src.name)) c.color.copy(hair);
        else if (tintI >= 0 && src.name === main.get(part)) c.color.set(TINTS[tintI]);
        return c;
      };
      m.material = Array.isArray(m.material) ? m.material.map(pick) : pick(m.material);
    }
    // proportions: height scales everything, head size only the head bone (clips carry no scale tracks)
    const box = new THREE.Box3().setFromObject(body), s = new THREE.Vector3();
    box.getSize(s);
    const k = (BASE_H * look.height) / Math.max(0.1, s.y);
    body.scale.setScalar(k);
    body.position.y = -box.min.y * k;
    if (this.head) this.head.scale.setScalar(look.headSize);
    this.root.add(body);
    this.mixer = new THREE.AnimationMixer(body);
    this.clips = ready.get(`anims_${look.body}`)?.animations ?? [];
    this.hand.position.set(0, 1.0, 0.34);
    this.root.add(this.hand);
    this.play('Idle');
  }

  private action(name: string) {
    let a = this.actions.get(name);
    if (!a) {
      const c = this.clips.find((x) => x.name === name);
      if (!c) return null;
      a = this.mixer.clipAction(c);
      this.actions.set(name, a);
    }
    return a;
  }

  play(name: Clip, opts: { carry?: boolean; fade?: number; speed?: number; restart?: boolean } = {}) {
    this.carrying = !!opts.carry;
    const clip = CLIP[name] ?? 'Idle', key = clip;
    if (this.currentKey === key && !opts.restart) { if (this.current) this.current.timeScale = opts.speed ?? 1; return; }
    const a = this.action(clip);
    if (!a) return;
    const once = ONCE.has(clip);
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
  get playing() { return (Object.keys(CLIP) as Clip[]).find((c) => CLIP[c] === this.currentKey) ?? 'Idle'; }
  done() { return !this.current || (!this.current.isRunning() && this.current.loop === THREE.LoopOnce); }

  update(dt: number) {
    this.mixer.update(dt);
    this.carry = THREE.MathUtils.clamp(this.carry + (this.carrying ? dt : -dt) / 0.18, 0, 1);
    this.root.updateMatrixWorld(true);
    if (this.carry > 0) this.carryPose(this.carry);
    const wl = this.bones.get('WristL'), wr = this.bones.get('WristR');
    if (wl && wr) {
      const mid = wl.getWorldPosition(new THREE.Vector3()).add(wr.getWorldPosition(new THREE.Vector3())).multiplyScalar(0.5);
      const local = this.root.worldToLocal(mid);
      if (this.carry > 0.5) this.hand.position.set(0, local.y + 0.04, Math.max(0.28, local.z + 0.08));
      else this.hand.position.set(0, 1.0 * this.look.height, 0.34);
    }
  }

  /** Arms forward, elbows a little bent, hands meeting in front of the belly (blended over the clip by w). */
  private carryPose(w: number) {
    const fwd = new THREE.Vector3(0, 0, 1).applyQuaternion(this.root.getWorldQuaternion(new THREE.Quaternion()));
    const up = new THREE.Vector3(0, 1, 0), side = new THREE.Vector3().crossVectors(up, fwd).normalize(); // +side = character's left
    for (const [s, sign] of [['L', 1], ['R', -1]] as const) {
      const ua = this.bones.get(`UpperArm${s}`), la = this.bones.get(`LowerArm${s}`);
      if (!ua || !la) continue;
      aim(ua, fwd.clone().multiplyScalar(0.55).addScaledVector(up, -0.8).addScaledVector(side, sign * 0.12), w);
      aim(la, fwd.clone().multiplyScalar(0.95).addScaledVector(up, 0.1).addScaledVector(side, -sign * 0.26), w);
    }
  }
}

/** Turns a bone so its +Y axis (bones point along +Y) points along `dir` in world space, blended by w. */
function aim(bone: THREE.Bone, dir: THREE.Vector3, w: number) {
  const parentQ = bone.parent!.getWorldQuaternion(new THREE.Quaternion());
  const curQ = bone.getWorldQuaternion(new THREE.Quaternion());
  const cur = new THREE.Vector3(0, 1, 0).applyQuaternion(curQ);
  const delta = new THREE.Quaternion().setFromUnitVectors(cur, dir.normalize());
  const target = delta.multiply(curQ);
  const local = parentQ.invert().multiply(target);
  bone.quaternion.slerp(local, w);
  bone.updateMatrixWorld(true);
}

/** The cloth material covering most of a part (what the colour pick recolours), by triangle count. */
function mainMaterial(meshes: THREE.Mesh[]) {
  const count = new Map<string, number>();
  for (const m of meshes) {
    const mats = Array.isArray(m.material) ? m.material : [m.material], geo = m.geometry;
    const n = (geo.index ?? geo.attributes.position).count;
    if (geo.groups.length && mats.length > 1) for (const g of geo.groups) { const mt = mats[g.materialIndex ?? 0]; count.set(mt.name, (count.get(mt.name) ?? 0) + g.count); }
    else count.set(mats[0].name, (count.get(mats[0].name) ?? 0) + n);
  }
  let best = '', bn = -1;
  for (const [name, n] of count) if (!isSkin(name) && !isHair(name) && !isFixed(name) && n > bn) { best = name; bn = n; }
  return best;
}
