// The strategies of the zoo on the inputs of the classes of the literature (`docs/BENCH.md`, "The strategies of the zoo").
// Each value is a geometry, not a time, so any computer can start this script. It is not a command of `bench/main.ts`.
//
//   node bench/zoo.ts --out <file.json> [--entries flex-wrap,steinberg] [--most 100]

import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { parseArgs } from "node:util";
import { mean, quantile } from "@mark1russell7/rigor-statistics";
import { checkHard, corpus, measure, packWith, toPackInput, UnsupportedCell, type PackInput } from "../src/index.ts";
import { CLASSES_CORPUS, CLASSES_FILE, CLASSES_FREE_CORPUS, CLASSES_FREE_FILE } from "./classes.ts";
import { ENTRIES } from "./entries.ts";
import { parseCorpus } from "./run.ts";

/** The entries of the table for a strip, by default: the strategies of the zoo after three known packers. */
export const ZOO_STRIP: readonly string[] = ["shelf", "shelf-breaks", "maxrects-bl", "flex-wrap", "flex-grow", "justified-greedy", "ragged-breaks", "rows-stack", "shelf-harmonic", "shelf-lookahead", "rank-maxrects", "reverse-fit", "steinberg", "insertion", "grid-template"];

/** The entries of the table for a free container, by default. */
export const ZOO_FREE: readonly string[] = ["maxrects-bl", "masonry-shortest", "treemap-squarified", "masonry-differencing", "columns-css-balance", "css-grid-lanes", "css-grid-sparse", "treemap-shelf", "treemap-voronoi", "word-spiral"];

/** One entry on the inputs that it takes. */
export interface ZooRow {
  readonly entry: string;
  readonly inputs: number;
  readonly refused: number;
  /** The mean and the 90 percent quantile of the area of the layout over the area of the boxes. */
  readonly area: number;
  readonly areaP90: number;
  /** The mean share of the pairs of boxes in the wrong reading order. */
  readonly inversions: number;
  /** The count of the hard rule breaks. */
  readonly breaks: number;
}

/** This function gives the inputs of one form of the container, with at most `most` boxes. */
export function zooInputs(form: "strip" | "free", most: number): PackInput[] {
  const file = form === "strip" ? parseCorpus(readFileSync(CLASSES_FILE, "utf8"), CLASSES_CORPUS) : parseCorpus(readFileSync(CLASSES_FREE_FILE, "utf8"), CLASSES_FREE_CORPUS);
  const { inputs } = corpus(file.corpus, file.specs);
  return inputs.map(toPackInput).filter((input) => input.items.length <= most && input.container.fixed === (form === "strip" ? "width" : "none"));
}

/** This function gives the row of an entry on a list of inputs. */
export function zooRow(id: string, inputs: readonly PackInput[]): ZooRow {
  const entry = ENTRIES.find((e) => e.id === id);
  if (entry === undefined) throw new RangeError(`The bench has no entry "${id}".`);
  const areas: number[] = [];
  const inversions: number[] = [];
  let refused = 0;
  let breaks = 0;
  for (const [index, input] of inputs.entries()) {
    try {
      const output = packWith(entry.strategy, input, entry.options, index + 1);
      areas.push((output.size.w * output.size.h) / input.items.reduce((sum, item) => sum + item.w * item.h, 0));
      inversions.push(measure(input, output)["pack.order.inversions"] ?? 0);
      breaks += Object.values(checkHard(input, output)).reduce<number>((sum, v) => sum + (typeof v === "number" ? v : 0), 0) + output.overflow.length;
    } catch (error) {
      if (!(error instanceof UnsupportedCell)) throw error;
      refused++;
    }
  }
  if (areas.length === 0) return { entry: id, inputs: 0, refused, area: 0, areaP90: 0, inversions: 0, breaks };
  return { entry: id, inputs: areas.length, refused, area: mean(areas), areaP90: quantile(areas, 0.9), inversions: mean(inversions), breaks };
}

if (process.argv[1] === import.meta.filename) {
  const { values } = parseArgs({ options: { out: { type: "string" }, entries: { type: "string" }, most: { type: "string", default: "100" } } });
  if (values.out === undefined) throw new RangeError("The option --out is missing.");
  const pick = (list: readonly string[]): readonly string[] => (values.entries === undefined ? list : list.filter((id) => values.entries!.split(",").includes(id)));
  const rowsOf = (form: "strip" | "free", list: readonly string[]): ZooRow[] => {
    const inputs = zooInputs(form, Number(values.most));
    return pick(list).map((id) => zooRow(id, inputs));
  };
  const record = { strip: rowsOf("strip", ZOO_STRIP), free: rowsOf("free", ZOO_FREE) };
  const file = resolve(values.out);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, `${JSON.stringify(record, null, 2)}\n`);
  for (const rows of [record.strip, record.free]) console.table(rows);
}
