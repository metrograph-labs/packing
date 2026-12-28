// The path of a measured row from an entry of the benchmark to the results page: a small run, the snapshot of the run and the reader of the page.
// The weekly rerun walks the same path on a complete corpus.
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ENTRIES, FREE_FORM_ENTRIES } from "@mark1russell7/packing/bench/entries";
import { parseCorpus, recordLines, runBench, strategyIds, type BenchCorpus } from "@mark1russell7/packing/bench/run";
import { snapshotMain } from "@mark1russell7/packing/bench/snapshot";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { parseSnapshot, type CoverageSnapshot, type StrategySnapshot, type StrategySummary } from "./data.ts";
import { rankSections, trendChart, trendNote } from "./results-model.ts";

const CORPUS = "pack-classes-free-v1";
const read = (path: string): string => readFileSync(new URL(path, import.meta.url), "utf8");
const rerun = read("../../../.github/workflows/site-rerun.yml");

/** This function gives the value of a key in the job of the weekly rerun that packs a corpus. */
function weekly(corpus: string, key: string): string {
  const job = rerun.slice(rerun.indexOf(`      corpus: ${corpus}\n`)).split(/\n {2}[a-z]/)[0]!;
  return new RegExp(`^ +${key}: (.+)$`, "m").exec(job)![1]!;
}

/** The specs of a corpus of the benchmark. The claims of the complete corpus do not hold for a part of it, so they stay out. */
function specsOf(name: string): BenchCorpus["specs"] {
  return parseCorpus(read(`../../packing/bench/corpora/${name}.json`), name).specs;
}

/** The limit of a step that packs or fits, in ms. A runner in the CI is slower than a desktop, and the default limits are 5 and 10 seconds. */
const PACK_LIMIT = 120_000;

const dir = mkdtempSync(join(tmpdir(), "measured-rows-"));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

/** This function packs the specs with the entries, and writes the folder of the run as `bench/main.ts` does. */
function runFolder(name: string, corpus: string, specs: BenchCorpus["specs"], strategies: readonly string[]): string {
  const env = { node: process.version, os: "test", arch: process.arch, runner: "local", cpu: "test", cpus: 1 };
  const result = runBench({ corpus: { schema: "layout-corpus/1", corpus, specs }, prediction: "p-test", strategies, repeats: 1, warmup: 0, commit: "HEAD", env });
  const folder = join(dir, name);
  mkdirSync(folder);
  writeFileSync(join(folder, "records.jsonl"), recordLines(result.records));
  writeFileSync(join(folder, "run.json"), JSON.stringify(result.run));
  writeFileSync(join(folder, "corpus.json"), JSON.stringify(result.manifest));
  return folder;
}

/** This function writes the snapshot of the strategies of a run, and reads it as the results page does. */
async function pageRows(folder: string, run: number): Promise<StrategySnapshot> {
  const file = join(dir, `strategies-${run}.json`);
  await snapshotMain(["strategies", folder, "--run", String(run), "--release", "0.0.1", "--date", "2026-12-23", "--out", file]);
  return parseSnapshot(readFileSync(file, "utf8"), "strategies") as StrategySnapshot;
}

/** This function gives the rows that the results page draws, by their name. */
const shownRows = (snap: StrategySnapshot): Map<string, StrategySummary> => new Map(rankSections(snap, "pack.fill").flatMap((s) => s.strategies.map((row) => [row.strategy, row] as const)));

describe("the entries of masonry, treemap and columns", () => {
  const strategies = strategyIds(weekly(CORPUS, "strategies"));
  // `rows` is the baseline of the verdicts, and `exact-strip` takes only the short strips of the corpus
  const seven = strategies.filter((id) => id !== "rows" && id !== "exact-strip");
  // Every sixth spec with one seed: 20 inputs, and 17 of them have a free size
  const specs = specsOf(CORPUS)
    .filter((_, i) => i % 6 === 0)
    .map((s) => ({ ...s, seeds: s.seeds.slice(0, 1) }));
  let folder: string;
  let rows: StrategySnapshot;

  beforeAll(async () => {
    folder = runFolder("classes-free", CORPUS, specs, strategies);
    rows = await pageRows(folder, 51_309_773_060);
  }, PACK_LIMIT);

  it("are 7 entries of the weekly run", () => {
    expect(seven).toHaveLength(7);
    const strategyOf = new Map(ENTRIES.map((e) => [e.id, e.strategy]));
    expect(new Set(seven.map((id) => strategyOf.get(id)))).toEqual(new Set(["masonry", "treemap"]));
    expect(strategies).toContain("rows");
  });

  it("have a row with each free input measured, and the reason of each other input", () => {
    expect(rows.inputs).toBe(20);
    const shown = shownRows(rows);
    for (const id of seven) {
      expect(shown.get(id), id).toMatchObject({ records: 20, skipped: 3, hardBreaks: 0, reasons: [{ reason: "unsupported containerSize: freeHeight", count: 3 }] });
    }
  });

  it("get a line on the trend page from two runs, and only a dot from one run", async () => {
    const file = join(dir, "coverage.json");
    const head = JSON.parse(read("../data/coverage.json")) as CoverageSnapshot;
    writeFileSync(file, JSON.stringify({ ...head, trend: head.trend.filter((p) => p.corpus !== CORPUS) }));
    const point = async (run: number, date: string): Promise<CoverageSnapshot> => {
      await snapshotMain(["coverage-line", folder, "--run", String(run), "--release", "0.0.1", "--date", date, "--event", "schedule", "--out", file]);
      return parseSnapshot(readFileSync(file, "utf8"), "coverage") as CoverageSnapshot;
    };
    const linesOf = (snap: CoverageSnapshot): number[] => {
      const measures = [snap.trend.findLast((p) => p.corpus === CORPUS)!].flatMap((p) => Object.keys(p.shares));
      const chart = trendChart(snap.trend.filter((p) => p.corpus === CORPUS), measures, 100, 50, 10, head.latest.corpus);
      return chart.series.flatMap((s) => s.lines.map((l) => l.points.length));
    };
    const one = linesOf(await point(51_309_773_060, "2026-12-23"));
    const second = await point(51_309_773_061, "2026-12-30");
    const two = linesOf(second);
    expect(one.length).toBeGreaterThan(0);
    expect(new Set(one)).toEqual(new Set([1]));
    expect(new Set(two)).toEqual(new Set([2]));
    expect(trendNote(second.trend)).toMatch(new RegExp(`<code>${CORPUS}</code> on ${strategies.length} strategies [^:]*: 2026-12-23,.*2026-12-30`));
  }, PACK_LIMIT);
});

describe("the compositions of the free forms", () => {
  const CORPUS_FREE = "pack-free-v1";
  const baseOf = new Map(FREE_FORM_ENTRIES.map((e) => [e.id, e.base!]));
  // One input of each container shape that the corpus has, with the fewest boxes
  const byShape = new Map<string, BenchCorpus["specs"][number]>();
  for (const spec of specsOf(CORPUS_FREE)) {
    const shape = String(spec.params?.["containerShape"] ?? "rectangle");
    const smallest = byShape.get(shape);
    if (smallest === undefined || Number(spec.params?.["count"]) < Number(smallest.params?.["count"])) byShape.set(shape, { ...spec, seeds: spec.seeds.slice(0, 1) });
  }
  let rows: StrategySnapshot;

  beforeAll(async () => {
    const strategies = ["rows", ...new Set([...baseOf].flat())];
    rows = await pageRows(runFolder("free-forms", CORPUS_FREE, [...byShape.values()], strategies), 51_309_773_062);
  }, PACK_LIMIT);

  it("are in the weekly run", () => {
    const strategies = strategyIds(weekly(CORPUS_FREE, "strategies"));
    expect(strategies).toEqual(expect.arrayContaining([...baseOf.keys()]));
  });

  it("have one row each on the results page, with measures or with the reason of the refusal", () => {
    const shown = shownRows(rows);
    for (const id of baseOf.keys()) {
      const row = shown.get(id);
      expect(row, id).toBeDefined();
      expect(row, id).toMatchObject({ records: rows.inputs, hardBreaks: 0 });
      // Each input without an output has its reason
      expect((row!.reasons ?? []).reduce((sum, r) => sum + r.count, 0), id).toBe(row!.skipped);
      for (const r of row!.reasons ?? []) expect(r.reason, id).toMatch(/^(?:unsupported \w+: \w+|refused: .+)$/);
    }
  });

  it("have a name apart from their base, and each base has its own row", () => {
    const shown = shownRows(rows);
    for (const [id, base] of baseOf) {
      expect(id).toBe(`aspect-fit-${base}`);
      expect(shown.get(base), base).toBeDefined();
      expect(shown.get(base)).not.toBe(shown.get(id));
    }
    // A composition takes a free size that its base refuses
    const free = "aspect-fit-overlap-min-skyline-k8192";
    expect(shown.get(free)!.skipped).toBe(0);
    expect(shown.get(baseOf.get(free)!)!.skipped).toBe(rows.inputs);
  });
});
