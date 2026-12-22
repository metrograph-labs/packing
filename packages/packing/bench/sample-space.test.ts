import { describe, expect, it } from "vitest";
import { BEST_FIT_SIDES, BOTTOM_LEFT_RULES, corpusFamilies, generator, INPUT_ORDER_STRATEGIES, BIN_ORDERS, GRAPH_ORDERS, type GeneratedInput, GUILLOTINE_CHOICES, GUILLOTINE_SPLITS, HOLE_DEGREE_MAX_STEPS, MAXRECTS_RULES, packSpace, SHELF_FITS, SKYLINE_RULES, ORDER_RULES, SORT_ORDERS, toPackInput } from "@mark1russell7/packing";
import {
  checkConfig,
  checkSpace,
  configId,
  createFamilyRegistry,
  dimensionSupports,
  shapeKindsOf,
  stepRandom,
  STRATEGY_SPACE_SCHEMA,
  type CorpusDimension,
  type CorpusFamily,
  type ParamValue,
  type SpaceParam,
  type StrategySpace,
} from "@mark1russell7/layout-contract";
import { hasClockLimit } from "./run.ts";
import type { StrategyConfig } from "@mark1russell7/layout-contract";
import {
  CLOCK_STRATUM,
  clockFree,
  clockOnly,
  determinismLines,
  drawConfig,
  drawInput,
  drawOf,
  drawParams,
  drawPlan,
  drawStratum,
  KNOB_RATIO,
  knobRatio,
  MAX_STRATUM_MISSES,
  medianSide,
  memberListCount,
  mergeSamples,
  paramCount,
  pickWeighted,
  resolveDraw,
  sampleOptions,
  sampleSpace,
  spaceCounts,
  strataOf,
  stratumOf,
  uniformBig,
} from "./sample-space.ts";

// The sampler of the whole space of roadmap item k112. The tests use a fake clock, so they read no time of a run.

const ENV = { node: "v0", os: "test", arch: "x64", runner: "test", cpu: "test", cpus: 1 };

// The pins of k121 come from the code: the first 4 uniform configs of the seed 20 without clock limits, and the meta counts with and without a clock limit.
// The key fill of the portfolio (k127) adds a third value to the param key. Thus the meta counts are 1.5 times the counts before k127, and the draws changed.
// Before k127 the pins were ce6d8bf386fbb8a6, 58da5ef5c70859cc, fb834701df83f8be, da3d8a993a6a894c, 19192758499731626819019141706 and 19192758499731625913230514340.
// The order graph-bfs (layout-stack L34) gives more base configs, so the counts and the draws changed.
// Before L34 the pins were 8e927552366b747d, e7520bf93db84bc6, fb834701df83f8be, d49ccb0bd735314d, 28789137749597439801406687782 and 28789137749597438869845771510.
// The rule wire of k136 adds configs too. Before k136 the pins were ce6d8bf386fbb8a6, 5ff46c2513f1c859, e0392ab28b85d0d0, 90e85a9b3b203375, 71506084854820641670444082160 and 71506084854820640540641605810.
// The 2 placement options of k25 changed the draws and the counts. Before k25 the pins were 99f077f73ba82661, 8a4c62b086079de4, e764f2c6cdd482e6, c7a8ed52072f03a8, 79943291102292057106200512423 and 79943291102292055949201549490.
// The 8 placement options of k142 changed one draw. Before k142 the second pin was e824ad73e7edf6a5.
// The 6 sort orders of k210 changed the draws. Before k210 the pins were 66db355601b45ab6, 20963f4950107879, 3f8e28feceedef44 and c7a8ed52072f03a8.
// The option circle-threshold of k100 changed the third pin of each draw. Before k100 they were d31cb643dc0ae239 and 60f54ecfc0924f1b.
// The orders with two keys and the order area-bins of k210 changed the draws. Before them the pins were 43a83b0a6231aa99, d3f7ab76483b81d6, 864f0e079017563a and 7c8b020a5b34166f.
// The width of width-reduction and the two other placements of items k86 to k88 changed the draws too.
// The family item-law of k190 changed one draw. Before k190 the third pin was 3f8e28feceedef44.
// The 4 shelf fits of k211 changed the draws. Before k211 the pins were 66db355601b45ab6, 20963f4950107879, 3f8e28feceedef44 and c7a8ed52072f03a8.
// The stage compact of k213 changed the draws. Before k213 the pins were 43a83b0a6231aa99, d3f7ab76483b81d6, 864f0e079017563a and 7c8b020a5b34166f.
// The placement phi-nlp of k99 changed one draw. Before k99 the last pin was 7c8b020a5b34166f.
// The placement learned-order of k89 changed the draws. Before k89 the pins were 8bbc1b0b34a1573f, 3b3c29eb6f287b93, efe8030a0219c307 and 2bba4e8ce4781dce.
// The physical passes and the passes of the stage compact of k217 changed the draws. Before it the pins were 8bbc1b0b34a1573f, fa43cee61b70b3ff, efe8030a0219c307, 2bba4e8ce4781dce.
// Roadmap item k9 adds 15 placements of the zoo. Before it the pins were e04de84ae1e6af67, cf9e1bea0e8f9ccd, 41df7e80214fca83, 4044d3a0c1ab33b2.
// The stage order-rule of k210 changed the draws. Before it the pins were 8bbc1b0b34a1573f, fa43cee61b70b3ff, efe8030a0219c307 and 2bba4e8ce4781dce.
// The stages order-rule of k210 and local-search of k212 join these additions. Before them the pins were e04de84ae1e6af67, cf9e1bea0e8f9ccd, edfded66cf846216 and 4044d3a0c1ab33b2.
const DEFAULT_UNIFORM_IDS = ["46ffb317669f02d8", "22e0fa0bf2569895", "1ddea8b83b6a1c82", "db0124868e6f3780"];
// The table pack of select (k135) gives 2 values of the param table, not 1. Before k135 the count was 28789137749597439775634398876.
// The option relax-pull of k137 has no clock limit. Before k137 the count was 79943291102292057106200315504.
// Roadmap item k94 adds the base configs of circle-quasi-physical to the members of the meta configs. Before k94 the counts were 91590358728953040752342089373 and 91590358728953039561241613290.
// Roadmap item k142 adds the base configs of the standalone placements to the members, and the option side-anchors. Before k142 the counts were 93933758014846374732506608748 and 93933758014846373534955689790.
// Roadmap item k193 adds the side none to side-anchors. Before k193 the count was 97230737123976843015729743524.
// Roadmap item k29 adds treemap-spiral. Before k29 the count was 97230737123976843015729948306.
// The 6 sort orders of k210 add base configs and members. Before k210 the count was 97233111173976344072011118730.
// Roadmap item k27 adds the pivots middle and size of pivot-split. Before them the count was 3021312812918614681107660197010.
// The 3 packers of the corner places (k211) add 3 base configs. Before them the counts were 12631331622919456442731270812618 and 12631331622919456439172491911290.
// Roadmap item k211 adds the base configs of shelf-split-fit, shelf-floor-ceiling and shelf-knapsack to the members. Before k211 the counts were 3021387017987634467838198973470 and 3021387017987634465274686504810.
// The walks of k212 have no clock limit. Before k212 the count was 97233111173976344072011118730.
// Roadmap item k211 adds 4 shelf fits to the members. Before k211 the count was 97233111173976344072011118730.
// The members of k213 get the 4 forms of the stage compact. Before k213 the count was 3021312812918614681107660197010.
// Roadmap item k100 adds the base configs of circle-threshold to the members. Before k100 the counts were 13306091592741011735175100753290 and 13306091592741011731572875685810.
// Roadmap item k99 adds the base configs of phi-nlp to the members. Before k99 the counts were 3021498328324932091789369582890 and 3021498328324932089225835783210.
// The methods hilbert and moore of treemap (k27) add base configs to the members. Before them the counts were 13431069307810380210216202534890 and 13431069307810380206606111100810.
// Roadmap item k89 adds the base configs of learned-order. Before k89 the counts were 15772153080973770242218540409960226 and 15772153080973770242195223351943890.
// The physical passes and the passes of the stage compact of k217 changed the draws. Before it the count was 15951956076078620827574058185944866.
// Roadmap item k9 adds 15 placements of the zoo. Before it the count was 1865730706508590726157037519074774756946.
// Roadmap items k82, k93, k95 and k96 add 4 placements. Before it the count was 1869164140193765288538829926743360041386.
// The walks with rounds of k212 and the move turn have no clock limit. Before them the count was 15951956076078620827574058185944866.
// The stage order-rule of k210 adds 3 forms to the members with a sort order. Before it the counts were 15951956076078620827605738937060386 and 15951956076078620827550665053627090.
// The restart rule reactive-grasp of k212 has no clock limit. Before it the count was 5305761928957217735960492830571702370.
// The stages order-rule of k210 and local-search of k212 join these additions. Before them the count was 1869323529285033332275694533275583580478.
const CLOCK_FREE_META = 659410043200223624060004060621696383630046n;

/** The searches over orders of the stage local-search (k212). */
const SEARCH_IDS = ["anneal", "genetic", "tabu", "climb", "threshold", "record", "late", "grasp", "reactive-grasp", "ils", "vns"];
// Roadmap item k29 adds the base config of shelf-breaks to the members. Before k29 the counts were 97223615252208789169500820039 and 97223615252208787963100427090.
// Roadmap item k30 adds the base configs of shelf-online to the members. Before k30 the counts were 97225989163093744903710893550 and 97225989163093743697304199810.
// The base config of treemap-spiral (k29) adds to the members. Before treemap-spiral the counts were 97230737123976843015729743524 and 97230737123976841809310448190.
// The 6 sort orders of k210 add base configs and members. Before k210 the count was 97233111173976342865585317810.
// The base configs of the pivots middle and size (k27) add to the members. Before them the count was 3021312812918614678544161949010.
// Roadmap item k211 adds 4 shelf fits to the members. Before k211 the count was 97233111173976342865585317810.
// The members of k213 get the 4 forms of the stage compact. Before k213 the count was 3021312812918614678544161949010.
// The physical passes and the passes of the stage compact of k217 changed the draws. Before it the count was 15951956076078620827550665053627090.
// Roadmap item k9 adds 15 placements of the zoo. Before it the count was 1865730706508590726157036294700483669330.
// Roadmap items k82, k93, k95 and k96 add 4 placements. Before it the count was 1869164140193765288538828701518292644530.
// The stages order-rule of k210 and local-search of k212 join these additions. Before them the count was 1869323529285033332275693308011044122090.
const CLOCK_CONFIGS = 659410043200223624060004047714337526582890n;

/** A small space: the stage `a` with `x` (a param `b`) or `y`, and an optional meta option `m` with 1 or 2 ordered members. It has 3 base configs and 9 meta configs. */
const SMALL: StrategySpace = {
  schema: STRATEGY_SPACE_SCHEMA,
  engine: "toy",
  version: "1",
  stages: [
    {
      name: "a",
      options: [
        { id: "x", params: [{ name: "b", kind: "bool", default: false }] },
        { id: "y", params: [] },
      ],
    },
    { name: "c", optional: true, options: [{ id: "m", params: [], members: { min: 1, max: 2, ordered: true } }] },
  ],
};

/**
 * This function gives the JSON text of a sample without the measure `pack.search.ms` of its records.
 * A strategy with a search of widths reads the real clock for this measure, not the clock of the sampler.
 */
const withoutSearchTime = (sample: ReturnType<typeof sampleSpace>): string =>
  JSON.stringify({ ...sample, records: sample.records.map(({ measures: { "pack.search.ms": _search, ...measures }, ...rec }) => ({ ...rec, measures })) });

/** This function gives a fake clock: each call gives the next whole number. */
const fakeClock = (): (() => number) => {
  let t = 0;
  return () => t++;
};

describe("the random draws of the sampler", () => {
  it("gives each whole number below n with about the same chance", () => {
    const r = stepRandom(7, "uniform");
    const counts = new Array<number>(5).fill(0);
    for (let i = 0; i < 5000; i++) counts[Number(uniformBig(r, 5n))]!++;
    for (const c of counts) expect(Math.abs(c - 1000)).toBeLessThan(150);
    const big = 10n ** 30n;
    for (let i = 0; i < 100; i++) expect(uniformBig(r, big) < big).toBe(true);
    expect(() => uniformBig(r, 0n)).toThrow(RangeError);
  });

  it("picks an index in proportion to its weight, and never an index of weight 0", () => {
    const r = stepRandom(3, "weights");
    const counts = [0, 0, 0];
    for (let i = 0; i < 4000; i++) counts[pickWeighted(r, [1n, 0n, 3n])]!++;
    expect(counts[1]).toBe(0);
    expect(Math.abs(counts[0]! - 1000)).toBeLessThan(150);
  });
});

describe("the counts of the configs", () => {
  it("counts the discrete values and the active params, and a real param as one", () => {
    const params: SpaceParam[] = [
      { name: "fixed", kind: "bool", default: false },
      { name: "aspect", kind: "real", min: 0.25, max: 4, scale: "log", default: 1, when: { param: "fixed", in: [true] } },
      { name: "k", kind: "int", min: 1, max: 5, default: 3 },
    ];
    // fixed=false gives 5 values of k. fixed=true gives the real aspect (1) and 5 values of k.
    expect(paramCount(params)).toBe(10n);
    const r = stepRandom(1, "params");
    for (let i = 0; i < 50; i++) {
      const v = drawParams(r, params);
      expect("aspect" in v).toBe(v["fixed"] === true);
      expect(v["k"]).toBeGreaterThanOrEqual(1);
      expect(v["k"]).toBeLessThanOrEqual(5);
      if (v["fixed"] === true) expect((v["aspect"] as number) >= 0.25 && (v["aspect"] as number) <= 4).toBe(true);
    }
  });

  it("gives the exact counts of a small space and of packSpace", () => {
    const small = spaceCounts(SMALL);
    expect(small.base).toBe(3n);
    expect(small.meta.map((m) => [m.option.id, m.weight])).toEqual([["m", 9n]]);
    expect(memberListCount(4n, { min: 2, max: 2, ordered: false })).toBe(6n);
    const counts = spaceCounts(packSpace);
    // The orders, then the samples 12 to 192 of log-sweep with rows, skyline, shelf, maxrects or guillotine, or push with 64 values of maxShovesPerItem.
    // The graph orders of L34 do not go with push.
    // Roadmap item k90 adds hole-degree with the order input only and the steps 0 to 32.
    // Roadmap item k94 adds circle-quasi-physical with the order input only and the iterations 0 to 1024. Roadmap item k100 adds circle-threshold with the same configs.
    // Roadmap item k142 adds the 8 standalone placements with the order input only: 1 + 64 + 3 + 1024 + 5 + 256 + 3 * 16 + 4 configs.
    // Roadmap item k25 adds bottom-left with its rules and best-fit with its sides. Before k25 the base count was 160538.
    // Roadmap item k29 adds the standalone placement shelf-breaks with 1 config. Before k29 the base count was 204779.
    // Roadmap item k30 adds the standalone placement shelf-online with 2 configs: the 2 fits, with r at its default. Before k30 the base count was 204780.
    // Roadmap item k29 adds the standalone placement treemap-spiral with 1 config. Before treemap-spiral the base count was 204782.
    // Roadmap item k27 adds the pivots middle and size of the standalone placement treemap: 2 configs. Before them the base count was 204783.
    // Roadmap item k211 adds the standalone placements shelf-split-fit, shelf-floor-ceiling and shelf-knapsack with 1 config each. Before k211 the count was 1411.
    // The 3 packers of the corner places (k211) have 1 config each. Before them the count was 1414.
    // Roadmap item k213 adds the stage refine with 4 passes. Each of the 2846 standalone configs has 5 forms.
    // Roadmap item k88 adds the standalone placement five-block with 3 configs. Before k88 the count was 1417.
    // Roadmap item k87 adds the standalone placement width-reduction with 768 configs. Before k87 the count was 1420.
    // Roadmap item k86 adds the standalone placement global-place with 12 configs. Before k86 the count was 2188.
    // Roadmap item k99 adds the standalone placement phi-nlp with 256 configs: the starts 1 to 256. Before k99 the count was 2200.
    // The methods hilbert and moore of treemap (k27) add 2 configs. Before them the count was 2456, with the 1417 configs above, five-block, width-reduction, global-place and phi-nlp.
    // Roadmap item k84 adds the standalone placement maxrects-evolved with 2 configs. Before k84 the count was 2458.
    // Roadmap item k89 adds the standalone placement learned-order with 256 configs: the samples 1 to 256. Before k89 the count was 2460.
    // Roadmap item k9 adds 15 standalone placements with 66 configs, and 4 methods of masonry with 16 configs each. Before k9 the count was 2716.
    // Roadmap items k82, k95 and k96 add legalize with 1 config, polygon-blf with 3 and polygon-gls with 2. Before them the count was 2846. The front chain (k93) adds 2 configs of circles.
    const placements = 1 + SKYLINE_RULES.length * 4 + (1 + SHELF_FITS.length) + MAXRECTS_RULES.length * 4 + GUILLOTINE_CHOICES.length * GUILLOTINE_SPLITS.length * 4 + BOTTOM_LEFT_RULES.length + BEST_FIT_SIDES.length;
    // Roadmap item k213 adds the optional stage compact with 3 options. Each config but those of hole-degree and circle-quasi-physical has 4 forms. Before k213 the base count was that of one form.
    const circleOnly = BigInt(HOLE_DEGREE_MAX_STEPS + 1 + 2 * 1025 + 2);
    // Roadmap item k210 adds the optional stage order-rule: each sort order but input and height-asc has 3 more forms. Before it the count was 2260947.
    const ruled = (SORT_ORDERS.length - 2) * ORDER_RULES.length;
    // Roadmap item k217 adds 6 physical passes to the stage refine for each placement of rectangles, and 2 passes to the stage compact. Before k217 the base count was 2260947.
    expect(counts.base).toBe(6n * BigInt(7 * ((SORT_ORDERS.length + GRAPH_ORDERS.length + BIN_ORDERS.length + ruled) * 181 * placements + (SORT_ORDERS.length + ruled) * 64) + 11 * 2852) + circleOnly);
    expect(counts.meta.map((m) => m.option.id)).toEqual(["portfolio", "cell-portfolio", "select", "aspect-fit", "restarts", "bbox", "ruin-recreate", "overlap-min", "anneal", "genetic", "tabu", "climb", "threshold", "record", "late", "grasp", "reactive-grasp", "ils", "vns", "relax", "relax-pull", "force", "side-anchors"]);
    expect(counts.meta.find((m) => m.option.id === "cell-portfolio")!.lists).toBe(1n);
  });
});

describe("the draw of a config", () => {
  it("gives each config of a small space the same chance with uniform, and each top option the same chance with option", () => {
    expect(checkSpace(SMALL)).toEqual([]);
    const counts = spaceCounts(SMALL);
    const r = stepRandom(11, "configs");
    const seen = new Map<string, number>();
    for (let i = 0; i < 12000; i++) {
      const c = drawConfig(r, SMALL, counts, "uniform");
      expect(checkConfig(SMALL, c)).toEqual([]);
      const id = configId(SMALL, c);
      seen.set(id, (seen.get(id) ?? 0) + 1);
    }
    expect(seen.size).toBe(12);
    for (const n of seen.values()) expect(Math.abs(n - 1000)).toBeLessThan(150);
    let meta = 0;
    for (let i = 0; i < 2000; i++) if (drawConfig(r, SMALL, counts, "option").stages["c"] !== undefined) meta++;
    expect(Math.abs(meta - 1000)).toBeLessThan(120);
  });

  it("gives configs of packSpace that checkConfig accepts", () => {
    const counts = spaceCounts(packSpace);
    const r = stepRandom(5, "pack");
    for (let i = 0; i < 40; i++) expect(checkConfig(packSpace, drawConfig(r, packSpace, counts, i % 2 === 0 ? "uniform" : "option"))).toEqual([]);
  });
});

describe("the searches of the stage local-search (k212)", () => {
  const counts = spaceCounts(packSpace);
  const searchOf = (c: StrategyConfig): string => c.stages["local-search"]!.option;

  it("counts the configs with a search apart from the base configs, and no member has a search", () => {
    expect(counts.searches.map((s) => s.option.id)).toEqual(SEARCH_IDS);
    expect(counts.combos.every((c) => c.options.get("local-search")!.identity === true)).toBe(true);
    // The searches have approximately 2200 times the configs of the base. Before the physical passes of k217, which add more forms to the base, the ratio was 3300. In one list with them, nearly each base draw is a search.
    expect(counts.searches.reduce((s, x) => s + x.weight, 0n)).toBeGreaterThan(2000n * counts.base);
    const r = stepRandom(3, "members");
    for (let i = 0; i < 200; i++) for (const m of drawConfig(r, packSpace, counts, "option").stages["combine"]?.members ?? []) expect(searchOf(m)).toBe("none");
  });

  it("gives a search the weight of one composite, and each placement of a search the same chance, with option", () => {
    const r = stepRandom(7, "searches");
    const n = 6000;
    const seen: Record<string, number> = {};
    const placements: Record<string, number> = {};
    for (let i = 0; i < n; i++) {
      const c = drawConfig(r, packSpace, counts, "option");
      if (c.stages["combine"] != null || searchOf(c) === "none") continue;
      seen[searchOf(c)] = (seen[searchOf(c)] ?? 0) + 1;
      const placement = c.stages["placement"]!.option;
      placements[placement] = (placements[placement] ?? 0) + 1;
    }
    // The base, each meta option and each search have the same chance.
    const each = n / (1 + counts.meta.length + counts.searches.length);
    for (const id of SEARCH_IDS) expect(Math.abs(seen[id]! - each), id).toBeLessThan(5 * Math.sqrt(each));
    const all = Object.values(placements).reduce((s, x) => s + x, 0);
    expect(Object.keys(placements).sort()).toEqual([...INPUT_ORDER_STRATEGIES].sort());
    for (const [id, x] of Object.entries(placements)) expect(Math.abs(x - all / 4), id).toBeLessThan(5 * Math.sqrt(all / 4));
  });

  it("draws from the stratum of a search only configs of that search", () => {
    const strata = strataOf(packSpace, counts).filter((s) => s.search === true);
    expect(strata.map((s) => s.id)).toEqual(SEARCH_IDS.map((id) => `local-search.${id}:1`));
    const r = stepRandom(9, "strata");
    for (const s of strata) {
      for (let i = 0; i < 5; i++) {
        const c = drawStratum(r, packSpace, counts, s);
        expect(checkConfig(packSpace, c), s.id).toEqual([]);
        expect(stratumOf(packSpace, c)).toBe(s.id);
      }
    }
  });
});

describe("the draw of an input", () => {
  it("keeps each dimension in its range and its supported values, and the generator accepts the params", () => {
    const r = stepRandom(2, "inputs");
    const byName = new Map(corpusFamilies.map((f) => [`${f.name}@${f.version}`, f]));
    for (let i = 0; i < 600; i++) {
      const d = drawInput(r, corpusFamilies);
      const f = byName.get(`${d.family}@${d.version}`)!;
      for (const [name, v] of Object.entries(d.dims)) {
        const dim = f.dimensions.find((x) => x.name === name) as CorpusDimension;
        expect(dimensionSupports(dim, v), `${d.family} ${name}=${String(v)}`).toBe(true);
      }
      if (d.family === "bl-trap") expect([2, 3]).toContain(d.dims["stages"]);
      if (d.family === "ladder") expect(d.dims["rung"]).toBeLessThanOrEqual(8);
      if (d.family === "tall-row") expect(d.dims["ratio"] as number).toBeLessThanOrEqual(32);
      // The knobs keep the 3 decimals of their precision.
      for (const k of ["margin", "gap"]) if (k in d.dims) expect(Math.round((d.dims[k] as number) * 1000) / 1000).toBe(d.dims[k]);
      expect(Number.isInteger(d.seed) && d.seed >= 0).toBe(true);
    }
  });

  it("draws a relative knob with one random number, so the family, the params and the seed stay those of an absolute draw", () => {
    const registry = createFamilyRegistry<GeneratedInput>(corpusFamilies);
    for (let i = 0; i < 80; i++) {
      const abs = drawInput(stepRandom(9, `k118-${i}`), corpusFamilies);
      const rel = drawInput(stepRandom(9, `k118-${i}`), corpusFamilies, { knobScale: "relative" });
      expect([rel.family, rel.seed]).toEqual([abs.family, abs.seed]);
      for (const [name, v] of Object.entries(abs.dims)) if (name !== "margin" && name !== "gap") expect(rel.dims[name]).toEqual(v);
      if (!("margin" in abs.dims)) continue;
      expect(Object.keys(rel.ratios ?? {}).sort()).toEqual(["gap", "margin"]);
      const done = resolveDraw(rel, registry);
      let file: GeneratedInput;
      try {
        file = registry.generate(rel.family, rel.seed, { ...rel.dims, margin: 0, gap: 0 }, { version: rel.version, set: "sample-space" });
      } catch {
        continue;
      }
      const side = medianSide(file.boxes);
      for (const k of ["margin", "gap"]) {
        const ratio = rel.ratios![k]!;
        expect(ratio === 0 || (ratio >= KNOB_RATIO.min && ratio <= KNOB_RATIO.max)).toBe(true);
        expect(done.dims[k]).toBe(Math.min(32, Math.round(ratio * side * 1000) / 1000));
      }
    }
  });

  it("gives the ratio 0 for a third of the numbers, and a log scale from 0.01 to 0.5 for the rest", () => {
    expect(knobRatio(0)).toBe(0);
    expect(knobRatio(0.3333)).toBe(0);
    expect(knobRatio(1 / 3)).toBe(0.01);
    expect(knobRatio(2 / 3)).toBeCloseTo(Math.sqrt(0.01 * 0.5), 4);
    expect(knobRatio(0.999999)).toBeCloseTo(0.5, 3);
    expect(medianSide([{ w: 2, h: 10 }, { w: 4, h: 6 }])).toBe(5);
    expect(medianSide([{ w: 3, h: 7 }, { w: 1, h: 1 }, { w: 9, h: 9 }])).toBe(5);
    expect(medianSide([])).toBe(0);
  });

  it("keeps the knobs at their defaults with knobs false", () => {
    const r = stepRandom(4, "knobs");
    for (let i = 0; i < 50; i++) {
      const d = drawInput(r, corpusFamilies, { knobs: false });
      expect("margin" in d.dims || "gap" in d.dims).toBe(false);
    }
  });

  describe("version 2 of the draw (roadmap item k164)", () => {
    const draws = (seed: number, families: readonly CorpusFamily<GeneratedInput>[], drawVersion?: 1 | 2) => {
      const r = stepRandom(seed, "k164");
      return Array.from({ length: 1500 }, () => drawInput(r, families, drawVersion === undefined ? {} : { drawVersion }));
    };
    const n = corpusFamilies.length;

    it("draws version 1 when no version is given, so each stored sample stays the same", () => {
      expect(draws(5, corpusFamilies)).toEqual(draws(5, corpusFamilies, 1));
    });

    it("reads one number of the stream for each draw, and keeps each dimension in its supported values", () => {
      const r0 = stepRandom(6, "k164-count");
      let reads = 0;
      const r = () => {
        reads++;
        return r0();
      };
      const byName = new Map(corpusFamilies.map((f) => [`${f.name}@${f.version}`, f]));
      for (let i = 0; i < 300; i++) {
        const d = drawInput(r, corpusFamilies, { drawVersion: 2 });
        const f = byName.get(`${d.family}@${d.version}`)!;
        for (const [name, v] of Object.entries(d.dims)) expect(dimensionSupports(f.dimensions.find((x) => x.name === name) as CorpusDimension, v), `${d.family} ${name}`).toBe(true);
      }
      expect(reads).toBe(300);
    });

    it("moves only the draws that a new family wins, approximately 1 in n + 1, and version 1 moves most draws", () => {
      // The new family is first: `stablePick` does not read the order, and a pick by position then moves many draws.
      const more = [{ ...corpusFamilies[0]!, name: "zz-new-family" }, ...corpusFamilies];
      const before = draws(7, corpusFamilies, 2);
      const after = draws(7, more, 2);
      const won = after.filter((d) => d.family === "zz-new-family").length;
      expect(after.filter((d, i) => d.family !== "zz-new-family" && JSON.stringify(d) !== JSON.stringify(before[i]))).toEqual([]);
      expect(won / after.length).toBeGreaterThan(0.5 / (n + 1));
      expect(won / after.length).toBeLessThan(1.5 / (n + 1));
      const oldBefore = draws(7, corpusFamilies);
      const oldAfter = draws(7, more);
      expect(oldAfter.filter((d, i) => JSON.stringify(d) !== JSON.stringify(oldBefore[i])).length / oldAfter.length).toBeGreaterThan(0.5);
    });

    it("moves only the draws that a new value of a list wins", () => {
      const at = corpusFamilies.findIndex((f) => f.dimensions.some((d) => d.kind === "enum" && (d.values?.length ?? 0) >= 2));
      const family = corpusFamilies[at]!;
      const dim = family.dimensions.find((d) => d.kind === "enum" && (d.values?.length ?? 0) >= 2)!;
      // The new value is first, for the same reason as the new family.
      const wider: CorpusDimension = { ...dim, values: ["zz-new-value", ...dim.values!], ...(Array.isArray(dim.supported) ? { supported: ["zz-new-value", ...(dim.supported as readonly ParamValue[])] } : {}) };
      const changed = corpusFamilies.map((f, i) => (i === at ? { ...f, dimensions: f.dimensions.map((d) => (d === dim ? wider : d)) } : f));
      const before = draws(8, corpusFamilies, 2);
      const after = draws(8, changed, 2);
      const won = after.filter((d) => d.dims[dim.name] === "zz-new-value");
      expect(won.length).toBeGreaterThan(0);
      expect(after.filter((d, i) => d.dims[dim.name] !== "zz-new-value" && JSON.stringify(d) !== JSON.stringify(before[i]))).toEqual([]);
    });
  });
});

describe("the sample of pairs", () => {
  // The seed 20 draws no config with the time limit. The real clock of a time limit can cut a different member on each pack.
  // The comparisons of whole samples remove `pack.search.ms`, because the search of widths reads the real clock (k213).
  const options = { n: 4, seed: 20, env: ENV, maxCount: 60, knobs: false } as const;

  it("gives the same records for the same seed, and only configs that the input accepts", () => {
    const a = sampleSpace({ ...options, clock: fakeClock() });
    const b = sampleSpace({ ...options, clock: fakeClock() });
    expect(withoutSearchTime(a)).toBe(withoutSearchTime(b));
    expect(a.summary.pairs + a.summary.errors.length).toBe(4);
    for (const rec of a.records) {
      expect(rec.strategy).toBe(`space:${configId(packSpace, rec.config)}`);
      expect(rec.nodes).toBeLessThanOrEqual(60 + 100);
      const file = generator(rec.generator.name, rec.generator.version).generate(rec.seed, rec.generator.params as never, "sample-space");
      expect(file.hash).toBe(rec.inputHash);
      const shapes = shapeKindsOf({ boxes: toPackInput(file).items });
      expect(checkConfig(packSpace, rec.config, { shapes })).toEqual([]);
    }
    expect(a.summary.configs.drawn).toBe(a.summary.configs.rejected + a.summary.pairs + a.summary.errors.length);
  });

  it("joins the shards of a sample into the sample without shards (k120)", () => {
    const whole = sampleSpace({ ...options, n: 5, clock: fakeClock() });
    const parts = [2, 0, 1].map((index) => sampleSpace({ ...options, n: 5, shard: { index, count: 3 }, clock: fakeClock() }));
    expect(parts.map((p) => p.summary.pairList)).toEqual([[3, 4], [0], [1, 2]]);
    expect(parts[0]!.summary.shard).toEqual({ index: 2, count: 3, n: 5 });
    expect(withoutSearchTime(mergeSamples(parts))).toBe(withoutSearchTime(whole));
  });

  it("refuses a merge without each shard one time, and a shard with a list of pairs", () => {
    const part = (index: number, count = 2) => sampleSpace({ ...options, n: 2, shard: { index, count }, clock: fakeClock() });
    expect(() => mergeSamples([part(0)])).toThrow("The shards 1/2 are missing.");
    expect(() => mergeSamples([part(0), part(0), part(1)])).toThrow(/present two times/);
    expect(() => mergeSamples([part(0), part(1, 3)])).toThrow(/other options/);
    expect(() => mergeSamples([sampleSpace({ ...options, n: 1, clock: fakeClock() })])).toThrow(/needs shards/);
    expect(() => mergeSamples([])).toThrow(/one shard or more/);
    const stopped = part(1);
    expect(() => mergeSamples([part(0), { ...stopped, summary: { ...stopped.summary, stopped: "time" } }])).toThrow("The time limit stopped the shard 1/2");
    expect(() => sampleSpace({ ...options, pairs: [0], shard: { index: 0, count: 1 } })).toThrow(/does not go with a list of pairs/);
    expect(() => sampleSpace({ ...options, shard: { index: 2, count: 2 } })).toThrow(/index from 0/);
    expect(sampleOptions(["--shard", "1/4"], ENV).shard).toEqual({ index: 1, count: 4 });
    expect(() => sampleOptions(["--shard", "4/4"], ENV)).toThrow(/A shard is/);
  });

  it("keeps the first pairs of a larger sample", () => {
    const small = sampleSpace({ ...options, n: 2, clock: fakeClock() });
    const large = sampleSpace({ ...options, n: 3, clock: fakeClock() });
    expect(large.records.slice(0, 2).map((r) => r.outputHash)).toEqual(small.records.map((r) => r.outputHash));
  });

  it("reads the options of the command line", () => {
    expect(sampleOptions(["--n", "60", "--draw", "option", "--no-knobs", "--max-minutes", "5"], ENV)).toMatchObject({ n: 60, draw: "option", knobs: false, maxMinutes: 5, seed: 1 });
    expect(sampleOptions([], ENV).draw).toBe("uniform");
    expect(sampleOptions([], ENV).knobScale).toBe("relative");
    expect(sampleOptions(["--knobs", "absolute"], ENV).knobScale).toBe("absolute");
    expect(() => sampleOptions(["--knobs", "big"], ENV)).toThrow(/relative or absolute/);
    expect(sampleOptions(["--stratify"], ENV).draw).toBe("stratified");
    expect(sampleOptions(["--draw", "stratified"], ENV).draw).toBe("stratified");
    expect(() => sampleOptions(["--stratify", "--draw", "option"], ENV)).toThrow(/does not go with/);
    expect(() => sampleOptions(["--draw", "grid"], ENV)).toThrow(/uniform, option or stratified/);
    expect(() => sampleOptions(["--n", "-1"], ENV)).toThrow(/whole number/);
  });

  it("keeps the uniform draw of the timing mixed: the same configs as before k115, and no strata in the summary", () => {
    // The config ids of the first 4 pairs of the seed 20 come from the sampler of main before k115, with k23, k90, k117 and k79.
    // Before L34 the ids were 3a60cbf146624a38, 13c0582c0bc63a88, c2b0e4f380f82b0d and d49ccb0bd735314d.
    // The key fill of k127 changed the first 2. Before k127 they were ce6d8bf386fbb8a6 and 58da5ef5c70859cc.
    // The rule wire of k136 changed the first 3. Before k136 they were 3c8559a1a81bd1e1, 9a23adfaf96ff747 and 50c99f6adf729198.
    const a = sampleSpace({ ...options, timing: "mixed", clock: fakeClock() });
    // The 2 placement options of k25 changed the pins. Before k25 they were c284c6797a97ed1e, d4f479379be03745, 7ae4bf3d188259b2 and d991ad41c88721cf.
    // The 6 sort orders of k210 changed the pins. Before k210 they were eee8418b2d64c90d, 2ac8900a2f37bcb8, 835bcfc36a31e5f3 and d991ad41c88721cf.
    // The family item-law of k190 changed the third pin. Before k190 it was 835bcfc36a31e5f3.
    // The 4 shelf fits of k211 changed the pins. Before k211 they were eee8418b2d64c90d, 2ac8900a2f37bcb8, 835bcfc36a31e5f3 and d991ad41c88721cf.
    // The stage compact of k213 changed the pins. Before k213 they were 43a83b0a6231aa99, fb76b0734608e7f3, b9e84572ea5f358b and 25c954ee1b419628.
    // The placement learned-order of k89 changed the pins. Before k89 they were 63828770ae7c5284, 3b3c29eb6f287b93, 3e56414bb0650e43 and 1d70b88709a66f5b.
    // The physical passes and the passes of the stage compact of k217 changed the draws. Before it the pins were 8bbc1b0b34a1573f, fa43cee61b70b3ff, 3e56414bb0650e43, 1d70b88709a66f5b.
    // Roadmap item k9 adds 15 placements of the zoo. Before it the pins were 0ba759016249bc45, cf9e1bea0e8f9ccd, ffc5f00acec43ef4, 4044d3a0c1ab33b2.
    // The stage order-rule of k210 changed the pins. Before it they were 8bbc1b0b34a1573f, fa43cee61b70b3ff, 3e56414bb0650e43 and 1d70b88709a66f5b.
    // The stages order-rule of k210 and local-search of k212 join these additions. Before them the pins were 0ba759016249bc45, cf9e1bea0e8f9ccd, 3daea4e96d570c54 and 4044d3a0c1ab33b2.
    expect(a.records.map((r) => configId(packSpace, r.config))).toEqual(["d66723813c19df4f", "7434742cae654f40", "b9e0d9de379b8ffc", "db0124868e6f3780"]);
    expect(a.summary.draw).toBe("uniform");
    expect(a.summary.timing).toBe("mixed");
    expect("strata" in a.summary).toBe(false);
  });

  it("gives the uniform draw without clock limits by default (k121)", () => {
    const a = sampleSpace({ ...options, clock: fakeClock() });
    expect(a.records.map((r) => configId(packSpace, r.config))).toEqual(DEFAULT_UNIFORM_IDS);
    expect(a.summary.timing).toBe("off");
    expect(a.summary.clockPairs).toBe(0);
    for (const r of a.records) {
      expect(r.clock).toBe(false);
      expect(hasClockLimit(r.config)).toBe(false);
    }
  });

  it("measures only the asked pairs with the option pairs, and each one is the pair of the full sample (k121)", () => {
    const full = sampleSpace({ ...options, clock: fakeClock() });
    const some = sampleSpace({ ...options, pairs: [3, 1], clock: fakeClock() });
    expect(some.records.map((r) => r.pair)).toEqual([3, 1]);
    expect(some.records.map((r) => r.outputHash)).toEqual([full.records[3]!.outputHash, full.records[1]!.outputHash]);
    expect(some.summary.requested).toBe(2);
    expect(some.summary.pairList).toEqual([3, 1]);
    expect("pairList" in full.summary).toBe(false);
    expect(() => sampleSpace({ ...options, pairs: [-1], clock: fakeClock() })).toThrow(/whole numbers/);
  });

  it("reads the options timing and pairs of the command line (k121)", () => {
    expect(sampleOptions([], ENV).timing).toBe("off");
    expect(sampleOptions(["--timing", "mixed"], ENV).timing).toBe("mixed");
    expect(sampleOptions(["--draw", "stratified", "--timing", "stratum"], ENV).timing).toBe("stratum");
    expect(() => sampleOptions(["--timing", "stratum"], ENV)).toThrow(/only with --draw stratified/);
    expect(() => sampleOptions(["--timing", "fast"], ENV)).toThrow(/off, stratum, mixed/);
    expect(sampleOptions(["--pairs", "16,20"], ENV).pairs).toEqual([16, 20]);
    expect(() => sampleOptions(["--pairs", "16;20"], ENV)).toThrow(/whole numbers with commas/);
  });
});

describe("the range of pack.gap on sampled pairs (k118)", () => {
  // The share form of pack.gap is at most 1 by its definition, and 0 or more when the bound is sound.
  for (const knobScale of ["relative", "absolute"] as const) {
    it(`gives 0 <= pack.gap <= 1 on each pair with ${knobScale} knobs`, () => {
      const { records } = sampleSpace({ n: 6, seed: 1, env: ENV, maxCount: 40, draw: "stratified", knobScale, clock: fakeClock(), maxInputTries: 20, maxOverlapMoves: 256 });
      const gaps = records.map((r) => r.measures["pack.gap"]).filter((g): g is number => g !== undefined);
      expect(gaps.length).toBeGreaterThan(0);
      for (const g of gaps) {
        expect(g).toBeGreaterThanOrEqual(0);
        expect(g).toBeLessThanOrEqual(1);
      }
      if (knobScale === "relative") for (const r of records) expect(r.knobRatios).toBeDefined();
    });
  }
});

describe("the strata of k115", () => {
  // Roadmap item k212 adds the 4 strata of the acceptance rules, then the 4 strata of the restart rules, then the 11 strata of the stage local-search. Before reactive-grasp:1 and that stage the count was 60.
  it("gives 91 strata of packSpace, and their counts sum to the count of the space", () => {
    const counts = spaceCounts(packSpace);
    const strata = strataOf(packSpace, counts);
    expect(strata.map((s) => s.id)).toEqual([
      "rows:1",
      "skyline:1",
      "shelf:1",
      "maxrects:1",
      "guillotine:1",
      "push:1",
      "bottom-left:1",
      "best-fit:1",
      "hole-degree:1",
      "circle-quasi-physical:1",
      "circle-threshold:1",
      "sleator:1",
      "shelf-breaks:1",
      "shelf-online:1",
      "shelf-split-fit:1",
      "shelf-floor-ceiling:1",
      "shelf-knapsack:1",
      "corner-points:1",
      "extreme-points:1",
      "skyline-score:1",
      "five-block:1",
      "width-reduction:1",
      "global-place:1",
      "maxrects-evolved:1",
      "beam:1",
      "exact-strip:1",
      "binary-height:1",
      "near-rects:1",
      "phi-nlp:1",
      "raster-nofit:1",
      "learned-order:1",
      "masonry:1",
      "treemap:1",
      "flex-wrap:1",
      "flex-grow:1",
      "justified-rows:1",
      "ragged-breaks:1",
      "rows-stack:1",
      "shelf-harmonic:1",
      "shelf-lookahead:1",
      "rank-maxrects:1",
      "reverse-fit:1",
      "steinberg:1",
      "insertion:1",
      "grid-template:1",
      "treemap-shelf:1",
      "treemap-voronoi:1",
      "word-spiral:1",
      "polygon-blf:1",
      "polygon-gls:1",
      "front-chain:1",
      "legalize:1",
      "portfolio:2",
      "portfolio:3",
      "portfolio:4",
      "portfolio:5",
      "cell-portfolio:cell",
      "cell-portfolio:2",
      "cell-portfolio:3",
      "select:2",
      "aspect-fit:1",
      "restarts:1",
      "bbox:1",
      "ruin-recreate:1",
      "overlap-min:1",
      "anneal:1",
      "genetic:1",
      "tabu:1",
      "climb:1",
      "threshold:1",
      "record:1",
      "late:1",
      "grasp:1",
      "reactive-grasp:1",
      "ils:1",
      "vns:1",
      "relax:1",
      "relax-pull:1",
      "force:1",
      "side-anchors:1",
      ...SEARCH_IDS.map((id) => `local-search.${id}:1`),
    ]);
    const total = counts.base + [...counts.meta, ...counts.searches].reduce((s, m) => s + m.weight, 0n);
    expect(strata.reduce((s, x) => s + x.configs, 0n)).toBe(total);
    expect(strata.filter((s) => s.meta === undefined && s.search === undefined).reduce((s, x) => s + x.configs, 0n)).toBe(counts.base);
  });

  it("gives the stratum of each named config", () => {
    const of = (name: string): string => stratumOf(packSpace, packSpace.named![name]!);
    expect(of("rows")).toBe("rows:1");
    expect(of("push")).toBe("push:1");
    expect(of("shelf-best")).toBe("shelf:1");
    expect(of("maxrects-bl")).toBe("maxrects:1");
    expect(of("guillotine-bssf-sas-merge")).toBe("guillotine:1");
    expect(of("hole-degree")).toBe("hole-degree:1");
    expect(of("bottom-left-liu-teng")).toBe("bottom-left:1");
    expect(of("best-fit-short")).toBe("best-fit:1");
    expect(of("circle-quasi-physical")).toBe("circle-quasi-physical:1");
    expect(of("circle-threshold")).toBe("circle-threshold:1");
    expect(of("skyline-mw-waste")).toBe("skyline:1");
    expect(of("portfolio")).toBe("cell-portfolio:cell");
    expect(of("portfolio-k2")).toBe("cell-portfolio:2");
    expect(of("aspect-fit-portfolio-k2")).toBe("cell-portfolio:2");
    expect(of("portfolio-area-rows-bl")).toBe("portfolio:2");
    expect(of("select-rows-bl")).toBe("select:2");
    expect(of("aspect-fit")).toBe("aspect-fit:1");
    expect(of("restarts-rows-k16")).toBe("restarts:1");
    expect(of("bbox-skyline")).toBe("bbox:1");
    expect(of("ruin-recreate-skyline-k64")).toBe("ruin-recreate:1");
    expect(of("overlap-min-skyline-k8192")).toBe("overlap-min:1");
  });

  it("draws configs of each stratum of packSpace that checkConfig accepts", () => {
    const counts = spaceCounts(packSpace);
    const r = stepRandom(9, "strata");
    for (const s of strataOf(packSpace, counts))
      for (let i = 0; i < 6; i++) {
        const c = drawStratum(r, packSpace, counts, s);
        expect(checkConfig(packSpace, c)).toEqual([]);
        expect(stratumOf(packSpace, c)).toBe(s.id);
      }
  });

  it("draws each config of a stratum of a small space with the same chance", () => {
    // The small space has no stage placement, so the stage a gives the family.
    const counts = spaceCounts(SMALL);
    const strata = strataOf(SMALL, counts);
    expect(strata.map((s) => [s.id, s.configs])).toEqual([
      ["x:1", 2n],
      ["y:1", 1n],
      ["m:1", 3n],
      ["m:2", 6n],
    ]);
    const r = stepRandom(13, "small strata");
    for (const s of strata) {
      const seen = new Map<string, number>();
      const draws = 600 * Number(s.configs);
      for (let i = 0; i < draws; i++) {
        const c = drawStratum(r, SMALL, counts, s);
        expect(stratumOf(SMALL, c)).toBe(s.id);
        const id = configId(SMALL, c);
        seen.set(id, (seen.get(id) ?? 0) + 1);
      }
      expect(seen.size).toBe(Number(s.configs));
      for (const n of seen.values()) expect(Math.abs(n - 600)).toBeLessThan(90);
    }
  });

  // This test packs each stratum two times. A CI runner took 4.7 s and 5.2 s with 38 strata, so the default limit of 5 s is too small.
  it("gives the same count of pairs to each stratum, and the same pairs for the same seed", { timeout: 30_000 }, () => {
    const strata = strataOf(packSpace).map((s) => s.id);
    // The pair of overlap-min:1 (k80) gets at most 256 moves, so the test stays fast. Its stratum and its config stay the same.
    const run = (): ReturnType<typeof sampleSpace> => sampleSpace({ n: strata.length, seed: 4, env: ENV, maxCount: 60, knobs: false, draw: "stratified", clock: fakeClock(), maxInputTries: 10, maxOverlapMoves: 256 });
    const a = run();
    expect(a.summary.errors).toEqual([]);
    expect(a.summary.draw).toBe("stratified");
    expect(Object.keys(a.summary.strata!)).toEqual(strata);
    // No sampled input has circles, so the strata hole-degree:1, circle-quasi-physical:1 and circle-threshold:1 get no pairs. Each other stratum gets 1 pair.
    // The stratum treemap:1 of k142 accepts few inputs, and a miss tries only 10 inputs here, so it gets no pair too.
    // The stratum shelf-online:1 of k30 moves the draws of the seed. Before k30, exact-strip:1 got no pair and masonry:1 got 1 pair.
    // The 3 strata of k211 and the pivots of k27 move the draws of the seed again: exact-strip:1 gets no pair, and masonry:1 and treemap:1 get 1 pair each.
    // The stratum phi-nlp:1 of k99 moves the draws again: masonry:1 gets no pair too.
    // The sample is small, and a miss tries only 10 inputs: the full test is slow on the CI runner.
    // The 3 strata of the corner places (k211) move the draws again. Before them, only exact-strip:1 of the rectangle strata got no pair.
    // The stage refine of k213 moves the draws again. Before it, corner-points:1, exact-strip:1 and binary-height:1 got no pair.
    // The shapes of masonry (k169) give masonry:1 a pair. Before them, it got none.
    // The stratum five-block:1 takes only boxes of one size, and it gets a pair. It moves the draws again, and masonry:1 gets no pair.
    // The stratum width-reduction:1 moves the draws again: exact-strip:1 and masonry:1 gets a pair, and treemap:1 gets no pair.
    // The stratum global-place:1 moves the draws again: treemap:1 gets a pair, and exact-strip:1 and binary-height:1 gets no pair.
    // The stage compact of k213 moves the draws of the seed. Before k213 masonry:1 got no pair, and sleator:1, shelf-breaks:1 and exact-strip:1 got 1 pair each.
    // The stratum circle-threshold:1 of k100 moves the draws again. Before it, shelf-breaks:1, shelf-floor-ceiling:1 and shelf-knapsack:1 got no pair.
    // The stratum maxrects-evolved:1 moves the draws again: exact-strip:1 and binary-height:1 gets a pair.
    // The stratum learned-order:1 of k89 gets a pair, and the list of the strata with no pair stays the same.
    // With all these strata, the seed 2 leaves 13 strata with no pair, and the seed 4 leaves 8. With 100 tries, only the 3 strata of circles get no pair.
    // The strata of the stage local-search of k212 come last. The stratum local-search.climb:1 draws treemap, which accepts few inputs. The stratum local-search.grasp:1 draws shelf-breaks, which takes only an input with a fixed width.
    const without = Object.entries(a.summary.strata!).filter(([, s]) => s.pairs === 0).map(([id]) => id);
    // The physical passes and the passes of the stage compact of k217 changed the draws. Before it the strata with no pair were hole-degree:1, circle-quasi-physical:1, circle-threshold:1, corner-points:1, extreme-points:1, width-reduction:1, beam:1, binary-height:1.
    // Roadmap item k9 adds 15 placements of the zoo. Before it the strata with no pair were hole-degree:1, circle-quasi-physical:1, circle-threshold:1, skyline-score:1, width-reduction:1, beam:1, masonry:1, treemap:1.
    // Roadmap items k82, k93, k95 and k96 add 4 placements. Before it the strata with no pair were hole-degree:1, circle-quasi-physical:1, circle-threshold:1, skyline-score:1, width-reduction:1, beam:1, treemap:1, rank-maxrects:1, insertion:1.
    expect(without).toEqual(["hole-degree:1", "circle-quasi-physical:1", "circle-threshold:1", "skyline-score:1", "width-reduction:1", "beam:1", "treemap:1", "rank-maxrects:1", "insertion:1", "front-chain:1", "local-search.climb:1", "local-search.grasp:1"]);
    for (const [id, s] of Object.entries(a.summary.strata!)) expect([id, s.pairs, s.missed]).toEqual(without.includes(id) ? [id, 0, 1] : [id, 1, 0]);
    // Before L34 the count of rows:1 was 905. The 6 sort orders of k210 double it. Before k210 the count was 1086.
    // The 4 forms of the stage compact of k213 multiply it by 4. Before k213 the count was 2172.
    // The 7 forms of the stage refine and the 6 forms of the stage compact of k217 multiply it. Before k217 the count was 11584.
    // The rules of the stage order-rule of k210 add 36 orders to the 16. Before them the count was 121632.
    expect(a.summary.strata!["rows:1"]!.configs).toBe("395304");
    expect(a.records).toHaveLength(strata.length - without.length);
    // The sampler drew more than 256 moves for overlap-min:1, and the record has the config with 256 moves that it packed.
    const moves = a.records.filter((rec) => stratumOf(packSpace, rec.config) === "overlap-min:1").map((rec) => rec.config.stages["combine"]?.params?.["iterations"]);
    expect(moves).toEqual([256]);
    // Pair i takes the stratum i modulo the count of strata.
    a.records.forEach((rec) => expect(stratumOf(packSpace, rec.config)).toBe(strata[rec.pair % strata.length]));
    const b = run();
    expect(b.records.map((r) => [r.pair, configId(packSpace, r.config), r.inputHash])).toEqual(a.records.map((r) => [r.pair, configId(packSpace, r.config), r.inputHash]));
  });

  it("closes a stratum that no sampled input accepts after one miss, and counts its later pairs as missed", () => {
    expect(MAX_STRATUM_MISSES).toBe(1);
    const strata = strataOf(packSpace).map((s) => s.id);
    // The pairs at, at + k and at + 2k take hole-degree:1. Only the first of them draws inputs.
    // The other pairs are base configs of the space, so the test packs no composite. A pair tries at most 60 inputs.
    const at = strata.indexOf("hole-degree:1");
    const tries = 60;
    // Roadmap item k142: a standalone stratum accepts few inputs, so it draws many. The stratum of circle-threshold (k100) accepts no input. This test counts only the draws of hole-degree:1.
    const outside = new Set<string | null>(["circle-threshold", "sleator", "shelf-breaks", "shelf-online", "shelf-split-fit", "shelf-floor-ceiling", "shelf-knapsack", "corner-points", "extreme-points", "skyline-score", "five-block", "width-reduction", "global-place", "maxrects-evolved", "beam", "exact-strip", "binary-height", "near-rects", "phi-nlp", "raster-nofit", "learned-order", "masonry", "treemap", "flex-wrap", "flex-grow", "justified-rows", "ragged-breaks", "rows-stack", "shelf-harmonic", "shelf-lookahead", "rank-maxrects", "reverse-fit", "steinberg", "insertion", "grid-template", "treemap-shelf", "treemap-voronoi", "word-spiral", "polygon-blf", "polygon-gls", "front-chain", "legalize"]);
    const space = {
      ...packSpace,
      stages: packSpace.stages.filter((s) => s.name !== "combine").map((s) => ({ ...s, options: s.options.filter((o) => !(s.name === "placement" && outside.has(o.id))) })),
      constraints: packSpace.constraints!.filter((c) => !outside.has(c.if.option) && !("not" in c.then && outside.has(c.then.not.option))),
    };
    const run = (n: number): ReturnType<typeof sampleSpace> =>
      sampleSpace({ n, seed: 4, env: ENV, maxCount: 60, knobs: false, draw: "stratified", clock: fakeClock(), space, maxInputTries: tries });
    const one = run(at + 1);
    const k = strataOf(space).length;
    expect(strataOf(space).map((s) => s.id).indexOf("hole-degree:1")).toBe(at);
    const three = run(at + 2 * k + 1);
    const configs = String(HOLE_DEGREE_MAX_STEPS + 1);
    expect(one.summary.strata!["hole-degree:1"]).toEqual({ configs, pairs: 0, missed: 1 });
    expect(three.summary.strata!["hole-degree:1"]).toEqual({ configs, pairs: 0, missed: 3 });
    expect(three.summary.errors).toEqual([]);
    // The first miss draws 60 inputs. Without the cap, the 2 later misses draw 120 more inputs.
    // The 2k - 2 other later pairs draw fewer: each pair has its own random stream, so their inputs do not depend on the cap.
    expect(one.summary.inputs.drawn).toBeGreaterThanOrEqual(tries);
    expect(three.summary.inputs.drawn - one.summary.inputs.drawn).toBeLessThan(2 * tries);
    expect(three.records.some((r) => stratumOf(space, r.config) === "hole-degree:1")).toBe(false);
  });
});

describe("the clock limits of k121", () => {
  it("draws no config with a clock limit in a default stratified sample of 40 configs", () => {
    const plan = drawPlan(packSpace, "stratified");
    expect(plan.timing).toBe("off");
    for (let i = 0; i < 40; i++) {
      const config = drawOf(stepRandom(1, `pair-${i}`), plan, plan.strata[i % plan.strata.length]);
      expect(hasClockLimit(config)).toBe(false);
      expect(checkConfig(packSpace, config)).toEqual([]);
    }
  });

  it("draws no config with a clock limit in a default uniform or option draw", () => {
    for (const draw of ["uniform", "option"] as const) {
      const plan = drawPlan(packSpace, draw);
      for (let i = 0; i < 40; i++) expect(hasClockLimit(drawOf(stepRandom(1, `pair-${i}`), plan, undefined))).toBe(false);
    }
  });

  it("keeps the strata of packSpace without the configs with a clock limit, and adds clock:1 only with the timing stratum", () => {
    const off = drawPlan(packSpace, "stratified");
    const stratum = drawPlan(packSpace, "stratified", "stratum");
    expect(off.strata.map((s) => s.id)).toEqual(strataOf(packSpace).map((s) => s.id));
    expect(stratum.strata.map((s) => s.id)).toEqual([...off.strata.map((s) => s.id), CLOCK_STRATUM]);
    expect(stratum.strata.at(-1)!.configs).toBe(CLOCK_CONFIGS);
    // The configs without a clock limit and the configs with a clock limit sum to the meta configs of packSpace.
    const all = spaceCounts(packSpace).meta.reduce((s, m) => s + m.weight, 0n);
    const free = spaceCounts(clockFree(packSpace)).meta.reduce((s, m) => s + m.weight, 0n);
    expect(free).toBe(CLOCK_FREE_META);
    expect(free + CLOCK_CONFIGS).toBe(all);
    expect(spaceCounts(clockFree(packSpace)).base).toBe(spaceCounts(packSpace).base);
    expect(spaceCounts(clockOnly(packSpace)).meta.map((m) => m.option.id)).toEqual(["portfolio", "cell-portfolio", "restarts"]);
    expect(() => drawPlan(packSpace, "uniform", "stratum")).toThrow(/only with the draw stratified/);
  });

  it("draws only configs with a clock limit from the stratum clock:1, and checkConfig accepts them", () => {
    const plan = drawPlan(packSpace, "stratified", "stratum");
    const clock = plan.strata.at(-1)!;
    for (let i = 0; i < 20; i++) {
      const config = drawOf(stepRandom(1, `pair-${i}`), plan, clock);
      expect(hasClockLimit(config)).toBe(true);
      expect(checkConfig(packSpace, config)).toEqual([]);
    }
  });

  it("gives the same configs as before k121 with the timing mixed", () => {
    const plan = drawPlan(packSpace, "stratified", "mixed");
    const counts = spaceCounts(packSpace);
    const strata = strataOf(packSpace, counts);
    for (let i = 0; i < 23; i++) {
      expect(drawOf(stepRandom(1, `pair-${i}`), plan, plan.strata[i % plan.strata.length])).toEqual(drawStratum(stepRandom(1, `pair-${i}`), packSpace, counts, strata[i % strata.length]!));
    }
  });

  it("tells the two counts, and names each pair that fails the gate", () => {
    const pass = determinismLines({ timing: "off", clockPairs: 0, nondeterministicClock: 0, nondeterministicPairs: [] });
    expect(pass).toEqual(["Timing off: 0 pairs with a clock limit. Not deterministic with a clock limit: 0. Without a clock limit: 0."]);
    const fail = determinismLines({ timing: "mixed", clockPairs: 3, nondeterministicClock: 1, nondeterministicPairs: [{ pair: 16, input: "ladder-a", config: "abc" }] });
    expect(fail).toHaveLength(2);
    expect(fail[1]).toBe("The determinism gate (k121) failed: pair 16 (abc on ladder-a).");
  });
});
