import { structureMeasures, withOrbits } from "@mark1russell7/layout-contract";
import fc from "fast-check";
import { describe, expect, it, vi } from "vitest";
import { checkHard, fnv1a32, MAXRECTS_RULES, packWith, rectGrid, toPackInput, type Item, type LayoutInput, type PackInput, type PackOutput, type Sides } from "./index.ts";
import { outputForm } from "./layout-input.ts";
import { orbitToll } from "./orbit-cost.ts";

// The orbit of a box as a soft cost of `maxrects` (`docs/PACKER.md`, "The orbit of a box"). Made-up inputs only.

const CLEAN = { "no-overlap": 0, "in-container": 0, "locked-kept": 0, complete: 0 };
const CONTAINERS = ["fixed", "freeHeight", "freeWidth", "freeAspect", "freeArea"] as const;

/** This function makes a generated file of the grid of the package. */
const fileOf = (seed: number, containerSize: (typeof CONTAINERS)[number], count = 24): LayoutInput =>
  rectGrid.generate(seed, { containerShape: "rect", containerSize, obstacles: "none", sizes: "uniform", count });

/** This function gives the share of the rings that other boxes cover, from the measure of the contract. */
function orbitShare(input: PackInput, output: PackOutput): number {
  const at = new Map(output.placements.map((p) => [p.id, p]));
  const boxes = input.items.flatMap((b) => {
    const p = at.get(b.id);
    if (p === undefined) return [];
    const [w, h] = p.turn === 90 ? [b.h, b.w] : [b.w, b.h];
    return [{ id: b.id, x: p.x, y: p.y, w, h, ...(b.orbit === undefined ? {} : { orbit: b.orbit }) }];
  });
  return structureMeasures({ boxes, edges: [] })["structure.orbit.boxes"]!;
}

/** This function gives the smallest area of a rectangle around the placed boxes. */
function areaOf(input: PackInput, output: PackOutput): number {
  const at = new Map(output.placements.map((p) => [p.id, p]));
  let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const b of input.items) {
    const p = at.get(b.id)!;
    x0 = Math.min(x0, p.x);
    y0 = Math.min(y0, p.y);
    x1 = Math.max(x1, p.x + b.w);
    y1 = Math.max(y1, p.y + b.h);
  }
  return (x1 - x0) * (y1 - y0);
}

const mean = (values: readonly number[]): number => values.reduce((a, b) => a + b, 0) / values.length;

describe("maxrects: a list with no orbit", () => {
  // The size search of the free forms does not round its widths, and this moved 4 of the 72 packs of the free forms.
  // The other forms have the hash from before the field.
  it.each([
    { forms: ["fixed", "freeHeight", "freeWidth"] as const, hash: 1219805541 },
    { forms: ["freeAspect", "freeArea"] as const, hash: 4184456049 },
  ])("gives the stored places with no field, for each rule and turn of $forms", ({ forms, hash }) => {
    let text = "";
    for (const rule of MAXRECTS_RULES) {
      for (const container of forms) {
        for (const seed of [1, 2, 3]) {
          for (const rotate of [false, true]) text += outputForm(packWith("maxrects", toPackInput(fileOf(seed, container)), { rule, rotate }, seed));
        }
      }
    }
    expect(fnv1a32(text)).toBe(hash);
  });

  it("gives the same places for no orbit, an orbit of 0 and a cost of 0", () => {
    fc.assert(
      fc.property(fc.nat(1e6), fc.constantFrom(...CONTAINERS), fc.constantFrom(...MAXRECTS_RULES), fc.boolean(), fc.integer({ min: 1, max: 30 }), (seed, container, rule, rotate, orbit) => {
        const file = fileOf(seed, container, 12);
        const plain = packWith("maxrects", toPackInput(file), { rule, rotate }, seed).placements;
        expect(packWith("maxrects", toPackInput(withOrbits(file, 0)), { rule, rotate }, seed).placements).toEqual(plain);
        expect(packWith("maxrects", toPackInput(withOrbits(file, orbit)), { rule, rotate, orbitCost: 0 }, seed).placements).toEqual(plain);
      }),
      { numRuns: 60, seed: 1229 },
    );
  });
});

/** This function gives a sample input with a gap, and an orbit on each box of `factor` times the gap. */
function sampleOf(seed: number, container: (typeof CONTAINERS)[number], factor: number): PackInput {
  const file = fileOf(seed, container);
  const gap = 0.15 * mean(file.boxes.map((b) => Math.min(b.w, b.h)));
  return toPackInput({ ...withOrbits(file, factor * gap), gap });
}

describe("maxrects: the orbit of a box as a soft cost", () => {
  it.each([...MAXRECTS_RULES])("lowers structure.orbit.boxes on the sample by 80% or more, with the rule %s", (rule) => {
    const before: number[] = [];
    const after: number[] = [];
    const area: number[] = [];
    for (const container of ["freeHeight", "freeWidth", "freeAspect", "freeArea"] as const) {
      for (const seed of [1, 2, 3, 4, 5]) {
        const input = sampleOf(seed, container, 2);
        const plain = packWith("maxrects", input, { rule, orbitCost: 0 }, seed);
        const soft = packWith("maxrects", input, { rule }, seed);
        expect(checkHard(input, soft)).toMatchObject(CLEAN);
        before.push(orbitShare(input, plain));
        after.push(orbitShare(input, soft));
        area.push(areaOf(input, soft) / areaOf(input, plain));
      }
    }
    expect(mean(before)).toBeGreaterThan(0.2);
    expect(mean(after)).toBeLessThan(0.2 * mean(before));
    // The orbit is a cost. The area grows, but less than by one half.
    expect(mean(area)).toBeLessThan(1.5);
  });

  it("changes nothing when the gap already keeps the orbits clear", () => {
    for (const container of CONTAINERS) {
      for (const factor of [0.5, 1]) {
        const input = sampleOf(1, container, factor);
        for (const rule of MAXRECTS_RULES) expect(packWith("maxrects", input, { rule }, 1).placements).toEqual(packWith("maxrects", input, { rule, orbitCost: 0 }, 1).placements);
      }
    }
  });

  it("keeps an orbit as a wish: a full container of a fixed size loses no box", () => {
    const items = Array.from({ length: 16 }, (_, i) => ({ id: `b${i}`, w: 25, h: 25, orbit: 10 }));
    const input: PackInput = { items, container: { fixed: "size", w: 100, h: 100 } };
    for (const rule of MAXRECTS_RULES) {
      const output = packWith("maxrects", input, { rule }, 1);
      expect(output.overflow).toEqual([]);
      expect(checkHard(input, output)).toMatchObject(CLEAN);
    }
  });

  it("keeps the orbits when a box has no place with them and without them", () => {
    const items: Item[] = [
      { id: "a", w: 40, h: 40, orbit: 15 },
      { id: "b", w: 40, h: 40 },
      { id: "large", w: 200, h: 10 },
    ];
    const output = packWith("maxrects", { items, container: { fixed: "size", w: 200, h: 40 } }, { rule: "bl" }, 1);
    const at = new Map(output.placements.map((p) => [p.id, p.x]));
    expect(output.overflow).toEqual(["large"]);
    expect(Math.abs(at.get("a")! - at.get("b")!)).toBe(55);
  });

  it.each(["circle", "polygon"] as const)("lowers structure.orbit.boxes in a %s with obstacles, and stays in the space", (containerShape) => {
    const before: number[] = [];
    const after: number[] = [];
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const file = rectGrid.generate(seed, { containerShape, containerSize: "fixed", obstacles: "scattered", sizes: "uniform", count: 12 });
      const input = toPackInput(withOrbits(file, 12));
      const plain = packWith("maxrects", input, { orbitCost: 0 }, seed);
      const soft = packWith("maxrects", input, {}, seed);
      expect(soft.placements.length).toBeGreaterThanOrEqual(plain.placements.length);
      expect(checkHard(input, soft)).toEqual(checkHard(input, plain));
      before.push(orbitShare(input, plain));
      after.push(orbitShare(input, soft));
    }
    expect(mean(after)).toBeLessThan(0.7 * mean(before));
  });

  it("reads only the near boxes for a place, so the cost of a search does not grow with the length of a strip", () => {
    const same = (v: number): Sides => ({ top: v, right: v, bottom: v, left: v });
    const readsOf = (rows: number): number => {
      const rects = Array.from({ length: 5 * rows }, () => ({ size: { x: 20, y: 20 } }));
      const toll = orbitToll(rects, new Map(rects.map((r) => [r, { margin: same(0), space: 0, orbit: same(5) }])))!;
      for (const [i, r] of rects.entries()) toll.add(r, false, 24 * (i % 5), 24 * Math.floor(i / 5), 20, 20);
      // Each box that a search reads takes 4 calls: two axes for each of the two rings.
      const calls = vi.spyOn(Math, "min");
      try {
        // The place has a depth of 1 in the ring of the box on its left side.
        expect(toll.read(rects[0], false, 120, 48, 20, 20)!.area).toBeGreaterThan(0);
        return calls.mock.calls.length / 4;
      } finally {
        calls.mockRestore();
      }
    };
    expect(readsOf(400)).toBe(readsOf(10));
    expect(readsOf(400)).toBeLessThanOrEqual(20);
  });

  it("stays out of the ring of a locked box, and reads each side of an orbit", () => {
    const locked: Item = { id: "locked", w: 40, h: 40, x: 0, y: 0, locked: true, orbit: { top: 0, right: 15, bottom: 0, left: 0 } };
    const input: PackInput = { items: [locked, { id: "free", w: 30, h: 40 }], container: { fixed: "size", w: 200, h: 40 } };
    const xOf = (options: { rule?: "bl" | "bssf"; orbitCost?: number }): number => packWith("maxrects", input, { rule: "bl", ...options }, 1).placements.find((p) => p.id === "free")!.x;
    expect(xOf({ orbitCost: 0 })).toBe(40);
    expect(xOf({})).toBe(55);
    // The rule `bl` asks only for a low place, so a way to the right is free. For `bssf`, a way of 15 costs more than a depth of 15 with a cost of 0.5.
    expect(xOf({ rule: "bssf" })).toBe(55);
    expect(xOf({ rule: "bssf", orbitCost: 0.5 })).toBe(40);
  });

  it("turns the orbit with its box", () => {
    // The first box fits only after a turn. Its right side is then its lower side.
    const turns: Item = { id: "turns", w: 20, h: 60, turnable: true, orbit: { top: 0, right: 12, bottom: 0, left: 0 } };
    const input: PackInput = { items: [turns, { id: "below", w: 60, h: 10 }], container: { fixed: "size", w: 60, h: 50 } };
    const output = packWith("maxrects", input, { rule: "bl", rotate: true }, 1);
    expect(output.placements.find((p) => p.id === "turns")!.turn).toBe(90);
    expect(output.placements.find((p) => p.id === "below")!.y).toBe(32);
  });

  it("changes the axes of an orbit for a container with a free width", () => {
    const first: Item = { id: "first", w: 50, h: 40, orbit: { top: 0, right: 15, bottom: 0, left: 0 } };
    const input: PackInput = { items: [first, { id: "second", w: 30, h: 40 }], container: { fixed: "height", h: 40 } };
    expect(packWith("maxrects", input, {}, 1).placements.find((p) => p.id === "second")!.x).toBe(65);
  });

  it("refuses a cost or an orbit that is not a finite number", () => {
    const input: PackInput = { items: [{ id: "a", w: 1, h: 1, orbit: 1 }], container: { fixed: "none" } };
    for (const orbitCost of [-1, Number.NaN, Infinity]) expect(() => packWith("maxrects", input, { orbitCost })).toThrow(RangeError);
    expect(() => packWith("maxrects", { ...input, items: [{ id: "a", w: 1, h: 1, orbit: Number.NaN }] })).toThrow(/orbit of the item "a"/);
  });
});
