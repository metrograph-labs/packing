import { readFileSync } from "node:fs";
import { random } from "@mark1russell7/rigor-generators";
import { mean, signFlipTest } from "@mark1russell7/rigor-statistics";
import { describe, expect, it } from "vitest";
import { ORDER_CORPUS, ORDER_FILE, ORDER_SEEDS, orderCorpusText } from "./order.ts";
import { orderDifferences, orderPower, pairedFloor } from "./order-power.ts";
import { checkDeclared, parseCorpus } from "./run.ts";

// The corpus pack-order-v1 and its power read (k181). The test reads no time.

describe("the corpus pack-order-v1", () => {
  it("is the output of its builder, byte for byte, and each input has an order", () => {
    const text = readFileSync(ORDER_FILE, "utf8");
    expect(text).toBe(orderCorpusText());
    expect(checkDeclared(parseCorpus(text, ORDER_CORPUS))).toEqual({ order: 1200, aspect: 0, "free-size": 600, shaped: 0 });
    expect(ORDER_SEEDS * 16).toBe(1200);
  });
});

describe("the power of the order read", () => {
  it("has more inputs than the read of the shuffle control needs, for 5 tests", () => {
    // The spread of the read of 2026-12-22 on the 1200 inputs. `node bench/order-power.ts` gives it again.
    expect(pairedFloor(0.0995, 0.01, 5)).toBeLessThanOrEqual(1200);
    // The 360 inputs with an order of `pack-free-v1` are too few, also for 1 test.
    expect(pairedFloor(0.0742, 0.01, 1)).toBeGreaterThan(360);
  });

  it("counts the rises, the falls and the ties", () => {
    const p = orderPower([0.1, 0.1, -0.1, 0, 0], 0.01, [1, 5]);
    expect([p.inputs, p.rises, p.falls, p.ties]).toEqual([5, 2, 1, 2]);
    expect(p.mean).toBeCloseTo(0.02, 12);
    expect(p.signP).toBeCloseTo(0.5, 12);
    expect(p.needed["5"]!).toBeGreaterThan(p.needed["1"]!);
    expect(() => orderPower([0.1], 0.01, [1])).toThrow("needs 2 inputs");
  });

  it("gives a count that finds the rise in 8 of 10 paired tests", () => {
    const n = pairedFloor(0.03, 0.01, 1);
    const r = random("order-power/simulation");
    let found = 0;
    for (let draw = 0; draw < 300; draw++) {
      const terms = Array.from({ length: n }, () => r.normal(0.01, 0.03));
      if (mean(terms) > 0 && signFlipTest(terms, { runs: 400, seed: draw }).p <= 0.05) found++;
    }
    expect(found / 300).toBeGreaterThan(0.73);
    expect(found / 300).toBeLessThan(0.88);
  });

  it("reads only the inputs with an order", () => {
    const spec = (order: string) => ({ generator: "rect-grid", version: 2, params: { containerSize: "freeHeight", order, count: 10 }, seeds: [1, 2, 3] });
    const c = { schema: "layout-corpus/1" as const, corpus: "t", specs: [spec("free"), spec("soft")] };
    expect(orderDifferences(c, "maxrects-bl", "restarts-maxrects-bl-shuffle-k16")).toHaveLength(3);
    expect(orderDifferences(c, "maxrects-bl", "maxrects-bl")).toEqual([0, 0, 0]);
  });
});
