import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { cellOf, unsupportedOf, type PackInput, type PackOutput, type Supports } from "../src/index.ts";
import { benchEntry, benchPack, benchStrategy } from "./controls.ts";
import { ENTRIES, FREE_FORM_ENTRIES } from "./entries.ts";
import { brokenProperties, fuzzEntry, fuzzPack, fuzzSupports, fuzzText, inputArbitrary } from "./fuzz.ts";

/** The runs of one entry in this test. `node bench/fuzz.ts` takes a larger count. */
const RUNS = 40;

/** The runs of the slow compositions. The width search packs 8 times, so 40 runs of these take some seconds. */
const SLOW_RUNS: Readonly<Record<string, number>> = { "aspect-fit-exact-strip": 20, "aspect-fit-raster-nofit": 8, "aspect-fit-overlap-min-maxrects-bl-k8192": 15, "aspect-fit-overlap-min-skyline-k8192": 15 };

const RECT: Supports = { containerSize: ["fixed", "freeHeight"], containerShape: ["rect"], obstacleMove: [], itemShape: ["rect"], rotation: ["none"], order: ["free"], groups: ["none"], mode: ["offline"] };
const ALL: Supports = { ...RECT, rotation: ["none", "quarter"], containerSize: ["fixed", "freeHeight", "freeWidth", "freeAspect", "freeArea"], containerShape: ["rect", "circle", "polygon", "convex", "holes"], obstacleMove: ["fixed"], order: ["free", "soft"] };
const rows = (input: PackInput, seed: number): PackOutput => benchPack("rows", input, {}, seed);
const edit = (change: (output: PackOutput, input: PackInput) => Partial<PackOutput>) => (input: PackInput, seed: number): PackOutput => {
  const output = rows(input, seed);
  return { ...output, ...change(output, input) };
};

describe("the inputs of the fuzzer", () => {
  it("are valid, are in the cells of the strategy, and reach each cell", () => {
    const seen = new Set<string>();
    const inputs = fc.sample(inputArbitrary(ALL), { numRuns: 600, seed: 3 });
    for (const input of inputs) {
      const cell = cellOf(input);
      expect(unsupportedOf(ALL, cell)).toBeUndefined();
      seen.add(cell.containerSize).add(cell.containerShape);
      if (input.obstacles !== undefined) seen.add("obstacle");
      if (input.items.some((i) => i.locked === true)) seen.add("locked");
      if (input.items.some((i) => i.turnable === true)) seen.add("turnable");
      if (input.gap !== undefined) seen.add("gap");
      if (input.items.some((i) => !Number.isInteger(i.w))) seen.add("tenths");
      if (input.items.length === 0) seen.add("empty");
    }
    for (const want of ["fixed", "freeHeight", "freeWidth", "freeAspect", "freeArea", "rect", "circle", "polygon", "holes", "obstacle", "locked", "turnable", "gap", "tenths", "empty"]) expect([want, seen.has(want)]).toEqual([want, true]);
  });

  it("are the same for the same seed", () => {
    const sample = (seed: number): string => JSON.stringify(fc.sample(inputArbitrary(ALL), { numRuns: 20, seed }));
    expect(sample(5)).toBe(sample(5));
    expect(sample(5)).not.toBe(sample(6));
  });
});

describe("the fuzzer finds a faulty pack", () => {
  // Each pack has one fault. The fuzzer names its property and shrinks the input to the few items that show it.
  const faults: [string, (input: PackInput, seed: number) => PackOutput, number][] = [
    ["no-overlap", edit((o) => ({ placements: o.placements.map((p) => ({ ...p, x: o.placements[0]!.x, y: o.placements[0]!.y })) })), 2],
    ["in-container", edit((o) => ({ placements: o.placements.map((p) => ({ ...p, x: p.x - 1000 })) })), 1],
    ["complete", edit((o) => ({ placements: o.placements.slice(1) })), 1],
    ["one-place", edit((o) => ({ overflow: [...o.overflow, ...o.placements.slice(0, 1).map((p) => p.id)] })), 1],
    ["obstacles-kept", edit(() => ({ moved: [{ id: "none", x: 0, y: 0 }] as PackOutput["moved"] })), 0],
    ["no-error", (input, seed) => { if (input.items.length > 3) throw new Error("more than 3 items"); return rows(input, seed); }, 4],
    ["input-kept", (input, seed) => { (input.items as unknown as unknown[]).push(...input.items.slice(0, 0)); return rows(input, seed); }, 0],
  ];
  it.each(faults)("%s", (property, pack, items) => {
    const { failure } = fuzzPack("faulty", RECT, pack, { runs: 200, seed: 1 });
    expect(failure?.properties).toContain(property);
    expect(failure?.input.items.length).toBe(items);
    // The path of the report starts at the smallest input, so a person sees the failure at once.
    const again = fuzzPack("faulty", RECT, pack, { runs: 200, seed: failure!.seed, path: failure!.path });
    expect(again.failure?.input).toEqual(failure!.input);
    expect(fuzzText(again)).toContain(`--seed ${failure!.seed}`);
  });

  it("deterministic", () => {
    let calls = 0;
    const pack = edit((o) => ({ size: { ...o.size, h: o.size.h + calls++ } }));
    expect(fuzzPack("faulty", RECT, pack, { runs: 20 }).failure?.properties).toContain("deterministic");
  });

  it("a refusal is not a failure", () => {
    const shape: PackInput = { container: { fixed: "none" }, items: [{ id: "a", w: 1, h: 1 }] };
    const { strategy, options } = benchEntry("sleator");
    expect(benchStrategy(strategy).supports.containerSize).not.toContain("freeAspect");
    expect(brokenProperties(shape, (input, seed) => benchPack(strategy, input, options, seed), 0)).toBeUndefined();
  });
});

describe("each entry of the bench keeps the hard rules on random inputs", () => {
  it.each(ENTRIES.map((e) => e.id))("%s", (id) => {
    const result = fuzzEntry(id, { runs: RUNS, seed: 20, maxItems: 8 });
    expect(result.failure === undefined ? "" : fuzzText(result)).toBe("");
    // A refused input does not count, so each entry packs the full count.
    expect(result.packed).toBeGreaterThanOrEqual(RUNS);
  });
});

describe("each free form by composition gives a legal placement on random inputs", () => {
  // The bug: the wrapper gives a size that is smaller than the content, or takes the placement of one width and the size of
  // another. A free side goes from the origin to the size of the output, so `in-container` reads the box that the output states.
  it("gets only the free sizes that its base refuses, so the width search makes each output", () => {
    for (const e of FREE_FORM_ENTRIES) expect([e.id, fuzzSupports(e.id).containerSize]).toEqual([e.id, ["freeAspect", "freeArea"]]);
    for (const e of ENTRIES) expect(fuzzSupports(e.id)).toBe(benchStrategy(e.strategy).supports);
  });

  it.each(FREE_FORM_ENTRIES.map((e) => e.id))("%s", (id) => {
    const runs = SLOW_RUNS[id] ?? RUNS;
    // A free size has room for each item, so an output with an overflow is a fault here
    let overflow = 0;
    const e = benchEntry(id);
    const result = fuzzPack(id, fuzzSupports(id), (input, seed) => {
      const output = benchPack(e.strategy, input, e.options, seed);
      overflow += output.overflow.length;
      return output;
    }, { runs, seed: 20, maxItems: 8 });
    expect(result.failure === undefined ? "" : fuzzText(result)).toBe("");
    expect(result.packed).toBeGreaterThanOrEqual(runs);
    expect(overflow).toBe(0);
  }, 30_000);

  it("finds an output with a size that is smaller than its content, or with two items on one place", () => {
    const id = "aspect-fit-shelf-online";
    const e = benchEntry(id);
    const faulty = (change: (o: PackOutput) => Partial<PackOutput>) =>
      fuzzPack(id, fuzzSupports(id), (input, seed) => {
        const o = benchPack(e.strategy, input, e.options, seed);
        return { ...o, ...change(o) };
      }, { runs: RUNS, seed: 20, maxItems: 8 }).failure;
    const narrow = faulty((o) => ({ size: { w: o.size.w * 0.9, h: o.size.h } }));
    expect(narrow?.properties).toEqual(["in-container"]);
    expect(narrow?.input.items.length).toBe(1);
    const stacked = faulty((o) => ({ placements: o.placements.map((p) => ({ ...p, x: o.placements[0]!.x, y: o.placements[0]!.y })) }));
    expect(stacked?.properties).toContain("no-overlap");
    expect(stacked?.input.items.length).toBe(2);
  });
});
