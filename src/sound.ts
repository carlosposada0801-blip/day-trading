// Tiny sound effects with the Web Audio API. Off unless turned on in settings.
import { getProgress } from "./store";

let ctx: AudioContext | null = null;
const TONES = { good: [660, 880], bad: [220, 180], star: [523, 659, 784, 1047], tap: [440] } as const;

export function play(kind: keyof typeof TONES) {
  if (!getProgress().settings.sound) return;
  try {
    ctx ??= new AudioContext();
    let t = ctx.currentTime;
    for (const f of TONES[kind]) {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = kind === "bad" ? "square" : "sine";
      o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.12, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
      o.connect(g).connect(ctx.destination);
      o.start(t); o.stop(t + 0.13);
      t += 0.09;
    }
  } catch { /* no audio available */ }
}
