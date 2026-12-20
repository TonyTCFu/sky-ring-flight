// Camera basis and perspective projection for Sky Ring Flight.
// World axes: x east, y up, z north. Heading 0 faces north (+z), angles in radians.

export function forwardVector(heading, pitch) {
  const cp = Math.cos(pitch);
  return { x: Math.sin(heading) * cp, y: Math.sin(pitch), z: Math.cos(heading) * cp };
}

export function rightVector(heading, pitch, roll) {
  // Right wing direction: heading/pitch basis rotated by roll around the forward axis.
  const f = forwardVector(heading, pitch);
  const flatRight = { x: Math.cos(heading), y: 0, z: -Math.sin(heading) };
  const flatUp = cross(f, flatRight);
  return add(scale(flatRight, Math.cos(roll)), scale(flatUp, -Math.sin(roll)));
}

export function upVector(heading, pitch, roll) {
  const f = forwardVector(heading, pitch);
  const r = rightVector(heading, pitch, roll);
  return cross(f, r);
}

export function cross(a, b) {
  return { x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x };
}

export function add(a, b) { return { x: a.x + b.x, y: a.y + b.y, z: a.z + b.z }; }
export function scale(a, s) { return { x: a.x * s, y: a.y * s, z: a.z * s }; }
export function dot(a, b) { return a.x * b.x + a.y * b.y + a.z * b.z; }
export function length(a) { return Math.hypot(a.x, a.y, a.z); }
export function normalize(a) { const l = length(a) || 1; return scale(a, 1 / l); }

/**
 * A pinhole camera: position plus orthonormal right/up/forward basis and focal length in pixels.
 * project() returns screen x/y and depth (metres in front), or null when behind the near plane.
 */
export class Camera {
  constructor(width, height) {
    this.width = width;
    this.height = height;
    this.focal = height * 1.05;
    this.position = { x: 0, y: 0, z: 0 };
    this.right = { x: 1, y: 0, z: 0 };
    this.up = { x: 0, y: 1, z: 0 };
    this.forward = { x: 0, y: 0, z: 1 };
  }

  lookFrom(position, heading, pitch, roll) {
    this.position = position;
    this.forward = forwardVector(heading, pitch);
    this.right = rightVector(heading, pitch, roll);
    this.up = upVector(heading, pitch, roll);
  }

  /** Camera-space coordinates of a world point: x right, y up, z depth ahead. */
  toCameraSpace(point) {
    const d = { x: point.x - this.position.x, y: point.y - this.position.y, z: point.z - this.position.z };
    return { x: dot(d, this.right), y: dot(d, this.up), z: dot(d, this.forward) };
  }

  project(point) {
    const c = this.toCameraSpace(point);
    if (c.z < 1.2) return null;
    return {
      x: this.width / 2 + (c.x / c.z) * this.focal,
      y: this.height / 2 - (c.y / c.z) * this.focal,
      depth: c.z,
    };
  }

  /** Project a direction (for the sun and sky markers); null when it points behind. */
  projectDirection(direction) {
    const z = dot(direction, this.forward);
    if (z < 0.05) return null;
    return {
      x: this.width / 2 + (dot(direction, this.right) / z) * this.focal,
      y: this.height / 2 - (dot(direction, this.up) / z) * this.focal,
    };
  }
}
