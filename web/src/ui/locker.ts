// The locker: customize your chef. A live 3D preview (own small renderer, drag to turn) + pickers for every part
// (head / top / trousers / shoes from any outfit of the body type, heads from any), colours, height and head size,
// and the "goofy dice". Saves on this device and sends the look to the room.
import * as THREE from 'three';
import { HE, LTR } from '../data/strings';
import {
  ALL_OUTFITS, HAIRS, HEAD, HEIGHT, OUTFITS, SKINS, TINTS, clone, defaultLook, fixFit, outfitName, randomLook, withBody,
  type Look, type Part,
} from '../data/looks';
import { Avatar, loadLook } from '../view/avatar';

const L = HE.locker;
const abs = (p: string) => new URL(p, document.baseURI).href;
const icon = (name: string) => `<i class="ico" style="--i:url(${abs(`./assets/icons/${name}.png`)})"></i>`;

export class LockerPanel {
  el: HTMLElement;
  open = false;
  private look!: Look;
  private slot = 0;
  private onSave: (l: Look) => void = () => {};
  private renderer: THREE.WebGLRenderer | null = null;
  private scene = new THREE.Scene();
  private cam = new THREE.PerspectiveCamera(28, 0.75, 0.1, 50);
  private av: Avatar | null = null;
  private turn = 0.5;
  private drag: number | null = null;
  private raf = 0;
  private buildN = 0;
  private note = '';

  constructor(private onClose: () => void) {
    const el = (this.el = document.createElement('div'));
    el.className = 'overlay';
    el.id = 'locker';
    el.innerHTML = `<div class="lockercard glass">
      <div class="lkSide">
        <header><div><h2>${icon('home')} ${L.heading}</h2><p class="lkSub">${L.sub}</p></div><button class="btn ghost round" data-x>${icon('cross')}</button></header>
        <div class="lkRows"></div>
        <div class="lkNote"></div>
        <div class="lkBtns">
          <button class="btn sun" id="lkDice">🎲 ${L.dice}</button>
          <button class="btn ghost" id="lkReset">${L.reset}</button>
          <span style="flex:1"></span>
          <button class="btn ghost" id="lkCancel">${L.cancel}</button>
          <button class="btn go" id="lkSave">${icon('checkmark')} ${L.save}</button>
        </div>
      </div>
      <div class="lkPrev"><canvas></canvas><div class="lkTurn">${icon('mouse_left')} ${L.turn}</div></div>
      </div>`;
    document.getElementById('ui')!.appendChild(el);
    const q = (s: string) => el.querySelector(s) as HTMLElement;
    q('[data-x]').onclick = () => this.close();
    q('#lkCancel').onclick = () => this.close();
    q('#lkSave').onclick = () => { this.onSave(clone(this.look)); this.close(); };
    q('#lkDice').onclick = () => { this.set(randomLook(), true); };
    q('#lkReset').onclick = () => this.set(defaultLook(this.slot));
    const cv = q('canvas') as HTMLCanvasElement;
    cv.addEventListener('pointerdown', (e) => { this.drag = e.clientX; cv.setPointerCapture(e.pointerId); });
    cv.addEventListener('pointermove', (e) => { if (this.drag !== null) { this.turn += (e.clientX - this.drag) * 0.012; this.drag = e.clientX; } });
    cv.addEventListener('pointerup', () => { this.drag = null; });
    // preview stage: soft key light + rim, a round rug to stand on
    this.scene.add(new THREE.HemisphereLight('#fff7e8', '#5a6680', 1.6));
    const key = new THREE.DirectionalLight('#ffffff', 2.2); key.position.set(1.5, 3, 3); this.scene.add(key);
    const rim = new THREE.DirectionalLight('#9fd0ff', 1.4); rim.position.set(-2, 2, -2.5); this.scene.add(rim);
    const rug = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.66, 0.04, 48), new THREE.MeshStandardMaterial({ color: '#ffc93c', roughness: 0.8 }));
    rug.position.y = -0.02; this.scene.add(rug);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.64, 0.025, 8, 64), new THREE.MeshStandardMaterial({ color: '#ff6b4a', roughness: 0.5 }));
    ring.rotation.x = Math.PI / 2; this.scene.add(ring);
  }

  show(look: Look, slot: number, onSave: (l: Look) => void) {
    this.look = clone(look); this.slot = slot; this.onSave = onSave; this.note = '';
    this.open = true;
    this.el.classList.add('show');
    const cv = this.el.querySelector('canvas') as HTMLCanvasElement;
    if (!this.renderer) {
      this.renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: true });
      this.renderer.setPixelRatio(Math.min(2, devicePixelRatio));
      this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    }
    this.renderRows();
    this.build();
    let last = performance.now();
    const loop = (t: number) => {
      if (!this.open) return;
      const dt = Math.min(0.05, (t - last) / 1000); last = t;
      this.draw(dt);
      this.raf = requestAnimationFrame(loop);
    };
    cancelAnimationFrame(this.raf);
    this.raf = requestAnimationFrame(loop);
  }
  close() {
    if (!this.open) return;
    this.open = false;
    cancelAnimationFrame(this.raf);
    this.el.classList.remove('show');
    this.onClose();
  }

  private draw(dt: number) {
    const r = this.renderer!, cv = r.domElement, w = cv.clientWidth, h = cv.clientHeight;
    if (!w || !h) return;
    if (cv.width !== Math.round(w * r.getPixelRatio())) r.setSize(w, h, false);
    if (this.drag === null) this.turn += dt * 0.35;
    const hgt = 1.72 * this.look.height + 0.12 * (this.look.headSize - 1);
    this.cam.aspect = w / h;
    this.cam.position.set(0, hgt * 0.56, 2.2 + hgt * 1.35);
    this.cam.lookAt(0, hgt * 0.5, 0);
    this.cam.updateProjectionMatrix();
    if (this.av) { this.av.root.rotation.y = this.turn; this.av.update(dt); }
    r.render(this.scene, this.cam);
  }

  /** Sets the look (keeps legs + shoes meeting), redraws the pickers and the preview. */
  private set(l: Look, wave = false, keep: 'legs' | 'feet' = 'legs') {
    const fixed = fixFit(l, keep);
    this.note = fixed !== l ? L.fitNote : '';
    this.look = fixed;
    this.renderRows();
    this.build(wave);
  }

  private async build(wave = false) {
    const n = ++this.buildN, look = clone(this.look);
    this.el.querySelector('.lockercard')!.classList.add('busy');
    await loadLook(look);
    if (n !== this.buildN || !this.open) return;
    this.el.querySelector('.lockercard')!.classList.remove('busy');
    if (this.av) this.scene.remove(this.av.root);
    this.av = new Avatar(look);
    this.scene.add(this.av.root);
    if (wave) { this.av.play('Victory'); setTimeout(() => { if (this.av?.look === look) this.av.play('Idle', { fade: 0.4 }); }, 1800); }
  }

  private renderRows() {
    const l = this.look, rows = this.el.querySelector('.lkRows') as HTMLElement;
    const sw = (key: string, list: string[], cur: number, own = false) =>
      `<div class="lkSw" data-sw="${key}">${own ? `<button data-i="-1" class="own${cur === -1 ? ' on' : ''}">${L.own}</button>` : ''}${list.map((c, i) => `<button data-i="${i}" class="${cur === i ? 'on' : ''}" style="--c:${c}"></button>`).join('')}</div>`;
    const pick = (part: Part) => {
      const list = part === 'head' ? ALL_OUTFITS : Object.keys(OUTFITS[l.body]);
      const i = list.indexOf(l[part]);
      return `<section class="lkPart"><h4>${L.parts[part]}</h4>
        <div class="lkPick" data-part="${part}"><button class="btn ghost round" data-d="-1"><span dir="ltr">›</span></button>
          <b>${outfitName(l[part])}</b><small dir="ltr">${i + 1}/${list.length}</small>
          <button class="btn ghost round" data-d="1"><span dir="ltr">‹</span></button></div>
        ${part === 'head' ? sw('hair', HAIRS, l.hair) : sw(`tint_${part}`, TINTS, l.tint[part as 'top'], true)}</section>`;
    };
    rows.innerHTML = `
      <section class="lkPart"><h4>${L.body}</h4><div class="seg" id="lkBody"><button data-b="m" class="${l.body === 'm' ? 'on' : ''}">${L.bodyM}</button><button data-b="f" class="${l.body === 'f' ? 'on' : ''}">${L.bodyF}</button></div>
        <h4>${L.skin}</h4>${sw('skin', SKINS, l.skin)}</section>
      ${(['head', 'top', 'legs', 'feet'] as Part[]).map(pick).join('')}
      <section class="lkPart"><h4>${L.height} <b dir="ltr">${LTR(`×${l.height.toFixed(2)}`)}</b></h4><input type="range" id="lkH" min="${HEIGHT.min}" max="${HEIGHT.max}" step="0.01" value="${l.height}" dir="ltr">
        <h4>${L.headSize} <b dir="ltr">${LTR(`×${l.headSize.toFixed(2)}`)}</b></h4><input type="range" id="lkHead" min="${HEAD.min}" max="${HEAD.max}" step="0.01" value="${l.headSize}" dir="ltr"></section>`;
    (this.el.querySelector('.lkNote') as HTMLElement).textContent = this.note;
    rows.querySelectorAll<HTMLButtonElement>('#lkBody button').forEach((b) => { b.onclick = () => this.set(withBody(this.look, b.dataset.b as 'm' | 'f')); });
    rows.querySelectorAll<HTMLElement>('.lkPick').forEach((p) => {
      const part = p.dataset.part as Part;
      p.querySelectorAll<HTMLButtonElement>('button').forEach((b) => {
        b.onclick = () => {
          const list = part === 'head' ? ALL_OUTFITS : Object.keys(OUTFITS[this.look.body]);
          const i = (list.indexOf(this.look[part]) + +b.dataset.d! + list.length) % list.length;
          this.set({ ...this.look, tint: { ...this.look.tint }, [part]: list[i] }, false, part === 'feet' ? 'feet' : 'legs');
        };
      });
    });
    rows.querySelectorAll<HTMLElement>('.lkSw').forEach((s) => {
      const key = s.dataset.sw!;
      s.querySelectorAll<HTMLButtonElement>('button').forEach((b) => {
        b.onclick = () => {
          const i = +b.dataset.i!, nl = clone(this.look);
          if (key === 'skin') nl.skin = i; else if (key === 'hair') nl.hair = i;
          else nl.tint[key.slice(5) as 'top'] = i;
          this.set(nl);
        };
      });
    });
    const slider = (id: string, f: 'height' | 'headSize') => {
      const inp = rows.querySelector(id) as HTMLInputElement;
      inp.oninput = () => { inp.previousElementSibling!.querySelector('b')!.textContent = LTR(`×${(+inp.value).toFixed(2)}`); };
      inp.onchange = () => this.set({ ...clone(this.look), [f]: +inp.value });
    };
    slider('#lkH', 'height'); slider('#lkHead', 'headSize');
  }
}
