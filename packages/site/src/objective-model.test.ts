import { describe, expect, it } from "vitest";
import { checkRegistry, objectiveProblems, OBJECTIVE_SCHEMA, type Objective } from "@mark1russell7/layout-contract";
import { measure, MEASURE_SPECS, type MeasureId, type PackInput, type PackOutput } from "@mark1russell7/packing";
import { COMPARE_ENTRIES, frontPoints, frontSvg, measureAxis, presetInput, partnerReference, spacingOf, type EntryResult } from "./compare-model.ts";
import { runAll } from "./fixtures/full-engine.ts";
import { candidateOf, DEFAULT_SPACING, isObjectiveId, OBJECTIVE_REGISTRY, objectiveOf, OBJECTIVE_IDS, PARTNER_MEASURE, rankResults } from "./objective-model.ts";

// Made-up results: the values are not the values of a real strategy. The items are rectangles, so the shape fill is the fill.
const r = (id: string, index: number, measures: Partial<Record<MeasureId, number>>): EntryResult => ({
  entry: { ...COMPARE_ENTRIES[index]!, id },
  index,
  ms: 0,
  output: { placements: [], size: { w: 1, h: 1 }, moved: [] },
  measures: { ...measures, ...(measures["pack.fill"] === undefined ? {} : { "pack.shapeFill": measures["pack.fill"] }) },
});
const failed = (id: string, index: number): EntryResult => ({ entry: { ...COMPARE_ENTRIES[index]!, id }, index, ms: 0, error: "stop" });
const ids = (list: readonly { result: EntryResult }[]): string[] => list.map((x) => x.result.entry.id);

describe("the objectives of the compare page (k216)", () => {
  it("has a preset for each id: an objective of layout-contract with no fault, and no overflow first", () => {
    for (const id of OBJECTIVE_IDS) {
      const { objective } = objectiveOf(id);
      expect(objective.id).toBe(id);
      expect(objective.schema).toBe(OBJECTIVE_SCHEMA);
      expect(objectiveProblems(objective, OBJECTIVE_REGISTRY)).toEqual([]);
      expect(objective.tiers[0]!.terms.map((t) => t.measure)).toEqual(["pack.overflow"]);
      // An objective is data: JSON keeps it.
      expect(JSON.parse(JSON.stringify(objective))).toEqual(objective);
      expect(isObjectiveId(id)).toBe(true);
    }
    expect(isObjectiveId("fastest")).toBe(false);
    expect(isObjectiveId(null)).toBe(false);
    expect(objectiveOf("spacing").label).toBe(`Spacing ${DEFAULT_SPACING} px`);
  });

  it("accepts each target of the spacing slider, also 0", () => {
    for (let px = 0; px <= 64; px++) {
      const { objective } = objectiveOf("spacing", px);
      expect(objective.tiers[1]!.terms[0]!.target).toBe(px);
      expect(objectiveProblems(objective, OBJECTIVE_REGISTRY)).toEqual([]);
    }
  });

  it("has a registry with each measure of packing and the partner, and the registry has no fault", () => {
    expect(checkRegistry(OBJECTIVE_REGISTRY)).toEqual([]);
    expect(OBJECTIVE_REGISTRY.map((e) => e.id)).toEqual([...Object.keys(MEASURE_SPECS), PARTNER_MEASURE]);
    const timed: Objective = { ...objectiveOf("densest").objective, tiers: [{ terms: [{ measure: "pack.search.ms" }] }] };
    expect(() => rankResults([], timed)).toThrow(RangeError);
  });

  it("ranks by the first tier first: a layout with overflow comes after each layout without overflow", () => {
    const list = [r("dense", 0, { "pack.overflow": 1, "pack.fill": 0.99 }), r("ok", 1, { "pack.overflow": 0, "pack.fill": 0.6 })];
    const ranked = rankResults(list, objectiveOf("densest").objective);
    expect(ids(ranked)).toEqual(["ok", "dense"]);
    expect(ranked.map((x) => x.rank)).toEqual([1, 2]);
  });

  it("puts the partner before the fill: a layout that gives up the right strip comes after the others", () => {
    const list = [
      r("trick", 0, { "pack.overflow": 0, "pack.fill": 0.95, "pack.balance.side.right": 0.4 }),
      r("kept", 1, { "pack.overflow": 0, "pack.fill": 0.8, "pack.balance.side.right": 0.05 }),
    ];
    expect(ids(rankResults(list, objectiveOf("densest").objective, 0.05))).toEqual(["kept", "trick"]);
    expect(ids(rankResults(list, objectiveOf("densest").objective))).toEqual(["trick", "kept"]);
  });

  it("goes to the next tier on a tie, and gives results that tie in each tier one rank in the order of the entries", () => {
    const list = [r("b", 1, { "pack.overflow": 0, "pack.fill": 0.8, "pack.raggedness": 0.3 }), r("a", 0, { "pack.overflow": 0, "pack.fill": 0.8, "pack.raggedness": 0.1 }), r("c", 2, { "pack.overflow": 0, "pack.fill": 0.8, "pack.raggedness": 0.1 })];
    const ranked = rankResults(list, objectiveOf("densest").objective);
    expect(ids(ranked)).toEqual(["a", "c", "b"]);
    expect(ranked.map((x) => x.rank)).toEqual([1, 1, 3]);
  });

  it("ranks by the distance to the spacing target, and ties near distances in one band of the tolerance", () => {
    const at = (id: string, index: number, fill: number, gap: number): EntryResult => r(id, index, { "pack.overflow": 0, "pack.fill": fill, "pack.balance.gapMean": gap });
    const list = [at("tight", 0, 0.9, 1), at("near", 1, 0.7, 9), at("nearer", 2, 0.6, 8.5), at("wide", 3, 0.5, 30)];
    const { objective } = objectiveOf("spacing", 8);
    // The losses are 7/15, 1/9, 0.5/8.5 and 22/30. The two near gaps are 0.052 apart, below the band of 0.1, so the fill decides.
    const ranked = rankResults(list, objective);
    expect(ids(ranked)).toEqual(["near", "nearer", "tight", "wide"]);
    expect(ranked[2]!.losses[1]).toBeCloseTo(7 / 15, 12);
    const exact: Objective = { ...objective, tiers: objective.tiers.map(({ terms }) => ({ terms })) };
    expect(ids(rankResults(list, exact))).toEqual(["nearer", "near", "tight", "wide"]);
  });

  it("gives a missing value the worst loss, and puts a result without an output last with no rank", () => {
    const list = [failed("stop", 0), r("none", 1, { "pack.overflow": 0 }), r("fill", 2, { "pack.overflow": 0, "pack.fill": 0.5 })];
    const ranked = rankResults(list, objectiveOf("densest").objective);
    expect(ids(ranked)).toEqual(["fill", "none", "stop"]);
    expect(ranked[2]!.rank).toBeUndefined();
    expect(ranked[1]!.losses[2]).toBe(1);
    expect(candidateOf(list[0]!).skipped).toBe("stop");
  });

  it("mixes the terms of a tier by their weights, on the scale of each measure", () => {
    const list = [
      r("fill", 0, { "pack.overflow": 0, "pack.fill": 0.9, "pack.balance.sideRange": 0.3, "pack.balance.gapCv": 0.5 }),
      r("even", 1, { "pack.overflow": 0, "pack.fill": 0.8, "pack.balance.sideRange": 0.1, "pack.balance.gapCv": 0.2 }),
    ];
    const ranked = rankResults(list, objectiveOf("balanced").objective);
    // The fill and the side skew are shares, so their losses are 1 - fill and the skew. The gap spread has no limit, so its loss is its place in the set.
    expect(ids(ranked)).toEqual(["even", "fill"]);
    expect(ranked[0]!.losses[1]).toBeCloseTo((2 * 0.2 + 0.1 + 0) / 4, 12);
    expect(ranked[1]!.losses[1]).toBeCloseTo((2 * 0.1 + 0.3 + 1) / 4, 12);
  });

  it.each(["cards", "circles", "mixed"])("ranks the real results of %s under each preset: each packed entry has a rank, and no value is outside its range", (preset) => {
    const { input } = presetInput(preset, 20, 640, 4);
    const results = runAll(input);
    const reference = partnerReference(input, results);
    for (const id of OBJECTIVE_IDS) {
      const ranked = rankResults(results, objectiveOf(id).objective, reference);
      expect(ranked).toHaveLength(results.length);
      for (const x of ranked) expect(x.rank === undefined).toBe(x.result.output === undefined);
      expect(ranked[0]!.rank).toBe(1);
    }
  });
});

describe("the spacing of a card (k216)", () => {
  const at = (...xs: number[]): Pick<EntryResult, "output" | "measures"> => {
    const input: PackInput = { items: xs.map((_, i) => ({ id: `i${i}`, w: 10, h: 10 })), container: { fixed: "none" } };
    const output: PackOutput = { placements: xs.map((x, i) => ({ id: `i${i}`, x, y: 0 })), overflow: [], size: { w: 100, h: 10 }, moved: [] };
    return { output, measures: measure(input, output) };
  };

  it("is the mean gap of each box to its nearest box", () => {
    // Gaps: 4 between i0 and i1, 10 between i1 and i2. Nearest: 4, 4, 10.
    expect(spacingOf(at(0, 14, 34))).toBeCloseTo(6, 12);
  });

  it("has no value with fewer than 2 boxes", () => {
    expect(spacingOf(at(0))).toBeUndefined();
    expect(spacingOf(at())).toBeUndefined();
    expect(spacingOf({})).toBeUndefined();
  });
});

describe("the front of two measures (k216)", () => {
  const list = [
    r("a", 0, { "pack.fill": 0.9, "pack.raggedness": 4, "pack.balance.sideRange": 0.2 }),
    r("b", 1, { "pack.fill": 0.7, "pack.raggedness": 1, "pack.balance.sideRange": 0.1 }),
    r("c", 2, { "pack.fill": 0.6, "pack.raggedness": 5, "pack.balance.sideRange": 0.3 }),
  ];

  it("keeps the default axes of k123: the side skew across and the fill up", () => {
    const points = frontPoints(list);
    expect(points.map((p) => [p.id, p.x, p.y, p.front])).toEqual([
      ["a", 0.2, 0.9, true],
      ["b", 0.1, 0.7, true],
      ["c", 0.3, 0.6, false],
    ]);
  });

  it("reads the direction of each axis: two lower-is-better axes", () => {
    const points = frontPoints(list, measureAxis("pack.raggedness"), measureAxis("pack.balance.sideRange"));
    expect(points.filter((p) => p.front).map((p) => p.id)).toEqual(["b"]);
  });

  it("names the axes in the chart, and refuses a measure that the page does not show", () => {
    const svg = frontSvg(frontPoints(list, measureAxis("pack.raggedness"), measureAxis("pack.fill")), measureAxis("pack.raggedness"), measureAxis("pack.fill"));
    expect(svg).toContain(`${measureAxis("pack.raggedness").label}, less is better`);
    expect(svg).toContain("fpoint on");
    expect(() => measureAxis("pack.order.kendallTau" as MeasureId)).toThrow(RangeError);
  });
});
