// Looks for the base character (view/bean.ts): one round body for everybody, changed by proportions (goofy ranges),
// a drawn face (eyes / brows / nose / mouth / glasses / cheeks), hair + beard, clothes (styles + colours + a shirt
// print) and a hat. Plain JSON: saved on this device (`cft-look`), sent in the game state (Player.look); customers get
// a random look from a seed (randomLook) so every browser sees the same people.

import { isOrigin } from './origins';

export interface Look {
  v: 2;
  sex: 'm' | 'f'; // body build + which extras the locker offers
  skin: number; // SKINS
  // proportions (× of the base size)
  height: number; headSize: number; belly: number; hands: number; feet: number; arms: number; legs: number;
  chest: number; butt: number; bulge: number; // body shape bumps (0 = none)
  neck: number; ears: number; eyeSize: number; noseSize: number; wonky: number; // goofy face / neck (wonky 0..1 = uneven eyes)
  // face (drawn)
  eyes: number; eyeColor: number; brows: number; nose: number; mouth: number; cheeks: boolean; freckles: boolean; glasses: string;
  hair: number; hairColor: number; beard: number;
  lips: number; lashes: number; makeup: number; lipColor: number; // 0..1, 0..1, MAKEUP index, LIPS index
  chestHair: number; chain: boolean; // 0..1, a gold chain
  // clothes
  top: number; topColor: number; print: string; ink: number; font: number; // font = PRINT_FONTS index
  pants: number; pantsColor: number;
  shoes: number; shoesColor: number;
  hat: string; hatColor: number; // HATS id ('' = none); -1 = its own colours
  origin?: string; // where the chef is from (data/origins.ts; absent = not chosen): a flag on the locker, the curses' hook
}

export const SKINS = ['#ffe0c7', '#f6d0ae', '#eab98f', '#d69c6e', '#b97a4f', '#8f5a37', '#6b4128', '#4a2c1c', '#9be07f', '#8fc3ff', '#c9a4ff', '#ff9fb0'];
export const HAIRS = ['#1d1410', '#3b2414', '#6b4423', '#a7742f', '#e2c06b', '#f4efe4', '#9a9a9a', '#c2452d', '#ff5fa8', '#3fb8ff', '#6ee07a', '#9b5cff'];
export const EYE_COLORS = ['#4a3020', '#2d6fd6', '#2e9b52', '#7a7a7a', '#b8862b', '#9b2fd6'];
export const TINTS = ['#ffffff', '#23263a', '#e5372b', '#ff8a2b', '#ffc93c', '#35c46a', '#19b3a3', '#3b7bff', '#8a5cff', '#ff5fa8', '#8b5a2b', '#9aa3b5', '#2f4f2f', '#f2e3c6'];
export const INKS = ['#ffffff', '#1d1f2b', '#e5372b', '#ffc93c', '#35c46a', '#3b7bff', '#ff5fa8'];
export const LIP_COLORS = ['#d9425a', '#ff2f6d', '#b0135a', '#ff7aa8', '#9b2fd6', '#5a1430'];
export const MAKEUP = ['בלי', 'עדין', 'צ\'אחלה'];
export const PRINT_MAX = 22;
/** Shirt print fonts (bundled in public/fonts, loaded by view/fonts.ts). */
export const PRINT_FONTS = [
  { family: 'Fredoka', he: 'עגול' }, { family: 'Rubik Bubbles', he: 'בועות' }, { family: 'Secular One', he: 'כבד' },
  { family: 'Rubik Wet Paint', he: 'צבע נוזל' }, { family: 'Karantina', he: 'צר' },
] as const;

/** Style lists (index = the look's value), Hebrew names for the locker. */
export const STYLES = {
  eyes: ['עגולות', 'עיני גוגל', 'ישנוניות', 'ריסים', 'פוזלות', 'חרוזים'],
  brows: ['בלי', 'דקות', 'עבות', 'גבה אחת', 'מורמות'],
  nose: ['נחיריים', 'כפתור', 'תפוח אדמה', 'ארוך', 'חזיר', 'ליצן'],
  mouth: ['חיוך', 'צחוק', 'הפתעה', 'חצי חיוך', 'שיני ארנב', 'לשון בחוץ', 'ישר'],
  hair: ['קירח', 'פלומה', 'קצר', 'קוצים', 'מוהיקן', 'קוקו', 'ארוך', 'אפרו', 'קרחת מתחילה'],
  beard: ['בלי', 'זיפים', 'שפם', 'זקן גמדים', 'זקנקן'],
  top: ['גופייה', 'טישרט', 'שרוול ארוך', 'פסים', 'סינר שף', 'נקודות'],
  pants: ['ארוכים', 'קצרים', 'קצרצרים'],
  shoes: ['סניקרס', 'מגפיים', 'כפכפים', 'נעלי ליצן'],
} as const;
export type StyleKey = keyof typeof STYLES;
export const GLASSES: Record<string, string> = { round: 'עגולים', square: 'מרובעים', sunglasses: 'משקפי שמש' };

/** Hats. w = width × the head's width; on 'top' sits on the head, 'over' swallows it; lift in head radii. */
export interface Hat { he: string; file?: string; model?: string; chef?: true; gnome?: true; w: number; on: 'top' | 'over'; flip?: true; lift?: number; tilt?: number }
export const HATS: Record<string, Hat> = {
  chef: { he: 'כובע שף', chef: true, w: 0.9, on: 'top' },
  gnome: { he: 'כובע גמדים', gnome: true, w: 0.95, on: 'top', lift: -0.05 },
  cap: { he: 'כובע מצחייה', file: 'wear/hat-cap', w: 1.15, on: 'top', lift: -0.25, tilt: -0.12 },
  hard: { he: 'קסדה', file: 'wear/hat-hard', w: 1.2, on: 'top', lift: -0.3 },
  snowman: { he: 'בובת שלג', file: 'wear/snowman-hat', w: 0.75, on: 'top' },
  bucket: { he: 'דלי', file: 'wear/bucket', w: 1.3, on: 'over', flip: true },
  pan: { he: 'מחבת', model: 'pan', w: 1.6, on: 'top', tilt: 0.25 },
  burger: { he: 'המבורגר', model: 'kBurger', w: 1.1, on: 'top' },
  cone: { he: 'גלידה הפוכה', model: 'iceCream', w: 0.6, on: 'top', flip: true },
  pumpkin: { he: 'דלעת', file: 'wear/pumpkin-carved', w: 1.45, on: 'over' },
};

/** Slider ranges (goofy on purpose). */
export const RANGES = {
  height: [0.8, 1.25], headSize: [0.85, 1.9], belly: [0.8, 2.1], hands: [0.85, 1.25], feet: [0.7, 2.4], arms: [0.75, 1.6], legs: [0.55, 1.7],
  neck: [0.4, 3.2], ears: [0.4, 2.6], eyeSize: [0.7, 2.0], noseSize: [0.6, 2.8], wonky: [0, 1],
  chest: [0, 1], butt: [0, 1], bulge: [0, 1], lips: [0, 1], lashes: [0, 1], chestHair: [0, 1],
} as const;
export type RangeKey = keyof typeof RANGES;

/** Funny shirt texts (customers wear these at random). */
export const SHIRT_TEXTS = ['אני ❤ המבורגר', 'רעב תמיד', 'צ\'יפס זה ירק', 'תן ביס', 'בלי בצל', 'שף אש', 'יש לי חום', 'קטשופ בדם', 'מלך החוף', 'סבבה אחי', 'אל תדבר איתי לפני קפה', 'סוגר בחול'];

function base(o: Partial<Look>): Look {
  return {
    v: 2, sex: 'm', skin: 1, height: 1, headSize: 1.2, belly: 1.15, hands: 1, feet: 1.15, arms: 1, legs: 0.9, chest: 0, butt: 0.2, bulge: 0,
    neck: 1, ears: 1.1, eyeSize: 1.2, noseSize: 1.2, wonky: 0.15,
    eyes: 0, eyeColor: 0, brows: 1, nose: 1, mouth: 0, cheeks: true, freckles: false, glasses: '',
    hair: 2, hairColor: 1, beard: 0, lips: 0, lashes: 0, makeup: 0, lipColor: 0, chestHair: 0, chain: false, top: 4, topColor: 0, print: '', ink: 1, font: 0, pants: 0, pantsColor: 1, shoes: 0, shoesColor: 2,
    hat: 'chef', hatColor: -1, ...o,
  };
}
/** Default looks, one per player slot (so a fresh crew isn't four twins). */
export const DEFAULT_LOOKS: Look[] = [
  base({}),
  base({ sex: 'f', skin: 3, hair: 6, hairColor: 0, eyes: 0, mouth: 1, topColor: 9, chest: 0.5, butt: 0.4, pantsColor: 7, lips: 0.4, lashes: 0.6, makeup: 1 }),
  base({ skin: 5, hair: 3, hairColor: 0, beard: 2, belly: 1.4, chestHair: 0.8, chain: true, brows: 3, nose: 2, top: 1, topColor: 4, hat: 'cap', hatColor: 2, pants: 1, pantsColor: 6, shoes: 2 }),
  base({ skin: 0, hair: 2, hairColor: 5, freckles: true, eyes: 1, mouth: 4, top: 3, topColor: 5, hat: 'gnome', hatColor: 2, beard: 3, noseSize: 2, ears: 1.6, belly: 1.5, legs: 0.7 }),
];
export const defaultLook = (slot = 0) => clone(DEFAULT_LOOKS[((slot % 4) + 4) % 4]);
export const clone = (l: Look): Look => ({ ...l });
export const hatName = (id: string) => HATS[id]?.he ?? '';

const num = (v: unknown, lo: number, hi: number, d: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d);
const idx = (v: unknown, n: number, d: number, min = 0) => (Number.isInteger(v) && (v as number) >= min && (v as number) < n ? (v as number) : d);
/** Shirt text: one line of plain text, no control / bidi-override characters, at most PRINT_MAX characters. */
export const cleanPrint = (s: string) => [...s.replace(/[\u0000-\u001f\u007f‎‏‪-‮⁦-⁩]/g, '').replace(/\s+/g, ' ')].slice(0, PRINT_MAX).join('').trim();

/** Any JSON → a valid look (bad / missing fields fall back to the slot's default). Used for saves and network input. */
export function cleanLook(x: unknown, slot = 0): Look {
  const d = defaultLook(slot), o = (x ?? {}) as Partial<Look>;
  if (o.v !== 2) return d; // an old look (the modular characters) → this slot's default
  const r = (k: RangeKey) => num(o[k], RANGES[k][0], RANGES[k][1], d[k] as number);
  const st = (k: StyleKey) => idx(o[k], STYLES[k].length, d[k] as number);
  return {
    v: 2, sex: o.sex === 'f' || o.sex === 'm' ? o.sex : d.sex, skin: idx(o.skin, SKINS.length, d.skin),
    height: r('height'), headSize: r('headSize'), belly: r('belly'), hands: r('hands'), feet: r('feet'), arms: r('arms'), legs: r('legs'),
    chest: r('chest'), butt: r('butt'), bulge: r('bulge'),
    neck: r('neck'), ears: r('ears'), eyeSize: r('eyeSize'), noseSize: r('noseSize'), wonky: r('wonky'),
    eyes: st('eyes'), eyeColor: idx(o.eyeColor, EYE_COLORS.length, d.eyeColor), brows: st('brows'), nose: st('nose'), mouth: st('mouth'),
    cheeks: typeof o.cheeks === 'boolean' ? o.cheeks : d.cheeks, freckles: typeof o.freckles === 'boolean' ? o.freckles : d.freckles,
    glasses: typeof o.glasses === 'string' && (o.glasses === '' || o.glasses in GLASSES) ? o.glasses : '',
    hair: st('hair'), hairColor: idx(o.hairColor, HAIRS.length, d.hairColor), beard: st('beard'),
    lips: r('lips'), lashes: r('lashes'), makeup: idx(o.makeup, MAKEUP.length, d.makeup), lipColor: idx(o.lipColor, LIP_COLORS.length, d.lipColor),
    chestHair: r('chestHair'), chain: typeof o.chain === 'boolean' ? o.chain : d.chain,
    top: st('top'), topColor: idx(o.topColor, TINTS.length, d.topColor), print: typeof o.print === 'string' ? cleanPrint(o.print) : '', ink: idx(o.ink, INKS.length, d.ink), font: idx(o.font, PRINT_FONTS.length, 0),
    pants: st('pants'), pantsColor: idx(o.pantsColor, TINTS.length, d.pantsColor),
    shoes: st('shoes'), shoesColor: idx(o.shoesColor, TINTS.length, d.shoesColor),
    hat: typeof o.hat === 'string' && (o.hat === '' || o.hat in HATS) ? o.hat : d.hat, hatColor: idx(o.hatColor, TINTS.length, -1, -1),
    ...(isOrigin(o.origin) && o.origin ? { origin: o.origin } : {}),
  };
}

/** "Goofy dice": a random look. `rnd` = a seeded generator (customers look the same in every browser); wild = how
 *  often a proportion goes silly. */
export function randomLook(rnd: () => number = Math.random, wild = 0.35): Look {
  const pick = (n: number) => Math.floor(rnd() * n);
  const st = (k: StyleKey) => pick(STYLES[k].length);
  const rg = (k: RangeKey, calm: [number, number]) => { const [a, b] = rnd() < wild ? RANGES[k] : calm; return a + rnd() * (b - a); };
  const fem = rnd() < 0.5;
  return {
    v: 2, sex: fem ? 'f' : 'm', skin: rnd() < 0.85 ? pick(8) : pick(SKINS.length),
    height: rg('height', [0.9, 1.1]), headSize: rg('headSize', [1.05, 1.35]), belly: rg('belly', [0.95, 1.5]), hands: rg('hands', [0.9, 1.15]),
    feet: rg('feet', [1, 1.35]), arms: rg('arms', [0.95, 1.1]), legs: rg('legs', [0.75, 1.1]),
    neck: rg('neck', [0.8, 1.3]), ears: rg('ears', [0.8, 1.4]), eyeSize: rg('eyeSize', [0.95, 1.4]), noseSize: rg('noseSize', [0.9, 1.6]), wonky: rnd() < wild ? rnd() : rnd() * 0.3,
    chest: fem ? 0.3 + rnd() * 0.6 : rnd() * 0.15, butt: rnd() * 0.7, bulge: fem ? 0 : rnd() * 0.25,
    eyes: st('eyes'), eyeColor: pick(EYE_COLORS.length), brows: st('brows'), nose: st('nose'), mouth: st('mouth'),
    cheeks: rnd() < 0.5, freckles: rnd() < 0.2, glasses: rnd() < 0.25 ? Object.keys(GLASSES)[pick(3)] : '',
    hair: st('hair'), hairColor: rnd() < 0.85 ? pick(7) : pick(HAIRS.length), beard: fem ? 0 : rnd() < 0.5 ? st('beard') : 0,
    lips: fem ? rnd() * 0.8 : 0, lashes: fem ? 0.3 + rnd() * 0.7 : 0, makeup: fem ? pick(MAKEUP.length) : 0, lipColor: pick(LIP_COLORS.length),
    chestHair: fem ? 0 : rnd() < 0.4 ? rnd() : 0, chain: !fem && rnd() < 0.2,
    top: rnd() < 0.15 ? 4 : [0, 1, 2, 3, 5][pick(5)], topColor: pick(TINTS.length), print: rnd() < 0.35 ? SHIRT_TEXTS[pick(SHIRT_TEXTS.length)] : '', ink: pick(INKS.length), font: pick(PRINT_FONTS.length),
    pants: st('pants'), pantsColor: pick(TINTS.length), shoes: rnd() < 0.08 ? 3 : pick(3), shoesColor: pick(TINTS.length),
    hat: rnd() < 0.4 ? Object.keys(HATS)[pick(Object.keys(HATS).length)] : '', hatColor: rnd() < 0.5 ? -1 : pick(TINTS.length),
  };
}
/** Shirt prints an ars wears. */
export const ARS_PRINTS = ['אחי', 'מלך', 'כפרה', 'אל תסתכל', 'ערס פואטי', 'לא סופר אף אחד', 'וואלה'];
/** A rowdy customer (sim/ars.ts): mostly a guy in a tank top or a tight tee, gold chain, chest hair, gelled spikes or
 *  a buzz, sunglasses, a cap, flip-flops, big arms; sometimes a woman with heavy "chakhla" makeup. Seeded, like
 *  randomLook, so every browser sees the same one. */
export function arsLook(rnd: () => number = Math.random): Look {
  const l = randomLook(rnd, 0.15), fem = rnd() < 0.25, pick = <X>(a: readonly X[]) => a[Math.floor(rnd() * a.length)];
  const common: Partial<Look> = {
    glasses: rnd() < 0.7 ? 'sunglasses' : '', chain: true, top: pick([0, 0, 1]), topColor: pick([0, 1, 1, 2, 9, 6]), print: rnd() < 0.7 ? pick(ARS_PRINTS) : '',
    ink: pick([3, 0, 1]), font: 2, pants: pick([0, 1]), pantsColor: pick([1, 1, 11, 7]), shoes: rnd() < 0.7 ? 2 : 0, shoesColor: pick([1, 0, 4]),
    hat: rnd() < 0.5 ? 'cap' : '', hatColor: pick([1, 0, 2, 7]), mouth: pick([3, 6]), brows: pick([2, 3]), skin: pick([2, 3, 4, 5]), wonky: rnd() * 0.15,
  };
  if (fem) return { ...l, ...common, sex: 'f', chest: 0.6 + rnd() * 0.4, butt: 0.5 + rnd() * 0.5, makeup: 2, lashes: 1, lips: 0.8 + rnd() * 0.2, lipColor: pick([1, 0, 4]), hair: pick([6, 5, 7]), hairColor: pick([0, 4, 8]), beard: 0, chestHair: 0, bulge: 0, glasses: rnd() < 0.5 ? 'sunglasses' : '' };
  return { ...l, ...common, sex: 'm', chest: 0, lips: 0, lashes: 0, makeup: 0, arms: 1.35 + rnd() * 0.25, hands: 1.15, belly: 1.1 + rnd() * 0.5, chestHair: 0.5 + rnd() * 0.5, hair: pick([3, 2, 1, 4]), hairColor: pick([0, 0, 1]), beard: pick([1, 1, 4]), height: 1 + rnd() * 0.15 };
}
/** A delivery courier: a teal cap and work shirt (the thermal backpack is added by the view). */
export function courierLook(rnd: () => number = Math.random): Look {
  const l = randomLook(rnd, 0.3), pick = <X>(a: readonly X[]) => a[Math.floor(rnd() * a.length)];
  return { ...l, hat: 'cap', hatColor: 6, top: 0, topColor: pick([6, 6, 0, 3]), print: '', glasses: rnd() < 0.3 ? 'sunglasses' : l.glasses };
}
/** Small seeded generator (mulberry32). */
export function seeded(seed: number) {
  let a = seed | 0;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/** Body defaults when switching man ↔ woman (keeps the face, hair and clothes). */
export function withSex(l: Look, sex: 'm' | 'f'): Look {
  if (l.sex === sex) return l;
  return sex === 'f'
    ? { ...l, sex, chest: Math.max(l.chest, 0.45), bulge: 0, beard: 0, chestHair: 0, chain: false, lashes: Math.max(l.lashes, 0.5) }
    : { ...l, sex, chest: 0, lips: 0, lashes: 0, makeup: 0 };
}

// ------------------------------------------------------------ saved looks (presets) on this device
export interface Preset { name: string; look: Look }
const PRESETS_KEY = 'cft-looks';
export const MAX_PRESETS = 12;
export function loadPresets(): Preset[] {
  try {
    const a = JSON.parse(localStorage.getItem(PRESETS_KEY) ?? '[]') as Preset[];
    return Array.isArray(a) ? a.filter((p) => p && typeof p.name === 'string').slice(0, MAX_PRESETS).map((p) => ({ name: cleanPrint(p.name).slice(0, 18) || '?', look: cleanLook(p.look) })) : [];
  } catch { return []; }
}
export const savePresets = (p: Preset[]) => localStorage.setItem(PRESETS_KEY, JSON.stringify(p.slice(0, MAX_PRESETS)));

const LOOK_KEY = 'cft-look';
export function loadMyLook(slot = 0): Look {
  try { const s = localStorage.getItem(LOOK_KEY); if (s) return cleanLook(JSON.parse(s), slot); } catch { /* */ }
  return defaultLook(slot);
}
export const saveMyLook = (l: Look) => localStorage.setItem(LOOK_KEY, JSON.stringify(l));
