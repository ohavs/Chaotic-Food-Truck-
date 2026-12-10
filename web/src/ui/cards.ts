// The level-up cards (user s48, docs/research/07-levels.md): every level from 2 to 20, three big cards, one is picked
// for free. The sim draws them (S.save.cards[0].opts) and gives what the picked one brings (pickCard); this is only
// the screen. It opens by itself a moment after "level N!" pops (not during the staff meal or while another window
// is open), solo stops the clock while it's up (game.ts), "later" folds it into a badge under the shift panel, and the
// sign won't open the next shift before a card is chosen (it opens this screen instead: event cardAsk). Playing
// together, only the host picks (user s48); the others see the same cards with "the host chooses". Under the cards:
// what the level brings by itself (gulls, couriers, …) and what it opens on the tablet. The cards' bottoms line up
// (user s48: buttons on one line, always).
import { CARD_BY_ID, autoUnlocks, bonusMoney, type Card } from '../data/cards';
import { SUPPLIES, UPGRADES } from '../data/menu';
import { HE, LTR } from '../data/strings';
import type { Action, State } from '../sim/types';
import { menuThumb, productThumb, upgradeThumb } from '../view/thumbs';

const H = HE.cards;
/** Drawn icons (UI rule: no font glyphs): the kind ribbons, the badge, the level's own news. */
const SVG = {
  dish: '<svg viewBox="0 0 24 24"><path d="M4 13.5h16M5 13.5a7 7 0 0 1 14 0M4.5 16.5h15l-1.2 2.6H5.7z"/></svg>',
  gear: '<svg viewBox="0 0 24 24"><path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L3.8 17.2a1.6 1.6 0 0 0 2.3 2.3l5.5-5.5a4 4 0 0 0 5.4-5.4l-2.6 2.6-2.2-.4-.4-2.2z"/></svg>',
  bonus: '<svg viewBox="0 0 24 24"><rect x="4" y="10" width="16" height="10" rx="1.5"/><path d="M3 7h18v3H3zM12 7v13M12 7c-1.5-3-5-3.6-5-1.4C7 7 10 7 12 7zM12 7c1.5-3 5-3.6 5-1.4C17 7 14 7 12 7z"/></svg>',
  fan: '<svg viewBox="0 0 24 24"><rect x="3.2" y="6" width="8.5" height="12.5" rx="1.6" transform="rotate(-14 7.5 12)"/><rect x="12.3" y="6" width="8.5" height="12.5" rx="1.6" transform="rotate(14 16.5 12)"/><rect x="7.8" y="4.5" width="8.5" height="13" rx="1.6" class="fillme"/></svg>',
  tablet: '<svg viewBox="0 0 24 24"><rect x="5" y="3" width="14" height="18" rx="2.4"/><path d="M10 18h4"/></svg>',
};
const AUTO_ICON: Record<string, string> = {
  gulls: '<svg viewBox="0 0 24 24"><path d="M2.5 12c3-3 6-3 9.5 1 3.5-4 6.5-4 9.5-1"/><path d="M12 13v2"/></svg>',
  morning: '<svg viewBox="0 0 24 24"><circle cx="12" cy="15" r="4.2"/><path d="M3 19.5h18M12 5.5v2.5M5.2 9.2l1.8 1.8M18.8 9.2 17 11"/></svg>',
  allday: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.5"/><path d="M12 7v5.2l3.4 2"/></svg>',
  takeaway: '<svg viewBox="0 0 24 24"><path d="M5.5 8h13l-1 12.5h-11z"/><path d="M9 8V6.5a3 3 0 0 1 6 0V8"/></svg>',
  toilet: '<svg viewBox="0 0 24 24"><path d="M7 3.5h5v7H7zM5 10.5h13a6 6 0 0 1-6 6h-1a6 6 0 0 1-6-6zM9 16.5l-1 4h8l-1-4"/></svg>',
  courier: '<svg viewBox="0 0 24 24"><circle cx="6" cy="17.5" r="2.6"/><circle cx="18" cy="17.5" r="2.6"/><path d="M8.6 17.5h6.8l-2-7H9.8M15.4 10.5h2.6l1.2 4.4M4.5 9.5h5v4h-5z"/></svg>',
  ars: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.5"/><path d="M7.6 9.3l3 1.3M16.4 9.3l-3 1.3M8.6 16.5c2.2-1.8 4.6-1.8 6.8 0"/></svg>',
};
AUTO_ICON.ars2 = AUTO_ICON.ars3 = AUTO_ICON.ars;
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

/** A card's picture: the dish, the piece of equipment, or the bonus (a stack of coins with the amount, a carton). */
function picture(c: Card, lvl: number) {
  if (c.kind === 'dish' && c.dishes?.length) return `<img src="${menuThumb(c.dishes[0])}" alt="">`;
  if (c.kind === 'gear' && c.ups?.length) return `<img src="${upgradeThumb(c.ups[0])}" alt="">`;
  if (c.money) return `<div class="lcCash"><i></i><i></i><i></i><b>${H.cash(bonusMoney(c, lvl))}</b></div>`;
  if (c.gift?.length) return `<img src="${productThumb(c.gift[c.gift.length - 1] === 'cigs' ? 'cigs' : c.gift[0])}" alt="">`;
  return '';
}

export class LevelCards {
  open = false;
  private el: HTMLElement;
  private badge: HTMLElement;
  private shown = ''; // the round drawn on screen
  private seen = ''; // the last round that opened by itself
  private host = true;
  private opts: string[] = [];
  private holdUntil = 0; // "level N!" pops first
  private picking = false;

  constructor(parent: HTMLElement, badgeParent: HTMLElement, private send: (a: Action) => void, private onClose: () => void) {
    this.el = document.createElement('div');
    this.el.className = 'overlay click';
    this.el.id = 'lvlCards';
    parent.appendChild(this.el);
    this.el.addEventListener('mousedown', (e) => { if (e.target === this.el) this.close(true); });
    this.badge = document.createElement('button');
    this.badge.id = 'cardBadge';
    this.badge.className = 'glass click';
    badgeParent.insertBefore(this.badge, badgeParent.children[1] ?? null); // under the shift panel
    this.badge.onclick = () => this.show();
  }

  /** "Level N!" is on screen: the cards come right after it. */
  hold(ms: number) { this.holdUntil = performance.now() + ms; }

  /** Every frame. host = this chef may pick (solo, or the host); quiet = don't pop up by itself now. */
  update(S: State, host: boolean, quiet: boolean) {
    const r = S.save.cards?.[0], n = S.save.cards?.length ?? 0;
    const key = r?.opts?.length ? `${r.lvl}|${r.opts.join()}|${n}|${host ? 1 : 0}` : '';
    const bShow = !!key && !this.open;
    if (this.badge.classList.contains('show') !== bShow) this.badge.classList.toggle('show', bShow);
    if (!key) { if (this.open) this.close(true); this.shown = ''; return; }
    if (key !== this.shown) { this.shown = key; this.host = host; this.render(S); }
    if (bShow) {
      const t = `<i class="fan">${SVG.fan}</i><span><b>${H.badge}</b><small>${H.lvl(r!.lvl)}</small></span>${n > 1 ? `<em>${LTR(String(n))}</em>` : ''}`;
      if (this.badge.dataset.t !== t) { this.badge.dataset.t = t; this.badge.innerHTML = t; }
    }
    if (!this.open && key !== this.seen && !quiet && performance.now() > this.holdUntil) { this.seen = key; this.show(); }
  }

  private render(S: State) {
    const r = S.save.cards![0], lvl = r.lvl, n = S.save.cards!.length;
    this.opts = r.opts!;
    this.picking = false;
    const cards = this.opts.map((id, i) => {
      const c = CARD_BY_ID[id];
      if (!c) return '';
      const gifts = (c.gift ?? []).filter((g) => !(c.kind === 'bonus' && c.gift!.length === 1));
      const gift = gifts.length ? `<div class="lcGift" title="${esc(gifts.map((g) => SUPPLIES[g].he).join(', '))}"><span>${H.gift}</span><div class="gp">${gifts.map((g) => `<img src="${productThumb(g)}" alt="">`).join('')}</div></div>` : '';
      return `<div class="lcard k-${c.kind}" data-i="${i}" style="--d:${0.08 + i * 0.09}s">
        <div class="rib"><i>${SVG[c.kind]}</i>${H.kind[c.kind]}</div>
        <div class="pic">${picture(c, lvl)}</div>
        <h3>${esc(H.name[id] ?? id)}</h3><p>${esc(H.desc[id] ?? '')}</p>${gift}
        <button class="btn ${this.host ? 'go' : 'ghost'} pick" data-i="${i}"${this.host ? '' : ' disabled'}>${this.host ? `<kbd class="kc">${LTR(String(i + 1))}</kbd>${H.choose}` : H.hostChooses}</button>
      </div>`;
    }).join('');
    // what the level brings by itself, and what it opens on the tablet
    const auto = autoUnlocks(lvl).map((k) => `<div class="lcNew"><i>${AUTO_ICON[k]}</i><span><b>${H.auto[k][0]}</b><small>${H.auto[k][1]}</small></span></div>`);
    const SPEED_PIC: Record<string, string> = { grill: 'fastgrill', fryer: 'fryer2' };
    const tab = UPGRADES.filter((u) => !u.card && u.level === lvl && (!u.needs || UPGRADES.find((x) => x.id === u.needs)?.card || S.save.upgrades.includes(u.needs) || !!u.speed)).slice(0, 4)
      .map((u) => `<div class="lcNew tab"><img src="${upgradeThumb(u.speed ? SPEED_PIC[u.speed] ?? u.speed : u.id)}" alt=""><span><b>${esc(u.he)}</b><small><i class="ti">${SVG.tablet}</i>${H.tablet}</small></span></div>`);
    const news = [...auto, ...tab];
    this.el.innerHTML = `<div class="lcWrap">
      <header><h1>${H.title(lvl)}</h1><p>${this.host ? H.sub : H.subGuest}${n > 1 ? ` · <b>${H.more(n - 1)}</b>` : ''}</p></header>
      <div class="lcRow">${cards}</div>
      ${news.length ? `<div class="lcNews glass"><h4>${H.newHere}</h4><div class="lcNewRow">${news.join('')}</div></div>` : ''}
      <footer><button class="btn ghost later">${H.later}<kbd class="kc">Esc</kbd></button><small>${H.laterHint}</small></footer>
    </div>`;
    this.el.querySelectorAll<HTMLButtonElement>('button.pick').forEach((b) => { b.onclick = () => this.pick(+b.dataset.i!); });
    this.el.querySelectorAll<HTMLElement>('.lcard').forEach((c) => { c.onclick = (e) => { if (!(e.target as HTMLElement).closest('button')) this.pick(+c.dataset.i!); }; });
    this.el.querySelector<HTMLButtonElement>('.later')!.onclick = () => this.close(true);
  }

  /** The card at i (0-2): it lifts, the others fall away, then the sim gets it. */
  pick(i: number) {
    const id = this.opts[i];
    if (!this.open || !this.host || this.picking || !id) return;
    this.picking = true;
    this.el.classList.add('picking');
    this.el.querySelectorAll<HTMLElement>('.lcard').forEach((c) => c.classList.add(+c.dataset.i! === i ? 'won' : 'lost'));
    setTimeout(() => { this.send({ a: 'card', id }); this.el.classList.remove('picking'); }, 520);
  }
  /** 1 / 2 / 3 pick a card while it's open. */
  key(code: string): boolean {
    if (!this.open) return false;
    const m = /^(?:Digit|Numpad)([1-3])$/.exec(code);
    if (m) { this.pick(+m[1] - 1); return true; }
    return false;
  }
  show() {
    if (!this.shown) return;
    this.open = true;
    this.el.classList.add('show');
    this.badge.classList.remove('show');
    document.exitPointerLock();
  }
  close(relock = false) {
    if (!this.open) return;
    this.open = false;
    this.el.classList.remove('show', 'picking');
    if (relock) this.onClose();
  }
}
