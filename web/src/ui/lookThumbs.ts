// Little 3D pictures of a look (a whole chef, the face, the head with hair + hat, the shirt, the legs, the shoes),
// rendered off-screen one at a time and cached as data URLs. The locker shows options as these pictures instead of
// words, and the saved characters as portraits.
import * as THREE from 'three';
import type { Look } from '../data/looks';
import { Bean, preloadWear } from '../view/bean';
import type { Clip } from '../view/chars';
import type { EmoteId, GestureId } from '../data/emotes';

/** A frozen moment of a clip / dance / gesture (the emote wheel's pictures). */
export interface ThumbPose { clip: Clip; t: number; dance?: EmoteId; gesture?: GestureId | null; yaw?: number }

export type ThumbMode = 'face' | 'head' | 'torso' | 'legs' | 'feet' | 'all' | 'pose'; // pose = the whole chef, framed tight
const SIZE = 160;
const YAW: Record<ThumbMode, number> = { face: 0, head: 0.5, torso: 0.15, legs: 0.45, feet: 0.75, all: 0.4, pose: 0.35 };
const PAD: Record<ThumbMode, number> = { face: 1.0, head: 0.96, torso: 1.0, legs: 1.08, feet: 1.1, all: 1.06, pose: 0.86 };

let renderer: THREE.WebGLRenderer | null = null;
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(26, 1, 0.05, 50);
const cache = new Map<string, string>();
const waiting = new Map<string, ((url: string) => void)[]>();
const queue: { key: string; look: Look; mode: ThumbMode; keep: boolean; pose?: ThumbPose }[] = [];
let pumping = false, wearReady: Promise<unknown> | null = null;

function setup() {
  renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(1);
  renderer.setSize(SIZE, SIZE, false);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  scene.add(new THREE.HemisphereLight('#fff7e8', '#6a7690', 1.9));
  const key = new THREE.DirectionalLight('#ffffff', 2.2); key.position.set(1.2, 2.5, 3); scene.add(key);
  const rim = new THREE.DirectionalLight('#9fd0ff', 1.2); rim.position.set(-2, 2, -2.5); scene.add(rim);
}

/** The picture of `look` framed on `mode`: the cached URL now, or later through `cb`. `keep` = goes first and
 *  survives clearQueue (the saved characters' portraits, which don't change with the tab). */
export function thumb(look: Look, mode: ThumbMode, cb: (url: string) => void, keep = false, pose?: ThumbPose): string | undefined {
  const key = `${mode}|${pose ? JSON.stringify(pose) : ''}|${JSON.stringify(look)}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const w = waiting.get(key);
  if (w) {
    w.push(cb);
    const i = keep ? queue.findIndex((q) => q.key === key) : -1;
    if (i >= 0) { const [q] = queue.splice(i, 1); q.keep = true; queue.unshift(q); }
    return undefined;
  }
  waiting.set(key, [cb]);
  if (keep) queue.unshift({ key, look, mode, keep, pose }); else queue.push({ key, look, mode, keep, pose });
  if (!pumping) { pumping = true; requestAnimationFrame(pump); }
  return undefined;
}
/** Drops queued pictures nobody waits for any more (the tab changed). */
export function clearQueue() {
  const kept = queue.filter((q) => q.keep);
  for (const q of queue) if (!q.keep) waiting.delete(q.key);
  queue.length = 0; queue.push(...kept);
}

async function pump() {
  if (!renderer) setup();
  wearReady ??= preloadWear().catch(() => {});
  await wearReady;
  const t0 = performance.now();
  while (queue.length && performance.now() - t0 < 14) {
    const q = queue.shift()!;
    const url = render(q.look, q.mode, q.pose);
    cache.set(q.key, url);
    for (const cb of waiting.get(q.key) ?? []) cb(url);
    waiting.delete(q.key);
  }
  if (cache.size > 600) { const first = cache.keys().next().value; if (first) cache.delete(first); }
  if (queue.length) requestAnimationFrame(pump); else pumping = false;
}

function render(look: Look, mode: ThumbMode, pose?: ThumbPose) {
  const b = new Bean(look);
  b.root.rotation.y = pose?.yaw ?? YAW[mode];
  scene.add(b.root);
  b.update(0);
  if (pose) b.poseAt(pose.clip, pose.t, pose);
  const box = b.partBox(mode === 'pose' ? 'all' : mode), c = box.getCenter(new THREE.Vector3()), sz = box.getSize(new THREE.Vector3());
  const span = Math.max(sz.y, sz.x * 1.05) * PAD[mode];
  const dist = span / 2 / Math.tan(THREE.MathUtils.degToRad(cam.fov / 2));
  cam.position.set(c.x, c.y + span * 0.08, c.z + dist + sz.z / 2);
  cam.lookAt(c);
  renderer!.render(scene, cam);
  const url = renderer!.domElement.toDataURL('image/png');
  scene.remove(b.root);
  b.dispose();
  return url;
}
