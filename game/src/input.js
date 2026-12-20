// Keyboard and mouse controls. Arrows / WASD fly, Shift and Ctrl (or R/F) work the
// throttle, mouse position steers when held, Space brakes on the ground.

export class Input {
  constructor(canvas) {
    this.keys = new Set();
    this.mouseSteer = false;
    this.mouseX = 0;
    this.mouseY = 0;
    this.pressed = new Set(); // one-shot keys consumed by the game each frame
    window.addEventListener('keydown', (event) => {
      const key = event.key.toLowerCase();
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(key)) event.preventDefault();
      if (!event.repeat) this.pressed.add(key);
      this.keys.add(key);
    });
    window.addEventListener('keyup', (event) => this.keys.delete(event.key.toLowerCase()));
    window.addEventListener('blur', () => this.keys.clear());
    canvas.addEventListener('pointerdown', (event) => {
      this.mouseSteer = true;
      this.mouseX = event.clientX;
      this.mouseY = event.clientY;
      this.pressed.add('pointer');
    });
    window.addEventListener('pointermove', (event) => {
      this.mouseX = event.clientX;
      this.mouseY = event.clientY;
    });
    window.addEventListener('pointerup', () => { this.mouseSteer = false; });
  }

  /** True once per physical press of `key`. */
  consumePress(key) {
    if (!this.pressed.has(key)) return false;
    this.pressed.delete(key);
    return true;
  }

  clearPresses() { this.pressed.clear(); }

  /**
   * Current flight controls: pitchInput +1 nose up, rollInput +1 bank right,
   * throttleInput +1 open throttle, brake boolean.
   */
  flightControls(width, height) {
    const k = this.keys;
    let pitch = (k.has('arrowup') || k.has('w') ? 1 : 0) - (k.has('arrowdown') || k.has('s') ? 1 : 0);
    let roll = (k.has('arrowright') || k.has('d') ? 1 : 0) - (k.has('arrowleft') || k.has('a') ? 1 : 0);
    if (this.mouseSteer) {
      roll += clampUnit((this.mouseX / width - 0.5) * 2.6);
      pitch += clampUnit((0.5 - this.mouseY / height) * 2.6);
    }
    const throttle = (k.has('shift') || k.has('r') || k.has('=') ? 1 : 0)
      - (k.has('control') || k.has('f') || k.has('-') ? 1 : 0);
    return {
      pitchInput: clampUnit(pitch),
      rollInput: clampUnit(roll),
      throttleInput: throttle,
      brake: k.has(' '),
    };
  }
}

function clampUnit(v) { return Math.min(1, Math.max(-1, v)); }
