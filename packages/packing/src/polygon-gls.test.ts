import { describe, expect, it } from "vitest";
import { auditShapes } from "../bench/nofit-audit.ts";
import { rasterFamily } from "../bench/raster-nofit.ts";
import type { Item, PackInput, PackOutput } from "./contract.ts";
import { packPolygonBlf } from "./polygon-blf.ts";
import { packPolygonGls, POLYGON_GLS_STAGE } from "./polygon-gls.ts";

// The overlap minimization of roadmap item k96. Made-up inputs only.

const box = (id: string, w: number, h: number, more: Partial<Item> = {}): Item => ({ id, w, h, ...more });
const stage = (output: PackOutput): Readonly<Record<string, number>> => output.trace!.find((t) => t.id === POLYGON_GLS_STAGE)!.measures!;
const valid = (input: PackInput, output: PackOutput): void => {
  const { overlaps, over } = auditShapes(input, output);
  expect(overlaps).toBe(0);
  expect(over).toBeLessThanOrEqual(1e-9);
};

describe("packPolygonGls", () => {
  it("makes the first layout shorter with no overlap", () => {
    let shorter = 0;
    for (let seed = 1; seed <= 5; seed++) {
      const input = rasterFamily(seed, 12);
      const first = packPolygonBlf(input, { trials: 2, seed });
      const output = packPolygonGls(input, { trials: 2, seed, passes: 60 });
      valid(input, output);
      expect(output.overflow).toEqual([]);
      expect(stage(output)["gls.firstLength"]).toBeCloseTo(first.size.h, 9);
      expect(output.size.h).toBeLessThanOrEqual(first.size.h);
      if (output.size.h < first.size.h * 0.995) shorter++;
    }
    expect(shorter).toBeGreaterThanOrEqual(4);
  });

  it("gives the first layout with no pass, and it is not longer with more passes", () => {
    const input = rasterFamily(4, 12);
    const none = packPolygonGls(input, { passes: 0, trials: 2 });
    expect(none.placements).toEqual(packPolygonBlf(input, { trials: 2 }).placements);
    const heights = [0, 20, 60].map((passes) => packPolygonGls(input, { passes, trials: 2 }).size.h);
    expect(heights).toEqual(heights.toSorted((a, b) => b - a));
    expect(stage(packPolygonGls(input, { passes: 20, trials: 2 }))["gls.passes"]).toBeLessThanOrEqual(20);
  });

  it("puts in the shapes that the first layout left out of a container of fixed size", () => {
    let more = 0;
    for (let seed = 1; seed <= 5; seed++) {
      const wide = rasterFamily(seed, 12);
      const h = packPolygonBlf(wide, { trials: 1, seed }).size.h * 0.93;
      const input: PackInput = { ...wide, container: { fixed: "size", w: wide.container.w!, h } };
      const first = packPolygonBlf(input, { trials: 1, seed });
      const output = packPolygonGls(input, { trials: 1, seed, passes: 80 });
      valid(input, output);
      expect(output.size).toEqual({ w: wide.container.w, h });
      expect(output.placements.length + output.overflow.length).toBe(12);
      expect(output.overflow.length).toBeLessThanOrEqual(first.overflow.length);
      more += first.overflow.length - output.overflow.length;
    }
    expect(more).toBeGreaterThan(0);
  });

  it("keeps an obstacle, a locked item and the inset", () => {
    const base = rasterFamily(3, 10);
    const input: PackInput = {
      container: { ...base.container, inset: 1 },
      items: [box("lock", 5, 5, { locked: true, x: 8, y: 3 }), ...base.items],
      obstacles: [{ id: "o", region: { kind: "polygon", points: [[18, 4], [24, 4], [21, 9]] } }],
    };
    const output = packPolygonGls(input, { trials: 2, passes: 40 });
    expect(output.placements[0]).toEqual({ id: "lock", x: 8, y: 3 });
    valid(input, output);
  });

  it("stops at the tallest shape, and a turned shape that has no more room turns back", () => {
    const input: PackInput = { container: { fixed: "width", w: 12 }, items: [box("a", 3, 8, { turnable: true }), box("b", 3, 8, { turnable: true }), box("c", 2, 2)] };
    const output = packPolygonGls(input, { trials: 1, passes: 40 });
    valid(input, output);
    expect(output.size.h).toBeLessThanOrEqual(packPolygonBlf(input, { trials: 1 }).size.h);
    expect(packPolygonGls({ container: { fixed: "width", w: 12 }, items: [box("a", 3, 8)] }).size.h).toBe(8);
  });

  it("gives the same output two times, and it refuses an input that it cannot pack", () => {
    const input = rasterFamily(6, 10);
    expect(packPolygonGls(input, { passes: 20, trials: 2, seed: 5 })).toEqual(packPolygonGls(input, { passes: 20, trials: 2, seed: 5 }));
    expect(packPolygonGls({ container: { fixed: "width", w: 5 }, items: [] }).size).toEqual({ w: 5, h: 0 });
    expect(() => packPolygonGls(input, { passes: -1 })).toThrow(/passes/);
    expect(() => packPolygonGls(input, { trials: 0 })).toThrow(/trials/);
    expect(() => packPolygonGls({ ...input, gap: 1 })).toThrow(RangeError);
  });
});
