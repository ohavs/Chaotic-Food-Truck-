// The sound board (sounds.html): every sound effect and radio song in the game, grouped, each with a Hebrew name and
// where it plays, so the user can listen to all of them without playing. A small page of its own (no three.js):
// effects through Web Audio (loops loop the way the game loops them), songs through one <audio> element.
// The user can also swap a sound for their own (pick a file, drag one in or record one), fill the empty slots of
// what the game is still missing (data/slots.ts: a voice for every spoken line, radio songs, effects) and add other
// new sounds. All of that stays on this device (view/soundStore.ts): replacements and filled slots already play in the
// game here; "download" packs everything (or one item) into a zip for Claude, who puts it into the game for everyone.
import './board.css';
import '../ui/controls.css';
import { BOARD } from '../data/soundboard';
import { LOOPS, LOOP_PAD, SFX_NAMES, type SfxName } from '../data/sounds';
import { SONGS } from '../data/radio';
import { SFX_SLOTS, SLOT_KEYS, SLOTS_IN, SONG_SLOTS, VOICE_GROUPS, songKey, voiceKey, type SfxSlot, type VoiceGroup } from '../data/slots';
import { MAX_LOOP_SECS, MAX_SECS, delSound, dropApplied, listSounds, matchGain, prepBuffer, putSound, soundId, type SoundOverride } from '../view/soundStore';
import { zip } from './zip';

const L = (t: string) => `\u2066${t}\u2069`;
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));
const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const clamp01 = (v: number) => (Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0.8);
const isSfx = (n: string): n is SfxName => (SFX_NAMES as readonly string[]).includes(n);
const isSongKey = (k: string) => /^song_\d+$/.test(k);
const isSlot = (k: string) => SLOT_KEYS.includes(k) || isSongKey(k);
let vol = clamp01(+(localStorage.getItem('cft-vol') ?? 0.8)); // the game's own volume setting

/** Slot key → what it is: a spoken line (its group + text) or a missing effect. */
const VOICE_OF = new Map<string, { g: VoiceGroup; text: string }>();
for (const g of VOICE_GROUPS) g.lines.forEach((text, i) => VOICE_OF.set(voiceKey(g.id, i), { g, text }));
const SFX_OF = new Map<string, SfxSlot>(SFX_SLOTS.map((s) => [s.key, s]));

const UP = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 15V4m0 0L7.5 8.5M12 4l4.5 4.5M5 14v4.5A1.5 1.5 0 0 0 6.5 20h11a1.5 1.5 0 0 0 1.5-1.5V14" stroke="currentColor" stroke-width="2.2" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const DL = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v11m0 0l-4.5-4.5M12 15l4.5-4.5M5 14v4.5A1.5 1.5 0 0 0 6.5 20h11a1.5 1.5 0 0 0 1.5-1.5V14" stroke="currentColor" stroke-width="2.2" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const MIC = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="8.5" y="3" width="7" height="11.5" rx="3.5" fill="currentColor"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21" stroke="currentColor" stroke-width="2.2" fill="none" stroke-linecap="round"/></svg>';
const BIN = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 7h14M10 7V5h4v2M7 7l1 12.5h8L17 7" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const PLUS = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14" stroke="currentColor" stroke-width="2.8" stroke-linecap="round"/></svg>';
const NOTE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 18V6l10-2v12" stroke="currentColor" stroke-width="2.2" fill="none" stroke-linejoin="round"/><circle cx="6.5" cy="18" r="2.6" fill="currentColor"/><circle cx="16.5" cy="16" r="2.6" fill="currentColor"/></svg>';
const BUBBLE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3h11A2.5 2.5 0 0 1 20 5.5v7a2.5 2.5 0 0 1-2.5 2.5H11l-4.5 4v-4h0A2.5 2.5 0 0 1 4 12.5z" fill="currentColor"/></svg>';
const WAVE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 12h2M7 8v8M11 5v14M15 9v6M19 7v10M21 12h0" stroke="currentColor" stroke-width="2.2" fill="none" stroke-linecap="round"/></svg>';

// ------------------------------------------------------------------ page
const root = document.getElementById('sb')!;
const SLOT_TOTAL = SLOT_KEYS.length;
root.innerHTML = `
<header class="hero">
  <a class="back" href="./"><i class="chev"></i>חזרה למשחק</a>
  <h1>כל הצלילים</h1>
  <p class="sub">ההמבורגר של אמאש'ך · ${L(String(SFX_NAMES.length))} צלילים · ${L(String(SONGS.length))} שירים ברדיו</p>
  <p class="how">לוחצים על כפתור כדי לשמוע. כל צליל אפשר להחליף ב"החלפה". מה שעוד חסר במשחק מחכה ב"מקומות ריקים" (הראשון למטה).
    כל מה שמחליפים או ממלאים עובד מיד במשחק במכשיר הזה. כדי שכולם ישמעו: "הורדת הכל" ושולחים ל־${L('Claude')}.</p>
</header>
<div class="tools">
  <label class="search"><i class="mag"></i><input id="q" type="search" placeholder="חיפוש צליל או משפט…" autocomplete="off"></label>
  <label class="vol" title="עוצמה"><svg class="spk" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 9.5h4l5.5-4.5v14L7 14.5H3z" fill="currentColor"/><path d="M15.5 8.8a4.5 4.5 0 0 1 0 6.4M18 6.3a8 8 0 0 1 0 11.4" stroke="currentColor" stroke-width="2.2" fill="none" stroke-linecap="round"/></svg><input id="vol" type="range" min="0" max="1" step="0.05" dir="ltr"></label>
  <button class="stop" id="stop" disabled><i></i>עצור</button>
</div>
<nav class="cats"><a class="slotsChip" href="#g-slots" style="--gc:#ff7eb6">מקומות ריקים</a>${BOARD.map((g) => `<a href="#g-${g.id}" style="--gc:${g.color}">${g.he}</a>`).join('')}<a href="#g-radio" style="--gc:#5ec8ff">רדיו</a></nav>
<main>
<section class="grp slots" id="g-slots" style="--gc:#ff7eb6">
  <h2><span class="dot"></span>מקומות ריקים<small id="slotsN"></small></h2>
  <p class="note">מה שעוד חסר במשחק. ממלאים (הקלטה, קובץ או גרירה), וזה מתנגן במשחק במכשיר הזה מיד.</p>
  <div class="blk" id="sl-voice"></div>
  <div class="blk" id="sl-songs"></div>
  <div class="blk" id="sl-sfx"></div>
</section>
<section class="grp" id="g-mine" style="--gc:#35c46a" hidden></section>
${BOARD.map((g) => `<section class="grp" id="g-${g.id}" style="--gc:${g.color}">
  <h2><span class="dot"></span>${g.he}<small>${L(String(g.sounds.reduce((n, s) => n + s.files.length, 0)))}</small>
    <button class="all" data-g="${g.id}"><i class="tri"></i>נגן הכל</button></h2>
  <div class="cards">${g.sounds.map((s, i) => `
    <div class="snd" data-g="${g.id}" data-i="${i}" data-q="${esc(`${s.he} ${s.where} ${s.files.join(' ')}`.toLowerCase())}">
      <button class="pl" aria-label="נגן"><i></i></button>
      <div class="tx">
        <b>${esc(s.he)}${LOOPS[s.files[0]] !== undefined ? '<em class="lp">לופ</em>' : ''}<em class="mt">הוחלף</em></b>
        <small>${esc(s.where)}</small>
        <div class="fs">${s.files.map((f) => `<button class="f" data-n="${f}"><i></i><span dir="ltr">${f}</span></button>`).join('')}<button class="edb">${UP}החלפה</button></div>
      </div>
      <div class="ed"></div>
      <div class="prog"><i></i></div>
    </div>`).join('')}
  </div>
</section>`).join('')}
<section class="grp" id="g-radio" style="--gc:#5ec8ff">
  <h2><span class="dot"></span>רדיו בקרוואן<small>${L(String(SONGS.length))}</small></h2>
  <p class="note">השירים שמתנגנים ברדיו של קרוואן הצוות. שיר נגמר, השיר הבא מתחיל. שירים משלכם: ב"מקומות ריקים" למעלה.</p>
  <div class="songs">${SONGS.map((s, i) => `
    <div class="song" data-i="${i}" data-q="${esc(`${s.he} ${s.file} רדיו שיר`.toLowerCase())}">
      <button class="pl" aria-label="נגן"><i></i></button>
      <div class="tx"><b>${esc(s.he)}</b><span class="fn" dir="ltr">${esc(s.file.replace('.mp3', ''))}</span></div>
      <span class="time" dir="ltr">${mmss(s.secs)}</span>
      <input class="seek" type="range" min="0" max="${s.secs}" step="0.1" value="0" dir="ltr" aria-label="מיקום בשיר">
    </div>`).join('')}
  </div>
</section>
</main>
<footer>כל הצלילים הם הקלטות אמיתיות. <a href="./assets/CREDITS.md" target="_blank" rel="noopener">מקורות ורישיונות</a></footer>
<div id="chg" hidden></div>
<div id="toast"></div>
<div id="dragHint">משחררים על צליל כדי להחליף אותו, על מקום ריק כדי למלא אותו, או בכל מקום אחר כדי להוסיף צליל חדש</div>
<input type="file" id="fileI" accept="audio/*,.mp3,.wav,.ogg,.m4a,.aac,.webm,.opus,.flac" hidden>
<div class="modal" id="newM" hidden><div class="mbox">
  <h3>צליל חדש</h3>
  <label class="fl"><span>שם</span><input id="nmName" maxlength="40" autocomplete="off" placeholder="למשל: חתול מילל"></label>
  <label class="fl"><span>איפה הוא צריך להתנגן במשחק?</span><textarea id="nmWhere" rows="2" maxlength="300" placeholder="למשל: כשחתול מחטט בפח"></textarea></label>
  <div class="fileBox" id="nmFile"></div>
  <div class="mrow"><button class="ok" id="nmSave">שמירה</button><button class="ghost" data-close>ביטול</button></div>
</div></div>
<div class="modal" id="recM" hidden><div class="mbox recbox">
  <h3>מקליט…</h3>
  <p class="recLine" id="recLine" hidden></p>
  <div class="meter"><i id="recLvl"></i></div>
  <b class="rtime" id="recT" dir="ltr">0:00</b>
  <small>עד ${L('20')} שניות. מדברים קרוב לטלפון או למחשב.</small>
  <div class="mrow"><button class="ok" id="recStop"><i class="sq"></i>סיום</button><button class="ghost" id="recCancel">ביטול</button></div>
</div></div>
<div class="modal" id="sendM" hidden><div class="mbox">
  <h3>עוד שני צעדים</h3>
  <ol class="steps">
    <li>הקובץ <b dir="ltr" id="zipName"></b> ירד למכשיר (בתיקיית ההורדות).</li>
    <li>מעלים אותו לגוגל דרייב (לכל תיקייה), או מצרפים אותו בצ'אט עם ${L('Claude')}.</li>
    <li>כותבים ל־${L('Claude')}: "העליתי צלילים". הוא מכניס אותם למשחק לכולם, עם עוצמה וחיתוך מתאימים.</li>
  </ol>
  <div class="mrow"><a class="ok" href="https://drive.google.com/drive/my-drive" target="_blank" rel="noopener">פתיחת גוגל דרייב</a><button class="ghost" data-close>סגירה</button></div>
</div></div>`;

const $ = <T extends HTMLElement>(sel: string, el: ParentNode = root) => el.querySelector(sel) as T;
const stopB = $<HTMLButtonElement>('#stop');

// ------------------------------------------------------------------ effects (Web Audio, like the game)
let ctx: AudioContext | null = null, out: GainNode | null = null;
function ac() {
  if (!ctx) {
    const nav = navigator as Navigator & { audioSession?: { type: string } };
    try { if (nav.audioSession) nav.audioSession.type = 'playback'; } catch { /* old browser */ } // iPhone: play on silent
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    ctx = new AC();
    out = ctx.createGain(); out.gain.value = vol; out.connect(ctx.destination);
  }
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

/** The user's own sounds on this device, by key (a game sound's name, a slot key, or 'new:<time>'). */
const mine = new Map<string, SoundOverride>();
const maxFor = (o: SoundOverride) => (o.kind === 'song' ? 900 : o.kind === 'new' ? 60 : LOOPS[o.key as SfxName] !== undefined ? MAX_LOOP_SECS : MAX_SECS);
/** Play ids: 'fart3' = what the game plays now (the user's take if they swapped it), 'o:fart3' = the game's own
 *  recording, 'm:<key>' = one of the user's new sounds, 's:<key>' = a slot (the user's, or the one in the game). */
const bufs = new Map<string, Promise<AudioBuffer | null>>();
function bufFor(id: string): Promise<AudioBuffer | null> {
  let p = bufs.get(id);
  if (p) return p;
  const k = id.replace(/^[oms]:/, ''), o = id.startsWith('o:') ? undefined : mine.get(k);
  if (o) p = o.blob.arrayBuffer().then((b) => prepBuffer(ac(), b, o.gain, maxFor(o))).catch(() => null);
  else if (id.startsWith('m:') || (id.startsWith('s:') && !SLOTS_IN.includes(k))) p = Promise.resolve(null);
  else {
    p = fetch(id.startsWith('s:') ? `./assets/audio/slots/${k}.mp3` : `./assets/audio/${k}.mp3`).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(k))))
      .then((b) => ac().decodeAudioData(b)).catch(() => null);
  }
  bufs.set(id, p);
  return p;
}

interface Playing { id: string; src: AudioBufferSourceNode; t0: number; dur: number; loop: boolean; els: HTMLElement[] }
let now: Playing | null = null;
let queue: { id: string; els: HTMLElement[]; loopFor?: number }[] = [];
let token = 0; // bumps on every start / stop, so a load that finishes late doesn't play
let owner: HTMLElement | null = null; // the card / group button that started the current run (a second click stops it)

function end() {
  const p = now;
  if (!p) return;
  now = null;
  p.src.onended = null;
  try { p.src.stop(); } catch { /* already */ }
  for (const e of p.els) { e.classList.remove('on'); e.style.setProperty('--p', '0'); }
}
function stopAll() { token++; queue = []; end(); setOwner(null); stopSong(); sync(); }
function setOwner(el: HTMLElement | null) { owner?.classList.remove('run'); owner = el; owner?.classList.add('run'); }

async function play(id: string, els: HTMLElement[], loopFor?: number) {
  end(); stopSong();
  const my = ++token;
  for (const e of els) e.classList.add('on', 'wait');
  sync();
  const buf = await bufFor(id);
  for (const e of els) e.classList.remove('wait');
  if (my !== token) { for (const e of els) e.classList.remove('on'); return; }
  if (!buf) { for (const e of els) { e.classList.remove('on'); e.classList.add('bad'); } next(); return; }
  const n = id.replace(/^o:/, '') as SfxName, Lp = /^[ms]:/.test(id) ? undefined : LOOPS[n];
  const own = !id.startsWith('o:') && mine.has(n); // the user's loop = the whole file
  const c = ac(), src = c.createBufferSource();
  src.buffer = buf;
  let a = 0, dur = buf.duration;
  if (Lp !== undefined) { a = own ? 0 : LOOP_PAD; dur = own ? buf.duration : Lp; src.loop = true; src.loopStart = a; src.loopEnd = a + dur; }
  src.connect(out!);
  src.start(0, a);
  if (Lp !== undefined && loopFor) src.stop(c.currentTime + loopFor);
  now = { id, src, t0: c.currentTime, dur, loop: Lp !== undefined, els };
  src.onended = () => { if (now?.src === src) { end(); next(); } };
  sync();
}
function next() {
  const q = queue.shift();
  if (!q) { setOwner(null); sync(); return; }
  const my = token;
  setTimeout(() => { if (my === token) void play(q.id, q.els, q.loopFor); }, 320);
}
/** Plays a list one after another; the owner (button) shows it's running and stops it on a second click. */
function run(list: { id: string; els: HTMLElement[]; loopFor?: number }[], who: HTMLElement) {
  if (owner === who) { stopAll(); return; }
  stopAll();
  setOwner(who);
  queue = list.slice(1);
  void play(list[0].id, list[0].els, list[0].loopFor);
}
/** One button that plays one id (a second click stops it). */
function playBtn(b: HTMLElement, id: string, also: HTMLElement | null) {
  if (now?.els.includes(b) && !owner) { stopAll(); return; }
  stopAll();
  void play(id, also ? [b, also] : [b]);
}

root.addEventListener('click', (ev) => {
  const t = ev.target as HTMLElement;
  const dl = t.closest<HTMLElement>('[data-dl]');
  if (dl) { void exportOne(dl.dataset.dl!); return; }
  if (t.closest('[data-addnew]')) { openNew(); return; }
  const slot = t.closest<HTMLElement>('.slot');
  if (slot) { slotClick(t, slot); return; }
  const card = t.closest<HTMLElement>('.snd'), all = t.closest<HTMLElement>('.all');
  const f = t.closest<HTMLElement>('.f'), pb = t.closest<HTMLElement>('[data-play]');
  if (t.closest('.ed') && card) { edClick(t, card); return; }
  if (t.closest('.edb') && card) { toggleEd(card); return; }
  if (t.closest('[data-delnew]')) { void removeMine(t.closest<HTMLElement>('[data-delnew]')!.dataset.delnew!); return; }
  if (pb) playBtn(pb, pb.dataset.play!, card); // a button that plays one id (new sounds)
  else if (f && card) playBtn(f, f.dataset.n!, card); // one file
  else if (t.closest('.snd .pl') && card) { // the card's big button: all its takes in a row
    run([...card.querySelectorAll<HTMLElement>('.f')].map((b) => ({ id: b.dataset.n!, els: [b, card] })), card);
  } else if (all) { // a whole group (loops: 5 s each)
    const sec = all.closest('section')!;
    const list = [...sec.querySelectorAll<HTMLElement>('.snd')].filter((c) => !c.hidden)
      .flatMap((c) => [...c.querySelectorAll<HTMLElement>('.f')].map((b) => ({ id: b.dataset.n!, els: [b, c], loopFor: 5 })));
    if (list.length) run(list, all);
  } else if (t.closest('.song .pl')) {
    toggleSong(`r:${t.closest<HTMLElement>('.song')!.dataset.i!}`);
  }
});
stopB.addEventListener('click', stopAll);

// ------------------------------------------------------------------ songs (one <audio>): the radio's, the user's
const song = new Audio();
song.preload = 'none';
/** What's in the player: 'r:3' = the radio's song 3, 's:song_2' = one of the user's; '' = nothing. */
let songId = '';
const songUrls = new Map<string, string>();
function songUrl(key: string) {
  let u = songUrls.get(key);
  const o = mine.get(key);
  if (!u && o) { u = URL.createObjectURL(o.blob); songUrls.set(key, u); }
  return u ?? '';
}
const songRowOf = (id: string) => (id.startsWith('r:') ? root.querySelector<HTMLElement>(`.song[data-i="${id.slice(2)}"]`) : root.querySelector<HTMLElement>(`.slot[data-key="${id.slice(2)}"]`));
const songSecs = (id: string) => (id.startsWith('r:') ? SONGS[+id.slice(2)].secs : mine.get(id.slice(2))?.secs || song.duration || 0);
function toggleSong(id: string) {
  if (songId === id && !song.paused) { song.pause(); sync(); return; }
  token++; queue = []; end(); setOwner(null);
  if (songId !== id) {
    if (songId) resetRow(songId);
    songId = id;
    song.src = id.startsWith('r:') ? `./assets/audio/radio/${SONGS[+id.slice(2)].file}` : songUrl(id.slice(2));
  }
  song.volume = vol;
  void song.play().catch(() => { /* blocked */ });
  sync();
}
function resetRow(id: string) {
  const r = songRowOf(id);
  if (!r) return;
  r.classList.remove('on');
  const sk = r.querySelector<HTMLInputElement>('.seek');
  if (sk) sk.value = '0';
  const tm = r.querySelector('.time');
  if (tm) tm.textContent = mmss(songSecs(id));
}
function stopSong() { if (songId && !song.paused) song.pause(); }
song.addEventListener('ended', () => {
  const was = songId;
  resetRow(was); songId = '';
  if (was.startsWith('r:')) toggleSong(`r:${(+was.slice(2) + 1) % SONGS.length}`); else sync();
});
song.addEventListener('pause', () => sync());
song.addEventListener('play', () => sync());
root.querySelectorAll<HTMLInputElement>('.song .seek').forEach((s) => s.addEventListener('input', () => {
  const id = `r:${s.closest<HTMLElement>('.song')!.dataset.i!}`;
  if (songId !== id) toggleSong(id);
  song.currentTime = +s.value;
}));

function sync() {
  const songOn = !!songId && !song.paused;
  root.querySelectorAll<HTMLElement>('.song, .slot.mysong').forEach((r) => {
    const id = r.classList.contains('mysong') ? `s:${r.dataset.key}` : `r:${r.dataset.i}`;
    r.classList.toggle('on', songOn && id === songId);
  });
  stopB.disabled = !now && !songOn && !queue.length;
}

// ------------------------------------------------------------------ progress bars
function frame() {
  requestAnimationFrame(frame);
  if (now && ctx) {
    const t = ctx.currentTime - now.t0;
    const k = now.loop ? (t % now.dur) / now.dur : Math.min(1, t / now.dur);
    for (const e of now.els) e.style.setProperty('--p', k.toFixed(3));
  }
  if (songId && !song.paused) {
    const r = songRowOf(songId);
    if (r) {
      const sk = r.querySelector<HTMLInputElement>('.seek');
      if (sk && document.activeElement !== sk) sk.value = String(song.currentTime);
      const tm = r.querySelector('.time');
      if (tm) tm.textContent = `${mmss(song.currentTime)} / ${mmss(songSecs(songId))}`;
    }
  }
}
requestAnimationFrame(frame);

// ------------------------------------------------------------------ volume + search
const volI = $<HTMLInputElement>('#vol');
volI.value = String(vol);
volI.addEventListener('input', () => {
  vol = clamp01(+volI.value);
  localStorage.setItem('cft-vol', String(vol));
  if (out && ctx) out.gain.setTargetAtTime(vol, ctx.currentTime, 0.03);
  song.volume = vol;
});
const qI = $<HTMLInputElement>('#q');
const openVG = new Set<string>(); // the voice groups the user opened (kept across re-renders)
function applySearch() {
  const q = qI.value.trim().toLowerCase();
  root.querySelectorAll<HTMLElement>('main .snd[data-q], .song, .slot[data-q]').forEach((c) => { c.hidden = !!q && !c.dataset.q!.includes(q); });
  root.querySelectorAll<HTMLDetailsElement>('.vg').forEach((d) => {
    const any = !!d.querySelector('.slot:not([hidden])');
    d.hidden = !any;
    d.open = q ? any : openVG.has(d.dataset.vg!);
  });
  root.querySelectorAll<HTMLElement>('.blk').forEach((b) => { b.hidden = !!q && !b.querySelector('.slot[data-q]:not([hidden])'); });
  root.querySelectorAll<HTMLElement>('section.grp:not(#g-mine)').forEach((s) => { s.hidden = !s.querySelector('.snd:not([hidden]), .song:not([hidden]), .slot[data-q]:not([hidden])'); });
}
qI.addEventListener('input', applySearch);
root.addEventListener('toggle', (e) => {
  const d = e.target as HTMLElement;
  if (qI.value.trim() || !d.matches?.('.vg')) return;
  if ((d as HTMLDetailsElement).open) openVG.add(d.dataset.vg!); else openVG.delete(d.dataset.vg!);
}, true);
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { stopAll(); closeModals(); } });
document.addEventListener('visibilitychange', () => { if (document.hidden) stopAll(); });

// ================================================================== the user's own sounds
const toastEl = $('#toast');
let toastT = 0;
function toast(text: string, tone: 'good' | 'bad' | '' = '') {
  toastEl.textContent = text;
  toastEl.className = `show ${tone}`;
  clearTimeout(toastT);
  toastT = window.setTimeout(() => { toastEl.className = ''; }, 4200);
}
const MAX_BYTES = 30 * 1024 * 1024, MAX_SONG_BYTES = 40 * 1024 * 1024;
/** Reads a dropped / picked / recorded file: null (with a note) when it isn't audio the browser can play. */
async function decodeCheck(blob: Blob): Promise<AudioBuffer | null> {
  if (blob.size > MAX_BYTES) { toast('הקובץ גדול מדי (עד 30 מגה)', 'bad'); return null; }
  try { return await ac().decodeAudioData(await blob.arrayBuffer()); } catch { toast(`לא הצלחתי לקרוא את הקובץ הזה. נסו ${L('mp3')} או ${L('wav')}`, 'bad'); return null; }
}
async function save(o: SoundOverride) {
  try { await putSound(o); return true; } catch { toast('לא הצלחתי לשמור במכשיר (אולי מצב גלישה בסתר?)', 'bad'); return false; }
}
const cardsOf = (n: string) => [...root.querySelectorAll<HTMLElement>(`.snd .f[data-n="${n}"]`)].map((f) => f.closest<HTMLElement>('.snd')!);

/** Puts the user's take in place of game sound n (this device: the board and the game). */
async function replace(n: SfxName, blob: Blob, file: string) {
  const test = await decodeCheck(blob);
  if (!test) return;
  const orig = await bufFor(`o:${n}`);
  const o: SoundOverride = { key: n, kind: 'replace', name: n, blob, file, gain: matchGain(test, orig), at: Date.now() };
  if (!(await save(o))) return;
  mine.set(n, o); bufs.delete(n);
  refresh();
  const long = LOOPS[n] === undefined && test.duration > MAX_SECS + 0.5;
  toast(long ? `${n} הוחלף. הוא ארוך, אז במשחק יתנגנו רק ${MAX_SECS} השניות הראשונות.` : `${n} הוחלף, וכבר עובד במשחק במכשיר הזה.`, 'good');
  const card = cardsOf(n)[0], chip = card?.querySelector<HTMLElement>(`.f[data-n="${n}"]`);
  if (card && chip) { stopAll(); void play(n, [chip, card]); }
}
async function removeMine(key: string) {
  const o = mine.get(key);
  if (!o) return;
  if (o.kind !== 'replace' && !confirm(`למחוק את "${o.name}"?`)) return;
  await delSound(key).catch(() => { /* gone already */ });
  stopAll();
  if (songId === `s:${key}`) { song.removeAttribute('src'); songId = ''; }
  const u = songUrls.get(key);
  if (u) { URL.revokeObjectURL(u); songUrls.delete(key); }
  mine.delete(key); bufs.delete(key); bufs.delete(`m:${key}`); bufs.delete(`s:${key}`);
  refresh();
  toast(o.kind === 'replace' ? `${key} חזר לצליל המקורי` : 'נמחק');
}

// ---- the empty slots: a voice for every spoken line, radio songs, missing effects
function slotBtns(key: string, rec: string) {
  const o = mine.get(key), inGame = SLOTS_IN.includes(key);
  if (o) return `<button class="ab my" data-play="s:${key}" title="${esc(o.file)}"><i></i>שלי</button>
    <button class="ic rec" data-srec="${key}" title="הקלטה מחדש" aria-label="הקלטה מחדש">${MIC}</button>
    <button class="ic pick" data-spick="${key}" title="קובץ אחר" aria-label="קובץ אחר">${UP}</button>
    <button class="ic dl" data-dl="${key}" title="הורדה (רק זה)" aria-label="הורדה">${DL}</button>
    <button class="ic x" data-sdel="${key}" title="מחיקה" aria-label="מחיקה">${BIN}</button>`;
  return `${inGame ? `<button class="ab" data-play="s:${key}"><i></i>במשחק</button>` : ''}
    <button class="rec" data-srec="${key}">${MIC}${rec}</button><button class="pick" data-spick="${key}">${UP}קובץ</button>`;
}
const slotState = (key: string) => (mine.has(key) ? 'mine' : SLOTS_IN.includes(key) ? 'in' : 'empty');
const filled = (key: string) => mine.has(key) || SLOTS_IN.includes(key);
function renderSlots() {
  const songs = [...mine.values()].filter((o) => isSongKey(o.key)).sort((a, b) => +a.key.slice(5) - +b.key.slice(5));
  const vDone = VOICE_GROUPS.reduce((n, g) => n + g.lines.filter((_, i) => filled(voiceKey(g.id, i))).length, 0), vAll = VOICE_GROUPS.reduce((n, g) => n + g.lines.length, 0);
  const xDone = SFX_SLOTS.filter((s) => filled(s.key)).length;
  $('#slotsN').innerHTML = `מולאו ${L(String(vDone + xDone))} מתוך ${L(String(SLOT_TOTAL))}`;
  $('#sl-voice').innerHTML = `<h3>${BUBBLE}קולות בעברית<small>${L(`${vDone}/${vAll}`)}</small></h3>
    <p class="note">כל משפט שדמות אומרת בבועת דיבור. מקליטים אותו (או מעלים קובץ), ובמשחק הוא יישמע בדיוק כשהבועה עולה. משפט בלי הקלטה נשאר עם הרטינה העמומה.</p>
    ${VOICE_GROUPS.map((g) => {
      const n = g.lines.filter((_, i) => filled(voiceKey(g.id, i))).length;
      return `<details class="vg${n === g.lines.length ? ' full' : ''}" data-vg="${g.id}"${openVG.has(g.id) ? ' open' : ''}>
        <summary><i class="chev"></i><b>${esc(g.he)}</b><span class="who ${g.who}">${g.who === 'ars' ? 'ערס' : 'לקוח'}</span><small>${L(`${n}/${g.lines.length}`)}</small></summary>
        <div class="rows">${g.lines.map((text, i) => { const k = voiceKey(g.id, i); return `
          <div class="slot ${slotState(k)}" data-key="${k}" data-q="${esc(`${text} ${g.he} קול`.toLowerCase())}">
            <span class="ln">${esc(text)}</span><div class="sb">${slotBtns(k, 'הקלטה')}</div><div class="prog"><i></i></div>
          </div>`; }).join('')}</div>
      </details>`;
    }).join('')}`;
  const more = songs.length < SONG_SLOTS;
  $('#sl-songs').innerHTML = `<h3>${NOTE}שירים לרדיו<small>${L(String(songs.length))}</small></h3>
    <p class="note">השירים שלכם לרדיו בקרוואן. במכשיר הזה הם כבר מתנגנים ברדיו (קודם שלכם, אחר כך של המשחק). אפשר לבחור או לגרור כמה שירים ביחד.</p>
    <div class="rows">${songs.map((o, i) => `
      <div class="slot mysong mine" data-key="${o.key}" data-q="${esc(`${o.name} ${o.file} רדיו שיר`.toLowerCase())}">
        <span class="num">${L(String(i + 1))}</span>
        <button class="ab my sp" data-ssong="${o.key}" aria-label="נגן"><i></i></button>
        <input class="sname" data-sname="${o.key}" value="${esc(o.name)}" maxlength="40" aria-label="שם השיר" dir="auto">
        <span class="time" dir="ltr">${o.secs ? mmss(o.secs) : ''}</span>
        <button class="ic dl" data-dl="${o.key}" title="הורדה (רק זה)" aria-label="הורדה">${DL}</button>
        <button class="ic x" data-sdel="${o.key}" title="מחיקה" aria-label="מחיקה">${BIN}</button>
      </div>`).join('')}
      ${more ? `<div class="slot songadd empty"><span class="num">${PLUS}</span><span class="sl">שיר חדש: גוררים לכאן, או</span><button class="pick" data-songpick>${UP}בחירת שירים</button></div>` : ''}
    </div>`;
  $('#sl-sfx').innerHTML = `<h3>${WAVE}צלילים שחסרים<small>${L(`${xDone}/${SFX_SLOTS.length}`)}</small></h3>
    <div class="rows">${SFX_SLOTS.map((s) => `
      <div class="slot fx ${slotState(s.key)}" data-key="${s.key}" data-q="${esc(`${s.he} ${s.where}`.toLowerCase())}">
        <div class="sl"><b>${esc(s.he)}</b><small>${esc(s.where)}</small></div><div class="sb">${slotBtns(s.key, 'הקלטה')}</div><div class="prog"><i></i></div>
      </div>`).join('')}
      <div class="slot other"><div class="sl"><b>משהו אחר?</b><small>צליל שלא מופיע כאן: נותנים לו שם, כותבים איפה הוא צריך להישמע, ומצרפים קובץ.</small></div>
        <div class="sb"><button class="addNew" data-addnew>${PLUS}צליל חדש</button></div></div>
    </div>`;
}
function slotClick(t: HTMLElement, row: HTMLElement) {
  const b = t.closest<HTMLElement>('button');
  if (!b) return;
  const d = b.dataset;
  if (d.play) playBtn(b, d.play, row);
  else if (d.srec) { const k = d.srec; void record((blob, name) => void fillSlot(k, blob, name), VOICE_OF.get(k)?.text ?? SFX_OF.get(k)?.he); }
  else if (d.spick) { const k = d.spick; pickFile((f) => void fillSlot(k, f, f.name)); }
  else if (d.sdel) void removeMine(d.sdel);
  else if (d.ssong) toggleSong(`s:${d.ssong}`);
  else if (d.songpick !== undefined) pickFile((_f, all) => void addSongs(all), true);
}
/** Fills slot `key` (a spoken line / a missing effect) with the user's file or recording. */
async function fillSlot(key: string, blob: Blob, file: string) {
  if (!SLOT_KEYS.includes(key)) return;
  const test = await decodeCheck(blob);
  if (!test) return;
  const v = VOICE_OF.get(key), sx = SFX_OF.get(key);
  const o: SoundOverride = { key, kind: 'slot', name: v?.text ?? sx?.he ?? key, blob, file, gain: matchGain(test), at: Date.now() };
  if (!(await save(o))) return;
  mine.set(key, o); bufs.delete(`s:${key}`);
  if (v) openVG.add(v.g.id);
  refresh();
  toast(test.duration > MAX_SECS + 0.5 ? `נשמר. הוא ארוך, אז במשחק יתנגנו רק ${MAX_SECS} השניות הראשונות.` : 'נשמר, וכבר עובד במשחק במכשיר הזה.', 'good');
  const row = root.querySelector<HTMLElement>(`.slot[data-key="${key}"]`), btn = row?.querySelector<HTMLElement>('[data-play]');
  if (row && btn) { stopAll(); void play(`s:${key}`, [btn, row]); }
}
/** How long a song is (s): 0 = unknown, null = the browser can't play it. Reads only the header, not the whole song. */
function probe(blob: Blob): Promise<number | null> {
  return new Promise((res) => {
    const a = new Audio(), u = URL.createObjectURL(blob);
    const done = (v: number | null) => { URL.revokeObjectURL(u); a.removeAttribute('src'); res(v); };
    a.preload = 'metadata';
    a.onloadedmetadata = () => done(Number.isFinite(a.duration) ? a.duration : 0);
    a.onerror = () => done(null);
    a.src = u;
  });
}
/** Adds songs to the next free song slots (or, with `at`, puts the first one in that slot). */
async function addSongs(files: File[], at?: string) {
  let added = 0, bad = 0;
  for (const f of files) {
    if (f.size > MAX_SONG_BYTES) { bad++; continue; }
    const secs = await probe(f);
    if (secs === null) { bad++; continue; }
    let key = at;
    if (!key) for (let n = 1; n <= SONG_SLOTS && !key; n++) if (!mine.has(songKey(n))) key = songKey(n);
    if (!key) { toast(`אפשר עד ${L(String(SONG_SLOTS))} שירים`, 'bad'); break; }
    const name = (at && mine.get(at)?.name) || f.name.replace(/\.[a-z0-9]{2,5}$/i, '').replace(/[_]+/g, ' ').trim().slice(0, 40) || 'שיר';
    const o: SoundOverride = { key, kind: 'slot', name, blob: f, file: f.name, gain: 1, at: Date.now(), secs };
    if (!(await save(o))) return;
    const u = songUrls.get(key);
    if (u) { URL.revokeObjectURL(u); songUrls.delete(key); }
    mine.set(key, o); added++; at = undefined;
  }
  refresh();
  if (added) toast(`${added === 1 ? 'השיר נוסף' : `נוספו ${L(String(added))} שירים`} לרדיו, וכבר מתנגן ברדיו במכשיר הזה.${bad ? ` (${L(String(bad))} קבצים לא נקראו)` : ''}`, 'good');
  else if (bad) toast(`לא הצלחתי לקרוא את הקובץ. נסו ${L('mp3')}`, 'bad');
}
root.addEventListener('change', (e) => { // renaming a song
  const t = e.target as HTMLInputElement, k = t.dataset?.sname, o = k ? mine.get(k) : undefined;
  if (!o) return;
  const name = t.value.trim().slice(0, 40);
  if (!name) { t.value = o.name; return; }
  o.name = name;
  void save(o);
});

// ---- the editor under a card: per file, the original, the user's take, pick / record / undo
const pending = new WeakMap<HTMLElement, File>(); // a file dropped on a card with several takes: which one?
function toggleEd(card: HTMLElement, open = !card.classList.contains('editing')) {
  card.classList.toggle('editing', open);
  if (open) renderEd(card); else pending.delete(card);
}
function renderEd(card: HTMLElement) {
  const ed = $('.ed', card), file = pending.get(card);
  const files = [...card.querySelectorAll<HTMLElement>('.f')].map((b) => b.dataset.n!);
  ed.innerHTML = `${file ? `<p class="pend">על איזה מהם לשים את <b dir="ltr">${esc(file.name)}</b>?</p>` : ''}
    ${files.map((n) => {
      const o = mine.get(n);
      return `<div class="er" data-n="${n}">
        <span class="fn" dir="ltr">${n}</span>
        <button class="ab" data-play="o:${n}"><i></i>מקורי</button>
        ${o ? `<button class="ab my" data-play="${n}" title="${esc(o.file)}"><i></i>שלי</button>
               <button class="ic dl" data-dl="${n}" title="הורדה (רק זה)" aria-label="הורדה">${DL}</button>
               <button class="x" data-undo="${n}">${BIN}ביטול</button>`
          : file ? `<button class="put" data-put="${n}">לכאן</button>`
          : `<button class="pick" data-pick="${n}">${UP}קובץ</button><button class="rec" data-rec="${n}">${MIC}הקלטה</button>`}
      </div>`;
    }).join('')}
    <p class="dz">אפשר גם לגרור קובץ שמע אל הכרטיס</p>`;
}
function edClick(t: HTMLElement, card: HTMLElement) {
  const b = t.closest<HTMLElement>('button');
  if (!b) return;
  const d = b.dataset;
  if (d.play) playBtn(b, d.play, card);
  else if (d.pick && isSfx(d.pick)) { const n = d.pick; pickFile((f) => void replace(n, f, f.name)); }
  else if (d.rec && isSfx(d.rec)) { const n = d.rec; void record((blob, name) => void replace(n, blob, name)); }
  else if (d.undo) void removeMine(d.undo);
  else if (d.put && isSfx(d.put)) { const f = pending.get(card); pending.delete(card); if (f) void replace(d.put, f, f.name); }
}

// ---- picking a file / recording
const fileI = $<HTMLInputElement>('#fileI');
let onFile: ((f: File, all: File[]) => void) | null = null;
function pickFile(cb: (f: File, all: File[]) => void, many = false) { onFile = cb; fileI.multiple = many; fileI.value = ''; fileI.click(); }
fileI.addEventListener('change', () => { const all = [...(fileI.files ?? [])]; if (all.length && onFile) onFile(all[0], all); onFile = null; });

const recM = $('#recM');
/** Records from the microphone (up to 20 s); `line` = what to say (shown big). */
async function record(done: (blob: Blob, name: string) => void, line?: string) {
  stopAll();
  let stream: MediaStream;
  try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: true, autoGainControl: true } }); }
  catch { toast('אין גישה למיקרופון. צריך לאשר אותה בדפדפן', 'bad'); return; }
  const type = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg;codecs=opus', 'audio/webm'].find((x) => window.MediaRecorder?.isTypeSupported?.(x)) ?? '';
  let rec: MediaRecorder;
  try { rec = new MediaRecorder(stream, type ? { mimeType: type } : undefined); } catch { stream.getTracks().forEach((k) => k.stop()); toast('הדפדפן הזה לא יודע להקליט', 'bad'); return; }
  const chunks: Blob[] = [], c = ac(), an = c.createAnalyser(), srcN = c.createMediaStreamSource(stream), data = new Uint8Array(256);
  an.fftSize = 512; srcN.connect(an);
  let cancelled = false, raf = 0;
  const t0 = performance.now(), lvl = $('#recLvl'), tEl = $('#recT'), lineEl = $('#recLine');
  lineEl.textContent = line ?? ''; lineEl.hidden = !line;
  const finish = () => {
    cancelAnimationFrame(raf); srcN.disconnect(); stream.getTracks().forEach((k) => k.stop());
    recM.hidden = true;
  };
  const tick = () => {
    an.getByteTimeDomainData(data);
    let peak = 0;
    for (const v of data) peak = Math.max(peak, Math.abs(v - 128) / 128);
    lvl.style.transform = `scaleX(${Math.min(1, peak * 1.6).toFixed(3)})`;
    const s = (performance.now() - t0) / 1000;
    tEl.textContent = mmss(s);
    if (s >= 20 && rec.state === 'recording') rec.stop();
    raf = requestAnimationFrame(tick);
  };
  rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
  rec.onstop = () => {
    finish();
    if (cancelled || !chunks.length) return;
    const blob = new Blob(chunks, { type: rec.mimeType || type || 'audio/webm' });
    const ext = /mp4|aac/.test(blob.type) ? 'm4a' : /ogg/.test(blob.type) ? 'ogg' : 'webm';
    done(blob, `recording.${ext}`);
  };
  $<HTMLButtonElement>('#recStop').onclick = () => { if (rec.state === 'recording') rec.stop(); };
  $<HTMLButtonElement>('#recCancel').onclick = () => { cancelled = true; if (rec.state === 'recording') rec.stop(); else finish(); };
  recM.hidden = false;
  rec.start();
  raf = requestAnimationFrame(tick);
}

// ---- another new sound (not one of the slots): a name, where it plays, a file
const newM = $('#newM'), nmName = $<HTMLInputElement>('#nmName'), nmWhere = $<HTMLTextAreaElement>('#nmWhere'), nmFile = $('#nmFile');
let nmBlob: { blob: Blob; file: string; buf: AudioBuffer } | null = null;
function renderNewFile() {
  nmFile.innerHTML = nmBlob
    ? `<div class="chosen"><button class="ab" data-try><i></i>האזנה</button><b dir="auto">${esc(nmBlob.file)}</b><small dir="ltr">${mmss(nmBlob.buf.duration)}</small><button class="x" data-clear>${BIN}</button></div>`
    : `<div class="dropz"><button class="pick" data-npick>${UP}בחירת קובץ</button><button class="rec" data-nrec>${MIC}הקלטה</button><small>או גוררים לכאן קובץ שמע</small></div>`;
}
async function setNewFile(blob: Blob, file: string) {
  const buf = await decodeCheck(blob);
  if (!buf) return;
  nmBlob = { blob, file, buf };
  renderNewFile();
}
function openNew(file?: File) {
  closeModals();
  nmBlob = null; nmName.value = ''; nmWhere.value = ''; renderNewFile();
  newM.hidden = false;
  if (file) void setNewFile(file, file.name);
  setTimeout(() => nmName.focus(), 50);
}
let trySrc: AudioBufferSourceNode | null = null;
newM.addEventListener('click', (e) => {
  const t = e.target as HTMLElement, b = t.closest<HTMLElement>('button');
  if (t === newM || t.closest('[data-close]')) { closeModals(); return; }
  if (!b) return;
  if (b.dataset.npick !== undefined) pickFile((f) => void setNewFile(f, f.name));
  else if (b.dataset.nrec !== undefined) void record((blob, name) => void setNewFile(blob, name));
  else if (b.dataset.clear !== undefined) { nmBlob = null; renderNewFile(); }
  else if (b.dataset.try !== undefined && nmBlob) {
    stopAll(); try { trySrc?.stop(); } catch { /* done */ }
    const c = ac(), s = c.createBufferSource(); s.buffer = nmBlob.buf; s.connect(out!); s.start(); trySrc = s;
  }
});
$('#nmSave').addEventListener('click', async () => {
  const name = nmName.value.trim();
  if (!name) { toast('חסר שם', 'bad'); nmName.focus(); return; }
  if (!nmBlob) { toast('חסר קובץ: בוחרים, מקליטים או גוררים', 'bad'); return; }
  const at = Date.now(), key = `new:${at}`;
  const o: SoundOverride = { key, kind: 'new', name, where: nmWhere.value.trim(), blob: nmBlob.blob, file: nmBlob.file, gain: matchGain(nmBlob.buf), at };
  if (!(await save(o))) return;
  mine.set(key, o);
  closeModals();
  refresh();
  toast('הצליל נשמר. שולחים אותו בהורדה למטה.', 'good');
  $('#g-mine').scrollIntoView({ behavior: 'smooth', block: 'start' });
});
function closeModals() {
  try { trySrc?.stop(); } catch { /* done */ }
  newM.hidden = true; $('#sendM').hidden = true;
}
$('#sendM').addEventListener('click', (e) => { const t = e.target as HTMLElement; if (t === $('#sendM') || t.closest('[data-close]')) closeModals(); });

// ---- what changed: badges on the cards, the slots, the new ones' group, the bar at the bottom
function refresh() {
  renderSlots();
  root.querySelectorAll<HTMLElement>('main .snd[data-g]').forEach((card) => {
    let any = false;
    card.querySelectorAll<HTMLElement>('.f').forEach((f) => { const m = mine.has(f.dataset.n!); f.classList.toggle('mine', m); any ||= m; });
    card.classList.toggle('mine', any);
    if (card.classList.contains('editing')) renderEd(card);
  });
  const all = [...mine.values()], extra = all.filter((o) => o.kind === 'new' || o.kind === 'song'), g = $('#g-mine');
  g.hidden = !extra.length;
  g.innerHTML = extra.length ? `<h2><span class="dot"></span>צלילים חדשים שהוספת<small>${L(String(extra.length))}</small></h2>
    <p class="note">שמור רק במכשיר הזה. ${L('Claude')} מחבר אותם למשחק אחרי שתשלחו.</p>
    <div class="cards">${extra.map((o) => `<div class="snd new" data-key="${o.key}">
      <button class="pl" data-play="m:${o.key}" aria-label="נגן"><i></i></button>
      <div class="tx"><b>${esc(o.name)}<em class="lp">${o.kind === 'song' ? 'שיר לרדיו' : 'צליל חדש'}</em></b>
        ${o.where ? `<small>${esc(o.where)}</small>` : ''}
        <div class="fs"><span class="fname" dir="auto">${esc(o.file)}</span><button class="ic dl" data-dl="${o.key}" title="הורדה (רק זה)" aria-label="הורדה">${DL}</button><button class="x" data-delnew="${o.key}">${BIN}מחיקה</button></div></div>
      <div class="prog"><i></i></div></div>`).join('')}</div>` : '';
  const cnt = (f: (o: SoundOverride) => boolean) => all.filter(f).length;
  const rep = cnt((o) => o.kind === 'replace'), voices = cnt((o) => VOICE_OF.has(o.key)), songs = cnt((o) => o.kind === 'slot' && isSongKey(o.key)), fx = cnt((o) => SFX_OF.has(o.key));
  const chg = $('#chg');
  chg.hidden = !mine.size;
  document.body.classList.toggle('hasChg', mine.size > 0);
  if (!mine.size) chg.innerHTML = '';
  else {
    const parts = [rep && `הוחלפו ${L(String(rep))}`, voices && `קולות ${L(String(voices))}`, songs && `שירים ${L(String(songs))}`, fx && `צלילים ${L(String(fx))}`, extra.length && `חדשים ${L(String(extra.length))}`].filter(Boolean).join(' · ');
    chg.innerHTML = `<div class="ci"><b>${parts}</b><small>${rep + voices + songs + fx ? 'כבר עובד במשחק במכשיר הזה. ' : ''}כדי שכולם ישמעו: מורידים ושולחים ל־${L('Claude')}.</small></div>
      <button class="send" id="send">${DL}הורדת הכל</button><button class="undo" id="undoAll">${BIN}ביטול הכל</button>`;
    $('#send').onclick = () => void exportZip([...mine.values()]);
    $('#undoAll').onclick = async () => {
      if (!confirm(`למחוק את כל מה שהחלפת, הקלטת והוספת (${mine.size})? אין דרך לשחזר את זה, אז כדאי להוריד קודם.`)) return;
      for (const k of [...mine.keys()]) await delSound(k).catch(() => { /* gone */ });
      stopAll(); song.removeAttribute('src'); songId = '';
      for (const u of songUrls.values()) URL.revokeObjectURL(u);
      songUrls.clear(); mine.clear(); bufs.clear(); refresh();
      toast('הכל חזר למקור');
    };
  }
  applySearch();
  sync();
}

// ---- download: one zip with the files + a list (Hebrew for the user, JSON for Claude); all of them or one
function extOf(o: SoundOverride) {
  const m = /\.([a-z0-9]{2,5})$/i.exec(o.file);
  if (m) return m[1].toLowerCase();
  return /mpeg|mp3/.test(o.blob.type) ? 'mp3' : /wav/.test(o.blob.type) ? 'wav' : /ogg/.test(o.blob.type) ? 'ogg' : /mp4|aac/.test(o.blob.type) ? 'm4a' : 'webm';
}
async function exportOne(key: string) {
  const o = mine.get(key);
  if (o) await exportZip([o], key.replace(/[^a-z0-9_]/gi, '').slice(0, 20) || 'one');
}
async function exportZip(list: SoundOverride[], one?: string) {
  if (!list.length) return;
  const enc = new TextEncoder(), stamp = new Date(), files: { name: string; data: Uint8Array<ArrayBuffer> }[] = [], lines: string[] = [];
  const json: { exported: string; replace: object[]; slots: object[]; add: object[] } = { exported: stamp.toISOString(), replace: [], slots: [], add: [] };
  let k = 0;
  const g = (o: SoundOverride) => +o.gain.toFixed(3);
  for (const o of list) {
    const data = new Uint8Array(await o.blob.arrayBuffer()), id = soundId(o);
    if (o.kind === 'replace') {
      const name = `replace/${o.key}.${extOf(o)}`;
      files.push({ name, data });
      json.replace.push({ id, sound: o.key, file: name, from: o.file, gain: g(o) });
      lines.push(`החלפה של ${o.key} · קובץ: ${name} (במקור: ${o.file})`);
    } else if (o.kind === 'slot') {
      const v = VOICE_OF.get(o.key), sx = SFX_OF.get(o.key), sg = isSongKey(o.key), name = `${sg ? 'songs' : 'slots'}/${o.key}.${extOf(o)}`;
      files.push({ name, data });
      json.slots.push({ id, key: o.key, type: v ? 'voice' : sg ? 'song' : 'sfx', ...(v ? { group: v.g.id, text: v.text } : { name: o.name }), ...(sx ? { where: sx.where } : {}),
        ...(o.secs ? { secs: +o.secs.toFixed(1) } : {}), file: name, from: o.file, gain: g(o) });
      lines.push(v ? `קול (${v.g.he}): ${v.text} · קובץ: ${name}` : sg ? `שיר לרדיו: ${o.name} · קובץ: ${name}` : `${o.name} · קובץ: ${name}`);
    } else {
      const name = `new/${++k}.${extOf(o)}`;
      files.push({ name, data });
      json.add.push({ id, n: k, kind: o.kind, name: o.name, where: o.where ?? '', file: name, from: o.file, gain: g(o) });
      lines.push(`${o.kind === 'song' ? 'שיר חדש לרדיו' : 'צליל חדש'} ${k}: ${o.name}${o.where ? `. איפה: ${o.where}` : ''} · קובץ: ${name}`);
    }
  }
  files.push({ name: 'list.json', data: enc.encode(JSON.stringify(json, null, 2)) });
  files.push({ name: 'list.txt', data: enc.encode(`\ufeffצלילים מלוח הצלילים, ${stamp.toLocaleString('he-IL')}\n\n${lines.join('\n')}\n`) });
  const p2 = (v: number) => String(v).padStart(2, '0');
  const zipName = `sounds-for-claude-${stamp.getFullYear()}-${p2(stamp.getMonth() + 1)}-${p2(stamp.getDate())}-${p2(stamp.getHours())}${p2(stamp.getMinutes())}${one ? `-${one}` : ''}.zip`;
  const url = URL.createObjectURL(zip(files)), a = document.createElement('a');
  a.href = url; a.download = zipName; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
  $('#zipName').textContent = zipName;
  closeModals();
  $('#sendM').hidden = false;
}

// ---- dragging files in (desktop): onto a sound = swap it; onto a slot = fill it; songs = add; else = a new sound
const hasFiles = (e: DragEvent) => !!e.dataTransfer && [...e.dataTransfer.types].includes('Files');
let dragDepth = 0, over: HTMLElement | null = null;
const setOver = (el: HTMLElement | null) => { if (over !== el) { over?.classList.remove('over'); over = el; over?.classList.add('over'); } };
/** Where a file dropped at `t` would go (the element to light up). */
const dropTarget = (t: HTMLElement) => (!newM.hidden ? $('.mbox', newM)
  : t.closest<HTMLElement>('.slot[data-key]') ?? t.closest<HTMLElement>('#sl-songs') ?? t.closest<HTMLElement>('main .snd[data-g]'));
window.addEventListener('dragenter', (e) => { if (hasFiles(e)) { dragDepth++; document.body.classList.add('dragging'); } });
window.addEventListener('dragleave', (e) => { if (hasFiles(e) && --dragDepth <= 0) { dragDepth = 0; document.body.classList.remove('dragging'); setOver(null); } });
window.addEventListener('dragover', (e) => {
  if (!hasFiles(e)) return;
  e.preventDefault();
  e.dataTransfer!.dropEffect = 'copy';
  setOver(dropTarget(e.target as HTMLElement));
});
window.addEventListener('drop', (e) => {
  if (!hasFiles(e)) return;
  e.preventDefault();
  dragDepth = 0; document.body.classList.remove('dragging'); setOver(null);
  const files = [...e.dataTransfer!.files], file = files[0], t = e.target as HTMLElement;
  if (!file) return;
  if (!newM.hidden) { void setNewFile(file, file.name); return; }
  const slot = t.closest<HTMLElement>('.slot[data-key]');
  if (slot && isSongKey(slot.dataset.key!)) { void addSongs(files, slot.dataset.key); return; }
  if (slot && SLOT_KEYS.includes(slot.dataset.key!)) { void fillSlot(slot.dataset.key!, file, file.name); return; }
  if (t.closest('#sl-songs')) { void addSongs(files); return; }
  const chip = t.closest<HTMLElement>('.f, .er'), card = t.closest<HTMLElement>('main .snd[data-g]');
  const n = chip?.dataset.n;
  if (n && isSfx(n)) { void replace(n, file, file.name); return; }
  if (card) {
    const fs = [...card.querySelectorAll<HTMLElement>('.f')].map((b) => b.dataset.n!);
    if (fs.length === 1 && isSfx(fs[0])) { void replace(fs[0], file, file.name); return; }
    pending.set(card, file); toggleEd(card, true); renderEd(card);
    return;
  }
  openNew(file);
});

// ---- start: what's on this device (the ones Claude already put into the game are cleared)
renderSlots();
void (async () => {
  try {
    const done = await dropApplied();
    for (const o of await listSounds()) if (o.kind === 'replace' ? isSfx(o.key) : o.kind === 'slot' ? isSlot(o.key) : true) mine.set(o.key, o);
    refresh();
    if (done) toast(`${L(String(done))} מהצלילים ששלחת כבר נכנסו למשחק לכולם, אז הם ירדו מהרשימה.`, 'good');
  } catch { /* no storage here (private mode): the board still plays */ }
})();
