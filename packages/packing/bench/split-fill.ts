// The read of roadmap items k41 and k42: the mean fill of a placement alone and through each split of the free space.
// It is a separate program with no file output. `docs/BENCH.md` has its table.
//
//   node bench/split-fill.ts [--seeds 10] [--count 60]

import { parseArgs } from "node:util";
import { mean } from "@mark1russell7/rigor-statistics";
import { cellOf, checkHard, createContext, DEFAULT_TOLERANCE, packParts, rectGrid, SPLITS, strategy, toPackInput, type ObstacleLayout, type PackInput } from "../src/index.ts";
import { fillOf } from "../src/measures.ts";

/** The obstacle layouts of the read. The layout `none` has no obstacle, so the split gives one band. */
const LAYOUTS: readonly ObstacleLayout[] = ["center", "scattered", "wall", "corridors", "touching", "edge"];

/** The placements of the read. */
const PLACES: readonly string[] = ["skyline", "maxrects", "rows", "shelf"];

/** This function gives the inputs of the read, with rectangle obstacles only. */
export function readInputs(seeds: number, count: number): PackInput[] {
  const out: PackInput[] = [];
  for (const containerSize of ["fixed", "freeHeight"] as const) for (const obstacles of LAYOUTS) for (let seed = 1; seed <= seeds; seed++) {
    const input = toPackInput(rectGrid.generate(seed, { containerShape: "rect", containerSize, obstacles, sizes: "uniform", count }));
    if (cellOf(input).containerShape === "rect") out.push(input);
  }
  return out;
}

/** One line of the read: a placement through a split, over all inputs. */
export interface SplitRow {
  readonly place: string;
  readonly split: string;
  /** The mean fill of the placed items. */
  readonly fill: number;
  /** The count of the items that no part takes. */
  readonly overflow: number;
  /** The mean count of the parts. */
  readonly parts: number;
  /** The mean height of the inputs with a free height. */
  readonly height: number;
  /** The count of the hard rule breaks, without the overflow. */
  readonly breaks: number;
}

/** This function gives one line for each placement and each split. The split `one-region` is the placement alone. */
export function readFill(inputs: readonly PackInput[]): SplitRow[] {
  return PLACES.flatMap((id) => {
    const s = strategy(id);
    return Object.values(SPLITS).map((split) => {
      const outputs = inputs.map((input) => packParts(input, split, s, s.defaults, createContext(7)));
      const free = outputs.filter((_, i) => inputs[i]!.container.fixed === "width");
      return {
        place: id,
        split: split.id,
        fill: mean(outputs.map((output, i) => fillOf(inputs[i]!, output))),
        overflow: outputs.reduce((sum, output) => sum + output.overflow.length, 0),
        parts: mean(inputs.map((input) => split.split(input).length)),
        height: mean(free.map((output) => output.size.h)),
        breaks: outputs.reduce((sum, output, i) => sum + Object.values(checkHard(inputs[i]!, output, DEFAULT_TOLERANCE)).reduce((a, b) => a + b, 0), 0),
      };
    });
  });
}

if (import.meta.main) {
  const { values } = parseArgs({ options: { seeds: { type: "string", default: "10" }, count: { type: "string", default: "60" } } });
  for (const r of readFill(readInputs(Number(values.seeds), Number(values.count)))) {
    console.log(`| \`${r.place}\` | \`${r.split}\` | ${r.parts.toFixed(1)} | ${r.fill.toFixed(4)} | ${r.overflow} | ${r.height.toFixed(1)} | ${r.breaks} |`);
  }
}
