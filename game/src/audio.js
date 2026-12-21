// audio.js — every sound is synthesised with WebAudio: a puttering piston
// engine that follows RPM, slipstream wind that follows airspeed, ring
// chimes that climb with your combo, a cargo-drop whistle, touchdown
// thumps and a soft radio voice of beeps. No audio files, no network.

export function createAudio() {
  let ctx = null;
  let master = null;
  let engineOsc = null;
  let engineGain = null;
  let windSource = null;
  let windGain = null;
  let windFilter = null;
  let muted = false;

  function ensureStarted() {
    if (ctx) {
      if (ctx.state === "suspended") ctx.resume();
      return true;
    }
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return false;
    ctx = new AudioCtor();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.55;
    master.connect(ctx.destination);

    // Piston engine: two detuned saws through a low-pass, pitch from RPM.
    engineOsc = ctx.createOscillator();
    engineOsc.type = "sawtooth";
    const engineOsc2 = ctx.createOscillator();
    engineOsc2.type = "square";
    const engineFilter = ctx.createBiquadFilter();
    engineFilter.type = "lowpass";
    engineFilter.frequency.value = 620;
    engineGain = ctx.createGain();
    engineGain.gain.value = 0.0;
    engineOsc.connect(engineFilter);
    engineOsc2.connect(engineFilter);
    engineFilter.connect(engineGain);
    engineGain.connect(master);
    engineOsc.start();
    engineOsc2.start();
    engineOsc2.detune.value = 1205; // an octave + a whisper above

    // Slipstream: looped filtered noise, louder and brighter with speed.
    const buffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < data.length; i++) {
      const white = Math.random() * 2 - 1;
      last = last * 0.72 + white * 0.28;
      data[i] = last * 1.6;
    }
    windSource = ctx.createBufferSource();
    windSource.buffer = buffer;
    windSource.loop = true;
    windFilter = ctx.createBiquadFilter();
    windFilter.type = "bandpass";
    windFilter.frequency.value = 500;
    windFilter.Q.value = 0.6;
    windGain = ctx.createGain();
    windGain.gain.value = 0;
    windSource.connect(windFilter);
    windFilter.connect(windGain);
    windGain.connect(master);
    windSource.start();
    return true;
  }

  function tone(freq, seconds, type, volume, slideTo) {
    if (!ctx || muted) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const now = ctx.currentTime;
    osc.type = type || "sine";
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, now + seconds);
    gain.gain.setValueAtTime(volume || 0.16, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + seconds);
    osc.connect(gain);
    gain.connect(master);
    osc.start(now);
    osc.stop(now + seconds + 0.02);
  }

  return {
    start: ensureStarted,
    get muted() { return muted; },
    toggleMute() {
      muted = !muted;
      if (master) master.gain.value = muted ? 0 : 0.55;
      return muted;
    },
    // Called each frame with the live flight state.
    updateEngine(rpm, speed, airborne) {
      if (!ctx) return;
      const freq = 42 + rpm * 96;
      engineOsc.frequency.setTargetAtTime(freq, ctx.currentTime, 0.06);
      engineGain.gain.setTargetAtTime(0.05 + rpm * 0.075, ctx.currentTime, 0.09);
      const wind = airborne ? Math.min(0.16, Math.max(0, (speed - 18) / 420)) : 0.012;
      windGain.gain.setTargetAtTime(wind, ctx.currentTime, 0.15);
      windFilter.frequency.setTargetAtTime(360 + speed * 11, ctx.currentTime, 0.2);
    },
    ringChime(combo) {
      const base = 660 * Math.pow(1.059, Math.min(combo, 11));
      tone(base, 0.32, "sine", 0.18);
      tone(base * 1.5, 0.42, "sine", 0.12);
    },
    nearMiss() { tone(1180, 0.14, "triangle", 0.08, 1560); },
    cargoWhistle() { tone(1400, 0.9, "sine", 0.07, 420); },
    cargoLanded(good) {
      tone(good ? 880 : 330, 0.3, "triangle", 0.16);
      if (good) setTimeout(() => tone(1174, 0.4, "triangle", 0.14), 130);
    },
    touchdownThump(hard) {
      tone(hard ? 58 : 84, 0.34, "sine", hard ? 0.34 : 0.2, 38);
    },
    stallHorn(on) {
      if (on) tone(392, 0.16, "square", 0.045);
    },
    radioBeep() {
      tone(1560, 0.07, "sine", 0.06);
      setTimeout(() => tone(1560, 0.07, "sine", 0.06), 110);
    },
    fanfare() {
      [523, 659, 784, 1046].forEach((freq, i) => {
        setTimeout(() => tone(freq, 0.5, "triangle", 0.16), i * 150);
      });
    },
    crash() {
      tone(70, 0.8, "sawtooth", 0.3, 30);
      tone(140, 0.5, "square", 0.12, 45);
    },
  };
}
