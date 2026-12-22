import { random } from "@mark1russell7/rigor-generators";
import { describe, expect, it } from "vitest";
import type { PackInput, PackOutput } from "./contract.ts";
import { rectGrid } from "./generators.ts";
import { toPackInput } from "./layout-input.ts";
import { MEASURE_SPECS } from "./measures.ts";
import { openArea, partMeasures } from "./part-measures.ts";
import { packWith } from "./registry.ts";
import type { SpaceRect } from "./space.ts";

/** This function gives an output with a placement of each item at its place in the list. */
function at(...places: [id: string, x: number, y: number][]): PackOutput {
  return { placements: places.map(([id, x, y]) => ({ id, x, y })), overflow: [], size: { w: 0, h: 0 }, moved: [], trace: [] };
}

/** This function gives the open area by a test of each square with whole coordinates. The blockers have whole coordinates. */
function openByCells(w: number, h: number, blockers: readonly SpaceRect[], side: number): number {
  const taken = (x: number, y: number): boolean => blockers.some((b) => x >= b.x && x < b.x + b.w && y >= b.y && y < b.y + b.h);
  const open = new Set<number>();
  for (let y = 0; y + side <= h; y++) for (let x = 0; x + side <= w; x++) {
    const cells: [number, number][] = [];
    for (let j = 0; j < side; j++) for (let i = 0; i < side; i++) cells.push([x + i, y + j]);
    if (!cells.some(([i, j]) => taken(i, j))) for (const [i, j] of cells) open.add(j * w + i);
  }
  return open.size;
}

describe("openArea", () => {
  it("gives the area of a count of cells, on 300 random regions", () => {
    const rng = random(44);
    let partial = 0;
    for (let k = 0; k < 300; k++) {
      const w = rng.int(1, 16);
      const h = rng.int(1, 16);
      const side = rng.int(1, 5);
      const blockers = Array.from({ length: rng.int(0, 6) }, () => ({ x: rng.int(-2, w), y: rng.int(-2, h), w: rng.int(1, 6), h: rng.int(1, 6) }));
      const want = openByCells(w, h, blockers, side);
      const empty = openByCells(w, h, blockers, 1);
      if (want > 0 && want < empty) partial++;
      // The slack keeps a corridor with exactly the side open, as `partMeasures` does
      expect(openArea(w, h, blockers, side - 1e-7), JSON.stringify({ w, h, side, blockers })).toBeCloseTo(want, 4);
    }
    // The test has regions with a part that the square covers and a part that it does not
    expect(partial).toBeGreaterThan(50);
  });

  it("gives 0 for a square larger than the region and for a side of 0", () => {
    expect(openArea(10, 4, [], 5)).toBe(0);
    expect(openArea(10, 4, [], 0)).toBe(0);
    expect(openArea(10, 4, [], 4)).toBeCloseTo(40, 6);
  });
});

/** A container 100 wide with an obstacle in the middle of its second band. */
const AROUND: PackInput = {
  container: { w: 100, fixed: "width" },
  obstacles: [{ id: "o", region: { kind: "rect", x: 40, y: 20, w: 20, h: 30 } }],
  items: [
    { id: "a", w: 100, h: 20 },
    { id: "b", w: 40, h: 30 },
    { id: "c", w: 40, h: 30 },
    { id: "d", w: 100, h: 20 },
  ],
};

describe("partMeasures", () => {
  it("gives the fill 1, no sliver and no break for an exact tiling around an obstacle", () => {
    const read = partMeasures(AROUND, at(["a", 0, 0], ["b", 0, 20], ["c", 60, 20], ["d", 0, 50]))!;
    expect(read.measures).toEqual({ "pack.part.fill": 1, "pack.slivers": 0, "pack.order.partBreaks": 0 });
    expect(read.parts).toEqual([
      { id: "band0.0", area: 2000, fill: 1, boxes: 1 },
      { id: "band1.1", area: 1200, fill: 1, boxes: 1 },
      { id: "band1.2", area: 1200, fill: 1, boxes: 1 },
      { id: "band2.3", area: 2000, fill: 1, boxes: 1 },
    ]);
  });

  it("counts a step back to an earlier part, and gives the fill of each part", () => {
    // b goes to the right part and c to the left part: one step back. d is not placed, so the last part is not in the list.
    const read = partMeasures(AROUND, at(["a", 0, 0], ["b", 60, 20], ["c", 0, 20]))!;
    expect(read.measures["pack.order.partBreaks"]).toBe(1);
    expect(read.parts.map((p) => p.id)).toEqual(["band0.0", "band1.1", "band1.2"]);
    const without = partMeasures(AROUND, at(["a", 0, 0], ["c", 60, 20]))!;
    expect(without.parts.map((p) => p.fill)).toEqual([1, 0, 1]);
    expect(without.measures["pack.part.fill"]).toBeCloseTo(3200 / 4400, 12);
    // The left part is 40 by 30, and the smallest side of the boxes is 20: a square covers all of it
    expect(without.measures["pack.slivers"]).toBeCloseTo(0, 6);
  });

  it("gives the empty strip that is narrower than the smallest side as a sliver", () => {
    const input: PackInput = {
      container: { w: 100, h: 100, fixed: "size" },
      items: [{ id: "a", w: 45, h: 50 }, { id: "b", w: 45, h: 50 }, { id: "c", w: 60, h: 50 }],
    };
    // The strip at the right of b is 10 by 50, and the space at the right of c is 40 by 50. The smallest side is 45.
    const read = partMeasures(input, at(["a", 0, 0], ["b", 45, 0], ["c", 0, 50]))!;
    expect(read.measures["pack.part.fill"]).toBeCloseTo(0.75, 12);
    expect(read.measures["pack.slivers"]).toBeCloseTo(0.25, 6);
    // With a smallest side of 40, the space at the right of c takes a square of 40 at each place of its height. The strip stays a sliver.
    const thin = partMeasures({ ...input, items: [{ id: "a", w: 50, h: 40 }, { id: "b", w: 40, h: 50 }, { id: "c", w: 60, h: 50 }] }, at(["a", 0, 0], ["b", 50, 0], ["c", 0, 50]))!;
    // Slivers: 50 by 10 under a, and 10 by 50 at the right of b, which joins no wide space
    expect(thin.measures["pack.slivers"]).toBeCloseTo(0.1, 5);
  });

  it("reads the places with the margins and the gap, so a tiling with a gap has no waste", () => {
    const input: PackInput = {
      container: { w: 106, h: 50, fixed: "size" },
      gap: 4,
      items: [{ id: "a", w: 50, h: 50 }, { id: "b", w: 50, h: 50, margin: { top: 0, right: 0, bottom: 0, left: 2 } }],
    };
    const read = partMeasures(input, at(["a", 0, 0], ["b", 56, 0]))!;
    expect(read.measures["pack.part.fill"]).toBeCloseTo(1, 12);
    expect(read.measures["pack.slivers"]).toBeCloseTo(0, 12);
  });

  it("reads a turned item with its size after the turn", () => {
    const input: PackInput = { container: { w: 30, h: 60, fixed: "size" }, items: [{ id: "a", w: 60, h: 30, turnable: true }] };
    const output: PackOutput = { ...at(), placements: [{ id: "a", x: 0, y: 0, turn: 90 }] };
    expect(partMeasures(input, output)!.measures["pack.part.fill"]).toBeCloseTo(1, 12);
  });

  it("gives undefined for a cell outside the split, for a round obstacle and for an empty output", () => {
    const items = [{ id: "a", w: 10, h: 10 }];
    const out = at(["a", 0, 0]);
    expect(partMeasures({ container: { fixed: "none" }, items }, out)).toBeUndefined();
    expect(partMeasures({ container: { h: 50, fixed: "height" }, items }, out)).toBeUndefined();
    expect(partMeasures({ container: { w: 50, h: 50, fixed: "size" }, items, obstacles: [{ id: "o", region: { kind: "circle", cx: 30, cy: 30, r: 5 } }] }, out)).toBeUndefined();
    expect(partMeasures({ container: { w: 50, h: 50, fixed: "size" }, items }, at())).toBeUndefined();
  });

  it("stays in the range of each spec, and the slivers are not more than the empty share", () => {
    let read = 0;
    let slivers = 0;
    let breaks = 0;
    for (const obstacles of ["center", "scattered", "corridors"] as const) for (const containerSize of ["fixed", "freeHeight"] as const) for (const gap of [0, 6]) for (let seed = 0; seed < 4; seed++) {
      const base = toPackInput(rectGrid.generate(seed, { containerShape: "rect", containerSize, obstacles, sizes: "uniform", count: 40 }));
      const input: PackInput = { ...base, gap };
      for (const id of ["skyline", "maxrects", "rows"]) {
        const found = partMeasures(input, packWith(id, input));
        if (found === undefined) continue;
        const { measures, parts } = found;
        for (const [key, value] of Object.entries(measures)) {
          const spec = MEASURE_SPECS[key as keyof typeof measures];
          expect(value, `${id} ${key}`).toBeGreaterThanOrEqual(spec.min!);
          expect(value, `${id} ${key}`).toBeLessThanOrEqual(spec.max!);
        }
        expect(measures["pack.slivers"]).toBeLessThanOrEqual(1 - measures["pack.part.fill"] + 1e-9);
        const area = parts.reduce((s, p) => s + p.area, 0);
        expect(parts.reduce((s, p) => s + p.area * p.fill, 0) / area).toBeCloseTo(measures["pack.part.fill"], 9);
        if (measures["pack.slivers"] > 0.01) slivers++;
        if (measures["pack.order.partBreaks"] > 0) breaks++;
        read++;
      }
    }
    expect(read).toBeGreaterThan(60);
    // The measures move on real layouts
    expect(slivers).toBeGreaterThan(20);
    expect(breaks).toBeGreaterThan(20);
  });
});
