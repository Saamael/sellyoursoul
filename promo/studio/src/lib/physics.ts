// Deterministic physics for the felt theatre: everything is simulated from frame 0 with a
// fixed step, so any frame renders the same on any machine and in any order.
import { random } from "remotion";

export type Kick = { at: number; impulse: number }; // at: frame; impulse: rad/s added to angular speed

export type PendulumOpts = {
  frames: number; // how many frames to simulate
  fps: number;
  period?: number; // natural period in seconds
  damping?: number; // zeta
  theta0?: number; // radians
  omega0?: number; // rad/s
  kicks?: Kick[];
  wind?: number; // radians amplitude of a slow breeze
  seed?: string;
  clamp?: number; // radians
  // External drive: horizontal acceleration of the pivot (px/s^2 / length) as a function of time (s)
  drive?: (t: number) => number;
};

const cache = new Map<string, Float32Array>();

/** Angle per frame of a damped pendulum (radians, positive = bottom swings right). */
export function pendulum(o: PendulumOpts): Float32Array {
  const key = JSON.stringify({ ...o, drive: o.drive ? o.drive.toString() : null });
  const hit = cache.get(key);
  if (hit) return hit;
  const period = o.period ?? 1.9;
  const zeta = o.damping ?? 0.12;
  const wn = (2 * Math.PI) / period;
  const sub = 10;
  const dt = 1 / (o.fps * sub);
  const out = new Float32Array(o.frames);
  let th = o.theta0 ?? 0;
  let w = o.omega0 ?? 0;
  const seed = o.seed ?? "p";
  const ph1 = random(seed + "a") * Math.PI * 2;
  const ph2 = random(seed + "b") * Math.PI * 2;
  const windAmp = o.wind ?? 0;
  const kicks = (o.kicks ?? []).slice().sort((a, b) => a.at - b.at);
  let k = 0;
  const lim = o.clamp ?? 0.6;
  for (let f = 0; f < o.frames; f++) {
    while (k < kicks.length && kicks[k].at <= f) {
      w += kicks[k].impulse;
      k++;
    }
    for (let s = 0; s < sub; s++) {
      const t = (f * sub + s) * dt;
      const wind = windAmp * (0.6 * Math.sin(t * 0.9 + ph1) + 0.4 * Math.sin(t * 2.3 + ph2));
      const drive = o.drive ? o.drive(t) : 0;
      const acc = -wn * wn * Math.sin(th - wind) - 2 * zeta * wn * w - drive * Math.cos(th);
      w += acc * dt;
      th += w * dt;
      if (th > lim) { th = lim; w = Math.min(0, w); }
      if (th < -lim) { th = -lim; w = Math.max(0, w); }
    }
    out[f] = th;
  }
  cache.set(key, out);
  return out;
}

export type SpringOpts = { frames: number; fps: number; from: number; to: number; at?: number; period?: number; damping?: number };

/** A damped spring that starts moving at frame `at` (critically damped when damping = 1). */
export function springTrack(o: SpringOpts): Float32Array {
  const period = o.period ?? 0.5;
  const zeta = o.damping ?? 0.45;
  const wn = (2 * Math.PI) / period;
  const out = new Float32Array(o.frames);
  const at = o.at ?? 0;
  let x = o.from;
  let v = 0;
  const sub = 8;
  const dt = 1 / (o.fps * sub);
  for (let f = 0; f < o.frames; f++) {
    if (f >= at) {
      for (let s = 0; s < sub; s++) {
        const a = -wn * wn * (x - o.to) - 2 * zeta * wn * v;
        v += a * dt;
        x += v * dt;
      }
    }
    out[f] = x;
  }
  return out;
}

/** Stop-motion stepping: hold every value for `n` frames ("on twos" at 24 fps = 12 fps). */
export const onN = (frame: number, n = 2) => Math.floor(frame / n) * n;

/** Smooth 0..1 with ease in-out (cubic). */
export const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
export const clamp01 = (t: number) => (t < 0 ? 0 : t > 1 ? 1 : t);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** Deterministic blink value 0..1 at a frame, with random gaps of `min..min+span` seconds. */
export function blinkAt(frame: number, fps: number, seed: string, min = 2.6, span = 3.2, firstAt?: number): number {
  // Build the blink schedule lazily up to this frame.
  const t = frame / fps;
  let start = firstAt ?? 0.6 + random(seed + "first") * 2.4;
  let i = 0;
  while (start < t + 1) {
    const local = t - start;
    const close = 70 / 1000, hold = 40 / 1000, open = 80 / 1000;
    if (local >= 0 && local < close + hold + open) {
      if (local < close) return local / close;
      if (local < close + hold) return 1;
      return 1 - (local - close - hold) / open;
    }
    const dbl = random(seed + "d" + i) < 0.18;
    start += dbl ? 0.32 : min + random(seed + "g" + i) * span;
    i++;
    if (i > 500) break;
  }
  return 0;
}
