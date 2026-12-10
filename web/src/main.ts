import './ui/style.css';
import './ui/controls.css';
import { HE } from './data/strings';
import { TUNING } from './data/tuning';
import { loadAll } from './view/assets';
import { buildWorld, type World } from './view/world';
import { buildTruck, type TruckView } from './view/truck';
import { warmThumbs } from './view/thumbs';
import { MENU, SUPPLIES, SUPPLY_KEYS, UPGRADES, shownDish } from './data/menu';
import { Game, allowLeave } from './game/game';
import { loadLocal, makeTruck, MAX_TRUCKS, mergeTrucks, writeLocal, type Truck, type Trucks } from './game/save';
import { Net } from './net/net';
import { SERVER_URL } from './data/online';
import { addAdmin, cloudOn, isAdmin, isOwner, listAdmins, loadCloud, removeAdmin, saveBoardCloud, saveCloud, signIn, signOut, watchUser, type CloudUser } from './net/cloud';
import { addStage, loadBoard, mergeBoard, writeBoard } from './game/board';
import type { Save } from './sim/types';

const app = document.getElementById('app')!;
const title = document.getElementById('title')!;
const params = new URLSearchParams(location.search);
const O = HE.online, AC = HE.account, TR = HE.trucks;
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const abs = (p: string) => new URL(p, document.baseURI).href;
const icon = (name: string) => `<i class="ico" style="--i:url(${abs(`./assets/icons/${name}.png`)})"></i>`;

title.classList.add('loading');
title.innerHTML = `<div class="side">
  <div class="logo"><span class="l1">${HE.title.replace(' ', '<br>')}</span><span class="l2">${HE.subtitle}</span></div>
  <div class="panel glass">
    <div class="load" id="loadBar"><i id="bar"></i></div>
    <div class="acct" id="acct"></div>
    <input class="field" id="name" maxlength="16" placeholder="${AC.namePh}" />
    <div class="or">${TR.mine}</div>
    <div id="trucks"></div>
    <div id="newTruck" class="newTruck" style="display:none">
      <input class="field" id="tName" maxlength="24" placeholder="${TR.namePh}" />
      <div class="crewPick" id="crewPick">${[1, 2, 3, 4].map((n) => `<button data-n="${n}"><span class="crew">${'<i></i>'.repeat(n)}</span><b>${TR.crewN(n)}</b></button>`).join('')}</div>
      <small class="hint">${TR.crewHint}</small>
      <div class="row"><button class="btn go" id="tCreate">${TR.create}</button><button class="btn ghost" id="tCancel">${TR.cancel}</button></div>
    </div>
    <button class="btn sun lbOpen" id="lbOpen">${icon('trophy')}${HE.lb.open}</button>
    <div class="or">${O.joinFriend}</div>
    <div class="row"><input class="field code" id="code" maxlength="6" placeholder="${O.codePh}" />
    <button class="btn" id="join" disabled>${O.join}</button></div>
    <div class="err" id="err"></div>
  </div>
  <div class="credit">${HE.credit}</div>
</div>`;
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const bar = $('bar'), loadBar = $('loadBar'), joinB = $<HTMLButtonElement>('join');
const nameI = $<HTMLInputElement>('name'), codeI = $<HTMLInputElement>('code'), err = $('err'), acct = $('acct');
nameI.value = localStorage.getItem('cft-name') ?? '';
codeI.value = (params.get('room') ?? '').toUpperCase();
codeI.addEventListener('input', () => { codeI.value = codeI.value.toUpperCase().replace(/[^A-Z0-9]/g, ''); });

// ------------------------------------------------------------ account + trucks (saves)
let user: CloudUser | null = null;
let admin = false, owner = false;
let T: Trucks = loadLocal();
writeLocal(T);
let board = loadBoard(); // the leaderboard's stages (game/board.ts)
let cloudT = 0, cloudDirty = false, ready = false;

function renderAcct() {
  if (!acct.isConnected) return; // the title screen is gone (game started)
  if (!cloudOn) { acct.textContent = AC.local; return; }
  if (!user) {
    acct.innerHTML = `<button class="btn" id="gIn">🔑 ${AC.signIn}</button> <small>${AC.local}</small>`;
    $('gIn').onclick = () => signIn().catch(() => { err.textContent = AC.failed; });
  } else {
    acct.innerHTML = `${user.photo ? `<img src="${esc(user.photo)}" referrerpolicy="no-referrer">` : ''}${esc(AC.hello(user.name))} · <small>☁️ ${AC.cloud}</small>${admin ? ` <span class="adminTag">${icon('wrench')}${HE.admin.tag}</span>` : ''} <button class="btn" id="gOut">${AC.signOut}</button>`;
    $('gOut').onclick = () => signOut();
  }
}
renderAcct();

const starsHtml = (v: number) => { const f = Math.round(v * 2) / 2; let s = ''; for (let i = 1; i <= 5; i++) s += `<i class="${f >= i ? 'on' : f >= i - 0.5 ? 'half' : ''}">★</i>`; return s; };
const crewHtml = (n: number) => `<span class="crew" title="${TR.crewN(n)}">${'<i></i>'.repeat(n)}</span>`;
let delArm = '';
/** The truck list: one card per truck (progress + play), then "new truck" while there is room. */
function renderTrucks() {
  const el = $('trucks');
  if (!el?.isConnected) return;
  el.innerHTML = '';
  for (const t of T.trucks) {
    const s = t.save, k = Math.min(1, s.xp / TUNING.xpFor(s.level));
    const c = document.createElement('div');
    c.className = 'truckCard';
    c.innerHTML = `<div class="tc-lvl" style="--k:${k.toFixed(3)}"><b>${s.level}</b><small>${AC.level}</small></div>
      <div class="tc-mid"><b class="tc-name">${esc(t.name)}${t.backup ? ` <span class="adminTag sm">${HE.admin.changed}</span>` : ''}</b>
        <span class="tc-row">${crewHtml(t.crew)}<span>${AC.day} ${s.day}</span><span class="tc-stars">${starsHtml(s.rep)}</span><span class="tc-money"><span class="coin">$</span><b dir="ltr">${s.money}</b></span></span></div>
      <button class="btn go tc-play" title="${TR.play}" ${ready ? '' : 'disabled'}>▶</button>
      <button class="btn ghost round tc-del" title="${TR.del}">${delArm === t.id ? '?' : icon('trashcanOpen')}</button>`;
    (c.querySelector('.tc-play') as HTMLButtonElement).onclick = () => start(t);
    (c.querySelector('.tc-del') as HTMLButtonElement).onclick = () => {
      if (delArm !== t.id) { delArm = t.id; err.textContent = TR.delSure(t.name); renderTrucks(); return; }
      delArm = ''; err.textContent = '';
      T.trucks = T.trucks.filter((x) => x.id !== t.id); T.deleted.push(t.id);
      persistAll(true); renderTrucks();
    };
    el.appendChild(c);
  }
  if (T.trucks.length < MAX_TRUCKS) {
    const b = document.createElement('button');
    b.className = 'truckCard add';
    b.innerHTML = `<span class="plus">+</span><span>${TR.add}</span><small>${TR.slots(T.trucks.length, MAX_TRUCKS)}</small>`;
    b.onclick = () => { $('newTruck').style.display = 'flex'; el.style.display = 'none'; $<HTMLInputElement>('tName').value = ''; pickCrew(1); $('tName').focus(); };
    el.appendChild(b);
  }
}
let crew = 1;
function pickCrew(n: number) { crew = n; document.querySelectorAll<HTMLElement>('#crewPick button').forEach((b) => b.classList.toggle('on', +b.dataset.n! === n)); }
document.querySelectorAll<HTMLElement>('#crewPick button').forEach((b) => (b.onclick = () => pickCrew(+b.dataset.n!)));
$('tCancel').onclick = () => { $('newTruck').style.display = 'none'; $('trucks').style.display = ''; };
$('tCreate').onclick = () => {
  if (T.trucks.length >= MAX_TRUCKS) return;
  T.trucks.push(makeTruck($<HTMLInputElement>('tName').value || TR.defaultName(T.trucks.length + 1), crew));
  persistAll(true);
  $('newTruck').style.display = 'none'; $('trucks').style.display = '';
  renderTrucks();
};
renderTrucks();

watchUser(async (u) => {
  user = u;
  admin = owner = false;
  renderAcct();
  if (!u) return;
  if (!nameI.value) nameI.value = u.name.split(' ')[0].slice(0, 16);
  [admin, owner] = await Promise.all([isAdmin(u), isOwner(u)]);
  renderAcct();
  try {
    const cloud = await loadCloud(u.uid);
    T = cloud ? mergeTrucks(T, cloud) : T;
    writeLocal(T);
    renderTrucks();
    await saveCloud(u.uid, T);
    board = mergeBoard(board, cloud?.board ?? []); writeBoard(board);
    await saveBoardCloud(u.uid, board);
  } catch (e) { console.warn('cloud load failed', e); }
}).catch((e) => console.warn('firebase init failed', e));

function persistAll(now = false) {
  writeLocal(T);
  cloudDirty = true;
  if (user && (now || performance.now() - cloudT > 20000)) flushCloud();
}
function flushCloud() {
  if (!user || !cloudDirty) return;
  cloudDirty = false; cloudT = performance.now();
  saveCloud(user.uid, T).catch((e) => console.warn('cloud save failed', e));
}
addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flushCloud(); });

// ------------------------------------------------------------ start
let running = false;
/** Plays a truck (solo truck: alone; 2-4 chef truck: opens a room for that many) or joins a friend's room (no truck). */
async function start(truck: Truck | null) {
  if (running) return;
  const name = nameI.value.trim().slice(0, 16) || 'שף';
  localStorage.setItem('cft-name', nameI.value.trim());
  let net: Net | undefined;
  const buttons = () => [...document.querySelectorAll<HTMLButtonElement>('#title button')];
  if (!truck || truck.crew > 1) {
    const code = codeI.value.trim();
    if (!truck && !/^[A-Z0-9]{4,6}$/.test(code)) { err.textContent = O.errors.bad; return; }
    err.textContent = O.connecting;
    buttons().forEach((b) => (b.disabled = true));
    try { net = await Net.open(!!truck, name, code, truck?.crew); }
    catch (e) {
      buttons().forEach((b) => (b.disabled = false));
      if (truck) { err.textContent = ''; net = undefined; } // no server: play the truck alone
      else { err.textContent = O.errors[String(e)] ?? O.errors.offline; return; }
    }
  }
  running = true;
  stopBackdrop();
  const game = new Game(app, {
    save: truck?.save ?? ({} as Save), backup: truck?.backup ?? null, name, net, world: backdrop?.world, truck: backdrop?.truck,
    truckName: truck?.name ?? '', crew: truck?.crew ?? 4,
    persist: (s, backup) => { if (!truck) return; truck.save = s; truck.backup = backup; persistAll(); },
    onEnd: (why) => ended(why),
    record: (R) => { // a stage ended: onto the leaderboard (this device + the account)
      board = addStage(board, R, truck?.name); writeBoard(board);
      if (user) saveBoardCloud(user.uid, board).catch((e) => console.warn('cloud board save failed', e));
    },
    photo: user?.photo ?? null,
    admin: admin && (!net || net.host) ? { owner, me: user?.email ?? '', list: listAdmins, add: (e) => addAdmin(e, user?.email ?? ''), remove: removeAdmin } : null,
  });
  if (net) game.ui.room(net.code);
  if (net && !net.host) game.ui.toast(O.guestNote, 'info');
  if (truck && truck.crew > 1 && !net) game.ui.toast(O.soloFallback, 'info');
  let last = performance.now();
  // One bad frame must never freeze the game: the next frame is booked first, errors are logged (once per message).
  const seen = new Set<string>();
  const safe = (dt: number, render: boolean) => {
    try { game.frame(dt, render); } catch (e) {
      const m = String((e as Error)?.stack ?? e);
      if (!seen.has(m) && seen.size < 20) { seen.add(m); console.error('frame error', e); }
    }
  };
  const loop = (t: number) => { requestAnimationFrame(loop); safe((t - last) / 1000, true); last = t; };
  if (net) {
    // A hidden tab gets no animation frames: keep the shift (host) and the connection (player) running from a worker timer.
    const tick = new Worker(URL.createObjectURL(new Blob(['setInterval(() => postMessage(0), 50)'])));
    tick.onmessage = () => {
      if (!document.hidden) return;
      const t = performance.now();
      safe((t - last) / 1000, false); last = t;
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
}
function stopBackdrop() { if (backdrop) cancelAnimationFrame(backdrop.raf); }

function ended(why: string) {
  document.exitPointerLock?.();
  const o = document.createElement('div');
  o.className = 'overlay show';
  o.innerHTML = `<div class="card" style="width:min(460px,90vw);text-align:center"><h2 style="justify-content:center">${O.errors[why] ?? O.errors.offline}</h2>
    <div><button class="btn big go">${O.back}</button></div></div>`;
  o.querySelector('button')!.onclick = () => { allowLeave(); location.href = location.pathname; };
  document.body.appendChild(o);
}

/** Test URLs: ?auto=1 plays the first solo truck (made if missing), ?auto=host the first crew truck, ?auto=1&room=X joins. */
function autoTruck(online: boolean) {
  let t = T.trucks.find((x) => (online ? x.crew > 1 : x.crew === 1));
  if (!t) { t = makeTruck(TR.defaultName(T.trucks.length + 1), online ? 4 : 1); if (T.trucks.length < MAX_TRUCKS) { T.trucks.push(t); persistAll(); } }
  return t;
}

(async () => {
  await document.fonts.load('700 20px Rubik').catch(() => {});
  await loadAll((k) => { bar.style.width = `${Math.round(k * 100)}%`; });
  warmThumbs(MENU.filter(shownDish).map((m) => m.id), SUPPLY_KEYS.filter((k) => !SUPPLIES[k].needs || UPGRADES.some((u) => u.id === SUPPLIES[k].needs)));
  loadBar.style.display = 'none';
  startBackdrop();
  ready = true;
  renderTrucks();
  joinB.disabled = false;
  const onlineReady = !SERVER_URL.includes('REPLACE') || params.has('server') || /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
  if (!onlineReady) { joinB.disabled = true; joinB.textContent += ` · ${HE.soon}`; }
  joinB.onclick = () => start(null);
  // the leaderboard: its screen loads only when opened (a separate chunk)
  $('lbOpen').onclick = async () => {
    const { openBoard } = await import('./ui/leaderboard');
    openBoard(board, nameI.value.trim() || 'שף');
  };
  codeI.addEventListener('keydown', (e) => { if (e.key === 'Enter') start(null); });
  const auto = params.get('auto');
  if (auto === 'host') start(autoTruck(true));
  else if (auto && params.get('room')) start(null);
  else if (auto) start(autoTruck(false));
})();
