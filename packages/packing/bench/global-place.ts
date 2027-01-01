// The bench of the global placement on large strips (`docs/BENCH.md`, "The global placement").
// It is a separate program. The workflow `global-place.yml` starts it in CI. Each input is made up.
//
//   node bench/global-place.ts --out <file.json> [--sizes 1000,10000] [--seeds 5] [--rounds 500] [--depth 8]

import { mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { parseArgs } from "node:util";
import { mean } from "@mark1russell7/rigor-statistics";
import { checkHard, mulberry32, packGlobalPlace, packWith, type PackInput, type PackOutput } from "../src/index.ts";

/** A link of two items by their indexes. */
type Link = NonNullable<PackInput["links"]>[number];

/** A family of links between the items. The items have a random order, so the input order does not tell the links. */
export type LinkFamily = "grid" | "clusters" | "tree" | "none";

/** The families of the bench. */
export const LINK_FAMILIES: readonly LinkFamily[] = ["grid", "clusters", "none"];

/** The count of the items of one cluster. */
const CLUSTER = 25;

/** This function gives the links of a family over `n` places. `grid` links the neighbors of a square grid. `clusters` gives each item two links in its cluster, and each cluster one link to the next one. `tree` links each item to one item before it. */
function linksOf(family: LinkFamily, n: number, r: () => number): Link[] {
  if (family === "none") return [];
  const links: Link[] = [];
  if (family === "tree") {
    for (let i = 1; i < n; i++) links.push({ a: Math.floor(r() * i), b: i });
    return links;
  }
  if (family === "grid") {
    const side = Math.ceil(Math.sqrt(n));
    for (let i = 0; i < n; i++) {
      if ((i + 1) % side !== 0 && i + 1 < n) links.push({ a: i, b: i + 1 });
      if (i + side < n) links.push({ a: i, b: i + side });
    }
    return links;
  }
  for (let i = 0; i < n; i++) {
    const first = i - (i % CLUSTER);
    const size = Math.min(CLUSTER, n - first);
    for (let k = 0; k < 2; k++) {
      const other = first + Math.floor(r() * size);
      if (other !== i) links.push({ a: i, b: other });
    }
    if (i === first && first + CLUSTER < n) links.push({ a: i, b: first + CLUSTER });
  }
  return links;
}

/** This function gives a strip of `n` items with whole sides from 4 to 31. The width of the strip is the side of a full square. */
export function largeStrip(family: LinkFamily, seed: number, n: number): PackInput {
  const r = mulberry32(seed);
  const items = Array.from({ length: n }, (_, i) => ({ id: `b${i}`, w: 4 + Math.floor(r() * 28), h: 4 + Math.floor(r() * 28) }));
  const at = items.map((_, i) => i);
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [at[i], at[j]] = [at[j]!, at[i]!];
  }
  const links = linksOf(family, n, r).map(({ a, b }) => ({ a: at[a]!, b: at[b]! }));
  const w = Math.round(Math.sqrt(items.reduce((sum, b) => sum + b.w * b.h, 0)));
  return { container: { fixed: "width", w }, items, ...(links.length > 0 ? { links } : {}) };
}

/** This function gives the mean Manhattan distance between the centers of two linked items, or `null` for an input with no link. */
export function wirePerLink(input: PackInput, output: PackOutput): number | null {
  const links = input.links ?? [];
  if (links.length === 0) return null;
  const at = new Map(output.placements.map((p) => [p.id, p]));
  const center = (i: number): { x: number; y: number } => {
    const item = input.items[i]!;
    const p = at.get(item.id)!;
    const turned = p.turn === 90;
    return { x: p.x + (turned ? item.h : item.w) / 2, y: p.y + (turned ? item.w : item.h) / 2 };
  };
  return mean(links.map(({ a, b }) => Math.abs(center(a).x - center(b).x) + Math.abs(center(a).y - center(b).y)));
}

/** One line of the report: one method on one family at one size. */
export interface PlaceLine {
  readonly family: LinkFamily;
  readonly n: number;
  readonly method: string;
  readonly cases: number;
  /** The mean height, divided by the area bound. */
  readonly height: number;
  /** The mean wire length of one link, or `null` with no links. */
  readonly wire: number | null;
  readonly ms: number;
  /** The count of the hard breaks over all cases. */
  readonly breaks: number;
}

/** The methods of the bench. The first one is the global placement. */
function methodsOf(rounds: number, depth: number): readonly (readonly [string, (input: PackInput, seed: number) => PackOutput])[] {
  return [
    ["global-place", (input, seed) => packGlobalPlace(input, { rounds, depth, seed }).output],
    ["maxrects-bl", (input) => packWith("maxrects", input, { rule: "bl" })],
    ["maxrects-wire", (input) => packWith("maxrects", input, { rule: "wire" })],
    ["skyline", (input) => packWith("skyline", input)],
  ];
}

/** This function gives the lines of one family at one size, one line for each method. */
export function linesOf(family: LinkFamily, n: number, seeds: number, rounds: number, depth: number): PlaceLine[] {
  return methodsOf(rounds, depth).map(([method, pack]) => {
    const heights: number[] = [];
    const wires: number[] = [];
    const ms: number[] = [];
    let breaks = 0;
    for (let seed = 1; seed <= seeds; seed++) {
      const input = largeStrip(family, seed, n);
      const start = performance.now();
      const output = pack(input, seed);
      ms.push(performance.now() - start);
      const area = input.items.reduce((sum, b) => sum + b.w * b.h, 0);
      heights.push((output.size.h! * input.container.w!) / area);
      const wire = wirePerLink(input, output);
      if (wire !== null) wires.push(wire);
      breaks += Object.values(checkHard(input, output)).reduce((sum, v) => sum + v, 0);
    }
    return { family, n, method, cases: seeds, height: mean(heights), wire: wires.length === 0 ? null : mean(wires), ms: mean(ms), breaks };
  });
}

/** This function starts the bench and writes its report. It gives the exit code: 1 when an output has a hard break. */
function main(): number {
  const { values } = parseArgs({
    options: {
      out: { type: "string" },
      sizes: { type: "string", default: "1000,10000" },
      seeds: { type: "string", default: "5" },
      rounds: { type: "string", default: "500" },
      depth: { type: "string", default: "8" },
    },
  });
  if (values.out === undefined) throw new RangeError("The bench needs --out.");
  const [seeds, rounds, depth] = [Number(values.seeds), Number(values.rounds), Number(values.depth)];
  const lines = values.sizes.split(",").flatMap((n) => LINK_FAMILIES.flatMap((family) => linesOf(family, Number(n), seeds, rounds, depth)));
  mkdirSync(dirname(values.out), { recursive: true });
  writeFileSync(values.out, `${JSON.stringify({ seeds, rounds, depth, lines }, null, 2)}\n`);
  for (const l of lines) console.log(`| \`${l.family}\` | ${l.n} | \`${l.method}\` | ${l.height.toFixed(3)} | ${l.wire === null ? "-" : l.wire.toFixed(1)} | ${l.ms.toFixed(0)} |`);
  return lines.some((l) => l.breaks > 0) ? 1 : 0;
}

if (process.argv[1]?.endsWith("global-place.ts")) process.exitCode = main();
