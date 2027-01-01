import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { random } from "@mark1russell7/rigor-generators";
import { describe, expect, it } from "vitest";
import type { PairedReport } from "./paired-time.ts";
import { ENTRIES } from "./entries.ts";
import { parseCorpus, recordLines, runBench } from "./run.ts";
import { countOf, fitScaling, growthExponents, keepLadder, keptText, MIN_RUNGS, missedArms, pairedMemoryRows, pairedTimeRows, parseKept, readingOf, recordMemoryRows, recordRows, reportsOf, reportsOfKept, scalingMarkdown, scalingReport, TABLES_END, TABLES_START, tablesOf, withTables, writeKept, type KeptLadder, type ScalingRow } from "./scaling.ts";

const LADDER = [10, 20, 40, 80, 160, 320, 640, 1280, 2560];
const RUNS = 400;

/** This function makes the made-up rows of one arm: 5 seeds on each rung, with a log noise of `sd` around `f(n)`. */
function rows(f: (n: number) => number, sd = 0.03, seed = "rows", ns: readonly number[] = LADDER): ScalingRow[] {
  const r = random(seed);
  return ns.flatMap((n) => Array.from({ length: 5 }, () => ({ arm: "a", n, value: f(n) * Math.exp(r.normal(0, sd)) })));
}

describe("countOf", () => {
  it("gives the box count of each rung of ladder.count", () => {
    expect(countOf("pack-worst-v1/ladder.count.r0/s1")).toBe(10);
    expect(countOf("pack-worst-v1/ladder.count.r8/s5")).toBe(2560);
  });

  it("leaves out the other inputs", () => {
    expect(countOf("pack-worst-v1/ladder.ratio.r2.n100/s1")).toBeUndefined();
    expect(countOf("pack-worst-v1/tall-row.r1.fixed.n100/s1")).toBeUndefined();
  });
});

describe("recordRows", () => {
  it("reads the measured records of the ladder", () => {
    const lines = [
      { strategy: "rows", input: "c/ladder.count.r1/s1", ms: 2 },
      { strategy: "push", input: "c/ladder.count.r1/s1", skipped: "unsupported" },
      { strategy: "rows", input: "c/ladder.ratio.r1.n100/s1", ms: 3 },
    ];
    expect(recordRows(`${lines.map((l) => JSON.stringify(l)).join("\n")}\n`)).toEqual([{ arm: "rows", n: 20, value: 2 }]);
  });
});

describe("recordMemoryRows", () => {
  it("reads the allocated bytes of the ladder, and no row of a record without them", () => {
    const lines = [
      { strategy: "rows", input: "c/ladder.count.r1/s1", ms: 2, allocBytes: 5000 },
      { strategy: "rows", input: "c/ladder.count.r2/s1", ms: 2 },
      { strategy: "rows", input: "c/ladder.ratio.r1.n100/s1", ms: 3, allocBytes: 7000 },
    ];
    expect(recordMemoryRows(`${lines.map((l) => JSON.stringify(l)).join("\n")}\n`)).toEqual([{ arm: "rows", n: 20, value: 5000 }]);
  });
});

describe("fitScaling", () => {
  it.each([
    [1, "n"],
    [1.5, "n^1.5"],
    [2, "n^2"],
    [3, "n^3"],
  ])("finds the known exponent %d", (exponent, growth) => {
    const fit = fitScaling("a", rows((n) => 0.01 * n ** exponent, 0.03, `known ${exponent}`), RUNS);
    expect(fit.exponent!.estimate).toBeCloseTo(exponent, 1);
    expect(fit.exponent!.low).toBeLessThanOrEqual(exponent);
    expect(fit.exponent!.high).toBeGreaterThanOrEqual(exponent);
    expect(fit.reading).toEqual({ verdict: "one", growths: [growth] });
  });

  it("gives the same report for the same rows", () => {
    const data = rows((n) => n);
    expect(fitScaling("a", data, RUNS)).toEqual(fitScaling("a", data, RUNS));
  });

  it("holds the true exponent in most intervals, with noise on the rungs", () => {
    let held = 0;
    const sets = 100;
    for (let s = 0; s < sets; s++) {
      const r = random(`coverage ${s}`);
      const data = LADDER.flatMap((n) => {
        const rung = r.normal(0, 0.1);
        return Array.from({ length: 5 }, () => ({ arm: "a", n, value: n ** 1.5 * Math.exp(rung + r.normal(0, 0.05)) }));
      });
      const { exponent } = fitScaling("a", data, 200);
      if (exponent!.low <= 1.5 && exponent!.high >= 1.5) held++;
    }
    expect(held / sets).toBeGreaterThanOrEqual(0.8);
  }, 60_000);

  it("drops a value that a log cannot take, and counts it", () => {
    const data = [...rows((n) => n), { arm: "a", n: 10, value: 0 }];
    const fit = fitScaling("a", data, RUNS);
    expect(fit.dropped).toBe(1);
    expect(fit.rows).toBe(45);
  });

  it("gives no exponent with too few rungs", () => {
    const fit = fitScaling("a", rows((n) => n, 0.03, "few", LADDER.slice(0, MIN_RUNGS - 1)), RUNS);
    expect(fit.exponent).toBeNull();
    expect(fit.reading).toEqual({ verdict: "too-few-rungs", growths: [] });
    expect(fit.nMax).toBe(80);
  });

  it("names no growth from a range of n that is too narrow", () => {
    const fit = fitScaling("a", rows((n) => n ** 2, 0.1, "narrow", [100, 110, 120, 130, 140, 150, 160]), RUNS);
    expect(fit.reading.verdict).toBe("several");
  });

  it("names no growth when the noise is large for the range", () => {
    const fit = fitScaling("a", rows((n) => n, 1.5, "noisy", LADDER.slice(2, 7)), RUNS);
    expect(fit.reading.verdict).not.toBe("one");
  });

  it("calls a sum of two growths curved, and reads the upper half", () => {
    const fit = fitScaling("a", rows((n) => 1000 * n + n ** 2, 0.02, "sum"), RUNS);
    expect(fit.reading.verdict).toBe("curved");
    expect(fit.reading.growths).toContain("n^1.5");
    expect(fit.curve!.low).toBeGreaterThan(0);
    expect(fit.low!).toBeLessThan(fit.high!.estimate);
  });

  it("reads a power law as one growth, even with a tiny noise", () => {
    const fit = fitScaling("a", rows((n) => n, 0.002, "tiny"), RUNS);
    expect(fit.reading).toEqual({ verdict: "one", growths: ["n"] });
  });

  it("separates n log n from n on the full ladder, and does not call it curved", () => {
    const fit = fitScaling("a", rows((n) => n * Math.log(n), 0.01, "sort"), RUNS);
    expect(fit.reading).toEqual({ verdict: "one", growths: ["n log n"] });
  });
});

describe("growthExponents and readingOf", () => {
  it("gives each growth its own exponent over the counts", () => {
    const at = new Map(growthExponents(LADDER).map((g) => [g.growth, g.exponent]));
    expect(at.get("1")).toBeCloseTo(0, 9);
    expect(at.get("n")).toBeCloseTo(1, 9);
    expect(at.get("n^2")).toBeCloseTo(2, 9);
    expect(at.get("n log n")).toBeGreaterThan(1.15);
    expect(at.get("n log n")).toBeLessThan(1.3);
  });

  it("reads an interval by the growths that it holds", () => {
    expect(readingOf({ low: 0.9, high: 1.1 }, LADDER)).toEqual({ verdict: "one", growths: ["n"] });
    expect(readingOf({ low: 0.9, high: 1.6 }, LADDER)).toEqual({ verdict: "several", growths: ["n", "n log n", "n^1.5"] });
    expect(readingOf({ low: 1.6, high: 1.7 }, LADDER)).toEqual({ verdict: "none", growths: [] });
  });
});

describe("the paired reports", () => {
  const id = (rung: number, seed: number): string => `pack-worst-v1/ladder.count.r${rung}/s${seed}`;
  const MB = 1_000_000;
  /** This function makes a report with one arm: rows of the inputs, each with its time and its peak in MB. */
  const report = (inputs: readonly (readonly [string, number, number])[]): PairedReport =>
    ({ inputs: inputs.map(([input, ms, peak]) => ({ id: input, ms: { a: [ms] }, median: { a: ms }, ratio: { a: 1 }, peakRss: { a: peak * MB } })) }) as unknown as PairedReport;

  it("reads the median times of the ladder", () => {
    const data = report([
      [id(0, 1), 1, 100],
      ["pack-worst-v1/tall-row.r1.fixed.n100/s1", 9, 100],
    ]);
    expect(pairedTimeRows(data)).toEqual([{ arm: "a", n: 10, value: 1 }]);
  });

  it("takes the excess over the smallest rung, and drops a rung inside its spread", () => {
    const data = report([
      [id(0, 1), 1, 108],
      [id(0, 2), 1, 110],
      [id(1, 1), 1, 110],
      [id(1, 2), 1, 111],
      [id(2, 1), 1, 112],
      [id(2, 2), 1, 114],
    ]);
    // The floor is 109 MB and its spread is 2 MB. Rung 1 has the median excess 1.5 MB, so only rung 2 stays.
    expect(pairedMemoryRows(data)).toEqual([
      { arm: "a", n: 40, value: 3 * MB },
      { arm: "a", n: 40, value: 5 * MB },
    ]);
  });

  it("gives no memory rows without peaks", () => {
    const data = { inputs: [{ id: id(0, 1), median: { a: 1 } }] } as unknown as PairedReport;
    expect(pairedMemoryRows(data)).toEqual([]);
  });
});

describe("the report", () => {
  it("has one fit for each arm, in order", () => {
    const data = [...rows((n) => n).map((r) => ({ ...r, arm: "b" })), ...rows((n) => n ** 2)];
    const report = scalingReport("123", "Time", data, RUNS);
    expect(report.fits.map((f) => f.arm)).toEqual(["a", "b"]);
    expect(report.run).toBe("123");
  });

  it("writes each kind of reading in its table", () => {
    const data = [
      ...rows((n) => n).map((r) => ({ ...r, arm: "one" })),
      ...rows((n) => 1000 * n + n ** 2, 0.02).map((r) => ({ ...r, arm: "curved" })),
      ...rows((n) => n, 0.03, "few", LADDER.slice(0, 2)).map((r) => ({ ...r, arm: "few" })),
      ...rows((n) => n ** 2, 0.1, "narrow", [100, 110, 120, 130, 140, 150, 160]).map((r) => ({ ...r, arm: "narrow" })),
      ...rows((n) => n ** 1.7, 0.002).map((r) => ({ ...r, arm: "between" })),
    ];
    const text = scalingMarkdown(scalingReport("123", "Time", data, RUNS));
    expect(text).toContain("### Time, run 123");
    expect(text).toMatch(/`one`.*\| `n` \|/);
    expect(text).toMatch(/`curved`.*curved, upper half:/);
    expect(text).toMatch(/`few`.*too few rungs/);
    expect(text).toMatch(/`narrow`.*cannot tell:/);
    expect(text).toMatch(/`between`.*between the growths/);
  });
});

describe("reportsOf", () => {
  it("needs a run and a source", () => {
    expect(() => reportsOf(["--records", "x"])).toThrow("--run");
    expect(() => reportsOf(["--run", "1"])).toThrow("--records");
  });

  it("reads each source from its file", () => {
    const dir = mkdtempSync(join(tmpdir(), "scaling-"));
    try {
      const records = join(dir, "records.jsonl");
      const paired = join(dir, "paired-time.json");
      writeFileSync(records, `${JSON.stringify({ strategy: "rows", input: "c/ladder.count.r1/s1", ms: 2 })}\n`);
      writeFileSync(paired, JSON.stringify({ inputs: [{ id: "c/ladder.count.r1/s1", median: { a: 1 }, peakRss: { a: 9 } }] }));
      expect(reportsOf(["--run", "1", "--records", records]).map((r) => r.measure)).toEqual(["Time in ms, in order"]);
      writeFileSync(records, `${JSON.stringify({ strategy: "rows", input: "c/ladder.count.r1/s1", ms: 2, allocBytes: 9 })}\n`);
      expect(reportsOf(["--run", "1", "--records", records]).map((r) => r.measure)).toEqual(["Time in ms, in order", "Bytes that one pass allocates"]);
      expect(reportsOf(["--run", "2", "--paired", paired]).map((r) => r.measure)).toEqual(["Time in ms, paired", "Peak memory over the smallest rung, in bytes"]);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe("missedArms", () => {
  it("names each entry with a pair that has no measured value, with its counts and reasons", () => {
    const lines = [
      { strategy: "rows", input: "c/ladder.count.r1/s1", ms: 2 },
      { strategy: "rows", input: "c/ladder.count.r2/s1", skipped: "over budget" },
      { strategy: "push", input: "c/ladder.count.r2/s1", skipped: "unsupported mode: offline" },
      { strategy: "push", input: "c/ladder.count.r1/s1", skipped: "over budget" },
      { strategy: "other", input: "c/tall-row.r1.fixed.n100/s1", ms: 3 },
    ];
    expect(missedArms(lines.map((l) => JSON.stringify(l)).join("\n"))).toEqual([
      { arm: "other", measured: 0, missed: 0, reasons: ["no pair on the ladder"] },
      { arm: "push", measured: 0, missed: 2, reasons: ["over budget", "unsupported mode: offline"] },
      { arm: "rows", measured: 1, missed: 1, reasons: ["over budget"] },
    ]);
  });
});

describe("the errors of a run", () => {
  it("name each entry with an error, because such a pair has no record", () => {
    const dir = mkdtempSync(join(tmpdir(), "scaling-errors-"));
    try {
      const records = join(dir, "records.jsonl");
      writeFileSync(records, `${JSON.stringify({ strategy: "rows", input: "c/ladder.count.r1/s1", ms: 2 })}\n`);
      const errors = ["rows", "push"].map((strategy) => ({ strategy, input: "c/ladder.count.r2/s1", message: "`x` is not a function\nat pack" }));
      writeFileSync(join(dir, "run.json"), JSON.stringify({ errors }));
      const [time] = reportsOf(["--run", "1", "--records", records]);
      const reasons = ["error: 'x' is not a function"];
      expect(time!.missed).toEqual([{ arm: "push", measured: 0, missed: 1, reasons }, { arm: "rows", measured: 1, missed: 1, reasons }]);
      expect(time!.errorsKnown).toBe(true);
      expect(scalingMarkdown(time!)).toContain("- `push`: `error: 'x' is not a function`");
      expect(scalingMarkdown(time!)).toContain("- `rows`, 1 of 2 pairs: `error: 'x' is not a function`");
      expect(scalingMarkdown(time!)).not.toContain("No `run.json`");
      rmSync(join(dir, "run.json"));
      expect(scalingMarkdown(reportsOf(["--run", "1", "--records", records])[0]!)).toContain("No `run.json` was beside the records");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe("withTables", () => {
  const doc = `before\n${TABLES_START}\nold\n${TABLES_END}\nafter\n`;

  it("replaces only the text between the marks, and a second write changes nothing", () => {
    const next = withTables(doc, "\n| a |\n");
    expect(next).toBe(`before\n${TABLES_START}\n\n| a |\n\n${TABLES_END}\nafter\n`);
    expect(withTables(next, "| a |")).toBe(next);
  });

  it.each(["no marks", TABLES_START, `${TABLES_END} ${TABLES_START}`, `${doc}${doc}`])("refuses the document %j", (text) => {
    expect(() => withTables(text, "x")).toThrow("The document needs one mark");
  });

  it("finds the marks in the document of the benchmark", () => {
    const bench = readFileSync(new URL("../../../docs/BENCH.md", import.meta.url), "utf8");
    expect(withTables(bench, "| new |")).toContain(`${TABLES_START}\n\n| new |`);
  });
});

describe("the kept values of the ladder", () => {
  /** This function makes the records of 2 entries on the ladder, and one entry with a skipped record. */
  function lines(heap: boolean): string {
    const r = random("kept");
    const records = ["b", "a"].flatMap((strategy, at) =>
      LADDER.flatMap((n, rung) => [1, 2, 3, 4, 5].map((s) => ({ strategy, input: `c/ladder.count.r${rung}/s${s}`, ms: n * Math.exp(r.normal(0, 0.1)), msRuns: [1, 2, 3, 4, 5], commit: "abc", env: { cpu: `cpu ${at}` }, ...(heap ? { allocBytes: n ** 2 + s } : {}) }))),
    );
    return [...records, { strategy: "push", input: "c/ladder.count.r1/s1", skipped: "unsupported" }, { strategy: "a", input: "c/tall-row.r1.fixed.n100/s1", ms: 9, commit: "other" }].map((l) => JSON.stringify(l)).join("\n");
  }

  it("give the same reports as the records of the run, also after the file", () => {
    const dir = mkdtempSync(join(tmpdir(), "scaling-kept-"));
    try {
      for (const heap of [true, false]) {
        const file = join(dir, "records.jsonl");
        writeFileSync(file, lines(heap));
        const kept = parseKept(keptText(keepLadder("7", lines(heap))));
        expect(reportsOfKept(kept)).toEqual(reportsOf(["--run", "7", "--records", file]));
        expect([kept.commits, kept.repeats, kept.cpus]).toEqual([["abc"], [5], { a: ["cpu 1"], b: ["cpu 0"] }]);
      }
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("give the table of the memory, or the line that the run has no memory", () => {
    const both = tablesOf(keepLadder("7", lines(true)));
    expect(both).toContain("#### Time in ms, in order, run 7");
    expect(both).toContain("#### Bytes that one pass allocates, run 7");
    expect(both).toContain("- `push`: `unsupported`");
    expect(both).not.toContain("no `allocBytes`");
    const time = tablesOf(keepLadder("7", lines(false)));
    expect(time).toContain("The run has no `allocBytes`");
    expect(time).not.toContain("Bytes that one pass allocates");
    expect(time).toContain("The CPU models of the 2 entries: 2. Compare the exponents");
    expect(time).not.toContain("more than one CPU model");
  });

  it("name an entry with records of two CPU models", () => {
    const kept = keepLadder("7", `${lines(false)}\n${JSON.stringify({ strategy: "a", input: "c/ladder.count.r1/s1", ms: 9, env: { cpu: "cpu 5" } })}`);
    expect(tablesOf(kept)).toContain("so their exponents are not reliable: `a`.");
  });

  it("stay when a run without the memory, or without an entry, comes after a full run", () => {
    const dir = mkdtempSync(join(tmpdir(), "scaling-kept-"));
    try {
      const file = join(dir, "kept.json");
      writeKept(file, keepLadder("1", lines(false)));
      writeKept(file, keepLadder("2", lines(true)));
      expect(() => writeKept(file, keepLadder("3", lines(false)))).toThrow("The run 3 has no memory");
      const some = lines(true).split("\n").filter((l) => !l.includes('"strategy":"b"')).join("\n");
      expect(() => writeKept(file, keepLadder("4", some))).toThrow("The run 4 does not have these entries of the kept run: b.");
      expect(parseKept(readFileSync(file, "utf8")).run).toBe("2");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("refuse a run without the ladder, and a file of another schema", () => {
    expect(() => keepLadder("7", JSON.stringify({ strategy: "a", input: "c/tall-row.r1.fixed.n100/s1", ms: 9 }))).toThrow("no time on the ladder");
    expect(() => parseKept("{}")).toThrow("The kept file has the schema undefined");
  });

  describe("in the repository", () => {
    const kept: KeptLadder = parseKept(readFileSync(new URL("fixtures/ladder-count.json", import.meta.url), "utf8"));

    it("have 9 rungs with 5 seeds for each entry, or name the pairs that are not there", () => {
      const missed = new Map(kept.missed.map((m) => [m.arm, m.missed]));
      for (const [id, rungs] of Object.entries(kept.ms)) {
        expect(LADDER, id).toEqual(expect.arrayContaining(Object.keys(rungs).map(Number)));
        const count = Object.values(rungs).reduce((sum, values) => sum + values.length, 0);
        expect(count + (missed.get(id) ?? 0), id).toBe(LADDER.length * 5);
      }
    });

    // The bug: a person edits a number of the table, or a new run changes the kept file and not the document
    it("give the tables of docs/BENCH.md", () => {
      const doc = readFileSync(new URL("../../../docs/BENCH.md", import.meta.url), "utf8");
      expect(withTables(doc, tablesOf(kept))).toBe(doc);
    }, 60_000);
  });
});

describe("a run on the ladder with the memory", () => {
  it("gives each entry a row in the time table and in the memory table, or its reason", () => {
    const corpus = parseCorpus(readFileSync(new URL("corpora/pack-worst-v1.json", import.meta.url), "utf8"), "pack-worst-v1");
    // The rungs with 10 to 160 boxes and one seed keep the test short. A run of the CI has 9 rungs with 5 seeds
    const specs = corpus.specs.filter((x) => x.params?.["axis"] === "count" && Number(x.params?.["rung"]) < MIN_RUNGS).map((x) => ({ ...x, seeds: x.seeds.slice(0, 1) }));
    const strategies = ["rows", "maxrects-bl", "skyline", "shelf", "push", "exact-strip"];
    expect(ENTRIES.map((e) => e.id)).toEqual(expect.arrayContaining(strategies));
    const env = { node: process.version, os: "test", arch: process.arch, runner: "local", cpu: "test", cpus: 1 };
    const { records } = runBench({ corpus: { schema: corpus.schema, corpus: corpus.corpus, specs }, prediction: "p-test", strategies, repeats: 1, warmup: 0, heap: true, env });
    const dir = mkdtempSync(join(tmpdir(), "scaling-run-"));
    try {
      const file = join(dir, "records.jsonl");
      writeFileSync(file, recordLines(records));
      const [time, memory] = reportsOf(["--run", "1", "--records", file]);
      const measured = [...new Set(records.filter((r) => r.skipped === undefined).map((r) => r.strategy))].toSorted();
      expect(measured).toEqual(expect.arrayContaining(["maxrects-bl", "rows", "shelf", "skyline"]));
      expect(time!.fits.map((f) => f.arm)).toEqual(measured);
      expect(memory!.fits.map((f) => f.arm)).toEqual(measured);
      expect([...measured, ...time!.missed!.filter((a) => a.measured === 0).map((a) => a.arm)].toSorted()).toEqual(strategies.toSorted());
      for (const fit of memory!.fits.filter((f) => f.rungs === MIN_RUNGS)) {
        expect(fit.exponent!.low, fit.arm).toBeLessThanOrEqual(fit.exponent!.estimate);
        expect(fit.exponent!.high, fit.arm).toBeGreaterThanOrEqual(fit.exponent!.estimate);
      }
      const text = scalingMarkdown(time!);
      for (const id of strategies) expect(text).toContain(`\`${id}\``);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }, 120_000);
});
