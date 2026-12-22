// Identical boxes in five blocks. The expected counts are the area bound or an exact search, so no test reads its own algorithm.
import { describe, expect, it } from "vitest";
import { checkHard, exactStrip, fiveBlockRefusal, FIVE_BLOCK_STAGE, packFiveBlock, type PackInput, type PackOutput } from "@mark1russell7/packing";

/** This function gives an input with `count` boxes of one size. A height makes a container of a fixed size. */
function boxes(count: number, w: number, h: number, W: number, H?: number, turnable = true): PackInput {
  const items = Array.from({ length: count }, (_, i) => ({ id: `b${i}`, w, h, ...(turnable ? { turnable: true } : {}) }));
  return { container: H === undefined ? { fixed: "width", w: W } : { fixed: "size", w: W, h: H }, items };
}

const hardBreaks = (input: PackInput, output: PackOutput): number => Object.values(checkHard(input, output)).reduce((sum, v) => sum + v, 0);

/** The better of the two grids. */
const gridCount = (W: number, H: number, w: number, h: number): number =>
  Math.max(Math.floor(W / w) * Math.floor(H / h), Math.floor(W / h) * Math.floor(H / w));

describe("packFiveBlock", () => {
  it("fills a pinwheel that no straight cut makes", () => {
    // Four boxes of 3 by 2 go around a hole of 1 by 1 in a square of 5. A grid holds two boxes.
    const input = boxes(4, 3, 2, 5, 5);
    const { output, capacity } = packFiveBlock(input);
    expect(gridCount(5, 5, 3, 2)).toBe(2);
    expect(capacity).toBe(4);
    expect(output.overflow).toEqual([]);
    expect(hardBreaks(input, output)).toBe(0);
  });

  // The first case is the example (40, 25, 7, 3) of the literature on pallet loading. The bound of its area is 47.
  it.each([[40, 25, 7, 3, 47], [57, 44, 12, 5, 41], [34, 23, 5, 4, 38]])("finds the known count for a pallet of %i by %i and boxes of %i by %i", (W, H, w, h, best) => {
    const input = boxes(best + 5, w, h, W, H);
    const { output, capacity } = packFiveBlock(input);
    expect(capacity).toBe(best);
    expect(output.overflow).toHaveLength(5);
    expect(hardBreaks(input, output)).toBe(0);
  });

  it("holds no fewer boxes than a grid and no more than the area, on 300 made-up pallets", () => {
    let more = 0;
    let bad = 0;
    for (let k = 0; k < 300; k++) {
      const [W, H, w, h] = [20 + (k * 7) % 41, 15 + (k * 11) % 37, 5 + (k % 7), 2 + (k % 4)];
      const input = boxes(Math.floor((W * H) / (w * h)), w, h, W, H);
      const { output, capacity, bound } = packFiveBlock(input, { nodeLimit: 5000 });
      const grid = gridCount(W, H, w, h);
      expect([k, capacity >= grid && capacity <= bound]).toEqual([k, true]);
      if (capacity > grid) more++;
      bad += hardBreaks(input, output);
    }
    expect(bad).toBe(0);
    expect(more).toBeGreaterThan(200);
  });

  it("gives the proved height of small strips, or a height above it by one box side at most", () => {
    let equal = 0;
    let proved = 0;
    for (const W of [5, 7, 8, 9, 11, 13]) {
      for (const count of [3, 4, 5, 6, 7]) {
        const input = boxes(count, 3, 2, W);
        const exact = exactStrip(input);
        if (exact.status !== "optimal") continue;
        proved++;
        const { output } = packFiveBlock(input);
        expect(hardBreaks(input, output)).toBe(0);
        expect(output.size.h).toBeGreaterThanOrEqual(exact.height);
        if (output.size.h === exact.height) equal++;
      }
    }
    expect(proved).toBe(30);
    expect(equal).toBe(30);
  });

  it("gives a grid when a box cannot turn", () => {
    const input = boxes(4, 3, 2, 5, 5, false);
    const { output, capacity, splits } = packFiveBlock(input);
    expect([capacity, splits]).toEqual([2, 0]);
    expect(output.overflow).toEqual(["b2", "b3"]);
    const mixed: PackInput = { ...input, items: input.items.map((item, i) => (i === 0 ? item : { ...item, turnable: true })) };
    expect(packFiveBlock(mixed).output.placements.every((p) => p.turn === undefined)).toBe(true);
  });

  it("keeps the hard rules with fractional sizes", () => {
    const input = boxes(60, 7.3, 3.1, 41.7);
    const { output } = packFiveBlock(input);
    expect(output.placements).toHaveLength(60);
    expect(hardBreaks(input, output)).toBe(0);
  });

  it("holds the limit of the splits, and 0 splits give a grid", () => {
    expect(packFiveBlock(boxes(4, 3, 2, 5, 5), { nodeLimit: 0 }).capacity).toBe(2);
    const { splits, capacity } = packFiveBlock(boxes(5000, 7, 3, 400, 250), { nodeLimit: 1000 });
    expect(splits).toBeLessThanOrEqual(1000);
    expect(capacity).toBeGreaterThanOrEqual(gridCount(400, 250, 7, 3));
    expect(() => packFiveBlock(boxes(1, 1, 1, 5), { nodeLimit: 0.5 })).toThrow(RangeError);
  });

  it("puts its measures in the trace", () => {
    const { output, capacity, bound, splits } = packFiveBlock(boxes(4, 3, 2, 5, 5));
    expect(output.trace).toEqual([{ id: FIVE_BLOCK_STAGE, measures: { "five-block.capacity": capacity, "five-block.bound": bound, "five-block.splits": splits } }]);
    expect(splits).toBeGreaterThan(0);
  });

  it("packs an empty input, and gives equal bytes for two packs", () => {
    expect(packFiveBlock(boxes(0, 1, 1, 5)).output.size).toEqual({ w: 5, h: 0 });
    const input = boxes(40, 7, 3, 40, 25);
    expect(packFiveBlock(input)).toEqual(packFiveBlock(input));
  });

  it("refuses an input that it does not read", () => {
    const input = boxes(3, 3, 2, 10);
    expect(fiveBlockRefusal(input)).toBeNull();
    const refused: readonly (readonly [string, PackInput])[] = [
      ["size", { ...input, items: [...input.items, { id: "x", w: 1, h: 1 }] }],
      ["gap", { ...input, gap: 1 }],
      ["obstacles", { ...input, obstacles: [{ id: "o", x: 0, y: 0, w: 1, h: 1 }] as never }],
      ["margin", { ...input, items: input.items.map((item) => ({ ...item, margin: 1 })) }],
      ["lock", { ...input, items: input.items.map((item) => ({ ...item, locked: true })) }],
      ["wider", boxes(2, 12, 11, 10)],
      ["fixed width", { ...input, container: { fixed: "none" } }],
    ];
    for (const [word, bad] of refused) {
      expect(fiveBlockRefusal(bad), word).toContain(word);
      expect(() => packFiveBlock(bad), word).toThrow(RangeError);
    }
  });
});
