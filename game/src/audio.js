// Synthesised sound only — no audio files. A tiny WebAudio engine hum whose pitch follows
// speed, plus short beeps for the countdown, the lap chime and the finish fanfare. Created
// lazily on the first user gesture so browsers allow it; muted state survives in memory.

export function createAudio() {
  let context = null;
  let engineOsc = null;
  let engineGain = null;
  let muted = false;

  function ensure() {
    if (context) return true;
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return false;
      context = new AudioContext();
      engineOsc = context.createOscillator();
      engineOsc.type = 'sawtooth';
      engineOsc.frequency.value = 60;
      const filter = context.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 420;
      engineGain = context.createGain();
      engineGain.gain.value = 0;
      engineOsc.connect(filter).connect(engineGain).connect(context.destination);
      engineOsc.start();
      return true;
    } catch {
      return false;
    }
  }

  function beep(frequency, seconds, when, volume) {
    if (!context || muted) return;
    const osc = context.createOscillator();
    osc.type = 'square';
    osc.frequency.value = frequency;
    const gain = context.createGain();
    gain.gain.setValueAtTime(volume, context.currentTime + when);
    gain.gain.exponentialRampToValueAtTime(0.001, context.currentTime + when + seconds);
    osc.connect(gain).connect(context.destination);
    osc.start(context.currentTime + when);
    osc.stop(context.currentTime + when + seconds + 0.02);
  }

  return {
    unlock() {
      if (ensure() && context.state === 'suspended') context.resume().catch(() => {});
    },
    setMuted(value) {
      muted = value;
      if (engineGain) engineGain.gain.value = 0;
    },
    isMuted() {
      return muted;
    },
    /** Engine hum: speedRatio 0..1 while racing, 0 to silence it. */
    engine(speedRatio) {
      if (!context || muted || !engineGain) return;
      engineGain.gain.value = 0.035 + speedRatio * 0.035;
      engineOsc.frequency.value = 55 + speedRatio * 165;
    },
    countdown(final) {
      if (!ensure()) return;
      beep(final ? 880 : 440, 0.16, 0, 0.12);
    },
    lap() {
      if (!ensure()) return;
      beep(660, 0.12, 0, 0.12);
      beep(880, 0.18, 0.12, 0.12);
    },
    finish() {
      if (!ensure()) return;
      beep(523, 0.14, 0, 0.12);
      beep(659, 0.14, 0.14, 0.12);
      beep(784, 0.14, 0.28, 0.12);
      beep(1047, 0.3, 0.42, 0.14);
    },
  };
}
