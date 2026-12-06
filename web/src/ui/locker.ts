// The locker: customize your chef (view/bean.ts). A live 3D preview (own small renderer, drag to turn) and tabs:
// body / face / hair / shirt / trousers / shoes / hat / saved characters. Option chips for styles, a "colour" button
// per colour (opens a small palette), sliders for the goofy proportions, a shirt print with its own text + font.
// Man / woman offer their own extras. Undo for every change, confirmations before anything is lost (exit without
// saving, reset, wearing a saved character over unsaved changes, deleting / overwriting a saved one).
import * as THREE from 'three';
import { HE, LTR } from '../data/strings';
import {
  EYE_COLORS, GLASSES, HAIRS, HATS, INKS, LIP_COLORS, MAKEUP, MAX_PRESETS, PRINT_FONTS, PRINT_MAX, RANGES, SHIRT_TEXTS, SKINS, STYLES, TINTS,
  clone, cleanPrint, defaultLook, loadPresets, randomLook, savePresets, withSex, type Look, type Preset, type RangeKey, type StyleKey,
} from '../data/looks';
import { Bean } from '../view/bean';

const L = HE.locker;
const abs = (p: string) => new URL(p, document.baseURI).href;
const icon = (name: string) => `<i class="ico" style="--i:url(${abs(`./assets/icons/${name}.png`)})"></i>`;
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const same = (a: Look, b: Look) => JSON.stringify(a) === JSON.stringify(b);
type Tab = 'body' | 'face' | 'hair' | 'top' | 'pants' | 'shoes' | 'hat' | 'presets';
const TABS: Tab[] = ['body', 'face', 'hair', 'top', 'pants', 'shoes', 'hat', 'presets'];
/** Colour fields: palette + whether "own colours" (-1) is allowed. */
const COLORS: Record<string, { list: readonly string[]; own?: boolean }> = {
  skin: { list: SKINS }, eyeColor: { list: EYE_COLORS }, hairColor: { list: HAIRS }, lipColor: { list: LIP_COLORS },
  topColor: { list: TINTS }, ink: { list: INKS }, pantsColor: { list: TINTS }, shoesColor: { list: TINTS }, hatColor: { list: TINTS, own: true },
};

export class LockerPanel {
  el: HTMLElement;
  open = false;
  private look!: Look;
  private saved!: Look; // the look as it was when the locker opened (dirty = different from this)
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
  private note = '';

  constructor(private onClose: () => void) {
    const el = (this.el = document.createElement('div'));
    el.className = 'overlay';
    el.id = 'locker';
    el.innerHTML = `<div class="lockercard glass">
      <div class="lkSide">
        <header><div><h2>${icon('home')} ${L.heading}</h2><p class="lkSub">${L.sub}</p></div>
          <div class="seg" id="lkSex"><button data-s="m">${L.sexM}</button><button data-s="f">${L.sexF}</button></div>
          <button class="btn ghost round" data-x>${icon('cross')}</button></header>
        <nav class="lkTabs">${TABS.map((t) => `<button data-t="${t}">${L.tabs[t]}</button>`).join('')}</nav>
        <div class="lkRows"></div>
        <div class="lkNote"></div>
        <div class="lkBtns">
          <button class="btn sun" id="lkDice">🎲 ${L.dice}</button>
          <button class="btn ghost" id="lkUndo">↶ ${L.undo}</button>
          <button class="btn ghost" id="lkReset">${L.reset}</button>
          <span style="flex:1"></span>
          <button class="btn ghost" id="lkCancel">${L.cancel}</button>
          <button class="btn go" id="lkSave">${icon('checkmark')} ${L.save}</button>
        </div>
      </div>
      <div class="lkPrev"><canvas></canvas><div class="lkTurn">${icon('mouse_left')} ${L.turn}</div></div>
      <div class="lkPop"></div>
      <div class="lkAsk"><div class="lkAskBox"><p></p><div class="lkAskBtns"></div></div></div>
      </div>`;
    document.getElementById('ui')!.appendChild(el);
    const q = (s: string) => el.querySelector(s) as HTMLElement;
    q('[data-x]').onclick = () => this.requestClose();
    q('#lkCancel').onclick = () => this.requestClose();
    q('#lkSave').onclick = () => this.saveAndClose();
    q('#lkDice').onclick = () => this.set(randomLook(Math.random, 0.6), true);
    q('#lkUndo').onclick = () => { const l = this.undoStack.pop(); if (l) { this.look = l; this.refresh(); } };
    q('#lkReset').onclick = async () => {
      const d = defaultLook(this.slot);
      if (same(d, this.look)) return;
      if (await this.ask(L.confirm.reset, [[L.confirm.resetYes, 'coral'], [L.confirm.no, 'ghost']]) === 0) this.set(d);
    };
    el.querySelectorAll<HTMLButtonElement>('#lkSex button').forEach((b) => { b.onclick = () => this.set(withSex(this.look, b.dataset.s as 'm' | 'f')); });
    el.querySelectorAll<HTMLButtonElement>('.lkTabs button').forEach((b) => { b.onclick = () => { this.tab = b.dataset.t as Tab; this.closePop(); this.renderRows(); }; });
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

  get dirty() { return !!this.look && !same(this.look, this.saved); }

  show(look: Look, slot: number, onSave: (l: Look) => void) {
    this.look = clone(look); this.saved = clone(look); this.slot = slot; this.onSave = onSave; this.note = '';
    this.undoStack = [];
    this.open = true;
    this.el.classList.add('show');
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
    if (!this.dirty) { this.close(); return; }
    const a = await this.ask(L.confirm.exit, [[L.confirm.saveExit, 'go'], [L.confirm.exitYes, 'coral'], [L.confirm.stay, 'ghost']]);
    if (a === 0) this.saveAndClose(); else if (a === 1) this.close();
  }
  close() {
    if (!this.open) return;
    this.open = false;
    cancelAnimationFrame(this.raf);
    this.closePop(); this.el.classList.remove('asking');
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
    this.cam.position.set(0, hgt * 0.58, 1.6 + hgt * 1.7);
    this.cam.lookAt(0, hgt * 0.5, 0);
    this.cam.updateProjectionMatrix();
    if (this.bean) { this.bean.root.rotation.y = this.turn; this.bean.update(dt); }
    r.render(this.scene, this.cam);
  }

  /** A change: remembered for undo, then the pickers and the preview follow. */
  private set(l: Look, wave = false) {
    if (same(l, this.look)) return;
    this.undoStack.push(this.look);
    if (this.undoStack.length > 60) this.undoStack.shift();
    this.look = l;
    this.refresh(wave);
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
    if (wave) { b.play('Victory'); setTimeout(() => { if (this.bean === b) b.play('Idle'); }, 1500); }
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
    pop.innerHTML = `${c.own ? `<button data-i="-1" class="own${cur === -1 ? ' on' : ''}">${L.own}</button>` : ''}${c.list.map((col, i) => `<button data-i="${i}" class="${cur === i ? 'on' : ''}" style="--c:${col}"></button>`).join('')}`;
    const card = this.el.querySelector('.lockercard')!.getBoundingClientRect(), a = anchor.getBoundingClientRect();
    pop.style.top = `${a.bottom - card.top + 6}px`;
    pop.style.right = `${Math.max(8, card.right - a.right)}px`;
    pop.classList.add('show');
    pop.querySelectorAll<HTMLButtonElement>('button').forEach((b) => {
      b.onclick = () => { this.set({ ...this.look, [key]: +b.dataset.i! }); this.closePop(); };
    });
  }

  // ---------------------------------------------------------------- the tab's controls
  private renderRows() {
    const l = this.look, f = l.sex === 'f', rows = this.el.querySelector('.lkRows') as HTMLElement;
    this.el.querySelectorAll<HTMLButtonElement>('#lkSex button').forEach((b) => b.classList.toggle('on', b.dataset.s === l.sex));
    this.el.querySelectorAll<HTMLButtonElement>('.lkTabs button').forEach((b) => b.classList.toggle('on', b.dataset.t === this.tab));
    (this.el.querySelector('#lkUndo') as HTMLButtonElement).disabled = !this.undoStack.length;
    const color = (key: string, label: string) => {
      const v = l[key as keyof Look] as number, col = v < 0 ? '' : COLORS[key].list[v];
      return `<button class="lkCol" data-col="${key}"><i style="--c:${col || 'transparent'}" class="${col ? '' : 'own'}"></i>${label}</button>`;
    };
    const slider = (k: RangeKey) => {
      const [a, b] = RANGES[k], v = l[k] as number;
      return `<label class="lkSl"><span>${L.sliders[k]}</span><input type="range" data-r="${k}" min="${a}" max="${b}" step="0.01" value="${v}" dir="ltr"></label>`;
    };
    const chips = (key: string, names: readonly string[], cur: number | string, values?: readonly (number | string)[], style?: (i: number) => string) =>
      `<div class="lkChips" data-k="${key}">${names.map((n, i) => { const val = values ? values[i] : i; return `<button data-v="${val}" class="${val === cur ? 'on' : ''}"${style ? ` style="${style(i)}"` : ''}>${n}</button>`; }).join('')}</div>`;
    const style = (k: StyleKey) => `<section class="lkPart"><h4>${L.styles[k]}</h4>${chips(k, STYLES[k], l[k] as number)}</section>`;
    const toggle = (k: 'cheeks' | 'freckles' | 'chain', label: string) => `<button class="lkTog${l[k] ? ' on' : ''}" data-tog="${k}">${label}</button>`;
    const part = (title: string, body: string, wide = false) => `<section class="lkPart${wide ? ' wide' : ''}"><h4>${title}</h4>${body}</section>`;
    let html = '';
    switch (this.tab) {
      case 'body':
        html = part(L.tabs.body, `<div class="lkLine">${color('skin', L.skin)}</div>${(['height', 'headSize', 'belly', 'neck'] as RangeKey[]).map(slider).join('')}`)
          + part(L.limbs, (['arms', 'hands', 'legs', 'feet'] as RangeKey[]).map(slider).join(''))
          + part(f ? L.sexF : L.sexM, (f ? ['chest', 'butt'] : ['bulge', 'butt', 'chestHair'] as RangeKey[]).map((k) => slider(k as RangeKey)).join('') + (f ? '' : `<div class="lkLine">${toggle('chain', L.chain)}</div>`), true);
        break;
      case 'face':
        html = style('eyes') + part(L.styles.eyes, `<div class="lkLine">${color('eyeColor', L.eyeColor)}</div>${slider('eyeSize')}${slider('wonky')}`)
          + style('brows') + style('mouth') + style('nose') + part(L.styles.nose, `${slider('noseSize')}${slider('ears')}<div class="lkLine">${toggle('cheeks', L.cheeks)}${toggle('freckles', L.freckles)}</div>`)
          + part(L.styles.glasses, chips('glasses', [L.none, ...Object.values(GLASSES)], l.glasses, ['', ...Object.keys(GLASSES)]))
          + (f ? part(L.styles.makeup, `${chips('makeup', MAKEUP, l.makeup)}<div class="lkLine">${color('lipColor', L.lipColor)}</div>${slider('lips')}${slider('lashes')}`) : '');
        break;
      case 'hair':
        html = part(L.styles.hair, `${chips('hair', STYLES.hair, l.hair)}<div class="lkLine">${color('hairColor', L.hairColor)}</div>`, true) + (f ? '' : style('beard'));
        break;
      case 'top':
        html = part(L.styles.top, `${chips('top', STYLES.top, l.top)}<div class="lkLine">${color('topColor', L.color)}</div>`)
          + part(L.print, `<input class="lkTxt" id="lkPrint" maxlength="${PRINT_MAX}" placeholder="${esc(L.printPh)}" value="${esc(l.print)}">
              <div class="lkLine">${color('ink', L.ink)}</div>
              <small class="lkMini">${L.printIdeas}</small>${chips('print', SHIRT_TEXTS, l.print, SHIRT_TEXTS)}`)
          + part(L.styles.font, chips('font', PRINT_FONTS.map((p) => p.he), l.font, undefined, (i) => `font-family:'${PRINT_FONTS[i].family}',Fredoka;font-size:17px`), true);
        break;
      case 'pants': html = part(L.styles.pants, `${chips('pants', STYLES.pants, l.pants)}<div class="lkLine">${color('pantsColor', L.color)}</div>`); break;
      case 'shoes': html = part(L.styles.shoes, `${chips('shoes', STYLES.shoes, l.shoes)}<div class="lkLine">${color('shoesColor', L.color)}</div>`); break;
      case 'hat':
        html = part(L.hat, `${chips('hat', [L.none, ...Object.values(HATS).map((h) => h.he)], l.hat, ['', ...Object.keys(HATS)])}<div class="lkLine">${color('hatColor', L.hatColor)}</div>`, true);
        break;
      case 'presets': html = this.presetsHtml(); break;
    }
    rows.innerHTML = html;
    (this.el.querySelector('.lkNote') as HTMLElement).textContent = this.note;
    this.note = '';
    // wire it up
    rows.querySelectorAll<HTMLElement>('.lkChips').forEach((c) => {
      const k = c.dataset.k!;
      c.querySelectorAll<HTMLButtonElement>('button').forEach((b) => {
        b.onclick = () => {
          const raw = b.dataset.v!, cur = this.look[k as keyof Look];
          const v = typeof cur === 'number' ? +raw : raw;
          this.set({ ...this.look, [k]: v });
        };
      });
    });
    rows.querySelectorAll<HTMLButtonElement>('[data-col]').forEach((b) => { b.onclick = () => this.openPop(b.dataset.col!, b); });
    rows.querySelectorAll<HTMLButtonElement>('[data-tog]').forEach((b) => { b.onclick = () => { const k = b.dataset.tog as 'chain'; this.set({ ...this.look, [k]: !this.look[k] }); }; });
    rows.querySelectorAll<HTMLInputElement>('[data-r]').forEach((inp) => {
      const k = inp.dataset.r as RangeKey;
      let start: Look | null = null;
      inp.oninput = () => { start ??= this.look; this.look = { ...this.look, [k]: +inp.value }; this.rebuild = true; };
      inp.onchange = () => { if (start) { this.undoStack.push(start); start = null; (this.el.querySelector('#lkUndo') as HTMLButtonElement).disabled = false; } };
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
    if (this.tab === 'presets') this.wirePresets(rows);
  }

  // ---------------------------------------------------------------- saved characters (presets)
  private presetsHtml() {
    const ps = loadPresets();
    const list = ps.length
      ? ps.map((p, i) => `<div class="lkPre"><i class="sw" style="--c:${TINTS[p.look.topColor]}"></i><b>${esc(p.name)}</b>
          <button class="btn go" data-wear="${i}">${L.presetWear}</button><button class="btn ghost" data-del="${i}">${L.presetDel}</button></div>`).join('')
      : `<p class="lkMini">${L.presetEmpty}</p>`;
    const full = ps.length >= MAX_PRESETS;
    return `<section class="lkPart wide"><h4>${L.presetSave}</h4>
        ${full ? `<p class="lkMini">${L.presetFull(MAX_PRESETS)}</p>` : `<div class="lkLine"><input class="lkTxt" id="lkPName" maxlength="18" placeholder="${esc(L.presetName)}"><button class="btn sun" id="lkPSave">${icon('checkmark')} ${L.presetSave}</button></div>`}
      </section><section class="lkPart wide"><h4>${L.tabs.presets} <b dir="ltr">${LTR(`${ps.length}/${MAX_PRESETS}`)}</b></h4>${list}</section>`;
  }
  private wirePresets(rows: HTMLElement) {
    const ps = loadPresets();
    const name = rows.querySelector('#lkPName') as HTMLInputElement | null;
    const save = rows.querySelector('#lkPSave') as HTMLButtonElement | null;
    if (name && save) {
      const go = async () => {
        const n = cleanPrint(name.value).slice(0, 18);
        if (!n) { name.focus(); return; }
        const at = ps.findIndex((p) => p.name === n);
        if (at >= 0 && (await this.ask(L.confirm.over(n), [[L.confirm.overYes, 'coral'], [L.confirm.no, 'ghost']])) !== 0) return;
        const p: Preset = { name: n, look: clone(this.look) };
        if (at >= 0) ps[at] = p; else ps.push(p);
        savePresets(ps);
        this.note = L.presetSaved(n);
        this.renderRows();
      };
      save.onclick = () => void go();
      name.onkeydown = (e) => { e.stopPropagation(); if (e.key === 'Enter') void go(); };
    }
    rows.querySelectorAll<HTMLButtonElement>('[data-wear]').forEach((b) => {
      b.onclick = async () => {
        const p = ps[+b.dataset.wear!];
        if (this.dirty && !same(this.look, p.look) && (await this.ask(L.confirm.wear(p.name), [[L.confirm.wearYes, 'go'], [L.confirm.no, 'ghost']])) !== 0) return;
        this.set(clone(p.look), true);
      };
    });
    rows.querySelectorAll<HTMLButtonElement>('[data-del]').forEach((b) => {
      b.onclick = async () => {
        const i = +b.dataset.del!;
        if ((await this.ask(L.confirm.del(ps[i].name), [[L.confirm.delYes, 'coral'], [L.confirm.no, 'ghost']])) !== 0) return;
        ps.splice(i, 1); savePresets(ps); this.renderRows();
      };
    });
  }
}
