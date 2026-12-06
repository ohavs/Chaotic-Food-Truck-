// Chef looks (customization): Quaternius Ultimate Modular Men / Women (CC0), packed by tools/pack_modular.mjs into
// public/assets/chars/modular/<m|f>_<outfit>.glb. A look mixes parts of different outfits: head (any body type — the
// heads share the neck / head bones), top / legs / feet (same body type only), plus colours and goofy proportions.
// Plain JSON: it is saved on this device (`cft-look`) and travels in the game state (Player.look) to every browser.

export type BodyType = 'm' | 'f';
export type Part = 'head' | 'top' | 'legs' | 'feet';
export const PARTS: Part[] = ['head', 'top', 'legs', 'feet'];

export interface Look {
  body: BodyType;
  head: string; top: string; legs: string; feet: string; // outfit file ids, e.g. 'm_worker'
  skin: number; hair: number; // palette indices
  tint: { top: number; legs: number; feet: number }; // -1 = the outfit's own colours
  height: number; // ×, goofy range
  headSize: number; // ×, goofy range
}

/** Outfit file id → Hebrew name. */
export const OUTFITS: Record<BodyType, Record<string, string>> = {
  m: {
    m_casual_hoodie: 'קפוצ\'ון', m_casual_2: 'יום-יום', m_beach: 'חוף', m_worker: 'פועל', m_farmer: 'חקלאי', m_punk: 'פאנקיסט',
    m_suit: 'חליפה', m_adventurer: 'הרפתקן', m_swat: 'לוחם', m_spacesuit: 'אסטרונאוט', m_king: 'מלך',
  },
  f: {
    f_casual: 'יום-יום', f_formal: 'ערב', f_worker: 'פועלת', f_punk: 'פאנקיסטית', f_suit: 'חליפה', f_adventurer: 'הרפתקנית',
    f_soldier: 'חיילת', f_scifi: 'חללית', f_medieval: 'אבירה', f_witch: 'מכשפה',
  },
};
/** Measured in the bind pose (metres of the source model): where each outfit's trousers end and its shoes reach.
 *  Trousers ending above the shoes' top would leave a see-through gap at the ankle, so such pairs aren't allowed. */
const FIT: Record<string, [legsLo: number, feetHi: number]> = {
  m_casual_hoodie: [0.111, 0.141], m_casual_2: [0.116, 0.245], m_beach: [0.141, 0.162], m_worker: [0.122, 0.274], m_farmer: [0.110, 0.215],
  m_punk: [0.104, 0.204], m_suit: [0.122, 0.174], m_adventurer: [0.122, 0.222], m_swat: [0.204, 0.292], m_spacesuit: [0.205, 0.277], m_king: [0.128, 0.229],
  f_casual: [0.135, 0.186], f_formal: [0.168, 0.185], f_worker: [0.133, 0.200], f_punk: [0.350, 0.430], f_suit: [0.126, 0.195],
  f_adventurer: [0.343, 0.444], f_soldier: [0.314, 0.438], f_scifi: [0.407, 0.523], f_medieval: [0.321, 0.460], f_witch: [0.368, 0.458],
};
/** Do these trousers and shoes meet without a gap? */
export const fits = (legs: string, feet: string) => (FIT[feet]?.[1] ?? 1) >= (FIT[legs]?.[0] ?? 0) + 0.008;
/** Makes legs + feet meet: keeps the part just picked (`keep`) and swaps the other for the nearest one that fits
 *  (its own outfit first). */
export function fixFit(l: Look, keep: 'legs' | 'feet' = 'legs'): Look {
  if (fits(l.legs, l.feet)) return l;
  const own = Object.keys(OUTFITS[l.body]);
  if (keep === 'legs') {
    const pick = fits(l.legs, l.legs) ? l.legs : own.filter((f) => fits(l.legs, f)).sort((a, b) => FIT[a][1] - FIT[b][1])[0];
    return { ...l, feet: pick ?? l.legs };
  }
  const pick = fits(l.feet, l.feet) ? l.feet : own.filter((g) => fits(g, l.feet)).sort((a, b) => FIT[b][0] - FIT[a][0])[0];
  return { ...l, legs: pick ?? l.feet };
}

export const ALL_OUTFITS = [...Object.keys(OUTFITS.m), ...Object.keys(OUTFITS.f)];
export const outfitName = (id: string) => OUTFITS.m[id] ?? OUTFITS.f[id] ?? id;

export const SKINS = ['#f6d7b8', '#f1c9a5', '#eac096', '#d6a57a', '#c68e5e', '#b57d52', '#8d5a36', '#5e3a22', '#7fd36a', '#7ab8ff'];
export const HAIRS = ['#1d1410', '#3b2414', '#6b4423', '#a7742f', '#e2c06b', '#e8e2d6', '#8a8a8a', '#b8432c', '#ff5fa8', '#3fb8ff', '#6ee07a', '#9b5cff'];
export const TINTS = ['#ffffff', '#23263a', '#e5372b', '#ff8a2b', '#ffc93c', '#35c46a', '#19b3a3', '#3b7bff', '#8a5cff', '#ff5fa8', '#8b5a2b', '#9aa3b5'];
export const HEIGHT = { min: 0.8, max: 1.25 };
export const HEAD = { min: 0.85, max: 1.9 };

/** Default looks, one per player slot (so a fresh crew isn't four twins). */
export const DEFAULT_LOOKS: Look[] = [
  { body: 'm', head: 'm_casual_2', top: 'm_casual_2', legs: 'm_casual_2', feet: 'm_casual_2', skin: 1, hair: 1, tint: { top: -1, legs: -1, feet: -1 }, height: 1, headSize: 1 },
  { body: 'f', head: 'f_casual', top: 'f_casual', legs: 'f_casual', feet: 'f_casual', skin: 3, hair: 0, tint: { top: -1, legs: -1, feet: -1 }, height: 1, headSize: 1 },
  { body: 'm', head: 'm_beach', top: 'm_beach', legs: 'm_beach', feet: 'm_beach', skin: 5, hair: 0, tint: { top: -1, legs: -1, feet: -1 }, height: 1, headSize: 1 },
  { body: 'f', head: 'f_punk', top: 'f_worker', legs: 'f_punk', feet: 'f_punk', skin: 2, hair: 7, tint: { top: -1, legs: -1, feet: -1 }, height: 1, headSize: 1 },
];
export const defaultLook = (slot = 0) => clone(DEFAULT_LOOKS[((slot % 4) + 4) % 4]);
export const clone = (l: Look): Look => ({ ...l, tint: { ...l.tint } });

const num = (v: unknown, lo: number, hi: number, d: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d);
const idx = (v: unknown, n: number, d: number) => (Number.isInteger(v) && (v as number) >= -1 && (v as number) < n ? (v as number) : d);

/** Any JSON → a valid look (bad / missing fields fall back to the slot's default). Used for saves and network input. */
export function cleanLook(x: unknown, slot = 0): Look {
  const d = defaultLook(slot), o = (x ?? {}) as Partial<Look>;
  const body: BodyType = o.body === 'f' || o.body === 'm' ? o.body : d.body;
  const own = (v: unknown) => (typeof v === 'string' && v in OUTFITS[body] ? v : Object.keys(OUTFITS[body])[0]);
  const t = (o.tint ?? {}) as Partial<Look['tint']>;
  return fixFit({
    body,
    head: typeof o.head === 'string' && ALL_OUTFITS.includes(o.head) ? o.head : own(undefined),
    top: own(o.top), legs: own(o.legs), feet: own(o.feet),
    skin: Math.max(0, idx(o.skin, SKINS.length, d.skin)), hair: Math.max(0, idx(o.hair, HAIRS.length, d.hair)),
    tint: { top: idx(t.top, TINTS.length, -1), legs: idx(t.legs, TINTS.length, -1), feet: idx(t.feet, TINTS.length, -1) },
    height: num(o.height, HEIGHT.min, HEIGHT.max, 1), headSize: num(o.headSize, HEAD.min, HEAD.max, 1),
  });
}

/** Switching body type keeps the head and colours, and takes the matching parts of the same outfit when it exists. */
export function withBody(l: Look, body: BodyType): Look {
  if (l.body === body) return l;
  const first = Object.keys(OUTFITS[body])[0];
  const swap = (id: string) => { const k = `${body}_${id.slice(2)}`; return k in OUTFITS[body] ? k : first; };
  return fixFit({ ...l, body, top: swap(l.top), legs: swap(l.legs), feet: swap(l.feet), tint: { ...l.tint } });
}

/** "Goofy dice": a random look, any mix. */
export function randomLook(): Look {
  const r = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)];
  const body: BodyType = Math.random() < 0.5 ? 'm' : 'f', own = Object.keys(OUTFITS[body]);
  const tint = () => (Math.random() < 0.45 ? -1 : Math.floor(Math.random() * TINTS.length));
  const wild = Math.random() < 0.35;
  return fixFit({
    body, head: r(ALL_OUTFITS), top: r(own), legs: r(own), feet: r(own),
    skin: Math.floor(Math.random() * SKINS.length), hair: Math.floor(Math.random() * HAIRS.length),
    tint: { top: tint(), legs: tint(), feet: tint() },
    height: wild ? HEIGHT.min + Math.random() * (HEIGHT.max - HEIGHT.min) : 0.95 + Math.random() * 0.1,
    headSize: wild ? 1 + Math.random() * (HEAD.max - 1) : 1,
  }, Math.random() < 0.5 ? 'legs' : 'feet');
}

/** The GLB files a look needs (+ the clips of its body type). */
export const lookFiles = (l: Look) => [...new Set([l.head, l.top, l.legs, l.feet, `anims_${l.body}`])];

const LOOK_KEY = 'cft-look';
export function loadMyLook(slot = 0): Look {
  try { const s = localStorage.getItem(LOOK_KEY); if (s) return cleanLook(JSON.parse(s), slot); } catch { /* */ }
  return defaultLook(slot);
}
export const hasMyLook = () => !!localStorage.getItem(LOOK_KEY);
export const saveMyLook = (l: Look) => localStorage.setItem(LOOK_KEY, JSON.stringify(l));
