import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { predictionResult, predictionResultMain, servedResult, withResult, type ServedFile } from "./prediction-result.ts";
import { strategyFile, strategySnapshot, type SnapshotRecord } from "./snapshot.ts";
import { parseCorpus, parsePredictions, recordLines, runBench, type BenchPrediction, type MeasuredRecord, type PredictionResult } from "./run.ts";

const env = { node: process.version, os: "test", arch: process.arch, runner: "local", cpu: "test", cpus: 1 };
const specs = [{ generator: "rect-grid", version: 1, params: { count: 5 }, seeds: [1, 2] }];
const { run, records } = runBench({ corpus: { schema: "layout-corpus/1", corpus: "result-v1", specs }, prediction: "p-cover", strategies: ["rows", "shelf"], repeats: 1, warmup: 0, commit: "abc1234", env });
const cover: BenchPrediction = { id: "p-cover", strategy: "rows", set: "result-v1", measure: "pack.coverage", expected: 1, op: ">=" };
const at = { run: 7, date: "2026-12-30" };
const result: PredictionResult = { ...at, commit: "abc1234", measured: 1, records: 2, missed: 0, met: true };

const dir = mkdtempSync(join(tmpdir(), "prediction-result-"));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

describe("predictionResult", () => {
  it("gives the run, the measured value and the comparison", () => {
    expect(predictionResult(cover, records, run, at)).toEqual(result);
    expect(predictionResult({ ...cover, op: "<" }, records, run, at)).toMatchObject({ measured: 1, met: false });
  });

  it("refuses a run that cannot test the prediction", () => {
    expect(() => predictionResult({ ...cover, set: "other-v1" }, records, run, at)).toThrow("the run packed result-v1");
    expect(() => predictionResult({ ...cover, strategy: "push" }, records, run, at)).toThrow("has no value of pack.coverage");
    const { set: _, ...open } = cover;
    expect(() => predictionResult({ ...open, id: "p-other" }, records, run, at)).toThrow("names no corpus, and the run is for p-cover");
    expect(predictionResult(open, records, run, at)).toEqual(result);
    expect(() => predictionResult({ id: "p-cover" }, records, run, at)).toThrow("has no value of a measure");
  });

  it("counts the pairs with no value: a skipped record and an error", () => {
    const skipped = { ...records.find((r) => r.strategy === "rows")!, skipped: "over budget" } as (typeof records)[number];
    const errors = [{ strategy: "rows", input: "result-v1/x", message: "no" }, { strategy: "shelf", input: "result-v1/x", message: "no" }];
    const fill: BenchPrediction = { ...cover, measure: "pack.fill", expected: 0 };
    expect(predictionResult(fill, [...records, skipped], { ...run, errors }, at)).toMatchObject({ records: 2, missed: 2 });
  });

  it("counts a record without the measure as a pair with no value", () => {
    const [first, ...others] = records.filter((r) => r.strategy === "rows") as MeasuredRecord[];
    const { "pack.fill": _, ...measures } = first!.measures;
    expect(predictionResult({ ...cover, measure: "pack.fill", expected: 0 }, [{ ...first!, measures }, ...others], run, at)).toMatchObject({ records: 1, missed: 1 });
  });

  it("counts only the container shape of the prediction for the coverage", () => {
    const shapes = { circle: { measured: 3, inputs: 4, coverage: 0.75 }, rectangle: { measured: 0, inputs: 50, coverage: 0 } };
    const other = { ...run, coverage: { rows: { measured: 3, inputs: 54, coverage: 0.056, shapes } } };
    expect(predictionResult({ ...cover, cell: { containerShape: "circle" } }, records, other, at)).toMatchObject({ measured: 0.75, records: 3, missed: 1, met: false });
  });

  it.each([
    [{ ...at, run: 0 }, "The id of a run"],
    [{ ...at, run: Number.NaN }, "The id of a run"],
    [{ ...at, date: "30-12-2026" }, "The date of a run"],
    [{ ...at, date: "2026-13-30" }, "The date of a run"],
  ])("refuses the place %j", (place, text) => {
    expect(() => predictionResult(cover, records, run, place)).toThrow(text);
  });
});

describe("withResult", () => {
  const text = `{"id":"p-first", "expected": 1}\n${JSON.stringify(cover)}\n\n`;

  it("changes only the line of the prediction", () => {
    const next = withResult(text, "p-cover", () => result);
    expect(next.split("\n")).toEqual([text.split("\n")[0], JSON.stringify({ ...cover, result }), "", ""]);
    expect(withResult(next, "p-cover", () => result)).toBe(next);
  });

  it("does not replace the result of another run, except with `replace`", () => {
    const next = withResult(text, "p-cover", () => result);
    expect(() => withResult(next, "p-cover", () => ({ ...result, run: 8 }))).toThrow("has the result of the run 7");
    expect(parsePredictions(withResult(next, "p-cover", () => ({ ...result, run: 8 }), true))[1]!.result!.run).toBe(8);
  });

  it("refuses an unknown prediction", () => {
    expect(() => withResult(text, "p-none", () => result)).toThrow("no prediction p-none");
  });

  it("gives each line of one id its own result", () => {
    const two = `${JSON.stringify(cover)}\n${JSON.stringify({ ...cover, expected: 2 })}\n`;
    const next = parsePredictions(withResult(two, "p-cover", (p) => predictionResult(p, records, run, at)));
    expect(next.map((p) => p.result!.met)).toEqual([true, false]);
  });
});

describe("predictionResultMain", () => {
  it("reads the folder of a run, and writes the result into the file", () => {
    const file = join(dir, "predictions.jsonl");
    const other = { ...cover, id: "p-other", strategy: "shelf" };
    writeFileSync(file, `${JSON.stringify(cover)}\n${JSON.stringify(other)}\n`);
    writeFileSync(join(dir, "run.json"), JSON.stringify(run));
    writeFileSync(join(dir, "records.jsonl"), recordLines(records));
    const args = [dir, "--run", "7", "--date", "2026-12-30", "--predictions", file];
    expect(predictionResultMain(args)).toBe("p-cover on rows: pack.coverage is 1, and the expected value is >= 1: met (2 pairs with a value, 0 without)");
    predictionResultMain([...args, "--id", "p-other"]);
    expect(parsePredictions(readFileSync(file, "utf8")).map((p) => p.result)).toEqual([result, result]);
    expect(() => predictionResultMain([...args, "--id", "p-none"])).toThrow("no prediction p-none");
    expect(() => predictionResultMain([dir, "--run", "7"])).toThrow("--date YYYY-MM-DD");
  });
});

describe("servedResult", () => {
  const origin = { release: "0.1.0", commit: "abc1234", date: "2026-12-30", run: 7, source: "test" };
  const corpus = { corpus: "result-v1", specs: [{ generator: "rect-grid", version: 1, params: {}, seeds: [1, 2, 3, 4] }] };
  const served: ServedFile = { corpus: "result-v1", origin: [origin], strategies: [{ strategy: "rows", records: 4, skipped: 1 }, { strategy: "shelf", records: 2, skipped: 0 }] };

  it("counts a refused input and an input with no record as missed", () => {
    expect(servedResult(cover, served, corpus)).toEqual({ ...result, measured: 0.75, records: 3, missed: 1, met: false });
    expect(servedResult({ ...cover, strategy: "shelf", expected: 0.5 }, served, corpus)).toMatchObject({ measured: 0.5, records: 2, missed: 2, met: true });
  });

  describe("on the file that the site data writes", () => {
    // The masonry refuses these inputs, so one strategy has a value and one has only refusals
    const own = { corpus: "result-v1", specs };
    const ran = runBench({ corpus: { schema: "layout-corpus/1", ...own }, prediction: "p-cover", strategies: ["rows", "masonry-shortest"], repeats: 1, warmup: 0, commit: "abc1234", env });
    const fileOf = (from: readonly SnapshotRecord[]) => strategyFile(strategySnapshot(from, { corpus: "result-v1", origin: [origin], measures: ["pack.fill"], runs: 50, draws: 50 }));

    it.each(["rows", "masonry-shortest"])("gives the result of the folder of the run for %s", (strategy) => {
      const p = { ...cover, strategy };
      expect(servedResult(p, fileOf(ran.records as SnapshotRecord[]), own)).toEqual(predictionResult(p, ran.records, ran.run, at));
    });

    it("counts an input on which the baseline had an error", () => {
      const lost = (ran.records as SnapshotRecord[]).filter((r) => r.strategy !== "rows" || r.seed !== 2);
      const file = fileOf(lost);
      expect(file.inputs).toBe(1);
      expect(servedResult(cover, file, own)).toMatchObject({ measured: 0.5, records: 1, missed: 1, met: false });
    });
  });

  it("refuses a file that cannot test the prediction", () => {
    expect(() => servedResult({ ...cover, measure: "pack.fill" }, served, corpus)).toThrow("only pack.coverage");
    expect(() => servedResult({ ...cover, cell: { containerShape: "circle" } }, served, corpus)).toThrow("only pack.coverage");
    const { set: _, ...noSet } = cover;
    expect(() => servedResult(noSet, served, corpus)).toThrow("must name its corpus and its strategy");
    const { strategy: __, ...noStrategy } = cover;
    expect(() => servedResult(noStrategy, served, corpus)).toThrow("must name its corpus and its strategy");
    expect(() => servedResult({ ...cover, set: "other-v1" }, served, corpus)).toThrow("the run packed result-v1");
    expect(() => servedResult(cover, served, { ...corpus, corpus: "other-v1" })).toThrow("the corpus is other-v1");
    expect(() => servedResult(cover, served, { ...corpus, specs })).toThrow("has 4 records, and the corpus result-v1 has 2 inputs");
    expect(() => servedResult({ ...cover, strategy: "push" }, served, corpus)).toThrow("has no value of pack.coverage");
    expect(() => servedResult(cover, { ...served, origin: [origin, origin] }, corpus)).toThrow("does not come from one run");
    expect(() => servedResult(cover, { ...served, origin: [{ ...origin, run: null }] }, corpus)).toThrow("does not come from one run");
  });

  it("writes the result from the command, and needs the id", () => {
    const name = "smoke-v1";
    const smoke = parseCorpus(readFileSync(new URL(`corpora/${name}.json`, import.meta.url), "utf8"), name);
    const inputs = smoke.specs.reduce((sum, s) => sum + s.seeds.length, 0);
    const file = join(dir, "served-predictions.jsonl");
    const source = join(dir, `strategies-${name}.json`);
    writeFileSync(file, `${JSON.stringify({ ...cover, set: name })}\n`);
    writeFileSync(source, JSON.stringify({ corpus: name, origin: [origin], strategies: [{ strategy: "rows", records: inputs, skipped: 1 }] }));
    const args = ["--served", source, "--predictions", file];
    expect(() => predictionResultMain(args)).toThrow("--id <prediction>");
    expect(predictionResultMain([...args, "--id", "p-cover"])).toContain(`not met (${inputs - 1} pairs with a value, 1 without)`);
    expect(parsePredictions(readFileSync(file, "utf8"))[0]!.result).toMatchObject({ run: 7, records: inputs - 1, missed: 1, met: false });
  });
});

describe("the file of the predictions", () => {
  const predictions = parsePredictions(readFileSync(new URL("predictions.jsonl", import.meta.url), "utf8"));

  it("has the result of the compositions of the free forms and of the ranks", () => {
    for (const id of ["p-2026-12-22-free-forms", "p-2026-12-22-rank-forms"]) {
      expect(predictions.find((p) => p.id === id)?.result, id).toMatchObject({ measured: 1, records: 720, missed: 0, met: true });
    }
  });

  it("agrees with the document: a line on a prediction with a result names the run", () => {
    const lines = readFileSync(new URL("../../../docs/BENCH.md", import.meta.url), "utf8").split("\n");
    const ran = predictions.filter((p) => p.result !== undefined);
    expect(ran.length).toBeGreaterThan(0);
    for (const { id, result: r } of ran) for (const line of lines.filter((l) => l.startsWith("- The prediction ") && l.includes(`\`${id}\``))) expect(line, id).toContain(String(r!.run));
  });

  it("has a complete result on each line with a result", () => {
    const rows = parsePredictions(readFileSync(new URL("predictions.jsonl", import.meta.url), "utf8"));
    expect(rows.length).toBeGreaterThan(90);
    // The first row is the shape of the script, so the check has a line before the first run writes one
    for (const { id, result: r } of [{ id: "sample", result }, ...rows]) {
      if (r === undefined) continue;
      expect(r, id).toMatchObject({ run: expect.any(Number), date: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/), measured: expect.any(Number), records: expect.any(Number), missed: expect.any(Number), met: expect.any(Boolean) });
    }
  });
});
