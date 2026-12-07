// Character helpers shared by chefs and customers (both are view/bean.ts Beans): the clip names and the speech bubble.
import * as THREE from 'three';

export type Clip = 'Idle' | 'Walk' | 'Run' | 'Jump' | 'PickUp' | 'Victory' | 'Defeat' | 'Punch' | 'SitDown' | 'RecieveHit' | 'Flung' | 'Dead' | 'Roll' | 'Finger' | 'Smoke' | 'Dance' | 'Squat' | 'Slap' | 'Slapped'; // Squat: hovering over a toilet (knees up, hands on the knees, straining); Flung: thrown on the back by the sprinkler, then up again; Dead: shot by a customer, falls back and stays down; Finger / Smoke: Bean gestures (middle finger, a cigarette)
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
  const key = `${emoji}|${img?.src.length ?? 0}|${img ? +img.complete : 0}|${ring === null ? "" : Math.round(ring * 24)}`; // redraw once the picture has loaded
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
