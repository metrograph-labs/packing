import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { checkSelectTable, corpus, SELECT_TABLE, type SelectNode } from "@mark1russell7/packing";
import { describe, expect, it, vi } from "vitest";
import {
  changesetText,
  docsText,
  fixtureText,
  MIN_LEAF_INPUTS,
  replacePart,
  rowsOfSamples,
  samplesOfRows,
  sameTable,
  scoreTable,
  selectTrainMain,
  tableText,
  trainSelectTable,
  winsOfTable,
  winsText,
  type SampleRows,
  type SelectSample,
} from "./select-train.ts";
import { SELECT_LEAF_WINS, tableLeaves } from "./snapshot.ts";

const text = (file: string): string => readFileSync(new URL(file, import.meta.url), "utf8");

/** The training inputs of the committed table: the records of the runs that the changelog of the table names */
const rows = JSON.parse(text("./fixtures/select-train.json")) as SampleRows;
const samples = samplesOfRows(rows);

/** This function makes `n` made-up inputs with the same features. */
const made = (n: number, f: Partial<SelectSample>): SelectSample[] => Array.from({ length: n }, () => ({ count: 10, fixed: true, rect: true, spread: 0.1, win: false, ...f }));

describe("the training of the table of select", () => {
  it("gives the committed table and the committed wins on the committed training runs", () => {
    const table = trainSelectTable(samples);
    expect(table).toEqual(SELECT_TABLE);
    const wins = winsOfTable(samples, table);
    expect(tableLeaves(table).map(({ leaf }) => ({ leaf, ...wins.get(leaf) }))).toEqual(SELECT_LEAF_WINS);
  });

  it("writes each generated part exactly as it is in the repository", () => {
    const wins = winsOfTable(samples, SELECT_TABLE);
    for (const [file, name, body, comment] of [
      ["../src/select-table.ts", "table", tableText(SELECT_TABLE, wins), undefined],
      ["./snapshot.ts", "wins", winsText(SELECT_TABLE, wins), undefined],
      ["../../../docs/PACKER.md", "table", docsText(SELECT_TABLE, wins), ["<!-- ", " -->"]],
    ] as const) {
      expect(replacePart(text(file), name, body, comment), file).toBe(text(file));
    }
    expect(fixtureText(Object.fromEntries(Object.entries(rows).map(([c, list]) => [c, rowsOfSamples(samplesOfRows({ [c]: list }))])))).toBe(text("./fixtures/select-train.json"));
  });

  it("has more right picks than the table with a changed pick in any leaf", () => {
    const scored = samples.map((s) => ({ ...s, fills: [0, 0] as const }));
    const best = scoreTable(scored, SELECT_TABLE).right;
    const flip = (node: SelectNode, leaf: number): SelectNode => ("leaf" in node ? (node.leaf === leaf ? { leaf, pick: 1 - node.pick } : node) : { ...node, yes: flip(node.yes, leaf), no: flip(node.no, leaf) });
    for (const { leaf } of tableLeaves(SELECT_TABLE)) expect(scoreTable(scored, flip(SELECT_TABLE, leaf)).right).toBeLessThan(best);
  });

  it("gives another table when the wins change", () => {
    // The identical sizes now win with maxrects-bl, so the split at the spread 0.02 has no use.
    const table = trainSelectTable(samples.map((s) => (s.fixed && s.spread < 0.02 ? { ...s, win: true } : s)));
    expect(sameTable(table, SELECT_TABLE)).toBe(false);
    expect(() => checkSelectTable(table, 2)).not.toThrow();
  });

  it("keeps a branch whole when a split has too few inputs, and refuses a training with one container kind", () => {
    const free = made(20, { fixed: false });
    const few = trainSelectTable([...made(20, {}), ...made(MIN_LEAF_INPUTS - 1, { spread: 0.5, win: true }), ...free]);
    expect(few).toEqual({ feature: "fixed", yes: { leaf: 0, pick: 0 }, no: { leaf: 1, pick: 0 } });
    const enough = trainSelectTable([...made(20, {}), ...made(MIN_LEAF_INPUTS, { spread: 0.5, win: true }), ...free]);
    expect(enough).toEqual({ feature: "fixed", yes: { feature: "spread", below: 0.27, yes: { leaf: 0, pick: 0 }, no: { leaf: 1, pick: 1 } }, no: { leaf: 2, pick: 0 } });
    expect(() => trainSelectTable(free)).toThrow(RangeError);
  });

  it("scores the fill of the pick between rows and the better member", () => {
    const list = [{ ...made(1, {})[0]!, fills: [0.8, 0.5] as const }, { ...made(1, { win: true })[0]!, fills: [0.5, 0.9] as const }];
    const score = scoreTable(list, { leaf: 0, pick: 1 });
    expect(score).toMatchObject({ inputs: 2, right: 0.5 });
    expect(score.fill.pick).toBeCloseTo(0.7);
    expect(score.fill.rows).toBeCloseTo(0.65);
    expect(score.fill.best).toBeCloseTo(0.85);
  });

  it("asks for a MINOR version for a new table, and for a PATCH version for new counts", () => {
    expect(changesetText(true, ["1 (`a`)"])).toMatch(/^---\n"@mark1russell7\/packing": minor\n---\n/);
    expect(changesetText(false, ["1 (`a`)"])).toMatch(/": patch\n---\n[^]*stay the same/);
  });

  it("refuses a file with no generated part", () => {
    expect(() => replacePart("const x = 1;\n", "table", "")).toThrow(/no part "table"/);
  });
});

describe("the command of the training", () => {
  it("reads the run folders, tells the table and changes no file without --write", () => {
    const manifest = JSON.parse(text("./corpora/pack-free-v1.json")) as { specs: Parameters<typeof corpus>[1] };
    const screen = JSON.parse(text("./corpora/pack-screen-v1.json")) as { specs: Parameters<typeof corpus>[1] };
    const folder = mkdtempSync(join(tmpdir(), "select-train-"));
    const write = (name: string, list: Parameters<typeof corpus>[1]): string => {
      const dir = join(folder, name);
      mkdirSync(dir);
      const records = corpus(name, list).inputs.flatMap((f) =>
        ["rows", "maxrects-bl"].map((strategy) => ({ strategy, input: f.id, inputHash: f.hash, seed: 1, measures: { "pack.fill": strategy === "rows" ? 0.5 : 0.9 } })),
      );
      writeFileSync(join(dir, "records.jsonl"), records.map((r) => JSON.stringify(r)).join("\n"));
      writeFileSync(join(dir, "run.json"), JSON.stringify({ corpus: name, commit: "abc1234" }));
      writeFileSync(join(dir, "corpus.json"), JSON.stringify({ specs: list }));
      return `${dir}=1`;
    };
    const before = text("../src/select-table.ts");
    const log = vi.spyOn(console, "log").mockImplementation(() => undefined);
    try {
      selectTrainMain(["--train", write("pack-screen-v1", screen.specs.slice(0, 3)), "--train", write("pack-free-v1", manifest.specs.slice(0, 3))]);
      expect(log.mock.calls.flat().join("\n")).toContain("a new table");
    } finally {
      log.mockRestore();
    }
    expect(text("../src/select-table.ts")).toBe(before);
    expect(() => selectTrainMain([])).toThrow(/Start the training/);
    expect(() => selectTrainMain(["--train", "folder"])).toThrow(/<run folder>=<run id>/);
  });
});
