// Tiny synthesized sound effects: no audio files, everything is WebAudio
// oscillators and filtered noise, unlocked on the first user gesture.

export function makeAudio() {
  let ctx = null;
  let on = true;

  function ensure() {
    if (!ctx) {
      try {
        const AC = window.AudioContext || window.webkitAudioContext;
        ctx = new AC();
      } catch {
        ctx = null;
      }
    }
    if (ctx && ctx.state === 'suspended') void ctx.resume();
    return ctx;
  }

  function tone(freq, dur, type, vol, slideTo) {
    if (!on) return;
    const ac = ensure();
    if (!ac) return;
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, ac.currentTime);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(1, slideTo), ac.currentTime + dur);
    gain.gain.setValueAtTime(vol, ac.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + dur);
    osc.connect(gain);
    gain.connect(ac.destination);
    osc.start();
    osc.stop(ac.currentTime + dur);
  }

  function noise(dur, vol, freq) {
    if (!on) return;
    const ac = ensure();
    if (!ac) return;
    const len = Math.floor(ac.sampleRate * dur);
    const buf = ac.createBuffer(1, len, ac.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ac.createBufferSource();
    src.buffer = buf;
    const filter = ac.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = freq;
    const gain = ac.createGain();
    gain.gain.setValueAtTime(vol, ac.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + dur);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(ac.destination);
    src.start();
  }

  return {
    get enabled() { return on; },
    setEnabled(v) { on = !!v; },
    unlock() { ensure(); },
    pop() { tone(520, 0.09, 'sine', 0.16, 760); },
    erase() { tone(300, 0.08, 'triangle', 0.12, 180); },
    thud(v = 0.5) { noise(0.12, 0.22 * v, 320); tone(90, 0.12, 'sine', 0.2 * v, 55); },
    boom() { noise(0.5, 0.5, 500); tone(70, 0.45, 'sine', 0.4, 32); },
    chime() { tone(660, 0.16, 'sine', 0.18); setTimeout(() => tone(990, 0.22, 'sine', 0.18), 110); },
  };
}
