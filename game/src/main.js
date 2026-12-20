// Sky Ring Flight — a golden-gate slalom over a mountain valley.
// Fly the gates in order before the clock runs out; land on the strip to refuel and
// repair; each course is tighter, windier and worth more than the last.
// Controls: arrows/WASD fly (or hold mouse to steer), Shift/Ctrl throttle, Space brake,
// C camera (chase/cockpit), P pause, M mute, R restart.

import { Camera, forwardVector, add, scale } from './camera.js';
import { SKIES, drawSky, drawClouds, drawTerrain, terrainHeight } from './terrain.js';
import { drawAircraft, drawCockpit } from './aircraft.js';
import { createPlaneState, stepFlight, clamp, angleWrap } from './physics.js';
import { buildRingCourse, ringPassQuality, drawRings } from './rings.js';
import { drawHud } from './hud.js';
import { Input } from './input.js';
import { FlightAudio } from './audio.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusLine = document.getElementById('status');
const input = new Input(canvas);
const audio = new FlightAudio();

const SCREEN = { TITLE: 'title', PLAY: 'play', PAUSED: 'paused', OVER: 'over' };

const game = {
  screen: SCREEN.TITLE,
  plane: createPlaneState(),
  rings: [],
  nextIndex: 0,
  level: 1,
  score: 0,
  best: loadBest(),
  timeLeft: 200,
  time: 0,
  propAngle: 0,
  cameraMode: 'chase',
  sky: SKIES.day,
  message: '',
  messageTime: 0,
  particles: [],
  ringsSinceLanding: 0,
  overReason: '',
  shotMode: false,
  shake: 0,
};

Object.defineProperty(game, 'nextRing', {
  get() { return this.rings[this.nextIndex] ?? null; },
});

function loadBest() {
  try { return Number(localStorage.getItem('sky-ring-flight-best')) || 0; } catch { return 0; }
}
function saveBest() {
  try { localStorage.setItem('sky-ring-flight-best', String(game.best)); } catch { /* private mode */ }
}

function startRun() {
  game.plane = createPlaneState();
  game.level = 1;
  game.score = 0;
  game.timeLeft = 200;
  game.ringsSinceLanding = 0;
  game.particles = [];
  game.message = 'FULL THROTTLE — SHIFT — THEN PULL UP';
  game.messageTime = 4;
  buildCourse();
  game.screen = SCREEN.PLAY;
  announce('Run started. Take off, then fly through the golden gates in order.');
}

function buildCourse() {
  game.rings = buildRingCourse(20261220, game.level, 12);
  game.nextIndex = 0;
}

function announce(text) { statusLine.textContent = text; }

function showMessage(text, seconds = 2.4) {
  game.message = text;
  game.messageTime = seconds;
}

/** Gusting valley wind, stronger on later courses. */
function windAt(time, level) {
  const strength = 2.5 + level * 1.6;
  return {
    x: Math.sin(time * 0.23) * strength + Math.sin(time * 0.71) * strength * 0.4,
    z: Math.cos(time * 0.17) * strength * 0.7,
  };
}

function burst(position, colour, count, speed) {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    const up = Math.random() * 0.9;
    game.particles.push({
      position: { ...position },
      velocity: { x: Math.cos(a) * speed * Math.random(), y: up * speed, z: Math.sin(a) * speed * Math.random() },
      life: 0.9 + Math.random() * 0.7,
      age: 0,
      colour,
      size: 1.6 + Math.random() * 2.6,
    });
  }
}

function stepGame(dt) {
  const plane = game.plane;
  const controls = input.flightControls(canvas.width, canvas.height);
  const prev = { ...plane.position };
  const events = stepFlight(plane, controls, windAt(game.time, game.level), dt);
  game.propAngle += dt * (4 + plane.throttle * 46) * (plane.fuel > 0 ? 1 : 0.25);
  game.timeLeft -= dt;
  game.messageTime = Math.max(0, game.messageTime - dt);
  game.shake = Math.max(0, game.shake - dt * 2.4);

  if (events.tookOff) showMessage('AIRBORNE — FOLLOW THE GOLDEN GATE');
  if (events.landed) {
    audio.touchdown();
    burst(plane.position, 'rgba(210,200,180,0.8)', 22, 9);
    if (events.refuelled) {
      audio.refuelJingle();
      showMessage('REFUELLED AND REPAIRED');
    } else showMessage('TOUCHDOWN');
    if (game.ringsSinceLanding > 0) {
      game.score += 300;
      showMessage('LANDING BONUS +300');
      game.ringsSinceLanding = 0;
    }
  }
  if (events.crashed) {
    audio.crash();
    burst(plane.position, 'rgba(255,140,60,0.9)', 60, 22);
    burst(plane.position, 'rgba(70,70,76,0.85)', 40, 13);
    game.shake = 1;
    endRun('You crashed in the valley.');
  }

  // Gate checks: clean pass, centre bonus, or a damaging clip on the rim.
  const ring = game.nextRing;
  if (ring && plane.airborne) {
    const quality = ringPassQuality(ring, prev, plane.position);
    if (quality > 0) {
      ring.passed = true;
      game.nextIndex++;
      game.ringsSinceLanding++;
      const points = quality === 2 ? 800 : 500;
      const bonus = quality === 2 ? 18 : 14;
      game.score += points;
      game.timeLeft += bonus;
      audio.gateChime(quality === 2);
      burst(ring.centre, 'rgba(255,205,90,0.95)', 42, 17);
      if (game.nextIndex >= game.rings.length) {
        const timeBonus = Math.round(game.timeLeft) * 10;
        game.score += 2000 + timeBonus;
        game.level++;
        game.timeLeft += 70;
        game.sky = game.level % 2 === 0 ? SKIES.sunset : SKIES.day;
        buildCourse();
        audio.courseFanfare();
        showMessage(`COURSE COMPLETE +${2000 + timeBonus} — COURSE ${game.level}`, 3.6);
        announce(`Course complete. Course ${game.level} gates are live.`);
      } else {
        showMessage(quality === 2 ? `DEAD CENTRE +${points} · +${bonus}s` : `GATE ${ring.index + 1} +${points} · +${bonus}s`);
      }
    } else if (clippedGate(ring, prev, plane.position)) {
      plane.damage += 12;
      game.shake = Math.max(game.shake, 0.55);
      audio.thump(140, 0.2, 0.4);
      showMessage('CLIPPED THE GATE — HULL DAMAGE');
      if (plane.damage >= 100) endRun('The airframe gave up.');
    }
  }

  if (plane.stallWarning) {
    audio.stallWarner();
    game.shake = Math.max(game.shake, 0.18);
  }
  if (game.timeLeft <= 0 && game.screen === SCREEN.PLAY) endRun('Out of time over the valley.');
  audio.updateEngine(plane.throttle, plane.speed, plane.fuel > 0, dt);
  stepParticles(dt);
}

/** Crossing the gate plane just outside the rim counts as a clip. */
function clippedGate(ring, prev, now) {
  const n = { x: Math.sin(ring.heading), z: Math.cos(ring.heading) };
  const dPrev = (prev.x - ring.centre.x) * n.x + (prev.z - ring.centre.z) * n.z;
  const dNow = (now.x - ring.centre.x) * n.x + (now.z - ring.centre.z) * n.z;
  if (dPrev === 0 || Math.sign(dPrev) === Math.sign(dNow)) return false;
  const t = Math.abs(dPrev) / (Math.abs(dPrev) + Math.abs(dNow));
  const cx = prev.x + (now.x - prev.x) * t;
  const cy = prev.y + (now.y - prev.y) * t;
  const cz = prev.z + (now.z - prev.z) * t;
  const dist = Math.hypot(cx - ring.centre.x, cy - ring.centre.y, cz - ring.centre.z);
  return dist > ring.radius && dist < ring.radius * 1.28;
}

function stepParticles(dt) {
  for (const p of game.particles) {
    p.age += dt;
    p.position.x += p.velocity.x * dt;
    p.position.y += p.velocity.y * dt;
    p.position.z += p.velocity.z * dt;
    p.velocity.y -= 6 * dt;
  }
  game.particles = game.particles.filter((p) => p.age < p.life);
}

function endRun(reason) {
  if (game.screen !== SCREEN.PLAY) return;
  game.screen = SCREEN.OVER;
  game.overReason = reason;
  if (game.score > game.best) {
    game.best = game.score;
    saveBest();
  }
  announce(`Run over. ${reason} Score ${game.score}. Press R to fly again.`);
}

/** Title-screen scenic circuit: the aeroplane banks around the valley on autopilot. */
function stepTitleScene(dt) {
  const t = game.time * 0.055;
  const centre = { x: 150, z: 1500 };
  const radius = 980;
  const plane = game.plane;
  plane.position = {
    x: centre.x + Math.cos(t) * radius,
    y: 340 + Math.sin(game.time * 0.3) * 26,
    z: centre.z + Math.sin(t) * radius,
  };
  plane.heading = headingForTangent(t);
  plane.roll = 0.42;
  plane.pitch = 0.03;
  plane.speed = 68;
  plane.throttle = 0.62;
  plane.airborne = true;
  plane.fuel = 84;
  game.propAngle += dt * 34;
  stepParticles(dt);
}

function headingForTangent(t) {
  // Velocity direction on the circle, expressed as a heading (0 = north/+z).
  const vx = -Math.sin(t);
  const vz = Math.cos(t);
  return Math.atan2(vx, vz);
}

function placeCamera(camera) {
  const plane = game.plane;
  const shakeX = game.shake * (Math.random() - 0.5) * 1.6;
  const shakeY = game.shake * (Math.random() - 0.5) * 1.6;
  if (game.cameraMode === 'cockpit') {
    const eye = add(plane.position, scale(forwardVector(plane.heading, plane.pitch), 1.4));
    eye.y += 1.05;
    camera.lookFrom({ x: eye.x + shakeX, y: eye.y + shakeY, z: eye.z }, plane.heading, plane.pitch, plane.roll);
  } else {
    // Chase: behind and above, roll damped so the horizon stays readable in a bank.
    const back = forwardVector(plane.heading, plane.pitch * 0.55);
    const pos = add(plane.position, scale(back, -30));
    pos.y += 8.5 - plane.pitch * 10;
    const ground = terrainHeight(pos.x, pos.z);
    pos.y = Math.max(pos.y, ground + 4);
    camera.lookFrom(
      { x: pos.x + shakeX, y: pos.y + shakeY, z: pos.z },
      plane.heading, plane.pitch * 0.72 - 0.17, plane.roll * 0.55,
    );
  }
}

function drawParticles(ctx2, camera) {
  const sorted = game.particles
    .map((p) => ({ p, depth: camera.toCameraSpace(p.position).z }))
    .filter((e) => e.depth > 2)
    .sort((a, b) => b.depth - a.depth);
  for (const { p, depth } of sorted) {
    const s = camera.project(p.position);
    if (!s) continue;
    ctx2.globalAlpha = Math.max(0, 1 - p.age / p.life);
    ctx2.beginPath();
    ctx2.arc(s.x, s.y, clamp((p.size / depth) * camera.focal, 1, 26), 0, Math.PI * 2);
    ctx2.fillStyle = p.colour;
    ctx2.fill();
  }
  ctx2.globalAlpha = 1;
}

function drawTitle(ctx2, width, height) {
  const grad = ctx2.createLinearGradient(0, 0, 0, height);
  grad.addColorStop(0, 'rgba(6,14,26,0.42)');
  grad.addColorStop(0.45, 'rgba(6,14,26,0)');
  grad.addColorStop(1, 'rgba(6,14,26,0.55)');
  ctx2.fillStyle = grad;
  ctx2.fillRect(0, 0, width, height);
  ctx2.textAlign = 'center';
  ctx2.fillStyle = '#ffb52e';
  ctx2.font = `800 ${Math.min(76, width * 0.072)}px system-ui, sans-serif`;
  ctx2.shadowColor = 'rgba(0,0,0,0.55)';
  ctx2.shadowBlur = 18;
  ctx2.fillText('SKY RING FLIGHT', width / 2, height * 0.2);
  ctx2.shadowBlur = 0;
  ctx2.fillStyle = '#eaf6ff';
  ctx2.font = `600 ${Math.min(21, width * 0.02)}px system-ui, sans-serif`;
  ctx2.fillText('Thread the golden gates. Land to refuel. Beat the clock.', width / 2, height * 0.2 + 42);
  const lines = [
    'Arrows / WASD — pitch and bank        Shift / Ctrl — throttle',
    'Hold mouse — steer        Space — brake        C — cockpit / chase',
    'P — pause        M — mute        R — restart',
  ];
  ctx2.font = `600 ${Math.min(17, width * 0.016)}px system-ui, sans-serif`;
  lines.forEach((line, i) => ctx2.fillText(line, width / 2, height * 0.78 + i * 27));
  const pulse = 0.72 + Math.sin(game.time * 3.4) * 0.28;
  ctx2.globalAlpha = pulse;
  ctx2.fillStyle = '#ffe9a8';
  ctx2.font = `800 ${Math.min(26, width * 0.024)}px system-ui, sans-serif`;
  ctx2.fillText('CLICK OR PRESS ENTER TO FLY', width / 2, height * 0.78 + 104);
  ctx2.globalAlpha = 1;
  if (game.best > 0) {
    ctx2.fillStyle = '#cfd6df';
    ctx2.font = '600 15px system-ui, sans-serif';
    ctx2.fillText(`Best score ${game.best.toLocaleString('en-US')} — beat it`, width / 2, height * 0.2 + 72);
  }
}

function drawGameOver(ctx2, width, height) {
  ctx2.fillStyle = 'rgba(6,12,20,0.58)';
  ctx2.fillRect(0, 0, width, height);
  ctx2.textAlign = 'center';
  ctx2.fillStyle = '#ffb52e';
  ctx2.font = `800 ${Math.min(58, width * 0.055)}px system-ui, sans-serif`;
  ctx2.fillText('RUN OVER', width / 2, height * 0.34);
  ctx2.fillStyle = '#eaf6ff';
  ctx2.font = '600 20px system-ui, sans-serif';
  ctx2.fillText(game.overReason, width / 2, height * 0.34 + 42);
  ctx2.font = '800 44px system-ui, sans-serif';
  ctx2.fillStyle = '#ffffff';
  ctx2.fillText(game.score.toLocaleString('en-US'), width / 2, height * 0.34 + 108);
  ctx2.font = '600 16px system-ui, sans-serif';
  ctx2.fillStyle = '#cfd6df';
  ctx2.fillText(
    `Course ${game.level} · Best ${game.best.toLocaleString('en-US')}`,
    width / 2, height * 0.34 + 140,
  );
  const pulse = 0.72 + Math.sin(game.time * 3.4) * 0.28;
  ctx2.globalAlpha = pulse;
  ctx2.fillStyle = '#ffe9a8';
  ctx2.font = '800 23px system-ui, sans-serif';
  ctx2.fillText('PRESS R OR CLICK TO FLY AGAIN', width / 2, height * 0.34 + 196);
  ctx2.globalAlpha = 1;
}

function drawPaused(ctx2, width, height) {
  ctx2.fillStyle = 'rgba(6,12,20,0.45)';
  ctx2.fillRect(0, 0, width, height);
  ctx2.textAlign = 'center';
  ctx2.fillStyle = '#ffffff';
  ctx2.font = '800 44px system-ui, sans-serif';
  ctx2.fillText('PAUSED', width / 2, height / 2);
  ctx2.font = '600 17px system-ui, sans-serif';
  ctx2.fillText('P to resume · R to restart', width / 2, height / 2 + 38);
}

function render() {
  const width = canvas.width;
  const height = canvas.height;
  const camera = new Camera(width, height);
  placeCamera(camera);
  drawSky(ctx, camera, game.sky);
  drawClouds(ctx, camera, game.sky, game.time);
  drawTerrain(ctx, camera, game.sky);
  drawRings(ctx, camera, game.rings, game.nextIndex, game.time);
  drawParticles(ctx, camera);
  if (game.cameraMode === 'cockpit' && game.screen !== SCREEN.TITLE) {
    drawCockpit(ctx, width, height, game.plane, game.propAngle);
  } else {
    drawAircraft(ctx, camera, game.plane, game.propAngle, game.sky.sunDirection, game.time);
  }
  if (game.screen === SCREEN.PLAY || game.screen === SCREEN.PAUSED) drawHud(ctx, width, height, game);
  if (game.screen === SCREEN.TITLE) drawTitle(ctx, width, height);
  if (game.screen === SCREEN.OVER) drawGameOver(ctx, width, height);
  if (game.screen === SCREEN.PAUSED) drawPaused(ctx, width, height);
}

function handleMetaKeys() {
  if (input.consumePress('m')) audio.setMuted(!audio.muted);
  if (game.screen === SCREEN.TITLE) {
    if (input.consumePress('enter') || input.consumePress('pointer')) {
      audio.unlock();
      startRun();
    }
  } else if (game.screen === SCREEN.PLAY) {
    if (input.consumePress('c')) {
      game.cameraMode = game.cameraMode === 'chase' ? 'cockpit' : 'chase';
      announce(game.cameraMode === 'cockpit' ? 'Cockpit view.' : 'Chase view.');
    }
    if (input.consumePress('p')) game.screen = SCREEN.PAUSED;
    if (input.consumePress('r')) startRun();
  } else if (game.screen === SCREEN.PAUSED) {
    if (input.consumePress('p')) game.screen = SCREEN.PLAY;
    if (input.consumePress('r')) startRun();
  } else if (game.screen === SCREEN.OVER) {
    if (input.consumePress('r') || input.consumePress('enter') || input.consumePress('pointer')) {
      audio.unlock();
      startRun();
    }
  }
  input.clearPresses();
}

function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 1.6);
  canvas.width = Math.round(window.innerWidth * dpr);
  canvas.height = Math.round(window.innerHeight * dpr);
}
window.addEventListener('resize', resize);
resize();

// Screenshot staging: ?shot=cover|cockpit|runway|sunset freezes a composed scene.
const shotName = new URLSearchParams(window.location.search).get('shot');
if (shotName) {
  game.shotMode = true;
  buildCourse();
  stageShot(shotName, game, SKIES);
}

let last = performance.now();
function frame(now) {
  const dt = clamp((now - last) / 1000, 0, 0.05);
  last = now;
  if (!game.shotMode) {
    game.time += dt;
    handleMetaKeys();
    if (game.screen === SCREEN.TITLE) stepTitleScene(dt);
    else if (game.screen === SCREEN.PLAY) {
      const steps = 2;
      for (let i = 0; i < steps; i++) stepGame(dt / steps);
    } else if (game.screen === SCREEN.OVER) {
      game.propAngle += dt * 2;
      stepParticles(dt);
    }
  }
  render();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
