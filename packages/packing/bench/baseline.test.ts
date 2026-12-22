import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { packWith, type PackOutput } from "@mark1russell7/packing";
import { loadBaseline, type BaselineArm } from "./baseline.ts";
import { baselineOfJob, budgetCases, PAIR_MS, runBudgeted, runCases, SMALL_PAIR_MS } from "./budget.ts";
import { FILL_TRICK } from "./controls.ts";
import { isMeasured, mergeRuns, parseCorpus, runBench, summaryMarkdown, timeWithBaseline, type BenchEnv, type BenchOptions } from "./run.ts";

const ENV: BenchEnv = { node: "v0.0.0", os: "test", arch: "test", runner: "test", cpu: "test", cpus: 1 };
const root = join(import.meta.dirname, "..", "..", "..");
const dir = mkdtempSync(join(tmpdir(), "packing-baseline-test-"));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

const corpusFile = join(dir, "base-v1.json");
writeFileSync(corpusFile, JSON.stringify({ schema: "layout-corpus/1", corpus: "base-v1", specs: [{ generator: "rect-grid", version: 1, params: { count: 10 }, seeds: [1, 2] }] }));
const small = parseCorpus(readFileSync(corpusFile, "utf8"), "base-v1");

const same: BaselineArm = { commit: "1234567", pack: packWith };
const run = (more: Partial<BenchOptions>) => runBench({ corpus: small, prediction: "p-test", strategies: ["rows"], repeats: 2, warmup: 1, env: ENV, ...more });
const measured = (more: Partial<BenchOptions>) => run(more).records.filter(isMeasured);

describe("timeWithBaseline", () => {
  const output = { placements: [], overflow: [], size: { w: 0, h: 0 }, moved: [] } satisfies PackOutput;

  /** This function times two arms on a clock that a pass moves on. The computer gets slower by `drift` in each pass. */
  function timed(ownMs: number, baseMs: number, repeats: number, drift: number) {
    let t = 0;
    let load = 1;
    const order: string[] = [];
    const arm = (name: string, ms: number) => (): PackOutput => {
      order.push(name);
      t += ms * load;
      load *= drift;
      return output;
    };
    return { ...timeWithBaseline(arm("own", ownMs), arm("base", baseMs), repeats, () => t), order };
  }

  it("alternates the arms in ABBA order", () => {
    expect(timed(1, 1, 3, 1).order).toEqual(["own", "base", "base", "own", "own", "base"]);
  });

  it("gives the ratio of the time of this commit over the time of the baseline", () => {
    const { times, baseline } = timed(3, 2, 5, 1);
    expect(times.msRuns).toHaveLength(5);
    expect(baseline).toEqual({ ms: 2, msRuns: [2, 2, 2, 2, 2], ratio: 1.5 });
  });

  it("cancels a drift of the computer", () => {
    // Each pass is 10 % slower than the pass before it. The first pass of a run and its last pass differ by a factor above 5
    const { baseline } = timed(3, 2, 10, 1.1);
    expect(Math.abs(baseline.ratio / 1.5 - 1)).toBeLessThan(0.11);
  });

  it("gives the ratio 1 when the clock cannot see the baseline", () => {
    expect(timed(1, 0, 2, 1).baseline.ratio).toBe(1);
  });
});

describe("a run with a baseline", () => {
  it("gives the baseline to each measured record", () => {
    const { records, run: facts } = run({ baseline: same });
    expect(facts.baseline).toBe("1234567");
    const own = records.filter(isMeasured);
    expect(own).toHaveLength(2);
    for (const r of own) {
      expect(r.msRuns).toHaveLength(2);
      expect(r.baseline).toMatchObject({ commit: "1234567", sameOutput: true });
      expect(r.baseline!.msRuns).toHaveLength(2);
      expect(r.baseline!.ratio).toBeGreaterThan(0);
    }
  });

  it("changes no other field of a record except the times", () => {
    const keep = ({ ms: _ms, msRuns: _runs, baseline: _base, measures, ...rest }: ReturnType<typeof measured>[number]): object => ({ ...rest, measures: { ...measures, "pack.search.ms": 0 } });
    expect(measured({ baseline: same }).map(keep)).toEqual(measured({}).map(keep));
    expect(measured({}).some((r) => "baseline" in r)).toBe(false);
  });

  it("tells an output that is not the output of the baseline", () => {
    const other: BaselineArm = { commit: "1234567", pack: (_id, input, options, seed) => packWith("shelf", input, options, seed) };
    expect(measured({ baseline: other }).map((r) => r.baseline!.sameOutput)).toEqual([false, false]);
  });

  it("gives no baseline when the baseline does not know the strategy", () => {
    const old: BaselineArm = {
      commit: "1234567",
      pack: () => {
        throw new RangeError("unknown strategy");
      },
    };
    const { records, run: facts } = run({ baseline: old });
    expect(facts.errors).toEqual([]);
    expect(records.filter(isMeasured).map((r) => r.baseline)).toEqual([undefined, undefined]);
  });

  it("gives no baseline to a control", () => {
    expect(measured({ strategies: [FILL_TRICK], baseline: same }).map((r) => r.baseline)).toEqual([undefined, undefined]);
  });

  it("refuses interleave", () => {
    expect(() => run({ baseline: same, interleave: true })).toThrow("no interleave");
  });

  it("puts the baseline in the summary, and a run without it has no section", () => {
    const { records, run: facts } = run({ baseline: same });
    expect(summaryMarkdown(facts, records)).toMatch(/## Baseline[\s\S]*\| rows \| 2 \| 2 \| [\d.]+ \| [\d.]+ \|/);
    const plain = run({});
    expect(summaryMarkdown(plain.run, plain.records)).not.toContain("## Baseline");
  });

  it("refuses a merge of runs with two baselines", () => {
    expect(() => mergeRuns([run({ baseline: same }).run, run({}).run])).toThrow("one baseline");
  });
});

describe("a baseline with a budget", () => {
  it("gives each pair the budget of two arms", () => {
    const inputs = [{ id: "a", nodes: 10 }, { id: "b", nodes: 100 }];
    expect(budgetCases(["rows"], inputs, 2).map((c) => c.budgetMs)).toEqual([2 * SMALL_PAIR_MS, 2 * PAIR_MS]);
  });

  it("gives the folder of the baseline to each child, and the commit to the run", async () => {
    let folder: unknown;
    const result = await runBudgeted({
      corpusFile,
      corpusName: "base-v1",
      prediction: "p-test",
      strategies: ["rows"],
      repeats: 1,
      warmup: 0,
      env: ENV,
      pollMs: 1,
      baseline: { dir: "/base", commit: "1234567" },
      start: (jobFile, pairsFile) => {
        folder = baselineOfJob(jobFile);
        runCases(jobFile, pairsFile, same);
        return { stop: () => undefined, exited: Promise.resolve(0) };
      },
    });
    expect(folder).toEqual({ dir: "/base", commit: "1234567" });
    expect(result.run.baseline).toBe("1234567");
    expect(result.run.budget).toMatchObject({ smallPairMs: 2 * SMALL_PAIR_MS, pairMs: 2 * PAIR_MS });
    expect(result.records.filter(isMeasured).map((r) => r.baseline?.sameOutput)).toEqual([true, true]);
  });
});

describe("loadBaseline", () => {
  it("loads the packer and the commit of a checkout", async () => {
    const arm = await loadBaseline(root);
    expect(arm.commit).toMatch(/^[0-9a-f]{7}$/);
    const input = { items: [{ id: "a", w: 1, h: 1 }], container: { fixed: "none" as const } };
    expect(arm.pack("rows", input).placements).toEqual(packWith("rows", input).placements);
  });

  it("refuses a folder without a packer", async () => {
    await expect(loadBaseline(dir)).rejects.toThrow();
  });
});
