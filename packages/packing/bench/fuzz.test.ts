import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { cellOf, unsupportedOf, type PackInput, type PackOutput, type Supports } from "../src/index.ts";
import { benchEntry, benchPack, benchStrategy } from "./controls.ts";
import { ENTRIES } from "./entries.ts";
import { brokenProperties, fuzzEntry, fuzzPack, fuzzText, inputArbitrary } from "./fuzz.ts";

/** The runs of one entry in this test. `node bench/fuzz.ts` takes a larger count. */
const RUNS = 40;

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
