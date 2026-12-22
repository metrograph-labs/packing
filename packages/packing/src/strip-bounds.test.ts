// Reverse-Fit and Steinberg of roadmap item k52. Each test uses made-up inputs.
import { describe, expect, it } from "vitest";
import { checkHard, exactStrip, mulberry32, perfectCutOf, reverseFit, REVERSE_FIT_STAGE, steinbergHeight, steinbergStrip, STEINBERG_STAGE, type PackInput, type PackOutput } from "@mark1russell7/packing";

const strip = (W: number, sizes: readonly (readonly [number, number])[]): PackInput => ({
  container: { fixed: "width", w: W },
  items: sizes.map(([w, h], i) => ({ id: `i${i}`, w, h })),
});
const clean = (input: PackInput, output: PackOutput): boolean => Object.values(checkHard(input, output)).every((v) => v === 0);
const measureOf = (output: PackOutput, name: string): number => Number(output.trace?.[0]?.measures?.[name]);

/** This function gives a made-up strip of whole sizes. Small sides are more frequent. */
function drawn(seed: number, count: number, W: number, H: number): PackInput {
  const r = mulberry32(seed);
  return strip(W, Array.from({ length: count }, () => [1 + Math.floor(r() * r() * W), 1 + Math.floor(r() * r() * H)] as const));
}

const PACKERS = { reverseFit, steinbergStrip };

describe.each(Object.entries(PACKERS))("%s", (name, pack) => {
  it("keeps the bound of two times the optimum on 400 perfect cuts", () => {
    for (let seed = 0; seed < 400; seed++) {
      const { w, h, pieces } = perfectCutOf(seed, { cut: seed % 2 === 0 ? "free" : "guillotine", count: 5 + (seed % 40), containerSize: "freeHeight" });
      const input: PackInput = { container: { fixed: "width", w }, items: pieces.map((p) => ({ id: p.id, w: p.w, h: p.h })) };
      const output = pack(input);
      expect(clean(input, output), `seed ${seed}`).toBe(true);
      expect(output.size.h, `seed ${seed}`).toBeLessThanOrEqual(2 * h + 1e-9);
    }
  });

  it("keeps the bound on small inputs with a proved optimum", () => {
    let proved = 0;
    for (let seed = 0; seed < 200; seed++) {
      const input = drawn(seed, 3 + (seed % 5), 6 + (seed % 9), 12);
      const exact = exactStrip(input, { nodeLimit: 5000 });
      if (exact.status !== "optimal") continue;
      proved++;
      const output = pack(input);
      expect(clean(input, output), `seed ${seed}`).toBe(true);
      expect(output.size.h).toBeGreaterThanOrEqual(exact.height!);
      expect(output.size.h).toBeLessThanOrEqual(2 * exact.height! + 1e-9);
    }
    expect(proved).toBeGreaterThan(150);
  });

  it("gives the same layout two times, and accepts one item and no items", () => {
    const input = drawn(7, 40, 50, 30);
    expect(pack(input)).toEqual(pack(input));
    expect(pack(strip(10, [[10, 7]])).size.h).toBe(7);
    expect(pack(strip(10, [])).size.h).toBe(0);
  });

  it("refuses an input that is not a plain strip", () => {
    expect(() => pack({ container: { fixed: "width", w: 10 }, items: [{ id: "a", w: 11, h: 1 }] })).toThrow(`${name}: item a is wider than the strip`);
    expect(() => pack({ container: { fixed: "width", w: 10 }, gap: 1, items: [] })).toThrow(RangeError);
  });
});

describe("the steps of reverseFit", () => {
  it("lets the reverse level fall onto the first level", () => {
    // The first level is i0 and i1. The item i2 hangs at the right edge, and it falls onto i1.
    const output = reverseFit(strip(10, [[5, 6], [4, 3], [5, 2]]));
    expect(output.placements).toEqual([{ id: "i0", x: 0, y: 0 }, { id: "i1", x: 5, y: 0 }, { id: "i2", x: 5, y: 3 }]);
    expect(output.trace?.[0]).toMatchObject({ id: REVERSE_FIT_STAGE, measures: { "level.count": 2, "fall.first": 3, "fall.more": 0 } });
  });

  it("moves the last item to the left, and lets the other items fall more", () => {
    // The first level is i0 to i3. The items i4 and i5 hang at the right edge, and i5 touches i0. The item i4 then falls onto i3.
    const output = reverseFit(strip(12, [[5, 10], [3, 4], [3, 4], [4, 3], [5, 3]]));
    expect(measureOf(output, "fall.more")).toBeGreaterThan(0);
    expect(clean(strip(12, [[5, 10], [3, 4], [3, 4], [4, 3], [5, 3]]), output)).toBe(true);
    expect(output.size.h).toBe(10);
  });
});

describe("steinbergHeight", () => {
  it("gives the least height that the theorem accepts", () => {
    const accepts = (sizes: readonly { w: number; h: number }[], u: number, v: number): boolean => {
      const a = Math.max(...sizes.map((s) => s.w));
      const b = Math.max(...sizes.map((s) => s.h));
      const area = sizes.reduce((sum, s) => sum + s.w * s.h, 0);
      return a <= u && b <= v + 1e-9 && 2 * area <= u * v - Math.max(0, 2 * a - u) * Math.max(0, 2 * b - v) + 1e-9;
    };
    for (let seed = 0; seed < 300; seed++) {
      const sizes = drawn(seed, 1 + (seed % 12), 20, 30).items;
      const v = steinbergHeight(sizes, 20);
      expect(accepts(sizes, 20, v), `seed ${seed}`).toBe(true);
      expect(accepts(sizes, 20, v * 0.999), `seed ${seed}`).toBe(false);
    }
  });

  it("holds each layout, and the trace gives it", () => {
    for (let seed = 0; seed < 300; seed++) {
      const input = drawn(seed, 1 + (seed % 60), 40, 25);
      const output = steinbergStrip(input);
      expect(output.trace?.[0]?.id).toBe(STEINBERG_STAGE);
      expect(output.size.h).toBeLessThanOrEqual(measureOf(output, "region.height") + 1e-9);
      expect(measureOf(output, "region.height")).toBeCloseTo(steinbergHeight(input.items, 40), 9);
    }
  });
});
