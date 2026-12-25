// Lantern Vale — procedural WebAudio chimes. No audio files: quest feedback
// is a few sine notes, and silence is fine if the browser refuses audio.

let audioCtx = null;

export function chime(notes = [880, 1174]) {
  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    notes.forEach((f, i) => {
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      const at = audioCtx.currentTime + i * 0.12;
      osc.frequency.value = f;
      osc.type = "sine";
      gain.gain.setValueAtTime(0.08, at);
      gain.gain.exponentialRampToValueAtTime(0.001, at + 0.5);
      osc.connect(gain).connect(audioCtx.destination);
      osc.start(at);
      osc.stop(at + 0.55);
    });
  } catch (e) {
    // Audio is optional decoration; never break the game for it.
  }
}
