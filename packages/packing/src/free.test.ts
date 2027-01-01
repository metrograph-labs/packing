import { describe, it, expect } from "vitest";
import { aspectError, pack, packFree, packWith, Rect, type PackInput } from "@mark1russell7/packing";
import { mulberry32 as random } from "@mark1russell7/rigor-generators";

/** This helper makes a Rect with a given size. */
const rect = (w: number, h: number): Rect => {
  const r = new Rect();
  r.size.set(w, h);
  return r;
};

/** This helper tells if two rects overlap. Two rects with a common edge do not overlap. */
const overlaps = (a: Rect, b: Rect): boolean =>
  a.position.x < b.right() && b.position.x < a.right() && a.position.y < b.bottom() && b.position.y < a.bottom();

const noOverlap = (rects: Rect[]): boolean => rects.every((a, i) => rects.slice(i + 1).every((b) => !overlaps(a, b)));

describe("aspectError", () => {
  it("is 0 at the target and the same for a double and a half", () => {
    expect(aspectError(10, 10)).toBe(0);
    expect(aspectError(20, 10, 2)).toBe(0);
    expect(aspectError(20, 10)).toBeCloseTo(aspectError(10, 20));
    expect(aspectError(0, 10)).toBe(Infinity);
  });
});

describe("packFree", () => {
  it("packs 16 unit squares into a 4 by 4 square", () => {
    const rects = Array.from({ length: 16 }, () => rect(10, 10));
    const result = packFree(rects, new Rect(), { strategy: "shelf" });
    expect([result.outer.size.x, result.outer.size.y]).toEqual([40, 40]);
    expect(result.fill).toBe(1);
    expect(result.aspectError).toBe(0);
    expect(noOverlap(rects)).toBe(true);
  });

  it("follows the target aspect", () => {
    const rects = Array.from({ length: 16 }, () => rect(10, 10));
    const wide = packFree(rects, new Rect(), { strategy: "shelf", aspect: 4 });
    expect([wide.outer.size.x, wide.outer.size.y]).toEqual([80, 20]);
    const tall = packFree(rects, new Rect(), { strategy: "shelf", aspect: 0.25 });
    expect([tall.outer.size.x, tall.outer.size.y]).toEqual([20, 80]);
  });

  it("is not worse than the fixed rule of pack, for each strategy, on 100 random inputs", () => {
    for (const strategy of ["rows", "skyline", "shelf"] as const) {
      for (let seed = 1; seed <= 100; seed++) {
        const next = random(seed);
        const sizes = Array.from({ length: 2 + Math.floor(next() * 30) }, () => [
          1 + Math.floor(next() * 60),
          1 + Math.floor(next() * 60),
        ]);
        const free = sizes.map(([w, h]) => rect(w!, h!));
        const result = packFree(free, new Rect(), { strategy });
        const fixed = sizes.map(([w, h]) => rect(w!, h!));
        const outer = pack(fixed, new Rect(), { strategy });
        const fixedW = Rect.maxRight(fixed);
        const fixedH = Rect.maxBottom(fixed);
        const fixedObjective = fixedW * fixedH * (1 + aspectError(fixedW, fixedH));
        expect(result.objective, `${strategy} seed ${seed}`).toBeLessThanOrEqual(fixedObjective + 1e-9);
        expect(free.every((r) => r.wasPacked), `${strategy} seed ${seed}`).toBe(true);
        expect(noOverlap(free), `${strategy} seed ${seed}`).toBe(true);
        expect(result.outer.size.x).toBe(Rect.maxRight(free));
        expect(outer.size.x).toBeGreaterThan(0);
      }
    }
  });

  it("gives each width it tried, and the same result at each run", () => {
    const make = () => Array.from({ length: 30 }, (_, i) => rect(5 + ((i * 13) % 31), 5 + ((i * 7) % 23)));
    const a = packFree(make(), new Rect(), { strategy: "skyline", aspect: 1.6 });
    const b = packFree(make(), new Rect(), { strategy: "skyline", aspect: 1.6 });
    expect(a.tried.length).toBeGreaterThan(10);
    expect(a.tried).toEqual(b.tried);
    expect(a.objective).toBe(Math.min(...a.tried.map((t) => t.objective)));
  });

  it("with an aspect weight of 0, takes the smallest area", () => {
    const rects = [rect(30, 10), rect(30, 10), rect(30, 10)];
    const result = packFree(rects, new Rect(), { strategy: "shelf", aspectWeight: 0 });
    expect(result.area).toBe(900);
    expect(result.fill).toBe(1);
  });

  it("keeps a locked rect in place, and keeps the input order with the shelf strategy", () => {
    const pin = rect(20, 20);
    pin.position.set(0, 0);
    pin.locked = true;
    const ranked = Array.from({ length: 12 }, (_, i) => rect(10 + (i % 3) * 5, 10));
    packFree([pin, ...ranked], new Rect(), { strategy: "shelf", sortOrder: "input" });
    expect([pin.position.x, pin.position.y]).toEqual([0, 0]);
    expect(noOverlap([pin, ...ranked])).toBe(true);
    for (let i = 1; i < ranked.length; i++) {
      const [a, b] = [ranked[i - 1]!, ranked[i]!];
      expect(b.position.y > a.position.y || (b.position.y === a.position.y && b.position.x >= a.right())).toBe(true);
    }
  });

  it.each([Infinity, -Infinity, NaN, 1e300, 513, 1, 0, -4, 12.5])("throws a RangeError for %s samples", (samples) => {
    // With Infinity, the first pass did not end. With NaN, the search packed nothing and gave no error.
    expect(() => packFree([rect(10, 10)], new Rect(), { samples })).toThrow(RangeError);
    const input: PackInput = { container: { fixed: "none" }, items: [{ id: "a", w: 10, h: 10 }] };
    for (const id of ["rows", "skyline", "shelf", "maxrects", "guillotine", "bottom-left", "best-fit"]) expect(() => packWith(id, input, { samples }), id).toThrow(/"samples" is a whole number from 2 to 512/);
  });

  it("finds the square of 16 small squares, as for the same squares times 8", () => {
    for (const side of [0.01, 0.125, 1]) {
      const input: PackInput = { container: { fixed: "none" }, items: Array.from({ length: 16 }, (_, i) => ({ id: `i${i}`, w: side, h: side })) };
      const { size } = packWith("rows", input);
      expect(size.w, `side ${side}`).toBeCloseTo(4 * side, 9);
      expect(size.h, `side ${side}`).toBeCloseTo(4 * side, 9);
    }
  });

  it("places each box when the widest one needs a cell more than its width", () => {
    // `skyline` packs in whole cells. Thus the first tried width does not hold the widest box, and that try has the smallest area
    for (const side of [0.125, 0.6, 50.4]) {
      const input: PackInput = { container: { fixed: "none" }, items: Array.from({ length: 16 }, (_, i) => ({ id: `i${i}`, w: side, h: side })) };
      const { placements, overflow } = packWith("skyline", input);
      expect(placements.length, `side ${side}`).toBe(16);
      expect(overflow, `side ${side}`).toEqual([]);
    }
  });

  it("tries the same widths times the factor for boxes that can turn, with a whole width and another height", () => {
    const widths = (factor: number): number[] => {
      const rects = Array.from({ length: 12 }, (_, i) => {
        const rect = new Rect<number>();
        rect.size.set((4 + (i % 5)) * factor, (4.5 + (i % 3)) * factor);
        return rect;
      });
      return packFree(rects, new Rect<number>(), { strategy: "maxrects", turnable: new Set(rects) }).tried.map((t) => t.width / factor);
    };
    const one = widths(1);
    const half = widths(0.5);
    expect(half.length).toBe(one.length);
    for (const [i, w] of one.entries()) expect(half[i]).toBeCloseTo(w, 9);
  });

  it("gives the chosen width, and it is the width of one try", () => {
    const rects = Array.from({ length: 12 }, (_, i) => {
      const rect = new Rect<number>();
      rect.size.set(10 + i, 20 - i);
      return rect;
    });
    const { tried, width, objective, outer } = packFree(rects, new Rect<number>(), { strategy: "rows" });
    const own = tried.filter((t) => t.width === width);
    expect(own.length).toBe(1);
    expect(own[0]).toMatchObject({ objective, contentWidth: outer.size.x, contentHeight: outer.size.y, placed: 12 });
  });

  // Each factor is exact in binary, so the sizes have no rounding error. A rounding error can turn a tie of a placement rule.
  it.each([0.125, 0.375, 2.75])("gives the placements times the factor for the input times %s", (factor) => {
    for (const [n, seed] of [[9, 1], [24, 5], [40, 11]] as const) {
      const items = Array.from({ length: n }, (_, i) => ({ id: `i${i}`, w: 5 + ((i * 13 * seed) % 31), h: 5 + ((i * 7 * seed) % 23) }));
      const at = (f: number): PackInput => ({ container: { fixed: "none" }, items: items.map((item) => ({ ...item, w: item.w * f, h: item.h * f })) });
      // `skyline` is not in this list. It packs in cells of one unit, so its packs at one width depend on the unit.
      for (const id of ["rows", "shelf", "maxrects", "guillotine", "bottom-left", "best-fit"]) {
        const one = packWith(id, at(1));
        const scaled = packWith(id, at(factor));
        const label = `${id}, ${n} items`;
        expect(scaled.size.w / factor, label).toBeCloseTo(one.size.w, 6);
        expect(scaled.size.h / factor, label).toBeCloseTo(one.size.h, 6);
        for (const [i, p] of one.placements.entries()) {
          expect(scaled.placements[i]!.id, label).toBe(p.id);
          expect(scaled.placements[i]!.x / factor, label).toBeCloseTo(p.x, 6);
          expect(scaled.placements[i]!.y / factor, label).toBeCloseTo(p.y, 6);
        }
      }
    }
  });

  it("takes the two ends of the range of samples", () => {
    const make = () => Array.from({ length: 30 }, (_, i) => rect(5 + ((i * 13) % 31), 5 + ((i * 7) % 23)));
    expect(packFree(make(), new Rect(), { samples: 2 }).tried).toHaveLength(2);
    expect(packFree(make(), new Rect(), { samples: 512 }).tried.length).toBeLessThanOrEqual(768);
  });

  it("gives an empty result for no rects", () => {
    const result = packFree([], new Rect());
    expect([result.outer.size.x, result.outer.size.y, result.area, result.tried.length]).toEqual([0, 0, 0, 0]);
  });
});
