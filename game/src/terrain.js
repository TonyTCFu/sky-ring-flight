// Procedural terrain for Sky Ring Flight: a mountain valley with a river, a lake basin
// and a flattened airfield plateau. One height function drives both rendering and physics,
// so what the pilot sees is exactly what the wheels touch.

export const RUNWAY = { halfWidth: 16, halfLength: 300, heading: 0 }; // strip along z at x=0
export const WATER_LEVEL = 3;

function ridgeNoise(x, z) {
  // Ridged pseudo-noise from layered sines: sharp crests, smooth valleys.
  let h = 0;
  h += Math.abs(Math.sin(x * 0.0016 + z * 0.0009)) * 150;
  h += Math.abs(Math.sin(x * -0.0008 + z * 0.0021 + 1.7)) * 120;
  h += Math.abs(Math.sin((x + z) * 0.0042 + 0.6)) * 46;
  h += Math.sin(x * 0.011 + z * 0.007) * 12;
  h += Math.sin(x * 0.031 - z * 0.023) * 4;
  return h;
}

/** River centreline x for a given z: a lazy S-curve through the valley. */
export function riverCentreX(z) {
  return 620 * Math.sin(z * 0.00055) + 240 * Math.sin(z * 0.0013 + 2.0);
}

/** Terrain height in metres at world (x, z). */
export function terrainHeight(x, z) {
  // Valley walls rise with distance from the river; the valley floor stays gentle.
  const riverDist = Math.abs(x - riverCentreX(z));
  const wall = Math.pow(Math.min(riverDist / 1500, 1.6), 1.7) * 330;
  let h = 14 + wall + ridgeNoise(x, z) * (0.25 + Math.min(riverDist / 1200, 1));
  // Carve the river channel below water level.
  const carve = Math.exp(-(riverDist * riverDist) / (2 * 95 * 95));
  h = h * (1 - carve * 0.92) - carve * 6;
  // Airfield plateau: blend to flat 12 m around the runway.
  const dx = Math.max(Math.abs(x) - 130, 0);
  const dz = Math.max(Math.abs(z) - 430, 0);
  const plateauDist = Math.hypot(dx, dz);
  const blend = Math.min(plateauDist / 420, 1);
  const smooth = blend * blend * (3 - 2 * blend);
  return 12 * (1 - smooth) + h * smooth;
}

export function isOverRunway(x, z) {
  return Math.abs(x) <= RUNWAY.halfWidth + 4 && Math.abs(z) <= RUNWAY.halfLength;
}

const PALETTE = {
  sand: [196, 178, 128],
  grass: [96, 152, 74],
  meadow: [124, 176, 84],
  forest: [52, 104, 58],
  rock: [122, 110, 102],
  snow: [240, 244, 248],
  water: [46, 110, 168],
  waterDeep: [30, 82, 140],
};

function mix(a, b, t) {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

/** Surface colour for a terrain cell from its height, slope and a stable per-cell variation. */
export function terrainColour(height, slope, cellHash) {
  let c;
  if (height < WATER_LEVEL + 1.5) c = PALETTE.sand;
  else if (height < 60) c = mix(PALETTE.meadow, PALETTE.grass, Math.min(height / 60, 1));
  else if (height < 150) c = mix(PALETTE.grass, PALETTE.forest, (height - 60) / 90);
  else if (height < 300) c = mix(PALETTE.forest, PALETTE.rock, (height - 150) / 150);
  else c = mix(PALETTE.rock, PALETTE.snow, Math.min((height - 300) / 160, 1));
  if (slope > 0.85 && height > 40) c = mix(c, PALETTE.rock, Math.min((slope - 0.85) * 1.4, 0.85));
  const v = 0.92 + cellHash * 0.16;
  return [c[0] * v, c[1] * v, c[2] * v];
}

function cellHash(i, j) {
  let n = (i * 374761393 + j * 668265263) | 0;
  n = (n ^ (n >> 13)) | 0;
  n = Math.imul(n, 1274126177);
  return ((n ^ (n >> 16)) >>> 0) / 4294967295;
}

export const SKIES = {
  day: {
    top: '#2e6fd8', mid: '#7db8ec', horizon: '#cfe8f7',
    fog: [190, 220, 242], sun: '#fff3c4', sunGlow: 'rgba(255,240,180,0.55)',
    sunDirection: { x: -0.45, y: 0.62, z: 0.64 },
    cloud: 'rgba(255,255,255,0.88)', cloudShade: 'rgba(190,210,235,0.55)',
  },
  sunset: {
    top: '#3a3f7d', mid: '#c65d7b', horizon: '#ffb26b',
    fog: [238, 170, 130], sun: '#ffd9a0', sunGlow: 'rgba(255,160,90,0.65)',
    sunDirection: { x: -0.72, y: 0.16, z: 0.55 },
    cloud: 'rgba(255,205,180,0.9)', cloudShade: 'rgba(150,100,140,0.55)',
  },
};

/** Gradient sky, sun disc with glow, and a soft horizon band. */
export function drawSky(ctx, camera, sky) {
  const g = ctx.createLinearGradient(0, 0, 0, camera.height);
  g.addColorStop(0, sky.top);
  g.addColorStop(0.52, sky.mid);
  g.addColorStop(0.78, sky.horizon);
  g.addColorStop(1, sky.horizon);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, camera.width, camera.height);
  const sun = camera.projectDirection(sky.sunDirection);
  if (sun) {
    const glow = ctx.createRadialGradient(sun.x, sun.y, 4, sun.x, sun.y, camera.height * 0.42);
    glow.addColorStop(0, sky.sunGlow);
    glow.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, camera.width, camera.height);
    ctx.beginPath();
    ctx.arc(sun.x, sun.y, camera.height * 0.035, 0, Math.PI * 2);
    ctx.fillStyle = sky.sun;
    ctx.fill();
  }
}

/** Billboard cumulus clouds on a deterministic world grid, drawn far to near. */
export function drawClouds(ctx, camera, sky, time) {
  const cell = 1500;
  const ci = Math.round(camera.position.x / cell);
  const cj = Math.round(camera.position.z / cell);
  const clouds = [];
  for (let i = ci - 3; i <= ci + 3; i++) {
    for (let j = cj - 3; j <= cj + 3; j++) {
      const h1 = cellHash(i * 7 + 1, j * 13 + 5);
      if (h1 < 0.42) continue;
      const drift = (time * 6 + h1 * cell) % cell;
      const pos = {
        x: i * cell + drift,
        y: 430 + cellHash(i, j) * 190,
        z: j * cell + cellHash(j, i) * cell * 0.7,
      };
      const depth = camera.toCameraSpace(pos).z;
      if (depth > 200) clouds.push({ pos, depth, seed: h1, size: 260 + h1 * 340 });
    }
  }
  clouds.sort((a, b) => b.depth - a.depth);
  for (const cloud of clouds) {
    const p = camera.project(cloud.pos);
    if (!p) continue;
    const w = (cloud.size / p.depth) * camera.focal;
    if (w < 8 || p.x < -w || p.x > camera.width + w) continue;
    drawCumulus(ctx, p.x, p.y, w, cloud.seed, sky);
  }
}

function drawCumulus(ctx, x, y, w, seed, sky) {
  const puffs = 7;
  for (let k = 0; k < puffs; k++) {
    const t = k / (puffs - 1);
    const px = x + (t - 0.5) * w * 0.92;
    const pr = w * (0.16 + 0.15 * Math.sin(t * Math.PI)) * (0.8 + cellHash(k, Math.floor(seed * 997)) * 0.45);
    const py = y - Math.sin(t * Math.PI) * w * 0.07;
    ctx.beginPath();
    ctx.ellipse(px, py + pr * 0.35, pr, pr * 0.52, 0, 0, Math.PI * 2);
    ctx.fillStyle = sky.cloudShade;
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(px, py, pr, pr * 0.58, 0, 0, Math.PI * 2);
    ctx.fillStyle = sky.cloud;
    ctx.fill();
  }
}

const CELL = 95;      // terrain mesh cell size in metres
const RADIUS = 27;    // cells each way from the camera (about 5 km across)

/**
 * Draw the terrain mesh around the camera: flat-shaded quads with sun shading and distance
 * fog, water where the ground dips under the river, then the runway with its markings.
 */
export function drawTerrain(ctx, camera, sky) {
  const originI = Math.round(camera.position.x / CELL);
  const originJ = Math.round(camera.position.z / CELL);
  const size = RADIUS * 2 + 1;
  const heights = new Float32Array(size * size);
  for (let j = 0; j < size; j++) {
    for (let i = 0; i < size; i++) {
      heights[j * size + i] = terrainHeight((originI + i - RADIUS) * CELL, (originJ + j - RADIUS) * CELL);
    }
  }
  const sun = sky.sunDirection;
  const quads = [];
  for (let j = 0; j < size - 1; j++) {
    for (let i = 0; i < size - 1; i++) {
      const wx = (originI + i - RADIUS) * CELL;
      const wz = (originJ + j - RADIUS) * CELL;
      const h00 = heights[j * size + i];
      const h10 = heights[j * size + i + 1];
      const h01 = heights[(j + 1) * size + i];
      const h11 = heights[(j + 1) * size + i + 1];
      const centre = { x: wx + CELL / 2, y: (h00 + h10 + h01 + h11) / 4, z: wz + CELL / 2 };
      const depth = camera.toCameraSpace(centre).z;
      if (depth < -CELL) continue;
      quads.push({ i, j, wx, wz, h00, h10, h01, h11, depth });
    }
  }
  quads.sort((a, b) => b.depth - a.depth);
  for (const q of quads) {
    const corners = [
      { x: q.wx, y: q.h00, z: q.wz },
      { x: q.wx + CELL, y: q.h10, z: q.wz },
      { x: q.wx + CELL, y: q.h11, z: q.wz + CELL },
      { x: q.wx, y: q.h01, z: q.wz + CELL },
    ];
    const avgH = (q.h00 + q.h10 + q.h01 + q.h11) / 4;
    const slope = Math.max(Math.abs(q.h10 - q.h00), Math.abs(q.h01 - q.h00)) / CELL;
    let colour;
    if (avgH < WATER_LEVEL) {
      colour = mix(PALETTE.waterDeep, PALETTE.water, 0.4 + cellHash(q.i + originI, q.j + originJ) * 0.6);
      for (const c of corners) c.y = WATER_LEVEL;
    } else {
      colour = terrainColour(avgH, slope, cellHash(q.i + originI, q.j + originJ));
      // Sun shading from the cell's surface normal.
      const nx = (q.h00 - q.h10) / CELL;
      const nz = (q.h00 - q.h01) / CELL;
      const inv = 1 / Math.hypot(nx, 1, nz);
      const lit = 0.62 + 0.55 * Math.max(0, (nx * sun.x + sun.y + nz * sun.z) * inv);
      colour = [colour[0] * lit, colour[1] * lit, colour[2] * lit];
    }
    const fogT = Math.min(Math.max((q.depth - 700) / 3400, 0), 0.92);
    colour = mix(colour, sky.fog, fogT);
    drawProjectedQuad(ctx, camera, corners, colour);
  }
  drawRunway(ctx, camera);
}

function drawProjectedQuad(ctx, camera, corners, colour) {
  const pts = [];
  for (const corner of corners) {
    const p = camera.project(corner);
    if (!p) return; // a corner behind the near plane: skip (cells are small vs altitude)
    pts.push(p);
  }
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let k = 1; k < pts.length; k++) ctx.lineTo(pts[k].x, pts[k].y);
  ctx.closePath();
  ctx.fillStyle = `rgb(${colour[0] | 0},${colour[1] | 0},${colour[2] | 0})`;
  ctx.fill();
}

/** Asphalt strip with threshold bars, centreline dashes, edge lights and a windsock. */
export function drawRunway(ctx, camera) {
  const y = 12.4;
  const hw = RUNWAY.halfWidth;
  const hl = RUNWAY.halfLength;
  const quad = (x0, z0, x1, z1, style) => {
    const pts = [
      camera.project({ x: x0, y, z: z0 }), camera.project({ x: x1, y, z: z0 }),
      camera.project({ x: x1, y, z: z1 }), camera.project({ x: x0, y, z: z1 }),
    ];
    if (pts.some((p) => !p)) return;
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let k = 1; k < 4; k++) ctx.lineTo(pts[k].x, pts[k].y);
    ctx.closePath();
    ctx.fillStyle = style;
    ctx.fill();
  };
  quad(-hw - 26, -hl - 60, hw + 26, hl + 60, '#7c8a5e');            // graded apron
  quad(-hw, -hl, hw, hl, '#3c4148');                                 // asphalt
  quad(-hw, -hl, -hw + 1.2, hl, '#e8ecf0');                          // edge lines
  quad(hw - 1.2, -hl, hw, hl, '#e8ecf0');
  for (let z = -hl + 26; z < hl - 20; z += 52) quad(-0.9, z, 0.9, z + 26, '#f2f5f8'); // centreline
  for (const end of [-1, 1]) {                                       // threshold piano keys
    for (let k = -3; k <= 3; k++) {
      if (k === 0) continue;
      quad(k * 4 - 1.1, end * (hl - 34), k * 4 + 1.1, end * (hl - 6), '#f2f5f8');
    }
  }
  // Edge lights: amber dots down both sides.
  ctx.fillStyle = '#ffb84d';
  for (let z = -hl; z <= hl; z += 60) {
    for (const side of [-1, 1]) {
      const p = camera.project({ x: side * (hw + 3), y: y + 1, z });
      if (!p) continue;
      const r = Math.max(1.4, 320 / p.depth);
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  drawWindsock(ctx, camera);
}

function drawWindsock(ctx, camera) {
  const base = { x: 46, y: 12, z: -120 };
  const top = camera.project({ x: base.x, y: base.y + 13, z: base.z });
  const foot = camera.project(base);
  if (!top || !foot) return;
  ctx.strokeStyle = '#d7dde5';
  ctx.lineWidth = Math.max(1, 160 / top.depth);
  ctx.beginPath();
  ctx.moveTo(foot.x, foot.y);
  ctx.lineTo(top.x, top.y);
  ctx.stroke();
  const tip = camera.project({ x: base.x + 11, y: base.y + 11.4, z: base.z + 3 });
  if (!tip) return;
  ctx.beginPath();
  ctx.moveTo(top.x, top.y - 3);
  ctx.lineTo(tip.x, tip.y);
  ctx.lineTo(top.x, top.y + 3);
  ctx.closePath();
  ctx.fillStyle = '#ff7a2f';
  ctx.fill();
}
