// The result of a prediction (docs/BENCH.md, "The result of a prediction").
//
//   node bench/prediction-result.ts <run folder> --run <id> --date YYYY-MM-DD [--id <prediction>] [--predictions <file>] [--replace]
//
// The script reads `run.json` and `records.jsonl` of a finished run, and writes the field `result` on each line of the prediction.
// It does not change another line of the file.

import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { checkPrediction, isMeasured, parsePredictions, type BenchPrediction, type BenchRecord, type BenchRun, type PredictionResult } from "./run.ts";
import { optionOf } from "./sample-space.ts";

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
  return { run: at.run, date: at.date, ...(run.commit === undefined ? {} : { commit: run.commit }), measured, ...pairsOf(p, records, run), met };
}

/** This function gives the count of the measured pairs of a prediction, and the count of its pairs with no measured value. */
function pairsOf(p: BenchPrediction, records: readonly BenchRecord[], run: BenchRun): { records: number; missed: number } {
  const own = (x: { readonly strategy: string; readonly input: string }): boolean => (p.strategy === undefined || x.strategy === p.strategy) && (p.input === undefined || x.input === p.input);
  const mine = records.filter(own);
  const measured = mine.filter(isMeasured).length;
  return { records: measured, missed: mine.length - measured + run.errors.filter(own).length };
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

/** This function reads the arguments, writes the result into the file of the predictions, and gives the text of the result. */
export function predictionResultMain(argv: readonly string[]): string {
  const folder = argv[0];
  const date = optionOf(argv, "--date");
  if (folder === undefined || folder.startsWith("--") || date === undefined) throw new Error("The command needs <run folder> --run <id> --date YYYY-MM-DD.");
  const file = optionOf(argv, "--predictions") ?? fileURLToPath(new URL("predictions.jsonl", import.meta.url));
  const run = JSON.parse(readFileSync(join(folder, "run.json"), "utf8")) as BenchRun;
  const records = readFileSync(join(folder, "records.jsonl"), "utf8")
    .split("\n")
    .filter((line) => line !== "")
    .map((line) => JSON.parse(line) as BenchRecord);
  const id = optionOf(argv, "--id") ?? run.prediction;
  const text = readFileSync(file, "utf8");
  const at = { run: Number(optionOf(argv, "--run")), date };
  const next = withResult(text, id, (p) => predictionResult(p, records, run, at), argv.includes("--replace"));
  writeFileSync(file, next);
  return parsePredictions(next)
    .filter((p) => p.id === id)
    .map((p) => `${id}${p.strategy === undefined ? "" : ` on ${p.strategy}`}: ${p.measure} is ${p.result!.measured}, and the expected value is ${p.op === undefined ? "" : `${p.op} `}${p.expected}: ${p.result!.met ? "met" : "not met"} (${p.result!.records} measured pairs, ${p.result!.missed} with no value)`)
    .join("\n");
}

if (process.argv[1]?.endsWith("prediction-result.ts") === true) console.log(predictionResultMain(process.argv.slice(2)));
