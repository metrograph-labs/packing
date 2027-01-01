import { readFileSync } from "node:fs";
import { normalCdf, random } from "@mark1russell7/rigor-generators";
import { wilson } from "@mark1russell7/rigor-statistics";
import { halve, liveCounts, rankCells } from "@mark1russell7/strategy-search";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { checkConfig } from "@mark1russell7/layout-contract";
import { packSpace, toPackInput, type PackOutput } from "@mark1russell7/packing";
import {
  checkSchedule,
  dealGroups,
  DEFAULT_CONFIGS,
  DEFAULT_SCHEDULE,
  drawConfigs,
  GROUPS,
  joinShards,
  lossOf,
  minutesOf,
  packCell,
  planScreen,
  roundCosts,
  runShard,
  screenInputs,
  screenText,
  shardCount,
  workOf,
  type Cell,
  type CellLine,
  type HalvingPlan,
  type Screen,
  type ScreenConfig,
  type ScreenInput,
  type ShardResult,
} from "./halving.ts";
import { hasClockLimit } from "./run.ts";
import { FAMILY_STAGE, SEARCH_STAGE } from "./sample-space.ts";

const cellOf = (loss: number, hash = String(loss)): Cell => ({ loss, end: "measured", hash, ms: 1 });

describe("the schedule of a screen", () => {
  it("halves 42 configs down to 3, and each later rung measures the inputs that it adds", () => {
    expect(liveCounts(42, DEFAULT_SCHEDULE)).toEqual([42, 21, 11, 6, 3]);
    expect(liveCounts(2, DEFAULT_SCHEDULE)).toEqual([2, 2, 2, 2, 2]);
  });

  it("refuses a schedule that can not work", () => {
    expect(() => checkSchedule({ rungs: [4, 4], eta: 2, keep: 1 }, 64)).toThrow(RangeError);
    expect(() => checkSchedule({ rungs: [4, 128], eta: 2, keep: 1 }, 64)).toThrow("The last rung has 128 inputs, and only 64 exist.");
    expect(() => checkSchedule({ rungs: [4], eta: 1, keep: 1 }, 64)).toThrow(RangeError);
    expect(() => checkSchedule({ rungs: [4], eta: 2, keep: 0 }, 64)).toThrow(RangeError);
    expect(() => checkSchedule(DEFAULT_SCHEDULE, 64)).not.toThrow();
  });
});

describe("the chance that the best config survives", () => {
  // The configs of one group, and a gap of 1 standard deviation of the paired difference on one input
  const n = DEFAULT_CONFIGS / GROUPS;
  const GAP = 1;

  /** This function gives the lower bound of the chance that the best config is one of the finalists of its group. */
  function bound(): number {
    const counts = liveCounts(n, DEFAULT_SCHEDULE);
    // The best config drops only when as many others as the next rung keeps have a better mean. The Markov inequality limits that chance
    const lost = counts.slice(1).map((kept, r) => ((n - 1) * normalCdf(-GAP * Math.sqrt(DEFAULT_SCHEDULE.rungs[r]!))) / kept);
    return 1 - lost.reduce((sum, p) => sum + p, 0);
  }

  /** This function gives the count of the seeded groups that keep their best config. The gap of each other config is `gap`. */
  function survivals(gap: number, trials: number): number {
    const ids = Array.from({ length: n }, (_, i) => `c${i}`);
    let kept = 0;
    for (let trial = 0; trial < trials; trial++) {
      const r = random(`the best config survives ${trial}`);
      const best = ids[r.int(0, n - 1)]!;
      // Two cells with a standard deviation of √½ have a difference with a standard deviation of 1
      const { live } = halve({ ids, cell: (id, input) => cellOf((id === best ? 0 : gap) + r.normal(0, Math.SQRT1_2), `${id}|${input}`), schedule: DEFAULT_SCHEDULE });
      if (live.some((s) => s.id === best)) kept++;
    }
    return kept;
  }

  it("is 94 % or more, as docs/BENCH.md states", () => {
    expect(bound()).toBeCloseTo(0.9466, 3);
    const trials = 600;
    expect(wilson(survivals(GAP, trials), trials).low).toBeGreaterThanOrEqual(bound());
    expect(readFileSync(new URL("../../../docs/BENCH.md", import.meta.url), "utf8")).toContain("is a finalist of its group with a chance of 94 % or more");
  });

  it("goes down to a draw of the lot when the gap is 0", () => {
    expect(survivals(0, 200) / 200).toBeLessThan(0.2);
  });
});

describe("the halving of a group", () => {
  const schedule = { rungs: [2, 4, 8], eta: 2, keep: 1 };

  it("keeps the config that is best on each input, and calls each cell one time", () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 30 }), fc.nat(), fc.array(fc.double({ min: 0.1, max: 1, noNaN: true }), { minLength: 240, maxLength: 240 }), (n, best, noise) => {
        const ids = Array.from({ length: n }, (_, i) => `c${i}`);
        const winner = ids[best % n]!;
        const calls = new Set<string>();
        const cell = (id: string, input: number): Cell => {
          const key = `${id}|${input}`;
          expect(calls.has(key)).toBe(false);
          calls.add(key);
          return cellOf(id === winner ? 0.05 : noise[ids.indexOf(id) * 8 + input]!, key);
        };
        const result = halve({ ids, cell, schedule });
        expect(result.live[0]).toMatchObject({ id: winner, rung: 2, inputs: 8 });
        expect(result.cells).toBe(calls.size);
        expect([...result.live, ...result.drops].map((s) => s.id).sort()).toEqual([...ids].sort());
      }),
      { seed: 214, numRuns: 100 },
    );
  });

  it("puts a copy after each config with its own outputs, so the copy does not take a place", () => {
    // a and b give the same outputs, and c is worse
    const loss: Record<string, Cell> = { a: cellOf(0.1, "x"), b: cellOf(0.1, "x"), c: cellOf(0.3, "y"), d: cellOf(0.4, "z") };
    const { live, drops } = halve({ ids: ["b", "d", "a", "c"], cell: (id) => loss[id]!, schedule: { rungs: [1, 2], eta: 2, keep: 1 } });
    expect(live.map((s) => s.id)).toEqual(["a", "c"]);
    expect(drops).toMatchObject([{ id: "d" }, { id: "b", sameAs: "a", rung: 0, inputs: 1 }]);
  });

  it("does not call two configs with no output copies", () => {
    const none: Cell = { loss: 1, end: "refused", hash: null, ms: 0 };
    expect(rankCells([{ id: "b", cells: [none] }, { id: "a", cells: [none] }])).toEqual([{ id: "a", mean: 1 }, { id: "b", mean: 1 }]);
  });
});

describe("the configs and the inputs of a screen", () => {
  const configs = drawConfigs(packSpace, DEFAULT_CONFIGS, 1);

  it("draws more than 1,000 different configs that the space accepts, with each placement option and each search of the stage local-search", () => {
    expect(configs.length).toBeGreaterThanOrEqual(1000);
    expect(new Set(configs.map((c) => c.id)).size).toBe(configs.length);
    for (const { config } of configs) {
      expect(checkConfig(packSpace, config)).toEqual([]);
      expect(hasClockLimit(config)).toBe(false);
    }
    const options = packSpace.stages.find((s) => s.name === FAMILY_STAGE)!.options.map((o) => o.id);
    // The full grid has 2872088 configs with 2 levels, more than the limit of enumerateSpace. Thus each family is a seeded sample.
    const searches = packSpace.stages.find((s) => s.name === SEARCH_STAGE)!.options.filter((o) => o.identity !== true).map((o) => o.id);
    expect([...new Set(configs.map((c) => c.family))].sort()).toEqual([...options, ...searches.map((id) => `${SEARCH_STAGE}.${id}`)].sort());
    for (const { family, config } of configs) expect(config.stages[SEARCH_STAGE]!.option).toBe(family.startsWith(`${SEARCH_STAGE}.`) ? family.slice(SEARCH_STAGE.length + 1) : "none");
  });

  it("gives the same draw for a seed, and refuses more configs than the draw has", () => {
    expect(drawConfigs(packSpace, 100, 1).map((c) => c.id)).toEqual(configs.slice(0, 100).map((c) => c.id));
    expect(() => drawConfigs(packSpace, 1e6, 1)).toThrow("The draw has at most");
  });

  it("gives another draw for another seed", () => {
    expect(drawConfigs(packSpace, 100, 2).map((c) => c.id)).not.toEqual(configs.slice(0, 100).map((c) => c.id));
  });

  it("deals each config to one group", () => {
    const groups = dealGroups(configs, GROUPS);
    expect(groups.map((g) => g.length)).toEqual(Array.from({ length: GROUPS }, () => 42));
    expect(groups.flat().map((c) => c.id).sort()).toEqual(configs.map((c) => c.id).sort());
  });

  it("takes the first inputs from different specs", () => {
    const inputs = screenInputs("pack-classes-free-v1", 64, 1);
    expect(inputs).toHaveLength(64);
    expect(new Set(inputs.map((i) => i.id.replace(/\/s\d+$/, ""))).size).toBe(64);
    expect(() => screenInputs("../x", 1, 1)).toThrow("other characters");
  });
});

describe("the cell of a pair", () => {
  const input = screenInputs("pack-classes-free-v1", 64, 1).find((i) => i.nodes <= 20)!;
  const configs = drawConfigs(packSpace, DEFAULT_CONFIGS, 1);

  it("measures a pack, and gives the loss 1 to a slow pack, a refusal and an error", () => {
    // The named config has no pass that can refuse the input
    const rows: ScreenConfig = { id: "rows", family: "rows", config: packSpace.named!["rows"]! };
    const cell = packCell(rows, input, undefined);
    expect(cell.end).toBe("measured");
    expect(cell.loss).toBeGreaterThan(0);
    expect(cell.loss).toBeLessThan(1);
    expect(packCell(rows, input, undefined).hash).toBe(cell.hash);
    // A clock with a step of 3 seconds
    let now = 0;
    expect(packCell(rows, input, undefined, () => (now += 3000), 2)).toEqual({ loss: 1, end: "slow", hash: null, ms: 2000 });
    now = 0;
    expect(packCell(rows, input, undefined, () => (now += 3000), 5).ms).toBe(3000);
    const circle = configs.find((c) => c.family === "circle-threshold")!;
    expect(packCell(circle, input, undefined)).toMatchObject({ loss: 1, end: "refused", hash: null });
    const bad: ScreenConfig = { ...rows, config: { ...rows.config, stages: { ...rows.config.stages, order: { option: "no-such-order" } } } };
    expect(packCell(bad, input, undefined)).toMatchObject({ loss: 1, end: "error", hash: null });
  });

  it("gives the loss 1 to an output that breaks a hard rule", () => {
    const two = toPackInput({ boxes: [{ id: "a", w: 10, h: 10 }, { id: "b", w: 10, h: 10 }], edges: [], params: {} } as never);
    const at = (x: number): PackOutput => ({ placements: [{ id: "a", x: 0, y: 0 }, { id: "b", x, y: 0 }], overflow: [], moved: [], size: { w: 20, h: 10 } }) as never;
    expect(lossOf(two, at(5))).toEqual({ loss: 1, end: "broken" });
  });
});

describe("the jobs of a screen", () => {
  it("takes the smallest count of jobs that keeps the longest job in its time", () => {
    const minutes = Array.from({ length: 24 }, () => 5);
    expect(shardCount(minutes, 20, 24)).toEqual({ shards: 6, longest: 20 });
    expect(shardCount(minutes, 1, 24)).toEqual({ shards: 24, longest: 5 });
    expect(shardCount(minutes, 1, 100).shards).toBe(24);
    expect(shardCount(minutes, 1000, 24).shards).toBe(1);
  });

  it("refuses a cost with no probe of a family", () => {
    expect(() => minutesOf([{ job: "rows", size: 10, cells: 1000 }], [{ job: "beam", size: 10, model: "m", ms: 1 }])).toThrow("rows");
  });

  // The loss comes from the ids, so no config packs: the tests read the plan, the shards and the join
  const quick = (config: ScreenConfig, input: ScreenInput): Cell => cellOf((parseInt(config.id.slice(0, 6), 16) % 997) / 1000, `${config.id}|${input.id}`);
  const plan: HalvingPlan = planScreen({ configs: 100, groups: 5, schedule: { rungs: [2, 4], eta: 2, keep: 2 }, cpu: "m", cell: quick, targetMinutes: 0.000001, maxShards: 3 });
  const work = workOf(plan);
  const joined = (parts: Parameters<typeof joinShards>[1]): Screen => joinShards(plan, parts, work);
  const run = (index: number, count: number): { result: ShardResult; lines: CellLine[] } => {
    const lines: CellLine[] = [];
    return { result: runShard(plan, { index, count }, "m", quick, (l) => lines.push(l), work), lines };
  };

  it("plans the cells, and never more jobs than the limit", () => {
    expect(plan).toMatchObject({ shards: 3, configs: 100, cells: 5 * (20 * 2 + 10 * 2), fullCells: 400 });
    expect(plan.cost.minutes).toBeGreaterThan(0);
  });

  it("gives the same screen for each count of the jobs", () => {
    const one = joined([run(0, 1)]);
    const three = joined([run(2, 3), run(0, 3), run(1, 3)]);
    expect(three).toEqual(one);
    expect(one).toMatchObject({ screened: 100, cells: plan.cells, ends: { measured: plan.cells, error: 0 } });
    expect(one.finalists).toHaveLength(50);
    expect(one.finalists.map((f) => f.mean)).toEqual(one.finalists.map((f) => f.mean).toSorted((a, b) => a - b));
    expect(screenText(one, 2)).toContain("The screen measured 100 configs with 300 packs. A screen of each config on each input needs 400.");
  });

  it("gives the cost of each round, and the rounds add up to the screen", () => {
    const screen = joined([run(1, 2), run(0, 2)]);
    // 5 groups of 20 configs measure 2 inputs, and the 10 best of each group measure 2 more. Each made-up pack takes 1 ms.
    expect(screen.rounds).toEqual([
      { round: 1, inputs: 2, configs: 100, cells: 200, packSeconds: 0.2 },
      { round: 2, inputs: 4, configs: 50, cells: 100, packSeconds: 0.1 },
    ]);
    expect(screen.rounds.reduce((sum, r) => sum + r.cells, 0)).toBe(screen.cells);
    expect(screenText(screen, 2)).toContain("| 2 | 4 | 50 | 100 | 0.1 |");
  });

  it("counts a cell in the first round that needs its input, and gives a round with no cell the cost 0", () => {
    const at = (id: string, index: number, ms: number): Pick<CellLine, "id" | "at" | "ms"> => ({ id, at: index, ms });
    expect(roundCosts([at("a", 0, 1500), at("b", 0, 500), at("a", 1, 250)], { rungs: [1, 2, 4] })).toEqual([
      { round: 1, inputs: 1, configs: 2, cells: 2, packSeconds: 2 },
      { round: 2, inputs: 2, configs: 1, cells: 1, packSeconds: 0.25 },
      { round: 3, inputs: 4, configs: 0, cells: 0, packSeconds: 0 },
    ]);
  });

  it("refuses a missing group, a group two times, a lost line and another plan", () => {
    const [a, b] = [run(0, 2), run(1, 2)];
    expect(() => joined([a])).toThrow("The groups 2, 3, 4 are missing.");
    expect(() => joined([a, b, a])).toThrow("The group 0 is present two times.");
    expect(() => joined([a, { ...b, lines: b.lines.slice(1) }])).toThrow("cells");
    expect(() => joined([a, { ...b, result: { ...b.result, plan: "x" } }])).toThrow("another plan");
    expect(() => runShard({ ...plan, hash: "x" }, { index: 0, count: 1 }, "m", quick, () => undefined)).toThrow("Make a new plan");
  });
});
