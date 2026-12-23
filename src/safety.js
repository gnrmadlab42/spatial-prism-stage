/**
 * safety.js - Photosensitivity safety limiter for Spatial Prism Stage
 * Copyright (c) 2026 G&R Mad Lab 42 LLC - MIT License
 *
 * Principles this module follows (high level, not a certification):
 *
 * - WCAG 2.2 Success Criterion 2.3.1 "Three Flashes or Below Threshold":
 *   web content should not flash more than three times in any one-second
 *   period, unless the flashing is below the general flash and red flash
 *   thresholds. A "flash" is a pair of opposing changes in relative
 *   luminance, so 3 flashes equal 6 transitions. The general flash
 *   threshold is crossed when a pair of opposing changes has a relative
 *   luminance difference of 10% or more of the maximum (0.10 in 0..1
 *   relative luminance) and the darker image is below 0.80. A saturated
 *   red flash is a pair of opposing transitions involving a saturated red.
 *
 * - ITU-R BT.1702 ("Guidance for the reduction of photosensitive epileptic
 *   seizures caused by television") gives broadcasters similar advice:
 *   avoid rapid sequences of flashing or fast-changing images, keep the
 *   flashing area small, and treat saturated red with extra care.
 *
 * - W3C "epilepsy and seizures" guidance notes that saturated red flashing
 *   is especially provocative, and that regular patterns can also be a risk.
 *
 * How the limiter works, in order:
 *   1. Low-pass: every reactive input (bass, mid, high, energy, beat pulse)
 *      passes through a two-stage low-pass filter, which attenuates fast
 *      flicker before anything else happens.
 *   2. Smooth swell: an asymmetric slew-rate limiter with separate rise and
 *      fall speeds turns hard on/off cuts into gentle swells and fades.
 *   3. Modulation damping: the depth of the music-driven swing around its
 *      slow baseline is reduced when the flash-rate ceiling is reached.
 *   4. Output slew guard: the final output can never change faster than
 *      0.6 per second. A swing of 0.10 then takes at least 1/6 s, so a full
 *      flash (two opposing 0.10 swings) takes at least 1/3 s: at most
 *      3 flashes per second, whatever the input does.
 *   5. Flash-rate ceiling: significant transitions (swings of at least 0.10)
 *      of the final output signal are counted in a sliding 1-second window.
 *      At 6 transitions (3 flashes) per second, modulation is damped and
 *      held down for a short time.
 *   6. Red damping: the red channel of reactive colours may only move at a
 *      limited speed, and saturated red is capped in brightness and softened,
 *      so the scene cannot produce harsh saturated red flashes.
 *
 * The limiter is ON by default ("No-Strobe" / "Calm / Safe Limiter").
 */

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);

/** Relative luminance (sRGB, linearised) as used by WCAG. Input channels 0..1. */
export function relativeLuminance(r, g, b) {
  const lin = (c) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
  return 0.2126 * lin(clamp01(r)) + 0.7152 * lin(clamp01(g)) + 0.0722 * lin(clamp01(b));
}

/**
 * Counts significant transitions of a signal in a sliding time window.
 * A transition is a swing of at least `threshold` away from the last
 * turning point. Swings smaller than the threshold (gentle swells) are not
 * counted, matching the WCAG general-flash threshold idea.
 */
class TransitionCounter {
  constructor(threshold = 0.1, windowSec = 1.0) {
    this.threshold = threshold;
    this.windowSec = windowSec;
    this.events = [];
    this.dir = 0; // +1 rising, -1 falling, 0 unknown
    this.extreme = null;
    this.time = 0;
  }

  push(value) {
    if (this.extreme === null) {
      this.extreme = value;
      return;
    }
    const diff = value - this.extreme;
    if (this.dir === 0) {
      if (Math.abs(diff) >= this.threshold) {
        this.dir = diff > 0 ? 1 : -1;
        this.extreme = value;
      }
      return;
    }
    if ((this.dir > 0 && diff > 0) || (this.dir < 0 && diff < 0)) {
      this.extreme = value; // still moving the same way
      return;
    }
    if (Math.abs(diff) >= this.threshold) {
      this.events.push(this.time); // reversal: one transition completed
      this.dir = -this.dir;
      this.extreme = value;
    }
  }

  advance(dt) {
    this.time += dt;
    const cutoff = this.time - this.windowSec;
    while (this.events.length && this.events[0] < cutoff) this.events.shift();
  }

  count() {
    return this.events.length;
  }
}

/** One slew-limited channel: value moves toward target no faster than the limits. */
class SlewChannel {
  constructor(rise, fall, initial = 0) {
    this.rise = rise; // max increase per second
    this.fall = fall; // max decrease per second
    this.value = initial;
  }

  step(target, dt) {
    target = clamp01(target);
    const delta = target - this.value;
    const maxUp = this.rise * dt;
    const maxDown = this.fall * dt;
    if (delta > maxUp) this.value += maxUp;
    else if (delta < -maxDown) this.value -= maxDown;
    else this.value = target;
    return this.value;
  }
}

const KEYS = ["bass", "mid", "high", "energy", "beatPulse"];
const zeros = () => ({ bass: 0, mid: 0, high: 0, energy: 0, beatPulse: 0 });

export class SafetyLimiter {
  /**
   * @param {object} [opts]
   * @param {number} [opts.maxFlashesPerSecond=3] ceiling on flash pairs per second
   *        (a flash = a pair of opposing significant luminance changes).
   * @param {number} [opts.riseRate] max rise per second for band values.
   * @param {number} [opts.fallRate] max fall per second for band values.
   * @param {number} [opts.outputRate=0.6] hard max change per second of final outputs.
   * @param {number} [opts.lowpassHz] low-pass cutoff for inputs.
   */
  constructor(opts = {}) {
    this.enabled = true; // No-Strobe / Calm limiter: always ON by default
    this.maxFlashesPerSecond = Math.min(3.0, opts.maxFlashesPerSecond ?? 3.0);
    this.maxTransitionsPerSecond = this.maxFlashesPerSecond * 2; // 3 flashes = 6 transitions
    this.riseRate = opts.riseRate ?? 3.0;
    this.fallRate = opts.fallRate ?? 1.8;
    this.outputRate = opts.outputRate ?? 0.6;
    this.lowpassHz = opts.lowpassHz ?? 3.2;

    this.channels = {
      bass: new SlewChannel(this.riseRate, this.fallRate),
      mid: new SlewChannel(this.riseRate, this.fallRate),
      high: new SlewChannel(this.riseRate * 0.8, this.fallRate * 0.8),
      energy: new SlewChannel(this.riseRate * 0.7, this.fallRate * 0.7),
      beatPulse: new SlewChannel(4.0, 2.0),
    };
    this.outSlew = {};
    for (const k of KEYS) this.outSlew[k] = new SlewChannel(this.outputRate, this.outputRate);
    this.lp1 = zeros();
    this.lp2 = zeros();
    this.seeded = false;
    this.elapsed = 0;
    this.fadeInSec = opts.fadeInSec ?? 1.5;

    this.transitions = new TransitionCounter(opts.transitionThreshold ?? 0.1, 1.0);
    this.modulationDepth = 1; // 1 = full, lower = damped
    this.holdTime = 0;
    this.baseline = 0.25;
    this.limitedFrames = 0;
    this.peakTransitions = 0;

    this.red = new SlewChannel(0.6, 0.45, 0); // red channel guard
    this.redInit = false;
    this.luminance = new SlewChannel(0.9, 0.6, 0.1); // optional screen luminance guard
  }

  /**
   * Smooth and limit the per-frame audio features.
   * @param {{bass:number, mid:number, high:number, energy:number, beatPulse:number}} features
   * @param {number} dt seconds since last frame
   * @returns {{bass:number, mid:number, high:number, energy:number, beatPulse:number, depth:number}}
   */
  update(features, dt) {
    dt = Math.min(Math.max(dt, 1 / 240), 0.1);
    this.elapsed += dt;

    // Start from the first input instead of zero, so there is no startup ramp.
    if (!this.seeded) {
      for (const k of KEYS) {
        const x = clamp01(features[k] ?? 0);
        this.lp1[k] = x;
        this.lp2[k] = x;
        this.channels[k].value = x;
        this.outSlew[k].value = x;
      }
      this.baseline = 0.5 * this.lp2.energy + 0.3 * this.lp2.bass + 0.2 * this.lp2.beatPulse;
      this.seeded = true;
    }

    // 1) Two-stage low-pass on the inputs.
    const a = 1 - Math.exp(-dt * 2 * Math.PI * this.lowpassHz);
    const lp = {};
    for (const k of KEYS) {
      const x = clamp01(features[k] ?? 0);
      this.lp1[k] += (x - this.lp1[k]) * a;
      this.lp2[k] += (this.lp1[k] - this.lp2[k]) * a;
      lp[k] = this.lp2[k];
    }

    // 2) Smooth swell on every channel.
    const slewed = {};
    for (const k of KEYS) slewed[k] = this.channels[k].step(lp[k], dt);

    // 3) Modulation damping around a slow baseline.
    // Gentle fade-in of modulation over the first moments (calm start).
    const fade = Math.min(1, this.elapsed / this.fadeInSec);
    const depth = this.modulationDepth * fade * fade * (3 - 2 * fade);
    const damp = (v) => clamp01(this.baseline + (v - this.baseline) * depth);

    // 4) Output slew guard on the final values.
    const res = {};
    for (const k of KEYS) res[k] = this.outSlew[k].step(damp(slewed[k]), dt);

    // 5) Flash-rate ceiling measured on the final output signal.
    const rawSignal = 0.5 * slewed.energy + 0.3 * slewed.bass + 0.2 * slewed.beatPulse;
    const shownSignal = 0.5 * res.energy + 0.3 * res.bass + 0.2 * res.beatPulse;
    this.transitions.advance(dt);
    this.transitions.push(shownSignal);
    const count = this.transitions.count();
    this.peakTransitions = Math.max(this.peakTransitions, count);

    if (count >= this.maxTransitionsPerSecond) {
      // At 3 flash pairs per second: damp quickly and hold for a short time.
      this.modulationDepth = Math.max(0.1, this.modulationDepth - dt * 4.0);
      this.holdTime = 1.5;
      this.limitedFrames++;
    } else if (this.holdTime > 0) {
      this.holdTime -= dt;
    } else {
      // Calm for a while: slowly restore full depth.
      this.modulationDepth = Math.min(1, this.modulationDepth + dt * 0.1);
    }

    // Slow baseline follows the music so damping shrinks swings, not brightness.
    this.baseline += (rawSignal - this.baseline) * Math.min(1, dt * 0.12);

    return {
      bass: res.bass,
      mid: res.mid,
      high: res.high,
      energy: res.energy,
      beatPulse: res.beatPulse,
      depth: this.modulationDepth,
    };
  }

  /**
   * Guard a colour (object with r, g, b in 0..1) against fast red swings and
   * bright saturated red. Mutates and returns the colour.
   */
  limitColor(color, dt) {
    dt = Math.min(Math.max(dt, 1 / 240), 0.1);
    // Red channel may only move at a limited speed. The limiter keeps its own
    // output state, so callers may feed already-limited colours back in.
    if (!this.redInit) {
      this.red.value = clamp01(color.r);
      this.redInit = true;
    }
    color.r = this.red.step(color.r, dt);

    // Saturated red: red clearly dominates green and blue.
    const saturatedRed = color.r > 0.5 && color.r > 2.0 * color.g && color.r > 2.0 * color.b;
    if (saturatedRed) {
      // Cap brightness and pull it toward a softer, less saturated tone.
      const cap = 0.55;
      if (color.r > cap) color.r = cap;
      this.red.value = color.r; // keep internal state in sync with the capped output
      color.g = Math.max(color.g, color.r * 0.35);
      color.b = Math.max(color.b, color.r * 0.45);
    }
    return color;
  }

  /**
   * Optional screen-luminance guard. Feed an estimated average screen
   * luminance (0..1) and get back a safe gain (0..1) to apply if it would
   * change too fast.
   */
  limitLuminance(lum, dt) {
    dt = Math.min(Math.max(dt, 1 / 240), 0.1);
    const safe = this.luminance.step(lum, dt);
    return lum <= 0.0001 ? 1 : clamp01(safe / lum);
  }

  /** Small status summary for the HUD / telemetry. */
  status() {
    return {
      enabled: this.enabled,
      transitionsLastSecond: this.transitions.count(),
      maxTransitionsPerSecond: this.maxTransitionsPerSecond,
      maxFlashesPerSecond: this.maxFlashesPerSecond,
      modulationDepth: this.modulationDepth,
    };
  }
}
