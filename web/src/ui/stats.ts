// The stats window (Q, or the button on the shift panel; user s38): level + money left the HUD and live here with
// the rest of the numbers: the truck (level with its xp bar and what the next level unlocks, money, rating), this
// shift (served, walked off, income, tips, spent, the shift's stars) and every chef's points this shift (the same
// points as the podium, S.pstats). Like the other windows (pocket, recipes) it frees the mouse and Esc closes it.
import { UPGRADES } from '../data/menu';
import { autoUnlocks } from '../data/cards';
import { HE, LTR } from '../data/strings';
import { SCORE, TUNING } from '../data/tuning';
import { shiftStars } from '../sim/sim';
import { SCORE_KEYS, pointsOf } from '../sim/score';
import type { PStat, State } from '../sim/types';
import { CHART_SVG } from './shiftbar';
import { stars } from './ui';

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const money = (n: number) => LTR(`${n < 0 ? '−' : ''}$${Math.abs(n).toLocaleString('en-US')}`);
/** This shift's tiles: drawn icons (UI rule: no font glyphs in circles). */
const ICONS = {
  served: '<svg viewBox="0 0 24 24"><path d="M3 18h18M5 18a7 7 0 0 1 14 0M12 9V7M10 7h4"/></svg>',
  lost: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.5"/><path d="M8 9.2l2.6 1.1M16 9.2l-2.6 1.1M8.5 16.6c2-1.9 5-1.9 7 0"/></svg>',
  income: '<svg viewBox="0 0 24 24"><rect x="3" y="7" width="18" height="11" rx="2"/><circle cx="12" cy="12.5" r="2.6"/><path d="M6.5 10v5M17.5 10v5"/></svg>',
  tips: '<svg viewBox="0 0 24 24"><ellipse cx="12" cy="7" rx="6.5" ry="2.6"/><path d="M5.5 7v4.4c0 1.4 2.9 2.6 6.5 2.6s6.5-1.2 6.5-2.6V7M5.5 11.4v4.4c0 1.4 2.9 2.6 6.5 2.6s6.5-1.2 6.5-2.6v-4.4"/></svg>',
  spent: '<svg viewBox="0 0 24 24"><path d="M3 5h2.6l2.1 10h10.1l2.1-7H6.6"/><circle cx="9" cy="19" r="1.5"/><circle cx="16.5" cy="19" r="1.5"/></svg>',
  stars: '<svg viewBox="0 0 24 24"><path class="fillme" d="M12 3.6l2.6 5.3 5.8.8-4.2 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.2-4.1 5.8-.8z"/></svg>',
};
/** What a chef did most this shift (by points), for their row. */
function bestOf(ps: PStat | undefined) {
  if (!ps) return '';
  let best = '', top = 0;
  for (const k of SCORE_KEYS) { const n = ps[k] ?? 0, v = n * SCORE[k]; if (v > top) { top = v; best = `${LTR(String(n))} ${HE.score.k[k]}`; } }
  return best;
}

export class StatsPanel {
  open = false;
  private el: HTMLElement;
  private sig = '';
  private me = '';

  constructor(parent: HTMLElement, private onClose: () => void) {
    this.el = document.createElement('div');
    this.el.className = 'overlay click';
    this.el.id = 'statsP';
    this.el.innerHTML = `<div class="sheet glass statsheet"><h2><span class="pth"><i class="hgi">${CHART_SVG}</i>${HE.stats.title}<small class="sday"></small></span><button class="btn ghost round" data-x><i class="ico" style="--i:url(${new URL('./assets/icons/cross.png', document.baseURI).href})"></i></button></h2><div class="stbody"></div><p class="phint"><kbd class="kc">Q</kbd> ${HE.stats.hint}</p></div>`;
    parent.appendChild(this.el);
    this.el.querySelector<HTMLElement>('[data-x]')!.onclick = () => this.close(true);
    this.el.addEventListener('mousedown', (e) => { if (e.target === this.el) this.close(true); });
  }

  toggle(S: State, me: string) { if (this.open) this.close(true); else this.show(S, me); }
  show(S: State, me: string) {
    this.open = true; this.sig = ''; this.me = me;
    this.el.classList.add('show');
    document.exitPointerLock();
    this.update(S, me);
  }
  close(relock = false) {
    if (!this.open) return;
    this.open = false;
    this.el.classList.remove('show');
    if (relock) this.onClose();
  }

  update(S: State, me: string) {
    if (!this.open) return;
    this.me = me;
    const sv = S.save, sh = S.shift, ps = S.pstats ?? {};
    const sig = `${sv.money}|${sv.level}|${sv.xp}|${sv.rep}|${sv.reviews?.length}|${sv.day}|${S.phase}|${sv.shiftType}|${JSON.stringify(sh)}|${JSON.stringify(ps)}|${S.players.map((p) => p.id + p.name).join()}`;
    if (sig === this.sig) return;
    this.sig = sig;
    const T = HE.stats;
    this.el.querySelector('.sday')!.innerHTML = `${HE.hud.day} ${LTR(String(sv.day))} · ${HE.tablet.shiftNames[sv.shiftType ?? 'evening']?.[0] ?? ''}`;
    // the truck: level (ring + xp bar + what the next level unlocks), money, rating
    const max = sv.level >= TUNING.maxLevel, need = TUNING.xpFor(sv.level), k = max ? 1 : Math.min(1, sv.xp / need);
    const nextL = sv.level + 1, unl = [HE.cards.nextCard, ...autoUnlocks(nextL).map((k) => HE.cards.auto[k][0]), ...UPGRADES.filter((u) => !u.card && u.level === nextL).map((u) => u.he)]; // (user s48) a card to choose, then the rest
    const nextTxt = max || !unl.length ? '' : `<small class="nx"><b>${T.next}:</b> ${unl.slice(0, 3).map(esc).join(' · ')}${unl.length > 3 ? ` ${T.more(unl.length - 3)}` : ''}</small>`;
    const profit = sh.income + sh.tips - sh.spent, nrev = sv.reviews?.length ?? 0;
    const truck = `<div class="sttruck">
      <div class="stc lvl"><div class="ring" style="--k:${k.toFixed(3)}"><b>${sv.level}<small>${T.level}</small></b></div>
        <div class="tx"><span class="lb">${T.xp}</span><div class="xpbar"><i style="width:${(k * 100).toFixed(1)}%"></i></div><small>${max ? T.maxed : T.xpLeft(Math.max(0, need - sv.xp), nextL)}</small>${nextTxt}</div></div>
      <div class="stc cash"><span class="bigcoin">$</span><div class="tx"><span class="lb">${T.money}</span><b class="num">${money(sv.money)}</b><small>${T.profit(profit)}</small></div></div>
      <div class="stc rate"><div class="tx"><span class="lb">${T.rating}</span><b class="num">${LTR(sv.rep.toFixed(1))}</b><span class="stx">${stars(sv.rep)}</span><small>${nrev ? T.reviewsN(nrev) : ''}</small><small>${T.ratingWhy}</small></div></div>
    </div>`;
    // this shift
    const started = S.phase !== 'prep' || sh.served + sh.lost + sh.spent > 0;
    const avg = shiftStars(S);
    const tiles: [keyof typeof ICONS, string, string][] = [
      ['served', String(sh.served), T.served], ['lost', String(sh.lost), T.lost], ['income', money(sh.income), T.income],
      ['tips', money(sh.tips), T.tips], ['spent', money(-sh.spent), T.spent], ['stars', avg ? avg.toFixed(1) : '–', T.stars],
    ];
    const shift = `<h4>${T.shift}</h4>${started ? '' : `<p class="stnote">${T.notYet}</p>`}<div class="stgrid">${tiles.map(([id, v, n]) =>
      `<div class="sttile t-${id}"><i class="si">${ICONS[id]}</i><span><b class="num">${id === 'served' || id === 'lost' || id === 'stars' ? LTR(v) : v}</b><small>${n}</small></span></div>`).join('')}</div>`;
    // the crew's points this shift (humans; also ones who left)
    const ids = [...new Set([...S.players.filter((p) => !p.bot).map((p) => p.id), ...Object.keys(ps)])];
    const rows = ids.map((id) => {
      const p = S.players.find((q) => q.id === id), st = ps[id];
      return { id, n: p?.name ?? st?.n ?? '', c: p?.color ?? st?.c ?? 0xffffff, pts: st ? pointsOf(st) : 0, gone: !p, best: bestOf(st) };
    }).sort((a, b) => b.pts - a.pts);
    const crew = `<h4>${T.crew}</h4><div class="strank">${rows.map((r, i) => `<div class="sr${r.id === this.me ? ' me' : ''}${r.gone ? ' gone' : ''}">
      <i class="rk">${i + 1}</i><i class="dot" style="background:#${r.c.toString(16).padStart(6, '0')}"></i>
      <span class="nm"><b>${esc(r.n)}${r.id === this.me ? ` <em>${T.me}</em>` : ''}${r.gone ? ` <em>${T.left}</em>` : ''}</b>${r.best ? `<small>${r.best}</small>` : ''}</span>
      <span class="pts"><b class="num">${LTR(String(r.pts))}</b><small>${HE.score.pts}</small></span></div>`).join('')}</div>`;
    this.el.querySelector('.stbody')!.innerHTML = truck + shift + crew;
  }
}
