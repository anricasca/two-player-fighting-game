// WebAudio synth effects only — no audio files. Punch thuds, block clinks, whooshes,
// a KO boom and a short round-start sting, plus a quiet ember ambience loop.
// Everything is created lazily on the first user gesture, so autoplay rules are happy.

export function createAudio() {
  let ctx = null;
  let muted = false;
  let ambience = null;

  function ensure() {
    if (ctx) return ctx;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      ctx = new AC();
    } catch {
      ctx = null;
    }
    return ctx;
  }

  function tone(freq, dur, type, gain, slideTo) {
    if (muted) return;
    const ac = ensure();
    if (!ac) return;
    const osc = ac.createOscillator();
    const g = ac.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, ac.currentTime);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), ac.currentTime + dur);
    g.gain.setValueAtTime(gain || 0.15, ac.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + dur);
    osc.connect(g);
    g.connect(ac.destination);
    osc.start();
    osc.stop(ac.currentTime + dur + 0.02);
  }

  function noise(dur, gain, lowpass) {
    if (muted) return;
    const ac = ensure();
    if (!ac) return;
    const len = Math.max(1, Math.floor(ac.sampleRate * dur));
    const buffer = ac.createBuffer(1, len, ac.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ac.createBufferSource();
    src.buffer = buffer;
    const filter = ac.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = lowpass || 1200;
    const g = ac.createGain();
    g.gain.value = gain || 0.2;
    src.connect(filter);
    filter.connect(g);
    g.connect(ac.destination);
    src.start();
  }

  function startAmbience() {
    const ac = ensure();
    if (!ac || ambience) return;
    const osc = ac.createOscillator();
    osc.type = 'triangle';
    osc.frequency.value = 55;
    const lfo = ac.createOscillator();
    lfo.frequency.value = 0.11;
    const lfoGain = ac.createGain();
    lfoGain.gain.value = 14;
    lfo.connect(lfoGain);
    lfoGain.connect(osc.frequency);
    const g = ac.createGain();
    g.gain.value = 0.035;
    osc.connect(g);
    g.connect(ac.destination);
    osc.start();
    lfo.start();
    ambience = { osc, lfo, g };
  }

  return {
    unlock() {
      const ac = ensure();
      if (ac && ac.state === 'suspended') ac.resume();
      startAmbience();
    },
    toggleMute() {
      muted = !muted;
      if (ambience) ambience.g.gain.value = muted ? 0 : 0.035;
      return muted;
    },
    isMuted() { return muted; },
    hit(heavy) {
      if (heavy) { tone(120, 0.16, 'square', 0.22, 55); noise(0.12, 0.25, 900); }
      else { tone(190, 0.09, 'square', 0.16, 90); noise(0.06, 0.14, 1600); }
    },
    block() {
      tone(1250, 0.07, 'triangle', 0.12, 900);
      noise(0.05, 0.08, 4000);
    },
    jump() { tone(280, 0.12, 'sine', 0.08, 560); },
    dash() { noise(0.14, 0.12, 2400); },
    special() {
      tone(220, 0.3, 'sawtooth', 0.14, 880);
      noise(0.25, 0.12, 2000);
    },
    ko() {
      tone(70, 0.7, 'sine', 0.3, 30);
      noise(0.6, 0.3, 500);
      tone(440, 0.4, 'triangle', 0.1, 660);
    },
    roundStart() {
      tone(523, 0.12, 'triangle', 0.14);
      setTimeout(() => tone(784, 0.2, 'triangle', 0.16), 120);
    },
    click() { tone(660, 0.05, 'triangle', 0.1); },
  };
}
