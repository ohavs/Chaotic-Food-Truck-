// The player's origin (user s5): picked in the locker, shown as a flag on the locker door, and the hook for the
// customers' origin-aimed curses (`HE.curses.byOrigin` in strings.ts, empty: the user writes those lines himself).
// Every flag is drawn here as a small SVG (UI rule s10: drawn, never font glyphs).

export interface Origin { id: string; he: string; flag: string /* SVG body, viewBox 0 0 30 20 */ }

const h3 = (a: string, b: string, c: string) => `<rect width="30" height="20" fill="${c}"/><rect width="30" height="13.34" fill="${b}"/><rect width="30" height="6.67" fill="${a}"/>`;
const v3 = (a: string, b: string, c: string) => `<rect width="30" height="20" fill="${c}"/><rect width="20" height="20" fill="${b}"/><rect width="10" height="20" fill="${a}"/>`;
const star = (cx: number, cy: number, r: number, fill: string, stroke = '') => {
  const p = Array.from({ length: 10 }, (_, i) => { const a = -Math.PI / 2 + i * Math.PI / 5, k = i % 2 ? r * 0.42 : r; return `${(cx + Math.cos(a) * k).toFixed(2)},${(cy + Math.sin(a) * k).toFixed(2)}`; }).join(' ');
  return stroke ? `<polygon points="${p}" fill="none" stroke="${stroke}" stroke-width="0.9" stroke-linejoin="round"/>` : `<polygon points="${p}" fill="${fill}"/>`;
};
const crescent = (cx: number, cy: number, r: number, fill: string, bg: string, dx = 0.32) => `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${fill}"/><circle cx="${cx + r * dx}" cy="${cy}" r="${r * 0.82}" fill="${bg}"/>`;

export const ORIGINS: Origin[] = [
  { id: '', he: 'לא בוחר', flag: `<rect width="30" height="20" fill="#e7e9ef"/><circle cx="15" cy="10" r="5.5" fill="none" stroke="#9aa3b5" stroke-width="1.4" stroke-dasharray="2.2 1.6"/>` },
  { id: 'il', he: 'צבר', flag: `<rect width="30" height="20" fill="#fff"/><rect y="2" width="30" height="2.4" fill="#0038b8"/><rect y="15.6" width="30" height="2.4" fill="#0038b8"/><polygon points="15,5.4 18.9,12.1 11.1,12.1" fill="none" stroke="#0038b8" stroke-width="0.9"/><polygon points="15,14.6 18.9,7.9 11.1,7.9" fill="none" stroke="#0038b8" stroke-width="0.9"/>` },
  { id: 'ma', he: 'מרוקאי', flag: `<rect width="30" height="20" fill="#c1272d"/>${star(15, 10.4, 5, '', '#006233')}` },
  { id: 'iq', he: 'עיראקי', flag: `${h3('#ce1126', '#ffffff', '#000000')}<path d="M10.5 10.6 q2-1.6 3 0 t3 0 t3 0" fill="none" stroke="#007a3d" stroke-width="0.9"/>` },
  { id: 'ye', he: 'תימני', flag: h3('#ce1126', '#ffffff', '#000000') },
  { id: 'ir', he: 'פרסי', flag: `${h3('#239f40', '#ffffff', '#da0000')}<circle cx="15" cy="10" r="1.8" fill="none" stroke="#da0000" stroke-width="0.8"/>` },
  { id: 'ku', he: 'כורדי', flag: `${h3('#ed2024', '#ffffff', '#278e43')}<circle cx="15" cy="10" r="2.5" fill="#febd11"/>` },
  { id: 'tn', he: 'תוניסאי', flag: `<rect width="30" height="20" fill="#e70013"/><circle cx="15" cy="10" r="5" fill="#fff"/>${crescent(14.6, 10, 3.6, '#e70013', '#fff', 0.3)}${star(16.2, 10, 1.6, '#e70013')}` },
  { id: 'ly', he: 'לובי', flag: `<rect width="30" height="20" fill="#239e46"/><rect width="30" height="15" fill="#000"/><rect width="30" height="5" fill="#e70013"/>${crescent(14.4, 10, 2.6, '#fff', '#000', 0.35)}${star(16.6, 10, 1.1, '#fff')}` },
  { id: 'eg', he: 'מצרי', flag: `${h3('#ce1126', '#ffffff', '#000000')}<circle cx="15" cy="10" r="1.6" fill="#c09300"/>` },
  { id: 'tr', he: 'טורקי', flag: `<rect width="30" height="20" fill="#e30a17"/>${crescent(12, 10, 5, '#fff', '#e30a17', 0.26)}${star(17.4, 10, 2.2, '#fff')}` },
  { id: 'pl', he: 'פולני', flag: `<rect width="30" height="20" fill="#dc143c"/><rect width="30" height="10" fill="#fff"/>` },
  { id: 'ro', he: 'רומני', flag: v3('#002b7f', '#fcd116', '#ce1126') },
  { id: 'hu', he: 'הונגרי', flag: h3('#ce2939', '#ffffff', '#477050') },
  { id: 'ru', he: 'רוסי', flag: h3('#ffffff', '#0039a6', '#d52b1e') },
  { id: 'ua', he: 'אוקראיני', flag: `<rect width="30" height="20" fill="#ffd700"/><rect width="30" height="10" fill="#0057b7"/>` },
  { id: 'ge', he: 'גרוזיני', flag: `<rect width="30" height="20" fill="#fff"/><rect x="13" width="4" height="20" fill="#e8112d"/><rect y="8" width="30" height="4" fill="#e8112d"/>${[[6, 4], [24, 4], [6, 16], [24, 16]].map(([x, y]) => `<rect x="${x - 1.6}" y="${y - 0.45}" width="3.2" height="0.9" fill="#e8112d"/><rect x="${x - 0.45}" y="${y - 1.6}" width="0.9" height="3.2" fill="#e8112d"/>`).join('')}` },
  { id: 'uz', he: 'בוכרי', flag: `${h3('#0099b5', '#ffffff', '#1eb53a')}<rect y="6.4" width="30" height="0.6" fill="#ce1126"/><rect y="13" width="30" height="0.6" fill="#ce1126"/>${crescent(4.6, 3.3, 2.1, '#fff', '#0099b5', 0.35)}` },
  { id: 'et', he: 'אתיופי', flag: `${h3('#078930', '#fcdd09', '#da121a')}<circle cx="15" cy="10" r="4.2" fill="#0f47af"/>${star(15, 10.2, 3, '', '#fcdd09')}` },
  { id: 'fr', he: 'צרפתי', flag: v3('#0055a4', '#ffffff', '#ef4135') },
  { id: 'us', he: 'אמריקאי', flag: `<rect width="30" height="20" fill="#fff"/>${Array.from({ length: 7 }, (_, i) => `<rect y="${(i * 2 * 20 / 13).toFixed(2)}" width="30" height="${(20 / 13).toFixed(2)}" fill="#b22234"/>`).join('')}<rect width="12" height="10.77" fill="#3c3b6e"/>${Array.from({ length: 12 }, (_, i) => `<circle cx="${1.6 + (i % 4) * 2.9}" cy="${1.8 + Math.floor(i / 4) * 3.4}" r="0.55" fill="#fff"/>`).join('')}` },
  { id: 'ar', he: 'ארגנטינאי', flag: `${h3('#74acdf', '#ffffff', '#74acdf')}<circle cx="15" cy="10" r="2" fill="#f6b40e"/>` },
  { id: 'br', he: 'ברזילאי', flag: `<rect width="30" height="20" fill="#009c3b"/><polygon points="15,2.2 27.4,10 15,17.8 2.6,10" fill="#ffdf00"/><circle cx="15" cy="10" r="4" fill="#002776"/>` },
  { id: 'in', he: 'הודי', flag: `${h3('#ff9933', '#ffffff', '#138808')}<circle cx="15" cy="10" r="2.4" fill="none" stroke="#000080" stroke-width="0.6"/>` },
  { id: 'dr', he: 'דרוזי', flag: `<rect width="30" height="20" fill="#fff"/><rect width="30" height="16" fill="#0055a4"/><rect width="30" height="12" fill="#ffd700"/><rect width="30" height="8" fill="#e30a17"/><rect width="30" height="4" fill="#1b8e3c"/>` },
  { id: 'mix', he: 'מעורב', flag: `<rect width="30" height="20" fill="#ffc93c"/><polygon points="0,0 30,0 0,20" fill="#3b7bff"/><circle cx="15" cy="10" r="3.2" fill="#ff5fa8"/>` },
];
export const ORIGIN_BY_ID: Record<string, Origin> = Object.fromEntries(ORIGINS.map((o) => [o.id, o]));
export const isOrigin = (id: unknown): id is string => typeof id === 'string' && id in ORIGIN_BY_ID;

/** The whole SVG of a flag (for <img src> / innerHTML / drawing on a canvas). */
export const flagSvg = (id: string) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 30 20" width="60" height="40" preserveAspectRatio="xMidYMid slice">${(ORIGIN_BY_ID[id] ?? ORIGINS[0]).flag}</svg>`;
export const flagUrl = (id: string) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(flagSvg(id))}`;
