// The corner places of roadmap item k211: corner points, extreme points and the fit score of the skyline. Each test uses made-up inputs.
import { describe, expect, it } from "vitest";
import { checkHard, cornerPlacesRefusal, cornerPoints, exactStrip, extremePoints, fitScore, mulberry32, packWith, skylineScore, type CornerPlacesResult, type PackInput } from "@mark1russell7/packing";

/** This function gives a strip with items of the sizes `[w, h]`. */
const strip = (W: number, sizes: readonly (readonly [number, number])[]): PackInput => ({
  container: { fixed: "width", w: W },
  items: sizes.map(([w, h], i) => ({ id: `i${i}`, w, h })),
});

/** This function gives a made-up strip. With `whole`, each side is a whole number. */
function drawn(seed: number, count: number, W: number, whole: boolean): PackInput {
  const random = mulberry32(seed);
  const side = (max: number): number => (whole ? 1 + Math.floor(random() * max) : 0.5 + random() * (max - 0.5));
  return strip(W, Array.from({ length: count }, () => [side(W), side(20)] as const));
}

/** This function gives the place `[x, y]` of each item, in the order of the input. */
const placesOf = (r: CornerPlacesResult): (readonly [number, number])[] => r.output.placements.map((p) => [p.x, p.y] as const);

const hardBreaks = (input: PackInput, output: Parameters<typeof checkHard>[1]): number =>
  Object.values(checkHard(input, output)).reduce<number>((sum, v) => sum + (typeof v === "number" ? v : 0), 0);

const PACKERS = [
  ["corner-points", cornerPoints],
  ["extreme-points", extremePoints],
  ["skyline-score", skylineScore],
] as const;

describe.each(PACKERS)("%s", (id, pack) => {
  it("breaks no hard rule, and stays between the bounds of the height", () => {
    for (let seed = 1; seed <= 60; seed++) {
      const input = drawn(seed, 1 + (seed % 40), 30, seed % 2 === 0);
      const { output, height } = pack(input);
      expect(hardBreaks(input, output), `seed ${seed}`).toBe(0);
      expect(output.placements).toHaveLength(input.items.length);
      const area = input.items.reduce((sum, i) => sum + i.w * i.h, 0) / 30;
      expect(height).toBeGreaterThanOrEqual(Math.max(area, ...input.items.map((i) => i.h)) - 1e-6);
      expect(height).toBeLessThanOrEqual(input.items.reduce((sum, i) => sum + i.h, 0) + 1e-6);
      expect(output.size).toEqual({ w: 30, h: height });
    }
  });

  it("is not lower than the exact height", () => {
    for (let seed = 1; seed <= 20; seed++) {
      const input = drawn(seed, 6, 12, true);
      const exact = exactStrip(input);
      expect(exact.status).toBe("optimal");
      expect(pack(input).height, `seed ${seed}`).toBeGreaterThanOrEqual(exact.height);
    }
  });

  it("gives the same layout as its strategy, and an empty layout for no item", () => {
    const input = drawn(7, 25, 40, true);
    expect(packWith(id, input).placements).toEqual(pack(input).output.placements);
    expect(pack(strip(10, []))).toEqual({ output: { placements: [], overflow: [], size: { w: 10, h: 0 }, moved: [] }, height: 0 });
  });

  it("refuses an input outside the strip", () => {
    expect(cornerPlacesRefusal(strip(10, [[11, 1]]))).toBe("item i0 is wider than the strip");
    expect(() => pack(strip(10, [[11, 1]]))).toThrow(RangeError);
  });
});

describe("cornerPoints", () => {
  it("puts each item in the lowest inner corner of the staircase", () => {
    // Item 0 leaves the corners (6, 0) and (0, 5). Item 1 takes the lower one. The width 5 fits only at the left wall.
    expect(placesOf(cornerPoints(strip(10, [[6, 5], [3, 4], [5, 3]])))).toEqual([[0, 0], [6, 0], [0, 5]]);
  });
});

describe("extremePoints", () => {
  // Item 1 does not fit next to item 0, so it goes under it and hides the free space at the right of item 0.
  const hole = strip(10, [[6, 5], [8, 4], [4, 3]]);

  it("puts an item in a place behind the staircase", () => {
    expect(placesOf(extremePoints(hole))).toEqual([[0, 0], [0, 5], [6, 0]]);
    expect(extremePoints(hole).height).toBe(9);
  });

  it("is lower than the corner points on that input", () => {
    expect(placesOf(cornerPoints(hole))).toEqual([[0, 0], [0, 5], [0, 9]]);
    expect(cornerPoints(hole).height).toBe(12);
  });

  it("moves a point up to the item above it", () => {
    // The corner (4, 6) of item 2 moves up to item 0, at the height 4. Item 3 goes there, next to item 2.
    expect(placesOf(extremePoints(strip(10, [[10, 4], [4, 3], [6, 2]])))).toEqual([[0, 0], [0, 4], [4, 4]]);
  });
});

describe("skylineScore", () => {
  it("counts the sides that an item fits exactly", () => {
    expect(fitScore({ w: 4, h: 3 }, 4, 3, 3)).toBe(4);
    expect(fitScore({ w: 4, h: 3 }, 4, 3, 5)).toBe(3);
    expect(fitScore({ w: 4, h: 3 }, 4, 5, 5)).toBe(2);
    expect(fitScore({ w: 3, h: 3 }, 4, 5, 3)).toBe(1);
    expect(fitScore({ w: 3, h: 3 }, 4, 3, 3)).toBe(1);
    expect(fitScore({ w: 3, h: 3 }, 4, 5, Infinity)).toBe(0);
  });

  it("puts the item with the best score on the lowest segment, not the largest item", () => {
    // Item 0 leaves a segment of the width 4. Item 1 has the larger area, but item 2 has the width of the segment.
    expect(placesOf(skylineScore(strip(10, [[6, 7], [3, 6], [4, 4]])))).toEqual([[0, 0], [7, 4], [6, 0]]);
  });

  it("puts a narrow item of the score 1 next to the neighbor of its height", () => {
    // After items 0 and 1, the segment of the width 3 has the neighbors 9 and 5. Item 2 has the height 5, so it goes to the right.
    const input = strip(10, [[4, 9], [3, 5], [1, 5]]);
    expect(placesOf(skylineScore(input))).toEqual([[0, 0], [7, 0], [6, 0]]);
  });

  it("raises a segment with no item that fits", () => {
    expect(placesOf(skylineScore(strip(10, [[8, 8], [6, 5]])))).toEqual([[0, 0], [0, 8]]);
  });
});
