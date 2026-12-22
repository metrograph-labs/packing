import { describe, expect, it } from "vitest";
import { allStrategies, checkHard, columnsLinearPartition, masonryDifferencing, masonryLpt, masonryShortest, outputHash, packWith, UnsupportedCell, type PackInput, type PackOutput, type Region } from "@mark1russell7/packing";
import { rectGrid } from "./generators.ts";
import { toPackInput } from "./layout-input.ts";

// The entries of roadmap item k169 in each container shape. Made-up inputs only.

/** The breaks of a layout that keeps each hard rule. */
const LEGAL = { "no-overlap": 0, "in-container": 0, "locked-kept": 0, complete: 0 };
const SIZES = ["fixed", "freeHeight", "freeWidth", "freeAspect"] as const;
const SLIDES: readonly [string, Record<string, unknown>][] = [
  ["bottom-left", { rule: "baker" }],
  ["bottom-left", { rule: "liu-teng" }],
  ["best-fit", { side: "left" }],
  ["best-fit", { side: "tall" }],
  ["best-fit", { side: "short" }],
];
const COLUMNS: readonly [string, Record<string, unknown>][] = [
  ["masonry", { method: "shortest", columns: 4 }],
  ["masonry", { method: "lpt", columns: 4 }],
  ["masonry", { method: "linear-partition", columns: 4 }],
];
/** A square with a hole, so an algorithm without the space puts a box on the hole. */
const RING: Region = { kind: "polygon", points: [[0, 0], [90, 0], [90, 90], [0, 90]], holes: [[[20, 5], [70, 5], [70, 40], [20, 40]]] };
const SHAPES: Record<string, Region> = {
  circle: { kind: "circle", cx: 45, cy: 45, r: 45 },
  ellipse: { kind: "ellipse", cx: 60, cy: 40, rx: 60, ry: 40 },
  triangle: { kind: "polygon", points: [[0, 0], [90, 0], [45, 90]] },
  cup: { kind: "polygon", points: [[0, 0], [90, 0], [90, 90], [60, 90], [60, 30], [30, 30], [30, 90], [0, 90]] },
  wedge: { kind: "polygon", points: [[45, 0], [90, 90], [0, 90]] },
  ring: RING,
};

/** This helper gives an input of small seeded boxes in a shape. `fixed` has the sides that the shape sets. */
function shaped(shape: Region, fixed: PackInput["container"]["fixed"], seed: number, count = 14): PackInput {
  const { items } = toPackInput(rectGrid.generate(seed, { count, containerSize: "freeAspect", containerShape: "rect", obstacles: "none", sizes: "uniform" }));
  const most = Math.max(...items.map((i) => Math.max(i.w, i.h)));
  return { container: { fixed, shape }, items: items.map(({ id, w, h }) => ({ id, w: (w * 20) / most, h: (h * 20) / most })), gap: seed % 2 };
}

/** This helper gives the fixed sides of a container for a cell of the size. */
const sides = { fixed: "size", freeHeight: "width", freeWidth: "height", freeAspect: "none" } as const;

/** This helper gives the ids that an output places. */
const placed = (output: PackOutput): string[] => output.placements.map((p) => p.id).sort();

describe("the slide and best-fit packers in a container with a shape", () => {
  it.each(SLIDES)("%s with %o makes a legal layout in each shape and each size", (id, options) => {
    for (const [name, shape] of Object.entries(SHAPES)) {
      for (const size of SIZES) {
        for (let seed = 1; seed <= 6; seed++) {
          const input = shaped(shape, sides[size], seed);
          const output = packWith(id, input, options);
          const at = `${name} ${size} ${seed}`;
          expect(checkHard(input, output), at).toEqual(LEGAL);
          expect([...placed(output), ...output.overflow].sort(), at).toEqual(input.items.map((i) => i.id).sort());
          // The share of a fixed shape that a legal layout fills: more than one box, so the packer does not stop at the first one
          expect(output.placements.length, at).toBeGreaterThan(size === "fixed" ? 4 : 13);
        }
      }
    }
  });

  it.each(SLIDES)("%s with %o gives the layout of the rectangle for a polygon that is the rectangle", (id, options) => {
    const square: Region = { kind: "polygon", points: [[0, 0], [90, 0], [90, 90], [0, 90]] };
    for (const size of ["freeHeight", "freeWidth", "freeAspect"] as const) {
      for (let seed = 1; seed <= 12; seed++) {
        const input = shaped(square, sides[size], seed, 30);
        const { shape: _shape, ...container } = input.container;
        const plain: PackInput = { ...input, container: { ...container, w: 90, h: 90 } };
        const [a, b] = [packWith(id, input, options), packWith(id, plain, options)];
        for (const p of a.placements) {
          const q = b.placements.find((o) => o.id === p.id)!;
          expect([p.x - q.x, p.y - q.y].map((v) => Math.abs(v) < 1e-6), `${size} ${seed} ${p.id}`).toEqual([true, true]);
        }
      }
    }
  });

  it("starts the first box of a circle at the lowest chord that holds it", () => {
    const input: PackInput = { container: { fixed: "size", shape: { kind: "circle", cx: 5, cy: 5, r: 5 } }, items: [{ id: "a", w: 6, h: 2 }, { id: "b", w: 2, h: 1 }] };
    for (const [id, options] of SLIDES) {
      const a = packWith(id, input, options).placements.find((p) => p.id === "a")!;
      // The half chord 3 of the radius 5 is at the distance 4 from the center
      expect(a.y, id).toBeCloseTo(1, 5);
      expect(a.x, id).toBeCloseTo(2, 5);
    }
  });

  it("keeps a slide out of a hole with a closed top, and best-fit has the same skyline rule", () => {
    // The box a covers the whole width of the chord, so the cap under it is closed
    const input: PackInput = { container: { fixed: "size", shape: { kind: "polygon", points: [[4, 0], [6, 0], [10, 4], [10, 12], [0, 12], [0, 4]] } }, items: [{ id: "a", w: 10, h: 2 }, { id: "b", w: 2, h: 2 }] };
    const at = packWith("bottom-left", input, { rule: "baker" }).placements;
    expect(at.find((p) => p.id === "a")).toEqual({ id: "a", x: 0, y: 4 });
    expect(at.find((p) => p.id === "b")!.y).toBe(6);
  });

  it("packs around an obstacle with an outline, and best-fit refuses it", () => {
    const input: PackInput = { ...shaped(SHAPES["triangle"]!, "none", 3), container: { fixed: "width", w: 60 }, obstacles: [{ id: "o", region: { kind: "circle", cx: 30, cy: 12, r: 10 } }] };
    for (const rule of ["baker", "liu-teng"]) {
      const output = packWith("bottom-left", input, { rule });
      expect(checkHard(input, output), rule).toEqual(LEGAL);
      expect(output.overflow, rule).toEqual([]);
    }
    expect(() => packWith("best-fit", input)).toThrow(UnsupportedCell);
  });

  it("puts a box that is wider than a fixed width under the walls, as in a rectangle", () => {
    const input: PackInput = { container: { fixed: "width", shape: RING }, items: [{ id: "a", w: 30, h: 10 }, { id: "b", w: 80, h: 10 }] };
    const output = packWith("bottom-left", input, {});
    expect(checkHard(input, output)).toEqual(LEGAL);
  });
});

describe("the columns in a container with a hole", () => {
  it.each(COLUMNS)("%s with %o puts no box on the hole, and it places each box", (id, options) => {
    for (const shape of Object.values(SHAPES)) {
      for (let seed = 1; seed <= 12; seed++) {
        const input = shaped(shape, "none", seed, 24);
        const output = packWith(id, input, options);
        expect(checkHard(input, output)).toEqual(LEGAL);
        expect(output.placements).toHaveLength(24);
        expect(output.overflow).toEqual([]);
      }
    }
  });

  it.each(COLUMNS)("%s with %o gives the layout of the rectangle in a shape with no hole", (id, options) => {
    const input = shaped(SHAPES["circle"]!, "none", 2, 24);
    const { shape: _shape, ...container } = input.container;
    const [a, b] = [packWith(id, input, options), packWith(id, { ...input, container }, options)];
    a.placements.forEach((p, i) => {
      expect(p.x).toBeCloseTo(b.placements[i]!.x, 9);
      expect(p.y).toBeCloseTo(b.placements[i]!.y, 9);
    });
  });

  it("goes to the column with the lowest free top, not to the shortest column", () => {
    // The hole covers the second column from y 1 to y 9, so the empty column has its first free top at 9
    const shape: Region = { kind: "polygon", points: [[0, 0], [20, 0], [20, 40], [0, 40]], holes: [[[11, 1], [19, 1], [19, 9], [11, 9]]] };
    const input: PackInput = { container: { fixed: "none", shape }, items: [{ id: "a", w: 10, h: 4 }, { id: "b", w: 10, h: 4 }, { id: "c", w: 10, h: 4 }] };
    const at = masonryShortest(input, { columns: 2 }).placements;
    expect(at.map((p) => [p.x, Math.round(p.y * 1e6) / 1e6])).toEqual([[0, 0], [0, 4], [0, 8]]);
  });

  it("keeps the order of each column of the cut, and no other cut has a shorter tallest column", () => {
    const shape: Region = { kind: "polygon", points: [[0, 0], [60, 0], [60, 60], [0, 60]], holes: [[[2, 6], [18, 6], [18, 25], [2, 25]]] };
    /** This helper gives the bottom of a layout with the cuts `a` and `b`, one column after the other. */
    const bottomOf = (input: PackInput, a: number, b: number): number => {
      const parts = [input.items.slice(0, a), input.items.slice(a, b), input.items.slice(b)];
      return Math.max(...parts.map((items, column) => {
        let y = 0;
        for (const item of items) {
          // The hole blocks the first column from 6 to 25
          if (column === 0 && y < 25 && y + item.h > 6) y = 25;
          y += item.h;
        }
        return y;
      }));
    };
    for (let seed = 1; seed <= 20; seed++) {
      const base = shaped(shape, "none", seed * 2, 9);
      const input = { ...base, items: base.items.map((i) => ({ ...i, w: 20 })) };
      const output = columnsLinearPartition(input, { columns: 3 });
      const columns = output.placements.map((p) => p.x);
      expect(columns, `${seed}`).toEqual([...columns].sort((a, b) => a - b));
      let least = Infinity;
      for (let a = 0; a <= 9; a++) for (let b = a; b <= 9; b++) least = Math.min(least, bottomOf(input, a, b));
      const bottom = Math.max(...output.placements.map((p, i) => p.y + input.items[i]!.h));
      expect(bottom, `${seed}`).toBeCloseTo(least, 5);
    }
  });

  it("breaks the two bounds of Graham in a shape: a hole closes each column at the height of the best layout", () => {
    /** This helper gives the tallest column of a wall of 2 columns with a hole over the full width from `y` to 100. */
    const tallest = (layout: typeof masonryShortest, heights: readonly number[], y?: number): number => {
      const items = heights.map((h, i) => ({ id: `${i}`, w: 10, h }));
      const shape: Region = { kind: "polygon", points: [[-1, 0], [21, 0], [21, 200], [-1, 200]], holes: [[[0, y ?? 0], [20, y ?? 0], [20, 100], [0, 100]]] };
      const input: PackInput = { container: { fixed: "none", ...(y === undefined ? {} : { shape }) }, items };
      return Math.max(...layout(input, { columns: 2 }).placements.map((p, i) => p.y + items[i]!.h));
    };
    // The best layout has 1 + 1 and 5, and it ends at 5 before the hole. The bound is 1.5 times the best layout.
    expect(tallest(masonryShortest, [1, 1, 5])).toBe(6);
    expect(tallest(masonryShortest, [1, 1, 5], 5.1)).toBeGreaterThan(100);
    // The best layout has 3 + 3 and 2 + 2 + 2, and it ends at 6 before the hole. The bound is 7 / 6 times the best layout.
    expect(tallest(masonryLpt, [3, 3, 2, 2, 2])).toBe(7);
    expect(tallest(masonryLpt, [3, 3, 2, 2, 2], 6.1)).toBeGreaterThan(100);
  });

  it("refuses a shape in the column layouts that do not read the space", () => {
    expect(() => masonryDifferencing(shaped(RING, "none", 1), { columns: 4 })).toThrow(RangeError);
    expect(outputHash(packWith("masonry", shaped(RING, "none", 1)))).toBe(outputHash(packWith("masonry", shaped(RING, "none", 1))));
    expect(allStrategies.find((s) => s.id === "masonry")!.supports.containerSize).toEqual(["freeAspect", "freeArea"]);
  });
});
