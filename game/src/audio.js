// audio.js — every sound is synthesized with WebAudio: sword clashes, bow
// twangs, ember whooshes, healing chimes and a quiet plucked-string loop.
// No audio files, no network; starts on the first user gesture.

let ctx = null;
let muted = false;
let musicTimer = null;
let step = 0;

export function setMuted(value) { muted = value; if (muted) stopMusic(); }
export function isMuted() { return muted; }

function ensureCtx() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function tone({ freq = 440, end = null, type = 'sine', dur = 0.18, gain = 0.16, delay = 0 }) {
  if (muted) return;
  const ac = ensureCtx(); if (!ac) return;
  const t0 = ac.currentTime + delay;
  const osc = ac.createOscillator();
  const g = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (end) osc.frequency.exponentialRampToValueAtTime(Math.max(30, end), t0 + dur);
  g.gain.setValueAtTime(gain, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g).connect(ac.destination);
  osc.start(t0); osc.stop(t0 + dur + 0.02);
}

function noise({ dur = 0.2, gain = 0.14, delay = 0, low = 400, high = 2400 }) {
  if (muted) return;
  const ac = ensureCtx(); if (!ac) return;
  const t0 = ac.currentTime + delay;
  const len = Math.floor(ac.sampleRate * dur);
  const buffer = ac.createBuffer(1, len, ac.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ac.createBufferSource(); src.buffer = buffer;
  const filter = ac.createBiquadFilter(); filter.type = 'bandpass';
  filter.frequency.setValueAtTime(low, t0);
  filter.frequency.exponentialRampToValueAtTime(high, t0 + dur);
  const g = ac.createGain(); g.gain.setValueAtTime(gain, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(filter).connect(g).connect(ac.destination);
  src.start(t0);
}

export const sfx = {
  select() { tone({ freq: 660, type: 'triangle', dur: 0.07, gain: 0.08 }); },
  move() { noise({ dur: 0.12, gain: 0.05, low: 300, high: 700 }); },
  sword() { noise({ dur: 0.16, gain: 0.16, low: 1800, high: 5200 }); tone({ freq: 1240, end: 620, type: 'square', dur: 0.1, gain: 0.05 }); },
  bow() { tone({ freq: 900, end: 240, type: 'sawtooth', dur: 0.16, gain: 0.07 }); noise({ dur: 0.1, gain: 0.05, low: 1200, high: 3000 }); },
  fire() { noise({ dur: 0.42, gain: 0.18, low: 240, high: 1600 }); tone({ freq: 180, end: 70, type: 'sawtooth', dur: 0.35, gain: 0.08 }); },
  heal() { [523, 659, 784].forEach((f, i) => tone({ freq: f, type: 'sine', dur: 0.3, gain: 0.1, delay: i * 0.09 })); },
  hurt() { tone({ freq: 220, end: 110, type: 'square', dur: 0.14, gain: 0.09 }); },
  miss() { noise({ dur: 0.14, gain: 0.07, low: 900, high: 2600 }); },
  death() { tone({ freq: 392, end: 98, type: 'triangle', dur: 0.55, gain: 0.14 }); },
  turn() { tone({ freq: 440, type: 'triangle', dur: 0.14, gain: 0.1 }); tone({ freq: 587, type: 'triangle', dur: 0.2, gain: 0.1, delay: 0.12 }); },
  victory() { [523, 659, 784, 1047].forEach((f, i) => tone({ freq: f, type: 'triangle', dur: 0.42, gain: 0.13, delay: i * 0.14 })); },
  defeat() { [392, 330, 262, 196].forEach((f, i) => tone({ freq: f, type: 'triangle', dur: 0.5, gain: 0.12, delay: i * 0.18 })); },
};

// A slow dorian pluck loop; deliberately quiet under the battle sounds.
const MELODY = [220, 0, 262, 330, 0, 294, 262, 0, 196, 0, 220, 262, 0, 247, 220, 0];
export function startMusic() {
  if (muted || musicTimer) return;
  if (!ensureCtx()) return;
  musicTimer = setInterval(() => {
    const note = MELODY[step % MELODY.length]; step++;
    if (note) tone({ freq: note, type: 'triangle', dur: 0.5, gain: 0.035 });
    if (step % 8 === 0) tone({ freq: 110, type: 'sine', dur: 1.1, gain: 0.04 });
  }, 420);
}
export function stopMusic() { if (musicTimer) { clearInterval(musicTimer); musicTimer = null; } }
