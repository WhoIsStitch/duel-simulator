// Tiny sound effects made on the fly, so the project needs no audio files.
let ctx, volume = 0.5;
export const setVolume = (v) => { volume = v; };
const N = { // [wave, start Hz, end Hz, seconds, loudness, delay]
  draw: [['triangle', 620, 880, 0.07, 0.25, 0]], place: [['sine', 190, 120, 0.09, 0.5, 0]], set: [['sine', 260, 170, 0.1, 0.4, 0]],
  summon: [['sawtooth', 160, 420, 0.22, 0.22, 0], ['sine', 90, 55, 0.25, 0.6, 0.12]], extra: [['sawtooth', 130, 780, 0.5, 0.2, 0], ['sine', 520, 1040, 0.5, 0.25, 0.2], ['sine', 80, 45, 0.4, 0.7, 0.55]],
  activate: [['sine', 520, 1040, 0.16, 0.3, 0], ['sine', 780, 1560, 0.2, 0.18, 0.07]], material: [['sine', 880, 1320, 0.1, 0.15, 0]], target: [['square', 900, 900, 0.05, 0.1, 0], ['square', 1200, 1200, 0.07, 0.1, 0.08]],
  attack: [['sawtooth', 700, 180, 0.18, 0.2, 0]], hit: [['square', 140, 45, 0.2, 0.45, 0]], destroy: [['sawtooth', 320, 50, 0.3, 0.3, 0], ['square', 90, 40, 0.22, 0.3, 0.03]],
  damage: [['square', 200, 70, 0.22, 0.3, 0]], heal: [['sine', 520, 780, 0.2, 0.3, 0], ['sine', 780, 1040, 0.25, 0.25, 0.1]], banish: [['sine', 900, 200, 0.35, 0.25, 0]], negate: [['square', 420, 140, 0.25, 0.22, 0]],
  equip: [['triangle', 400, 800, 0.16, 0.3, 0]], reveal: [['triangle', 660, 990, 0.14, 0.25, 0]], turn: [['sine', 440, 440, 0.12, 0.3, 0], ['sine', 660, 660, 0.22, 0.3, 0.11]],
  win: [['triangle', 523, 523, 0.18, 0.4, 0], ['triangle', 659, 659, 0.18, 0.4, 0.16], ['triangle', 784, 784, 0.4, 0.45, 0.32]], lose: [['triangle', 392, 392, 0.2, 0.35, 0], ['triangle', 294, 294, 0.45, 0.35, 0.2]], click: [['sine', 700, 600, 0.03, 0.15, 0]],
};
export function sound(name) {
  if (!volume || !N[name] || document.hidden) return;
  try {
    ctx ??= new AudioContext(); if (ctx.state === 'suspended') ctx.resume();
    for (const [wave, a, b, len, loud, delay] of N[name]) {
      const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + delay;
      o.type = wave; o.frequency.setValueAtTime(a, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, b), t + len);
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(loud * volume * 0.35, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
      o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + len + 0.02);
    }
  } catch { /* sound is optional */ }
}
