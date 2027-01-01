// The gate records of this package (docs/BENCH.md, "The record of a gate run"). Each gate with a limit writes the result of
// each case as a record `gate-run/1` of rigor-bench. A reader outside the job then takes the rows from data, not from a job log.
//
// This module only maps the verdicts of the gates to the cases of a record. The schema, the outcome and the file are in rigor-bench.
// The folder is the variable `GATE_RECORD_DIR` of the shared action `gate-record`. Without it, a gate writes no record.

import { gateRecord, gateRunPlace, writeGateRecord, type GateRecordCase } from "@mark1russell7/rigor-bench";
import type { PageRow } from "./page-weight.ts";
import type { SizeRow } from "./size-gate.ts";
import type { SlopeVerdict } from "./skyline-gate.ts";
import type { GateResult } from "./time-gate.ts";

/** The variable with the folder of the records. The flip tests remove it from their children, so an injected fault writes no record. */
export const RECORD_DIR = "GATE_RECORD_DIR";

/** The case of the reasons that belong to no row, for example an export with no entry in the gate. */
export const ENTRIES_CASE = "the entries of the gate";

/** The words of a case of a record. `beyond` is a block, and `cannot decide` is a no read. */
const word = (holds: boolean): string => (holds ? "within" : "beyond");

/** The value of a case. A measure that a report does not have is not a number, and a record takes finite numbers only. */
const valueOf = (value: number | undefined): Pick<GateRecordCase, "value"> => (value !== undefined && Number.isFinite(value) ? { value } : {});

/**
 * This function gives the cases of a time gate: one for each measure with a limit, and one for each reason of a refused report.
 *
 * - The outcome of the record is the verdict of the gate: `pass`, a block for `fail`, and a no read for `cannot-decide`.
 * - A run above the noise cap decides nothing, so each measure is a no read. Its values stay in the record.
 */
export function timeGateCases(result: Pick<GateResult, "verdict" | "refused" | "lines">): GateRecordCase[] {
  const undecided = result.verdict === "cannot-decide";
  const lines = result.lines
    .filter((l) => l.max !== null)
    .map((l): GateRecordCase => ({ case: l.steady === true ? `${l.measure} (steady)` : l.measure, outcome: undecided ? "cannot decide" : word(l.pass), ...valueOf(l.value), limit: l.max!, unit: "ratio" }));
  return [...result.refused.map((reason): GateRecordCase => ({ case: `refused: ${reason}`, outcome: "beyond" })), ...lines];
}

/** One row of a gate on bytes. */
interface BytesRow {
  readonly name: string;
  readonly bytes: number;
  readonly budget: number;
  readonly outcome: "within" | "above" | "below";
}

/**
 * This function gives the cases of a gate on bytes. A row under its record fails the gate also, but it does not break the claim
 * "at most the limit". So it gets a second case with no limit. The reasons that belong to no row are one more case.
 */
function bytesCases(rows: readonly BytesRow[], reasons: readonly string[]): GateRecordCase[] {
  const cases = rows.flatMap((r): GateRecordCase[] => [
    { case: r.name, outcome: word(r.outcome !== "above"), value: r.bytes, limit: r.budget, unit: "bytes" },
    ...(r.outcome === "below" ? [{ case: `${r.name}: under its record`, outcome: "beyond" }] : []),
  ]);
  const named = rows.filter((r) => r.outcome !== "within").length;
  return reasons.length > named ? [...cases, { case: ENTRIES_CASE, outcome: "beyond" }] : cases;
}

/** This function gives the cases of the size gate: the gzip bytes of each published entry against its budget. */
export function sizeCases(result: { readonly rows: readonly SizeRow[]; readonly reasons: readonly string[] }): GateRecordCase[] {
  return bytesCases(result.rows.map((r) => ({ name: r.specifier, bytes: r.gzip, budget: r.budget, outcome: r.outcome })), result.reasons);
}

/** This function gives the cases of the page weight gate: the gzip bytes of each load of each page against its limit. */
export function pageCases(result: { readonly rows: readonly PageRow[]; readonly reasons: readonly string[] }): GateRecordCase[] {
  return bytesCases(result.rows.map((r) => ({ name: `${r.page} (${r.load})`, bytes: r.bytes, budget: r.budget, outcome: r.outcome })), result.reasons);
}

/** This function gives the cases of the gate on the slope: the median slope of each cell. A cell with no line to the largest scale has no value. */
export function slopeCases(verdicts: readonly SlopeVerdict[]): GateRecordCase[] {
  return verdicts.map(({ cell, slope, holds }) => ({
    case: `${cell.form}, ${cell.sizes}, ${cell.count} items`,
    outcome: word(holds),
    ...valueOf(slope),
    limit: cell.max,
    unit: "slope",
  }));
}

/**
 * This function writes the record of one run of a gate that decides its check, and gives the path of the file.
 * It gives `undefined` when the environment names no folder of the records.
 *
 * @param gate - The id of the gate. It does not change between runs, because a reader finds the newest run by it.
 * @param title - The name of the gate for a person.
 * @param cases - The cases of the run. A run with no case is a no read.
 * @param env - The variables of the job: the folder, the repository, the commit and the run.
 */
export function keepGateRecord(gate: string, title: string, cases: readonly GateRecordCase[], env: Readonly<Record<string, string | undefined>> = process.env): string | undefined {
  const dir = env[RECORD_DIR];
  if (dir === undefined || dir === "") return undefined;
  return writeGateRecord(gateRecord({ gate, title, enforced: true, at: new Date(), ...gateRunPlace(env), cases }), dir);
}
