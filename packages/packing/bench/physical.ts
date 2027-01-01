// The physical passes and the compactions by a constraint graph on made-up rooms and strips (`docs/BENCH.md`, "The physical passes").
// Each value is a geometry, not a time, so any computer can start this script. It is not a command of `bench/main.ts`.
//
//   node bench/physical.ts --out <file.json> [--seeds 30]

import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { parseArgs } from "node:util";
import { mean } from "@mark1russell7/rigor-statistics";
import { checkHard, COMPACT_DIRECTIONS, compactWith, mulberry32, packWith, REFINERS, refineWith, type Item, type PackInput, type PackOutput } from "../src/index.ts";

/** One pass on the rooms. The first row, `start`, is the layout with no pass. */
export interface RefineRow {
  readonly pass: string;
  /** The mean over the boxes of the clearance to the nearest box */
  readonly clearance: number;
  /** The mean distance of the centers of a linked pair */
  readonly link: number;
  /** The mean distance that a box moved */
  readonly shift: number;
  /** The count of the hard rule breaks and of the passes that gave the start back */
  readonly breaks: number;
  readonly fallbacks: number;
}

/** One direction of the compaction on the strips */
export interface CompactRow {
  readonly direction: string;
  /** The mean height over the height before the compaction */
  readonly height: number;
  /** The mean distance of the centers of a linked pair */
  readonly link: number;
  /** The count of the strips on which the direction is shorter than `left-up` */
  readonly shorter: number;
  readonly breaks: number;
}

/** This function gives made-up boxes with 6 links between boxes that are far apart in the list. */
function boxes(seed: number, count: number, container: PackInput["container"]): PackInput {
  const random = mulberry32(seed);
  const side = (): number => 10 + Math.floor(random() * 40);
  const items = Array.from({ length: count }, (_, i): Item => ({ id: `i${i}`, w: side(), h: side() }));
  return { container, items, links: Array.from({ length: 6 }, (_, i) => ({ a: i, b: i + 6 })) };
}

/** This function counts the hard rule breaks and the items with no place. */
const breaksOf = (input: PackInput, output: PackOutput): number =>
  Object.values(checkHard(input, output)).reduce<number>((sum, v) => sum + (typeof v === "number" ? v : 0), 0) + output.overflow.length;

/** This function gives the box of each item in the order of the input. */
const rectsOf = (input: PackInput, output: PackOutput): { x: number; y: number; w: number; h: number }[] => {
  const at = new Map(output.placements.map((p) => [p.id, p]));
  return input.items.map((item) => ({ x: at.get(item.id)!.x, y: at.get(item.id)!.y, w: item.w, h: item.h }));
};

/** This function gives the mean distance of the centers of the linked pairs. */
function linkOf(input: PackInput, output: PackOutput): number {
  const rects = rectsOf(input, output);
  return mean(input.links!.map(({ a, b }) => Math.hypot(rects[a]!.x + rects[a]!.w / 2 - rects[b]!.x - rects[b]!.w / 2, rects[a]!.y + rects[a]!.h / 2 - rects[b]!.y - rects[b]!.h / 2)));
}

/** This function gives the mean over the boxes of the clearance to the nearest box. */
function clearanceOf(input: PackInput, output: PackOutput): number {
  const rects = rectsOf(input, output);
  return mean(rects.map((p, i) => Math.min(...rects.filter((_, j) => j !== i).map((q) => Math.max(q.x - p.x - p.w, p.x - q.x - q.w, q.y - p.y - p.h, p.y - q.y - q.h)))));
}

/** This function gives the row of each pass that takes a room with a fixed size. */
export function refineRows(seeds: number, count = 14): RefineRow[] {
  const rooms = Array.from({ length: seeds }, (_, i) => boxes(i + 1, count, { fixed: "size", w: 200, h: 200 }));
  return ["start", ...REFINERS.filter((refiner) => refiner !== "overlap-min")].map((pass) => {
    const runs = rooms.map((input, i) => {
      const start = packWith("maxrects", input, { rule: "bl" }, i + 1);
      const output = pass === "start" ? start : refineWith(input, start, pass as (typeof REFINERS)[number], i + 1);
      const from = rectsOf(input, start);
      return {
        clearance: clearanceOf(input, output),
        link: linkOf(input, output),
        shift: mean(rectsOf(input, output).map((p, k) => Math.hypot(p.x - from[k]!.x, p.y - from[k]!.y))),
        breaks: breaksOf(input, output),
        fallbacks: Object.entries(output.trace?.at(-1)?.measures ?? {}).filter(([id, v]) => id.endsWith(".fallback") && v === 1).length,
      };
    });
    const sum = (key: "breaks" | "fallbacks"): number => runs.reduce((a, r) => a + r[key], 0);
    return { pass, clearance: mean(runs.map((r) => r.clearance)), link: mean(runs.map((r) => r.link)), shift: mean(runs.map((r) => r.shift)), breaks: sum("breaks"), fallbacks: sum("fallbacks") };
  });
}

/** This function gives the row of each direction on strips of width 100. The start is a shelf pack with free space between its rows. */
export function compactRows(seeds: number, count = 12): CompactRow[] {
  const strips = Array.from({ length: seeds }, (_, i) => boxes(i + 1, count, { fixed: "width", w: 100 }));
  const starts = strips.map((input) => {
    const base = packWith("shelf", input, {}, 1);
    return { ...base, placements: base.placements.map((p) => ({ ...p, y: p.y * 1.5 })), size: { ...base.size, h: base.size.h * 1.5 } };
  });
  const plain = strips.map((input, i) => compactWith(input, starts[i]!, "left-up").size.h);
  return COMPACT_DIRECTIONS.map((direction) => {
    const runs = strips.map((input, i) => ({ input, output: compactWith(input, starts[i]!, direction) }));
    return {
      direction,
      height: mean(runs.map(({ output }, i) => output.size.h / starts[i]!.size.h)),
      link: mean(runs.map(({ input, output }) => linkOf(input, output))),
      shorter: runs.filter(({ output }, i) => output.size.h < plain[i]! - 1e-6).length,
      breaks: runs.reduce((a, { input, output }) => a + breaksOf(input, output), 0),
    };
  });
}

/** This function starts the bench. */
function main(): void {
  const { values } = parseArgs({ options: { out: { type: "string" }, seeds: { type: "string", default: "30" } } });
  if (values.out === undefined) throw new Error("The bench needs --out <file.json>.");
  const seeds = Number(values.seeds);
  const result = { seeds, refine: refineRows(seeds), compact: compactRows(seeds) };
  const out = resolve(values.out);
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, `${JSON.stringify(result, null, 2)}\n`);
  console.log(JSON.stringify(result));
}

if (process.argv[1]?.endsWith("physical.ts")) main();
