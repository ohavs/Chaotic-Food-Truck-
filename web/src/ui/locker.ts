// The locker: customize your chef (view/bean.ts). Built to feel like a game screen, not a web form: a big live 3D
// preview (drag to turn, the chef bounces on every change, waves on the dice), a rail of picture tabs (each one a live
// render of that part of your chef), options as picture tiles (lookThumbs.ts) instead of words, a colour dot that
// opens a palette, chunky sliders for the goofy proportions. "My characters" (saved looks) is its own highlighted
// button over the preview, opening a wardrobe of portraits. Undo for every change; confirmations before anything is
// lost (leaving without saving, reset, wearing a saved character over unsaved changes, deleting / overwriting one).
import * as THREE from 'three';
import { HE, LTR } from '../data/strings';
import {
  EYE_COLORS, GLASSES, HAIRS, HATS, INKS, LIP_COLORS, MAKEUP, MAX_PRESETS, PRINT_FONTS, PRINT_MAX, RANGES, SHIRT_TEXTS, SKINS, STYLES, TINTS,
  clone, cleanPrint, defaultLook, loadPresets, randomLook, savePresets, withSex, type Look, type Preset, type RangeKey, type StyleKey,
} from '../data/looks';
import { Bean } from '../view/bean';
import { ORIGINS, flagUrl } from '../data/origins';
import { clearQueue, thumb, type ThumbMode } from './lookThumbs';

const L = HE.locker;
const abs = (p: string) => new URL(p, document.baseURI).href;
const icon = (name: string) => `<i class="ico" style="--i:url(${abs(`./assets/icons/${name}.png`)})"></i>`;
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const same = (a: Look, b: Look) => JSON.stringify(a) === JSON.stringify(b);
const DICE = '<span class="dice"><i></i><i></i><i></i><i></i><i></i></span>';
type Tab = 'body' | 'face' | 'hair' | 'top' | 'pants' | 'shoes' | 'hat' | 'origin';
const TABS: Tab[] = ['body', 'face', 'hair', 'top', 'pants', 'shoes', 'hat', 'origin'];
/** What each tab's picture shows (hat off where it would hide the part). */
const TAB_PIC: Record<Tab, [ThumbMode, boolean]> = { body: ['all', true], face: ['face', false], hair: ['head', false], top: ['torso', true], pants: ['legs', true], shoes: ['feet', true], hat: ['head', true], origin: ['head', true] };
/** Colour fields: palette + whether "own colours" (-1) is allowed. */
const COLORS: Record<string, { list: readonly string[]; own?: boolean }> = {
  skin: { list: SKINS }, eyeColor: { list: EYE_COLORS }, hairColor: { list: HAIRS }, lipColor: { list: LIP_COLORS },
  topColor: { list: TINTS }, ink: { list: INKS }, pantsColor: { list: TINTS }, shoesColor: { list: TINTS }, hatColor: { list: TINTS, own: true },
};

export class LockerPanel {
  el: HTMLElement;
  open = false;
  private look!: Look;
  private saved!: Look; // the look when the locker opened (dirty = different from this)
  private undoStack: Look[] = [];
  private slot = 0;
  private tab: Tab = 'body';
  private onSave: (l: Look) => void = () => {};
  private renderer: THREE.WebGLRenderer | null = null;
  private scene = new THREE.Scene();
  private cam = new THREE.PerspectiveCamera(28, 0.75, 0.1, 50);
  private bean: Bean | null = null;
  private beanH = 1.8;
  private turn = 0.5;
  private drag: number | null = null;
  private raf = 0;
  private rebuild = false;
  private bounce = 0; // squash & stretch after a change
  private pics: { look: Look; mode: ThumbMode }[] = [];

  constructor(private onClose: () => void) {
    const el = (this.el = document.createElement('div'));
    el.className = 'overlay';
    el.id = 'locker';
    el.innerHTML = `<div class="lockercard">
      <div class="lkSide">
        <header><h2>${L.heading}</h2><button class="btn ghost round" data-x>${icon('cross')}</button></header>
        <div class="lkMain"><nav class="lkTabs"></nav><div class="lkRows"></div></div>
      </div>
      <div class="lkPrev"><canvas></canvas>
        <button class="lkWardBtn" id="lkWardBtn"><svg class="hanger" viewBox="0 0 40 28"><path d="M20 9 C20 5 24 5 24 2.5 C24 0.5 22 -0.5 20 1 M20 9 L3 22 Q1 25 4 25 L36 25 Q39 25 37 22 Z" fill="none" stroke="#fff" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/></svg><b>${L.tabs.presets}</b><em id="lkWardN"></em></button>
        <div class="lkTools"><button class="lkRound" id="lkUndo" title="${L.undo}">↶</button><button class="lkRound" id="lkReset" title="${L.reset}">↺</button></div>
        <div class="lkSpark"></div>
        <div class="lkBottom">
          <button class="lkDice" id="lkDice" title="${L.dice}">${DICE}</button>
          <button class="btn go big" id="lkSave">${icon('checkmark')} ${L.save}</button>
        </div>
        <div class="lkNote"></div>
      </div>
      <div class="lkWard"><div class="lkWardBox"><header><h2>${L.tabs.presets}</h2><button class="btn ghost round" data-wx>${icon('cross')}</button></header><div class="lkWardGrid"></div></div></div>
      <div class="lkPop"></div>
      <div class="lkAsk"><div class="lkAskBox"><p></p><div class="lkAskBtns"></div></div></div>
      </div>`;
    document.getElementById('ui')!.appendChild(el);
    const q = (s: string) => el.querySelector(s) as HTMLElement;
    q('[data-x]').onclick = () => void this.requestClose();
    q('#lkSave').onclick = () => this.saveAndClose();
    q('#lkDice').onclick = () => { q('#lkDice').classList.remove('roll'); void q('#lkDice').offsetWidth; q('#lkDice').classList.add('roll'); this.set(this.keepOrigin(randomLook(Math.random, 0.6)), true); };
    q('#lkUndo').onclick = () => { const l = this.undoStack.pop(); if (l) { this.look = l; this.refresh(); } };
    q('#lkReset').onclick = async () => {
      const d = this.keepOrigin(defaultLook(this.slot));
      if (same(d, this.look)) return;
      if (await this.ask(L.confirm.reset, [[L.confirm.resetYes, 'coral'], [L.confirm.no, 'ghost']]) === 0) this.set(d);
    };
    q('#lkWardBtn').onclick = () => this.openWardrobe();
    q('[data-wx]').onclick = () => this.el.classList.remove('ward');
    el.addEventListener('pointerdown', (e) => { if (!(e.target as HTMLElement).closest('.lkPop, [data-col]')) this.closePop(); });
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

  /** The dice / reset change how you look, not where you're from. */
  private keepOrigin(l: Look): Look { return this.look?.origin ? { ...l, origin: this.look.origin } : l; }
  private withOrigin(id: string): Look { const { origin: _, ...rest } = this.look; return id ? { ...rest, origin: id } : rest; }

  get dirty() { return !!this.look && !same(this.look, this.saved); }

  show(look: Look, slot: number, onSave: (l: Look) => void) {
    this.look = clone(look); this.saved = clone(look); this.slot = slot; this.onSave = onSave;
    this.undoStack = [];
    this.open = true;
    this.el.classList.add('show');
    this.el.classList.remove('ward', 'asking');
    const cv = this.el.querySelector('canvas') as HTMLCanvasElement;
    if (!this.renderer) {
      this.renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: true });
      this.renderer.setPixelRatio(Math.min(2, devicePixelRatio));
      this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    }
    this.refresh();
    let last = performance.now();
    const loop = (t: number) => {
      if (!this.open) return;
      const dt = Math.min(0.05, (t - last) / 1000); last = t;
      if (this.rebuild) { this.rebuild = false; this.build(); }
      this.draw(dt);
      this.raf = requestAnimationFrame(loop);
    };
    cancelAnimationFrame(this.raf);
    this.raf = requestAnimationFrame(loop);
  }
  /** Close button / Esc: asks first when there are unsaved changes. */
  async requestClose() {
    if (!this.open) return;
    if (this.el.classList.contains('ward')) { this.el.classList.remove('ward'); return; }
    if (!this.dirty) { this.close(); return; }
    const a = await this.ask(L.confirm.exit, [[L.confirm.saveExit, 'go'], [L.confirm.exitYes, 'coral'], [L.confirm.stay, 'ghost']]);
    if (a === 0) this.saveAndClose(); else if (a === 1) this.close();
  }
  close() {
    if (!this.open) return;
    this.open = false;
    cancelAnimationFrame(this.raf);
    clearQueue();
    this.closePop(); this.el.classList.remove('asking', 'ward');
    this.el.classList.remove('show');
    this.onClose();
  }
  private saveAndClose() { this.onSave(clone(this.look)); this.saved = clone(this.look); this.close(); }

  private draw(dt: number) {
    const r = this.renderer!, cv = r.domElement, w = cv.clientWidth, h = cv.clientHeight;
    if (!w || !h) return;
    if (cv.width !== Math.round(w * r.getPixelRatio())) r.setSize(w, h, false);
    if (this.drag === null) this.turn += dt * 0.35;
    const hgt = this.beanH;
    this.cam.aspect = w / h;
    this.cam.position.set(0, hgt * 0.55, 1.5 + hgt * 1.75);
    this.cam.lookAt(0, hgt * 0.47, 0);
    this.cam.updateProjectionMatrix();
    if (this.bean) {
      this.bean.root.rotation.y = this.turn;
      this.bounce = Math.max(0, this.bounce - dt * 2.2);
      const k = Math.sin(this.bounce * 14) * this.bounce * 0.16;
      this.bean.root.scale.set(1 - k * 0.5, 1 + k, 1 - k * 0.5);
      this.bean.update(dt);
    }
    r.render(this.scene, this.cam);
  }

  /** A change: remembered for undo, then the pickers and the preview follow. */
  private set(l: Look, wave = false) {
    if (same(l, this.look)) return;
    this.undoStack.push(this.look);
    if (this.undoStack.length > 60) this.undoStack.shift();
    this.look = l;
    this.refresh(wave);
    this.sparkle();
  }
  private refresh(wave = false) {
    this.renderRows();
    this.build(wave);
  }
  private build(wave = false) {
    if (this.bean) { this.scene.remove(this.bean.root); this.bean.dispose(); }
    const b = (this.bean = new Bean(clone(this.look)));
    b.update(0);
    this.beanH = Math.max(1.2, new THREE.Box3().setFromObject(b.root).max.y);
    this.scene.add(b.root);
    this.bounce = 1;
    if (wave) { b.setMood('happy'); b.play('Victory'); setTimeout(() => { if (this.bean === b) { b.play('Idle'); b.setMood('normal'); } }, 1500); }
  }
  /** A little burst of stars over the preview. */
  private sparkle() {
    const box = this.el.querySelector('.lkSpark') as HTMLElement;
    for (let i = 0; i < 7; i++) {
      const s = document.createElement('i');
      const a = Math.random() * Math.PI * 2, d = 60 + Math.random() * 70;
      s.style.setProperty('--dx', `${Math.cos(a) * d}px`); s.style.setProperty('--dy', `${Math.sin(a) * d - 30}px`);
      s.style.setProperty('--c', ['#ffd23f', '#ff6b4a', '#7fe0ff', '#ffffff'][i % 4]);
      s.style.animationDelay = `${i * 25}ms`;
      box.appendChild(s);
      setTimeout(() => s.remove(), 900);
    }
  }

  // ---------------------------------------------------------------- confirm dialog (inside the card)
  private ask(text: string, btns: [string, string][]): Promise<number> {
    this.closePop();
    const box = this.el.querySelector('.lkAsk') as HTMLElement;
    box.querySelector('p')!.textContent = text;
    const row = box.querySelector('.lkAskBtns') as HTMLElement;
    row.innerHTML = btns.map(([t, c], i) => `<button class="btn ${c}" data-i="${i}">${esc(t)}</button>`).join('');
    this.el.classList.add('asking');
    return new Promise((res) => {
      row.querySelectorAll<HTMLButtonElement>('button').forEach((b) => { b.onclick = () => { this.el.classList.remove('asking'); res(+b.dataset.i!); }; });
    });
  }

  // ---------------------------------------------------------------- colour popover
  private closePop() { (this.el.querySelector('.lkPop') as HTMLElement).classList.remove('show'); }
  private openPop(key: string, anchor: HTMLElement) {
    const c = COLORS[key], cur = this.look[key as keyof Look] as number, pop = this.el.querySelector('.lkPop') as HTMLElement;
    pop.innerHTML = `${c.own ? `<button data-i="-1" class="own${cur === -1 ? ' on' : ''}" title="${L.own}"></button>` : ''}${c.list.map((col, i) => `<button data-i="${i}" class="${cur === i ? 'on' : ''}" style="--c:${col}"></button>`).join('')}`;
    const card = this.el.querySelector('.lockercard')!.getBoundingClientRect(), a = anchor.getBoundingClientRect();
    const top = Math.min(a.bottom - card.top + 8, card.height - 150);
    pop.style.top = `${top}px`;
    pop.style.right = `${Math.max(8, card.right - a.right - 6)}px`;
    pop.classList.add('show');
    pop.querySelectorAll<HTMLButtonElement>('button').forEach((b) => {
      b.onclick = () => { this.set({ ...this.look, [key]: +b.dataset.i! }); this.closePop(); };
    });
  }

  // ---------------------------------------------------------------- tabs + the tab's controls
  /** An <img> that gets the picture of `look` framed on `mode` (keeps the old picture until the new one is ready). */
  private pic(look: Look, mode: ThumbMode, hat = true) {
    const l = hat ? look : { ...look, hat: '' };
    this.pics.push({ look: l, mode });
    return `<img data-p="${this.pics.length - 1}" alt="">`;
  }
  private renderRows() {
    const l = this.look, f = l.sex === 'f', rows = this.el.querySelector('.lkRows') as HTMLElement;
    this.pics = [];
    clearQueue();
    // tab rail: a picture of your chef's part on each tab
    const tabs = this.el.querySelector('.lkTabs') as HTMLElement;
    tabs.innerHTML = TABS.map((t) => `<button data-t="${t}" class="${t === this.tab ? 'on' : ''}" title="${L.tabs[t]}">${t === 'origin' ? `<img class="flag in" src="${flagUrl(l.origin ?? '')}" alt="">` : this.pic(l, TAB_PIC[t][0], TAB_PIC[t][1])}<span>${L.tabs[t]}</span></button>`).join('');
    tabs.querySelectorAll<HTMLButtonElement>('button').forEach((b) => { b.onclick = () => { if (this.tab !== b.dataset.t) { this.tab = b.dataset.t as Tab; this.closePop(); this.renderRows(); } }; });
    (this.el.querySelector('#lkUndo') as HTMLButtonElement).disabled = !this.undoStack.length;
    const n = loadPresets().length;
    (this.el.querySelector('#lkWardN') as HTMLElement).textContent = n ? LTR(String(n)) : '';
    this.el.querySelector('#lkSave')!.classList.toggle('dirty', this.dirty);

    const dot = (key: string) => {
      const v = l[key as keyof Look] as number, col = v < 0 ? '' : COLORS[key].list[v];
      return `<button class="lkDot${col ? '' : ' own'}" data-col="${key}" style="--c:${col || 'transparent'}" title="${L.color}"></button>`;
    };
    const slider = (k: RangeKey) => {
      const [a, b] = RANGES[k], v = l[k] as number;
      const t = (v - a) / (b - a);
      // a ramp: thin + small cap where it starts (right, RTL), thick + big cap where it ends; the knob grows with it
      return `<label class="lkSl${t > 0.985 ? ' full' : ''}" style="--p:${t.toFixed(3)}"><span>${L.sliders[k]}</span><div class="lkRamp"><i></i><input type="range" data-r="${k}" min="${a}" max="${b}" step="0.01" value="${v}" dir="rtl"></div></label>`;
    };
    /** Picture tiles: one per value, each a render of your chef with that value. */
    const tiles = (key: keyof Look, values: readonly (number | string)[], mode: ThumbMode, names: readonly string[], hat = false) =>
      `<div class="lkTiles" data-k="${key}">${values.map((v, i) => `<button data-v="${v}" class="lkTile${v === l[key] ? ' on' : ''}" title="${esc(names[i] ?? '')}">${this.pic({ ...l, [key]: v }, mode, hat)}</button>`).join('')}</div>`;
    const idx = (n: number) => Array.from({ length: n }, (_, i) => i);
    const sec = (title: string, body: string, extra = '', wide = false) => `<section class="lkPart${wide ? ' wide' : ''}"><h4><span>${title}</span>${extra}</h4>${body}</section>`;
    const style = (k: StyleKey, mode: ThumbMode, extra = '') => sec(L.styles[k], tiles(k, idx(STYLES[k].length), mode, STYLES[k]), extra, true);
    const toggle = (k: 'cheeks' | 'freckles' | 'chain', label: string) => `<button class="lkTog${l[k] ? ' on' : ''}" data-tog="${k}">${label}</button>`;
    let html = '';
    switch (this.tab) {
      case 'body':
        html = sec(L.tabs.body, `<div class="lkTiles big" data-k="sex">${(['m', 'f'] as const).map((s) => `<button data-v="${s}" class="lkTile${l.sex === s ? ' on' : ''}" title="${s === 'm' ? L.sexM : L.sexF}">${this.pic(withSex(l, s), 'all')}<span>${s === 'm' ? L.sexM : L.sexF}</span></button>`).join('')}</div>`, dot('skin'), true)
          + sec(L.shape, (['height', 'headSize', 'belly', 'neck'] as RangeKey[]).map(slider).join(''))
          + sec(L.limbs, (['arms', 'hands', 'legs', 'feet'] as RangeKey[]).map(slider).join(''))
          + sec(f ? L.sexF : L.sexM, (f ? ['chest', 'butt'] : ['bulge', 'butt', 'chestHair'] as RangeKey[]).map((k) => slider(k as RangeKey)).join('') + (f ? '' : `<div class="lkLine">${toggle('chain', L.chain)}</div>`), '', true);
        break;
      case 'face':
        html = style('eyes', 'face', dot('eyeColor'))
          + sec(L.styles.eyes, `${slider('eyeSize')}${slider('wonky')}`) + sec(L.styles.nose, `${slider('noseSize')}${slider('ears')}<div class="lkLine">${toggle('cheeks', L.cheeks)}${toggle('freckles', L.freckles)}</div>`)
          + style('brows', 'face') + style('nose', 'face') + style('mouth', 'face')
          + sec(L.styles.glasses, tiles('glasses', ['', ...Object.keys(GLASSES)], 'face', [L.none, ...Object.values(GLASSES)]), '', true)
          + (f ? sec(L.styles.makeup, tiles('makeup', idx(MAKEUP.length), 'face', MAKEUP) + slider('lips') + slider('lashes'), dot('lipColor'), true) : '');
        break;
      case 'hair':
        html = style('hair', 'head', dot('hairColor')) + (f ? '' : style('beard', 'head'));
        break;
      case 'top':
        html = style('top', 'torso', dot('topColor'))
          + sec(L.print, `<input class="lkTxt" id="lkPrint" maxlength="${PRINT_MAX}" placeholder="${esc(L.printPh)}" value="${esc(l.print)}">
              <div class="lkChips" data-k="print">${SHIRT_TEXTS.map((t) => `<button data-v="${esc(t)}" class="${t === l.print ? 'on' : ''}">${esc(t)}</button>`).join('')}</div>`, dot('ink'), true)
          + sec(L.styles.font, `<div class="lkChips" data-k="font">${PRINT_FONTS.map((p, i) => `<button data-v="${i}" class="${i === l.font ? 'on' : ''}" style="font-family:'${p.family}',Fredoka;font-size:18px">${p.he}</button>`).join('')}</div>`, '', true);
        break;
      case 'pants': html = style('pants', 'legs', dot('pantsColor')); break;
      case 'shoes': html = style('shoes', 'feet', dot('shoesColor')); break;
      case 'hat':
        html = sec(L.hat, tiles('hat', ['', ...Object.keys(HATS)], 'head', [L.none, ...Object.values(HATS).map((h) => h.he)], true), dot('hatColor'), true);
        break;
      case 'origin':
        html = sec(L.origin, `<p class="lkHint">${esc(L.originNote)}</p><div class="lkFlags">${ORIGINS.map((o) => `<button data-o="${o.id}" class="lkFlag${(l.origin ?? '') === o.id ? ' on' : ''}" title="${esc(o.he)}"><img src="${flagUrl(o.id)}" alt=""><span>${esc(o.he)}</span></button>`).join('')}</div>`, '', true);
        break;
    }
    rows.innerHTML = html;
    // pictures: ask for each one (cached ones show at once)
    [tabs, rows].forEach((box) => box.querySelectorAll<HTMLImageElement>('img[data-p]').forEach((img) => {
      const p = this.pics[+img.dataset.p!], url = thumb(p.look, p.mode, (u) => { img.src = u; img.classList.add('in'); });
      if (url) { img.src = url; img.classList.add('in'); }
    }));
    // wire it up
    rows.querySelectorAll<HTMLElement>('.lkTiles, .lkChips').forEach((c) => {
      const k = c.dataset.k!;
      c.querySelectorAll<HTMLButtonElement>('button').forEach((b) => {
        b.onclick = () => {
          if (k === 'sex') { this.set(withSex(this.look, b.dataset.v as 'm' | 'f')); return; }
          const raw = b.dataset.v!, cur = this.look[k as keyof Look];
          this.set({ ...this.look, [k]: typeof cur === 'number' ? +raw : raw });
        };
      });
    });
    rows.querySelectorAll<HTMLButtonElement>('[data-o]').forEach((b) => { b.onclick = () => this.set(this.withOrigin(b.dataset.o!), true); });
    rows.querySelectorAll<HTMLButtonElement>('[data-col]').forEach((b) => { b.onclick = () => this.openPop(b.dataset.col!, b); });
    rows.querySelectorAll<HTMLButtonElement>('[data-tog]').forEach((b) => { b.onclick = () => { const k = b.dataset.tog as 'chain'; this.set({ ...this.look, [k]: !this.look[k] }); }; });
    rows.querySelectorAll<HTMLInputElement>('[data-r]').forEach((inp) => {
      const k = inp.dataset.r as RangeKey;
      let start: Look | null = null;
      const sl = inp.closest('.lkSl') as HTMLElement, [a, b] = RANGES[k];
      inp.oninput = () => {
        start ??= this.look; this.look = { ...this.look, [k]: +inp.value }; this.rebuild = true;
        const t = (+inp.value - a) / (b - a);
        sl.style.setProperty('--p', t.toFixed(3)); sl.classList.toggle('full', t > 0.985);
      };
      inp.onchange = () => { if (start) { this.undoStack.push(start); start = null; this.renderRows(); } };
    });
    const pr = rows.querySelector('#lkPrint') as HTMLInputElement | null;
    if (pr) {
      let start: Look | null = null;
      pr.oninput = () => { start ??= this.look; this.look = { ...this.look, print: cleanPrint(pr.value) }; this.rebuild = true; };
      pr.onchange = () => { // (no re-render here: the click that blurred the field must still land)
        if (start) { this.undoStack.push(start); start = null; (this.el.querySelector('#lkUndo') as HTMLButtonElement).disabled = false; }
        rows.querySelectorAll<HTMLButtonElement>('[data-k=print] button').forEach((b) => b.classList.toggle('on', b.dataset.v === this.look.print));
      };
    }
  }

  // ---------------------------------------------------------------- my characters (saved looks): the wardrobe
  private openWardrobe() {
    this.closePop();
    this.el.classList.add('ward');
    this.renderWardrobe();
  }
  private renderWardrobe(naming = false) {
    const ps = loadPresets(), grid = this.el.querySelector('.lkWardGrid') as HTMLElement, full = ps.length >= MAX_PRESETS;
    const add = full
      ? `<div class="lkCard add off"><b>${L.presetFull(MAX_PRESETS)}</b></div>`
      : naming
        ? `<div class="lkCard add"><span class="plus"></span><input class="lkTxt" id="lkPName" maxlength="18" placeholder="${esc(L.presetName)}"><button class="btn sun" id="lkPSave">${icon('checkmark')}</button></div>`
        : `<button class="lkCard add" id="lkPNew"><span class="plus"></span><b>${L.presetSave}</b></button>`;
    this.pics = [];
    grid.innerHTML = add + ps.map((p, i) => `<div class="lkCard${same(p.look, this.look) ? ' on' : ''}" data-wear="${i}">${this.pic(p.look, 'head')}<b>${esc(p.name)}</b>
        <button class="lkDel" data-del="${i}" title="${L.presetDel}">${icon('trashcanOpen')}</button></div>`).join('');
    grid.querySelectorAll<HTMLImageElement>('img[data-p]').forEach((img) => {
      const p = this.pics[+img.dataset.p!], url = thumb(p.look, p.mode, (u) => { img.src = u; img.classList.add('in'); }, true);
      if (url) { img.src = url; img.classList.add('in'); }
    });
    const nb = grid.querySelector('#lkPNew') as HTMLButtonElement | null;
    if (nb) nb.onclick = () => { this.renderWardrobe(true); (grid.querySelector('#lkPName') as HTMLInputElement).focus(); };
    const name = grid.querySelector('#lkPName') as HTMLInputElement | null;
    const save = grid.querySelector('#lkPSave') as HTMLButtonElement | null;
    if (name && save) {
      const go = async () => {
        const n = cleanPrint(name.value).slice(0, 18);
        if (!n) { name.focus(); return; }
        const at = ps.findIndex((p) => p.name === n);
        if (at >= 0 && (await this.ask(L.confirm.over(n), [[L.confirm.overYes, 'coral'], [L.confirm.no, 'ghost']])) !== 0) return;
        const p: Preset = { name: n, look: clone(this.look) };
        if (at >= 0) ps[at] = p; else ps.push(p);
        savePresets(ps);
        this.note(L.presetSaved(n));
        this.renderWardrobe(); this.renderRows();
      };
      save.onclick = () => void go();
      name.onkeydown = (e) => { e.stopPropagation(); if (e.key === 'Enter') void go(); };
    }
    grid.querySelectorAll<HTMLElement>('[data-wear]').forEach((c) => {
      c.onclick = async (e) => {
        if ((e.target as HTMLElement).closest('[data-del]')) return;
        const p = ps[+c.dataset.wear!];
        if (this.dirty && !same(this.look, p.look) && (await this.ask(L.confirm.wear(p.name), [[L.confirm.wearYes, 'go'], [L.confirm.no, 'ghost']])) !== 0) return;
        this.el.classList.remove('ward');
        this.set(clone(p.look), true);
      };
    });
    grid.querySelectorAll<HTMLButtonElement>('[data-del]').forEach((b) => {
      b.onclick = async () => {
        const i = +b.dataset.del!;
        if ((await this.ask(L.confirm.del(ps[i].name), [[L.confirm.delYes, 'coral'], [L.confirm.no, 'ghost']])) !== 0) return;
        ps.splice(i, 1); savePresets(ps); this.renderWardrobe(); this.renderRows();
      };
    });
  }
  private note(t: string) {
    const n = this.el.querySelector('.lkNote') as HTMLElement;
    n.textContent = t; n.classList.remove('show'); void n.offsetWidth; n.classList.add('show');
  }
}
