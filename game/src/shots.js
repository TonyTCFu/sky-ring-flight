// Composed screenshot scenes behind ?shot=cover|cockpit|runway|sunset. Each one puts the
// real aeroplane, gates and HUD into a representative moment of a run — a banked chase
// view threading a gate, the lit cockpit, a runway final approach, and a sunset climb —
// so the contact sheet shows the game the way a pilot actually meets it.

import { forwardVector, add, scale } from './camera.js';
import { riverCentreX } from './terrain.js';

/** Place the next gate dead ahead of the aeroplane and mark earlier gates passed. */
function gateAhead(game, distance, rise, radius) {
  const plane = game.plane;
  const ahead = add(plane.position, scale(forwardVector(plane.heading, plane.pitch), distance));
  ahead.y += rise;
  game.rings.forEach((ring, i) => {
    ring.passed = i < game.nextIndex;
    if (i === game.nextIndex) {
      ring.centre = ahead;
      ring.heading = plane.heading;
      ring.radius = radius;
    } else if (i > game.nextIndex) {
      // String the remaining gates onward down the valley so the minimap reads as a course.
      const z = plane.position.z + (i - game.nextIndex) * 850;
      ring.centre = { x: riverCentreX(z) + (i % 2 ? 260 : -240), y: 300 + (i % 3) * 70, z };
      ring.heading = 0;
    }
  });
}

function baseState(game, skies, sky) {
  game.screen = 'play';
  game.sky = sky;
  game.time = 12.35;
  game.level = 2;
  game.score = 2450;
  game.timeLeft = 161;
  game.nextIndex = 4;
  game.message = 'GATE 4 +500 · +14s';
  game.messageTime = 2;
  game.propAngle = 0.7;
  game.plane.fuel = 72;
  game.plane.damage = 8;
  game.plane.airborne = true;
  game.plane.landed = false;
  game.plane.crashed = false;
}

export function stageShot(name, game, skies) {
  const plane = game.plane;
  if (name === 'cockpit') {
    baseState(game, skies, skies.day);
    game.cameraMode = 'cockpit';
    plane.position = { x: riverCentreX(2100) - 120, y: 318, z: 2100 };
    plane.heading = 0.24;
    plane.pitch = 0.045;
    plane.roll = -0.16;
    plane.speed = 71;
    plane.throttle = 0.68;
    gateAhead(game, 330, 6, 27);
    game.message = '';
    return;
  }
  if (name === 'runway') {
    baseState(game, skies, skies.day);
    game.cameraMode = 'chase';
    game.score = 3900;
    game.timeLeft = 94;
    plane.position = { x: 6, y: 74, z: -860 };
    plane.heading = 0.015;
    plane.pitch = -0.055;
    plane.roll = 0.05;
    plane.speed = 47;
    plane.throttle = 0.24;
    plane.fuel = 16;
    game.message = 'FINAL — LAND TO REFUEL';
    gateAhead(game, 2400, 260, 26);
    return;
  }
  if (name === 'sunset') {
    baseState(game, skies, skies.sunset);
    game.cameraMode = 'chase';
    game.level = 4;
    game.score = 6850;
    game.timeLeft = 128;
    plane.position = { x: riverCentreX(3300) + 420, y: 618, z: 3300 };
    plane.heading = -0.38;
    plane.pitch = 0.09;
    plane.roll = -0.46;
    plane.speed = 79;
    plane.throttle = 0.82;
    plane.fuel = 54;
    gateAhead(game, 360, 34, 24);
    game.message = 'DEAD CENTRE +800 · +18s';
    return;
  }
  // Cover: banked chase view, golden gate ahead, river and snow peaks in frame.
  baseState(game, skies, skies.day);
  game.cameraMode = 'chase';
  plane.position = { x: riverCentreX(1650) - 210, y: 306, z: 1650 };
  plane.heading = 0.31;
  plane.pitch = 0.035;
  plane.roll = 0.52;
  plane.speed = 74;
  plane.throttle = 0.72;
  gateAhead(game, 310, 14, 27);
}
