// The order rules and the stage `order-rule` of `packSpace` of roadmap item k210. Each test uses made-up inputs.

import { canonicalConfig, checkConfig, configId, type StrategyConfig } from "@mark1russell7/layout-contract";
import { describe, expect, it } from "vitest";
import { checkHard, configOfStrategy, ORDER_RULES, orderIndexes, orderParts, outputHash, packConfig, packSpace, packWith, rectGrid, SORT_ORDERS, sortKey, toPackInput, type BoxSize, type KeyedOrder, type RuledOrder } from "./index.ts";
import { baseConfig } from "./pack-space.ts";

const KEYED = SORT_ORDERS.filter((order): order is KeyedOrder => order !== "input");
const input = toPackInput(rectGrid.generate(4, { containerSize: "fixed", sizes: "uniform", count: 24 }));

/** Whole sizes from 1 to 4, so that many keys are equal */
const SIZES: readonly BoxSize[] = Array.from({ length: 64 }, (_, i) => ({ w: 1 + ((i * 7) % 4), h: 1 + ((i * 5 + (i >> 2)) % 4) }));

/** This function gives the config with a rule in its stage `order-rule`. */
const withRule = (config: StrategyConfig, order: string, rule: string): StrategyConfig => ({
  ...config,
  stages: { ...config.stages, order: { option: order }, "order-rule": { option: "keyed", params: { rule } } },
});

describe("the order rules (k210)", () => {
  it("reverses the key and keeps the input order of equal keys", () => {
    for (const order of KEYED) {
      const out = orderIndexes(SIZES, `${order}:reverse`);
      const want = SIZES.map((_, i) => i).toSorted((a, b) => orderIndexes([SIZES[a]!, SIZES[b]!], order).join() === orderIndexes([SIZES[b]!, SIZES[a]!], order).join() ? a - b : orderIndexes([SIZES[a]!, SIZES[b]!], order)[0] === 0 ? 1 : -1);
      expect(out, order).toEqual(want);
    }
    expect(orderIndexes(SIZES, "height-desc:reverse")).toEqual(orderIndexes(SIZES, "height-asc"));
  });

  it("puts the larger area first for equal keys, in each direction", () => {
    for (const order of ["height-desc", "width-desc", "long-side-desc", "side-diff-desc"] as const)
      for (const rule of ["tie-area", "reverse-tie-area"] as const) {
        const out = orderIndexes(SIZES, `${order}:${rule}`).map((i) => ({ i, ...SIZES[i]! }));
        for (const [k, b] of out.entries()) {
          const a = out[k - 1];
          if (a === undefined) continue;
          const step = sortKey(order, b.w, b.h) - sortKey(order, a.w, a.h);
          if (step !== 0) expect(step > 0, `${order} ${rule}`).toBe(rule === "reverse-tie-area");
          else expect(a.w * a.h > b.w * b.h || (a.w * a.h === b.w * b.h && a.i < b.i), `${order} ${rule}`).toBe(true);
        }
      }
  });

  it("gives a reversed order the key with the other sign", () => {
    expect(sortKey("area-desc:reverse", 3, 4)).toBe(-12);
    expect(sortKey("area-desc:reverse-tie-area", 3, 4)).toBe(-12);
    expect(sortKey("area-desc:tie-area", 3, 4)).toBe(12);
  });

  it("gives the parts of an order, and a RangeError for an order that does not exist", () => {
    expect(orderParts("width-desc")).toEqual({ order: "width-desc", rule: undefined });
    for (const rule of ORDER_RULES) expect(orderParts(`width-desc:${rule}`)).toEqual({ order: "width-desc", rule });
    for (const bad of ["input:reverse", "width-desc:up", "width-desc:reverse:reverse", "graph-bfs:reverse", ""]) expect(() => orderParts(bad as RuledOrder), bad).toThrow(RangeError);
  });
});

describe("the stage order-rule of packSpace (k210)", () => {
  it("keeps the config id of each config without the stage", () => {
    // The ids come from the space before the stage.
    expect(configId(packSpace, packSpace.named!["maxrects-bl"]!)).toBe("151f5ff6bbaf063a");
    expect(configId(packSpace, packSpace.named!["push"]!)).toBe("da373a3b1f0bbf59");
    expect(canonicalConfig(packSpace, packSpace.named!["rows"]!).stages).not.toHaveProperty("order-rule");
  });

  it("packs each rule as the strategy with the ruled order, for each placement with an order", () => {
    for (const [strategy, options] of [["maxrects", { rule: "bl" }], ["skyline", {}], ["shelf", { fit: "best" }], ["guillotine", {}], ["bottom-left", {}], ["best-fit", {}], ["rows", {}], ["push", {}]] as const)
      for (const rule of ORDER_RULES) {
        const sortOrder: RuledOrder = `width-desc:${rule}`;
        const config = withRule(baseConfig(strategy, options), "width-desc", rule);
        const out = packConfig(input, config, 2);
        expect(outputHash(out), `${strategy} ${rule}`).toBe(outputHash(packWith(strategy, input, { ...options, sortOrder }, 2)));
        expect(Object.values(checkHard(input, out)).every((n) => n === 0), `${strategy} ${rule}`).toBe(true);
        const point = configOfStrategy(strategy, { ...options, sortOrder });
        if (!point.ok) throw new Error(point.reason);
        expect(configId(packSpace, point.config)).toBe(configId(packSpace, config));
      }
  });

  it("gives a layout that no order without a rule gives", () => {
    const old = new Set(SORT_ORDERS.map((sortOrder) => outputHash(packWith("maxrects", input, { rule: "bl", sortOrder }))));
    const fresh = KEYED.filter((order) => order !== "height-asc" && order !== "height-desc").filter((order) => !old.has(outputHash(packWith("maxrects", input, { rule: "bl", sortOrder: `${order}:reverse` }))));
    expect(fresh.length).toBeGreaterThan(5);
  });

  it("refuses an order that has no rule", () => {
    for (const order of ["input", "height-asc", "graph-bfs", "area-bins"]) expect(checkConfig(packSpace, withRule(packSpace.named!["maxrects-bl"]!, order, "reverse")).map((b) => b.claim), order).toEqual(["constraint"]);
  });

  it("gives a member with a rule to a search over orders", () => {
    const member = withRule(packSpace.named!["maxrects-bl"]!, "area-desc", "reverse");
    const config: StrategyConfig = { space: "packing", stages: { combine: { option: "climb", params: { iterations: 1 }, members: [member] } } };
    const want = packWith("walk", input, { member: { strategy: "maxrects", options: { rule: "bl", sortOrder: "area-desc:reverse" } }, iterations: 1 }, 1);
    expect(packConfig(input, config, 1).placements).toEqual(want.placements);
  });
});
