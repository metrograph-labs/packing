// The result of a prediction (docs/BENCH.md, "The result of a prediction").
//
//   node bench/prediction-result.ts <run folder> --run <id> --date YYYY-MM-DD [--id <prediction>] [--predictions <file>] [--replace]
//   node bench/prediction-result.ts --served <strategies-<corpus>.json> --id <prediction> [--predictions <file>] [--replace]
//
// The script reads `run.json` and `records.jsonl` of a finished run, and writes the field `result` on each line of the prediction.
// With `--served`, it reads the strategy file of the branch `site-data`. That file stays after the artifact of the run expires.
// It does not change another line of the file.

import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { checkPrediction, parseCorpus, parsePredictions, predictionPairs, type BenchCorpus, type BenchPrediction, type BenchRecord, type BenchRun, type PredictionResult } from "./run.ts";
import { optionOf } from "./sample-space.ts";
import { readJsonLines, type StrategyFile } from "./snapshot.ts";

/** The place of a run in time: its id in the CI and its date. */
export interface RunPlace {
  readonly run: number;
  readonly date: string;
}

/**
 * This function gives the result of a prediction from a finished run. An `Error` tells why a run cannot test a prediction:
 *
 * - The run packed another corpus than the field `set` of the prediction.
 * - The prediction has no field `set`, and the run names another prediction. Then nothing tells that the corpus is correct.
 * - The run has no value of the measure, for example because it did not pack the strategy.
 */
export function predictionResult(p: BenchPrediction, records: readonly BenchRecord[], run: BenchRun, at: RunPlace): PredictionResult {
  if (!Number.isSafeInteger(at.run) || at.run <= 0) throw new RangeError(`The id of a run is a whole number above 0, not ${at.run}.`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(at.date) || Number.isNaN(Date.parse(at.date))) throw new RangeError(`The date of a run is YYYY-MM-DD, not "${at.date}".`);
  if (p.set !== undefined && p.set !== run.corpus) throw new Error(`The prediction ${p.id} is about ${p.set}, and the run packed ${run.corpus}.`);
  if (p.set === undefined && run.prediction !== p.id) throw new Error(`The prediction ${p.id} names no corpus, and the run is for ${run.prediction}.`);
  const { measured, met } = checkPrediction(p, records, run);
  if (measured === undefined || met === undefined) throw new Error(`The run ${at.run} has no value of ${p.measure ?? "a measure"} for the prediction ${p.id}.`);
  return { run: at.run, date: at.date, ...(run.commit === undefined ? {} : { commit: run.commit }), measured, ...predictionPairs(p, records, run), met };
}

/** The parts of a strategy file that hold the coverage of a run. */
export type ServedFile = Pick<StrategyFile, "corpus" | "origin"> & { readonly strategies: readonly Pick<StrategyFile["strategies"][number], "strategy" | "records" | "skipped">[] };

/**
 * This function gives the result of a prediction from the strategy file of its corpus, which `site-data.yml` writes from one run.
 * The file names its run, its date and its commit. It holds counts and no records, so it can test only the measure `pack.coverage`.
 *
 * - The count of the inputs comes from `corpus`. The count in the file leaves out an input on which the baseline had an error.
 * - An input with no record of the strategy is a missed pair.
 * - A strategy with only errors has no row in the file. So the prediction must name its strategy, and no row gives an `Error`.
 */
export function servedResult(p: BenchPrediction, file: ServedFile, corpus: Pick<BenchCorpus, "corpus" | "specs">): PredictionResult {
  if (p.measure !== "pack.coverage" || p.cell !== undefined || p.input !== undefined) throw new Error(`A strategy file can test only pack.coverage over all the inputs, and not the prediction ${p.id}.`);
  if (p.set === undefined || p.strategy === undefined) throw new Error(`The prediction ${p.id} must name its corpus and its strategy for a strategy file.`);
  if (corpus.corpus !== file.corpus) throw new Error(`The strategy file is about ${file.corpus}, and the corpus is ${corpus.corpus}.`);
  const [origin, ...others] = file.origin;
  if (origin === undefined || origin.run === null || others.length !== 0) throw new Error(`The strategy file of ${file.corpus} does not come from one run.`);
  const inputs = corpus.specs.reduce((sum, s) => sum + s.seeds.length, 0);
  const row = file.strategies.find((s) => s.strategy === p.strategy);
  if (row !== undefined && row.records > inputs) throw new Error(`The strategy ${p.strategy} has ${row.records} records, and the corpus ${file.corpus} has ${inputs} inputs.`);
  const measured = row === undefined ? 0 : row.records - row.skipped;
  const coverage = row === undefined ? {} : { [row.strategy]: { measured, inputs, coverage: measured / inputs, shapes: {} } };
  const run = { corpus: file.corpus, commit: origin.commit, prediction: p.id, coverage, errors: [] } as Partial<BenchRun> as BenchRun;
  return predictionResult(p, [], run, { run: origin.run, date: origin.date });
}

/**
 * This function writes the result of a prediction on its line, and gives the new text. Each other line stays as it is.
 * A prediction can have many lines with one id, and each of them has its own measure. Then `resultOf` gives the result of each one.
 * A line with a result of another run gives an `Error`, because a result is a fact. With `replace`, the new result takes its place.
 */
export function withResult(text: string, id: string, resultOf: (line: BenchPrediction) => PredictionResult, replace = false): string {
  let found = false;
  const lines = text.split("\n").map((line) => {
    if (line.trim() === "") return line;
    const row = JSON.parse(line) as BenchPrediction;
    if (row.id !== id) return line;
    found = true;
    const result = resultOf(row);
    if (row.result !== undefined && row.result.run !== result.run && !replace) throw new Error(`The prediction ${id} has the result of the run ${row.result.run}. Give --replace to write another one.`);
    return JSON.stringify({ ...row, result });
  });
  if (!found) throw new Error(`The file has no prediction ${id}.`);
  return lines.join("\n");
}

/** This function reads the source of the results from the arguments: a strategy file or the folder of a run. */
function sourceOf(argv: readonly string[]): { id: string; resultOf: (p: BenchPrediction) => PredictionResult } {
  const served = optionOf(argv, "--served");
  if (served !== undefined) {
    const id = optionOf(argv, "--id");
    if (id === undefined) throw new Error("The command needs --served <strategy file> --id <prediction>.");
    const file = JSON.parse(readFileSync(served, "utf8")) as StrategyFile;
    const corpus = parseCorpus(readFileSync(new URL(`corpora/${file.corpus}.json`, import.meta.url), "utf8"), file.corpus);
    return { id, resultOf: (p) => servedResult(p, file, corpus) };
  }
  const folder = argv[0];
  const date = optionOf(argv, "--date");
  if (folder === undefined || folder.startsWith("--") || date === undefined) throw new Error("The command needs <run folder> --run <id> --date YYYY-MM-DD.");
  const run = JSON.parse(readFileSync(join(folder, "run.json"), "utf8")) as BenchRun;
  const records = readJsonLines<BenchRecord>(readFileSync(join(folder, "records.jsonl"), "utf8"));
  const at = { run: Number(optionOf(argv, "--run")), date };
  return { id: optionOf(argv, "--id") ?? run.prediction, resultOf: (p) => predictionResult(p, records, run, at) };
}

/** This function reads the arguments, writes the result into the file of the predictions, and gives the text of the result. */
export function predictionResultMain(argv: readonly string[]): string {
  const { id, resultOf } = sourceOf(argv);
  const file = optionOf(argv, "--predictions") ?? fileURLToPath(new URL("predictions.jsonl", import.meta.url));
  const next = withResult(readFileSync(file, "utf8"), id, resultOf, argv.includes("--replace"));
  writeFileSync(file, next);
  return parsePredictions(next)
    .filter((p) => p.id === id)
    .map((p) => `${id}${p.strategy === undefined ? "" : ` on ${p.strategy}`}: ${p.measure} is ${p.result!.measured}, and the expected value is ${p.op === undefined ? "" : `${p.op} `}${p.expected}: ${p.result!.met ? "met" : "not met"} (${p.result!.records} pairs with a value, ${p.result!.missed} without)`)
    .join("\n");
}

if (process.argv[1]?.endsWith("prediction-result.ts") === true) console.log(predictionResultMain(process.argv.slice(2)));
