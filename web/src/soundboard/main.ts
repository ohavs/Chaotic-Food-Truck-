// The sound board (sounds.html): every sound effect and radio song in the game, grouped, each with a Hebrew name and
// where it plays, so the user can listen to all of them without playing. A small page of its own (no three.js):
// effects through Web Audio (loops loop the way the game loops them), songs through one <audio> element.
// The user can also swap a sound for their own (pick a file, drag one in or record one) and add new sounds / radio
// songs. All of that stays on this device (view/soundStore.ts): replacements already play in the game here; "send"
// packs everything into one zip for Claude, who puts it into the game for everyone.
import './board.css';
import { BOARD } from '../data/soundboard';
import { LOOPS, LOOP_PAD, SFX_NAMES, type SfxName } from '../data/sounds';
import { SONGS } from '../data/radio';
import { MAX_LOOP_SECS, MAX_SECS, delSound, dropApplied, listSounds, matchGain, prepBuffer, putSound, type MineKind, type SoundOverride } from '../view/soundStore';
import { zip } from './zip';

const L = (t: string) => `\u2066${t}\u2069`;
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));
const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const clamp01 = (v: number) => (Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0.8);
const isSfx = (n: string): n is SfxName => (SFX_NAMES as readonly string[]).includes(n);
let vol = clamp01(+(localStorage.getItem('cft-vol') ?? 0.8)); // the game's own volume setting

const UP = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 15V4m0 0L7.5 8.5M12 4l4.5 4.5M5 14v4.5A1.5 1.5 0 0 0 6.5 20h11a1.5 1.5 0 0 0 1.5-1.5V14" stroke="currentColor" stroke-width="2.2" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const MIC = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="8.5" y="3" width="7" height="11.5" rx="3.5" fill="currentColor"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21" stroke="currentColor" stroke-width="2.2" fill="none" stroke-linecap="round"/></svg>';
const BIN = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 7h14M10 7V5h4v2M7 7l1 12.5h8L17 7" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const PLUS = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14" stroke="currentColor" stroke-width="2.8" stroke-linecap="round"/></svg>';

// ------------------------------------------------------------------ page
const root = document.getElementById('sb')!;
root.innerHTML = `
<header class="hero">
  <a class="back" href="./"><i class="chev"></i>חזרה למשחק</a>
  <h1>כל הצלילים</h1>
  <p class="sub">ההמבורגר של אמאש'ך · ${L(String(SFX_NAMES.length))} צלילים · ${L(String(SONGS.length))} שירים ברדיו</p>
  <p class="how">לוחצים על כפתור כדי לשמוע. רוצים צליל אחר? לוחצים "החלפה" ליד הצליל (בוחרים קובץ, מקליטים, או גוררים קובץ עליו).
    הוא מתחלף מיד במשחק במכשיר הזה, וכששולחים ל־${L('Claude')} הוא נכנס לכולם.</p>
  <button class="addNew" id="addNew">${PLUS}צליל חדש או שיר לרדיו</button>
</header>
<div class="tools">
  <label class="search"><i class="mag"></i><input id="q" type="search" placeholder="חיפוש צליל…" autocomplete="off"></label>
  <label class="vol" title="עוצמה"><svg class="spk" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 9.5h4l5.5-4.5v14L7 14.5H3z" fill="currentColor"/><path d="M15.5 8.8a4.5 4.5 0 0 1 0 6.4M18 6.3a8 8 0 0 1 0 11.4" stroke="currentColor" stroke-width="2.2" fill="none" stroke-linecap="round"/></svg><input id="vol" type="range" min="0" max="1" step="0.05" dir="ltr"></label>
  <button class="stop" id="stop" disabled><i></i>עצור</button>
</div>
<nav class="cats">${BOARD.map((g) => `<a href="#g-${g.id}" style="--gc:${g.color}">${g.he}</a>`).join('')}<a href="#g-radio" style="--gc:#5ec8ff">רדיו</a></nav>
<main>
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
  <p class="note">השירים שמתנגנים ברדיו של קרוואן הצוות. שיר נגמר, השיר הבא מתחיל. שיר משלכם? "צליל חדש או שיר לרדיו" למעלה.</p>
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
<div id="dragHint">משחררים על צליל כדי להחליף אותו, או בכל מקום אחר כדי להוסיף צליל חדש</div>
<input type="file" id="fileI" accept="audio/*,.mp3,.wav,.ogg,.m4a,.aac,.webm,.opus,.flac" hidden>
<div class="modal" id="newM" hidden><div class="mbox">
  <h3>להוסיף משהו חדש</h3>
  <div class="seg"><button data-k="new" class="on">צליל</button><button data-k="song">שיר לרדיו</button></div>
  <label class="fl"><span>שם</span><input id="nmName" maxlength="40" autocomplete="off"></label>
  <label class="fl wh"><span>איפה הוא צריך להתנגן במשחק?</span><textarea id="nmWhere" rows="2" maxlength="300"></textarea></label>
  <div class="fileBox" id="nmFile"></div>
  <div class="mrow"><button class="ok" id="nmSave">שמירה</button><button class="ghost" data-close>ביטול</button></div>
</div></div>
<div class="modal" id="recM" hidden><div class="mbox recbox">
  <h3>מקליט…</h3>
  <div class="meter"><i id="recLvl"></i></div>
  <b class="rtime" id="recT" dir="ltr">0:00</b>
  <small>עד ${L('20')} שניות. מדברים קרוב לטלפון או למחשב.</small>
  <div class="mrow"><button class="ok" id="recStop"><i class="sq"></i>סיום</button><button class="ghost" id="recCancel">ביטול</button></div>
</div></div>
<div class="modal" id="sendM" hidden><div class="mbox">
  <h3>עוד שני צעדים</h3>
  <ol class="steps">
    <li>הקובץ <b dir="ltr" id="zipName"></b> ירד למכשיר (בתיקיית ההורדות).</li>
    <li>מעלים אותו לגוגל דרייב, או מצרפים אותו בצ'אט עם ${L('Claude')}.</li>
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

/** The user's own sounds on this device, by key (a game sound's name, or 'new:<time>'). */
const mine = new Map<string, SoundOverride>();
const maxFor = (o: SoundOverride) => (o.kind === 'song' ? 900 : o.kind === 'new' ? 60 : LOOPS[o.key as SfxName] !== undefined ? MAX_LOOP_SECS : MAX_SECS);
/** Play ids: 'fart3' = what the game plays now (the user's take if they swapped it), 'o:fart3' = the game's own
 *  recording, 'm:<key>' = one of the user's new sounds. */
const bufs = new Map<string, Promise<AudioBuffer | null>>();
function bufFor(id: string): Promise<AudioBuffer | null> {
  let p = bufs.get(id);
  if (p) return p;
  const o = id.startsWith('m:') ? mine.get(id.slice(2)) : id.startsWith('o:') ? undefined : mine.get(id);
  if (o) p = o.blob.arrayBuffer().then((b) => prepBuffer(ac(), b, o.gain, maxFor(o))).catch(() => null);
  else if (id.startsWith('m:')) p = Promise.resolve(null);
  else {
    const n = id.replace(/^o:/, '');
    p = fetch(`./assets/audio/${n}.mp3`).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(n))))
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
  const n = id.replace(/^o:/, '') as SfxName, Lp = id.startsWith('m:') ? undefined : LOOPS[n];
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

root.addEventListener('click', (ev) => {
  const t = ev.target as HTMLElement;
  const card = t.closest<HTMLElement>('.snd'), all = t.closest<HTMLElement>('.all');
  const f = t.closest<HTMLElement>('.f'), pb = t.closest<HTMLElement>('[data-play]');
  if (t.closest('.ed') && card) { edClick(t, card); return; }
  if (t.closest('.edb') && card) { toggleEd(card); return; }
  if (t.closest('[data-delnew]')) { void removeMine(t.closest<HTMLElement>('[data-delnew]')!.dataset.delnew!); return; }
  if (pb) { // a button that plays one id (new sounds)
    if (now?.els.includes(pb) && !owner) { stopAll(); return; }
    stopAll();
    void play(pb.dataset.play!, card ? [pb, card] : [pb]);
  } else if (f && card) { // one file
    if (now?.els.includes(f) && !owner) { stopAll(); return; }
    stopAll();
    void play(f.dataset.n!, [f, card]);
  } else if (t.closest('.snd .pl') && card) { // the card's big button: all its takes in a row
    run([...card.querySelectorAll<HTMLElement>('.f')].map((b) => ({ id: b.dataset.n!, els: [b, card] })), card);
  } else if (all) { // a whole group (loops: 5 s each)
    const sec = all.closest('section')!;
    const list = [...sec.querySelectorAll<HTMLElement>('.snd')].filter((c) => !c.hidden)
      .flatMap((c) => [...c.querySelectorAll<HTMLElement>('.f')].map((b) => ({ id: b.dataset.n!, els: [b, c], loopFor: 5 })));
    if (list.length) run(list, all);
  } else if (t.closest('.song .pl')) {
    toggleSong(+t.closest<HTMLElement>('.song')!.dataset.i!);
  }
});
stopB.addEventListener('click', stopAll);

// ------------------------------------------------------------------ radio songs (one <audio>)
const song = new Audio();
song.preload = 'none';
let songI = -1;
const songRow = (i: number) => root.querySelector<HTMLElement>(`.song[data-i="${i}"]`);
function toggleSong(i: number) {
  if (songI === i && !song.paused) { song.pause(); sync(); return; }
  token++; queue = []; end(); setOwner(null);
  if (songI !== i) {
    if (songI >= 0) resetRow(songI);
    songI = i; song.src = `./assets/audio/radio/${SONGS[i].file}`;
  }
  song.volume = vol;
  void song.play().catch(() => { /* blocked */ });
  sync();
}
function resetRow(i: number) {
  const r = songRow(i);
  if (!r) return;
  r.classList.remove('on');
  $<HTMLInputElement>('.seek', r).value = '0';
  $('.time', r).textContent = mmss(SONGS[i].secs);
}
function stopSong() { if (songI >= 0 && !song.paused) song.pause(); }
song.addEventListener('ended', () => { const n = (songI + 1) % SONGS.length; resetRow(songI); songI = -1; toggleSong(n); });
song.addEventListener('pause', () => sync());
song.addEventListener('play', () => sync());
root.querySelectorAll<HTMLInputElement>('.seek').forEach((s) => s.addEventListener('input', () => {
  const i = +s.closest<HTMLElement>('.song')!.dataset.i!;
  if (songI !== i) toggleSong(i);
  song.currentTime = +s.value;
}));

function sync() {
  const songOn = songI >= 0 && !song.paused;
  root.querySelectorAll<HTMLElement>('.song').forEach((r) => r.classList.toggle('on', songOn && +r.dataset.i! === songI));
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
  if (songI >= 0 && !song.paused) {
    const r = songRow(songI);
    if (r) {
      const sk = $<HTMLInputElement>('.seek', r);
      if (document.activeElement !== sk) sk.value = String(song.currentTime);
      $('.time', r).textContent = `${mmss(song.currentTime)} / ${mmss(SONGS[songI].secs)}`;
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
qI.addEventListener('input', () => {
  const q = qI.value.trim().toLowerCase();
  root.querySelectorAll<HTMLElement>('main .snd[data-q], .song').forEach((c) => { c.hidden = !!q && !c.dataset.q!.includes(q); });
  root.querySelectorAll<HTMLElement>('section.grp:not(#g-mine)').forEach((s) => { s.hidden = !s.querySelector('.snd:not([hidden]), .song:not([hidden])'); });
});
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
const MAX_BYTES = 30 * 1024 * 1024;
/** Reads a dropped / picked / recorded file: null (with a note) when it isn't audio the browser can play. */
async function decodeCheck(blob: Blob): Promise<AudioBuffer | null> {
  if (blob.size > MAX_BYTES) { toast('הקובץ גדול מדי (עד 30 מגה)', 'bad'); return null; }
  try { return await ac().decodeAudioData(await blob.arrayBuffer()); } catch { toast(`לא הצלחתי לקרוא את הקובץ הזה. נסו ${L('mp3')} או ${L('wav')}`, 'bad'); return null; }
}
const cardsOf = (n: string) => [...root.querySelectorAll<HTMLElement>(`.snd .f[data-n="${n}"]`)].map((f) => f.closest<HTMLElement>('.snd')!);

/** Puts the user's take in place of game sound n (this device: the board and the game). */
async function replace(n: SfxName, blob: Blob, file: string) {
  const test = await decodeCheck(blob);
  if (!test) return;
  const orig = await bufFor(`o:${n}`);
  const o: SoundOverride = { key: n, kind: 'replace', name: n, blob, file, gain: matchGain(test, orig), at: Date.now() };
  try { await putSound(o); } catch { toast('לא הצלחתי לשמור במכשיר (אולי מצב גלישה בסתר?)', 'bad'); return; }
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
  mine.delete(key); bufs.delete(key); bufs.delete(`m:${key}`);
  refresh();
  toast(o.kind === 'replace' ? `${key} חזר לצליל המקורי` : 'נמחק');
}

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
  if (d.play) {
    if (now?.els.includes(b) && !owner) { stopAll(); return; }
    stopAll(); void play(d.play, [b, card]);
  } else if (d.pick && isSfx(d.pick)) { const n = d.pick; pickFile((f) => void replace(n, f, f.name)); }
  else if (d.rec && isSfx(d.rec)) { const n = d.rec; void record((blob, name) => void replace(n, blob, name)); }
  else if (d.undo) void removeMine(d.undo);
  else if (d.put && isSfx(d.put)) { const f = pending.get(card); pending.delete(card); if (f) void replace(d.put, f, f.name); }
}

// ---- picking a file / recording
const fileI = $<HTMLInputElement>('#fileI');
let onFile: ((f: File) => void) | null = null;
function pickFile(cb: (f: File) => void) { onFile = cb; fileI.value = ''; fileI.click(); }
fileI.addEventListener('change', () => { const f = fileI.files?.[0]; if (f && onFile) onFile(f); onFile = null; });

const recM = $('#recM');
async function record(done: (blob: Blob, name: string) => void) {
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
  const t0 = performance.now(), lvl = $('#recLvl'), tEl = $('#recT');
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

// ---- new sound / radio song
const newM = $('#newM'), nmName = $<HTMLInputElement>('#nmName'), nmWhere = $<HTMLTextAreaElement>('#nmWhere'), nmFile = $('#nmFile');
let nmKind: Exclude<MineKind, 'replace'> = 'new', nmBlob: { blob: Blob; file: string; buf: AudioBuffer } | null = null;
function setKind(k: typeof nmKind) {
  nmKind = k;
  newM.querySelectorAll<HTMLElement>('.seg button').forEach((b) => b.classList.toggle('on', b.dataset.k === k));
  $('.wh', newM).hidden = k === 'song';
  nmName.placeholder = k === 'song' ? 'שם השיר' : 'למשל: מייבש ידיים';
  nmWhere.placeholder = 'למשל: כשלקוח מייבש ידיים בשירותים';
}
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
  nmBlob = null; nmName.value = ''; nmWhere.value = ''; setKind('new'); renderNewFile();
  newM.hidden = false;
  if (file) void setNewFile(file, file.name);
  setTimeout(() => nmName.focus(), 50);
}
let trySrc: AudioBufferSourceNode | null = null;
newM.addEventListener('click', (e) => {
  const t = e.target as HTMLElement, b = t.closest<HTMLElement>('button');
  if (t === newM || t.closest('[data-close]')) { closeModals(); return; }
  if (!b) return;
  if (b.dataset.k) setKind(b.dataset.k as typeof nmKind);
  else if (b.dataset.npick !== undefined) pickFile((f) => void setNewFile(f, f.name));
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
  const o: SoundOverride = { key, kind: nmKind, name, where: nmKind === 'song' ? undefined : nmWhere.value.trim(), blob: nmBlob.blob, file: nmBlob.file,
    gain: nmKind === 'song' ? 1 : matchGain(nmBlob.buf), at };
  try { await putSound(o); } catch { toast('לא הצלחתי לשמור במכשיר (אולי מצב גלישה בסתר?)', 'bad'); return; }
  mine.set(key, o);
  closeModals();
  refresh();
  toast(nmKind === 'song' ? 'השיר נשמר. שולחים אותו בכפתור למטה.' : 'הצליל נשמר. שולחים אותו בכפתור למטה.', 'good');
  $('#g-mine').scrollIntoView({ behavior: 'smooth', block: 'start' });
});
$('#addNew').addEventListener('click', () => openNew());
function closeModals() {
  try { trySrc?.stop(); } catch { /* done */ }
  newM.hidden = true; $('#sendM').hidden = true;
}
$('#sendM').addEventListener('click', (e) => { const t = e.target as HTMLElement; if (t === $('#sendM') || t.closest('[data-close]')) closeModals(); });

// ---- what changed: badges on the cards, the new ones' group, the bar at the bottom
function refresh() {
  root.querySelectorAll<HTMLElement>('main .snd[data-g]').forEach((card) => {
    let any = false;
    card.querySelectorAll<HTMLElement>('.f').forEach((f) => { const m = mine.has(f.dataset.n!); f.classList.toggle('mine', m); any ||= m; });
    card.classList.toggle('mine', any);
    if (card.classList.contains('editing')) renderEd(card);
  });
  const extra = [...mine.values()].filter((o) => o.kind !== 'replace'), g = $('#g-mine');
  g.hidden = !extra.length;
  g.innerHTML = extra.length ? `<h2><span class="dot"></span>מה שהוספת<small>${L(String(extra.length))}</small></h2>
    <p class="note">שמור רק במכשיר הזה עד שתשלחו ל־${L('Claude')}.</p>
    <div class="cards">${extra.map((o) => `<div class="snd new" data-key="${o.key}">
      <button class="pl" data-play="m:${o.key}" aria-label="נגן"><i></i></button>
      <div class="tx"><b>${esc(o.name)}<em class="lp">${o.kind === 'song' ? 'שיר לרדיו' : 'צליל חדש'}</em></b>
        ${o.where ? `<small>${esc(o.where)}</small>` : ''}
        <div class="fs"><span class="fname" dir="auto">${esc(o.file)}</span><button class="x" data-delnew="${o.key}">${BIN}מחיקה</button></div></div>
      <div class="prog"><i></i></div></div>`).join('')}</div>` : '';
  const rep = [...mine.values()].filter((o) => o.kind === 'replace').length, chg = $('#chg');
  chg.hidden = !mine.size;
  document.body.classList.toggle('hasChg', mine.size > 0);
  if (!mine.size) { chg.innerHTML = ''; return; }
  const parts = [rep ? `הוחלפו ${L(String(rep))}` : '', extra.length ? `נוספו ${L(String(extra.length))}` : ''].filter(Boolean).join(' · ');
  chg.innerHTML = `<div class="ci"><b>${parts}</b><small>${rep ? 'ההחלפות כבר עובדות במשחק במכשיר הזה. ' : ''}כדי שכולם ישמעו, שולחים ל־${L('Claude')}.</small></div>
    <button class="send" id="send">${UP}שליחה</button><button class="undo" id="undoAll">${BIN}ביטול הכל</button>`;
  $('#send').onclick = () => void exportAll();
  $('#undoAll').onclick = async () => {
    if (!confirm('לבטל את כל השינויים? הצלילים המקוריים יחזרו.')) return;
    for (const k of [...mine.keys()]) await delSound(k).catch(() => { /* gone */ });
    stopAll(); mine.clear(); bufs.clear(); refresh();
    toast('הכל חזר למקור');
  };
}

// ---- export: one zip with the files + a list (Hebrew for the user, JSON for Claude)
function extOf(o: SoundOverride) {
  const m = /\.([a-z0-9]{2,5})$/i.exec(o.file);
  if (m) return m[1].toLowerCase();
  return /mpeg|mp3/.test(o.blob.type) ? 'mp3' : /wav/.test(o.blob.type) ? 'wav' : /ogg/.test(o.blob.type) ? 'ogg' : /mp4|aac/.test(o.blob.type) ? 'm4a' : 'webm';
}
async function exportAll() {
  const enc = new TextEncoder(), stamp = new Date(), files: { name: string; data: Uint8Array<ArrayBuffer> }[] = [], lines: string[] = [];
  const json: { exported: string; replace: object[]; add: object[] } = { exported: stamp.toISOString(), replace: [], add: [] };
  let k = 0;
  for (const o of mine.values()) {
    const data = new Uint8Array(await o.blob.arrayBuffer());
    if (o.kind === 'replace') {
      const name = `replace/${o.key}.${extOf(o)}`;
      files.push({ name, data });
      json.replace.push({ sound: o.key, file: name, from: o.file, gain: +o.gain.toFixed(3) });
      lines.push(`להחליף את ${o.key} בקובץ ${name} (במקור: ${o.file})`);
    } else {
      const name = `new/${++k}.${extOf(o)}`;
      files.push({ name, data });
      json.add.push({ n: k, kind: o.kind, name: o.name, where: o.where ?? '', file: name, from: o.file, gain: +o.gain.toFixed(3) });
      lines.push(`${o.kind === 'song' ? 'שיר חדש לרדיו' : 'צליל חדש'} ${k}: ${o.name}${o.where ? `. איפה: ${o.where}` : ''} (${name})`);
    }
  }
  files.push({ name: 'list.json', data: enc.encode(JSON.stringify(json, null, 2)) });
  files.push({ name: 'list.txt', data: enc.encode(`\ufeffצלילים מלוח הצלילים, ${stamp.toLocaleString('he-IL')}\n\n${lines.join('\n')}\n`) });
  const p2 = (v: number) => String(v).padStart(2, '0');
  const zipName = `sounds-for-claude-${stamp.getFullYear()}-${p2(stamp.getMonth() + 1)}-${p2(stamp.getDate())}-${p2(stamp.getHours())}${p2(stamp.getMinutes())}.zip`;
  const url = URL.createObjectURL(zip(files)), a = document.createElement('a');
  a.href = url; a.download = zipName; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
  $('#zipName').textContent = zipName;
  closeModals();
  $('#sendM').hidden = false;
}

// ---- dragging a file in (desktop): onto a sound = swap it; anywhere else = a new sound
const hasFiles = (e: DragEvent) => !!e.dataTransfer && [...e.dataTransfer.types].includes('Files');
let dragDepth = 0, over: HTMLElement | null = null;
const setOver = (el: HTMLElement | null) => { if (over !== el) { over?.classList.remove('over'); over = el; over?.classList.add('over'); } };
window.addEventListener('dragenter', (e) => { if (hasFiles(e)) { dragDepth++; document.body.classList.add('dragging'); } });
window.addEventListener('dragleave', (e) => { if (hasFiles(e) && --dragDepth <= 0) { dragDepth = 0; document.body.classList.remove('dragging'); setOver(null); } });
window.addEventListener('dragover', (e) => {
  if (!hasFiles(e)) return;
  e.preventDefault();
  e.dataTransfer!.dropEffect = 'copy';
  const t = e.target as HTMLElement;
  setOver(newM.hidden ? t.closest<HTMLElement>('main .snd[data-g]') : $('.mbox', newM));
});
window.addEventListener('drop', (e) => {
  if (!hasFiles(e)) return;
  e.preventDefault();
  dragDepth = 0; document.body.classList.remove('dragging'); setOver(null);
  const file = e.dataTransfer!.files[0], t = e.target as HTMLElement;
  if (!file) return;
  if (!newM.hidden) { void setNewFile(file, file.name); return; }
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
void (async () => {
  try {
    const done = await dropApplied();
    for (const o of await listSounds()) if (o.kind !== 'replace' || isSfx(o.key)) mine.set(o.key, o);
    refresh();
    if (done) toast(`${L(String(done))} מהצלילים ששלחת כבר נכנסו למשחק לכולם, אז הם ירדו מהרשימה.`, 'good');
  } catch { /* no storage here (private mode): the board still plays */ }
})();
