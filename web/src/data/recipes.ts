// How each dish is made, step by step (user s34: the non-burger dishes were unclear in the original). Pure data built
// from the menu: a dish's kind decides the steps, its layers what goes in (any order). The texts are in strings.ts
// (HE.recipe); ui/recipe.ts draws the window (click a dish on an order ticket, or B).
import { FLAVORS, FRY_SUPPLY, type Layer, type MenuItem, type Supply } from './menu';
import { HE } from './strings';
import { TUNING } from './tuning';
import type { Item } from '../sim/types';

/** What a step shows: an item, a layer / pita / bun, a finished dish, or the layers that go in (any order; the UI groups repeats). */
export type Pic = { item: Item } | { layer: Layer | 'bun' | 'pita' } | { menu: string } | { product: Supply } | { basket: boolean }; // basket: full or empty
export interface Step { pic: Pic; he: string; sub: string; chips?: (Layer | 'bun' | 'pita')[]; optional?: boolean }

const raw: Item = { t: 'meat', what: 'patty', s1: 0, s2: 0 };
const done: Item = { t: 'meat', what: 'patty', s1: TUNING.pattyCook, s2: TUNING.pattyCook };
const tray = (id: string): Item => ({ t: 'order', tk: 12, want: [id], items: [] });

export function recipeSteps(m: MenuItem): Step[] {
  const R = HE.recipe, L = m.layers ?? [];
  const last: Step = { pic: { item: tray(m.id) }, he: R.tray, sub: R.traySub };
  switch (m.kind) {
    case 'burger': {
      const n = L.filter((l) => l === 'patty').length;
      const steps: Step[] = [
        { pic: { item: { t: 'kit', s: 'patties', n: 12 } }, he: R.grill(n), sub: L.includes('bacon') ? `${R.grillSub} ${R.bacon}` : R.grillSub },
        { pic: { item: done }, he: R.flip, sub: R.flipSub },
        { pic: { item: { t: 'paper' } }, he: R.paper, sub: R.paperSub },
        { pic: { layer: 'bun' }, he: R.bun, sub: R.bunSub },
        { pic: { layer: L[0] ?? 'bun' }, he: R.build, sub: R.buildSub, chips: L },
        { pic: { menu: m.id }, he: R.wrap, sub: R.wrapSub },
      ];
      return [...steps, last];
    }
    case 'pita': {
      const steps: Step[] = [];
      if (L.includes('falafel')) steps.push({ pic: { item: { t: 'kit', s: 'falafelmix', n: 6 } }, he: R.balls, sub: R.ballsSub });
      if (L.includes('shawarma')) steps.push({ pic: { item: { t: 'vessel', m: 'spit', n: TUNING.shaveBatch, burnt: false } }, he: R.spit, sub: R.spitSub });
      steps.push(
        { pic: { layer: 'pita' }, he: R.pita, sub: R.pitaSub },
        { pic: { layer: L[0] ?? 'pita' }, he: R.fill, sub: L.includes('eggplant') ? `${R.fillSub} ${R.sabich}` : R.fillSub, chips: L },
        { pic: { menu: m.id }, he: R.wrapPita, sub: R.wrapPitaSub },
      );
      return [...steps, last];
    }
    case 'fries': {
      const f = m.fry ?? 'fries', n = f === 'nuggets' ? TUNING.nuggetsPortions : f === 'rings' ? TUNING.ringsPortions : TUNING.portionsPerBasket;
      const [fry, frySub] = R.fryKind[f];
      return [
        { pic: { item: { t: 'kit', s: FRY_SUPPLY[f] as 'fries', n: 8 } }, he: fry, sub: frySub },
        { pic: { item: { t: 'vessel', m: 'fryer0', n, burnt: false, ...(f !== 'fries' ? { f } : {}) } }, he: R.fryUp, sub: R.fryUpSub(n) },
        { pic: { menu: m.id }, he: R.fryBox, sub: R.fryBoxSub },
        last,
      ];
    }
    case 'shake':
      return [
        { pic: { item: { t: 'cup', ice: false, flavor: null, fill: 0 } }, he: R.cup, sub: R.shakeCupSub },
        { pic: { menu: m.id }, he: R.shake, sub: R.shakeSub },
        last,
      ];
    case 'drink':
      return [
        { pic: { item: { t: 'cup', ice: false, flavor: null, fill: 0 } }, he: R.cup, sub: R.cupSub },
        { pic: { item: { t: 'cup', ice: true, flavor: null, fill: 0 } }, he: R.ice, sub: R.iceSub },
        { pic: { menu: m.id }, he: R.pour(FLAVORS[m.flavor!].he), sub: R.pourSub },
        last,
      ];
    case 'icecream':
      return [
        { pic: { item: { t: 'cone', flavor: null, fill: 0 } }, he: R.cone, sub: R.coneSub },
        { pic: { menu: m.id }, he: R.soft(FLAVORS[m.flavor!].he), sub: R.softSub },
        last,
      ];
  }
}
