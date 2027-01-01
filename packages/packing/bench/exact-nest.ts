// The gap of the shape packs to a proved optimum on a grid of dots (`docs/BENCH.md`, "The gap to an exact nest").
// Each input is made up. The report has no time, so it is the same on each computer.
//
//   node bench/exact-nest.ts [--out <file.json>] [--sizes 4,6,8] [--seeds 20] [--columns 16]

import { mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { parseArgs } from "node:util";
import { stepRandom } from "@mark1russell7/layout-contract";
import { bootstrap, mean } from "@mark1russell7/rigor-statistics";
import { checkHard, exactNest, packNearRects, packPhi, packRasterNofit, packWith, type Item, type PackInput, type PackOutput } from "../src/index.ts";
import { crossingPairs } from "./raster-nofit.ts";

/** The arms of the bench. `raster-nofit` uses the dots of the exact search. `bbox`, `near-rects` and `phi-nlp` can put a shape between two dots. */
export const NEST_ARMS = ["bbox", "near-rects", "raster-nofit", "phi-nlp"] as const;

/** The id of an arm. */
export type NestArm = (typeof NEST_ARMS)[number];

/** One line of the report: one arm at one size, on the inputs with a proved optimum. */
export interface NestLine {
  readonly n: number;
  readonly arm: NestArm;
  /** The count of the inputs, and the count of those with a proved optimum. */
  readonly inputs: number;
  readonly proved: number;
  /** The mean of `height / optimum - 1`, with its bootstrap interval of 95 %. A value below 0 tells that the arm uses places between the dots. */
  readonly gap: number;
  readonly low: number;
  readonly high: number;
  /** The count of the inputs where the arm is at or under the optimum on the dots. */
  readonly met: number;
  /** The count of the hard breaks over all outputs of the arm. */
  readonly breaks: number;
}

/** The nodes of the exact search at one size. */
export interface NestWork {
  readonly n: number;
  readonly inputs: number;
  readonly proved: number;
  readonly medianNodes: number;
  readonly mostNodes: number;
}

/** This function gives a triangle, a trapezoid, an L or a dart in a box of the given size. */
function pieceOf(kind: number, w: number, h: number, r: () => number): (readonly [number, number])[] {
  const cut = (side: number): number => side * (0.3 + 0.4 * r());
  if (kind === 0) return [[0, 0], [w, 0], [cut(w), h]];
  if (kind === 1) return [[cut(w), 0], [w, 0], [w, h], [0, h]];
  if (kind === 2) {
    const [x, y] = [cut(w), cut(h)];
    return [[0, 0], [w, 0], [w, y], [x, y], [x, h], [0, h]];
  }
  return [[0, 0], [w, cut(h)], [0, h], [cut(w), h / 2]];
}

/** This function gives one made-up strip of few polygons. The same seed and count give the same input. The width is 1.2 times the root of the box area. */
export function nestFamily(seed: number, count: number): PackInput {
  const r = stepRandom(seed, "exact-nest");
  const items = Array.from({ length: count }, (_, i): Item => {
    const [w, h] = [3 + r() * 7, 3 + r() * 7];
    return { id: `i${i}`, w, h, turnable: r() < 0.5, shape: { kind: "polygon", points: pieceOf(i % 4, w, h, r) } };
  });
  const widest = Math.max(...items.map((i) => i.w));
  const area = items.reduce((sum, i) => sum + i.w * i.h, 0);
  return { container: { w: Math.ceil(Math.max(widest, Math.sqrt(area) * 1.2)), fixed: "width" }, items };
}

/** This function gives the output of one arm. */
function runArm(arm: NestArm, input: PackInput, dot: number): PackOutput {
  if (arm === "raster-nofit") return packRasterNofit(input, { cell: dot });
  if (arm === "near-rects") return packNearRects(input, { keep: "best" });
  if (arm === "phi-nlp") return packPhi(input);
  return packWith(arm, input);
}

/** This function counts the breaks of an output: two shapes that overlap, an item out of the strip, and an item with no place. `checkHard` reads a shape as its box, so its overlaps do not count. */
function breaksOf(input: PackInput, output: PackOutput): number {
  const { "no-overlap": _boxes, ...rules } = checkHard(input, output);
  return Object.values(rules).reduce((sum, v) => sum + v, 0) + output.overflow.length + crossingPairs(input, output);
}

/** This function gives the lines of each arm at one size, and the work of the exact search. */
export function nestLines(n: number, seeds: number, columns: number): { lines: NestLine[]; work: NestWork } {
  const inputs = Array.from({ length: seeds }, (_, i) => nestFamily(i + 1, n));
  const solved = inputs.map((input) => ({ input, exact: exactNest(input, { dot: input.container.w! / columns }) }));
  const proved = solved.filter((s) => s.exact.status === "optimal");
  const nodes = solved.map((s) => s.exact.nodes).sort((a, b) => a - b);
  const lines = NEST_ARMS.map((arm): NestLine => {
    let breaks = 0;
    const gaps = proved.map(({ input, exact }) => {
      const output = runArm(arm, input, exact.dot);
      breaks += breaksOf(input, output) + breaksOf(input, exact.output);
      return output.size.h! / exact.height - 1;
    });
    const ci = bootstrap(gaps, mean, { runs: 2000, seed: `exact-nest/${n}/${arm}` });
    // The share is over the float error of a quotient of two equal heights.
    return { n, arm, inputs: seeds, proved: proved.length, gap: mean(gaps), low: ci.low, high: ci.high, met: gaps.filter((g) => g <= 1e-9).length, breaks };
  });
  return { lines, work: { n, inputs: seeds, proved: proved.length, medianNodes: nodes[Math.floor(nodes.length / 2)]!, mostNodes: nodes.at(-1)! } };
}

/** This function gives the text of a share in percent. */
const percent = (v: number): string => `${(100 * v).toFixed(1)} %`;

/** This function gives the two Markdown tables: the gaps of the arms, then the work of the search. */
export function nestTables(lines: readonly NestLine[], work: readonly NestWork[]): string {
  const gaps = lines.map((l) => `| ${l.n} | \`${l.arm}\` | ${percent(l.gap)} (${percent(l.low)} to ${percent(l.high)}) | ${l.met} of ${l.proved} |`);
  const nodes = work.map((w) => `| ${w.n} | ${w.proved} of ${w.inputs} | ${w.medianNodes} | ${w.mostNodes} |`);
  return [
    "| Polygons | Pack | Mean gap to the optimum on the dots | At or under the optimum |", "| --- | --- | --- | --- |", ...gaps, "",
    "| Polygons | Proved inputs | Median nodes | Most nodes |", "| --- | --- | --- | --- |", ...nodes,
  ].join("\n");
}

/** This function starts the bench, prints its tables and writes its report. It gives the exit code: 1 when an output has a hard break. */
function main(): number {
  const { values } = parseArgs({ options: { out: { type: "string" }, sizes: { type: "string", default: "4,6,8" }, seeds: { type: "string", default: "20" }, columns: { type: "string", default: "16" } } });
  const reads = values.sizes.split(",").map((n) => nestLines(Number(n), Number(values.seeds), Number(values.columns)));
  const [lines, work] = [reads.flatMap((r) => r.lines), reads.map((r) => r.work)];
  if (values.out !== undefined) {
    mkdirSync(dirname(values.out), { recursive: true });
    writeFileSync(values.out, `${JSON.stringify({ seeds: Number(values.seeds), columns: Number(values.columns), lines, work }, null, 2)}\n`);
  }
  process.stdout.write(`${nestTables(lines, work)}\n`);
  return lines.some((l) => l.breaks > 0) ? 1 : 0;
}

if (import.meta.main) process.exitCode = main();
