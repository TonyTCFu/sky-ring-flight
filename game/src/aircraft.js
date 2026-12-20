// The aeroplane: a cream-and-crimson low-wing tourer built from flat-shaded polygons,
// plus the cockpit interior with lit round gauges for the pilot's-eye view.
// Local axes: x right wing, y up, z toward the nose. Units are metres.

import { forwardVector, rightVector, upVector, add, scale, cross, normalize, dot } from './camera.js';

const BODY = [242, 237, 226];
const CRIMSON = [198, 58, 46];
const NAVY = [38, 58, 92];
const GLASS = [140, 205, 232];
const DARK = [40, 42, 48];

/** Loft a tube through elliptical cross-sections: [{ z, rx, ry, cy, colour }]. */
function loft(sections, sides = 10) {
  const faces = [];
  const ring = (s) => {
    const pts = [];
    for (let k = 0; k < sides; k++) {
      const a = (k / sides) * Math.PI * 2;
      pts.push({ x: Math.cos(a) * s.rx, y: s.cy + Math.sin(a) * s.ry, z: s.z });
    }
    return pts;
  };
  for (let i = 0; i < sections.length - 1; i++) {
    const a = ring(sections[i]);
    const b = ring(sections[i + 1]);
    for (let k = 0; k < sides; k++) {
      const k2 = (k + 1) % sides;
      faces.push({ pts: [a[k], b[k], b[k2], a[k2]], colour: sections[i].colour });
    }
  }
  return faces;
}

/** A tapered wing panel from root to tip on one side (side = -1 left, +1 right). */
function wingPanel(side, rootX, tipX, rootChord, tipChord, y, z, thickness, colour, tipColour) {
  const rx = side * rootX;
  const tx = side * tipX;
  const tipY = y + Math.abs(tipX - rootX) * 0.045; // gentle dihedral
  const corners = [
    { x: rx, y, z: z + rootChord / 2 }, { x: tx, y: tipY, z: z + tipChord / 2 - 0.25 },
    { x: tx, y: tipY, z: z - tipChord / 2 - 0.25 }, { x: rx, y, z: z - rootChord / 2 },
  ];
  const top = corners.map((c) => ({ ...c, y: c.y + thickness / 2 }));
  const bottom = corners.map((c) => ({ ...c, y: c.y - thickness / 2 }));
  const faces = [
    { pts: top, colour },
    { pts: bottom.slice().reverse(), colour: shade(colour, 0.72) },
    { pts: [top[0], top[1], bottom[1], bottom[0]], colour: shade(colour, 0.9) },   // leading edge
    { pts: [top[2], top[3], bottom[3], bottom[2]], colour: shade(colour, 0.8) },   // trailing edge
    { pts: [top[1], top[2], bottom[2], bottom[1]], colour: tipColour },            // tip cap
  ];
  return faces;
}

function shade(colour, f) { return [colour[0] * f, colour[1] * f, colour[2] * f]; }

/** The full airframe as local-space faces, rebuilt only when the propeller angle changes. */
export function buildAircraftFaces(propAngle, gearDown) {
  const faces = [];
  // Fuselage: spinner back to tail cone, crimson cheatline band amidships.
  faces.push(...loft([
    { z: 5.6, rx: 0.12, ry: 0.12, cy: 0, colour: CRIMSON },
    { z: 5.15, rx: 0.62, ry: 0.66, cy: 0, colour: CRIMSON },
    { z: 4.2, rx: 0.78, ry: 0.82, cy: 0.02, colour: BODY },
    { z: 2.6, rx: 0.86, ry: 0.92, cy: 0.06, colour: BODY },
    { z: 1.2, rx: 0.88, ry: 0.95, cy: 0.08, colour: NAVY },
    { z: -0.6, rx: 0.8, ry: 0.88, cy: 0.1, colour: BODY },
    { z: -2.8, rx: 0.55, ry: 0.62, cy: 0.22, colour: BODY },
    { z: -4.9, rx: 0.3, ry: 0.4, cy: 0.42, colour: CRIMSON },
    { z: -5.7, rx: 0.1, ry: 0.16, cy: 0.5, colour: CRIMSON },
  ]));
  // Bubble canopy over the cabin.
  faces.push(...loft([
    { z: 2.7, rx: 0.3, ry: 0.3, cy: 0.62, colour: GLASS },
    { z: 1.9, rx: 0.62, ry: 0.58, cy: 0.72, colour: GLASS },
    { z: 0.4, rx: 0.66, ry: 0.6, cy: 0.74, colour: GLASS },
    { z: -0.9, rx: 0.42, ry: 0.42, cy: 0.66, colour: GLASS },
  ], 8));
  // Main wing (low wing) and tailplane, crimson tips.
  for (const side of [-1, 1]) {
    faces.push(...wingPanel(side, 0.55, 6.6, 2.15, 1.35, -0.52, 0.75, 0.17, BODY, CRIMSON));
    faces.push(...wingPanel(side, 0.22, 2.5, 1.25, 0.85, 0.52, -5.05, 0.11, BODY, CRIMSON));
  }
  // Vertical fin and rudder.
  const fin = [
    { x: 0, y: 0.55, z: -4.1 }, { x: 0, y: 2.15, z: -5.15 },
    { x: 0, y: 2.05, z: -5.95 }, { x: 0, y: 0.6, z: -5.95 },
  ];
  for (const side of [-1, 1]) {
    faces.push({
      pts: fin.map((p) => ({ ...p, x: side * 0.07 })),
      colour: side > 0 ? CRIMSON : shade(CRIMSON, 0.82),
    });
  }
  // Propeller: two blades plus a translucent blur disc.
  const blade = (angle) => {
    const dx = Math.cos(angle);
    const dy = Math.sin(angle);
    const px = -dy * 0.14;
    const py = dx * 0.14;
    return {
      pts: [
        { x: px, y: py, z: 5.62 }, { x: dx * 1.85 + px * 0.4, y: dy * 1.85 + py * 0.4, z: 5.62 },
        { x: dx * 1.85 - px * 0.4, y: dy * 1.85 - py * 0.4, z: 5.62 }, { x: -px, y: -py, z: 5.62 },
      ],
      colour: DARK,
    };
  };
  faces.push(blade(propAngle), blade(propAngle + Math.PI));
  const disc = [];
  for (let k = 0; k < 24; k++) {
    const a = (k / 24) * Math.PI * 2;
    disc.push({ x: Math.cos(a) * 1.9, y: Math.sin(a) * 1.9, z: 5.6 });
  }
  faces.push({ pts: disc, colour: [210, 220, 228], alpha: 0.16 });
  if (gearDown) {
    for (const side of [-1, 1]) {
      faces.push(...wheel(side * 1.55, -1.72, 0.95, 0.42));
      faces.push(strut({ x: side * 1.35, y: -0.55, z: 0.95 }, { x: side * 1.55, y: -1.6, z: 0.95 }));
    }
    faces.push(...wheel(0, -1.55, 4.35, 0.32));
    faces.push(strut({ x: 0, y: -0.6, z: 4.35 }, { x: 0, y: -1.45, z: 4.35 }));
  }
  return faces;
}

function wheel(x, y, z, r) {
  const pts = [];
  for (let k = 0; k < 12; k++) {
    const a = (k / 12) * Math.PI * 2;
    pts.push({ x, y: y + Math.sin(a) * r, z: z + Math.cos(a) * r });
  }
  const hub = [];
  for (let k = 0; k < 12; k++) {
    const a = (k / 12) * Math.PI * 2;
    hub.push({ x: x + 0.13, y: y + Math.sin(a) * r * 0.45, z: z + Math.cos(a) * r * 0.45 });
  }
  return [
    { pts, colour: [26, 26, 30] },
    { pts: hub, colour: [190, 196, 204] },
  ];
}

function strut(from, to) {
  const w = 0.07;
  return {
    pts: [
      { x: from.x - w, y: from.y, z: from.z }, { x: from.x + w, y: from.y, z: from.z },
      { x: to.x + w, y: to.y, z: to.z }, { x: to.x - w, y: to.y, z: to.z },
    ],
    colour: [170, 176, 184],
  };
}

/** Transform local aircraft faces into the world and draw them painter-sorted. */
export function drawAircraft(ctx, camera, plane, propAngle, sunDirection, time) {
  const fwd = forwardVector(plane.heading, plane.pitch);
  const right = rightVector(plane.heading, plane.pitch, plane.roll);
  const up = upVector(plane.heading, plane.pitch, plane.roll);
  const toWorld = (p) => add(plane.position, add(add(scale(right, p.x), scale(up, p.y)), scale(fwd, p.z)));
  const faces = buildAircraftFaces(propAngle, !plane.airborne || plane.speed < 58);
  const drawn = [];
  for (const face of faces) {
    const world = face.pts.map(toWorld);
    const centre = world.reduce((acc, p) => add(acc, p), { x: 0, y: 0, z: 0 });
    const depth = camera.toCameraSpace(scale(centre, 1 / world.length)).z;
    if (depth < 1) continue;
    // Flat shading from the face normal against the sun.
    const n = normalize(cross(
      { x: world[1].x - world[0].x, y: world[1].y - world[0].y, z: world[1].z - world[0].z },
      { x: world[2].x - world[0].x, y: world[2].y - world[0].y, z: world[2].z - world[0].z },
    ));
    const lit = 0.58 + 0.52 * Math.abs(dot(n, sunDirection));
    drawn.push({ world, depth, colour: shade(face.colour, lit), alpha: face.alpha ?? 1 });
  }
  drawn.sort((a, b) => b.depth - a.depth);
  for (const face of drawn) {
    const pts = face.world.map((p) => camera.project(p));
    if (pts.some((p) => !p)) continue;
    ctx.beginPath();
    pts.forEach((p, k) => (k === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    ctx.closePath();
    ctx.globalAlpha = face.alpha;
    ctx.fillStyle = `rgb(${face.colour[0] | 0},${face.colour[1] | 0},${face.colour[2] | 0})`;
    ctx.fill();
    ctx.globalAlpha = 1;
  }
  drawNavLights(ctx, camera, plane, toWorld, time);
}

function drawNavLights(ctx, camera, plane, toWorld, time) {
  const lights = [
    { at: { x: -6.6, y: -0.25, z: 0.5 }, colour: '#ff4444' },  // port red
    { at: { x: 6.6, y: -0.25, z: 0.5 }, colour: '#44ff77' },   // starboard green
    { at: { x: 0, y: 0.55, z: -5.9 }, colour: '#ffffff' },     // tail white
  ];
  const blink = (time % 1.4) < 0.12;
  for (const light of lights) {
    const p = camera.project(toWorld(light.at));
    if (!p) continue;
    ctx.beginPath();
    ctx.arc(p.x, p.y, blink ? 4.5 : 2.6, 0, Math.PI * 2);
    ctx.fillStyle = light.colour;
    ctx.fill();
  }
}

/**
 * Cockpit interior: glareshield, six lit round gauges, centre yoke and windshield pillars.
 * Drawn over the world; the terrain stays visible above the panel.
 */
export function drawCockpit(ctx, width, height, plane, propAngle) {
  const panelTop = height * 0.62;
  // Propeller blur arc across the top of the windscreen.
  ctx.save();
  ctx.globalAlpha = 0.1 + plane.throttle * 0.08;
  ctx.beginPath();
  ctx.ellipse(width / 2, height * 0.52, width * 0.34, height * 0.5, 0, Math.PI * 1.15, Math.PI * 1.85);
  ctx.strokeStyle = '#e8eef4';
  ctx.lineWidth = height * 0.05;
  ctx.stroke();
  ctx.restore();
  // Windshield pillars and header.
  ctx.fillStyle = '#1d2026';
  ctx.beginPath();
  ctx.moveTo(0, 0); ctx.lineTo(width * 0.055, 0); ctx.lineTo(width * 0.13, panelTop); ctx.lineTo(0, panelTop);
  ctx.closePath(); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(width, 0); ctx.lineTo(width * 0.945, 0); ctx.lineTo(width * 0.87, panelTop); ctx.lineTo(width, panelTop);
  ctx.closePath(); ctx.fill();
  ctx.fillRect(0, 0, width, height * 0.035);
  // Instrument panel with a padded glareshield lip.
  const panelGrad = ctx.createLinearGradient(0, panelTop, 0, height);
  panelGrad.addColorStop(0, '#2c3038');
  panelGrad.addColorStop(0.12, '#22252c');
  panelGrad.addColorStop(1, '#14161b');
  ctx.fillStyle = panelGrad;
  ctx.fillRect(0, panelTop, width, height - panelTop);
  ctx.fillStyle = '#3a3f49';
  ctx.fillRect(0, panelTop, width, height * 0.018);
  // Six-pack of gauges.
  const r = Math.min(width, height) * 0.082;
  const cx = width / 2;
  const row1 = panelTop + (height - panelTop) * 0.34;
  const row2 = panelTop + (height - panelTop) * 0.78;
  const col = r * 2.35;
  drawGauge(ctx, cx - col, row1, r, 'KNOTS', plane.speed * 1.944 / 240, ticks(0, 240, 20));
  drawAttitudeIndicator(ctx, cx, row1, r, plane);
  drawGauge(ctx, cx + col, row1, r, 'ALT FT', (plane.position.y * 3.281 % 1000) / 1000, ticks(0, 10, 1));
  drawGauge(ctx, cx - col, row2, r, 'TURN', 0.5 + plane.roll * 0.32, ticks(0, 1, 0.25));
  drawHeadingGyro(ctx, cx, row2, r, plane.heading);
  drawGauge(ctx, cx + col, row2, r, 'FUEL', plane.fuel / 100, ticks(0, 1, 0.25));
  // Throttle quadrant and yoke.
  drawThrottleQuadrant(ctx, width * 0.86, panelTop + (height - panelTop) * 0.55, plane.throttle);
  drawYoke(ctx, cx, height * 1.02, Math.min(width, height) * 0.16, plane.roll);
}

function ticks(min, max, step) {
  const out = [];
  for (let v = min; v <= max + 1e-6; v += step) out.push((v - min) / (max - min));
  return out;
}

function gaugeFace(ctx, x, y, r, label, fillFace = true) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  if (fillFace) { ctx.fillStyle = '#101216'; ctx.fill(); }
  ctx.lineWidth = r * 0.09;
  ctx.strokeStyle = '#565d69';
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(x, y, r * 0.9, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(255,176,84,0.5)'; // amber backlight ring: instruments lit
  ctx.lineWidth = r * 0.045;
  ctx.stroke();
  ctx.fillStyle = '#cfd6df';
  ctx.font = `600 ${Math.max(9, r * 0.24)}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillText(label, x, y + r * 0.62);
}

function drawGauge(ctx, x, y, r, label, fraction, tickFractions) {
  gaugeFace(ctx, x, y, r, label);
  const start = Math.PI * 0.75;
  const sweep = Math.PI * 1.5;
  ctx.strokeStyle = '#e8edf3';
  ctx.lineWidth = Math.max(1.2, r * 0.045);
  for (const t of tickFractions) {
    const a = start + t * sweep;
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(a) * r * 0.72, y + Math.sin(a) * r * 0.72);
    ctx.lineTo(x + Math.cos(a) * r * 0.84, y + Math.sin(a) * r * 0.84);
    ctx.stroke();
  }
  const a = start + Math.min(Math.max(fraction, 0), 1) * sweep;
  ctx.beginPath();
  ctx.moveTo(x - Math.cos(a) * r * 0.18, y - Math.sin(a) * r * 0.18);
  ctx.lineTo(x + Math.cos(a) * r * 0.78, y + Math.sin(a) * r * 0.78);
  ctx.strokeStyle = '#ffb054';
  ctx.lineWidth = Math.max(2, r * 0.07);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(x, y, r * 0.1, 0, Math.PI * 2);
  ctx.fillStyle = '#e8edf3';
  ctx.fill();
}

function drawAttitudeIndicator(ctx, x, y, r, plane) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, r * 0.92, 0, Math.PI * 2);
  ctx.clip();
  ctx.translate(x, y);
  ctx.rotate(-plane.roll);
  const pitchPx = plane.pitch * r * 1.1;
  ctx.fillStyle = '#3d7dc4';
  ctx.fillRect(-r, -r + pitchPx, r * 2, r - pitchPx);
  ctx.fillStyle = '#8a5a33';
  ctx.fillRect(-r, pitchPx, r * 2, r);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(-r, pitchPx - 1, r * 2, 2);
  ctx.restore();
  gaugeFace(ctx, x, y, r, 'ATTITUDE', false);
  // Fixed miniature aeroplane symbol.
  ctx.strokeStyle = '#ffd24d';
  ctx.lineWidth = Math.max(2.5, r * 0.08);
  ctx.beginPath();
  ctx.moveTo(x - r * 0.55, y); ctx.lineTo(x - r * 0.16, y); ctx.lineTo(x - r * 0.16, y + r * 0.14);
  ctx.moveTo(x + r * 0.55, y); ctx.lineTo(x + r * 0.16, y); ctx.lineTo(x + r * 0.16, y + r * 0.14);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(x, y, r * 0.07, 0, Math.PI * 2);
  ctx.fillStyle = '#ffd24d';
  ctx.fill();
}

function drawHeadingGyro(ctx, x, y, r, heading) {
  gaugeFace(ctx, x, y, r, 'HEADING');
  const points = ['N', 'E', 'S', 'W'];
  ctx.font = `700 ${Math.max(10, r * 0.3)}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let k = 0; k < 4; k++) {
    const a = -Math.PI / 2 + k * Math.PI / 2 - heading;
    ctx.fillStyle = k === 0 ? '#ffb054' : '#e8edf3';
    ctx.fillText(points[k], x + Math.cos(a) * r * 0.66, y + Math.sin(a) * r * 0.66);
  }
  ctx.textBaseline = 'alphabetic';
  // Lubber line at the top.
  ctx.beginPath();
  ctx.moveTo(x, y - r * 0.92);
  ctx.lineTo(x - r * 0.09, y - r * 0.74);
  ctx.lineTo(x + r * 0.09, y - r * 0.74);
  ctx.closePath();
  ctx.fillStyle = '#ffd24d';
  ctx.fill();
}

function drawThrottleQuadrant(ctx, x, y, throttle) {
  ctx.fillStyle = '#191c21';
  ctx.fillRect(x - 14, y - 70, 28, 140);
  ctx.strokeStyle = '#565d69';
  ctx.strokeRect(x - 14, y - 70, 28, 140);
  const leverY = y + 58 - throttle * 116;
  ctx.strokeStyle = '#cfd6df';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(x, y + 62);
  ctx.lineTo(x, leverY);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(x, leverY, 13, 0, Math.PI * 2);
  ctx.fillStyle = '#22252c';
  ctx.fill();
  ctx.strokeStyle = '#ffb054';
  ctx.lineWidth = 2.5;
  ctx.stroke();
  ctx.fillStyle = '#cfd6df';
  ctx.font = '600 11px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('THR', x, y + 92);
}

function drawYoke(ctx, x, y, r, roll) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(roll * 0.8);
  ctx.strokeStyle = '#0e1013';
  ctx.lineWidth = r * 0.16;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-r, -r * 0.55);
  ctx.quadraticCurveTo(-r * 0.95, r * 0.1, -r * 0.34, r * 0.16);
  ctx.lineTo(r * 0.34, r * 0.16);
  ctx.quadraticCurveTo(r * 0.95, r * 0.1, r, -r * 0.55);
  ctx.stroke();
  ctx.fillStyle = '#1d2026';
  ctx.fillRect(-r * 0.3, -r * 0.02, r * 0.6, r * 0.34);
  ctx.restore();
}
