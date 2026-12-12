// All sound is synthesized with WebAudio: no audio files, no network.
// Each game event gets a short, distinct voice so pickups, penalties and
// the finish can be heard as clearly as they are seen.

export function createSoundEngine() {
  let ctx = null;
  let muted = false;

  function ensureContext() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) ctx = new AC();
    }
    if (ctx && ctx.state === 'suspended') ctx.resume();
    return ctx;
  }

  function tone(freq, start, dur, type, gainPeak, slideTo) {
    if (!ctx || muted) return;
    const t0 = ctx.currentTime + start;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(gainPeak, t0 + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  return {
    unlock() { ensureContext(); },
    toggleMute() { muted = !muted; return muted; },
    get muted() { return muted; },
    step() { tone(220, 0, 0.05, 'triangle', 0.03, 180); },
    bump() { tone(90, 0, 0.09, 'sine', 0.12, 60); },
    gem(combo) { tone(880 + combo * 60, 0, 0.16, 'sine', 0.14); tone(1320 + combo * 60, 0.05, 0.2, 'sine', 0.1); },
    keyPickup() { [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.09, 0.28, 'triangle', 0.16)); },
    sealed() { tone(196, 0, 0.25, 'square', 0.06, 147); },
    vent() { tone(1400, 0, 0.3, 'sawtooth', 0.05, 300); tone(180, 0, 0.3, 'sine', 0.14, 70); },
    wispHit() { tone(1100, 0, 0.35, 'sine', 0.14, 220); },
    checkpoint() { tone(659, 0, 0.2, 'triangle', 0.12); tone(988, 0.1, 0.3, 'triangle', 0.12); },
    win() { [523, 659, 784, 1047, 1319, 1568].forEach((f, i) => tone(f, i * 0.12, 0.5, 'triangle', 0.16)); },
    click() { tone(660, 0, 0.07, 'triangle', 0.08); },
  };
}
