import './ui/style.css';
import { HE } from './data/strings';
import { loadAll } from './view/assets';
import { Game } from './game/game';
import { better, loadLocal, writeLocal } from './game/save';
import { Net } from './net/net';
import { SERVER_URL } from './data/online';
import { cloudOn, loadCloud, saveCloud, signIn, signOut, watchUser, type CloudUser } from './net/cloud';
import type { Save } from './sim/types';

const app = document.getElementById('app')!;
const title = document.getElementById('title')!;
const params = new URLSearchParams(location.search);
const O = HE.online, AC = HE.account;
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

title.innerHTML = `<h1>${HE.title}</h1><div class="sub txt">${HE.subtitle}</div>
  <div class="load"><i id="bar"></i></div>
  <div class="acct txt" id="acct"></div>
  <input class="field" id="name" maxlength="16" placeholder="${AC.namePh}" />
  <div class="row"><button class="btn big go" id="play" disabled>${HE.loading}</button>
  <button class="btn big" id="host" disabled>🏠 ${O.host}</button></div>
  <div class="row"><input class="field code" id="code" maxlength="6" placeholder="${O.codePh}" />
  <button class="btn big" id="join" disabled>👥 ${O.join}</button></div>
  <div class="err txt" id="err"></div>`;
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const bar = $('bar'), play = $<HTMLButtonElement>('play'), hostB = $<HTMLButtonElement>('host'), joinB = $<HTMLButtonElement>('join');
const nameI = $<HTMLInputElement>('name'), codeI = $<HTMLInputElement>('code'), err = $('err'), acct = $('acct');
nameI.value = localStorage.getItem('cft-name') ?? '';
codeI.value = (params.get('room') ?? '').toUpperCase();
codeI.addEventListener('input', () => { codeI.value = codeI.value.toUpperCase().replace(/[^A-Z0-9]/g, ''); });

// ------------------------------------------------------------ account + save
let user: CloudUser | null = null;
let save: Save = loadLocal();
let cloudT = 0, cloudDirty = false;

function renderAcct() {
  if (!cloudOn) { acct.textContent = AC.local; return; }
  if (!user) {
    acct.innerHTML = `<button class="btn" id="gIn">🔑 ${AC.signIn}</button> <small>${AC.local}</small>`;
    $('gIn').onclick = () => signIn().catch(() => { err.textContent = AC.failed; });
  } else {
    acct.innerHTML = `${user.photo ? `<img src="${esc(user.photo)}" referrerpolicy="no-referrer">` : ''}${esc(AC.hello(user.name))} · <small>☁️ ${AC.cloud}</small> <button class="btn" id="gOut">${AC.signOut}</button>`;
    $('gOut').onclick = () => signOut();
  }
}
renderAcct();
watchUser(async (u) => {
  user = u;
  renderAcct();
  if (!u) return;
  if (!nameI.value) nameI.value = u.name.split(' ')[0].slice(0, 16);
  try {
    const cloud = await loadCloud(u.uid);
    save = cloud ? better(save, cloud) : save;
    writeLocal(save);
    if (save !== cloud) await saveCloud(u.uid, save);
  } catch (e) { console.warn('cloud load failed', e); }
}).catch((e) => console.warn('firebase init failed', e));

function persist(s: Save) {
  writeLocal(s);
  cloudDirty = true;
  if (user && performance.now() - cloudT > 20000) flushCloud();
}
function flushCloud() {
  if (!user || !cloudDirty) return;
  cloudDirty = false; cloudT = performance.now();
  saveCloud(user.uid, save).catch((e) => console.warn('cloud save failed', e));
}
addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flushCloud(); });

// ------------------------------------------------------------ start
let running = false;
async function start(mode: 'solo' | 'host' | 'join') {
  if (running) return;
  const name = nameI.value.trim().slice(0, 16) || 'שף';
  localStorage.setItem('cft-name', nameI.value.trim());
  let net: Net | undefined;
  if (mode !== 'solo') {
    const code = codeI.value.trim();
    if (mode === 'join' && !/^[A-Z0-9]{4,6}$/.test(code)) { err.textContent = O.errors.bad; return; }
    err.textContent = O.connecting;
    [play, hostB, joinB].forEach((b) => (b.disabled = true));
    try { net = await Net.open(mode === 'host', name, code); }
    catch (e) {
      err.textContent = O.errors[String(e)] ?? O.errors.offline;
      [play, hostB, joinB].forEach((b) => (b.disabled = false));
      return;
    }
  }
  running = true;
  const game = new Game(app, {
    save, name, net,
    persist: (s) => { save = s; persist(s); },
    onEnd: (why) => ended(why),
  });
  if (net) game.ui.room(net.code);
  if (net && !net.host) game.ui.toast(O.guestNote, 'info');
  let last = performance.now();
  const loop = (t: number) => { game.frame((t - last) / 1000); last = t; requestAnimationFrame(loop); };
  if (net) {
    // A hidden tab gets no animation frames: keep the shift (host) and the connection (player) running from a worker timer.
    const tick = new Worker(URL.createObjectURL(new Blob(['setInterval(() => postMessage(0), 50)'])));
    tick.onmessage = () => {
      if (!document.hidden) return;
      const t = performance.now();
      game.frame((t - last) / 1000, false); last = t;
    };
  }
  title.style.opacity = '0';
  setTimeout(() => title.remove(), 400);
  game.lockPointer();
  requestAnimationFrame(loop);
}

function ended(why: string) {
  document.exitPointerLock?.();
  const o = document.createElement('div');
  o.className = 'overlay show';
  o.innerHTML = `<div class="card" style="width:min(460px,90vw);text-align:center"><h2 style="justify-content:center">${O.errors[why] ?? O.errors.offline}</h2>
    <div><button class="btn big go">${O.back}</button></div></div>`;
  o.querySelector('button')!.onclick = () => { location.href = location.pathname; };
  document.body.appendChild(o);
}

(async () => {
  await document.fonts.load('700 20px Rubik').catch(() => {});
  await loadAll((k) => { bar.style.width = `${Math.round(k * 100)}%`; });
  bar.parentElement!.style.display = 'none';
  [play, hostB, joinB].forEach((b) => (b.disabled = false));
  const onlineReady = !SERVER_URL.includes('REPLACE') || params.has('server') || /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
  if (!onlineReady) [hostB, joinB].forEach((b) => { b.disabled = true; b.textContent += ` · ${HE.soon}`; });
  play.textContent = `▶ ${O.solo}`;
  play.onclick = () => start('solo');
  hostB.onclick = () => start('host');
  joinB.onclick = () => start('join');
  codeI.addEventListener('keydown', (e) => { if (e.key === 'Enter') start('join'); });
  const auto = params.get('auto');
  if (auto === 'host') start('host');
  else if (auto && params.get('room')) start('join');
  else if (auto) start('solo');
})();
