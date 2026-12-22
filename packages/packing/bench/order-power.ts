// The power read of the order measure (roadmap item k181): how many inputs a paired test needs to find a small rise of
// `pack.order.inversions`. It packs each input with an order two times and reads no clock, so any computer can start it.
//
//   node bench/order-power.ts [--corpus pack-order-v1] [--base maxrects-bl] [--candidate restarts-maxrects-bl-shuffle-k16] [--delta 0.01] [--tests 1,5]

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { mean, optionFloor, sd as sdOf, signTest } from "@mark1russell7/rigor-statistics";
import { measure } from "../src/measures.ts";
import { pairedInputs, pairedPack, parseCorpus, type BenchCorpus } from "./run.ts";

/** The measure of the read. */
const INVERSIONS = "pack.order.inversions";

/** The power of an order read: the paired differences and the counts of inputs that a test needs. */
export interface OrderPower {
  /** The count of the inputs with an order that the two entries packed. */
  readonly inputs: number;
  /** The mean and the standard deviation of the candidate minus the base. A value above 0 is a rise, so it is worse. */
  readonly mean: number;
  readonly sd: number;
  /** The inputs where the measure rises, falls and stays. */
  readonly rises: number;
  readonly falls: number;
  readonly ties: number;
  /** The p of the sign test of the rises against the falls, with one side. */
  readonly signP: number;
  /** For each count of tests, the inputs that a paired test of the mean needs. */
  readonly needed: Readonly<Record<string, number>>;
}

/** This function gives the differences of the order measure, candidate minus base, on each input of a corpus with an order. */
export function orderDifferences(c: BenchCorpus, base: string, candidate: string): number[] {
  const out: number[] = [];
  for (const at of pairedInputs(c)) {
    if (at.cell.order === "free") continue;
    const before = pairedPack(base, at)?.();
    const after = pairedPack(candidate, at)?.();
    if (before === undefined || after === undefined) continue;
    out.push(measure(at.input, after)[INVERSIONS]! - measure(at.input, before)[INVERSIONS]!);
  }
  return out;
}

/**
 * This function gives the count of inputs at which a paired test of the mean finds a rise of `delta`. The power is 0.8 and
 * the level of the family is 0.05 with two sides.
 *
 * `optionFloor` compares two groups that are not paired. The variance of its difference is `2 sigma^2 / n`. A paired mean
 * has `sd^2 / n`. Thus the function gives it `sd / sqrt(2)`. The degrees of freedom are then `2n - 2` in place of
 * `n - 1`, which changes the count by 2 or less from 100 inputs.
 */
export function pairedFloor(sd: number, delta: number, tests: number): number {
  return optionFloor({ sigma: sd / Math.SQRT2, delta, tests });
}

/** This function gives the power of the order read from its differences. It throws a `RangeError` for fewer than 2 differences. */
export function orderPower(differences: readonly number[], delta: number, tests: readonly number[]): OrderPower {
  if (differences.length < 2) throw new RangeError(`The order read needs 2 inputs with an order or more, not ${differences.length}.`);
  const sd = sdOf(differences);
  const rises = differences.filter((d) => d > 0).length;
  const falls = differences.filter((d) => d < 0).length;
  return {
    inputs: differences.length,
    mean: mean(differences),
    sd,
    rises,
    falls,
    ties: differences.length - rises - falls,
    signP: signTest(rises, falls),
    needed: Object.fromEntries(tests.map((n) => [String(n), pairedFloor(sd, delta, n)])),
  };
}

if (import.meta.main) {
  const { values } = parseArgs({
    options: {
      corpus: { type: "string", default: "pack-order-v1" },
      base: { type: "string", default: "maxrects-bl" },
      candidate: { type: "string", default: "restarts-maxrects-bl-shuffle-k16" },
      delta: { type: "string", default: "0.01" },
      tests: { type: "string", default: "1,5" },
    },
  });
  const c = parseCorpus(readFileSync(join(import.meta.dirname, "corpora", `${values.corpus}.json`), "utf8"), values.corpus);
  console.log(JSON.stringify({ corpus: values.corpus, delta: Number(values.delta), ...orderPower(orderDifferences(c, values.base, values.candidate), Number(values.delta), values.tests.split(",").map(Number)) }));
}
