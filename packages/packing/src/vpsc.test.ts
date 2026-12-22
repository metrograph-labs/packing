// The full solver of VPSC. Each test uses made-up places.
import { mean } from "@mark1russell7/rigor-statistics";
import { describe, expect, it } from "vitest";
import { mulberry32 } from "./index.ts";
import { satisfy, type Constraint } from "./separation.ts";
import { solveSeparation } from "./vpsc.ts";

/** This function gives the sum of the squared movement. */
const cost = (places: Float64Array, targets: Float64Array): number => places.reduce((sum, p, i) => sum + (p - targets[i]!) ** 2, 0);

/** This function gives a made-up problem: boxes of random lengths, with a constraint for each pair in a random set. */
function problem(seed: number, count: number): { start: Float64Array; targets: Float64Array; constraints: Constraint[] } {
  const random = mulberry32(seed);
  const lengths = Array.from({ length: count }, () => 5 + Math.floor(random() * 20));
  const targets = Float64Array.from({ length: count }, () => Math.floor(random() * 60));
  const constraints: Constraint[] = [];
  for (let i = 0; i < count; i++) for (let j = i + 1; j < count; j++) if (random() < 0.4) constraints.push({ left: i, right: j, gap: lengths[i]! });
  return { start: Float64Array.from({ length: count }, (_, i) => i * 30), targets, constraints };
}

/** This function gives the least cost by a slow method: each set of tight constraints gives its places, and the best legal places stay. */
function bruteForce(targets: Float64Array, constraints: readonly Constraint[]): number {
  let best = Infinity;
  for (let set = 0; set < 2 ** constraints.length; set++) {
    const tight = constraints.filter((_, c) => (set >> c) % 2 === 1);
    // The places relative to the root of each part
    const root = targets.reduce<number[]>((list, _, i) => [...list, i], []);
    const at = targets.map(() => 0);
    let legal = true;
    for (const { left, right, gap } of tight) {
      if (root[left] === root[right]) {
        legal &&= Math.abs(at[right]! - at[left]! - gap) < 1e-9;
        continue;
      }
      const [from, to, shift] = [root[right]!, root[left]!, at[left]! + gap - at[right]!];
      for (let v = 0; v < root.length; v++) {
        if (root[v] !== from) continue;
        root[v] = to;
        at[v] = at[v]! + shift;
      }
    }
    if (!legal) continue;
    const places = at.map((p, v) => {
      const part = root.flatMap((r, i) => (r === root[v] ? [targets[i]! - at[i]!] : []));
      return p + mean(part);
    });
    if (constraints.every((c) => places[c.right]! - places[c.left]! >= c.gap - 1e-7)) best = Math.min(best, cost(places, targets));
  }
  return best;
}

describe("solveSeparation", () => {
  it("gives the least sum of the squared movement on small problems", () => {
    for (let seed = 1; seed <= 40; seed++) {
      const { start, targets, constraints } = problem(seed, 5);
      const { places, optimal } = solveSeparation(start, targets, new Uint8Array(5), constraints);
      expect([seed, optimal]).toEqual([seed, true]);
      for (const c of constraints) expect(places[c.right]! - places[c.left]!).toBeGreaterThanOrEqual(c.gap - 1e-7);
      expect(Math.abs(cost(places, targets) - bruteForce(targets, constraints)), `seed ${seed}`).toBeLessThan(1e-6);
    }
  });

  it("is never worse than satisfy, and it is better on a part of the problems", () => {
    let better = 0;
    for (let seed = 1; seed <= 30; seed++) {
      const { start, targets, constraints } = problem(seed, 30);
      const joined = cost(satisfy(targets, new Uint8Array(30), constraints, [...targets.keys()])!, targets);
      const exact = cost(solveSeparation(start, targets, new Uint8Array(30), constraints).places, targets);
      expect(exact).toBeLessThanOrEqual(joined + 1e-6);
      if (exact < joined - 1e-6) better++;
    }
    expect(better).toBeGreaterThan(0);
  });

  it("keeps a fixed variable at its place", () => {
    const { places } = solveSeparation(Float64Array.of(0, 10, 40), Float64Array.of(30, 35, 40), Uint8Array.of(0, 0, 1), [{ left: 0, right: 1, gap: 10 }, { left: 1, right: 2, gap: 10 }]);
    expect([...places].map((p) => Math.round(p * 1e6) / 1e6)).toEqual([20, 30, 40]);
  });

  it("gives legal places when it stops at the limit of steps", () => {
    const { start, targets, constraints } = problem(3, 30);
    const { places, steps, optimal } = solveSeparation(start, targets, new Uint8Array(30), constraints, 2);
    expect([steps, optimal]).toEqual([2, false]);
    for (const c of constraints) expect(places[c.right]! - places[c.left]!).toBeGreaterThanOrEqual(c.gap - 1e-7);
  });
});
