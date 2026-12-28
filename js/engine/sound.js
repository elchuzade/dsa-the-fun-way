// Optional sound and haptics. Off by default; nothing in the game depends on them.

let ctx = null;
let on = false;

export function setSound(v) {
  on = v;
  if (v && !ctx) {
    try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { ctx = null; }
  }
  if (v && ctx && ctx.state === 'suspended') ctx.resume();
}

function beep(freq, dur = 0.08, type = 'sine', gain = 0.06, delay = 0) {
  if (!on || !ctx) return;
  const t = ctx.currentTime + delay;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.value = freq;
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(ctx.destination);
  o.start(t);
  o.stop(t + dur + 0.02);
}

export const sfx = {
  tick: () => beep(520, 0.06, 'triangle'),
  bad: () => beep(160, 0.14, 'sawtooth', 0.04),
  win: () => [523, 659, 784, 1047].forEach((f, i) => beep(f, 0.16, 'triangle', 0.07, i * 0.09)),
};

export function buzz(ms) {
  try { navigator.vibrate?.(ms); } catch { /* unsupported */ }
}
