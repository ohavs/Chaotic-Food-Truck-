// The recipe window (user s34): how a dish is made from start to ready, in short numbered steps with pictures; the
// ingredients of a burger / pita as a row of pictures (any order, repeats grouped ×2). Opens from a dish on an order ticket (click; with
// the mouse free) or B (the dish of the oldest open order). The side list = every dish unlocked so far, by group.
import { MENU, MENU_BY_ID, dishOpen, type MenuItem } from '../data/menu';
import { recipeSteps, type Pic } from '../data/recipes';
import { HE, LTR } from '../data/strings';
import type { State } from '../sim/types';
import { basketThumb, itemThumb, layerThumb, menuThumb, productThumb } from '../view/thumbs';

const BOOK_SVG = '<svg viewBox="0 0 24 24"><path d="M4 5.5C4 4.7 4.7 4 5.5 4H11v15H5.5A1.5 1.5 0 0 1 4 17.5z"/><path d="M20 5.5c0-.8-.7-1.5-1.5-1.5H13v15h5.5a1.5 1.5 0 0 0 1.5-1.5z"/><path d="M6.5 8h2.5M6.5 11h2.5M15 8h2.5M15 11h2.5"/></svg>';
const X_URL = () => new URL('./assets/icons/cross.png', document.baseURI).href;

const group = (m: MenuItem) => (m.kind === 'burger' ? 'burger' : m.kind === 'pita' ? 'pita' : 'side');
function pic(p: Pic): string {
  if ('item' in p) return itemThumb(p.item);
  if ('layer' in p) return layerThumb(p.layer);
  if ('menu' in p) return menuThumb(p.menu);
  if ('product' in p) return productThumb(p.product);
  return basketThumb(p.basket);
}
const chipName = (l: string) => (HE.layers as Record<string, string>)[l] ?? l;
/** The layers with how many of each, in order of first appearance (the build order is free, so repeats are grouped). */
function counts<T>(xs: T[]): [T, number][] {
  const m = new Map<T, number>();
  for (const x of xs) m.set(x, (m.get(x) ?? 0) + 1);
  return [...m];
}

export class RecipeBook {
  open = false;
  private el: HTMLElement;
  private cur = localStorage.getItem('cft-recipe') ?? 'classic';
  private level = 1;
  private ups: string[] = [];
  /** unlocked by level and its machine is in the truck */
  private has = (m: MenuItem) => dishOpen(m, this.level, this.ups);

  constructor(parent: HTMLElement, private onClose: () => void) {
    const R = HE.recipe;
    this.el = document.createElement('div');
    this.el.className = 'overlay click';
    this.el.id = 'recipeP';
    this.el.innerHTML = `<div class="sheet glass recipesheet"><h2><span class="pth"><i class="hgi">${BOOK_SVG}</i>${R.title}</span>
      <button class="btn ghost round" data-x><i class="ico" style="--i:url(${X_URL()})"></i></button></h2>
      <div class="rbody"><nav class="rlist"></nav><section class="rmain"></section></div></div>`;
    parent.appendChild(this.el);
    this.el.querySelector<HTMLElement>('[data-x]')!.onclick = () => this.close(true);
    this.el.addEventListener('mousedown', (e) => { if (e.target === this.el) this.close(true); });
  }

  /** B: open on the given dish, else the first dish of the oldest open order, else the last one looked at. */
  toggle(S: State) {
    if (this.open) { this.close(true); return; }
    const tk = S.tickets.find((t) => t.status === 'open');
    this.show(S, tk?.items[0]);
  }

  show(S: State, id?: string) {
    this.level = S.save.level; this.ups = S.save.upgrades;
    if (id && MENU_BY_ID[id.split(':')[0]]) this.cur = id.split(':')[0]; // an order line: its dish's recipe
    if (!MENU_BY_ID[this.cur] || !this.has(MENU_BY_ID[this.cur])) this.cur = 'classic';
    this.open = true;
    this.el.classList.add('show');
    document.exitPointerLock();
    this.renderList();
    this.renderDish();
  }

  close(relock = false) {
    if (!this.open) return;
    this.open = false;
    this.el.classList.remove('show');
    if (relock) this.onClose();
  }

  private renderList() {
    const R = HE.recipe, have = MENU.filter(this.has);
    const groups = ['burger', 'pita', 'side'].map((g) => ({ g, ms: have.filter((m) => group(m) === g) })).filter((x) => x.ms.length);
    const nav = this.el.querySelector('.rlist') as HTMLElement;
    nav.innerHTML = groups.map(({ g, ms }) => `<h5>${R.groups[g]}</h5><div class="rtiles">${ms.map((m) =>
      `<button data-id="${m.id}"${m.id === this.cur ? ' class="on"' : ''}><img src="${menuThumb(m.id)}" alt=""><span>${m.he}</span></button>`).join('')}</div>`).join('');
    nav.querySelectorAll<HTMLElement>('[data-id]').forEach((b) => (b.onclick = () => {
      this.cur = b.dataset.id!;
      nav.querySelectorAll('.on').forEach((x) => x.classList.remove('on'));
      b.classList.add('on');
      this.renderDish();
    }));
  }

  private renderDish() {
    const R = HE.recipe, m = MENU_BY_ID[this.cur];
    localStorage.setItem('cft-recipe', m.id);
    const steps = recipeSteps(m).map((s, i) => {
      const chips = s.chips ? `<span class="rchips">${counts(s.chips).map(([c, n]) => `<span class="rc"><img src="${layerThumb(c)}" alt="">${n > 1 ? `<i class="rx">${LTR(`×${n}`)}</i>` : ''}<small>${chipName(c)}</small></span>`).join('')}</span>` : '';
      return `<li${s.optional ? ' class="opt"' : ''}><span class="rn">${LTR(String(i + 1))}</span>${s.chips ? '' : `<span class="rp"><img src="${pic(s.pic)}" alt=""></span>`}
        <span class="rt"><b>${s.he}${s.optional ? `<em>${R.optional}</em>` : ''}</b><small>${s.sub}</small>${chips}</span></li>`;
    }).join('');
    (this.el.querySelector('.rmain') as HTMLElement).innerHTML = `<header><img src="${menuThumb(m.id)}" alt=""><h3>${m.he}</h3></header>
      <ol class="rsteps">${steps}</ol><p class="rtogo">${R.togo}</p><p class="rkeys">${R.keys}</p>`;
    (this.el.querySelector('.rmain') as HTMLElement).scrollTop = 0;
  }
}
