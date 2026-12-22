// The flexbox wrap with grow of roadmap item k28. Each test uses made-up inputs.
import { packHard } from "@mark1russell7/layout-contract";
import { describe, expect, it } from "vitest";
import { FLEX_GROW_STAGE, flexWrapGrow, flexWrapGrowRefusal, mulberry32, packWith, type Item, type PackInput, type PackOutput } from "@mark1russell7/packing";

const strip = (w: number, items: readonly Item[], gap?: number): PackInput => ({ container: { fixed: "width", w }, items, ...(gap === undefined ? {} : { gap }) });

/** This function counts the broken hard rules, with the rule of the new sizes. */
const breaks = (input: PackInput, output: PackOutput): number =>
  Object.values(packHard({ schema: "layout-input/1", id: "t", family: "t", container: input.container, boxes: input.items, gap: input.gap ?? 0 } as never, output)).reduce((sum, v) => sum + (v ?? 0), 0);

/** This function gives a made-up strip where about two of three boxes can grow. */
function drawn(seed: number, gap: number): PackInput {
  const random = mulberry32(seed);
  const items = Array.from({ length: 40 }, (_, i): Item => {
    const w = 10 + Math.floor(random() * 60);
    const h = 5 + Math.floor(random() * 40);
    const kind = Math.floor(random() * 3);
    return { id: `i${i}`, w, h, ...(kind === 0 ? {} : { resize: { maxW: w + Math.floor(random() * 80), maxH: h * 2, aspect: kind === 1 ? "free" : "keep" } }) };
  });
  return strip(200, items, gap);
}

describe("flexWrapGrow", () => {
  it("gives the free width to the box that can grow", () => {
    const { output, rows, free } = flexWrapGrow(strip(10, [{ id: "a", w: 4, h: 2, resize: { maxW: 9 } }, { id: "b", w: 3, h: 2 }]));
    expect(output.placements).toEqual([{ id: "a", x: 0, y: 0, w: 7, h: 2 }, { id: "b", x: 7, y: 0 }]);
    expect([rows, free]).toEqual([1, [0]]);
  });

  it("gives the unused part of a box at its largest width to the other boxes", () => {
    // The free width is 6. An equal share is 2, but "a" stops at 1 more. Then "b" and "c" get 2.5 each.
    const items: Item[] = [{ id: "a", w: 2, h: 1, resize: { maxW: 3 } }, { id: "b", w: 2, h: 1, resize: { maxW: 9 } }, { id: "c", w: 2, h: 1, resize: { maxW: 9 } }];
    const { output } = flexWrapGrow(strip(12, items));
    expect(output.placements.map((p) => p.w)).toEqual([3, 4.5, 4.5]);
  });

  it("shares by the width with share width", () => {
    const items: Item[] = [{ id: "a", w: 2, h: 1, resize: { maxW: 99 } }, { id: "b", w: 6, h: 1, resize: { maxW: 99 } }];
    expect(flexWrapGrow(strip(12, items), { share: "width" }).output.placements.map((p) => p.w)).toEqual([3, 9]);
  });

  it("keeps the aspect of a box, stops at its largest height, and makes the row taller", () => {
    const items: Item[] = [{ id: "a", w: 4, h: 2, resize: { maxW: 99, maxH: 4, aspect: "keep" } }, { id: "b", w: 9, h: 1 }];
    const { output, free } = flexWrapGrow(strip(10, items));
    expect(output.placements).toEqual([{ id: "a", x: 0, y: 0, w: 8, h: 4 }, { id: "b", x: 0, y: 4 }]);
    expect(free).toEqual([2, 1]);
  });

  it("keeps the last row with growLast false", () => {
    const items: Item[] = [{ id: "a", w: 8, h: 2, resize: { maxW: 99 } }, { id: "b", w: 3, h: 2, resize: { maxW: 99 } }];
    const { output } = flexWrapGrow(strip(10, items), { growLast: false });
    expect(output.placements.map((p) => p.w)).toEqual([10, undefined]);
  });

  it("breaks no hard rule on made-up strips, and leaves free width only where no box of the row can grow", () => {
    for (let seed = 1; seed <= 200; seed++) {
      const input = drawn(seed, seed % 3);
      const { output, rows, free } = flexWrapGrow(input, { share: seed % 2 === 0 ? "equal" : "width" });
      expect(breaks(input, output)).toBe(0);
      const tops = [...new Set(output.placements.map((p) => p.y))].toSorted((a, b) => a - b);
      expect(tops).toHaveLength(rows);
      for (const [i, p] of output.placements.entries()) {
        const item = input.items[i]!;
        const most = Math.max(item.w, item.resize?.aspect === "keep" ? Math.min(item.resize.maxW!, (item.resize.maxH! * item.w) / item.h) : (item.resize?.maxW ?? item.w));
        if (free[tops.indexOf(p.y)]! > 1e-6) expect(p.w ?? item.w).toBeCloseTo(most, 6);
      }
    }
  });

  it("gives the greedy shelf in the reading order when no box can grow", () => {
    for (let seed = 1; seed <= 50; seed++) {
      const input = strip(200, drawn(seed, 0).items.map(({ id, w, h }) => ({ id, w, h })));
      const shelf = packWith("shelf", input, { sortOrder: "input" });
      const { output } = flexWrapGrow(input);
      expect(output.placements).toEqual(shelf.placements.map(({ id, x, y }) => ({ id, x, y })));
      expect(output.size).toEqual(shelf.size);
    }
  });

  it("writes its trace, and takes margins, ranks and an empty input", () => {
    const { output } = flexWrapGrow(strip(10, [{ id: "a", w: 2, h: 2, rank: 2, resize: { maxW: 5 } }, { id: "b", w: 2, h: 2, rank: 1, margin: 1 }]));
    expect(output.placements).toEqual([{ id: "a", x: 4, y: 0, w: 5, h: 2 }, { id: "b", x: 1, y: 1 }]);
    expect(output.trace).toEqual([{ id: FLEX_GROW_STAGE, measures: { "pack.flex.rows": 1, "pack.flex.grown": 1, "pack.flex.taken": 3 } }]);
    expect(flexWrapGrow(strip(10, [])).output.size).toEqual({ w: 10, h: 0 });
  });

  it("refuses an input outside the method", () => {
    const base = strip(10, [{ id: "a", w: 2, h: 2 }]);
    expect(flexWrapGrowRefusal(base)).toBeNull();
    expect(flexWrapGrowRefusal({ ...base, container: { fixed: "none" } })).toContain("strip");
    expect(flexWrapGrowRefusal({ ...base, container: { fixed: "width", w: 10, inset: 1 } })).toContain("inset");
    expect(flexWrapGrowRefusal(strip(10, [{ id: "a", w: 9, h: 2, margin: 1 }]))).toContain("wider");
    expect(flexWrapGrowRefusal(strip(10, [{ id: "a", w: 9, h: 2, locked: true, x: 0, y: 0 }]))).toContain("locked");
    expect(() => flexWrapGrow(strip(10, [{ id: "a", w: 11, h: 2 }]))).toThrow(RangeError);
    expect(() => flexWrapGrow(base, { share: "none" as never })).toThrow(/share/);
  });
});
