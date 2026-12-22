import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { packWith } from "@mark1russell7/packing";
import type { BaselineArm } from "./baseline.ts";
import { PAIR_MS } from "./budget.ts";
import { corpusCells, corpusRunCost, FIXED_PACKS, packsOfPair, probesOf, refusedPairs, runCostMarkdown, SHORT_MS } from "./run-cost.ts";
import { isMeasured, parseCorpus, runBench, type BenchEnv, type BenchRecord, type MeasuredRecord } from "./run.ts";

const env: BenchEnv = { node: "v26", os: "test", arch: "x64", runner: "test", cpu: "cpu-a", cpus: 1 };
const smoke = parseCorpus(readFileSync(join(import.meta.dirname, "corpora", "smoke-v1.json"), "utf8"), "smoke-v1");
const IDS = ["rows", "skyline", "sleator"];
const run = runBench({ corpus: smoke, prediction: "none", strategies: IDS, repeats: 1, warmup: 0, env });

/** This function gives the measured records with one time and one CPU model for each record. */
const timed = (ms: (r: MeasuredRecord) => number, cpu = "cpu-a"): BenchRecord[] => run.records.filter(isMeasured).map((r) => ({ ...r, ms: ms(r), env: { ...env, cpu } }));

describe("packsOfPair", () => {
  it("counts the packs that the runner does", () => {
    expect(packsOfPair()).toBe(FIXED_PACKS + 2 + 5);
    expect(packsOfPair({ repeats: 3, warmup: 1 })).toBe(7);
    expect(packsOfPair({}, true)).toBe(4);
    expect(packsOfPair({ repeats: 3, warmup: 1, baseline: true })).toBe(12);
  });

  it("counts the packs of the baseline arm as the runner does them", () => {
    let packs = 0;
    const pack: BaselineArm["pack"] = (id, input, options, seed) => {
      packs++;
      return packWith(id, input, options, seed);
    };
    const options = { repeats: 3, warmup: 1 };
    const result = runBench({ corpus: smoke, prediction: "none", strategies: ["rows"], ...options, env, baseline: { commit: "0000000", pack } });
    expect(packs).toBe(result.records.filter(isMeasured).length * (packsOfPair({ ...options, baseline: true }) - packsOfPair(options)));
  });
});

describe("corpusCells", () => {
  it("counts the pairs that a run measures, at the size of the records", () => {
    const cells = corpusCells(smoke, IDS, refusedPairs(run.records));
    const measured = run.records.filter(isMeasured);
    expect(cells.reduce((s, c) => s + c.cells, 0)).toBe(measured.length);
    for (const c of cells) expect(measured.filter((r) => r.strategy === c.job && r.nodes === c.size).length, `${c.job} at ${c.size}`).toBe(c.cells);
    // The corpus has pairs that an entry does not support, so the test can see a count of all the pairs
    expect(measured.length).toBeLessThan(run.records.length);
  });

  it("takes out a pair that a strategy refused, and keeps a pair that a budget stopped", () => {
    const first = run.records.find(isMeasured)!;
    const { measures: _m, ...head } = first;
    const skip = (skipped: string): BenchRecord => ({ ...head, skipped, measures: {}, hard: {}, ms: 0, deterministic: null }) as unknown as BenchRecord;
    const all = corpusCells(smoke, [first.strategy]).reduce((s, c) => s + c.cells, 0);
    const count = (reason: string): number => corpusCells(smoke, [first.strategy], refusedPairs([skip(reason)])).reduce((s, c) => s + c.cells, 0);
    expect(count("unsupported containerSize: refused")).toBe(all - 1);
    expect(count("refused: the input has a gap")).toBe(all - 1);
    expect(count("over budget")).toBe(all);
  });
});

describe("corpusRunCost", () => {
  it("gives the pairs times the packs times the time of one pack, on each CPU model", () => {
    const measured = run.records.filter(isMeasured).length;
    const { cost, pairs, allPairs } = corpusRunCost(smoke, IDS, [...timed(() => 60, "cpu-a"), ...timed(() => 120, "cpu-b")], { overhead: 1.5, jobMinutes: 2 });
    expect(pairs).toBe(measured);
    expect(allPairs).toBe(run.records.length);
    const want = (ms: number): number => (measured * 10 * ms * 1.5) / 60_000 + 2 * IDS.length;
    expect(cost.models.map((m) => m.model)).toEqual(["cpu-a", "cpu-b"]);
    expect(cost.low).toBeCloseTo(want(60), 9);
    expect(cost.high).toBeCloseTo(want(120), 9);
  });

  it("with the budget, holds a slow pair to its budget and stops a job after 2 overruns", () => {
    const slow = timed(() => 10 * PAIR_MS);
    const free = corpusRunCost(smoke, ["skyline"], slow).cost;
    const held = corpusRunCost(smoke, ["skyline"], slow, { budget: true }).cost;
    expect(free.models[0]!.jobs[0]!.stopsAt).toBeUndefined();
    expect(held.models[0]!.jobs[0]!.stopsAt).toBeDefined();
    expect(held.high!).toBeLessThan(free.high! / 100);
  });

  it("names an entry with no probe, and refuses records with no probe at all", () => {
    const one = timed(() => 1).filter((r) => r.strategy !== "rows");
    const result = corpusRunCost(smoke, IDS, one);
    expect(result.cost.models[0]!.missing).toEqual(["rows"]);
    expect(runCostMarkdown(result)).toContain("lower limit");
    expect(() => corpusRunCost(smoke, ["rows"], one)).toThrow(RangeError);
  });

  it("gives a time above 0 to a record that rounded to 0", () => {
    expect(probesOf(timed(() => 0)).every((p) => p.ms === SHORT_MS)).toBe(true);
  });

  it("writes the range and the sizes outside the probes", () => {
    const smallest = Math.min(...run.records.filter(isMeasured).map((r) => r.nodes));
    const text = runCostMarkdown(corpusRunCost(smoke, IDS, timed((r) => r.nodes + 1).filter((r) => r.nodes > smallest)));
    expect(text).toContain("| cpu-a |");
    expect(text).toContain("job minutes, over the CPU models");
    expect(text).toContain("extrapolated");
  });
});
