/**
 * audio.js - Procedural demo synth, optional microphone input, and
 * per-frame audio feature extraction for Spatial Prism Stage.
 * Copyright (c) 2026 G&R Mad Lab 42 LLC - MIT License
 *
 * Everything here is synthesised in JavaScript with the Web Audio API.
 * No audio files are loaded. The microphone is only requested when the
 * user presses "Mic Input", and the stream never leaves the device.
 */

const BPM = 116;
const BEAT = 60 / BPM; // seconds per beat
const STEP = BEAT / 4; // sixteenth note

// Chord progression (frequencies in Hz): Am9 - Fmaj7 - Cmaj7 - G6.
const CHORDS = [
  { pad: [220.0, 261.63, 329.63, 493.88], bass: 55.0, arp: [440.0, 523.25, 659.25, 987.77] },
  { pad: [174.61, 220.0, 261.63, 329.63], bass: 43.65, arp: [349.23, 440.0, 523.25, 659.25] },
  { pad: [196.0, 261.63, 329.63, 493.88], bass: 65.41, arp: [392.0, 523.25, 659.25, 783.99] },
  { pad: [196.0, 246.94, 293.66, 329.63], bass: 49.0, arp: [392.0, 493.88, 587.33, 659.25] },
];
const ARP_PATTERN = [0, 2, 1, 3, 2, 0, 3, 1];

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.analyser = null;
    this.freqData = null;
    this.master = null;
    this.mode = "idle"; // 'idle' | 'demo' | 'mic'
    this.micStream = null;
    this.micSource = null;
    this.demoRunning = false;
    this.schedulerTimer = null;
    this.nextStepTime = 0;
    this.stepIndex = 0;
    this.demoVoices = [];

    this.features = { bass: 0, mid: 0, high: 0, energy: 0, beatPulse: 0, idle: true };
    this.peaks = { bass: 0.25, mid: 0.2, high: 0.12 };
    this.prevBass = 0;
    this.pulse = 0;
    this.lastOnset = -1;
    this.clock = 0;
    this.idleTime = 0;
  }

  /** Lazily create the AudioContext (must follow a user gesture on most browsers). */
  async _ensureContext() {
    if (!this.ctx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) throw new Error("Web Audio API not supported");
      this.ctx = new Ctx();
      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 1024;
      this.analyser.smoothingTimeConstant = 0.72;
      this.freqData = new Uint8Array(this.analyser.frequencyBinCount);
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.0;
      this.master.connect(this.analyser);
      this.analyser.connect(this.ctx.destination);
    }
    if (this.ctx.state === "suspended") {
      try { await this.ctx.resume(); } catch (_) { /* ignore */ }
    }
  }

  // ---------------------------------------------------------------- demo synth

  /** Start the procedural demo music. Returns true on success. */
  async startDemo() {
    await this.stopMic();
    await this._ensureContext();
    if (this.demoRunning) return true;

    this.demoRunning = true;
    this.mode = "demo";
    const now = this.ctx.currentTime;
    this.master.gain.cancelScheduledValues(now);
    this.master.gain.setTargetAtTime(0.55, now, 0.6);

    this._startPadBus();
    this.stepIndex = 0;
    this.nextStepTime = now + 0.08;
    this.schedulerTimer = setInterval(() => this._schedule(), 25);
    this._schedule();
    return true;
  }

  stopDemo() {
    if (!this.demoRunning) return;
    this.demoRunning = false;
    clearInterval(this.schedulerTimer);
    this.schedulerTimer = null;
    const now = this.ctx.currentTime;
    this.master.gain.cancelScheduledValues(now);
    this.master.gain.setTargetAtTime(0.0, now, 0.25);
    for (const v of this.demoVoices) {
      try { v.stop(now + 1.2); } catch (_) { /* already stopped */ }
    }
    this.demoVoices = [];
    if (this.mode === "demo") this.mode = "idle";
  }

  /** Sustained, softly detuned pad through a slowly breathing low-pass filter. */
  _startPadBus() {
    const ctx = this.ctx;
    this.padFilter = ctx.createBiquadFilter();
    this.padFilter.type = "lowpass";
    this.padFilter.frequency.value = 900;
    this.padFilter.Q.value = 0.7;

    this.padGain = ctx.createGain();
    this.padGain.gain.value = 0.16;
    this.padFilter.connect(this.padGain);
    this.padGain.connect(this.master);

    // Gentle filter sweep (about one cycle every 14 s).
    this.padLfo = ctx.createOscillator();
    this.padLfo.frequency.value = 0.07;
    this.padLfoGain = ctx.createGain();
    this.padLfoGain.gain.value = 380;
    this.padLfo.connect(this.padLfoGain);
    this.padLfoGain.connect(this.padFilter.frequency);
    this.padLfo.start();
    this.demoVoices.push(this.padLfo);
  }

  _schedule() {
    if (!this.demoRunning) return;
    const lookahead = 0.15;
    while (this.nextStepTime < this.ctx.currentTime + lookahead) {
      this._playStep(this.stepIndex, this.nextStepTime);
      this.nextStepTime += STEP;
      this.stepIndex++;
    }
  }

  _playStep(step, t) {
    const stepsPerBar = 16;
    const barsPerChord = 2;
    const bar = Math.floor(step / stepsPerBar);
    const chord = CHORDS[Math.floor(bar / barsPerChord) % CHORDS.length];
    const inBar = step % stepsPerBar;

    // New chord: swell the pad in.
    if (step % (stepsPerBar * barsPerChord) === 0) {
      this._playPadChord(chord, t, stepsPerBar * barsPerChord * STEP);
    }

    // Soft sub-bass pulse on every beat, a little stronger on beat 1.
    if (inBar % 4 === 0) {
      this._playSub(chord.bass, t, inBar === 0 ? 0.5 : 0.38);
    }
    // Gentle off-beat bass "and" on beats 2 and 4.
    if (inBar === 6 || inBar === 14) {
      this._playSub(chord.bass * 2, t, 0.16);
    }

    // Filtered arpeggio on eighth notes.
    if (step % 2 === 0) {
      const n = ARP_PATTERN[(step / 2) % ARP_PATTERN.length];
      this._playArp(chord.arp[n], t);
    }

    // Occasional high shimmer.
    if (inBar === 10 && bar % 2 === 1) {
      this._playShimmer(chord.arp[3] * 2, t);
    }
  }

  _playPadChord(chord, t, dur) {
    const ctx = this.ctx;
    const attack = 1.4;
    const release = 1.8;
    for (const f of chord.pad) {
      for (const detune of [-7, 6]) {
        const osc = ctx.createOscillator();
        osc.type = detune < 0 ? "sawtooth" : "triangle";
        osc.frequency.value = f;
        osc.detune.value = detune;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(detune < 0 ? 0.035 : 0.06, t + attack);
        g.gain.setValueAtTime(detune < 0 ? 0.035 : 0.06, t + dur);
        g.gain.exponentialRampToValueAtTime(0.0001, t + dur + release);
        osc.connect(g);
        g.connect(this.padFilter);
        osc.start(t);
        osc.stop(t + dur + release + 0.05);
      }
    }
  }

  _playSub(freq, t, level) {
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    osc.type = "sine";
    osc.frequency.setValueAtTime(freq * 1.5, t);
    osc.frequency.exponentialRampToValueAtTime(freq, t + 0.06);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(level, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + BEAT * 0.9);
    osc.connect(g);
    g.connect(this.master);
    osc.start(t);
    osc.stop(t + BEAT);
  }

  _playArp(freq, t) {
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    osc.type = "triangle";
    osc.frequency.value = freq;
    const filt = ctx.createBiquadFilter();
    filt.type = "lowpass";
    filt.frequency.setValueAtTime(2600, t);
    filt.frequency.exponentialRampToValueAtTime(700, t + 0.35);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.07, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.42);
    osc.connect(filt);
    filt.connect(g);
    g.connect(this.master);
    osc.start(t);
    osc.stop(t + 0.45);
  }

  _playShimmer(freq, t) {
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    osc.type = "sine";
    osc.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.025, t + 0.3);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 1.8);
    osc.connect(g);
    g.connect(this.master);
    osc.start(t);
    osc.stop(t + 1.9);
  }

  // ---------------------------------------------------------------- microphone

  /**
   * Start microphone input. Resolves to { ok, reason }.
   * The mic is analysed only; it is not played back through the speakers.
   */
  async startMic() {
    this.stopDemo();
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      return { ok: false, reason: "Microphone not available in this browser" };
    }
    try {
      await this._ensureContext();
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: true },
      });
      this.micStream = stream;
      this.micSource = this.ctx.createMediaStreamSource(stream);
      this.micSource.connect(this.analyser); // analysis only, no output
      this.mode = "mic";
      return { ok: true };
    } catch (err) {
      this.mode = "idle";
      const name = err && err.name ? err.name : "Error";
      const reason =
        name === "NotAllowedError" ? "Microphone permission denied" :
        name === "NotFoundError" ? "No microphone found" :
        "Microphone unavailable (" + name + ")";
      return { ok: false, reason };
    }
  }

  async stopMic() {
    if (this.micSource) {
      try { this.micSource.disconnect(); } catch (_) { /* ignore */ }
      this.micSource = null;
    }
    if (this.micStream) {
      for (const track of this.micStream.getTracks()) track.stop();
      this.micStream = null;
    }
    if (this.mode === "mic") this.mode = "idle";
  }

  // ---------------------------------------------------------------- analysis

  _bandAverage(fromHz, toHz) {
    const binHz = this.ctx.sampleRate / this.analyser.fftSize;
    const a = Math.max(0, Math.floor(fromHz / binHz));
    const b = Math.min(this.freqData.length - 1, Math.ceil(toHz / binHz));
    let sum = 0;
    for (let i = a; i <= b; i++) sum += this.freqData[i];
    return sum / Math.max(1, b - a + 1) / 255;
  }

  _autoGain(key, value) {
    // Slowly-decaying peak follower keeps levels normalised across sources.
    this.peaks[key] = Math.max(value, this.peaks[key] * 0.999, 0.05);
    return clamp01(value / this.peaks[key]);
  }

  /**
   * Compute features for this frame.
   * @param {number} dt seconds since last frame
   */
  getFeatures(dt) {
    dt = Math.min(Math.max(dt || 1 / 60, 0.001), 0.1);
    this.clock += dt;
    const f = this.features;

    const live = this.analyser && (this.mode === "demo" || this.mode === "mic");
    if (live) {
      this.analyser.getByteFrequencyData(this.freqData);
      const bass = this._autoGain("bass", this._bandAverage(30, 160));
      const mid = this._autoGain("mid", this._bandAverage(160, 2000));
      const high = this._autoGain("high", this._bandAverage(2000, 9000));
      const energy = clamp01(0.5 * bass + 0.35 * mid + 0.15 * high);

      // Onset detection on bass rise -> beat pulse.
      const rise = bass - this.prevBass;
      this.prevBass = bass;
      if (rise > 0.08 && bass > 0.35 && this.clock - this.lastOnset > 0.24) {
        this.pulse = 1;
        this.lastOnset = this.clock;
      }
      this.pulse *= Math.exp(-dt * 3.2);

      // If the signal is essentially silent, blend toward idle breathing.
      const silent = energy < 0.03;
      if (!silent) {
        f.bass = bass; f.mid = mid; f.high = high; f.energy = energy;
        f.beatPulse = this.pulse;
        f.idle = false;
        return f;
      }
    }

    // Idle breathing: alive from the very first frame, ~0.2 Hz calm breath.
    this.idleTime += dt;
    const t = this.idleTime;
    const breath = 0.5 + 0.5 * Math.sin(t * Math.PI * 2 * 0.2);
    const breath2 = 0.5 + 0.5 * Math.sin(t * Math.PI * 2 * 0.13 + 1.3);
    f.bass = 0.22 + 0.2 * breath;
    f.mid = 0.2 + 0.15 * breath2;
    f.high = 0.15 + 0.12 * (0.5 + 0.5 * Math.sin(t * Math.PI * 2 * 0.31 + 0.4));
    f.energy = 0.2 + 0.16 * breath;
    f.beatPulse = 0.1 + 0.12 * breath;
    f.idle = true;
    return f;
  }
}
