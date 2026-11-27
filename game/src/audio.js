// Procedural sound, no audio files: a WebAudio engine hum that follows the throttle, wind
// that rises with speed, and short blips for rings, drops, landings and trouble. Everything
// is built at first use so the page stays silent until the player touches it.

export function createAudio() {
  let context = null;
  let engineOsc = null;
  let engineOsc2 = null;
  let engineGain = null;
  let windGain = null;
  let windFilter = null;
  let muted = false;
  let started = false;

  function ensure() {
    if (started) return true;
    try {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (!AudioContextClass) return false;
      context = new AudioContextClass();
      // Engine: two detuned saws through a low-pass, the way a small piston engine drones.
      engineOsc = context.createOscillator();
      engineOsc.type = 'sawtooth';
      engineOsc.frequency.value = 62;
      engineOsc2 = context.createOscillator();
      engineOsc2.type = 'sawtooth';
      engineOsc2.frequency.value = 93;
      const engineFilter = context.createBiquadFilter();
      engineFilter.type = 'lowpass';
      engineFilter.frequency.value = 420;
      engineGain = context.createGain();
      engineGain.gain.value = 0;
      engineOsc.connect(engineFilter);
      engineOsc2.connect(engineFilter);
      engineFilter.connect(engineGain);
      engineGain.connect(context.destination);
      engineOsc.start();
      engineOsc2.start();
      // Wind: looped noise through a band-pass that opens with speed.
      const length = context.sampleRate * 2;
      const buffer = context.createBuffer(1, length, context.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
      const noise = context.createBufferSource();
      noise.buffer = buffer;
      noise.loop = true;
      windFilter = context.createBiquadFilter();
      windFilter.type = 'bandpass';
      windFilter.frequency.value = 500;
      windFilter.Q.value = 0.6;
      windGain = context.createGain();
      windGain.gain.value = 0;
      noise.connect(windFilter);
      windFilter.connect(windGain);
      windGain.connect(context.destination);
      noise.start();
      started = true;
      return true;
    } catch {
      return false;
    }
  }

  function blip(frequency, duration, volume, type) {
    if (!started || muted) return;
    try {
      const osc = context.createOscillator();
      osc.type = type || 'sine';
      osc.frequency.value = frequency;
      const gain = context.createGain();
      gain.gain.setValueAtTime(volume, context.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + duration);
      osc.connect(gain);
      gain.connect(context.destination);
      osc.start();
      osc.stop(context.currentTime + duration);
    } catch {
      // Sound is garnish: never let it break the game.
    }
  }

  return {
    /** Call on the first user gesture; returns whether sound is live. */
    unlock() {
      if (ensure() && context.state === 'suspended') context.resume();
      return started;
    },
    /** Continuous engine and wind, from the plane's state each frame. */
    update(planeState) {
      if (!started || muted) return;
      const rpm = planeState.engineOut ? 0.05 : 0.25 + planeState.throttle * 0.75;
      const t = context.currentTime;
      engineOsc.frequency.setTargetAtTime(52 + rpm * 68, t, 0.08);
      engineOsc2.frequency.setTargetAtTime(78 + rpm * 102, t, 0.08);
      engineGain.gain.setTargetAtTime(planeState.onGround && planeState.throttle === 0 ? 0.015 : 0.05 + rpm * 0.05, t, 0.1);
      const speedFactor = Math.min(1, planeState.speed / 62);
      windGain.gain.setTargetAtTime(planeState.onGround ? 0 : 0.02 + speedFactor * 0.09, t, 0.15);
      windFilter.frequency.setTargetAtTime(320 + speedFactor * 900, t, 0.2);
    },
    ring() { blip(880, 0.18, 0.16); blip(1318, 0.28, 0.14); },
    crateHit() { blip(660, 0.12, 0.16); blip(990, 0.22, 0.14); },
    crateMiss() { blip(330, 0.2, 0.12, 'triangle'); },
    pickup() { blip(523, 0.14, 0.15); blip(659, 0.14, 0.15); blip(784, 0.3, 0.15); },
    landing() { blip(220, 0.25, 0.18, 'triangle'); },
    crash() { blip(90, 0.6, 0.25, 'sawtooth'); },
    stall() { blip(440, 0.1, 0.1, 'square'); },
    complete() { [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => blip(f, 0.3, 0.15), i * 130)); },
    toggleMute() {
      muted = !muted;
      if (started) {
        engineGain.gain.value = muted ? 0 : 0.05;
        windGain.gain.value = muted ? 0 : 0.02;
      }
      return muted;
    },
    isMuted() { return muted; },
  };
}
