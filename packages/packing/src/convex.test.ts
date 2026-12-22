import { regionArea } from "@mark1russell7/layout-contract";
import { mulberry32 } from "@mark1russell7/rigor-generators";
import { describe, expect, it } from "vitest";
import type { Region } from "./contract.ts";
import { convexParts, minkowskiSum, reflected, type Corner } from "./convex.ts";

/** This function gives the signed area of a ring. */
function area(ring: readonly Corner[]): number {
  return ring.reduce((sum, [x, y], i) => sum + (x * ring[(i + 1) % ring.length]![1] - ring[(i + 1) % ring.length]![0] * y) / 2, 0);
}

/** This function tells if each turn of a ring goes to the left, up to a float step. */
function convex(ring: readonly Corner[]): boolean {
  return ring.every((a, i) => {
    const b = ring[(i + 1) % ring.length]!;
    const c = ring[(i + 2) % ring.length]!;
    return (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]) >= -1e-9;
  });
}

/** This function gives a made-up star with 5 to 12 points, and with a hole in one of two cases. */
function star(r: () => number): Region {
  const n = 5 + Math.floor(r() * 8);
  const ring = (size: number, low: number): Corner[] =>
    Array.from({ length: n }, (_, i): Corner => {
      const angle = ((i + 0.6 * r()) * 2 * Math.PI) / n;
      const radius = size * (low + (1 - low) * r());
      return [10 + radius * Math.cos(angle), 10 + radius * Math.sin(angle)];
    });
  const points = ring(10, 0.5);
  return { kind: "polygon", points, ...(r() < 0.5 ? { holes: [ring(2, 0.4)] } : {}) };
}

describe("convexParts", () => {
  it("gives convex parts with a positive area, and their sum is the area of the region", () => {
    const r = mulberry32(1);
    for (let i = 0; i < 300; i++) {
      const region = star(r);
      const parts = convexParts(region);
      expect(parts.every((p) => area(p) > 0 && convex(p))).toBe(true);
      expect(parts.reduce((sum, p) => sum + area(p), 0)).toBeCloseTo(regionArea(region), 8);
    }
  });

  it("gives few parts for the common shapes", () => {
    const l: Region = { kind: "polygon", points: [[0, 0], [2, 0], [2, 1], [1, 1], [1, 3], [0, 3]] };
    const ring: Region = { kind: "polygon", points: [[0, 0], [3, 0], [3, 3], [0, 3]], holes: [[[1, 1], [2, 1], [2, 2], [1, 2]]] };
    expect(convexParts({ kind: "rect", x: 1, y: 2, w: 3, h: 4 })).toEqual([[[1, 2], [4, 2], [4, 6], [1, 6]]]);
    expect(convexParts(l)).toHaveLength(2);
    expect(convexParts(ring)).toHaveLength(4);
    expect(convexParts({ kind: "polygon", points: [[0, 0], [0, 2], [2, 0]] })).toHaveLength(1);
  });

  it("joins the trapezoids of a polygon that is convex but for one corner", () => {
    // Six lines through the corners, and only the corner at 5, 5 is concave
    const dart: Region = { kind: "polygon", points: [[0, 0], [5, 5], [10, 1], [11, 8], [5, 12], [-1, 9]] };
    expect(convexParts(dart).length).toBeLessThanOrEqual(3);
  });

  it("puts a circle and an ellipse inside their polygon", () => {
    const [part] = convexParts({ kind: "ellipse", cx: 3, cy: 4, rx: 2, ry: 1 });
    expect(part).toHaveLength(32);
    expect(area(part!)).toBeGreaterThan(2 * Math.PI);
    expect(area(part!)).toBeLessThan(2 * Math.PI * 1.005);
  });

  it("gives no part for a region with no area, and refuses a number that is not finite", () => {
    expect(convexParts({ kind: "rect", x: 0, y: 0, w: 0, h: 4 })).toEqual([]);
    expect(convexParts({ kind: "polygon", points: [] })).toEqual([]);
    expect(() => convexParts({ kind: "rect", x: Number.NaN, y: 0, w: 1, h: 4 })).toThrow(RangeError);
  });
});

describe("minkowskiSum", () => {
  it("gives the sum of two boxes, and one side for two sides with one direction", () => {
    const box = (w: number, h: number): Corner[] => [[0, 0], [w, 0], [w, h], [0, h]];
    expect(minkowskiSum(box(1, 2), box(3, 4))).toEqual(box(4, 6));
    expect(minkowskiSum(box(1, 2), reflected(box(1, 2)))).toEqual([[-1, -2], [1, -2], [1, 2], [-1, 2]]);
  });

  it("gives a convex ring that holds each sum of two corners and has no other corner", () => {
    const r = mulberry32(2);
    for (let i = 0; i < 200; i++) {
      const [a] = convexParts(star(r));
      const [b] = convexParts(star(r));
      const sum = minkowskiSum(a!, b!);
      const all = a!.flatMap((p) => b!.map((q): Corner => [p[0] + q[0], p[1] + q[1]]));
      expect(convex(sum)).toBe(true);
      expect(sum.every(([x, y]) => all.some((p) => p[0] === x && p[1] === y))).toBe(true);
      const outside = all.some(([x, y]) => sum.some(([ax, ay], k) => {
        const [bx, by] = sum[(k + 1) % sum.length]!;
        return ((bx - ax) * (y - ay) - (by - ay) * (x - ax)) / Math.hypot(bx - ax, by - ay) < -1e-9;
      }));
      expect(outside).toBe(false);
    }
  });
});
