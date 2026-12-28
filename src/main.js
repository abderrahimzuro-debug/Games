import { createMap, TILE } from './map.js';
import { createAgent, updateAI } from './ai.js';
import { VoxelRenderer } from './renderer.js';
import { SoundEngine } from './audio.js';

// تسجيل Service Worker للعمل OFFLINE
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  });
}

const canvas = document.getElementById('game-canvas');
const overlay = document.getElementById('overlay');
const startBtn = document.getElementById('start-btn');
const teamSelect = document.getElementById('team-select');
const resSelect = document.getElementById('res-select');
const botsSelect = document.getElementById('bots-select');
const aiSelect = document.getElementById('ai-select');

const elScoreCT = document.getElementById('score-ct');
const elScoreT = document.getElementById('score-t');
const elTimer = document.getElementById('round-timer');
const elFps = document.getElementById('fps-pill');
const elRes = document.getElementById('res-pill');
const elHp = document.getElementById('hp-val');
const elAmmoCur = document.getElementById('ammo-cur');
const elAmmoRes = document.getElementById('ammo-res');
const elRole = document.getElementById('role-label');
const elKillfeed = document.getElementById('killfeed');
const elHitmarker = document.getElementById('hitmarker');
const elBanner = document.getElementById('banner');

const map = createMap();
const renderer = new VoxelRenderer(canvas, map);
const sound = new SoundEngine();

const state = {
  team: 'CT',
  difficulty: 'normal',
  botsPerTeam: 3,
  scoreCT: 0,
  scoreT: 0,
  roundTime: 105,
  bomb: { planted: false, timer: 35, site: null },
  agents: [],
  keys: new Set(),
  mouseDown: false,
  fireCooldown: 0,
  reloading: 0,
  bob: 0,
  tracers: [],
  spectateAI: false,
  fpsFrames: 0,
  fpsAccum: 0,
  fpsValue: 120,
  lastTime: performance.now()
};

function showBanner(text) {
  elBanner.textContent = text;
  elBanner.classList.add('show');
  setTimeout(() => elBanner.classList.remove('show'), 1800);
}

function pushKill(killer, victim, headshot) {
  const div = document.createElement('div');
  div.className = 'kill-item';
  div.textContent = `${killer} ──[${headshot ? 'HS' : 'AK'}]──▶ ${victim}`;
  elKillfeed.prepend(div);
  if (elKillfeed.children.length > 5) elKillfeed.lastChild.remove();
}

function spawnRound() {
  state.roundTime = 105;
  state.bomb = { planted: false, timer: 35, site: null };
  state.agents = [];

  const player = createAgent({
    id: 'YOU',
    team: state.team,
    x: state.team === 'CT' ? TILE * 24 : TILE * 24,
    z: state.team === 'CT' ? TILE * 41 : TILE * 6,
    isPlayer: true
  });
  state.agents.push(player);

  for (let i = 0; i < state.botsPerTeam; i++) {
    state.agents.push(createAgent({
      id: `CT-Bot-${i + 1}`,
      team: 'CT',
      x: TILE * (18 + i * 5),
      z: TILE * 41
    }));
    state.agents.push(createAgent({
      id: `T-Bot-${i + 1}`,
      team: 'T',
      x: TILE * (18 + i * 5),
      z: TILE * 6
    }));
  }
}

function getPlayer() {
  return state.agents.find((a) => a.isPlayer) || state.agents[0];
}

function triggerHitmarker(hs) {
  elHitmarker.classList.add('active');
  sound.hit(hs);
  setTimeout(() => elHitmarker.classList.remove('active'), 95);
}

function firePlayerWeapon() {
  const player = getPlayer();
  if (!player || !player.alive || state.fireCooldown > 0 || state.reloading > 0) return;
  if (player.ammo <= 0) {
    state.reloading = 1.4;
    return;
  }

  player.ammo--;
  state.fireCooldown = 0.11;
  sound.shot(175);

  // فحص إصابة أقرب عدو قريب من مركز التصويب
  let bestTarget = null;
  let bestAngle = 0.11;
  for (const other of state.agents) {
    if (!other.alive || other.team === player.team) continue;
    const dx = other.x - player.x;
    const dz = other.z - player.z;
    const dist = Math.hypot(dx, dz);
    if (dist > 50) continue;
    const angleTo = Math.atan2(-dx, -dz);
    let diff = angleTo - player.yaw;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    if (Math.abs(diff) < bestAngle) {
      bestAngle = Math.abs(diff);
      bestTarget = other;
    }
  }

  if (bestTarget) {
    const hs = bestAngle < 0.032;
    bestTarget.hp -= hs ? 85 : 32;
    triggerHitmarker(hs);
    if (bestTarget.hp <= 0) {
      bestTarget.alive = false;
      pushKill('YOU', bestTarget.id, hs);
    }
  }

  state.tracers.push({ x: 0.5 + (Math.random() - 0.5) * 0.04, y: 0.48, life: 0.06 });
}

function updateResPill() {
  const dims = renderer.resize(Number(resSelect.value));
  elRes.textContent = `RES: ${dims.width}x${dims.height}`;
}

startBtn.addEventListener('click', () => {
  state.team = teamSelect.value;
  state.botsPerTeam = Number(botsSelect.value);
  state.difficulty = aiSelect.value;
  updateResPill();
  spawnRound();
  overlay.classList.add('hidden');
  canvas.requestPointerLock?.();
});

resSelect.addEventListener('change', updateResPill);
window.addEventListener('resize', updateResPill);

window.addEventListener('keydown', (e) => {
  state.keys.add(e.code);
  if (e.code === 'KeyR') {
    const p = getPlayer();
    if (p && p.ammo < 30 && p.reserve > 0 && state.reloading <= 0) state.reloading = 1.4;
  }
  if (e.code === 'KeyE') {
    const p = getPlayer();
    const site = map.getSite(p.x, p.z);
    if (p.team === 'T' && site && !state.bomb.planted) {
      state.bomb.planted = true;
      state.bomb.site = site;
      showBanner(`تم زرع C4 في الموقع ${site}`);
    }
  }
  if (e.code === 'Tab' || e.code === 'KeyV') {
    e.preventDefault();
    state.spectateAI = !state.spectateAI;
    showBanner(state.spectateAI ? 'كاميرا الذكاء الاصطناعي' : 'منظور اللاعب');
  }
});

window.addEventListener('keyup', (e) => state.keys.delete(e.code));
window.addEventListener('mousedown', (e) => {
  if (e.button === 0 && overlay.classList.contains('hidden')) state.mouseDown = true;
});
window.addEventListener('mouseup', () => { state.mouseDown = false; });
window.addEventListener('mousemove', (e) => {
  if (document.pointerLockElement !== canvas) return;
  const p = getPlayer();
  if (p && p.alive && !state.spectateAI) {
    p.yaw -= e.movementX * 0.0024;
  }
});

function loop(now) {
  const dt = Math.min(0.05, (now - state.lastTime) / 1000);
  state.lastTime = now;

  // حساب FPS
  state.fpsFrames++;
  state.fpsAccum += dt;
  if (state.fpsAccum >= 0.4) {
    state.fpsValue = Math.round(state.fpsFrames / state.fpsAccum);
    state.fpsFrames = 0;
    state.fpsAccum = 0;
    elFps.textContent = `FPS: ${state.fpsValue}`;
  }

  const player = getPlayer();
  state.fireCooldown = Math.max(0, state.fireCooldown - dt);

  if (state.reloading > 0) {
    state.reloading -= dt;
    if (state.reloading <= 0 && player) {
      const need = 30 - player.ammo;
      const take = Math.min(need, player.reserve);
      player.ammo += take;
      player.reserve -= take;
    }
  }

  if (state.mouseDown) firePlayerWeapon();

  // حركة اللاعب
  if (player && player.alive && !state.spectateAI) {
    const speed = state.keys.has('ShiftLeft') ? 6.2 : 9.2;
    let fwd = 0;
    let right = 0;
    if (state.keys.has('KeyW')) fwd += 1;
    if (state.keys.has('KeyS')) fwd -= 1;
    if (state.keys.has('KeyD')) right += 1;
    if (state.keys.has('KeyA')) right -= 1;

    if (fwd !== 0 || right !== 0) {
      const sin = Math.sin(player.yaw);
      const cos = Math.cos(player.yaw);
      const vx = (-sin * fwd + cos * right) * speed * dt;
      const vz = (-cos * fwd - sin * right) * speed * dt;
      if (!map.isSolid(player.x + vx, player.z)) player.x += vx;
      if (!map.isSolid(player.x, player.z + vz)) player.z += vz;
      state.bob += dt * 12;
    }
  }

  // تحديث الذكاء الاصطناعي (أعداء وأصدقاء)
  for (const agent of state.agents) {
    updateAI(agent, state.agents, map, dt, state.difficulty, (shooter, target, spread) => {
      const dist = Math.hypot(target.x - shooter.x, target.z - shooter.z);
      const hitChance = Math.max(0.08, (state.difficulty === 'hard' ? 0.42 : 0.24) - dist * 0.006 - spread);
      if (Math.random() < hitChance) {
        target.hp -= 18;
        if (target.isPlayer) sound.hit(false);
        if (target.hp <= 0 && target.alive) {
          target.alive = false;
          pushKill(shooter.id, target.id, false);
        }
      }
    });
  }

  // مؤقت الجولة والقنبلة
  if (state.bomb.planted) {
    state.bomb.timer -= dt;
    if (state.bomb.timer <= 0) {
      state.scoreT++;
      showBanner('فوز فريق T بانفجار C4');
      spawnRound();
    }
  } else {
    state.roundTime -= dt;
    if (state.roundTime <= 0) {
      state.scoreCT++;
      showBanner('فوز فريق CT بانتهاء الوقت');
      spawnRound();
    }
  }

  const aliveCT = state.agents.filter((a) => a.team === 'CT' && a.alive).length;
  const aliveT = state.agents.filter((a) => a.team === 'T' && a.alive).length;
  if (aliveCT === 0) {
    state.scoreT++;
    showBanner('فوز فريق T');
    spawnRound();
  } else if (aliveT === 0 && !state.bomb.planted) {
    state.scoreCT++;
    showBanner('فوز فريق CT');
    spawnRound();
  }

  state.tracers = state.tracers.filter((t) => (t.life -= dt) > 0);

  // اختيار الكاميرا (لاعب أو بوت للعرض السينمائي)
  let camAgent = player;
  if (state.spectateAI || !player?.alive) {
    const aliveBot = state.agents.find((a) => a.alive && !a.isPlayer);
    if (aliveBot) camAgent = aliveBot;
  }

  renderer.render(
    { x: camAgent.x, z: camAgent.z, yaw: camAgent.yaw, bob: state.bob },
    state.agents,
    state.bomb,
    state.tracers
  );

  // تحديث HUD
  elScoreCT.textContent = state.scoreCT;
  elScoreT.textContent = state.scoreT;
  const mins = String(Math.floor(Math.max(0, state.roundTime) / 60)).padStart(2, '0');
  const secs = String(Math.floor(Math.max(0, state.roundTime) % 60)).padStart(2, '0');
  elTimer.textContent = `${mins}:${secs}`;
  elHp.textContent = Math.max(0, player?.hp ?? 0);
  elAmmoCur.textContent = player?.ammo ?? 0;
  elAmmoRes.textContent = player?.reserve ?? 0;
  elRole.textContent = `${state.team} • ${state.spectateAI ? 'AI Cam' : 'Voxel FPS'}`;

  requestAnimationFrame(loop);
}

updateResPill();
spawnRound();
requestAnimationFrame(loop);
