// The ring course: a slalom of golden gates threaded through the valley. Rings must be
// flown in order; the next gate glows with a light pillar, later gates wait dim, and a
// clean pass through the middle pays a centre bonus. Each course is harder than the last.

import { terrainHeight, riverCentreX } from './terrain.js';
import { clamp } from './physics.js';

/** Deterministic PRNG so a course seed always builds the same course. */
export function seededRandom(seed) {
  let state = seed >>> 0 || 1;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

/**
 * Build a course of `count` rings for difficulty level `level` (1-based). Rings follow the
 * river valley north, then sweep back south on the far side, always clear of the terrain.
 */
export function buildRingCourse(seed, level, count = 12) {
  const rand = seededRandom(seed * 7919 + level * 104729);
  const rings = [];
  const baseRadius = Math.max(30 - level * 2.2, 17);
  let z = 700;
  let side = 1;
  for (let i = 0; i < count; i++) {
    const half = i >= count / 2;
    if (half && i === Math.floor(count / 2)) { side = -1; }
    z += side * (620 + rand() * 380);
    const valleyX = riverCentreX(z);
    const x = valleyX + (rand() - 0.5) * 900;
    const ground = terrainHeight(x, z);
    const y = Math.max(ground + 95 + rand() * 190, 150 + rand() * 160);
    // Face the ring roughly along the course direction so a good line threads it.
    const heading = side > 0 ? (rand() - 0.5) * 0.9 : Math.PI + (rand() - 0.5) * 0.9;
    rings.push({
      index: i,
      centre: { x, y, z },
      heading,
      radius: baseRadius * (0.9 + rand() * 0.25),
      passed: false,
    });
  }
  return rings;
}

/**
 * Test whether the segment prev->now crosses the ring plane inside its radius.
 * Returns 0 (no pass), 1 (through the gate) or 2 (dead centre, bonus).
 */
export function ringPassQuality(ring, prev, now) {
  const n = { x: Math.sin(ring.heading), y: 0, z: Math.cos(ring.heading) };
  const dPrev = (prev.x - ring.centre.x) * n.x + (prev.z - ring.centre.z) * n.z;
  const dNow = (now.x - ring.centre.x) * n.x + (now.z - ring.centre.z) * n.z;
  if (dPrev === 0 || Math.sign(dPrev) === Math.sign(dNow)) return 0;
  const t = Math.abs(dPrev) / (Math.abs(dPrev) + Math.abs(dNow));
  const crossX = prev.x + (now.x - prev.x) * t;
  const crossY = prev.y + (now.y - prev.y) * t;
  const crossZ = prev.z + (now.z - prev.z) * t;
  const dist = Math.hypot(crossX - ring.centre.x, crossY - ring.centre.y, crossZ - ring.centre.z);
  if (dist > ring.radius) return 0;
  return dist < ring.radius * 0.38 ? 2 : 1;
}

const SEGMENTS = 36;

/** Points around a ring's rim in world space. */
export function ringRimPoints(ring, radiusScale = 1) {
  const right = { x: Math.cos(ring.heading), y: 0, z: -Math.sin(ring.heading) };
  const r = ring.radius * radiusScale;
  const pts = [];
  for (let k = 0; k < SEGMENTS; k++) {
    const a = (k / SEGMENTS) * Math.PI * 2;
    pts.push({
      x: ring.centre.x + right.x * Math.cos(a) * r,
      y: ring.centre.y + Math.sin(a) * r,
      z: ring.centre.z + right.z * Math.cos(a) * r,
    });
  }
  return pts;
}

/**
 * Draw every ring: passed gates fade, the next gate pulses gold with a light pillar to the
 * ground, upcoming gates are pale. Rings are annulus bands so they read as solid gates.
 */
export function drawRings(ctx, camera, rings, nextIndex, time) {
  const order = rings
    .map((ring) => ({ ring, depth: camera.toCameraSpace(ring.centre).z }))
    .filter((entry) => entry.depth > 4)
    .sort((a, b) => b.depth - a.depth);
  for (const { ring } of order) {
    const isNext = ring.index === nextIndex;
    const pulse = isNext ? 1 + Math.sin(time * 4.2) * 0.035 : 1;
    if (isNext) drawLightPillar(ctx, camera, ring);
    const outer = ringRimPoints(ring, pulse);
    const inner = ringRimPoints(ring, pulse * 0.86);
    const outerPts = outer.map((p) => camera.project(p));
    const innerPts = inner.map((p) => camera.project(p));
    if (outerPts.some((p) => !p) || innerPts.some((p) => !p)) continue;
    ctx.beginPath();
    outerPts.forEach((p, k) => (k === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    ctx.closePath();
    innerPts.slice().reverse().forEach((p, k) => (k === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    ctx.closePath();
    if (ring.passed) ctx.fillStyle = 'rgba(120,200,140,0.35)';
    else if (isNext) ctx.fillStyle = '#ffb52e';
    else ctx.fillStyle = 'rgba(255,214,120,0.55)';
    ctx.fill('evenodd');
    // Rim highlight and chevron markers at top and bottom of the next gate.
    ctx.beginPath();
    outerPts.forEach((p, k) => (k === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    ctx.closePath();
    ctx.strokeStyle = isNext ? '#fff0b8' : 'rgba(255,240,200,0.6)';
    ctx.lineWidth = isNext ? 3 : 1.5;
    ctx.stroke();
    if (isNext) drawGateChevrons(ctx, camera, ring, time);
  }
}

function drawLightPillar(ctx, camera, ring) {
  const ground = terrainHeight(ring.centre.x, ring.centre.z);
  const top = camera.project({ x: ring.centre.x, y: ring.centre.y + ring.radius, z: ring.centre.z });
  const bottom = camera.project({ x: ring.centre.x, y: ground, z: ring.centre.z });
  if (!top || !bottom) return;
  const width = clamp((ring.radius * 0.5 / top.depth) * camera.focal, 2, 90);
  const g = ctx.createLinearGradient(0, top.y, 0, bottom.y);
  g.addColorStop(0, 'rgba(255,200,80,0.20)');
  g.addColorStop(1, 'rgba(255,200,80,0.02)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(top.x - width, top.y);
  ctx.lineTo(top.x + width, top.y);
  ctx.lineTo(bottom.x + width * 1.6, bottom.y);
  ctx.lineTo(bottom.x - width * 1.6, bottom.y);
  ctx.closePath();
  ctx.fill();
}

function drawGateChevrons(ctx, camera, ring, time) {
  const bob = Math.sin(time * 4.2) * 4;
  for (const dir of [-1, 1]) {
    const p = camera.project({
      x: ring.centre.x,
      y: ring.centre.y + dir * (ring.radius + 16),
      z: ring.centre.z,
    });
    if (!p) continue;
    const s = clamp(900 / p.depth, 5, 26);
    ctx.beginPath();
    ctx.moveTo(p.x - s, p.y + dir * (bob - s * 0.5));
    ctx.lineTo(p.x, p.y + dir * (bob + s * 0.6));
    ctx.lineTo(p.x + s, p.y + dir * (bob - s * 0.5));
    ctx.strokeStyle = '#ffe9a8';
    ctx.lineWidth = 4;
    ctx.stroke();
  }
}
