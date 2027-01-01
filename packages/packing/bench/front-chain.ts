// Roadmap item k93: the front chain against the search of `circle-quasi-physical` (`docs/BENCH.md`, "The front chain").
// The script packs equal circles, circles with `r_i = i` and circles with drawn radii into the smallest circle. It reads no time.
//
//   node bench/front-chain.ts [--iterations 256] [--seeds 10] [--out <file.json>]

import { writeFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { mean } from "@mark1russell7/rigor-statistics";
import { FRONT_CHAIN_ORDERS, packFrontChain, type FrontChainOrder } from "../src/front-chain.ts";
import { circleOverlaps, circlesOutside, mulberry32, packWith, type PackInput, type PackOutput } from "../src/index.ts";
import { circleInput, EXACT_TOLERANCE } from "./circles.ts";

/** The families: the two of Packomania, and `drawn` with radii from 1 to 16, uniform in their logarithm. */
export const FRONT_CHAIN_FAMILIES = ["equal", "unit", "drawn"] as const;

/** One family of `FRONT_CHAIN_FAMILIES`. */
export type FrontChainFamily = (typeof FRONT_CHAIN_FAMILIES)[number];

/** One row: the density of the two orders of the front chain and of the search, as means over the inputs. */
export interface FrontChainRow {
  readonly family: FrontChainFamily;
  readonly n: number;
  readonly inputs: number;
  /** The radius of the container of each order over the radius of the search. */
  readonly radius: Readonly<Record<FrontChainOrder, number>>;
  /** The area of the circles over the area of the container of each order. */
  readonly density: Readonly<Record<FrontChainOrder | "search", number>>;
  /** The pairs that overlap and the circles outside, over all layouts. */
  readonly breaks: number;
}

/** This function gives an input with drawn radii. */
export function drawnCircles(n: number, seed: number): PackInput {
  const rng = mulberry32(seed);
  const items = Array.from({ length: n }, (_, i) => {
    const r = 16 ** rng();
    return { id: `d${i}`, w: 2 * r, h: 2 * r, shape: { kind: "circle" as const, cx: r, cy: r, r } };
  });
  return { container: { fixed: "none", shape: { kind: "circle", cx: 0, cy: 0, r: 1 } }, items };
}

/** This function gives the row of a family and a count. The families `equal` and `unit` have one input. */
export function frontChainRow(family: FrontChainFamily, n: number, seeds: number, iterations: number): FrontChainRow {
  const inputs = family === "drawn" ? Array.from({ length: seeds }, (_, s) => drawnCircles(n, s + 1)) : [circleInput(family, n)];
  let breaks = 0;
  const read = (input: PackInput, output: PackOutput): number => {
    breaks += circleOverlaps(input, output, EXACT_TOLERANCE) + circlesOutside(input, output, EXACT_TOLERANCE);
    return output.size.w / 2;
  };
  const rows = inputs.map((input) => {
    const search = read(input, packWith("circle-quasi-physical", input, { iterations }));
    const [radius, given] = FRONT_CHAIN_ORDERS.map((order) => read(input, packFrontChain(input, { order }))) as [number, number];
    return { area: input.items.reduce((sum, item) => sum + (item.w / 2) ** 2, 0), search, radius, input: given };
  });
  const ratio = (order: FrontChainOrder): number => mean(rows.map((r) => r[order] / r.search));
  const density = (arm: FrontChainOrder | "search"): number => mean(rows.map((r) => r.area / r[arm] ** 2));
  return { family, n, inputs: inputs.length, radius: { radius: ratio("radius"), input: ratio("input") }, density: { radius: density("radius"), input: density("input"), search: density("search") }, breaks };
}

function main(argv: string[]): void {
  const { values } = parseArgs({ args: argv, options: { iterations: { type: "string", default: "256" }, seeds: { type: "string", default: "10" }, out: { type: "string" } } });
  const rows = FRONT_CHAIN_FAMILIES.flatMap((family) => [10, 30, 100].map((n) => frontChainRow(family, n, Number(values.seeds), Number(values.iterations))));
  for (const r of rows) console.log(`| \`${r.family}\` | ${r.n} | ${r.inputs} | ${r.density.radius.toFixed(3)} | ${r.density.input.toFixed(3)} | ${r.density.search.toFixed(3)} | ${r.radius.radius.toFixed(3)} | ${r.breaks} |`);
  if (values.out !== undefined) writeFileSync(values.out, `${JSON.stringify(rows, null, 2)}\n`);
}

if (process.argv[1]?.endsWith("front-chain.ts")) main(process.argv.slice(2));
