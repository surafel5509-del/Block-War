// BLOCK WAR — synthesized audio (no external files needed)
export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.volume = 0.7;
    this.musicOn = true;
    this.musicTimer = null;
    this._step = 0;
  }
  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    try {
      this.ctx = new (window.AudioContext || window.webkitAudioContext)();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.volume;
      this.master.connect(this.ctx.destination);
    } catch (e) { console.warn('Audio unavailable', e); }
  }
  setVolume(v) { this.volume = v; if (this.master) this.master.gain.value = v; }
  _noise(dur, filterFreq, type = 'lowpass', gain = 0.5, sweepTo = null) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const len = Math.floor(this.ctx.sampleRate * dur);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource(); src.buffer = buf;
    const f = this.ctx.createBiquadFilter(); f.type = type; f.frequency.value = filterFreq;
    if (sweepTo) f.frequency.exponentialRampToValueAtTime(sweepTo, t + dur);
    const g = this.ctx.createGain(); g.gain.value = gain;
    src.connect(f); f.connect(g); g.connect(this.master);
    src.start();
  }
  _tone(freq, dur, type = 'square', gain = 0.3, slideTo = null) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const o = this.ctx.createOscillator(); o.type = type; o.frequency.value = freq;
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g); g.connect(this.master);
    o.start(); o.stop(t + dur);
  }
  shoot(kind = 'rifle') {
    if (!this.ctx) return;
    const map = {
      rifle: [2200, 0.12, 0.5], sniper: [1200, 0.35, 0.8], shotgun: [900, 0.3, 0.9],
      pistol: [2600, 0.09, 0.4], smg: [2800, 0.07, 0.35], lmg: [2000, 0.13, 0.55]
    };
    const [freq, dur, gain] = map[kind] || map.rifle;
    this._noise(dur, freq, 'lowpass', gain, 300);
    this._tone(120, 0.08, 'square', 0.25, 50);
    if (kind === 'sniper' || kind === 'shotgun') this._noise(0.5, 400, 'lowpass', 0.4, 80);
  }
  reload() { this._tone(300, 0.08, 'square', 0.2); setTimeout(() => this._tone(500, 0.08, 'square', 0.25), 350); setTimeout(() => this._tone(700, 0.06, 'square', 0.3), 700); }
  empty() { this._tone(900, 0.05, 'square', 0.2); }
  hit() { this._tone(1400, 0.06, 'sine', 0.35); }
  kill() { this._tone(880, 0.12, 'sine', 0.4); setTimeout(() => this._tone(1320, 0.18, 'sine', 0.4), 100); }
  hurt() { this._tone(180, 0.15, 'sawtooth', 0.3, 90); }
  jump() { this._tone(300, 0.12, 'sine', 0.15, 500); }
  step() { this._noise(0.06, 500, 'lowpass', 0.12); }
  explosion() { this._noise(0.8, 800, 'lowpass', 0.9, 60); this._tone(60, 0.7, 'sine', 0.6, 30); }
  click() { this._tone(800, 0.05, 'sine', 0.2); }
  respawn() { this._tone(523, 0.1, 'sine', 0.3); setTimeout(() => this._tone(784, 0.15, 'sine', 0.3), 90); }
  startMusic() {
    if (!this.ctx || this.musicTimer || !this.musicOn) return;
    const bass = [55, 55, 65.4, 49];
    this.musicTimer = setInterval(() => {
      if (!this.musicOn || !this.ctx) return;
      const f = bass[this._step % bass.length];
      this._tone(f, 0.4, 'triangle', 0.12);
      if (this._step % 2 === 0) this._noise(0.05, 6000, 'highpass', 0.05);
      this._step++;
    }, 500);
  }
  stopMusic() { if (this.musicTimer) { clearInterval(this.musicTimer); this.musicTimer = null; } }
}
