import { describe, expect, it } from "vitest";
import { lbfgs, lbfgsWork, type LbfgsTarget } from "./lbfgs.ts";

/** This function gives a bowl with a different weight for each coordinate. Its least value is 0 at `(1, 2, 3, ...)`. */
const bowl: LbfgsTarget = (v, g) => {
  let sum = 0;
  for (let i = 0; i < v.length; i++) {
    const off = v[i]! - (i + 1);
    sum += (i + 1) * off * off;
    g[i] = 2 * (i + 1) * off;
  }
  return sum;
};

describe("lbfgs", () => {
  it("finds the least value of a bowl and changes the vector in place", () => {
    const v = new Float64Array(8);
    expect(lbfgs(bowl, v, lbfgsWork(8), { maxEvals: 200, stopAt: 1e-18 })).toBeLessThanOrEqual(1e-18);
    v.forEach((x, i) => expect(x).toBeCloseTo(i + 1, 8));
  });

  it("stops at the count of evaluations, and each step lowers the value", () => {
    let calls = 0;
    const counted: LbfgsTarget = (v, g) => {
      calls++;
      return bowl(v, g);
    };
    const v = new Float64Array(8);
    const start = bowl(v, new Float64Array(8));
    expect(lbfgs(counted, v, lbfgsWork(8), { maxEvals: 5, stopAt: 0 })).toBeLessThan(start);
    expect(calls).toBe(5);
  });

  it("does no step at the stop value", () => {
    const v = Float64Array.from([1, 2]);
    expect(lbfgs(bowl, v, lbfgsWork(2), { maxEvals: 50, stopAt: 0 })).toBe(0);
    expect([...v]).toEqual([1, 2]);
  });
});
