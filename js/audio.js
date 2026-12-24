// Lightweight procedural Web Audio horror ambience (no external files required)
export class HorrorAudio {
  constructor() {
    this.ctx = null;
    this.droneOsc = null;
    this.droneGain = null;
    this.subOsc = null;
    this.muted = false;
    this.started = false;
    this.lastChimeTime = 0;
  }

  init() {
    if (this.started) return;
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();

      // Low subterranean cave drone
      this.droneOsc = this.ctx.createOscillator();
      this.droneOsc.type = "triangle";
      this.droneOsc.frequency.value = 46;

      this.subOsc = this.ctx.createOscillator();
      this.subOsc.type = "sine";
      this.subOsc.frequency.value = 28;

      const filter = this.ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.value = 140;

      this.droneGain = this.ctx.createGain();
      this.droneGain.gain.value = 0.04;

      this.droneOsc.connect(filter);
      this.subOsc.connect(filter);
      filter.connect(this.droneGain);
      this.droneGain.connect(this.ctx.destination);

      this.droneOsc.start();
      this.subOsc.start();
      this.started = true;
    } catch {
      // Ignore audio errors if blocked by browser policy
    }
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.droneGain && this.ctx) {
      this.droneGain.gain.setTargetAtTime(
        this.muted ? 0 : 0.04,
        this.ctx.currentTime,
        0.15
      );
    }
  }

  update(pressureRatio, elapsed) {
    if (!this.started || !this.ctx || !this.droneGain || this.muted) return;
    if (this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }

    // Subtle pitch/volume swell as autoclave pressure rises
    const now = this.ctx.currentTime;
    this.droneOsc.frequency.setTargetAtTime(44 + pressureRatio * 18, now, 0.3);
    this.droneGain.gain.setTargetAtTime(0.032 + pressureRatio * 0.04, now, 0.3);

    // Occasional eerie crystalline harmonic chime
    if (elapsed - this.lastChimeTime > 6.5 && pressureRatio > 0.4) {
      this.lastChimeTime = elapsed;
      this._playCrystalChime(pressureRatio);
    }
  }

  _playCrystalChime(intensity) {
    if (!this.ctx || this.muted) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    const freqs = [523.25, 659.25, 783.99, 987.77];
    osc.type = "sine";
    osc.frequency.value = freqs[Math.floor(Math.random() * freqs.length)];

    const now = this.ctx.currentTime;
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.018 + intensity * 0.012, now + 0.12);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 2.2);

    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 2.3);
  }
}
