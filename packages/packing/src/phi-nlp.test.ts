import { boundsOf, turnBox } from "@mark1russell7/layout-contract";
import { checkHard, outputHash, packPhi, packWith, PHI_STAGE, phiFunction, type Item, type PackInput, type PackOutput, type Region } from "@mark1russell7/packing";
import { describe, expect, it } from "vitest";
import { crossingPairs, rasterFamily } from "../bench/raster-nofit.ts";
import { shapeInput } from "../bench/shape-inputs.ts";

// The nonlinear program of roadmap item k99. Made-up inputs only.

/** This function gives the outline of a placed item in its own frame. */
const outline = (item: Item): Region => item.shape ?? { kind: "rect", x: 0, y: 0, w: item.w, h: item.h };

/** This function gives the smallest phi-function over the pairs of an output, and the largest distance of an item over a wall. */
function audit(input: PackInput, output: PackOutput): { least: number; over: number } {
  const items = new Map(input.items.map((i) => [i.id, i]));
  const placed = output.placements.map((p) => ({ p, region: outline(p.turn === 90 ? turnBox(items.get(p.id)!) : items.get(p.id)!) }));
  const inset = input.container.inset ?? 0;
  let least = Infinity;
  let over = -Infinity;
  for (const [i, a] of placed.entries()) {
    const b = boundsOf(a.region);
    over = Math.max(over, inset - a.p.x - b.x, inset - a.p.y - b.y, a.p.x + b.x + b.w + inset - output.size.w, a.p.y + b.y + b.h + inset - output.size.h);
    for (const c of placed.slice(i + 1)) least = Math.min(least, phiFunction(a.region, c.region)(c.p.x - a.p.x, c.p.y - a.p.y));
  }
  return { least, over };
}

const stage = (output: PackOutput): Readonly<Record<string, number>> => output.trace!.find((t) => t.id === PHI_STAGE)!.measures!;

describe("packPhi", () => {
  it("gives layouts with no overlap that are shorter than bbox", () => {
    for (let seed = 1; seed <= 6; seed++) {
      const input = rasterFamily(seed, 16);
      const output = packPhi(input, { seed, starts: 8 });
      const { least, over } = audit(input, output);
      expect(least).toBeGreaterThanOrEqual(0);
      expect(over).toBeLessThanOrEqual(1e-12);
      expect(crossingPairs(input, output)).toBe(0);
      expect(output.overflow).toEqual([]);
      expect(output.size.h).toBeLessThan(packWith("bbox", input, {}, seed).size.h);
    }
  });

  it("is not taller than bbox with one start, and more starts are not taller", () => {
    for (let seed = 1; seed <= 4; seed++) {
      const input = rasterFamily(seed, 12);
      const heights = [1, 4, 16].map((starts) => packPhi(input, { seed, starts }).size.h);
      expect(heights[0]).toBeLessThanOrEqual(packWith("bbox", input, {}, seed).size.h);
      expect(heights).toEqual(heights.toSorted((a, b) => b - a));
    }
  });

  it("puts a small item in the opening of a cup", () => {
    const cup: Item = { id: "cup", w: 10, h: 10, shape: { kind: "polygon", points: [[0, 0], [2, 0], [2, 8], [8, 8], [8, 0], [10, 0], [10, 10], [0, 10]] } };
    const input: PackInput = { container: { fixed: "width", w: 10 }, items: [cup, { id: "disc", w: 5, h: 5, shape: { kind: "circle", cx: 2.5, cy: 2.5, r: 2.5 } }] };
    expect(packWith("bbox", input).size.h).toBe(15);
    expect(packPhi(input).size.h).toBeCloseTo(10, 3);
  });

  it("keeps the gap and the inset", () => {
    const input: PackInput = { ...rasterFamily(3, 10), gap: 0.5 };
    const inset: PackInput = { ...input, container: { ...input.container, inset: 1 } };
    const output = packPhi(inset, { starts: 6 });
    const { least, over } = audit(inset, output);
    expect(least).toBeGreaterThanOrEqual(0.5);
    expect(over).toBeLessThanOrEqual(1e-12);
    expect(stage(output)["phi.kept"]).toBeGreaterThan(0);
  });

  it("puts more items in a container of fixed size than bbox, and it gives the rest as overflow", () => {
    let more = 0;
    for (let seed = 1; seed <= 4; seed++) {
      const wide = rasterFamily(seed, 14);
      const h = Math.floor(packWith("bbox", wide, {}, seed).size.h * 0.9);
      const input: PackInput = { ...wide, container: { fixed: "size", w: wide.container.w!, h } };
      const output = packPhi(input, { seed });
      const { least, over } = audit(input, output);
      expect(least).toBeGreaterThanOrEqual(0);
      expect(over).toBeLessThanOrEqual(1e-12);
      expect(output.placements.length + output.overflow.length).toBe(14);
      expect(output.overflow.length).toBeLessThanOrEqual(packWith("bbox", input, {}, seed).overflow.length);
      more += packWith("bbox", input, {}, seed).overflow.length - output.overflow.length;
    }
    expect(more).toBeGreaterThan(0);
  });

  it("turns a turnable item from start to start", () => {
    const { schema: _, id: __, source: ___, boxes, ...rest } = shapeInput("polygon", 2, { count: 10, turnable: true });
    const input = { ...rest, items: boxes } as PackInput;
    const output = packPhi(input, { starts: 24, seed: 2 });
    expect(audit(input, output).least).toBeGreaterThanOrEqual(0);
    expect(output.size.h).toBeLessThan(packWith("bbox", input, {}, 2).size.h);
  });

  it("keeps the circles apart by the exact check", () => {
    const { schema: _, id: __, source: ___, boxes, ...rest } = shapeInput("circle", 1, { count: 16 });
    const input = { ...rest, items: boxes } as PackInput;
    const output = packPhi(input, { starts: 8 });
    expect(checkHard(input, output)).toEqual({ "no-overlap": 0, "in-container": 0, "locked-kept": 0, complete: 0 });
  });

  it("gives the same bytes for the same seed, and its trace has the counts of the solve", () => {
    const input = rasterFamily(5, 12);
    const output = packPhi(input, { seed: 7, starts: 6 });
    expect(outputHash(packPhi(input, { seed: 7, starts: 6 }))).toBe(outputHash(output));
    const measures = stage(output);
    expect(measures["phi.starts"]).toBe(6);
    expect(measures["phi.solved"]).toBeGreaterThanOrEqual(measures["phi.kept"]!);
    expect(measures["phi.evals"]).toBeGreaterThan(0);
  });

  it("gives an empty output for no item", () => {
    expect(packPhi({ container: { fixed: "width", w: 5 }, items: [] }).placements).toEqual([]);
  });

  it("refuses each field that it does not read", () => {
    const input = rasterFamily(1, 3);
    const bad: PackInput[] = [
      { ...input, container: { fixed: "none" } },
      { ...input, container: { fixed: "size", w: 9, h: 9, shape: { kind: "circle", cx: 5, cy: 5, r: 4 } } },
      { ...input, pairGaps: [{ a: "i0", b: "i1", gap: 1 }] },
      { ...input, obstacles: [{ id: "o", region: { kind: "rect", x: 0, y: 0, w: 1, h: 1 } }] },
      { ...input, items: [{ id: "m", w: 1, h: 1, margin: 1 }] },
      { ...input, items: [{ id: "l", w: 1, h: 1, x: 0, y: 0, locked: true }] },
    ];
    for (const one of bad) expect(() => packPhi(one)).toThrow(RangeError);
    expect(() => packPhi(input, { starts: 0 })).toThrow(RangeError);
  });
});
