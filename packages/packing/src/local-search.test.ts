// The stage local-search of packSpace and the restart rule reactive-grasp (k212). Each test uses made-up inputs.
import { checkConfig, configId, selectBest } from "@mark1russell7/layout-contract";
import { describe, expect, it } from "vitest";
import {
  allStrategies,
  checkHard,
  configOfStrategy,
  INPUT_ORDER_STRATEGIES,
  MECHANICS,
  mulberry32,
  packConfig,
  packOperators,
  packSpace,
  packWith,
  REACTIVE_SHARES,
  type Item,
  type PackInput,
  type PackOutput,
  type StrategyConfig,
} from "./index.ts";
import { PORTFOLIO_LEVELS } from "./portfolio.ts";
import { measureKey } from "./select-key.ts";

const named = packSpace.named!;
const SEARCH_IDS = ["anneal", "genetic", "tabu", "climb", "threshold", "record", "late", "grasp", "reactive-grasp", "ils", "vns"];

/** This function gives a made-up input: a strip of width 200, or a free container for the placements that set their own size. */
function inputOf(placement: string, seed: number, count = 14): PackInput {
  const random = mulberry32(seed);
  const items: Item[] = Array.from({ length: count }, (_, i) => ({ id: `i${i}`, w: 5 + Math.floor(random() * 60), h: 5 + Math.floor(random() * 60) }));
  return { container: placement.startsWith("shelf") ? { fixed: "width", w: 200 } : { fixed: "none" }, items } as PackInput;
}

/** This function gives the config with a search in its stage local-search. */
const searched = (config: StrategyConfig, option: string, params: Record<string, string | number | boolean> = {}): StrategyConfig => ({ ...config, stages: { ...config.stages, "local-search": { option, params } } });

/** This function gives the places of an output without its trace. */
const places = (output: PackOutput): unknown => [...output.placements].sort((a, b) => (a.id < b.id ? -1 : 1));

/** This function gives an output with no time in its trace. */
const timeless = (output: PackOutput): unknown => ({ ...output, trace: output.trace!.map(({ id, measures }) => ({ id, measures })) });

const KEY = measureKey(PORTFOLIO_LEVELS.slice(1));
const valuesOf = (input: PackInput, output: PackOutput): Record<string, number> => ({ hard: KEY.hard(input, output), ...Object.fromEntries(KEY.levels.map((level) => [level.id, level.value(input, output)])) });

/** This function tells if the key finds an output better than another output. */
const better = (input: PackInput, a: PackOutput, b: PackOutput): boolean => selectBest([{ id: "b", values: valuesOf(input, b) }, { id: "a", values: valuesOf(input, a) }], PORTFOLIO_LEVELS).winner === "a";

/** This function gives the sum of the hard rule breaks of a layout. */
const breaks = (input: PackInput, output: PackOutput): number => Object.values(checkHard(input, output)).reduce<number>((sum, v) => sum + (typeof v === "number" ? v : 0), 0);

describe("the stage local-search", () => {
  it("has each search over orders, with the params of the composite and one operator each", () => {
    const stage = packSpace.stages.find((s) => s.name === "local-search")!;
    const combine = packSpace.stages.find((s) => s.name === "combine")!;
    expect(stage.options.map((o) => o.id)).toEqual(["none", ...SEARCH_IDS]);
    for (const id of SEARCH_IDS) {
      expect(stage.options.find((o) => o.id === id)!.params, id).toEqual(combine.options.find((o) => o.id === id)!.params);
      expect(packOperators.operators.filter((o) => o.stage === "local-search" && o.id === id), id).toHaveLength(1);
    }
  });

  it("gives the layout of a search to each physical pass of the stage refine, and the pass adds no hard fault", () => {
    const input = inputOf("shelf-breaks", 1);
    const search = searched(named["shelf-breaks"]!, "ils", { iterations: 24 });
    const alone = packConfig(input, search, 3);
    for (const option of MECHANICS) {
      const config: StrategyConfig = { ...search, stages: { ...search.stages, refine: { option } } };
      expect(checkConfig(packSpace, config), option).toEqual([]);
      const output = packConfig(input, config, 3);
      const stages = output.trace!.map((t) => t.id);
      expect(stages.slice(0, alone.trace!.length), option).toEqual(alone.trace!.map((t) => t.id));
      expect(stages.length, option).toBeGreaterThan(alone.trace!.length);
      expect(breaks(input, output), option).toBeLessThanOrEqual(breaks(input, alone));
      expect(timeless(packConfig(input, config, 3)), option).toEqual(timeless(output));
    }
  });

  it("searches each placement that keeps the input order, and no output is worse than the placement by the key", () => {
    // The default method of treemap sorts the items by their areas, so this test takes the method strip.
    const configOf = (placement: string): StrategyConfig => named[placement === "treemap" ? "treemap-strip" : placement]!;
    const won: Record<string, number> = {};
    for (const placement of INPUT_ORDER_STRATEGIES) {
      for (const seed of [1, 2]) {
        const input = inputOf(placement, seed);
        const plain = packConfig(input, configOf(placement), 3);
        for (const id of SEARCH_IDS) {
          const output = packConfig(input, searched(configOf(placement), id, { iterations: 24 }), 3);
          expect(breaks(input, output), `${placement} ${id}`).toBeLessThanOrEqual(breaks(input, plain));
          expect(better(input, plain, output), `${placement} ${id}`).toBe(false);
          if (better(input, output, plain)) won[placement] = (won[placement] ?? 0) + 1;
        }
      }
    }
    // Each placement gets a better layout from some search. Without the search, the count is 0.
    expect(Object.keys(won).sort()).toEqual([...INPUT_ORDER_STRATEGIES].sort());
  });

  it("gives the output of the strategy of the search, and configOfStrategy gives its config", () => {
    const input = inputOf("shelf-online", 5);
    const member = { id: "shelf-online", strategy: "shelf-online", options: { r: 0.4, fit: "next" } };
    const base = configOfStrategy("shelf-online", member.options);
    if (!base.ok) throw new Error(base.reason);
    const cases: [string, string, Record<string, string | number>][] = [
      ["anneal", "anneal", { iterations: 12, temperature: 0.1 }],
      ["genetic", "genetic", { iterations: 12, population: 4 }],
      ["tabu", "tabu", { iterations: 12, neighbors: 4 }],
      ["late", "walk", { iterations: 12, accept: "late", history: 4 }],
      ["ils", "walk", { iterations: 12, restart: "ils", patience: 3 }],
    ];
    for (const [option, strategy, options] of cases) {
      const { accept: _accept, restart: _restart, ...params } = options;
      const config = searched(base.config, option, params);
      expect(checkConfig(packSpace, config), option).toEqual([]);
      expect(places(packConfig(input, config, 3)), option).toEqual(places(packWith(strategy, input, { member, ...options }, 3)));
      const point = configOfStrategy(strategy, { member, ...options });
      expect(point.ok, option).toBe(true);
      if (point.ok) expect(configId(packSpace, point.config), option).toBe(configId(packSpace, config));
    }
  });

  it("gives one config for one layout: a placement that a composite takes, or that sorts its items, has no search", () => {
    const placements = packSpace.stages.find((s) => s.name === "placement")!.options.map((o) => o.id);
    for (const id of placements) {
      const found = checkConfig(packSpace, searched(named[id]!, "anneal")).some((b) => b.claim === "constraint");
      expect([id, found]).toEqual([id, !INPUT_ORDER_STRATEGIES.includes(id)]);
    }
    expect(() => packWith("anneal", inputOf("shelf-online", 1), { member: "corner-points" }, 1)).toThrow(/sortOrder/);
    expect(configOfStrategy("anneal", { member: "corner-points" })).toMatchObject({ ok: false });
    expect(configOfStrategy("restarts", { member: "masonry" })).toMatchObject({ ok: false });
    for (const id of INPUT_ORDER_STRATEGIES) expect(allStrategies.map((s) => s.id)).toContain(id);
  });

  it("goes before the stages refine and compact", () => {
    const input = inputOf("shelf-online", 7);
    const config = searched(named["shelf-online"]!, "climb", { iterations: 16 });
    const plain = packConfig(input, config, 3);
    const both = packConfig(input, { ...config, stages: { ...config.stages, refine: { option: "relax" }, compact: { option: "up" } } }, 3);
    expect(both.trace!.map((s) => s.id).slice(0, plain.trace!.length)).toEqual(plain.trace!.map((s) => s.id));
    expect(both.trace!.map((s) => s.id)).toContain("walk");
    expect(breaks(input, both)).toBe(0);
  });

  it("keeps the config ids of the space without the searches", () => {
    // The ids before the searches of the stage: shelf-online, masonry and maxrects-bl.
    expect(["shelf-online", "masonry", "maxrects-bl"].map((name) => configId(packSpace, named[name]!))).toEqual(IDS);
  });
});

const IDS = ["d5fb114daad4a342", "0f8367e1f6fe9817", "151f5ff6bbaf063a"];

describe("the restart rule reactive-grasp", () => {
  const BL = { id: "maxrects-bl", strategy: "maxrects", options: { rule: "bl" } };

  it("starts each round from a random greedy order, with a share of REACTIVE_SHARES that it learns", () => {
    const input = inputOf("shelf", 11, 20);
    const options = { member: BL, restart: "reactive-grasp", iterations: 64, patience: 3 } as const;
    const a = packWith("walk", input, options, 5);
    expect(timeless(a)).toEqual(timeless(packWith("walk", input, options, 5)));
    const stage = a.trace!.at(-1)!;
    expect(stage.id).toBe("walk");
    const rounds = REACTIVE_SHARES.map((_, i) => stage.measures![`walk.share.${i}`] ?? 0);
    expect(rounds.reduce((sum, n) => sum + n, 0)).toBe(stage.measures!["walk.restarts"]);
    expect(rounds.filter((n) => n > 0).length).toBeGreaterThan(1);
    expect(better(input, packWith("maxrects", input, { rule: "bl" }, 5), a)).toBe(false);
  });

  it("gives other rounds than grasp with a fixed share, and does not read alpha", () => {
    const input = inputOf("shelf", 12, 20);
    const run = (restart: "grasp" | "reactive-grasp", alpha?: number): PackOutput => packWith("walk", input, { member: BL, restart, iterations: 64, patience: 3, ...(alpha === undefined ? {} : { alpha }) }, 5);
    expect(timeless(run("reactive-grasp", 0.9))).toEqual(timeless(run("reactive-grasp")));
    expect(run("reactive-grasp").trace!.at(-1)!.measures).not.toEqual(run("grasp").trace!.at(-1)!.measures);
  });
});
