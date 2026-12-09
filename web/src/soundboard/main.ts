// The sound board (sounds.html): every sound effect and radio song in the game, grouped, each with a Hebrew name and
// where it plays, so the user can listen to all of them without playing. A small page of its own (no three.js):
// effects through Web Audio (loops loop the way the game loops them), songs through one <audio> element.
import './board.css';
import { BOARD } from '../data/soundboard';
import { LOOPS, LOOP_PAD, SFX_NAMES, type SfxName } from '../data/sounds';
import { SONGS } from '../data/radio';

const L = (t: string) => `⁦${t}⁩`;
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));
const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const clamp01 = (v: number) => (Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0.8);
let vol = clamp01(+(localStorage.getItem('cft-vol') ?? 0.8)); // the game's own volume setting

// ------------------------------------------------------------------ page
const root = document.getElementById('sb')!;
root.innerHTML = `
<header class="hero">
  <a class="back" href="./"><i class="chev"></i>חזרה למשחק</a>
  <h1>כל הצלילים</h1>
  <p class="sub">ההמבורגר של אמאש'ך · ${L(String(SFX_NAMES.length))} צלילים · ${L(String(SONGS.length))} שירים ברדיו</p>
  <p class="how">לוחצים על כפתור כדי לשמוע. על כל כפתור כתוב שם הקובץ באנגלית (למשל ${L('fart3')}). כדי לבקש לשנות צליל, שולחים את השם הזה.</p>
</header>
<div class="tools">
  <label class="search"><i class="mag"></i><input id="q" type="search" placeholder="חיפוש צליל…" autocomplete="off"></label>
  <label class="vol" title="עוצמה"><svg class="spk" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 9.5h4l5.5-4.5v14L7 14.5H3z" fill="currentColor"/><path d="M15.5 8.8a4.5 4.5 0 0 1 0 6.4M18 6.3a8 8 0 0 1 0 11.4" stroke="currentColor" stroke-width="2.2" fill="none" stroke-linecap="round"/></svg><input id="vol" type="range" min="0" max="1" step="0.05" dir="ltr"></label>
  <button class="stop" id="stop" disabled><i></i>עצור</button>
</div>
<nav class="cats">${BOARD.map((g) => `<a href="#g-${g.id}" style="--gc:${g.color}">${g.he}</a>`).join('')}<a href="#g-radio" style="--gc:#5ec8ff">רדיו</a></nav>
<main>
${BOARD.map((g) => `<section class="grp" id="g-${g.id}" style="--gc:${g.color}">
  <h2><span class="dot"></span>${g.he}<small>${L(String(g.sounds.reduce((n, s) => n + s.files.length, 0)))}</small>
    <button class="all" data-g="${g.id}"><i class="tri"></i>נגן הכל</button></h2>
  <div class="cards">${g.sounds.map((s, i) => `
    <div class="snd" data-g="${g.id}" data-i="${i}" data-q="${esc(`${s.he} ${s.where} ${s.files.join(' ')}`.toLowerCase())}">
      <button class="pl" aria-label="נגן"><i></i></button>
      <div class="tx">
        <b>${esc(s.he)}${LOOPS[s.files[0]] !== undefined ? '<em class="lp">לופ</em>' : ''}</b>
        <small>${esc(s.where)}</small>
        <div class="fs">${s.files.map((f) => `<button class="f" data-n="${f}"><i></i><span dir="ltr">${f}</span></button>`).join('')}</div>
      </div>
      <div class="prog"><i></i></div>
    </div>`).join('')}
  </div>
</section>`).join('')}
<section class="grp" id="g-radio" style="--gc:#5ec8ff">
  <h2><span class="dot"></span>רדיו בקרוואן<small>${L(String(SONGS.length))}</small></h2>
  <p class="note">השירים שמתנגנים ברדיו של קרוואן הצוות. שיר נגמר, השיר הבא מתחיל.</p>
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
<footer>כל הצלילים הם הקלטות אמיתיות. <a href="./assets/CREDITS.md" target="_blank" rel="noopener">מקורות ורישיונות</a></footer>`;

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
const bufs = new Map<SfxName, Promise<AudioBuffer | null>>();
function load(n: SfxName) {
  let p = bufs.get(n);
  if (!p) {
    p = fetch(`./assets/audio/${n}.mp3`).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(n))))
      .then((b) => ac().decodeAudioData(b)).catch(() => null);
    bufs.set(n, p);
  }
  return p;
}

interface Playing { n: SfxName; src: AudioBufferSourceNode; t0: number; dur: number; loop: boolean; els: HTMLElement[] }
let now: Playing | null = null;
let queue: { n: SfxName; els: HTMLElement[]; loopFor?: number }[] = [];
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

async function play(n: SfxName, els: HTMLElement[], loopFor?: number) {
  end(); stopSong();
  const my = ++token;
  for (const e of els) e.classList.add('on', 'wait');
  sync();
  const buf = await load(n);
  for (const e of els) e.classList.remove('wait');
  if (my !== token) { for (const e of els) e.classList.remove('on'); return; }
  if (!buf) { for (const e of els) { e.classList.remove('on'); e.classList.add('bad'); } next(); return; }
  const c = ac(), src = c.createBufferSource(), Lp = LOOPS[n];
  src.buffer = buf;
  if (Lp !== undefined) { src.loop = true; src.loopStart = LOOP_PAD; src.loopEnd = LOOP_PAD + Lp; }
  src.connect(out!);
  src.start(0, Lp !== undefined ? LOOP_PAD : 0);
  if (Lp !== undefined && loopFor) src.stop(c.currentTime + loopFor);
  now = { n, src, t0: c.currentTime, dur: Lp ?? buf.duration, loop: Lp !== undefined, els };
  src.onended = () => { if (now?.src === src) { end(); next(); } };
  sync();
}
function next() {
  const q = queue.shift();
  if (!q) { setOwner(null); sync(); return; }
  const my = token;
  setTimeout(() => { if (my === token) void play(q.n, q.els, q.loopFor); }, 320);
}
/** Plays a list one after another; the owner (button) shows it's running and stops it on a second click. */
function run(list: { n: SfxName; els: HTMLElement[]; loopFor?: number }[], who: HTMLElement) {
  if (owner === who) { stopAll(); return; }
  stopAll();
  setOwner(who);
  queue = list.slice(1);
  void play(list[0].n, list[0].els, list[0].loopFor);
}

root.addEventListener('click', (ev) => {
  const t = ev.target as HTMLElement;
  const f = t.closest<HTMLElement>('.f'), card = t.closest<HTMLElement>('.snd'), all = t.closest<HTMLElement>('.all');
  if (f && card) { // one file
    if (now?.els.includes(f) && !owner) { stopAll(); return; }
    stopAll();
    void play(f.dataset.n as SfxName, [f, card]);
  } else if (t.closest('.snd .pl') && card) { // the card's big button: all its takes in a row
    run([...card.querySelectorAll<HTMLElement>('.f')].map((b) => ({ n: b.dataset.n as SfxName, els: [b, card] })), card);
  } else if (all) { // a whole group (loops: 5 s each)
    const sec = all.closest('section')!;
    const list = [...sec.querySelectorAll<HTMLElement>('.snd')].filter((c) => !c.hidden)
      .flatMap((c) => [...c.querySelectorAll<HTMLElement>('.f')].map((b) => ({ n: b.dataset.n as SfxName, els: [b, c], loopFor: 5 })));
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
  root.querySelectorAll<HTMLElement>('.snd, .song').forEach((c) => { c.hidden = !!q && !c.dataset.q!.includes(q); });
  root.querySelectorAll<HTMLElement>('section.grp').forEach((s) => { s.hidden = !s.querySelector('.snd:not([hidden]), .song:not([hidden])'); });
});
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') stopAll(); });
document.addEventListener('visibilitychange', () => { if (document.hidden) stopAll(); });
