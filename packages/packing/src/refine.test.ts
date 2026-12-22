// The stage refine of packSpace and the function refineWith of roadmap item k213. Each test uses made-up inputs.
import { checkConfig, configId } from "@mark1russell7/layout-contract";
import { describe, expect, it } from "vitest";
import {
  checkHard,
  COMPOSITE_REFINERS,
  MECHANICS,
  mulberry32,
  outputHash,
  packConfig,
  packSpace,
  packWith,
  REFINERS,
  refineWith,
  UnsupportedCell,
  type Item,
  type PackInput,
  type PackOutput,
  type Refiner,
  type StrategyConfig,
} from "./index.ts";

const named = packSpace.named!;

/** This function gives a made-up strip of width 200, with links between the neighbors of the input. */
function strip(seed: number, count: number, more: Partial<PackInput> = {}): PackInput {
  const random = mulberry32(seed);
  const items: Item[] = [];
  for (let i = 0; i < count; i++) items.push({ id: `i${i}`, w: 5 + Math.floor(random() * 60), h: 5 + Math.floor(random() * 60) });
  const links = items.slice(1).map((_, i) => ({ a: i, b: i + 1 }));
  return { container: { fixed: "width", w: 200 }, items, links, ...more } as PackInput;
}

/** This function gives the sum of the hard rule breaks of a layout. */
const breaks = (input: PackInput, output: PackOutput): number => Object.values(checkHard(input, output)).reduce<number>((sum, v) => sum + (typeof v === "number" ? v : 0), 0);

/** This function gives the config with a refiner in its stage refine. */
const withRefine = (config: StrategyConfig, option: string): StrategyConfig => ({ ...config, stages: { ...config.stages, refine: { option } } });

/** The placements that a refiner takes from the stage: the standalone placements for rectangles. */
const STANDALONE = ["sleator", "shelf-breaks", "shelf-online", "shelf-split-fit", "shelf-floor-ceiling", "shelf-knapsack", "corner-points", "extreme-points", "skyline-score", "beam", "exact-strip", "binary-height", "near-rects", "raster-nofit"];

const input = strip(7, 12);
const base = packWith("maxrects", input, { rule: "bl" }, 3);
const member = { id: "maxrects-bl", strategy: "maxrects", options: { rule: "bl" } };

describe("refineWith", () => {
  it("gives the output of the composite strategy with the same base", () => {
    const want: Readonly<Record<(typeof COMPOSITE_REFINERS)[number], PackOutput>> = {
      relax: packWith("relax", input, { member }, 3),
      "relax-pull": packWith("relax", input, { member, strength: 0, pull: 1 }, 3),
      force: packWith("force", input, { member }, 3),
      "overlap-min": packWith("overlap-min", input, { member, iterations: 1024 }, 3),
    };
    for (const refiner of COMPOSITE_REFINERS) expect([refiner, outputHash(refineWith(input, base, refiner, 3))]).toEqual([refiner, outputHash(want[refiner])]);
  });

  it("refines the output of a composite that the space cannot refine", () => {
    const packed = packConfig(input, named["restarts-maxrects-bl-k16"]!, 3);
    const refined = refineWith(input, packed, "force", 3);
    expect(breaks(input, refined)).toBe(0);
    expect(JSON.stringify(refined.placements)).not.toBe(JSON.stringify(packed.placements));
  });

  it("does not change its arguments, and keeps the placed set", () => {
    const copy = JSON.stringify([input, base]);
    for (const refiner of REFINERS) expect(refineWith(input, base, refiner).placements.map((p) => p.id)).toEqual(base.placements.map((p) => p.id));
    expect(JSON.stringify([input, base])).toBe(copy);
  });

  it("refuses an unknown refiner and an input that the pass does not take", () => {
    expect(() => refineWith(input, base, "melt" as Refiner)).toThrow(RangeError);
    const shaped = strip(7, 4, { container: { fixed: "size", w: 200, h: 200, shape: { kind: "circle", cx: 100, cy: 100, r: 100 } } } as Partial<PackInput>);
    for (const refiner of REFINERS) expect(() => refineWith(shaped, base, refiner)).toThrow(UnsupportedCell);
    const fixed = strip(7, 4, { container: { fixed: "size", w: 200, h: 200 } } as Partial<PackInput>);
    expect(() => refineWith(fixed, base, "overlap-min")).toThrow(UnsupportedCell);
  });
});

describe("the stage refine of packSpace", () => {
  it("packs each standalone placement and refines it, with no new hard rule break", () => {
    let moved = 0;
    for (const id of STANDALONE) {
      for (const refiner of COMPOSITE_REFINERS) {
        const plain = packConfig(input, named[id]!, 3);
        const output = packConfig(input, withRefine(named[id]!, refiner), 3);
        expect([id, refiner, breaks(input, output)]).toEqual([id, refiner, 0]);
        expect([id, refiner, outputHash(output)]).toEqual([id, refiner, outputHash(refineWith(input, plain, refiner, 3))]);
        if (JSON.stringify(output.placements) !== JSON.stringify(plain.placements)) moved++;
      }
    }
    expect(moved).toBeGreaterThan(STANDALONE.length);
  });

  it("gives one config for one layout: a placement that a composite takes has no stage refine, and a composite has none", () => {
    for (const refiner of COMPOSITE_REFINERS) {
      for (const id of ["rows", "skyline", "shelf", "maxrects", "guillotine", "push", "bottom-left", "best-fit", "hole-degree", "circle-quasi-physical", "circle-threshold"]) {
        expect([id, checkConfig(packSpace, withRefine(named[id]!, refiner)).some((b) => b.claim === "constraint")]).toEqual([id, true]);
        expect(() => packConfig(input, withRefine(named[id]!, refiner))).toThrow(RangeError);
      }
    }
    expect(() => packConfig(input, withRefine(named["relax-rows"]!, "force"))).toThrow(/meta option/);
  });

  it("makes a hybrid from each placement of rectangles and a physical pass, with no hard rule break", () => {
    let moved = 0;
    for (const mechanic of MECHANICS) {
      for (const id of ["rows", "skyline", "shelf", "maxrects-bl", "guillotine", "bottom-left", "corner-points"]) {
        const config = withRefine(named[id]!, mechanic);
        expect([id, mechanic, checkConfig(packSpace, config)]).toEqual([id, mechanic, []]);
        const plain = packConfig(input, named[id]!, 3);
        const output = packConfig(input, config, 3);
        expect([id, mechanic, breaks(input, output)]).toEqual([id, mechanic, 0]);
        expect([id, mechanic, outputHash(output)]).toEqual([id, mechanic, outputHash(refineWith(input, plain, mechanic, 3))]);
        if (JSON.stringify(output.placements) !== JSON.stringify(plain.placements)) moved++;
      }
      for (const id of ["circle-quasi-physical", "circle-threshold"]) expect(checkConfig(packSpace, withRefine(named[id]!, mechanic)).some((b) => b.claim === "constraint")).toBe(true);
    }
    expect(moved).toBeGreaterThan(MECHANICS.length * 4);
  });

  it("refuses an input before the other stages pack, and keeps the config ids without the stage", () => {
    const fixed = strip(7, 4, { container: { fixed: "size", w: 200, h: 400 } } as Partial<PackInput>);
    expect(() => packConfig(fixed, withRefine(named["corner-points"]!, "overlap-min"))).toThrow(UnsupportedCell);
    expect(configId(packSpace, named["corner-points"]!)).not.toBe(configId(packSpace, withRefine(named["corner-points"]!, "relax")));
    expect(Object.keys(packSpace.stages.find((s) => s.name === "refine")!)).toContain("omitUnused");
  });
});
