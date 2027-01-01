import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { configId } from "@mark1russell7/layout-contract";
import { packSpace } from "@mark1russell7/packing";
import { canonicalHash } from "@mark1russell7/rigor-generators";
import { cellsOf, FINALIST_MARKS, finalistsMain, finalistsText, itemsKey, joinCells, packFinalist, rankFinalists, replayInputs, SECOND_CORPUS, SECOND_INPUTS, seenInputs, TOP, type FinalistsRecord } from "./finalists.ts";
import { drawConfigs, HALVING_SCHEMA, screenInputs, type Cell, type Finalist, type HalvingPlan, type Screen, type ScreenInput } from "./halving.ts";

const cellOf = (loss: number, hash: string | null = String(loss)): Cell => ({ loss, end: hash === null ? "refused" : "measured", hash, ms: 1 });

/** This function gives a screen with made-up losses: the finalist `i` has the place `i + 1` and the loss `i / 100`. */
function screenOf(count: number): Pick<Screen, "plan" | "finalists"> {
  const plan = { corpus: "pack-classes-free-v1", seed: 1, schedule: { rungs: [4, 64], eta: 2, keep: 1 }, hash: "plan" } as unknown as HalvingPlan;
  const finalists = drawConfigs(packSpace, count, 1).map(({ id, family, config }, i): Finalist => ({ rank: i + 1, id, family, mean: i / 100, config }));
  return { plan, finalists };
}

describe("the finalists on a second corpus", () => {
  it("ranks the finalists by the loss on the second corpus, and keeps the place of the screen", () => {
    const screen = screenOf(12);
    // The order of the screen turns around: its last place has the lowest loss
    const record = rankFinalists(screen, { inputs: 6, cell: (f, input) => cellOf((12 - f.rank) / 20, `${f.id}|${input.id}`) });
    expect(record.finalists.map((f) => f.screen.rank)).toEqual([12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1]);
    expect(record.finalists.map((f) => f.rank)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
    expect(record).toMatchObject({ corpus: "pack-known-v1", inputs: 6, spearman: -1, topKept: TOP - 2, ends: { measured: 72, refused: 0 }, screen: { corpus: "pack-classes-free-v1", inputs: 64 } });
    expect(record.finalists[0]).not.toHaveProperty("behind");
    expect(record.finalists[1]!.behind).toEqual({ mean: 0.05, low: 0.05, high: 0.05 });
    expect(finalistsText(record, 1)).toContain("| 1 | `" + record.finalists[0]!.id + "` | " + record.finalists[0]!.family + " | 0.0000 |  | 12 | 0.1100 |");
  });

  it("counts the ends of each finalist, and puts a copy after the configs with their own outputs", () => {
    const screen = screenOf(3);
    const [a, b] = screen.finalists;
    const record = rankFinalists(screen, { inputs: 2, cell: (f, input) => (f === a || f === b ? cellOf(0.1, input.id) : cellOf(1, null)) });
    const first = [a!.id, b!.id].sort();
    expect(record.finalists.map((f) => f.id)).toEqual([first[0], screen.finalists[2]!.id, first[1]]);
    expect(record.finalists[2]!.sameAs).toBe(first[0]);
    expect(record.finalists[1]!.ends).toEqual({ refused: 2 });
  });

  it("refuses inputs that selected the finalists, also in another container", () => {
    const measured: string[] = [];
    const cell = (f: Finalist, input: ScreenInput): Cell => (measured.push(input.id), cellOf(f.mean));
    expect(() => rankFinalists(screenOf(2), { corpus: "pack-classes-free-v1", inputs: 64, cell })).toThrow("64 inputs of pack-classes-free-v1 have the items of an input that selected the finalists");
    expect(() => rankFinalists(screenOf(2), { corpus: "pack-classes-v1", inputs: 500, cell })).toThrow("Use another corpus.");
    expect(measured).toEqual([]);
    expect(seenInputs(screenInputs("pack-classes-free-v1", 64, 1), screenInputs(SECOND_CORPUS, SECOND_INPUTS, 1))).toEqual([]);
  });

  it("gives the same record from the cells of the shards, and refuses a lost cell", () => {
    const screen = screenOf(3);
    const cell = (f: Finalist, input: ScreenInput): Cell => cellOf(f.mean, `${f.id}|${input.id}`);
    const lines = screenInputs(SECOND_CORPUS, 4, 1).flatMap((input) => screen.finalists.map((f) => ({ id: f.id, input: input.id, ...cell(f, input) })));
    expect(rankFinalists(screen, { inputs: 4, cell: cellsOf(lines) })).toEqual(rankFinalists(screen, { inputs: 4, cell }));
    expect(() => rankFinalists(screen, { inputs: 4, cell: cellsOf(lines.slice(1)) })).toThrow("No shard has the config");
    expect(() => cellsOf([...lines, lines[0]!])).toThrow("The shards have 1 pairs two times");
  });

  it("joins only the shards of one measurement", () => {
    const of = { plan: "plan", commit: "abc1234", corpus: SECOND_CORPUS, inputs: 4 };
    const file = (shard: string, head: object = of): string => `${JSON.stringify({ ...head, shard })}\n${JSON.stringify({ id: "a", input: shard, ...cellOf(0) })}\n`;
    expect(joinCells([file("0/2"), file("1/2")], of).map((c) => c.input)).toEqual(["0/2", "1/2"]);
    // The files of an older measurement with 4 shards stay in the folder of a new one with 2 shards
    expect(() => joinCells([file("0/2"), file("1/2"), file("2/4"), file("3/4")], of)).toThrow("the measurement needs 0/2, 1/2");
    expect(() => joinCells([file("0/2")], of)).toThrow("the measurement needs 0/2, 1/2");
    expect(() => joinCells([file("0/2"), file("0/2")], of)).toThrow("the measurement needs 0/2, 1/2");
    expect(() => joinCells([], of)).toThrow("the measurement needs 0/1");
    for (const other of [{ plan: "other" }, { commit: "def5678" }, { corpus: "smoke-v1" }, { inputs: 8 }]) expect(() => joinCells([file("0/2", { ...of, ...other }), file("1/2")], of)).toThrow("is from another measurement");
  });

  it("draws item sets for an interval, because the corpus has the same items in more than one input", () => {
    const inputs = screenInputs(SECOND_CORPUS, SECOND_INPUTS, 1);
    const sizes = [...Map.groupBy(inputs, itemsKey).values()].map((g) => g.length);
    expect(sizes.reduce((a, b) => a + b, 0)).toBe(SECOND_INPUTS);
    expect(Math.min(...sizes)).toBeGreaterThanOrEqual(3);
    // One loss for each item set: the interval has the width of a sample of item sets, and not of the larger sample of inputs
    const screen = screenOf(2);
    const bad = new Set([...new Set(inputs.map(itemsKey))].filter((_, i) => i % 2 === 0));
    const record = rankFinalists(screen, { cell: (f, input) => cellOf(f === screen.finalists[0] ? 0 : bad.has(itemsKey(input)) ? 1 : 0, `${f.id}|${input.id}`) });
    const { mean: gap, low, high } = record.finalists[1]!.behind!;
    expect(record.itemSets).toBe(sizes.length);
    expect(high - low).toBeGreaterThan(1.5 * 2 * 1.96 * Math.sqrt((gap * (1 - gap)) / SECOND_INPUTS));
  });

  it("refuses more inputs than the corpus has", () => {
    expect(() => rankFinalists(screenOf(2), { corpus: "smoke-v1", inputs: 1000, cell: () => cellOf(0) })).toThrow("The corpus smoke-v1 has 13 inputs");
  });
});

describe("the kept record of the finalists", () => {
  const record = JSON.parse(readFileSync(new URL("./fixtures/screen-finalists.json", import.meta.url), "utf8")) as FinalistsRecord;

  it("has the 72 finalists of the screen in the order of the loss on inputs that did not select them", () => {
    expect(record).toMatchObject({ corpus: SECOND_CORPUS, inputs: SECOND_INPUTS, screen: { corpus: "pack-classes-free-v1", inputs: 64 }, ends: { broken: 0, error: 0 } });
    expect(record.finalists.map((f) => f.screen.rank).toSorted((a, b) => a - b)).toEqual(Array.from({ length: 72 }, (_, i) => i + 1));
    const own = record.finalists.filter((f) => f.sameAs === undefined);
    expect(own.map((f) => f.loss)).toEqual(own.map((f) => f.loss).toSorted((a, b) => a - b));
    for (const f of record.finalists) expect(configId(packSpace, f.config)).toBe(f.id);
  });

  it("has the outputs that this code gives: each finalist packs the small inputs of the first turn again", () => {
    const inputs = replayInputs(screenInputs(record.corpus, record.inputs, record.seed));
    expect(inputs).toHaveLength(16);
    const wrong = record.finalists.filter((f) => canonicalHash(inputs.map((input) => packFinalist({ ...f, mean: f.screen.loss }, input).hash)) !== f.outputs);
    expect(wrong.map((f) => `${f.family} ${f.id}`)).toEqual([]);
  }, 120_000);

  it("is the table of the document", () => {
    expect(readFileSync(new URL("../../../docs/BENCH.md", import.meta.url), "utf8")).toContain(finalistsText(record).trim());
  });
});

describe("the command line", () => {
  it("names a missing option and a file of another schema", () => {
    const dir = mkdtempSync(join(tmpdir(), "finalists-"));
    try {
      const file = join(dir, "screen.json");
      writeFileSync(file, JSON.stringify({ schema: "other/1" }));
      expect(() => finalistsMain(["--screen", file])).toThrow("--out <dir>");
      expect(() => finalistsMain(["--screen", file, "--out", dir])).toThrow("The screen has the schema other/1");
      expect(() => finalistsMain(["--kept", file])).toThrow("--write <document>");
    } finally {
      rmSync(dir, { recursive: true });
    }
  });

  it("measures two shards with the guard, and ranks them as one measurement", () => {
    const dir = mkdtempSync(join(tmpdir(), "finalists-"));
    try {
      const file = join(dir, "screen.json");
      const made = screenOf(3);
      writeFileSync(file, JSON.stringify({ schema: HALVING_SCHEMA, ...made }));
      const measure = (out: string, ...more: string[]): number => finalistsMain(["--screen", file, "--out", join(dir, out), "--inputs", "2", "--commit", "abc1234", ...more]);
      expect([measure("parts", "--shard", "0/2"), measure("parts", "--shard", "1/2"), measure("parts", "--cells", join(dir, "parts")), measure("whole")]).toEqual([0, 0, 0, 0]);
      expect(readFileSync(join(dir, "parts", "finalists.json"), "utf8")).toBe(readFileSync(join(dir, "whole", "finalists.json"), "utf8"));
      expect(() => finalistsMain(["--screen", file, "--out", join(dir, "parts"), "--inputs", "4", "--commit", "abc1234", "--cells", join(dir, "parts")])).toThrow("is from another measurement");
    } finally {
      rmSync(dir, { recursive: true });
    }
  }, 60_000);

  it("writes the table of a kept record between the marks of a document", () => {
    const dir = mkdtempSync(join(tmpdir(), "finalists-"));
    try {
      const record = rankFinalists(screenOf(3), { inputs: 2, run: "7", cell: (f) => cellOf(f.mean) });
      const [kept, doc] = [join(dir, "kept.json"), join(dir, "doc.md")];
      writeFileSync(kept, JSON.stringify(record));
      writeFileSync(doc, `a\n${FINALIST_MARKS.start}\nold\n${FINALIST_MARKS.end}\nb\n`);
      expect(finalistsMain(["--kept", kept, "--write", doc])).toBe(0);
      const text = readFileSync(doc, "utf8");
      expect(text).toContain("from the run 7.");
      expect(text).not.toContain("old");
    } finally {
      rmSync(dir, { recursive: true });
    }
  });
});
