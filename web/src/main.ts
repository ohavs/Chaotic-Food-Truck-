import './ui/style.css';
import { HE } from './data/strings';
import { TUNING } from './data/tuning';
import { loadAll } from './view/assets';
import { buildWorld, type World } from './view/world';
import { buildTruck, type TruckView } from './view/truck';
import { warmThumbs } from './view/thumbs';
import { MENU, SUPPLY_KEYS } from './data/menu';
import * as THREE from 'three';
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

title.classList.add('loading');
title.innerHTML = `<div class="side">
  <div class="logo"><span class="l1">${HE.title.replace(" ", "<br>")}</span><span class="l2">${HE.subtitle}</span></div>
  <div class="panel glass">
    <div class="load" id="loadBar"><i id="bar"></i></div>
    <div class="acct" id="acct"></div>
    <div class="truckCard" id="truckCard"></div>
    <input class="field" id="name" maxlength="16" placeholder="${AC.namePh}" />
    <button class="btn go big" id="play" disabled>${HE.loading}</button>
    <div class="or">${O.withFriends}</div>
    <button class="btn sun" id="host" disabled>${O.host}</button>
    <div class="row"><input class="field code" id="code" maxlength="6" placeholder="${O.codePh}" />
    <button class="btn" id="join" disabled>${O.join}</button></div>
    <div class="err" id="err"></div>
  </div>
  <div class="credit">${HE.credit}</div>
</div>`;
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const bar = $('bar'), loadBar = $('loadBar'), play = $<HTMLButtonElement>('play'), hostB = $<HTMLButtonElement>('host'), joinB = $<HTMLButtonElement>('join');
const nameI = $<HTMLInputElement>('name'), codeI = $<HTMLInputElement>('code'), err = $('err'), acct = $('acct');
nameI.value = localStorage.getItem('cft-name') ?? '';
codeI.value = (params.get('room') ?? '').toUpperCase();
codeI.addEventListener('input', () => { codeI.value = codeI.value.toUpperCase().replace(/[^A-Z0-9]/g, ''); });

// ------------------------------------------------------------ account + save
let user: CloudUser | null = null;
let save: Save = loadLocal();
let cloudT = 0, cloudDirty = false;

function renderAcct() {
  if (!acct.isConnected) return; // the title screen is gone (game started)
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
/** The saved truck's progress on the title screen (day, level, money, rating); updates when the cloud save arrives. */
function renderTruck() {
  const el = $('truckCard');
  if (!el?.isConnected) return;
  const fresh = save.day <= 1 && save.level <= 1 && !save.reviews?.length;
  if (fresh) { el.innerHTML = `<span class="tc-new">${AC.newTruck}</span>`; return; }
  const k = Math.min(1, save.xp / TUNING.xpFor(save.level));
  el.innerHTML = `<div class="tc-lvl" style="--k:${k.toFixed(3)}"><b>${save.level}</b><small>${AC.level}</small></div>
    <div class="tc-mid"><small>${AC.yourTruck}</small><b>${AC.day} ${save.day}</b><span class="tc-stars">${starsHtml(save.rep)}</span></div>
    <div class="tc-money"><span class="coin">$</span><b dir="ltr">${save.money}</b></div>`;
}
const starsHtml = (v: number) => { const f = Math.round(v * 2) / 2; let s = ''; for (let i = 1; i <= 5; i++) s += `<i class="${f >= i ? 'on' : f >= i - 0.5 ? 'half' : ''}">★</i>`; return s; };
renderTruck();
watchUser(async (u) => {
  user = u;
  renderAcct();
  if (!u) return;
  if (!nameI.value) nameI.value = u.name.split(' ')[0].slice(0, 16);
  try {
    const cloud = await loadCloud(u.uid);
    save = cloud ? better(save, cloud) : save;
    writeLocal(save);
    renderTruck();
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
  stopBackdrop();
  const game = new Game(app, {
    save, name, net, world: backdrop?.world, truck: backdrop?.truck,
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

// ------------------------------------------------------------ title backdrop: the truck on the promenade at golden hour
let backdrop: { world: World; truck: TruckView; raf: number } | null = null;
function startBackdrop() {
  const world = buildWorld(app), truck = buildTruck();
  world.scene.add(truck.group);
  truck.setSign(true);
  title.classList.remove('loading');
  const cam = world.camera, t0 = performance.now();
  const tick = () => {
    const t = (performance.now() - t0) / 1000;
    const a = 0.55 + Math.sin(t * 0.07) * 0.5;
    cam.position.set(Math.sin(a) * 11 - 2.5, 2.6 + Math.sin(t * 0.13) * 0.3, Math.cos(a) * 11 + 1);
    cam.lookAt(-1.5, 1.4, 0.5);
    world.update(18.9, 1 / 60);
    world.renderer.render(world.scene, cam);
    if (backdrop) backdrop.raf = requestAnimationFrame(tick);
  };
  backdrop = { world, truck, raf: requestAnimationFrame(tick) };
  void THREE;
}
function stopBackdrop() { if (backdrop) cancelAnimationFrame(backdrop.raf); }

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
  warmThumbs(MENU.map((m) => m.id), SUPPLY_KEYS);
  loadBar.style.display = 'none';
  startBackdrop();
  [play, hostB, joinB].forEach((b) => (b.disabled = false));
  const onlineReady = !SERVER_URL.includes('REPLACE') || params.has('server') || /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
  hostB.textContent = `🏠 ${O.host}`;
  joinB.textContent = O.join;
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
