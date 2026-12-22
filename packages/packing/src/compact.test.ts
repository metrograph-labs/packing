// The compaction of roadmap items k30 (up) and k213 (left). Each test uses made-up inputs.
import { describe, expect, it } from "vitest";
import { checkHard, compactLeft, compactUp, mulberry32, packWith, pinUnchanged, type Item, type PackInput, type PackOutput, type Placement, type Region } from "@mark1russell7/packing";

/** This function gives a layout with the boxes `[x, y, w, h]` on a strip of width 10. */
function layout(boxes: readonly (readonly [number, number, number, number])[], more: Partial<PackInput> = {}): { input: PackInput; output: PackOutput } {
  const items: Item[] = boxes.map(([, , w, h], i) => ({ id: `i${i}`, w, h }));
  const placements: Placement[] = boxes.map(([x, y], i) => ({ id: `i${i}`, x, y }));
  const h = Math.max(0, ...boxes.map(([, y, , height]) => y + height));
  return { input: { container: { fixed: "width", w: 10 }, items, ...more }, output: { placements, size: { w: 10, h }, overflow: [], moved: [] } as unknown as PackOutput };
}

/** This function gives the `y` of each placement. */
const ysOf = (output: PackOutput): readonly number[] => output.placements.map((p) => p.y);

/** This function gives a made-up strip. */
function drawn(seed: number, count: number): PackInput {
  const random = mulberry32(seed);
  const items: Item[] = [];
  for (let i = 0; i < count; i++) items.push({ id: `i${i}`, w: 1 + Math.floor(random() * 60), h: 1 + Math.floor(random() * 100) });
  return { container: { fixed: "width", w: 200 }, items };
}

describe("compactUp", () => {
  it("moves a box up to the top of the container", () => {
    const { input, output } = layout([[0, 5, 2, 2]]);
    const result = compactUp(input, output);
    expect(ysOf(result)).toEqual([0]);
    expect(result.size).toEqual({ w: 10, h: 2 });
  });

  it("stops a box at the box above it, in the order of the tops", () => {
    const { input, output } = layout([[0, 9, 2, 1], [0, 3, 2, 2], [5, 4, 2, 2]]);
    expect(ysOf(compactUp(input, output))).toEqual([2, 0, 0]);
  });

  it("keeps each x, and it does not change its arguments", () => {
    const { input, output } = layout([[3, 4, 2, 2]]);
    const copy = JSON.stringify(output);
    expect(compactUp(input, output).placements[0]!.x).toBe(3);
    expect(JSON.stringify(output)).toBe(copy);
  });

  it("gives an empty layout back", () => {
    const { input, output } = layout([]);
    expect(compactUp(input, output)).toMatchObject({ placements: [], size: { w: 10, h: 0 } });
  });

  it("keeps a locked item, and a box stops at it", () => {
    const { input, output } = layout([[0, 3, 4, 1], [1, 6, 2, 2]]);
    const locked: PackInput = { ...input, items: [{ ...input.items[0]!, x: 0, y: 3, locked: true }, input.items[1]!] };
    expect(ysOf(compactUp(locked, output))).toEqual([3, 4]);
  });

  it("stops a box at an obstacle, and keeps a fixed height", () => {
    const { input, output } = layout([[0, 6, 2, 2]], {
      container: { fixed: "size", w: 10, h: 20 },
      obstacles: [{ id: "o", region: { kind: "rect", x: 0, y: 1, w: 3, h: 2 } }],
    } as Partial<PackInput>);
    const result = compactUp(input, { ...output, size: { w: 10, h: 20 } });
    expect(ysOf(result)).toEqual([3]);
    expect(result.size.h).toBe(20);
  });

  it("keeps the gap, the margin and the inset", () => {
    const gap = layout([[0, 0, 2, 2], [0, 9, 2, 2]], { gap: 1 });
    expect(ysOf(compactUp(gap.input, gap.output))).toEqual([0, 3]);
    const { input, output } = layout([[0, 9, 2, 2]], { container: { fixed: "width", w: 10, inset: 2 } });
    expect(ysOf(compactUp({ ...input, items: [{ ...input.items[0]!, margin: 1 }] }, output))).toEqual([3]);
  });

  it("reads a turned box with its turned size", () => {
    const { input, output } = layout([[0, 0, 4, 2], [0, 9, 1, 1]]);
    const turned = { ...output, placements: [{ ...output.placements[0]!, turn: 90 }, output.placements[1]!] } as PackOutput;
    expect(ysOf(compactUp(input, turned))).toEqual([0, 4]);
  });

  it("refuses pair gaps and a parent", () => {
    const { input, output } = layout([[0, 0, 2, 2]]);
    expect(() => compactUp({ ...input, pairGaps: [{ a: "i0", b: "i0", gap: 1 }] } as PackInput, output)).toThrow(RangeError);
    expect(() => compactUp({ ...input, items: [{ ...input.items[0]!, parent: "p" }] }, output)).toThrow(RangeError);
  });

  it("gives equal bytes for two compactions of one layout", () => {
    const input = drawn(9, 60);
    const output = packWith("maxrects", input, { rule: "bl" }, 9);
    expect(JSON.stringify(compactUp(input, output))).toBe(JSON.stringify(compactUp(input, output)));
  });

  it.each(["maxrects", "skyline"])("has no hard rule break after a pin with %s on 1000 made-up pairs, and no box goes down", (strategy) => {
    const options = strategy === "maxrects" ? { rule: "bl" } : {};
    let bad = 0;
    let down = 0;
    let taller = 0;
    for (let seed = 1; seed <= 1000; seed++) {
      const first = drawn(seed, 5 + (seed % 40));
      const before = packWith(strategy, first, options, seed);
      const change: PackInput = { ...first, items: first.items.slice(1) };
      const pinned = packWith(strategy, pinUnchanged(first, before, change).input, options, seed);
      const result = compactUp(change, pinned);
      bad += Object.values(checkHard(change, result)).reduce<number>((sum, v) => sum + (typeof v === "number" ? v : 0), 0);
      result.placements.forEach((p, i) => {
        if (p.y > pinned.placements[i]!.y) down++;
      });
      if (result.size.h > pinned.size.h) taller++;
    }
    expect(bad).toBe(0);
    expect(down).toBe(0);
    expect(taller).toBe(0);
  });
});

/** This function gives the `x` of each placement. */
const xsOf = (output: PackOutput): readonly number[] => output.placements.map((p) => p.x);

/** This function swaps `x` and `y` of a layout: the items, the places, the container and the size. */
function transposed(input: PackInput, output: PackOutput): { input: PackInput; output: PackOutput } {
  const c = input.container as { fixed: string; w?: number; h?: number };
  const fixed = c.fixed === "width" ? "height" : c.fixed === "height" ? "width" : c.fixed;
  const container = { ...input.container, fixed, ...(c.w === undefined ? {} : { h: c.w }), ...(c.h === undefined ? {} : { w: c.h }) } as PackInput["container"];
  if (c.w !== undefined && c.h === undefined) delete (container as { w?: number }).w;
  if (c.h !== undefined && c.w === undefined) delete (container as { h?: number }).h;
  return {
    input: { ...input, container, items: input.items.map((item) => ({ ...item, w: item.h, h: item.w })) },
    output: { ...output, placements: output.placements.map((p) => ({ ...p, x: p.y, y: p.x })), size: { w: output.size.h, h: output.size.w } },
  };
}

describe("compactLeft", () => {
  it("moves a box left to the side of the container, and keeps its y", () => {
    const { input, output } = layout([[6, 3, 2, 2]]);
    const result = compactLeft(input, output);
    expect(xsOf(result)).toEqual([0]);
    expect(ysOf(result)).toEqual([3]);
    expect(result.size).toEqual({ w: 10, h: 5 });
  });

  it("stops a box at the box before it that overlaps it across y, in the order of the left edges", () => {
    const { input, output } = layout([[8, 0, 1, 2], [3, 0, 2, 2], [4, 5, 2, 2]]);
    expect(xsOf(compactLeft(input, output))).toEqual([2, 0, 0]);
  });

  it("keeps a locked item and stops a box at it, and it does not change its arguments", () => {
    const { input, output } = layout([[3, 0, 1, 4], [6, 1, 2, 2]]);
    const locked: PackInput = { ...input, items: [{ ...input.items[0]!, x: 3, y: 0, locked: true }, input.items[1]!] };
    const copy = JSON.stringify(output);
    expect(xsOf(compactLeft(locked, output))).toEqual([3, 4]);
    expect(JSON.stringify(output)).toBe(copy);
  });

  it("gives a free width the new right edge", () => {
    const { input, output } = layout([[0, 0, 2, 2], [6, 0, 2, 2]], { container: { fixed: "height", h: 10 } } as Partial<PackInput>);
    const result = compactLeft(input, { ...output, size: { w: 8, h: 10 } });
    expect(xsOf(result)).toEqual([0, 2]);
    expect(result.size).toEqual({ w: 4, h: 10 });
  });

  it("refuses pair gaps and a parent, and names itself", () => {
    const { input, output } = layout([[0, 0, 2, 2]]);
    expect(() => compactLeft({ ...input, pairGaps: [{ a: "i0", b: "i0", gap: 1 }] } as PackInput, output)).toThrow(/compactLeft/);
    expect(() => compactLeft({ ...input, pairGaps: [{ a: "i0", b: "i0", gap: 1 }] } as PackInput, output)).toThrow(RangeError);
    expect(() => compactLeft({ ...input, items: [{ ...input.items[0]!, parent: "p" }] }, output)).toThrow(RangeError);
  });

  it("is compactUp of the transposed layout on 300 made-up packs, with gaps and margins", () => {
    let unequal = 0;
    for (let seed = 1; seed <= 300; seed++) {
      const base = drawn(seed, 5 + (seed % 30));
      const input: PackInput = { ...base, gap: seed % 3, items: base.items.map((item, i) => (i % 4 === 0 ? { ...item, margin: 1 } : item)) };
      const output = packWith("shelf", input, {}, seed);
      const left = compactLeft(input, output);
      const t = transposed(input, output);
      const back = transposed(t.input, compactUp(t.input, t.output));
      if (JSON.stringify(left.placements) !== JSON.stringify(back.output.placements)) unequal++;
    }
    expect(unequal).toBe(0);
  });

  it.each(["shelf", "maxrects", "skyline"])("has no hard rule break with %s on 500 made-up packs, no box goes right, and a second pass moves nothing", (strategy) => {
    const options = strategy === "maxrects" ? { rule: "bl" } : {};
    let bad = 0;
    let right = 0;
    let again = 0;
    for (let seed = 1; seed <= 500; seed++) {
      const input = drawn(seed, 5 + (seed % 40));
      const output = packWith(strategy, input, options, seed);
      const result = compactLeft(input, output);
      bad += Object.values(checkHard(input, result)).reduce<number>((sum, v) => sum + (typeof v === "number" ? v : 0), 0);
      result.placements.forEach((p, i) => {
        if (p.x > output.placements[i]!.x + 1e-9) right++;
      });
      if (JSON.stringify(compactLeft(input, result)) !== JSON.stringify(result)) again++;
    }
    expect(bad).toBe(0);
    expect(right).toBe(0);
    expect(again).toBe(0);
  });
});

/** The outlines of a container of 400 by 300, one for each kind of a region, and one with a hole. */
const SHAPES: Readonly<Record<string, Region>> = {
  circle: { kind: "circle", cx: 150, cy: 150, r: 150 },
  ellipse: { kind: "ellipse", cx: 200, cy: 150, rx: 200, ry: 150 },
  triangle: { kind: "polygon", points: [[200, 0], [400, 300], [0, 300]] },
  holes: { kind: "polygon", points: [[0, 0], [400, 0], [400, 300], [0, 300]], holes: [[[150, 100], [250, 80], [230, 200], [160, 180]]] },
};

/** This function gives the count of the hard rule breaks of a layout. */
const breaks = (input: PackInput, output: PackOutput): number => Object.values(checkHard(input, output)).reduce<number>((sum, v) => sum + (typeof v === "number" ? v : 0), 0);

describe("the compaction in a container with a shape", () => {
  const circle = { fixed: "size", w: 10, h: 10, shape: { kind: "circle", cx: 5, cy: 5, r: 5 } } as unknown as PackInput["container"];

  it("stops a box at the outline of a circle", () => {
    const { input, output } = layout([[2, 5, 6, 1]], { container: circle });
    // The half chord of 3 has the distance 4 from the center, so the box stops at 1 from each side of the axis.
    expect(ysOf(compactUp(input, { ...output, size: { w: 10, h: 10 } }))[0]).toBeCloseTo(1, 5);
    const left = layout([[5, 2, 1, 6]], { container: circle });
    expect(xsOf(compactLeft(left.input, { ...left.output, size: { w: 10, h: 10 } }))[0]).toBeCloseTo(1, 5);
  });

  it("stops a box at a hole, and it does not jump over the hole", () => {
    const shape: Region = { kind: "polygon", points: [[0, 0], [10, 0], [10, 10], [0, 10]], holes: [[[2, 2], [6, 2], [6, 4], [2, 4]]] };
    const { input, output } = layout([[3, 7, 2, 2], [8, 7, 2, 2]], { container: { fixed: "size", w: 10, h: 10, shape } as unknown as PackInput["container"] });
    expect(ysOf(compactUp(input, { ...output, size: { w: 10, h: 10 } }))).toEqual([4, 0]);
  });

  it("stops a box at the outline of an obstacle, also when the box is in the bounding box of the obstacle", () => {
    const { input, output } = layout([[8, 7.8, 2, 2]], { obstacles: [{ id: "o", region: { kind: "circle", cx: 5, cy: 5, r: 4 } }] } as Partial<PackInput>);
    expect(breaks(input, output)).toBe(0);
    const result = compactUp(input, output);
    expect(breaks(input, result)).toBe(0);
    // The nearest point of the box is its corner at x = 8, at 3 from the center. The circle has the half chord sqrt(7) there.
    expect(ysOf(result)[0]).toBeCloseTo(5 + Math.sqrt(7), 5);
  });

  it.each(Object.keys(SHAPES))("has no hard rule break in the shape %s, no box goes back, and a second pass moves no box", (id) => {
    const shape = SHAPES[id]!;
    const size = id === "circle" ? { w: 300, h: 300 } : { w: 400, h: 300 };
    let bad = 0;
    let back = 0;
    let moves = 0;
    let second = 0;
    for (let seed = 1; seed <= 150; seed++) {
      const random = mulberry32(seed);
      const items: Item[] = Array.from({ length: 4 + (seed % 12) }, (_, i) => ({ id: `i${i}`, w: 5 + Math.floor(random() * 50), h: 5 + Math.floor(random() * 50), ...(seed % 3 === 0 ? { margin: 2 } : {}) }));
      const input = { container: { fixed: "size", ...size, shape, ...(seed % 2 === 0 ? { inset: 4 } : {}) }, items, ...(seed % 5 === 0 ? { gap: 3 } : {}) } as unknown as PackInput;
      const output = packWith("maxrects", input, { rule: "bssf" }, seed);
      const allowed = breaks(input, output);
      for (const [compact, key] of [[compactUp, "y"], [compactLeft, "x"]] as const) {
        const result = compact(input, output);
        bad += Math.max(0, breaks(input, result) - allowed);
        result.placements.forEach((p, i) => {
          if (p[key] > output.placements[i]![key]) back++;
          if (p[key] < output.placements[i]![key] - 1e-6) moves++;
        });
        const again = compact(input, result);
        again.placements.forEach((p, i) => {
          if (Math.abs(p[key] - result.placements[i]![key]) > 1e-6) second++;
        });
      }
    }
    expect({ bad, back, second }).toEqual({ bad: 0, back: 0, second: 0 });
    expect(moves).toBeGreaterThan(0);
  });
});
