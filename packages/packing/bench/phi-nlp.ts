// The bench of roadmap item k99: the density of the phi-function program, against one box for each shape, the nesting baselines and the circle baseline.
// It is a separate program. It needs no file from outside, because its inputs are made-up families.
//
//   node bench/phi-nlp.ts --out <file.json> [--seeds 30] [--count 30] [--starts 32] [--trials 64]
//
// Density and crossings are safe to read from any computer. The times need a CI run.

import fs from "node:fs";
import { toPackInput, packNearRects, packPhi, packRasterNofit, packWith, type PackInput, type PackOutput } from "@mark1russell7/packing";
import { mean, median, signTest } from "@mark1russell7/rigor-statistics";
import { CELL_DIVISORS, crossingPairs, densityOf, rasterFamily } from "./raster-nofit.ts";
import { shapeInput } from "./shape-inputs.ts";

/** The arms of each set. The set `nest` has polygons and circles on a strip, and the set `circles` has circles of many sizes on a strip. */
export const PHI_ARMS = { nest: ["bbox", "near-rects", "raster-nofit", "phi-nlp"], circles: ["bbox", "hole-degree", "raster-nofit", "phi-nlp"] } as const;

/** The name of one set of inputs. */
export type PhiSet = keyof typeof PHI_ARMS;

/** The name of one arm. */
export type PhiArm = (typeof PHI_ARMS)[PhiSet][number];

/** One input of one arm. */
export interface PhiRow {
  readonly set: PhiSet;
  readonly input: string;
  readonly arm: PhiArm;
  readonly density: number;
  readonly crossings: number;
  readonly overflow: number;
  readonly ms: number;
}

/** A paired comparison of `phi-nlp` with one arm: the mean of each, the difference, and a two-sided sign test. */
export interface PhiPair {
  readonly set: PhiSet;
  readonly against: PhiArm;
  readonly pairs: number;
  readonly phi: number;
  readonly other: number;
  readonly points: number;
  readonly wins: number;
  readonly losses: number;
  readonly p: number;
}

/** The two limits of the arms: the starts of `phi-nlp` and the trials of `raster-nofit`. */
export interface PhiBudget {
  readonly starts: number;
  readonly trials: number;
}

/** This function gives the input of a set for a seed. */
export function phiInput(set: PhiSet, seed: number, count: number): PackInput {
  return set === "nest" ? rasterFamily(seed, count) : toPackInput(shapeInput("circle", seed, { count }));
}

/** This function gives the output of one arm on one input. */
export function runPhiArm(arm: PhiArm, input: PackInput, budget: PhiBudget, seed: number): PackOutput {
  const cell = mean(input.items.flatMap((i) => [i.w, i.h])) / Math.max(...CELL_DIVISORS);
  if (arm === "phi-nlp") return packPhi(input, { starts: budget.starts, seed });
  if (arm === "raster-nofit") return packRasterNofit(input, { cell, trials: budget.trials, seed });
  if (arm === "near-rects") return packNearRects(input, { cell, seed, keep: "best" });
  return packWith(arm, input, {}, seed);
}

/** This function gives the rows of each arm of a set on the input of one seed. */
export function phiRows(set: PhiSet, seed: number, count: number, budget: PhiBudget): PhiRow[] {
  const input = phiInput(set, seed, count);
  return PHI_ARMS[set].map((arm) => {
    const start = performance.now();
    const output = runPhiArm(arm, input, budget, seed);
    const ms = performance.now() - start;
    return { set, input: `s${seed}`, arm, density: densityOf(input, output), crossings: crossingPairs(input, output), overflow: output.overflow.length, ms };
  });
}

/** This function compares `phi-nlp` with one arm over the inputs that both have, on one set. */
export function phiPair(rows: readonly PhiRow[], set: PhiSet, against: PhiArm): PhiPair {
  const density = (arm: PhiArm): Map<string, number> => new Map(rows.filter((r) => r.set === set && r.arm === arm).map((r) => [r.input, r.density]));
  const left = density("phi-nlp");
  const right = density(against);
  const names = [...left.keys()].filter((name) => right.has(name));
  const phi = mean(names.map((name) => left.get(name)!));
  const other = mean(names.map((name) => right.get(name)!));
  const wins = names.filter((name) => left.get(name)! > right.get(name)!).length;
  const losses = names.filter((name) => left.get(name)! < right.get(name)!).length;
  return { set, against, pairs: names.length, phi, other, points: phi - other, wins, losses, p: wins + losses > 0 ? signTest(wins, losses, 2) : 1 };
}

/** This function gives the value of a flag as a number. */
function numberFlag(args: readonly string[], name: string, value: number): number {
  const at = args.indexOf(name);
  return at < 0 ? value : Number(args[at + 1]);
}

function main(args: readonly string[]): void {
  const at = args.indexOf("--out");
  if (at < 0) throw new Error("Give --out <file>.");
  const seeds = numberFlag(args, "--seeds", 30);
  const count = numberFlag(args, "--count", 30);
  const budget: PhiBudget = { starts: numberFlag(args, "--starts", 32), trials: numberFlag(args, "--trials", 64) };
  const sets = Object.keys(PHI_ARMS) as PhiSet[];
  const rows = sets.flatMap((set) => Array.from({ length: seeds }, (_, i) => phiRows(set, i + 1, count, budget)).flat());
  const pairs = sets.flatMap((set) => PHI_ARMS[set].filter((arm) => arm !== "phi-nlp").map((arm) => phiPair(rows, set, arm)));
  const times = sets.flatMap((set) => PHI_ARMS[set].map((arm) => ({ set, arm, medianMs: median(rows.filter((r) => r.set === set && r.arm === arm).map((r) => r.ms)) })));
  const crossings = rows.reduce((sum, r) => sum + r.crossings, 0);
  fs.writeFileSync(args[at + 1]!, `${JSON.stringify({ seeds, count, ...budget, crossings, pairs, times, rows }, null, 1)}\n`);
  console.log(JSON.stringify({ crossings, pairs, times }));
}

if (process.argv[1]?.endsWith("phi-nlp.ts")) main(process.argv.slice(2));
