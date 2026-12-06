// The staff meal's screens: the order kiosk (pick up to STAFF.maxItems dishes), the "who cooks?" draw reel, and the
// HUD panel (who cooks, your coins this meal, when the shift can be ended).
import { MENU, MENU_BY_ID } from '../data/menu';
import { STAFF } from '../data/tuning';
import { HE, LTR } from '../data/strings';
import type { Action, State } from '../sim/types';
import { menuThumb } from '../view/thumbs';
import { myCoins } from '../game/coins';

const $ = (s: string) => document.querySelector(s) as HTMLElement;
const esc = (t: string) => t.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const isMain = (id: string) => MENU_BY_ID[id]?.kind === 'burger' || MENU_BY_ID[id]?.kind === 'pita';
/** A gold coin, drawn (no glyph), with an optional number after it. */
export const coinIco = '<span class="scoin" aria-hidden="true"></span>';
const mmss = (s: number) => LTR(`${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`);

export class StaffUI {
  orderOpen = false;
  private pick: string[] = [];
  private level = 1;

  constructor(root: HTMLElement, private send: (a: Action) => void, private onClose: () => void) {
    const O = HE.staff;
    root.insertAdjacentHTML('beforeend', `
      <div id="staffHud" class="glass"><div class="sh1"><span class="sbadge">${O.title}</span><b class="txt"></b></div>
        <div class="sh2"><span class="mine">${coinIco}<b dir="ltr"></b><small>${O.coins}</small></span><span class="endT"></span></div></div>
      <div id="draw"><div class="reelcard"><h3>${O.drawing}</h3><div class="reel"><div class="strip"></div></div><p></p></div></div>
      <div class="overlay" id="order"><div class="ordercard">
        <header><div><h2>${O.orderTitle}</h2><small class="rule"></small><small class="legend"><i></i>${O.mainDot}</small></div><button class="btn ghost round click" data-oclose aria-label="x"><span class="xmark"></span></button></header>
        <div class="dishes"></div>
        <footer><div class="chosen"></div><small class="onote"></small><button class="btn go big click" id="oSend">${O.orderSend}</button></footer>
      </div></div>`);
    $('#order [data-oclose]').addEventListener('click', () => this.onClose());
    $('#oSend').addEventListener('click', () => {
      if (!this.pick.length) { this.note(O.orderEmpty); return; }
      this.send({ a: 'staffOrder', items: [...this.pick] });
      this.onClose();
    });
  }

  openOrder(S: State) {
    this.orderOpen = true; this.pick = []; this.level = S.save.level;
    $('#order .rule').textContent = HE.staff.orderRule(STAFF.maxItems, STAFF.maxMains);
    const list = $('#order .dishes');
    list.innerHTML = '';
    for (const m of MENU.filter((x) => x.level <= this.level)) {
      const el = document.createElement('button');
      el.className = `dish click${isMain(m.id) ? ' main' : ''}`;
      el.dataset.id = m.id;
      el.innerHTML = `<span class="pic"><img src="${menuThumb(m.id)}" alt=""></span><b>${esc(m.he)}</b><span class="n" dir="ltr"></span><span class="minus click" title="-"><i></i></span>`;
      el.addEventListener('click', (e) => {
        if ((e.target as HTMLElement).closest('.minus')) { this.remove(m.id); return; }
        this.add(m.id, el);
      });
      list.appendChild(el);
    }
    this.render();
    $('#order').classList.add('show');
    document.exitPointerLock?.();
  }
  closeOrder() { this.orderOpen = false; $('#order').classList.remove('show'); }

  private add(id: string, el: HTMLElement) {
    const O = HE.staff;
    if (this.pick.length >= STAFF.maxItems) { this.note(O.tooMany); this.shake(el); return; }
    if (isMain(id) && this.pick.filter(isMain).length >= STAFF.maxMains) { this.note(O.tooManyMains); this.shake(el); return; }
    this.pick.push(id);
    el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop');
    this.note('');
    this.render();
  }
  private remove(id: string) {
    const i = this.pick.lastIndexOf(id);
    if (i >= 0) this.pick.splice(i, 1);
    this.note('');
    this.render();
  }
  private shake(el: HTMLElement) { el.classList.remove('no'); void el.offsetWidth; el.classList.add('no'); }
  private note(t: string) { $('#order .onote').textContent = t; }
  private render() {
    document.querySelectorAll<HTMLElement>('#order .dish').forEach((el) => {
      const n = this.pick.filter((x) => x === el.dataset.id).length;
      el.classList.toggle('on', n > 0);
      (el.querySelector('.n') as HTMLElement).textContent = n ? `×${n}` : '';
    });
    $('#order .chosen').innerHTML = Array.from({ length: STAFF.maxItems }, (_, i) => {
      const id = this.pick[i];
      return id ? `<span class="slot full"><img src="${menuThumb(id)}" alt=""></span>` : '<span class="slot"></span>';
    }).join('');
    ($('#oSend') as HTMLButtonElement).disabled = !this.pick.length;
  }

  /** The draw: a reel of the crew's names spins and stops on the cook. */
  draw(names: string[], cook: string, mine: boolean, solo: boolean, done: () => void) {
    const el = $('#draw'), strip = el.querySelector('.strip') as HTMLElement, p = el.querySelector('p') as HTMLElement;
    const O = HE.staff;
    p.textContent = '';
    if (solo) { done(); return; }
    const reel: string[] = [];
    for (let i = 0; i < 14; i++) reel.push(names[i % names.length]);
    reel.push(cook);
    strip.innerHTML = reel.map((n) => `<span>${esc(n)}</span>`).join('');
    strip.style.transition = 'none'; strip.style.transform = 'translateY(0)';
    el.classList.add('show');
    void strip.offsetWidth;
    strip.style.transition = 'transform 2.6s cubic-bezier(.12,.75,.2,1)';
    strip.style.transform = `translateY(${-(reel.length - 1) * 56}px)`;
    setTimeout(() => { p.textContent = mine ? O.cookMe : O.cookIs(cook); el.classList.add('done'); }, 2700);
    setTimeout(() => { el.classList.remove('show', 'done'); done(); }, 4300);
  }

  private sig = '';
  update(S: State, me: string) {
    const hud = $('#staffHud'), sf = S.staff, on = S.phase === 'staff' && !!sf;
    hud.style.display = on ? 'block' : 'none';
    document.getElementById('ui')?.classList.toggle('staffOn', on);
    if (!on || !sf) return;
    const O = HE.staff, cook = S.players.find((p) => p.id === sf.cook);
    const left = Math.max(0, STAFF.skipAfter - sf.t);
    const votes = sf.votes.length;
    const end = sf.sub === 'end' ? O.end2 : left > 0 ? O.endIn(mmss(left)) : S.players.length > 1 && votes ? O.votes(votes, S.players.length) : O.endReady;
    const sig = `${cook?.name}|${sf.coins[me] ?? 0}|${end}|${sf.cook === me}`;
    if (sig === this.sig) return;
    this.sig = sig;
    (hud.querySelector('.sh1 b') as HTMLElement).textContent = `${O.cook}: ${sf.cook === me ? O.you : cook?.name ?? ''}`;
    (hud.querySelector('.mine b') as HTMLElement).textContent = String(sf.coins[me] ?? 0);
    const et = hud.querySelector('.endT') as HTMLElement;
    et.textContent = end; et.classList.toggle('ready', left <= 0);
  }
  /** Your coins (all meals so far), for the summary. */
  total() { return myCoins(); }
}
