// The bench of the order `graph-bfs` on inputs with links (`docs/BENCH.md`, "The graph order").
// An input without links gives the same layout with `graph-bfs` and `area-desc`, so an entry of `ENTRIES` tells nothing on the corpora.
// Each input is made up. The report has no time, so it is the same on each computer.
//
//   node bench/graph-order.ts [--out <file.json>] [--sizes 30,100] [--seeds 30]

import { mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { parseArgs } from "node:util";
import { bootstrap, mean } from "@mark1russell7/rigor-statistics";
import { checkHard, packWith, type ItemOrder, type PackInput } from "../src/index.ts";
import { largeStrip, wirePerLink, type LinkFamily } from "./global-place.ts";

/** The families of links of the bench. `grid` and `clusters` have cycles, and `tree` has none. */
export const ORDER_FAMILIES: readonly LinkFamily[] = ["grid", "clusters", "tree"];

/** The orders without links that the bench compares with `graph-bfs`. */
export const BASE_ORDERS: readonly ItemOrder[] = ["area-desc", "input"];

/** The packers of the bench: each one takes the order from the option `sortOrder`. */
export const ORDER_PACKERS: readonly { readonly id: string; readonly strategy: string; readonly options: object }[] = [
  { id: "rows", strategy: "rows", options: {} },
  { id: "shelf-first", strategy: "shelf", options: { fit: "first" } },
  { id: "skyline", strategy: "skyline", options: {} },
  { id: "maxrects-bl", strategy: "maxrects", options: { rule: "bl" } },
  { id: "maxrects-wire", strategy: "maxrects", options: { rule: "wire" } },
];

/** The ratio of one measure with `graph-bfs` to the same measure with the base order, over the pairs of one line. */
export interface OrderRatio {
  /** The geometric mean of the ratios. A value below 1 tells that `graph-bfs` gives the smaller value. */
  readonly ratio: number;
  /** The interval of the geometric mean of 95 %, from a bootstrap of the pairs. */
  readonly low: number;
  readonly high: number;
}

/** One line of the report: one packer on one family at one size, with `graph-bfs` against one base order. */
export interface OrderLine {
  readonly family: LinkFamily;
  readonly n: number;
  readonly packer: string;
  readonly base: ItemOrder;
  readonly pairs: number;
  /** The ratio of the mean wire length of one link. */
  readonly wire: OrderRatio;
  /** The ratio of the heights. */
  readonly height: OrderRatio;
  /** The count of the hard breaks over all outputs of the line. */
  readonly breaks: number;
}

/** This function gives the ratio of some pairs from the logs of their ratios. The seed names the draws of the bootstrap. */
function ratioOf(logs: readonly number[], seed: string): OrderRatio {
  const ci = bootstrap(logs, mean, { runs: 2000, seed });
  return { ratio: Math.exp(mean(logs)), low: Math.exp(ci.low), high: Math.exp(ci.high) };
}

/** The measures of one output of a packer: its wire length of one link, its height and its hard breaks. */
function readOf(input: PackInput, packer: (typeof ORDER_PACKERS)[number], sortOrder: ItemOrder): { wire: number; height: number; breaks: number } {
  const output = packWith(packer.strategy, input, { ...packer.options, sortOrder });
  const breaks = Object.values(checkHard(input, output)).reduce((sum, v) => sum + v, 0);
  return { wire: wirePerLink(input, output)!, height: output.size.h!, breaks };
}

/** This function gives the lines of one family at one size: one line for each packer and each base order. */
export function orderLines(family: LinkFamily, n: number, seeds: number): OrderLine[] {
  const inputs = Array.from({ length: seeds }, (_, i) => largeStrip(family, i + 1, n));
  return ORDER_PACKERS.flatMap((packer) => {
    const graph = inputs.map((input) => readOf(input, packer, "graph-bfs"));
    return BASE_ORDERS.map((base) => {
      const reads = inputs.map((input) => readOf(input, packer, base));
      const logs = (key: "wire" | "height"): number[] => graph.map((g, i) => Math.log(g[key] / reads[i]![key]));
      const seed = `${family}/${n}/${packer.id}/${base}`;
      const breaks = [...graph, ...reads].reduce((sum, r) => sum + r.breaks, 0);
      return { family, n, packer: packer.id, base, pairs: seeds, wire: ratioOf(logs("wire"), `${seed}/wire`), height: ratioOf(logs("height"), `${seed}/height`), breaks };
    });
  });
}

/** This function gives the text of one ratio with its interval. */
const ratioText = (r: OrderRatio): string => `${r.ratio.toFixed(2)} (${r.low.toFixed(2)} to ${r.high.toFixed(2)})`;

/** This function gives the Markdown table of the lines. */
export function orderTable(lines: readonly OrderLine[]): string {
  const rows = lines.map((l) => `| \`${l.family}\` | ${l.n} | \`${l.packer}\` | \`${l.base}\` | ${ratioText(l.wire)} | ${ratioText(l.height)} |`);
  return ["| Links | Boxes | Packer | Base order | Wire | Height |", "| --- | --- | --- | --- | --- | --- |", ...rows].join("\n");
}

/** This function starts the bench, prints its table and writes its report. It gives the exit code: 1 when an output has a hard break. */
function main(): number {
  const { values } = parseArgs({ options: { out: { type: "string" }, sizes: { type: "string", default: "30,100" }, seeds: { type: "string", default: "30" } } });
  const seeds = Number(values.seeds);
  const lines = values.sizes.split(",").flatMap((n) => ORDER_FAMILIES.flatMap((family) => orderLines(family, Number(n), seeds)));
  if (values.out !== undefined) {
    mkdirSync(dirname(values.out), { recursive: true });
    writeFileSync(values.out, `${JSON.stringify({ seeds, lines }, null, 2)}\n`);
  }
  process.stdout.write(`${orderTable(lines)}\n`);
  return lines.some((l) => l.breaks > 0) ? 1 : 0;
}

if (import.meta.main) process.exitCode = main();
