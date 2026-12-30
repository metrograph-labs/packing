// The measured rows of the entries that take only a free size, over the complete corpus. No test reads a time.
import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import { ENTRIES } from "./entries.ts";
import { FREE_ROW_ENTRIES, FREE_ROW_MARKS, freeInputs, freeRecords, freeRow, freeRowFaults, freeRowTables, STRIP_REFUSAL, type FreeRow } from "./free-rows.ts";
import { strategyIds, type BenchRecord } from "./run.ts";
import { withTables } from "./scaling.ts";

const read = (path: string): string => readFileSync(new URL(path, import.meta.url), "utf8");

/** The limit of the pack of the complete corpus, in ms. */
const PACK_LIMIT = 120_000;

describe("the rows of the entries that take only a free size", () => {
  let records: readonly BenchRecord[];
  let rows: FreeRow[];

  beforeAll(() => {
    records = freeRecords();
    rows = FREE_ROW_ENTRIES.map((entry) => freeRow(entry, records));
  }, PACK_LIMIT);

  it("are the 7 entries of masonry, treemap and columns in the weekly run", () => {
    const job = read("../../../.github/workflows/site-rerun.yml").split("      corpus: pack-classes-free-v1\n")[1]!;
    const weekly = strategyIds(/^ +strategies: (.+)$/m.exec(job)![1]!);
    expect(weekly.filter((id) => id !== "rows" && id !== "exact-strip")).toEqual([...FREE_ROW_ENTRIES]);
    expect(new Set(ENTRIES.filter((e) => FREE_ROW_ENTRIES.includes(e.id)).map((e) => e.strategy))).toEqual(new Set(["masonry", "treemap"]));
  });

  it("have a measured value on 500 of 500 inputs with a free size, and refuse only the 100 strips", () => {
    expect(freeInputs()).toBe(500);
    for (const row of rows) expect(row, row.entry).toMatchObject({ inputs: 600, measured: 500, refused: { [STRIP_REFUSAL]: 100 }, breaks: 0 });
    expect(freeRowFaults(rows, 500)).toEqual([]);
  });

  it("give a fault for a row that is not there, for an input with no value, and for another refusal", () => {
    expect(freeRowFaults(rows.slice(1), 500)).toEqual(["columns-linear-partition has no measured row"]);
    expect(freeRowFaults([freeRow("columns-linear-partition", []), ...rows.slice(1)], 500)).toEqual(["columns-linear-partition has no measured row"]);
    const at = records.findIndex((r) => r.strategy === "masonry-lpt" && r.skipped === undefined);
    const without = records.filter((_, i) => i !== at);
    expect(freeRowFaults([...rows.filter((r) => r.entry !== "masonry-lpt"), freeRow("masonry-lpt", without)], 500)).toEqual(["masonry-lpt has 499 measured inputs of 500 with a free size"]);
    const strip = records.find((r) => r.strategy === "masonry-lpt" && r.skipped !== undefined)!;
    const refused = freeRow("masonry-lpt", [...without, { ...strip, skipped: "refused: a new limit" } as BenchRecord]);
    expect(freeRowFaults([...rows.filter((r) => r.entry !== "masonry-lpt"), refused], 500)).toEqual([
      "masonry-lpt has 499 measured inputs of 500 with a free size",
      "masonry-lpt refuses 1 inputs: refused: a new limit",
    ]);
    expect(freeRowFaults([{ ...rows[0]!, breaks: 2 }, ...rows.slice(1)], 500)).toEqual(["columns-linear-partition has 2 hard rule breaks"]);
  });

  it("have the worst value at the end that the direction of the measure tells", () => {
    const own = records.filter((r) => r.strategy === "masonry-shortest" && r.skipped === undefined);
    const values = (id: string): number[] => own.map((r) => r.measures[id]!);
    const row = rows.find((r) => r.entry === "masonry-shortest")!;
    expect(row.measures["pack.fill"]!.worst).toBe(Math.min(...values("pack.fill")));
    expect(row.measures["pack.aspectError"]!.worst).toBe(Math.max(...values("pack.aspectError")));
  });

  it("are the tables of the document", () => {
    const doc = read("../../../docs/BENCH.md");
    // On a fault: node bench/free-rows.ts --write ../../docs/BENCH.md
    expect(withTables(doc, freeRowTables(rows), FREE_ROW_MARKS)).toBe(doc);
  });
});
