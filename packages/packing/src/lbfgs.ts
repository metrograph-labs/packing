// The limited-memory quasi-Newton solve of Liu and Nocedal (1989) for the strategies that lower an overlap energy:
// `circle-quasi-physical`, `circle-threshold` and `phi-nlp`. It reads no clock and no random number, so the same start gives the same bytes.

/** The count of the steps that the solve keeps */
const MEMORY = 6;

/** The length of a gradient that is flat */
const FLAT = 1e-10;

/** A function of a vector. It writes its gradient to `g` and gives its value. */
export type LbfgsTarget = (v: Float64Array, g: Float64Array) => number;

/** The limits of one solve. */
export interface LbfgsLimits {
  /** The largest count of the evaluations of the target. */
  readonly maxEvals: number;
  /** The solve stops at this value or below it. */
  readonly stopAt: number;
}

/** The work arrays of the solve. One set serves each solve of the same size. */
export interface LbfgsWork {
  readonly g: Float64Array;
  readonly next: Float64Array;
  readonly gNext: Float64Array;
  readonly dir: Float64Array;
  readonly s: readonly Float64Array[];
  readonly y: readonly Float64Array[];
  readonly rho: Float64Array;
  readonly alpha: Float64Array;
}

/** This function gives the new work arrays of a solve with `dim` numbers. */
export function lbfgsWork(dim: number): LbfgsWork {
  const list = (): Float64Array[] => Array.from({ length: MEMORY }, () => new Float64Array(dim));
  const one = (): Float64Array => new Float64Array(dim);
  return { g: one(), next: one(), gNext: one(), dir: one(), s: list(), y: list(), rho: new Float64Array(MEMORY), alpha: new Float64Array(MEMORY) };
}

/** This function gives the dot product of two vectors. */
function dot(a: Float64Array, b: Float64Array): number {
  let sum = 0;
  for (let i = 0; i < a.length; i++) sum += a[i]! * b[i]!;
  return sum;
}

/**
 * This function lowers a function in place with the limited-memory method of Liu and Nocedal, and it gives the last value.
 * A backtracking line search keeps each step. The solve stops at a value of `stopAt` or less, on a flat gradient, or after `maxEvals` evaluations.
 */
export function lbfgs(target: LbfgsTarget, v: Float64Array, w: LbfgsWork, limits: LbfgsLimits): number {
  const { maxEvals, stopAt } = limits;
  let evals = 1;
  let f = target(v, w.g);
  let stored = 0;
  let head = 0;
  while (evals < maxEvals) {
    if (f <= stopAt) break;
    const size = dot(w.g, w.g);
    if (size <= FLAT * FLAT) break;
    // The two loops of the method: they turn the gradient into a direction.
    w.dir.set(w.g);
    for (let k = 0; k < stored; k++) {
      const at = (head - 1 - k + MEMORY * 2) % MEMORY;
      const a = w.rho[at]! * dot(w.s[at]!, w.dir);
      w.alpha[at] = a;
      const y = w.y[at]!;
      for (let i = 0; i < w.dir.length; i++) w.dir[i]! -= a * y[i]!;
    }
    if (stored > 0) {
      const last = (head - 1 + MEMORY) % MEMORY;
      const scale = 1 / (w.rho[last]! * dot(w.y[last]!, w.y[last]!));
      for (let i = 0; i < w.dir.length; i++) w.dir[i]! *= scale;
    }
    for (let k = stored - 1; k >= 0; k--) {
      const at = (head - 1 - k + MEMORY * 2) % MEMORY;
      const b = w.rho[at]! * dot(w.y[at]!, w.dir);
      const s = w.s[at]!;
      const c = w.alpha[at]! - b;
      for (let i = 0; i < w.dir.length; i++) w.dir[i]! += c * s[i]!;
    }
    for (let i = 0; i < w.dir.length; i++) w.dir[i] = -w.dir[i]!;
    let slope = dot(w.dir, w.g);
    if (slope >= 0) {
      for (let i = 0; i < w.dir.length; i++) w.dir[i] = -w.g[i]!;
      slope = -size;
      stored = 0;
    }
    let step = stored === 0 ? Math.min(1, 1 / Math.sqrt(size)) : 1;
    let done = false;
    for (let tries = 0; tries < 24 && evals < maxEvals; tries++) {
      for (let i = 0; i < v.length; i++) w.next[i] = v[i]! + step * w.dir[i]!;
      const fNext = target(w.next, w.gNext);
      evals++;
      if (fNext <= f + 1e-4 * step * slope) {
        const s = w.s[head]!;
        const y = w.y[head]!;
        let sy = 0;
        for (let i = 0; i < v.length; i++) {
          s[i] = w.next[i]! - v[i]!;
          y[i] = w.gNext[i]! - w.g[i]!;
          sy += s[i]! * y[i]!;
        }
        if (sy > 1e-16) {
          w.rho[head] = 1 / sy;
          head = (head + 1) % MEMORY;
          stored = Math.min(stored + 1, MEMORY);
        }
        v.set(w.next);
        w.g.set(w.gNext);
        f = fNext;
        done = true;
        break;
      }
      step /= 2;
    }
    if (!done) {
      if (stored === 0) break;
      stored = 0;
    }
  }
  return f;
}
