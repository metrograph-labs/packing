// The smallest enclosing circle of roadmap item k93.
import { describe, expect, it } from "vitest";
import { enclosingCircle, type PlaneCircle } from "./enclosing-circle.ts";
import { mulberry32 } from "@mark1russell7/packing";

/** This function gives the smallest radius over a fine search of the center. It is an upper bound with no part of the function in it. */
function searched(circles: readonly PlaneCircle[]): number {
  const reach = (x: number, y: number): number => Math.max(...circles.map((c) => Math.hypot(c.cx - x, c.cy - y) + c.r));
  let x = 0;
  let y = 0;
  let best = reach(0, 0);
  // The reach is convex in the center, so a pattern search ends at the smallest one.
  for (let step = 64; step > 1e-9; ) {
    let moved = false;
    for (let k = 0; k < 16; k++) {
      const a = (k * Math.PI) / 8;
      const r = reach(x + step * Math.cos(a), y + step * Math.sin(a));
      if (r < best) {
        best = r;
        x += step * Math.cos(a);
        y += step * Math.sin(a);
        moved = true;
        break;
      }
    }
    if (!moved) step /= 2;
  }
  return best;
}

const inside = (big: PlaneCircle, circles: readonly PlaneCircle[]): boolean => circles.every((c) => Math.hypot(c.cx - big.cx, c.cy - big.cy) + c.r <= big.r * (1 + 1e-12));

describe("the smallest enclosing circle", () => {
  it("gives the known circles", () => {
    expect(enclosingCircle([])).toEqual({ cx: 0, cy: 0, r: 0 });
    expect(enclosingCircle([{ cx: 3, cy: 4, r: 2 }])).toEqual({ cx: 3, cy: 4, r: 2 });
    // One circle has the other one in it
    expect(enclosingCircle([{ cx: 0, cy: 0, r: 5 }, { cx: 1, cy: 1, r: 1 }])).toEqual({ cx: 0, cy: 0, r: 5 });
    expect(enclosingCircle([{ cx: 0, cy: 0, r: 1 }, { cx: 4, cy: 0, r: 1 }])).toEqual({ cx: 2, cy: 0, r: 3 });
    // Three equal circles that touch: 1 + 2 / sqrt(3)
    const three = enclosingCircle([{ cx: 0, cy: 0, r: 1 }, { cx: 2, cy: 0, r: 1 }, { cx: 1, cy: Math.sqrt(3), r: 1 }]);
    expect(three.r).toBeCloseTo(1 + 2 / Math.sqrt(3), 12);
  });

  it("has each circle in it, and its radius is the radius of a search, for each seed", () => {
    const rng = mulberry32(3);
    for (let k = 0; k < 60; k++) {
      const circles = Array.from({ length: 1 + Math.floor(rng() * 12) }, () => ({ cx: 100 * rng(), cy: 100 * rng(), r: 30 * rng() * rng() }));
      const got = enclosingCircle(circles, k);
      expect(inside(got, circles)).toBe(true);
      expect(got.r).toBeLessThanOrEqual(searched(circles) + 1e-6);
      expect(enclosingCircle(circles, k + 1).r).toBeCloseTo(got.r, 8);
    }
  });

  it("takes centers on one line, equal circles and radii of 0", () => {
    const line = Array.from({ length: 9 }, (_, i) => ({ cx: i, cy: 2 * i, r: i % 3 }));
    expect(inside(enclosingCircle(line), line)).toBe(true);
    expect(enclosingCircle(line).r).toBeCloseTo((Math.hypot(8, 16) + 0 + 2) / 2, 0);
    const same = Array.from({ length: 5 }, () => ({ cx: 1, cy: 1, r: 1 }));
    expect(enclosingCircle(same)).toEqual({ cx: 1, cy: 1, r: 1 });
    const points = [{ cx: 0, cy: 0, r: 0 }, { cx: 1, cy: 0, r: 0 }, { cx: 0, cy: 1, r: 0 }, { cx: 1, cy: 1, r: 0 }];
    expect(enclosingCircle(points).r).toBeCloseTo(Math.SQRT1_2, 12);
  });

  it("refuses a radius below 0 and a center that is not finite", () => {
    expect(() => enclosingCircle([{ cx: 0, cy: 0, r: -1 }])).toThrow(RangeError);
    expect(() => enclosingCircle([{ cx: Number.NaN, cy: 0, r: 1 }])).toThrow(RangeError);
  });
});
