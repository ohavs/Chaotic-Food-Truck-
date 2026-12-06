import './ui/style.css';
import { HE } from './data/strings';
import { loadAll } from './view/assets';
import { Game } from './game/game';

const app = document.getElementById('app')!;
const title = document.getElementById('title')!;
const params = new URLSearchParams(location.search);
title.innerHTML = `<h1>${HE.title}</h1><div class="sub txt">${HE.subtitle}</div>
  <div class="load"><i id="bar"></i></div>
  <div class="row"><button class="btn big go" id="play" disabled>${HE.loading}</button>
  <button class="btn big" id="online" disabled title="${HE.soon}">👥 ${HE.playOnline} · ${HE.soon}</button></div>`;
const bar = document.getElementById('bar')!, play = document.getElementById('play') as HTMLButtonElement;

(async () => {
  await document.fonts.load('700 20px Rubik').catch(() => {});
  await loadAll((k) => { bar.style.width = `${Math.round(k * 100)}%`; });
  const game = new Game(app);
  let last = performance.now(), running = false;
  const loop = (t: number) => { game.frame((t - last) / 1000); last = t; requestAnimationFrame(loop); };
  const start = () => {
    if (running) return;
    running = true;
    title.style.opacity = '0';
    setTimeout(() => title.remove(), 400);
    game.lockPointer();
    last = performance.now();
    requestAnimationFrame(loop);
  };
  play.disabled = false;
  play.textContent = `▶ ${HE.play}`;
  play.addEventListener('click', start);
  if (params.has('auto')) start();
})();
