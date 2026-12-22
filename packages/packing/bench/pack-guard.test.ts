import { afterEach, describe, expect, it } from "vitest";
import { packSpace, rectGrid, toPackInput } from "@mark1russell7/packing";
import type { StrategyConfig } from "@mark1russell7/layout-contract";
import { candidatePool } from "./active.ts";
import { PackGuard } from "./pack-guard.ts";
import { firstPack, firstPackWithin, pairLine, SLOW_PAIR } from "./sample-space.ts";

// The hard stop of the first pack. The caps are far from the time of a pack, so a busy computer does not change a result.

const input = toPackInput(rectGrid.generate(3, { count: 40, containerSize: "freeHeight", sizes: "uniform" }));

/** The candidates of a small pool, for real configs of the pack space. */
const pool = candidatePool(60, { seed: 20, space: packSpace, maxCount: 60, knobs: false, coverage: { features: "input" }, maxInputTries: 10, maxOverlapMoves: 256 }, { configsDrawn: 0, configsRejected: 0, inputsDrawn: 0, inputsRejected: 0, missed: 0, configReasons: {}, inputReasons: {}, strataMissed: {} });

const config = pool[0]!.config;

/** A config of `overlap-min` with the most box moves of its range. On many items, its pack takes many seconds. */
function slow(): StrategyConfig {
  const found = packSpace.named!["overlap-min-maxrects-bl-k8192"]!;
  const combine = found.stages["combine"]!;
  return { ...found, stages: { ...found.stages, combine: { ...combine, params: { ...combine.params, iterations: 65_536 } } } };
}

describe("the hard stop of the first pack", () => {
  const guards: PackGuard[] = [];
  const guardOf = (module?: URL): PackGuard => {
    const guard = module === undefined ? new PackGuard() : new PackGuard(module);
    guards.push(guard);
    return guard;
  };
  afterEach(() => {
    for (const guard of guards.splice(0)) guard.close();
  });

  it("stops a pack that has no end at its cap, and packs the next pair in a new worker", () => {
    const guard = guardOf(new URL("./fixtures/endless-worker.ts", import.meta.url));
    const start = performance.now();
    expect(firstPackWithin(input, config, 1, () => performance.now(), 0.3, guard)).toBe(SLOW_PAIR);
    const ms = performance.now() - start;
    expect(ms).toBeGreaterThanOrEqual(290);
    expect(ms).toBeLessThan(30_000);
    expect(guard.run({ input, config, seed: 0 }, 30_000)).toEqual({ kind: "done", answer: { reason: "answered" } });
  });

  it("stops a real config that takes many seconds", () => {
    const many = toPackInput(rectGrid.generate(3, { count: 1000, containerSize: "freeHeight", sizes: "uniform" }));
    expect(firstPackWithin(many, slow(), 1, () => performance.now(), 0.1, guardOf())).toBe(SLOW_PAIR);
  });

  it("gives the same first pack, the same reason and the same error as a pack with no guard", () => {
    const guard = guardOf();
    const reasons = new Set<string>();
    for (const c of pool) {
      let want: unknown;
      let failed = false;
      try {
        want = firstPack(input, c.config, 1);
      } catch (error) {
        failed = true;
        expect(() => firstPackWithin(input, c.config, 1, () => 0, 30, guard)).toThrow((error as Error).message);
      }
      if (failed) continue;
      const got = firstPackWithin(input, c.config, 1, () => 0, 30, guard);
      if (typeof want === "string") {
        reasons.add(want);
        expect(got, c.id).toBe(want);
      } else expect((got as { placements: unknown }).placements, c.id).toEqual((want as { placements: unknown }).placements);
    }
    const bad = { ...config, stages: {} } as StrategyConfig;
    expect(guard.run({ input, config: bad, seed: 1 }, 30_000)).toMatchObject({ kind: "done", answer: { error: expect.any(String) } });
    // The pool packs each config two times, and phi-nlp takes most of a second for each pack.
  }, 60_000);

  it("uses no worker without a cap", () => {
    const guard = guardOf(new URL("./fixtures/no-such-worker.ts", import.meta.url));
    expect(typeof firstPackWithin(input, config, 1, () => 0, undefined, guard)).toBe(typeof firstPack(input, config, 1));
  });
});

describe("the line of a pair", () => {
  it("gives the pair, its time, its size, its result, its input and its config", () => {
    expect(pairLine({ pair: 7, input: "s/rect-grid/s1", items: 40, config: "abc", ms: 61_234, result: SLOW_PAIR })).toBe("pair 7 | 61.2 s | 40 items | slow | s/rect-grid/s1 | abc");
  });
});
