// Procedural WebAudio: piston engine whose pitch follows the throttle, slipstream wind,
// gate chimes, touchdown thump and a stall warner. No audio files, nothing to download.

export class FlightAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
  }

  /** Must be called from a user gesture before any sound can play. */
  unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    const ctx = this.ctx;
    this.master = ctx.createGain();
    this.master.gain.value = 0.5;
    this.master.connect(ctx.destination);
    // Engine: two detuned saws through a lowpass, plus a sub oscillator for the putter.
    this.engineGain = ctx.createGain();
    this.engineGain.gain.value = 0;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 720;
    this.engineOscA = ctx.createOscillator();
    this.engineOscA.type = 'sawtooth';
    this.engineOscB = ctx.createOscillator();
    this.engineOscB.type = 'square';
    this.engineOscA.connect(filter);
    this.engineOscB.connect(filter);
    filter.connect(this.engineGain);
    this.engineGain.connect(this.master);
    this.engineOscA.start();
    this.engineOscB.start();
    // Wind: filtered noise, gain follows airspeed.
    const noiseBuffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    this.windSource = ctx.createBufferSource();
    this.windSource.buffer = noiseBuffer;
    this.windSource.loop = true;
    const windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 900;
    windFilter.Q.value = 0.6;
    this.windGain = ctx.createGain();
    this.windGain.gain.value = 0;
    this.windSource.connect(windFilter);
    windFilter.connect(this.windGain);
    this.windGain.connect(this.master);
    this.windSource.start();
    this.stallTimer = 0;
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.master) this.master.gain.value = muted ? 0 : 0.5;
  }

  /** Per-frame engine and wind update from throttle (0..1) and airspeed (m/s). */
  updateEngine(throttle, speed, engineOn, dt) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const rpm = engineOn ? 52 + throttle * 118 + speed * 0.12 : 0;
    this.engineOscA.frequency.setTargetAtTime(rpm, t, 0.08);
    this.engineOscB.frequency.setTargetAtTime(rpm * 0.5 + 1.5, t, 0.08);
    this.engineGain.gain.setTargetAtTime(engineOn ? 0.05 + throttle * 0.13 : 0, t, 0.1);
    this.windGain.gain.setTargetAtTime(Math.min(speed / 130, 1) * 0.16, t, 0.15);
    this.stallTimer -= dt;
  }

  gateChime(centreBonus) {
    if (!this.ctx) return;
    const notes = centreBonus ? [880, 1174.66, 1567.98] : [880, 1174.66];
    notes.forEach((freq, i) => this.tone(freq, i * 0.09, 0.34, 0.16, 'sine'));
  }

  touchdown() { this.thump(90, 0.25, 0.5); }
  crash() { this.thump(48, 0.9, 0.9); this.noiseBurst(0.7, 0.5); }
  refuelJingle() { [523.25, 659.25, 783.99].forEach((f, i) => this.tone(f, i * 0.11, 0.3, 0.13, 'triangle')); }
  courseFanfare() { [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => this.tone(f, i * 0.14, 0.5, 0.16, 'triangle')); }

  stallWarner() {
    if (!this.ctx || this.stallTimer > 0) return;
    this.stallTimer = 0.55;
    this.tone(1560, 0, 0.16, 0.07, 'square');
  }

  tone(freq, delay, seconds, gain, type) {
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    const start = ctx.currentTime + delay;
    osc.type = type;
    osc.frequency.value = freq;
    env.gain.setValueAtTime(0, start);
    env.gain.linearRampToValueAtTime(gain, start + 0.015);
    env.gain.exponentialRampToValueAtTime(0.0001, start + seconds);
    osc.connect(env);
    env.connect(this.master);
    osc.start(start);
    osc.stop(start + seconds + 0.05);
  }

  thump(freq, seconds, gain) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(Math.max(freq * 0.4, 20), ctx.currentTime + seconds);
    env.gain.setValueAtTime(gain, ctx.currentTime);
    env.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + seconds);
    osc.connect(env);
    env.connect(this.master);
    osc.start();
    osc.stop(ctx.currentTime + seconds + 0.05);
  }

  noiseBurst(seconds, gain) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const buffer = ctx.createBuffer(1, ctx.sampleRate * seconds, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 480;
    const env = ctx.createGain();
    env.gain.value = gain;
    source.connect(filter);
    filter.connect(env);
    env.connect(this.master);
    source.start();
  }
}
