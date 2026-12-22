import { pointInRings, regionArea } from "@mark1russell7/layout-contract";
import { mulberry32 } from "@mark1russell7/rigor-generators";
import { describe, expect, it } from "vitest";
import { collisionShape, shapesOverlap } from "./collision.ts";
import type { Region } from "./contract.ts";
import type { Corner } from "./convex.ts";
import { insideNoFit, noFit, type NoFit } from "./no-fit.ts";

const rect = (w: number, h: number): Region => ({ kind: "rect", x: 0, y: 0, w, h });
const polygon = (points: readonly Corner[], holes?: readonly Corner[][]): Region => (holes === undefined ? { kind: "polygon", points } : { kind: "polygon", points, holes });

/** This function gives a star with 3 to 10 points. With `whole`, each corner is a whole number, so many sides are on one line. */
function star(r: () => number, whole: boolean): Region {
  const n = 3 + Math.floor(r() * 8);
  const points = Array.from({ length: n }, (_, i): Corner => {
    const angle = ((i + 0.5 * r()) * 2 * Math.PI) / n;
    const radius = 3 + 7 * r();
    const [x, y] = [10 + radius * Math.cos(angle), 10 + radius * Math.sin(angle)];
    return whole ? [Math.round(x), Math.round(y)] : [x, y];
  });
  return polygon(points);
}

/** This function gives an L, a T, a U, a comb or a frame with whole corners. Its sides are on the axes. */
function block(r: () => number): Region {
  const k = Math.floor(r() * 5);
  const a = 1 + Math.floor(r() * 3);
  const b = 1 + Math.floor(r() * 3);
  if (k === 0) return polygon([[0, 0], [a + b, 0], [a + b, a], [a, a], [a, a + b], [0, a + b]]);
  if (k === 1) return polygon([[0, 0], [2 * a + b, 0], [2 * a + b, b], [a + b, b], [a + b, 4], [a, 4], [a, b], [0, b]]);
  if (k === 2) return polygon([[0, 0], [a, 0], [a, 3], [a + b, 3], [a + b, 0], [2 * a + b, 0], [2 * a + b, 3 + a], [0, 3 + a]]);
  if (k === 3) return polygon([[0, 0], [7, 0], [7, 4], [6, 4], [6, 1], [4, 1], [4, 4], [3, 4], [3, 1], [1, 1], [1, 4], [0, 4]]);
  return polygon([[0, 0], [2 + a, 0], [2 + a, 2 + b], [0, 2 + b]], [[[1, 1], [1 + a, 1], [1 + a, 1 + b], [1, 1 + b]]]);
}

/** This function tells if a place is in an outline, by the even-odd rule. */
function inOutlines(n: NoFit, x: number, y: number): boolean {
  return n.outlines.some((o) => pointInRings(x, y, [o.points, ...(o.holes ?? [])]));
}

/** This function gives the box around the sums. */
function boxOf(n: NoFit): [number, number, number, number] {
  const all = n.parts.flat();
  return [Math.min(...all.map((p) => p[0])), Math.min(...all.map((p) => p[1])), Math.max(...all.map((p) => p[0])), Math.max(...all.map((p) => p[1]))];
}

describe("noFit", () => {
  it.each([["free stars", (r: () => number) => star(r, false)], ["stars with whole corners", (r: () => number) => star(r, true)], ["blocks", block]] as const)("agrees with the overlap test on %s", (_, make) => {
    const r = mulberry32(11);
    let wrong = 0;
    let inside = 0;
    let tested = 0;
    for (let i = 0; i < 150; i++) {
      const [a, b] = [make(r), make(r)];
      const n = noFit(a, b);
      const [sa, sb] = [collisionShape(a), collisionShape(b)];
      const [x0, y0, x1, y1] = boxOf(n);
      for (let k = 0; k < 200; k++) {
        const [x, y] = [x0 + r() * (x1 - x0), y0 + r() * (y1 - y0)];
        const hit = shapesOverlap({ shape: sa, x: 0, y: 0 }, { shape: sb, x, y });
        expect(insideNoFit(n, x, y)).toBe(hit);
        // A place nearer to the border than the tolerance has no clear answer
        if (hit !== shapesOverlap({ shape: sa, x: 0, y: 0 }, { shape: sb, x, y }, 1e-4)) continue;
        tested++;
        if (hit) inside++;
        if (inOutlines(n, x, y) !== hit) wrong++;
      }
    }
    expect(wrong).toBe(0);
    expect(inside).toBeGreaterThan(tested / 4);
    expect(tested - inside).toBeGreaterThan(tested / 20);
  });

  it("gives the box of the sums for two boxes", () => {
    expect(noFit(rect(4, 2), rect(1, 3)).outlines).toEqual([polygon([[-1, -3], [4, -3], [4, 2], [-1, 2]])]);
  });

  it("gives a hole for a shape that has room inside a frame", () => {
    const frame = polygon([[0, 0], [6, 0], [6, 6], [0, 6]], [[[1, 1], [5, 1], [5, 5], [1, 5]]]);
    const n = noFit(frame, rect(1, 2));
    expect(n.outlines).toHaveLength(1);
    expect(n.outlines[0]!.holes).toHaveLength(1);
    // The box moves in 3 by 2 in the room of 4 by 4
    expect(regionArea(n.outlines[0]!)).toBeCloseTo(7 * 8 - 3 * 2, 9);
    expect(n.slits).toEqual([]);
    expect(n.points).toEqual([]);
  });

  it("gives a slit for a box that fits a slot exactly, and a point for a box that fills a hole", () => {
    const frame = polygon([[0, 0], [6, 0], [6, 6], [0, 6]], [[[1, 1], [5, 1], [5, 5], [1, 5]]]);
    const slot = noFit(frame, rect(4, 1));
    expect(slot.slits).toHaveLength(1);
    expect(slot.slits[0]!.toSorted((a, b) => a[1] - b[1])).toEqual([[1, 1], [1, 4]]);
    expect(slot.outlines[0]!.holes).toBeUndefined();
    expect(insideNoFit(slot, 1, 2)).toBe(false);
    expect(insideNoFit(slot, 1.001, 2)).toBe(true);
    const full = noFit(frame, rect(4, 4));
    expect(full.points).toEqual([[1, 1]]);
    expect(full.slits).toEqual([]);
    expect(insideNoFit(full, 1, 1)).toBe(false);
    expect(insideNoFit(full, 1, 1.001)).toBe(true);
  });

  it("gives nothing for a shape with no area", () => {
    expect(noFit(rect(0, 1), rect(1, 1))).toEqual({ parts: [], outlines: [], slits: [], points: [] });
  });

  it("keeps a circle free at each place outside the polygon", () => {
    const r = mulberry32(12);
    const circle: Region = { kind: "circle", cx: 0, cy: 0, r: 2 };
    const l = block(() => 0);
    const n = noFit(l, circle);
    for (let k = 0; k < 2000; k++) {
      const [x, y] = [r() * 10 - 4, r() * 10 - 4];
      if (!insideNoFit(n, x, y)) expect(shapesOverlap({ shape: collisionShape(l), x: 0, y: 0 }, { shape: collisionShape(circle), x, y })).toBe(false);
    }
  });
});
