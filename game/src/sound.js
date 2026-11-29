// Tiny WebAudio synth: every sound is generated, no audio files are loaded.
export function createSound() {
  let ctx = null;
  let enabled = true;
  let lastThud = 0;

  function ac() {
    if (!ctx) {
      try {
        ctx = new (window.AudioContext || window.webkitAudioContext)();
      } catch {
        return null;
      }
    }
    if (ctx && ctx.state === 'suspended') ctx.resume();
    return ctx;
  }

  function tone(freq, dur, type, gain, slideTo) {
    if (!enabled) return;
    const c = ac();
    if (!c) return;
    const t = c.currentTime;
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t + dur);
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(g);
    g.connect(c.destination);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  function noise(dur, gain, low) {
    if (!enabled) return;
    const c = ac();
    if (!c) return;
    const t = c.currentTime;
    const len = Math.floor(c.sampleRate * dur);
    const buf = c.createBuffer(1, len, c.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = c.createBufferSource();
    src.buffer = buf;
    const filter = c.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = low;
    const g = c.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(filter);
    filter.connect(g);
    g.connect(c.destination);
    src.start(t);
  }

  return {
    get enabled() { return enabled; },
    setEnabled(v) { enabled = v; },
    unlock() { ac(); },
    thud(strength) {
      const now = performance.now();
      if (now - lastThud < 70) return;
      lastThud = now;
      const s = Math.min(1, strength);
      tone(90 + s * 60, 0.12, 'sine', 0.12 + s * 0.25, 45);
      noise(0.08, 0.05 + s * 0.12, 500);
    },
    pop() { tone(520, 0.09, 'triangle', 0.16, 880); },
    erase() { tone(300, 0.12, 'sawtooth', 0.08, 120); },
    chime() {
      tone(660, 0.18, 'sine', 0.16);
      setTimeout(() => tone(880, 0.22, 'sine', 0.16), 90);
      setTimeout(() => tone(1320, 0.3, 'sine', 0.12), 180);
    },
    boom() {
      noise(0.5, 0.5, 900);
      tone(70, 0.5, 'sine', 0.4, 30);
    },
  };
}
