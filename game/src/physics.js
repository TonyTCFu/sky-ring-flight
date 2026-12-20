// Flight model for Sky Ring Flight: an arcade-but-honest aeroplane. Throttle, drag and
// gravity trade speed for height; banked turns come from lift; slow flight stalls; the
// ground is unforgiving except for a proper runway landing, which refuels and repairs.

import { forwardVector } from './camera.js';
import { terrainHeight, isOverRunway, WATER_LEVEL } from './terrain.js';

export const PLANE = {
  maxThrustAccel: 16,     // m/s^2 at full throttle, sea level
  dragK: 0.0016,          // quadratic drag coefficient
  gravity: 9.81,
  stallSpeed: 30,         // m/s; below this the nose drops and controls go mushy
  cruiseSpeed: 72,
  maxSpeed: 118,
  fuelBurnPerSecond: 0.55, // percent at full throttle
};

export function createPlaneState() {
  return {
    position: { x: 0, y: 14.5, z: -240 }, // on the runway, facing north
    heading: 0, pitch: 0, roll: 0,
    speed: 0, throttle: 0, verticalSpeed: 0,
    fuel: 100, damage: 0, airborne: false, crashed: false, landed: true,
    stallWarning: false, groundWarning: false,
  };
}

/**
 * Advance the aeroplane one step. controls: { pitchInput, rollInput, throttleInput, brake }
 * each in [-1, 1] (brake boolean). wind: { x, z } m/s gust vector. Returns event flags:
 * { tookOff, landed, crashed, refuelled } for sound and scoring.
 */
export function stepFlight(plane, controls, wind, dt) {
  const events = { tookOff: false, landed: false, crashed: false, refuelled: false };
  if (plane.crashed) return events;

  plane.throttle = clamp(plane.throttle + controls.throttleInput * dt * 0.55, 0, 1);
  const engineOn = plane.fuel > 0;
  if (engineOn) plane.fuel = Math.max(0, plane.fuel - PLANE.fuelBurnPerSecond * (0.25 + plane.throttle) * dt);

  const authority = clamp(plane.speed / 55, 0.25, 1.15); // controls bite harder with speed
  plane.stallWarning = plane.airborne && plane.speed < PLANE.stallSpeed + 6;

  if (plane.airborne) {
    plane.roll += (controls.rollInput * 1.25 - plane.roll * 1.6) * dt * authority * 2.2;
    plane.roll = clamp(plane.roll, -1.25, 1.25);
    // Banked lift turns the nose; rudder-free coordination keeps it simple and readable.
    plane.heading += (PLANE.gravity * Math.tan(plane.roll) / Math.max(plane.speed, 26)) * dt;
    const pitchRate = controls.pitchInput * 0.85 * authority;
    plane.pitch = clamp(plane.pitch + pitchRate * dt, -0.95, 0.8);
    if (plane.speed < PLANE.stallSpeed) {
      plane.pitch -= (PLANE.stallSpeed - plane.speed) * 0.028 * dt * 10; // stall: nose drops
    }
  } else {
    // Ground roll: steer gently, wings level, rotate when fast enough.
    plane.heading += controls.rollInput * 0.22 * dt * clamp(plane.speed / 30, 0, 1);
    plane.roll *= Math.max(0, 1 - dt * 6);
    plane.pitch = controls.pitchInput > 0 && plane.speed > 38
      ? Math.min(plane.pitch + dt * 0.5, 0.32)
      : Math.max(plane.pitch - dt * 0.8, 0);
  }

  // Speed: thrust minus drag minus the gravity component along the flight path.
  const thrust = engineOn ? plane.throttle * PLANE.maxThrustAccel : 0;
  const drag = PLANE.dragK * plane.speed * plane.speed * (1 + Math.abs(plane.roll) * 0.35);
  const gravityAlongPath = PLANE.gravity * Math.sin(plane.pitch);
  plane.speed += (thrust - drag - gravityAlongPath) * dt;
  if (!plane.airborne) {
    plane.speed -= plane.speed * 0.06 * dt;                    // rolling resistance
    if (controls.brake) plane.speed -= 14 * dt;
  }
  plane.speed = clamp(plane.speed, 0, PLANE.maxSpeed + 30);

  const dir = forwardVector(plane.heading, plane.airborne ? plane.pitch : 0);
  const vx = dir.x * plane.speed + wind.x;
  const vz = dir.z * plane.speed + wind.z;
  const vy = plane.airborne ? dir.y * plane.speed : 0;
  plane.verticalSpeed = vy;
  plane.position.x += vx * dt;
  plane.position.z += vz * dt;
  plane.position.y += vy * dt;

  const ground = Math.max(terrainHeight(plane.position.x, plane.position.z), WATER_LEVEL);
  const gearHeight = 2.2;
  if (!plane.airborne) {
    plane.position.y = ground + gearHeight;
    if (plane.speed > 42 && plane.pitch > 0.1) {
      plane.airborne = true;
      plane.landed = false;
      events.tookOff = true;
    }
  } else if (plane.position.y <= ground + gearHeight) {
    plane.position.y = ground + gearHeight;
    const aligned = Math.abs(angleWrap(plane.heading)) < 0.32 || Math.abs(angleWrap(plane.heading - Math.PI)) < 0.32;
    const gentle = vy > -7.5 && Math.abs(plane.roll) < 0.42 && plane.pitch > -0.22;
    if (isOverRunway(plane.position.x, plane.position.z) && aligned && gentle && plane.speed < 78) {
      plane.airborne = false;
      plane.landed = true;
      plane.pitch = 0;
      plane.roll = 0;
      events.landed = true;
      if (plane.fuel < 100 || plane.damage > 0) events.refuelled = true;
      plane.fuel = 100;
      plane.damage = Math.max(0, plane.damage - 45);
    } else if (gentle && plane.speed < 52 && ground > WATER_LEVEL + 1) {
      // A rough field landing: survivable, costly, and you can take off again.
      plane.airborne = false;
      plane.landed = true;
      plane.pitch = 0;
      plane.roll = 0;
      plane.damage += 30;
      events.landed = true;
      if (plane.damage >= 100) { plane.crashed = true; events.crashed = true; }
    } else {
      plane.crashed = true;
      plane.speed = 0;
      events.crashed = true;
    }
  }
  plane.groundWarning = plane.airborne && plane.position.y - ground < 55 && vy < -4;
  return events;
}

/** Altitude above the terrain directly below, in metres. */
export function heightAboveGround(plane) {
  return plane.position.y - Math.max(terrainHeight(plane.position.x, plane.position.z), WATER_LEVEL);
}

export function angleWrap(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

export function clamp(v, lo, hi) { return Math.min(hi, Math.max(lo, v)); }
