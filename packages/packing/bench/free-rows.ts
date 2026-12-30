// The measured rows of the entries that take only a free size: masonry, treemap and columns (`docs/BENCH.md`).
// Each value is a geometry, not a time, so any computer can start this script. It is not a command of `bench/main.ts`.
//
//   node bench/free-rows.ts [--records <records.jsonl of a run>] [--write <docs/BENCH.md>]
//
// With no `--records`, the script packs each input one time. The exit code is 1 when an entry has no complete row.

import { readFileSync, writeFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { quantile } from "@mark1russell7/rigor-statistics";
import { MEASURE_SPECS, round3, type MeasureId } from "../src/index.ts";
import { CLASSES_FREE_CORPUS, CLASSES_FREE_FILE } from "./classes.ts";
import { isMeasured, parseCorpus, runBench, skipReason, type BenchRecord } from "./run.ts";
import { withTables } from "./scaling.ts";
import { parseRecords } from "./smoke-check.ts";
import { SNAPSHOT_MEASURES } from "./snapshot.ts";

/** The entries that take only `freeAspect` and `freeArea`. The weekly run packs each one on `pack-classes-free-v1`, and a test compares the two lists. */
export const FREE_ROW_ENTRIES: readonly string[] = Object.freeze([
  "columns-linear-partition",
  "masonry-lpt",
  "masonry-shortest",
  "treemap-pivot-split",
  "treemap-slice-dice",
  "treemap-squarified",
  "treemap-strip",
]);

/** The measures of the table: the measures of the results page, and the distance to the bound. */
export const FREE_ROW_MEASURES: readonly MeasureId[] = Object.freeze([...SNAPSHOT_MEASURES, "pack.gap" as const]);

/** The one refusal that a complete row can have: the short strips of the corpus are for `exact-strip`. */
export const STRIP_REFUSAL: string = skipReason("containerSize", "freeHeight");

/** The marks of the tables in the document. */
export const FREE_ROW_MARKS = { start: "<!-- free rows: start -->", end: "<!-- free rows: end -->" } as const;

/** The median and the worst value of one measure, and the count of the inputs that have a value. */
export interface FreeValue {
  readonly inputs: number;
  readonly median: number;
  readonly worst: number;
}

/** The row of one entry over the records of a run. */
export interface FreeRow {
  readonly entry: string;
  /** The records of the entry: one for each input of the run */
  readonly inputs: number;
  readonly measured: number;
  /** The count of the refused inputs of each reason */
  readonly refused: Readonly<Record<string, number>>;
  /** The sum of the hard rule breaks */
  readonly breaks: number;
  /** The median and the worst value of each measure. The direction of the measure tells which end is the worst. */
  readonly measures: Readonly<Partial<Record<MeasureId, FreeValue>>>;
}

/** This function gives the row of an entry over the records of a run. An entry with no record gives a row with 0 inputs. */
export function freeRow(entry: string, records: readonly BenchRecord[]): FreeRow {
  const own = records.filter((r) => r.strategy === entry);
  const measured = own.filter(isMeasured);
  const refused: Record<string, number> = {};
  for (const r of own) if (r.skipped !== undefined) refused[r.skipped] = (refused[r.skipped] ?? 0) + 1;
  const measures: Partial<Record<MeasureId, FreeValue>> = {};
  for (const id of FREE_ROW_MEASURES) {
    const values = measured.flatMap((r) => r.measures[id] ?? []);
    if (values.length === 0) continue;
    const worst = MEASURE_SPECS[id].direction === "higher" ? 0 : 1;
    measures[id] = { inputs: values.length, median: quantile(values, 0.5), worst: quantile(values, worst) };
  }
  return { entry, inputs: own.length, measured: measured.length, refused, breaks: measured.reduce((sum, r) => sum + Object.values(r.hard).reduce((a, b) => a + b, 0), 0), measures };
}

/**
 * This function gives one line for each fault of the rows. An entry with no row is a fault. An input with a free size and no measured value is a fault too.
 * `free` is the count of the inputs with a free size. A hard rule break and a measured input without one of the measures are faults too.
 */
export function freeRowFaults(rows: readonly FreeRow[], free: number, entries: readonly string[] = FREE_ROW_ENTRIES): string[] {
  return entries.flatMap((entry) => {
    const row = rows.find((r) => r.entry === entry);
    if (row === undefined || row.measured === 0) return [`${entry} has no measured row`];
    const others = Object.entries(row.refused).filter(([reason]) => reason !== STRIP_REFUSAL);
    return [
      ...(row.measured === free ? [] : [`${entry} has ${row.measured} measured inputs of ${free} with a free size`]),
      ...others.map(([reason, count]) => `${entry} refuses ${count} inputs: ${reason}`),
      ...FREE_ROW_MEASURES.filter((id) => row.measures[id]?.inputs !== row.measured).map((id) => `${entry} has ${id} on ${row.measures[id]?.inputs ?? 0} of ${row.measured} measured inputs`),
      ...(row.breaks === 0 ? [] : [`${entry} has ${row.breaks} hard rule breaks`]),
    ];
  });
}

/** This function gives the two tables of the document: the counts of each entry, and the median and the worst value of each measure. */
export function freeRowTables(rows: readonly FreeRow[]): string {
  const cell = (row: FreeRow, id: MeasureId): string => {
    const m = row.measures[id];
    return m === undefined ? "-" : `${round3(m.median)}, ${round3(m.worst)}`;
  };
  const reasons = (row: FreeRow): string => Object.entries(row.refused).map(([reason, count]) => `${count}: \`${reason}\``).join(", ") || "0";
  const lines = [
    "| Entry | Inputs | Measured | Refused | Hard rule breaks |",
    "|---|---:|---:|---|---:|",
    ...rows.map((r) => `| \`${r.entry}\` | ${r.inputs} | ${r.measured} | ${reasons(r)} | ${r.breaks} |`),
    "",
    "Each cell of the second table has the median, then the worst value.",
    "",
    `| Measure | Better | ${rows.map((r) => `\`${r.entry}\``).join(" | ")} |`,
    `|---|---|${rows.map(() => "---:|").join("")}`,
    ...FREE_ROW_MEASURES.map((id) => `| \`${id}\` | ${MEASURE_SPECS[id].direction} | ${rows.map((r) => cell(r, id)).join(" | ")} |`),
  ];
  return lines.join("\n");
}

/** This function packs the inputs of `pack-classes-free-v1` one time with the entries, and gives the records. The times of the records do not count. */
export function freeRecords(entries: readonly string[] = FREE_ROW_ENTRIES): readonly BenchRecord[] {
  const result = runBench({
    corpus: parseCorpus(readFileSync(CLASSES_FREE_FILE, "utf8"), CLASSES_FREE_CORPUS),
    prediction: "p-2026-11-06-k158-weekly-classes-free",
    strategies: entries,
    repeats: 1,
    warmup: 0,
    env: { node: process.version, os: process.platform, arch: process.arch, runner: "local", cpu: "not read", cpus: 1 },
  });
  if (result.run.errors.length > 0) throw new Error(`${result.run.errors[0]!.strategy} fails on ${result.run.errors[0]!.input}: ${result.run.errors[0]!.message}`);
  return result.records;
}

/** This function gives the count of the inputs with a free size in `pack-classes-free-v1`. The strips of `exact-strip` do not count. */
export function freeInputs(): number {
  return parseCorpus(readFileSync(CLASSES_FREE_FILE, "utf8"), CLASSES_FREE_CORPUS)
    .specs.filter((s) => s.params?.["containerSize"] !== "freeHeight")
    .reduce((sum, s) => sum + s.seeds.length, 0);
}

if (import.meta.main) {
  const { values } = parseArgs({ options: { records: { type: "string" }, write: { type: "string" } } });
  const records = values.records === undefined ? freeRecords() : parseRecords(readFileSync(values.records, "utf8"));
  const rows = FREE_ROW_ENTRIES.map((entry) => freeRow(entry, records));
  const tables = freeRowTables(rows);
  const faults = freeRowFaults(rows, freeInputs());
  process.stdout.write(`${tables}\n`);
  for (const fault of faults) process.stderr.write(`FAULT ${fault}\n`);
  if (faults.length > 0) process.exitCode = 1;
  else if (values.write !== undefined) writeFileSync(values.write, withTables(readFileSync(values.write, "utf8"), tables, FREE_ROW_MARKS));
}
