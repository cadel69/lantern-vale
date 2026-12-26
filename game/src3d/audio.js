// Lantern Vale 3D v4 — procedural WebAudio (no assets, no network).
//
//   import { createAudio } from "./audio.js";
//   const audio = createAudio();
//   audio.chime(n)      soft bell note; n indexes a pentatonic ladder
//                       (0,1,2,... climb; wraps into the next octave)
//   audio.questDone()   warm five-note arpeggio
//   audio.setRain(on)   filtered-noise drizzle loop, faded in/out
//
// The AudioContext is created lazily on the first call (so it can ride a
// user gesture) and every entry point swallows errors: if audio is
// blocked, unsupported, or still suspended, the game simply stays quiet.

export function createAudio() {
  let ctx = null;
  let master = null;
  let noiseBuffer = null;
  let rain = null; // {source, gain} while the loop exists

  // C major pentatonic ladder, two octaves from C5 — lantern-bell bright
  // without ever clashing, whatever order chime(n) is called in.
  const SCALE = [
    523.25, 587.33, 659.25, 783.99, 880.0,   // C5 D5 E5 G5 A5
    1046.5, 1174.66, 1318.51, 1567.98, 1760.0, // C6 … A6
  ];

  function ensure() {
    try {
      if (!ctx) {
        const AC = typeof window !== "undefined" &&
          (window.AudioContext || window.webkitAudioContext);
        if (!AC) return null;
        ctx = new AC();
        master = ctx.createGain();
        master.gain.value = 0.9;
        // Gentle limiter so stacked chimes + rain never clip harshly.
        if (typeof ctx.createDynamicsCompressor === "function") {
          const comp = ctx.createDynamicsCompressor();
          comp.threshold.value = -18;
          comp.knee.value = 24;
          comp.ratio.value = 6;
          master.connect(comp);
          comp.connect(ctx.destination);
        } else {
          master.connect(ctx.destination);
        }
      }
      if (ctx.state === "suspended") {
        const p = ctx.resume();
        if (p && typeof p.catch === "function") p.catch(() => {});
      }
      return ctx;
    } catch (err) {
      return null;
    }
  }

  // One bell-like note: fundamental + quiet octave/fifth partials,
  // fast attack, long exponential decay.
  function bell(freq, when, peak, decay) {
    const partials = [
      { mult: 1, gain: 1 },
      { mult: 2, gain: 0.32 },
      { mult: 3, gain: 0.1 },
    ];
    for (const part of partials) {
      const osc = ctx.createOscillator();
      osc.type = "sine";
      osc.frequency.value = freq * part.mult;
      const g = ctx.createGain();
      const level = Math.max(0.0001, peak * part.gain);
      g.gain.setValueAtTime(0.0001, when);
      g.gain.exponentialRampToValueAtTime(level, when + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, when + decay);
      osc.connect(g);
      g.connect(master);
      osc.start(when);
      osc.stop(when + decay + 0.05);
    }
  }

  function chime(n) {
    try {
      if (!ensure()) return;
      const i = Number.isFinite(n) ? Math.abs(Math.round(n)) : 0;
      const freq = SCALE[i % SCALE.length] * Math.pow(2, Math.floor(i / SCALE.length));
      bell(freq, ctx.currentTime + 0.01, 0.22, 1.6);
    } catch (err) { /* stay quiet */ }
  }

  function questDone() {
    try {
      if (!ensure()) return;
      const t0 = ctx.currentTime + 0.02;
      // C5 E5 G5 A5 C6, then a soft held C6+G6 shimmer on top.
      const notes = [0, 2, 3, 4, 5];
      notes.forEach((step, k) => {
        bell(SCALE[step], t0 + k * 0.13, 0.2, 1.9);
      });
      bell(SCALE[3] * 2, t0 + notes.length * 0.13, 0.07, 2.6);
      bell(SCALE[5], t0 + notes.length * 0.13, 0.1, 2.6);
    } catch (err) { /* stay quiet */ }
  }

  function makeNoiseBuffer() {
    const seconds = 2.5;
    const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * seconds), ctx.sampleRate);
    const data = buffer.getChannelData(0);
    // Slightly pinkened white noise (one-pole smoothing) so the loop
    // reads as rain hiss rather than static.
    let last = 0;
    for (let i = 0; i < data.length; i++) {
      const white = Math.random() * 2 - 1;
      last = last * 0.72 + white * 0.28;
      data[i] = last * 2.4;
    }
    // Crossfade the seam so the loop point is inaudible.
    const fade = Math.floor(ctx.sampleRate * 0.12);
    for (let i = 0; i < fade; i++) {
      const t = i / fade;
      const head = data[i];
      const tail = data[data.length - fade + i];
      data[i] = head * t + tail * (1 - t);
      data[data.length - fade + i] = tail * t + head * (1 - t);
    }
    return buffer;
  }

  function setRain(on) {
    try {
      if (!on) {
        if (!rain || !ctx) { rain = null; return; }
        const stopping = rain;
        rain = null;
        const now = ctx.currentTime;
        stopping.gain.gain.cancelScheduledValues(now);
        stopping.gain.gain.setValueAtTime(stopping.gain.gain.value, now);
        stopping.gain.gain.linearRampToValueAtTime(0.0001, now + 0.9);
        try { stopping.source.stop(now + 1.0); } catch (err) { /* already stopped */ }
        return;
      }
      if (rain) return; // already raining
      if (!ensure()) return;
      if (!noiseBuffer) noiseBuffer = makeNoiseBuffer();

      const source = ctx.createBufferSource();
      source.buffer = noiseBuffer;
      source.loop = true;

      // Drizzle band: rumble cut below, harsh hiss cut above.
      const high = ctx.createBiquadFilter();
      high.type = "highpass";
      high.frequency.value = 320;
      const low = ctx.createBiquadFilter();
      low.type = "lowpass";
      low.frequency.value = 1500;
      low.Q.value = 0.4;

      const gain = ctx.createGain();
      const now = ctx.currentTime;
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.055, now + 1.4);

      source.connect(high);
      high.connect(low);
      low.connect(gain);
      gain.connect(master);
      source.start();
      rain = { source, gain };
    } catch (err) {
      rain = null; // stay quiet
    }
  }

  return { chime, questDone, setRain };
}
