// The breaks with the least raggedness of roadmap item k29. A small enumeration of all the breaks is the oracle.
import { describe, expect, it } from "vitest";
import { checkHard, mulberry32, packWith, raggedBreaks, raggedBreaksRefusal, type PackInput } from "@mark1russell7/packing";

const strip = (W: number, sizes: readonly (readonly [number, number])[]): PackInput => ({ container: { fixed: "width", w: W }, items: sizes.map(([w, h], i) => ({ id: `i${i}`, w, h })) });

function drawn(seed: number, count: number, W: number): PackInput {
  const random = mulberry32(seed);
  return strip(W, Array.from({ length: count }, () => [1 + Math.floor(random() * W * 0.6), 1 + Math.floor(random() * 30)] as const));
}

/** This function gives the raggedness of a layout of rows: the squared free widths of all the rows but the last one. */
function raggednessOf(input: PackInput, placements: readonly { id: string; x: number; y: number }[]): number {
  const right = new Map<number, number>();
  placements.forEach((p, i) => right.set(p.y, Math.max(right.get(p.y) ?? 0, p.x + input.items[i]!.w)));
  const tops = [...right.keys()].toSorted((a, b) => a - b).slice(0, -1);
  return tops.reduce((sum, y) => sum + (input.container.w! - right.get(y)!) ** 2, 0);
}

/** This function gives the least raggedness over each way to break the order. */
function optimum(widths: readonly number[], W: number): number {
  const visit = (at: number): number => {
    let used = 0;
    let best = Number.POSITIVE_INFINITY;
    for (let end = at; end < widths.length; end++) {
      used += widths[end]!;
      if (used > W) break;
      best = Math.min(best, end === widths.length - 1 ? 0 : (W - used) ** 2 + visit(end + 1));
    }
    return best;
  };
  return widths.length === 0 ? 0 : visit(0);
}

describe("raggedBreaks", () => {
  it("moves a box down to make the right edge even", () => {
    // The greedy rows are 3+2+2, 2, 5: the squares are 9 + 64. The best rows are 3+2, 2+2, 5.
    const { output, free, raggedness } = raggedBreaks(strip(6, [[3, 1], [2, 1], [2, 1], [5, 1]]));
    expect(output.placements.map(({ x, y }) => [x, y])).toEqual([[0, 0], [0, 1], [2, 1], [0, 2]]);
    expect([free, raggedness]).toEqual([[3, 2, 1], 13]);
  });

  it("gives the least raggedness of all the breaks, and breaks no hard rule", () => {
    for (let seed = 1; seed <= 300; seed++) {
      const input = drawn(seed, 1 + (seed % 14), 50);
      const { output, raggedness } = raggedBreaks(input);
      expect(raggedness).toBe(optimum(input.items.map((i) => i.w), 50));
      expect(raggednessOf(input, output.placements)).toBe(raggedness);
      expect(Object.values(checkHard(input, output)).every((v) => v === 0)).toBe(true);
    }
  });

  it("has at most the raggedness of the greedy shelf, and less on most long inputs", () => {
    let less = 0;
    for (let seed = 1; seed <= 100; seed++) {
      const input = drawn(seed, 60, 100);
      const greedy = raggednessOf(input, packWith("shelf", input, { sortOrder: "input" }).placements);
      const { raggedness } = raggedBreaks(input);
      expect(raggedness).toBeLessThanOrEqual(greedy);
      if (raggedness < greedy) less++;
    }
    expect(less).toBeGreaterThan(90);
  });

  it("takes the rank as the order, an empty input, and refuses an input outside the method", () => {
    const input: PackInput = { container: { fixed: "width", w: 4 }, items: [{ id: "a", w: 2, h: 1, rank: 1 }, { id: "b", w: 2, h: 1, rank: 0 }] };
    expect(raggedBreaks(input).output.placements).toEqual([{ id: "a", x: 2, y: 0 }, { id: "b", x: 0, y: 0 }]);
    expect(raggedBreaks(strip(4, []))).toMatchObject({ height: 0, free: [], raggedness: 0 });
    expect(raggedBreaksRefusal({ ...input, gap: 1 })).toContain("gap");
    expect(() => raggedBreaks(strip(4, [[5, 1]]))).toThrow(RangeError);
  });
});
