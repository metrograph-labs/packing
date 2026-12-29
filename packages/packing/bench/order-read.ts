// The read of the order effect on the kept records of a time gate (docs/BENCH.md, "The order effect of the kept runs").
// It reads the reports of finished CI runs. It has no timing loop, so it is safe on a local computer.
//
//   node bench/order-read.ts --gate <gate record> --runs <folder> --keep <file.json>      the rows of the runs
//   node bench/order-read.ts --write <file.md>                                            the table, from the kept files
//
// The folder has one folder for each run, with the id of the run as its name. Each one has the `paired-time.json` and the `run.json` of its artifact.

import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { orderSize } from "@mark1russell7/rigor-bench";
import { bootstrapMedian, mean, median, signTest, type Interval } from "@mark1russell7/rigor-statistics";
import { PAIRED_SCHEMA, type PairedReport } from "./paired-time.ts";
import { optionOf } from "./sample-space.ts";
import { withTables } from "./scaling.ts";
import { aaNoise, checkTimeGate, gateRecords, gateValue, parseTimeGate, roundTo, type TimeGate } from "./time-gate.ts";

/** The schema of a kept file. */
export const ORDER_READ_SCHEMA = "packing-order-read/1";

/** The gates with a kept file `gates/<gate>.order.json`. */
export const ORDER_READ_GATES = ["k130-time", "k66-time"] as const;

/** The order read of one kept run of a gate, on its first check. */
export interface OrderRow {
  run: string;
  cpu: string;
  /** The records with the base first. With `members`, one of the members starts before the arm. */
  baseFirst: number;
  armFirst: number;
  /** The order effect of `orderSize`: the log ratio with the arm first, less the log ratio with the base first */
  effect: number;
  /** The value that the gate reads: the median of the rounds of each input */
  value: number;
  /** The median over the inputs of the mean of all rounds of an input, on a log scale */
  plain: number;
  /** The same mean, but the two orders of an input have the same weight. Thus no arm has the better place. */
  balanced: number;
  /** The A/A noise of the run */
  noise: number;
}

/** A kept file: the rows of the runs of one gate, in the order of their ids. */
export interface OrderRead {
  schema: typeof ORDER_READ_SCHEMA;
  gate: string;
  /** The order of the arms in these runs: `mirrored` is `armOrder` of rigor-bench, and `rotated` is the order of schema 2 */
  order: "mirrored" | "rotated";
  rows: OrderRow[];
}

/**
 * This function gives a report of schema 2 the orders of its rounds, so that a pair reader can read it.
 *
 * Mode `fresh` of schema 2 turned the arms by the round, with no reverse and no turn by the input. Thus with 3 arms, one arm
 * of a pair starts first in 2 of 3 rounds. The formula is `armOrder` of `bench/paired-time.ts` before the commit `4569e8c`.
 */
export function withRotatedOrders(report: Omit<PairedReport, "schema"> & { schema: string }): PairedReport {
  const { arms, base, mode, schema } = report;
  if (schema !== "paired-time/2" || mode !== "fresh") throw new RangeError(`The rotation is the order of paired-time/2 in mode fresh, not of ${schema} in mode ${mode}.`);
  const turned = (round: number): string[] => arms.map((_, at) => arms[(at + round) % arms.length]!);
  return { ...report, schema: PAIRED_SCHEMA, inputs: report.inputs.map((input) => ({ ...input, orders: input.ms[base]!.map((_, round) => turned(round)) })) };
}

/** This function gives the reasons why a gate refuses a report. The corpus and the filter come from the ids of the inputs. The caller gives the warm-up. */
function refusals(gate: TimeGate, report: PairedReport, warmup: number | undefined): string[] {
  const other = report.inputs.filter((i) => !i.id.startsWith(`${gate.corpus}/`) || (gate.only !== undefined && !i.id.includes(gate.only)));
  return [...checkTimeGate(gate, report, gate.corpus, gate.only, warmup).refused, ...(other.length === 0 ? [] : [`${other.length} inputs are not inputs of the gate, for example ${other[0]!.id}`])];
}

/**
 * This function gives the order read of one report on the first check of a gate. A report that the gate refuses, and a run
 * with one order only, give a `RangeError`. The `warmup` comes from the `run.json` of the run, because a report does not state it.
 */
export function orderRow(run: string, gate: TimeGate, report: PairedReport, warmup?: number): OrderRow {
  const refused = refusals(gate, report, warmup);
  if (refused.length > 0) throw new RangeError(`The gate ${gate.id} refuses the run ${run}: ${refused.join(", ")}.`);
  const { measure, steady } = gate.checks[0]!;
  // Without `steady` on the check, the gate reads all inputs, and not only the steady ones
  const options = { ...(gate.members === undefined ? {} : { members: gate.members }), ...(steady === true && gate.steady !== undefined ? { steady: gate.steady } : {}) };
  const records = gateRecords(report, gate.arm, measure, options);
  const { aFirst, bFirst, effect } = orderSize(records);
  const logs = new Map<string, { a: number[]; b: number[] }>();
  for (const r of records) {
    const own = logs.get(r.case) ?? { a: [], b: [] };
    own[r.first].push(Math.log(r.b / r.a));
    logs.set(r.case, own);
  }
  // Only an input with both orders gives a mean of each order
  const both = [...logs.values()].filter((c) => c.a.length > 0 && c.b.length > 0);
  const noise = aaNoise(report, gate.noise.level)?.noise;
  if (effect === null || noise === undefined) throw new RangeError(`The run ${run} has no input with both orders, or no A/A arm.`);
  return {
    run,
    cpu: report.env.cpu,
    baseFirst: aFirst,
    armFirst: bFirst,
    effect: roundTo(effect),
    value: roundTo(gateValue(report, gate.arm, measure, options)),
    plain: roundTo(Math.exp(median(both.map((c) => mean([...c.a, ...c.b]))))),
    balanced: roundTo(Math.exp(median(both.map((c) => (mean(c.a) + mean(c.b)) / 2)))),
    noise: roundTo(noise),
  };
}

/**
 * This function reads the runs of a folder for a gate. Each run has a folder with its `paired-time.json`.
 * A folder with no run, a run without its report and runs of two orders give an `Error`. Thus a kept file has all the runs of the folder.
 */
export function readRuns(gate: TimeGate, dir: string): OrderRead {
  const runs = readdirSync(dir).toSorted();
  if (runs.length === 0) throw new Error(`The folder ${dir} has no run.`);
  const absent = runs.filter((run) => !existsSync(join(dir, run, "paired-time.json")));
  if (absent.length > 0) throw new Error(`These runs have no paired-time.json: ${absent.join(", ")}. Take their folders away.`);
  const reports = runs.map((run) => ({ run, report: JSON.parse(readFileSync(join(dir, run, "paired-time.json"), "utf8")) as PairedReport }));
  const old = reports.filter(({ report }) => (report.schema as string) === "paired-time/2");
  if (old.length > 0 && old.length < reports.length) throw new Error(`These runs have the old order, and the others do not: ${old.map((o) => o.run).join(", ")}. Read each order alone.`);
  return { schema: ORDER_READ_SCHEMA, gate: gate.id, order: old.length > 0 ? "rotated" : "mirrored", rows: reports.map(({ run, report }) => orderRow(run, gate, old.length > 0 ? withRotatedOrders(report) : report, warmupOf(join(dir, run)))) };
}

/** This function gives the warm-up of the `run.json` in a folder, and `undefined` for a folder without that file. */
function warmupOf(dir: string): number | undefined {
  const file = join(dir, "run.json");
  return existsSync(file) ? (JSON.parse(readFileSync(file, "utf8")) as { warmup?: number }).warmup : undefined;
}

/** The summary of the rows of a gate. */
export interface OrderSummary {
  runs: number;
  /** The median order effect over the runs, with its bootstrap interval */
  effect: Interval;
  /** The count of the runs with an effect above 0 and below 0, and the two-sided p of the sign test */
  above: number;
  below: number;
  p: number;
  /** The largest change of a value on a log scale, when the two orders get the same weight */
  shift: number;
  /** The runs on the other side of the limit when the two orders get the same weight */
  moved: string[];
}

/** This function gives the summary of the rows under the limit of the first check. A run above the noise cap decides nothing, so it cannot move a verdict. */
export function orderSummary(rows: readonly OrderRow[], gate: TimeGate): OrderSummary {
  const effects = rows.map((r) => r.effect);
  const above = effects.filter((e) => e > 0).length;
  const below = effects.filter((e) => e < 0).length;
  const { max } = gate.checks[0]!;
  return {
    runs: rows.length,
    effect: bootstrapMedian(effects, { seed: gate.id }),
    above,
    below,
    p: signTest(above, below, 2),
    shift: Math.max(...rows.map((r) => Math.abs(Math.log(r.balanced / r.plain)))),
    moved: rows.filter((r) => r.noise <= gate.noise.cap && r.value * (r.balanced / r.plain) <= max !== r.value <= max).map((r) => r.run),
  };
}

/** This function reads a kept file and its gate record from the folder `gates`. */
export function readKept(gate: string, dir = join(import.meta.dirname, "gates")): { gate: TimeGate; read: OrderRead } {
  const record = parseTimeGate(readFileSync(join(dir, `${gate}.json`), "utf8"));
  const read = JSON.parse(readFileSync(join(dir, `${gate}.order.json`), "utf8")) as OrderRead;
  if (read.schema !== ORDER_READ_SCHEMA || read.gate !== gate) throw new Error(`The kept file of ${gate} is not an order read of this gate.`);
  return { gate: record, read };
}

/** This function gives the table of the kept files, with one row for each gate. */
export function orderTable(kept: readonly { gate: TimeGate; read: OrderRead }[]): string {
  const rows = kept.map(({ gate, read }) => {
    const s = orderSummary(read.rows, gate);
    const first = read.rows.reduce((sum, r) => sum + r.baseFirst, 0);
    const second = read.rows.reduce((sum, r) => sum + r.armFirst, 0);
    const effect = `${s.effect.estimate.toFixed(4)} (${s.effect.low.toFixed(4)} to ${s.effect.high.toFixed(4)})`;
    return `| \`${gate.id}\` | ${read.order} | ${s.runs} | ${first} and ${second} | ${effect} | ${s.above} and ${s.below} | ${s.p.toFixed(3)} | ${s.shift.toFixed(4)} | ${s.moved.length} |`;
  });
  return [
    "| Gate | Order of the arms | Runs | Records with the base first and with the arm first | Order effect, 95 % interval | Runs above and below 0 | p | Largest shift | Verdicts that change |",
    "|---|---|---|---|---|---|---|---|---|",
    ...rows,
  ].join("\n");
}

/** The marks around the table in the document. */
export const ORDER_MARKS = { start: "<!-- order effect: start -->", end: "<!-- order effect: end -->" } as const;

if (process.argv[1]?.endsWith("order-read.ts") === true) {
  const argv = process.argv.slice(2);
  const [record, runs, keep, doc] = ["--gate", "--runs", "--keep", "--write"].map((name) => optionOf(argv, name));
  if (record !== undefined && runs !== undefined && keep !== undefined) {
    const read = readRuns(parseTimeGate(readFileSync(record, "utf8")), runs);
    writeFileSync(keep, `{\n"schema": ${JSON.stringify(read.schema)},\n"gate": ${JSON.stringify(read.gate)},\n"order": ${JSON.stringify(read.order)},\n"rows": [\n${read.rows.map((r) => JSON.stringify(r)).join(",\n")}\n]\n}\n`);
  } else if (doc !== undefined) {
    writeFileSync(doc, withTables(readFileSync(doc, "utf8"), orderTable(ORDER_READ_GATES.map((g) => readKept(g))), ORDER_MARKS));
  } else throw new Error("The read needs --gate, --runs and --keep, or --write <file.md>.");
}
