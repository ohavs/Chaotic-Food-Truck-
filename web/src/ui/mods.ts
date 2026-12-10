// Order changes on screen (user s46): a line of an order (`cheese:+bacon,-pickles`) shows its dish plus its changes,
// as small red / green words (tickets, the register) or as picture chips (the customer's bubble): the ingredient
// with a red slash = without it, with a green plus = one more / add it.
import { lineMenu, modLabel, modsOf } from '../data/menu';
import { modThumb } from '../view/thumbs';

/** The changes as small words under a dish's name (empty when it has none). */
export function modsText(line: string): string {
  const ms = modsOf(line), base = lineMenu(line);
  return ms.length ? `<small class="md">${ms.map((x) => `<span class="${x.add ? 'ad' : 'wo'}">${modLabel(x, base)}</span>`).join('')}</small>` : '';
}
/** The changes as picture chips. */
export function modChips(line: string): string {
  return modsOf(line).map((x) => `<span class="mchip ${x.add ? 'ad' : 'wo'}"><img src="${modThumb(x.l)}" alt=""><i></i></span>`).join('');
}
