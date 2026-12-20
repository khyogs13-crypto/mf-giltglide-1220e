// Tiny synthesized sound: engine hum, ring chimes, parcel thud, thunder.
// No audio files, nothing fetched; starts only after a user gesture.
export class FlightAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.engine = null;
    this.engineGain = null;
  }

  ensureStarted() {
    if (this.ctx || typeof AudioContext === 'undefined') return;
    try {
      this.ctx = new AudioContext();
      this.engine = this.ctx.createOscillator();
      this.engine.type = 'sawtooth';
      this.engine.frequency.value = 62;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 320;
      this.engineGain = this.ctx.createGain();
      this.engineGain.gain.value = 0;
      this.engine.connect(filter).connect(this.engineGain).connect(this.ctx.destination);
      this.engine.start();
    } catch { this.ctx = null; }
  }

  setEngine(throttle, speed) {
    if (!this.ctx || !this.engine) return;
    const t = this.ctx.currentTime;
    this.engine.frequency.setTargetAtTime(52 + throttle * 46 + speed * 0.22, t, 0.12);
    this.engineGain.gain.setTargetAtTime(this.muted ? 0 : 0.018 + throttle * 0.03, t, 0.15);
  }

  tone(freq, dur, type = 'sine', gain = 0.08, slideTo = null) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g).connect(this.ctx.destination);
    osc.start(t); osc.stop(t + dur + 0.02);
  }

  ring(gilt) {
    const base = gilt ? 880 : 587;
    const jitter = 1 + (Math.random() - 0.5) * 0.04;
    this.tone(base * jitter, 0.22, 'sine', 0.09);
    this.tone(base * 1.5 * jitter, 0.3, 'sine', 0.06);
    if (gilt) this.tone(base * 2, 0.42, 'triangle', 0.07);
  }

  drop() { this.tone(420, 0.28, 'sine', 0.05, 140); }
  thud(good) { this.tone(good ? 180 : 90, 0.24, 'triangle', 0.11, 55); }
  thunder() { this.tone(58, 0.7, 'sawtooth', 0.1, 34); }
  alarm() { this.tone(1175, 0.12, 'square', 0.035); }
  fanfare() { [523, 659, 784, 1047].forEach((f, i) =>
    setTimeout(() => this.tone(f, 0.34, 'triangle', 0.08), i * 110)); }

  toggleMute() {
    this.muted = !this.muted;
    if (this.engineGain) this.engineGain.gain.value = this.muted ? 0 : 0.03;
    return this.muted;
  }
}
