// The gate of the data files: the Pages build reads each file through the reader of the page, after the data branch lands on the folder.
// A fault names the file and the field. The build also prints each field that holds a value while its state is `not read`,
// because a whole class of rows that falls to the safe state states nothing false and so fails no check.
// The read of the set, its faults and the lines of the log are the entry served-data of site-pages. That entry is for Node.js only.
// So the shapes of `data-shape.ts` stay here: the pages read a file in the browser with the same shapes.

import { parseResponseRecord } from "@mark1russell7/rigor-statistics";
import { readServedSet, servedSetLines, throwingReader, type DataReader, type FileFault, type ServedSet } from "@mark1russell7/site-pages/served-data";
import { regionsOf, type SolvedRule } from "./atlas-model.ts";
import { parseCorpusCover } from "./corpus-cover-model.ts";
import { gapCorpusOf, parseLawCover, parseParamResponse, parseSnapshot, parseSolvedRule, parseVariants, type CoverageSnapshot, type GapSnapshot, type StrategySnapshot } from "./data.ts";
import { DataFileError } from "./data-shape.ts";
import { onOldMeasure } from "./gap-definition.ts";
import { isBudgetReason, skipCounts, trendSegments } from "./kpi.ts";

/** The reader of a gap snapshot */
const readGaps = (t: string): GapSnapshot => parseSnapshot(t, "gaps");

/** The reader of each data file that the folder must hold. It is the reader that the page uses. A new gap snapshot needs no row (`readerOf`). */
export const DATA_READERS: Readonly<Record<string, (text: string) => unknown>> = {
  "corpus-cover.json": parseCorpusCover,
  "coverage.json": (t) => parseSnapshot(t, "coverage"),
  "distinct-variants.json": parseVariants,
  "gaps-pack-known-v1.json": readGaps,
  "gaps-pack-select-v2.json": readGaps,
  "law-cover.json": parseLawCover,
  "measured-entries.json": (t) => parseSnapshot(t, "measured"),
  "param-response.json": parseParamResponse,
  "paired-k67.json": (t) => parseSnapshot(t, "paired"),
  "releases.json": (t) => parseSnapshot(t, "releases"),
  "response-coverage.json": (t) => {
    const parsed = parseResponseRecord(JSON.parse(t));
    if (!parsed.ok) throw new DataFileError([{ field: "the record", reason: `does not read: ${JSON.stringify(parsed).slice(0, 300)}` }]);
    return parsed.record;
  },
  "select-table.json": (t) => parseSnapshot(t, "select"),
  "solved-rule.json": parseSolvedRule,
  "strategies-pack-classes-free-v1.json": (t) => parseSnapshot(t, "strategies"),
  "strategies-pack-free-v1.json": (t) => parseSnapshot(t, "strategies"),
  "strategies-pack-screen-v1.json": (t) => parseSnapshot(t, "strategies"),
  "strategies-pack-select-v1.json": (t) => parseSnapshot(t, "strategies"),
  "strategies-pack-select-v2.json": (t) => parseSnapshot(t, "strategies"),
};

/** The fields of one class in one file that hold a value while their state is `not read` */
export interface NotReadCount {
  readonly file: string;
  readonly what: string;
  readonly fields: number;
}

/** The result of the gate over a folder of data files: the read of the set, and the fields with no read */
export interface DataRead extends ServedSet {
  readonly notRead: readonly NotReadCount[];
}

/** This function gives the reader of a data file, or undefined for a file that no page reads. The pages read each gap snapshot of the folder. */
const readerOf = (file: string): ((text: string) => unknown) | undefined => DATA_READERS[file] ?? (gapCorpusOf(file) === undefined ? undefined : readGaps);

/** This function gives the readers of the gate for a folder. An error of a page reader gives each fault of its list. */
function gateReaders(names: Iterable<string>): Record<string, DataReader> {
  const readers: Record<string, DataReader> = {};
  for (const name of new Set([...Object.keys(DATA_READERS), ...names])) {
    const read = readerOf(name);
    if (read !== undefined) readers[name] = throwingReader(read);
  }
  return readers;
}

/** This function gives a fault for each row of a current measure that the atlas does not read. An old run of `pack.gap` has no such fault. */
function regionFaults(file: string, snap: GapSnapshot, rule: SolvedRule): FileFault[] {
  if (onOldMeasure(snap)) return [];
  const margin = rule.margins[snap.measure];
  if (margin === undefined) return [{ file: "solved-rule.json", field: `margins.${snap.measure}`, reason: `is missing, so ${file} does not read` }];
  const faults: FileFault[] = [];
  const cellsNotRead = new Set(regionsOf(snap, rule).filter((r) => r.state === "not-read").map((r) => r.cell));
  snap.strategies.forEach((s, i) =>
    s.cells.forEach((c, j) => {
      if (!cellsNotRead.has(c.cell) || c.n === 0) return;
      const limit = margin.cells[`${snap.corpus}/${c.cell}`]?.limit ?? margin.limit;
      if (c.atMargin?.limit !== limit) faults.push({ file, field: `strategies[${i}].cells[${j}].atMargin.limit`, reason: `is ${String(c.atMargin?.limit)}, and the rule has ${limit}` });
    }),
  );
  return faults;
}

/** This function counts the fields of a gap file with a value in a region that does not read. */
function notReadRegions(file: string, snap: GapSnapshot, rule: SolvedRule): NotReadCount[] {
  const regions = regionsOf(snap, rule).filter((r) => r.state === "not-read");
  const cells = new Set(regions.map((r) => r.cell));
  const fields = snap.strategies.flatMap((s) => s.cells).filter((c) => cells.has(c.cell) && c.n > 0).length;
  return fields === 0 ? [] : [{ file, what: `atlas cells with a median, in ${regions.length} regions`, fields }];
}

/** This function counts the skip reasons with a value and no word. A strategy with more skips than reasons adds one field. */
function notReadSkips(file: string, snap: StrategySnapshot): NotReadCount[] {
  const fields = snap.strategies.reduce((sum, s) => {
    const reasons = s.reasons ?? [];
    const listed = reasons.reduce((n, r) => n + r.count, 0);
    return sum + reasons.filter((r) => !isBudgetReason(r.reason) && (r.word === undefined || r.word === "not read")).length + (s.skipped > listed ? 1 : 0);
  }, 0);
  return fields === 0 ? [] : [{ file, what: `skip reasons with no word, over ${skipCounts(snap.strategies).notRead} records`, fields }];
}

/** This function counts the reasons of the coverage file with a value and no word. */
function notReadOthers(file: string, snap: CoverageSnapshot): NotReadCount[] {
  const reasons = (snap.latest.entries?.others ?? []).flatMap((e) => e.reasons).filter((r) => !isBudgetReason(r.because) && (r.word === undefined || r.word === "not read"));
  return reasons.length === 0 ? [] : [{ file, what: `reasons of entries with no word, over ${reasons.reduce((n, r) => n + r.records, 0)} records`, fields: reasons.length }];
}

/**
 * The entries that each strategy file must have, with the one refusal that a complete row can have.
 * The entries of masonry, treemap and columns take only a free size. The 100 strips of their corpus are for `exact-strip`.
 */
export const REQUIRED_ROWS: Readonly<Record<string, { readonly entries: readonly string[]; readonly refusal: string }>> = {
  "strategies-pack-classes-free-v1.json": {
    entries: ["columns-linear-partition", "masonry-lpt", "masonry-shortest", "treemap-pivot-split", "treemap-slice-dice", "treemap-squarified", "treemap-strip"],
    refusal: "unsupported containerSize: freeHeight",
  },
};

/**
 * This function gives a fault for each entry of `REQUIRED_ROWS` with no row or with a part of the inputs. Another refusal than the stated one is a fault too.
 * A pair that a time budget stopped is not a fault: its time is a result of the runner, and the row stays.
 */
function rowFaults(file: string, snap: StrategySnapshot): FileFault[] {
  const required = REQUIRED_ROWS[file];
  if (required === undefined) return [];
  return required.entries.flatMap((entry): FileFault[] => {
    const at = snap.strategies.findIndex((s) => s.strategy === entry);
    const row = snap.strategies[at];
    if (row === undefined) return [{ file, field: "strategies", reason: `has no row for the entry ${entry}` }];
    if (row.records === row.skipped) return [{ file, field: `strategies[${at}].skipped`, reason: `is ${row.skipped}, so the entry ${entry} has no measured input` }];
    const allowed = (row.reasons ?? []).filter((r) => r.reason === required.refusal || isBudgetReason(r.reason)).reduce((n, r) => n + r.count, 0);
    return [
      ...(row.records === snap.inputs ? [] : [{ file, field: `strategies[${at}].records`, reason: `is ${row.records} for the entry ${entry}, and the corpus has ${snap.inputs} inputs` }]),
      ...(row.skipped === allowed ? [] : [{ file, field: `strategies[${at}].skipped`, reason: `is ${row.skipped} for the entry ${entry}, and only ${allowed} of them have the reason "${required.refusal}" or a time budget` }]),
    ];
  });
}

/** The corpora that have a line of their own on the trend, by the file of the trend. */
export const REQUIRED_LINES: Readonly<Record<string, readonly string[]>> = { "coverage.json": ["pack-classes-free-v1"] };

/**
 * This function gives a fault for each corpus of `REQUIRED_LINES` with no line on the trend. A line has two points or more of one segment.
 * An old line stays on the chart when a new family set or a new list starts the next one. Thus such a change is not a fault.
 */
function lineFaults(file: string, snap: CoverageSnapshot): FileFault[] {
  const drawn = new Set(trendSegments(snap.trend).filter((s) => s.length > 1).map((s) => s[0]!.corpus));
  return (REQUIRED_LINES[file] ?? []).filter((corpus) => !drawn.has(corpus)).map((corpus) => ({ file, field: "trend", reason: `has no line of the corpus ${corpus}, which needs two points of one method, family set and list` }));
}

/** The corpora of each file that a run of `Site data` writes. The table of the selector needs four runs. A new gap snapshot has its corpus in its name. */
export const CORPORA_OF_FILE: Readonly<Record<string, readonly string[]>> = {
  "coverage.json": ["pack-classes-v1"],
  "gaps-pack-known-v1.json": ["pack-known-v1"],
  "gaps-pack-select-v2.json": ["pack-select-v2"],
  // Each corpus of the workflow can own a row of this file, and a run replaces only the row of its corpus. So a full replacement needs each corpus.
  "measured-entries.json": ["pack-free-v1", "pack-screen-v1", "pack-select-v1", "pack-select-v2", "pack-known-v1", "pack-classes-v1", "pack-classes-free-v1", "pack-change-v1"],
  "select-table.json": ["pack-screen-v1", "pack-free-v1", "pack-select-v1", "pack-select-v2"],
  "strategies-pack-classes-free-v1.json": ["pack-classes-free-v1"],
  "strategies-pack-free-v1.json": ["pack-free-v1"],
  "strategies-pack-screen-v1.json": ["pack-screen-v1"],
  "strategies-pack-select-v1.json": ["pack-select-v1"],
  "strategies-pack-select-v2.json": ["pack-select-v2"],
};

/**
 * This function gives the text that tells how to replace a file with a fault. A file that `Site data` writes gets the exact command.
 * A file with no such run lands from `main`, so a pull request replaces it. A file with no reader gets no text.
 */
export function replaceLine(file: string): string | undefined {
  const gapCorpus = gapCorpusOf(file);
  const corpora = CORPORA_OF_FILE[file] ?? (gapCorpus === undefined ? undefined : [gapCorpus]);
  if (corpora !== undefined) {
    const runs = corpora.map((corpus) => `${corpus}=<id of a finished bench run on main>`).join(" ");
    return `gh workflow run site-data.yml -R metrograph-labs/packing --ref main -f runs="${runs}"`;
  }
  return readerOf(file) === undefined ? undefined : "this file lands from main, so a pull request replaces it.";
}

/** This function reads a folder of data files: the text of each file by its name. */
export function readDataFiles(files: ReadonlyMap<string, string>): DataRead {
  const set = readServedSet(files, gateReaders(files.keys()));
  const faults: FileFault[] = [...set.faults];
  const faulty = new Set(faults.map((f) => f.file));
  const notRead: NotReadCount[] = [];
  const ruleText = files.get("solved-rule.json");
  const rule = ruleText === undefined || faulty.has("solved-rule.json") ? undefined : parseSolvedRule(ruleText);
  for (const [name, text] of files) {
    if (readerOf(name) === undefined || faulty.has(name) || name === "response-coverage.json") continue;
    const value = JSON.parse(text) as { kind?: string };
    if (value.kind === "gaps" && rule !== undefined) {
      faults.push(...regionFaults(name, value as GapSnapshot, rule));
      notRead.push(...notReadRegions(name, value as GapSnapshot, rule));
    }
    if (value.kind === "strategies") {
      const snap = parseSnapshot(text, "strategies");
      faults.push(...rowFaults(name, snap));
      notRead.push(...notReadSkips(name, snap));
    }
    if (value.kind === "coverage") {
      faults.push(...lineFaults(name, value as CoverageSnapshot));
      notRead.push(...notReadOthers(name, value as CoverageSnapshot));
    }
  }
  return { files: set.files, faults, notRead };
}

/** This function gives the lines of the build log: the lines of the served set, and the count of the fields with no read. */
export function gateLines(read: DataRead): string[] {
  const total = read.notRead.reduce((n, c) => n + c.fields, 0);
  return [
    ...servedSetLines(read, { replace: replaceLine }),
    `Fields with a value and the state not read: ${total}.`,
    ...read.notRead.map((c) => `  ${c.file}: ${c.fields} ${c.what}`),
  ];
}
