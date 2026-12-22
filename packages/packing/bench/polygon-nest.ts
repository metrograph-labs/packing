// The bench of roadmap items k95 and k96: the density of the packers on exact no-fit polygons, against one box for each shape and the other nesting packers.
// It is a separate program. It needs no file from outside, because its inputs are made-up families.
//
//   node bench/polygon-nest.ts --out <file.json> [--seeds 30] [--count 30] [--trials 32] [--passes 400]
//
// Density, overlaps and overflow are safe to read from any computer. The times need a CI run.

import fs from "node:fs";
import { packNearRects, packPhi, packRasterNofit, packWith, type PackInput, type PackOutput } from "@mark1russell7/packing";
import { mean, median, signTest } from "@mark1russell7/rigor-statistics";
import { packPolygonBlf } from "../src/polygon-blf.ts";
import { packPolygonGls } from "../src/polygon-gls.ts";
import { auditShapes } from "./nofit-audit.ts";
import { CELL_DIVISORS, densityOf, rasterFamily } from "./raster-nofit.ts";

/** The arms of the bench. */
export const NEST_ARMS = ["bbox", "near-rects", "raster-nofit", "phi-nlp", "polygon-blf-1", "polygon-blf", "polygon-gls"] as const;

/** The name of one arm. */
export type NestArm = (typeof NEST_ARMS)[number];

/** The limits of the arms: the decoded orders of the fills, and the passes of the overlap minimization. */
export interface NestBudget {
  readonly trials: number;
  readonly passes: number;
}

/** One input of one arm. */
export interface NestRow {
  readonly input: string;
  readonly arm: NestArm;
  readonly density: number;
  readonly overlaps: number;
  readonly overflow: number;
  readonly ms: number;
}

/** A paired comparison of two arms: the mean of each, the difference in points of density, and a two-sided sign test. */
export interface NestPair {
  readonly arm: NestArm;
  readonly against: NestArm;
  readonly pairs: number;
  readonly mean: number;
  readonly other: number;
  readonly points: number;
  readonly wins: number;
  readonly losses: number;
  readonly p: number;
}

/** This function gives the output of one arm on one input. */
export function runNestArm(arm: NestArm, input: PackInput, { trials, passes }: NestBudget, seed: number): PackOutput {
  const cell = mean(input.items.flatMap((i) => [i.w, i.h])) / Math.max(...CELL_DIVISORS);
  if (arm === "bbox") return packWith("bbox", input, {}, seed);
  if (arm === "near-rects") return packNearRects(input, { cell, seed, keep: "best" });
  if (arm === "raster-nofit") return packRasterNofit(input, { cell, trials, seed });
  if (arm === "phi-nlp") return packPhi(input, { seed });
  if (arm === "polygon-gls") return packPolygonGls(input, { passes, trials, seed });
  return packPolygonBlf(input, { trials: arm === "polygon-blf-1" ? 1 : trials, seed });
}

/** This function gives the rows of each arm on the input of one seed. */
export function nestRows(seed: number, count: number, budget: NestBudget): NestRow[] {
  const input = rasterFamily(seed, count);
  return NEST_ARMS.map((arm) => {
    const start = performance.now();
    const output = runNestArm(arm, input, budget, seed);
    const ms = performance.now() - start;
    return { input: `s${seed}`, arm, density: densityOf(input, output), overlaps: auditShapes(input, output).overlaps, overflow: output.overflow.length, ms };
  });
}

/** This function compares two arms over the inputs that both have. */
export function nestPair(rows: readonly NestRow[], arm: NestArm, against: NestArm): NestPair {
  const density = (one: NestArm): Map<string, number> => new Map(rows.filter((r) => r.arm === one).map((r) => [r.input, r.density]));
  const left = density(arm);
  const right = density(against);
  const names = [...left.keys()].filter((name) => right.has(name));
  const [own, other] = [mean(names.map((name) => left.get(name)!)), mean(names.map((name) => right.get(name)!))];
  const wins = names.filter((name) => left.get(name)! > right.get(name)!).length;
  const losses = names.filter((name) => left.get(name)! < right.get(name)!).length;
  return { arm, against, pairs: names.length, mean: own, other, points: own - other, wins, losses, p: wins + losses > 0 ? signTest(wins, losses, 2) : 1 };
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
  const budget: NestBudget = { trials: numberFlag(args, "--trials", 32), passes: numberFlag(args, "--passes", 400) };
  const rows = Array.from({ length: seeds }, (_, i) => nestRows(i + 1, count, budget)).flat();
  const pairs = (["polygon-blf", "polygon-gls"] as const).flatMap((arm) => NEST_ARMS.slice(0, NEST_ARMS.indexOf(arm)).map((against) => nestPair(rows, arm, against)));
  const arms = NEST_ARMS.map((arm) => {
    const own = rows.filter((r) => r.arm === arm);
    return { arm, density: mean(own.map((r) => r.density)), medianMs: median(own.map((r) => r.ms)), overlaps: own.reduce((s, r) => s + r.overlaps, 0), overflow: own.reduce((s, r) => s + r.overflow, 0) };
  });
  fs.writeFileSync(args[at + 1]!, `${JSON.stringify({ seeds, count, ...budget, arms, pairs, rows }, null, 1)}\n`);
  console.log(JSON.stringify({ arms, pairs }, null, 1));
}

if (process.argv[1]?.endsWith("polygon-nest.ts")) main(process.argv.slice(2));
