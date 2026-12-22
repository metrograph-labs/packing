// The import of the published nesting sets: polygon pieces in a strip, with the table of Sparrow as the reference (idea S9 of docs/research/SURVEY.md).
// The set files stay out of this repository. The workflow `raster-nofit.yml` fetches them at a pinned commit and starts this program.
//
//   node bench/nesting-sets.ts --in <dir> --out <dir>
//
// The program writes one `layout-input/1` file for each set, `manifest.json` with the hash of each source file, and `report.json` and
// `report.md` with the density of the arms against the table. The files are ESICUP/datasets (CC0), in the JSON form of JeroenGar/sparrow (MIT).

import { createHash } from "node:crypto";
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import { checkInput, regionArea, type LayoutInput } from "@mark1russell7/layout-contract";
import { hashInput, packWith, toPackInput } from "@mark1russell7/packing";
import { crossingPairs, densityOf, instanceInput, type Instance } from "./raster-nofit.ts";

/** The name of the set in each file. */
export const NESTING_CORPUS = "esicup-nesting-v1";

/** One row of the reference: densities in percent on one set, from the tables of Gardeyn 2025, version 4. */
export interface NestingReference {
  /** The best density before Sparrow, and the keys of its papers in docs/research/SURVEY.md. */
  readonly before: number;
  readonly beforeSource: string;
  /** The best and the mean density of Sparrow, with 20 minutes and 3 threads for each run. */
  readonly best: number;
  readonly mean: number;
}

/** The reference of the 13 strip sets. The workflow fetches 12 of them. The set `shapes2` has the name `blaz` in some sources, and its file is not in the list. */
export const NESTING_SETS: Readonly<Record<string, NestingReference>> = Object.freeze({
  albano: { before: 89.58, beforeSource: "Elkeran 2013", best: 89.82, mean: 89.47 },
  dagli: { before: 89.51, beforeSource: "Elkeran 2013", best: 90.17, mean: 89.26 },
  fu: { before: 92.41, beforeSource: "Elkeran 2013", best: 92.41, mean: 92.24 },
  jakobs1: { before: 89.09, beforeSource: "Leung 2012, Elkeran 2013, Wang 2017, Sato 2019", best: 89.26, mean: 89.09 },
  jakobs2: { before: 87.73, beforeSource: "Elkeran 2013, Sato 2019", best: 87.73, mean: 84.77 },
  mao: { before: 86.05, beforeSource: "Sato 2019", best: 86.87, mean: 86.14 },
  marques: { before: 91.02, beforeSource: "Sato 2019", best: 92.02, mean: 90.93 },
  shapes0: { before: 68.79, beforeSource: "Elkeran 2013, Wang 2017, Sato 2019", best: 69.98, mean: 68.6 },
  shapes1: { before: 76.73, beforeSource: "Elkeran 2013, Sato 2019", best: 76.73, mean: 75.69 },
  shapes2: { before: 84.84, beforeSource: "Elkeran 2013", best: 86.23, mean: 84.68 },
  shirts: { before: 88.96, beforeSource: "Elkeran 2013, Wang 2017", best: 90.92, mean: 89.66 },
  swim: { before: 75.94, beforeSource: "Elkeran 2013", best: 79.83, mean: 78.26 },
  trousers: { before: 91.06, beforeSource: "Sato 2019", best: 92.62, mean: 91.73 },
});

/** The strategies of the report. `bbox` packs the bounding boxes, so it is the control of the two that read the shape. */
export const NESTING_ARMS = ["bbox", "near-rects", "raster-nofit"] as const;

/** A set after the import */
export interface NestingInput {
  readonly name: string;
  readonly file: LayoutInput;
  /** The value `fewer` tells that the packer has only a part of the turns of the file. Its density is not a compare of the same problem. */
  readonly turns: Instance["turns"];
}

const isPoint = (p: unknown): p is [number, number] => Array.isArray(p) && p.length === 2 && p.every(Number.isFinite);

/** This function gives the faults of a set file, each with its path. The reader `instanceInput` trusts its file, so this check comes first. */
export function nestingFaults(value: unknown): string[] {
  const file = value as { strip_height?: unknown; items?: unknown } | null;
  if (typeof file !== "object" || file === null) return ["the file is not an object"];
  const faults: string[] = [];
  if (!(typeof file.strip_height === "number" && Number.isFinite(file.strip_height) && file.strip_height > 0)) faults.push("strip_height is not a number above 0");
  if (!Array.isArray(file.items) || file.items.length === 0) return [...faults, "items is not a list with an item"];
  file.items.forEach((item: { demand?: unknown; orientation?: { rotation?: { angles?: unknown } }; shape?: { type?: unknown; data?: unknown } } | null, i) => {
    const at = `items[${i}]`;
    if (!(Number.isInteger(item?.demand) && (item!.demand as number) > 0)) faults.push(`${at}.demand is not a whole number above 0`);
    const angles = item?.orientation?.rotation?.angles;
    if (!Array.isArray(angles) || angles.length === 0 || !angles.every(Number.isFinite)) faults.push(`${at}.orientation.rotation.angles is not a list of numbers`);
    const type = item?.shape?.type;
    if (type !== undefined && type !== "simple_polygon") faults.push(`${at}.shape.type is ${JSON.stringify(type)}, not "simple_polygon"`);
    const ring = item?.shape?.data;
    if (!Array.isArray(ring) || ring.length < 4 || !ring.every(isPoint)) return void faults.push(`${at}.shape.data is not a ring of 3 or more points with its first point again at the end`);
    const first = ring[0] as [number, number];
    const last = ring.at(-1) as [number, number];
    if (first[0] !== last[0] || first[1] !== last[1]) faults.push(`${at}.shape.data does not end at its first point`);
    else if (!(regionArea({ kind: "polygon", points: ring.slice(0, -1) as [number, number][] }) > 0)) faults.push(`${at}.shape.data has no area`);
  });
  return faults;
}

/** This function gives the `layout-input/1` file of a set. It throws a `RangeError` with each fault of a bad file. */
export function nestingInput(name: string, text: string): NestingInput {
  const faults = nestingFaults(JSON.parse(text));
  if (faults.length > 0) throw new RangeError(`${name}: ${faults.join(", ")}`);
  const { input, turns } = instanceInput(name, text);
  const body: LayoutInput = {
    schema: "layout-input/1",
    id: `esicup-${name}`,
    set: NESTING_CORPUS,
    family: "esicup-nesting",
    source: `published:esicup-${name}`,
    generator: null,
    container: input.container,
    boxes: input.items,
  };
  const file = { ...body, hash: hashInput(body) };
  const bad = checkInput(file);
  if (bad.length > 0) throw new RangeError(`${name}: ${bad.join(", ")}`);
  return { name, file, turns };
}

/** One row of the report: the density of one arm on one set, and the reference of the set. */
export interface NestingRow {
  readonly name: string;
  readonly arm: string;
  readonly turns: Instance["turns"];
  readonly items: number;
  /** The density in percent. It is null when the arm refuses the set or leaves out an item. */
  readonly density: number | null;
  /** The reason of a density of null. */
  readonly reason: string | null;
  /** The count of the pairs of pieces that overlap. A valid layout has 0. */
  readonly crossings: number | null;
  readonly reference: NestingReference | null;
  /** The points of percent below the mean of Sparrow. It is null with no density, no reference or fewer turns. */
  readonly belowMean: number | null;
}

const r2 = (x: number): number => Math.round(x * 100) / 100;

/** This function packs one set with one arm. */
export function nestingRow(set: NestingInput, arm: string): NestingRow {
  const input = toPackInput(set.file);
  const reference = NESTING_SETS[set.name] ?? null;
  const base = { name: set.name, arm, turns: set.turns, items: input.items.length, reference };
  const none = (reason: string, crossings: number | null = null): NestingRow => ({ ...base, density: null, reason, crossings, belowMean: null });
  try {
    const output = packWith(arm, input);
    const crossings = crossingPairs(input, output);
    if (output.overflow.length > 0) return none(`${output.overflow.length} items have no place`, crossings);
    const density = r2(densityOf(input, output));
    return { ...base, density, reason: null, crossings, belowMean: reference === null || set.turns === "fewer" ? null : r2(reference.mean - density) };
  } catch (error) {
    if (error instanceof RangeError || (error instanceof Error && error.name === "UnsupportedCell")) return none(error.message);
    throw error;
  }
}

/** This function gives the report as a Markdown table. */
export function nestingTable(rows: readonly NestingRow[]): string {
  const cell = (x: number | null | undefined): string => (x === null || x === undefined ? "" : String(x));
  return [
    "| Set | Items | Arm | Density (%) | Turns | Overlaps | Sparrow mean (%) | Sparrow best (%) | Below the mean |",
    "|---|---|---|---|---|---|---|---|---|",
    ...rows.map((r) => `| ${r.name} | ${r.items} | ${r.arm} | ${r.density ?? r.reason} | ${r.turns} | ${cell(r.crossings)} | ${cell(r.reference?.mean)} | ${cell(r.reference?.best)} | ${cell(r.belowMean)} |`),
    "",
  ].join("\n");
}

/** This function reads each `.json` file of a folder, writes the import and the report, and gives the rows. */
export function importSets(from: string, to: string, arms: readonly string[] = NESTING_ARMS): NestingRow[] {
  const names = readdirSync(from).filter((f) => f.endsWith(".json")).sort();
  if (names.length === 0) throw new RangeError(`${from} has no .json file.`);
  mkdirSync(join(to, "inputs"), { recursive: true });
  const rows: NestingRow[] = [];
  const inputs = names.map((f) => {
    const text = readFileSync(join(from, f), "utf8");
    const set = nestingInput(basename(f, ".json"), text);
    writeFileSync(join(to, "inputs", `${set.file.id}.json`), `${JSON.stringify(set.file)}\n`);
    rows.push(...arms.map((arm) => nestingRow(set, arm)));
    return { id: set.file.id, hash: set.file.hash, items: set.file.boxes.length, turns: set.turns, sourceSha256: createHash("sha256").update(text).digest("hex"), reference: NESTING_SETS[set.name] ?? null };
  });
  const missing = Object.keys(NESTING_SETS).filter((name) => !names.includes(`${name}.json`));
  writeFileSync(join(to, "manifest.json"), `${JSON.stringify({ corpus: NESTING_CORPUS, license: "CC0-1.0", missing, inputs }, null, 1)}\n`);
  writeFileSync(join(to, "report.json"), `${JSON.stringify(rows, null, 1)}\n`);
  writeFileSync(join(to, "report.md"), nestingTable(rows));
  return rows;
}

/** This function gives the value of a flag of the command line. */
function flag(args: readonly string[], name: string): string {
  const value = args[args.indexOf(name) + 1];
  if (!args.includes(name) || value === undefined) throw new Error(`Give ${name} <dir>.`);
  return value;
}

if (process.argv[1]?.endsWith("nesting-sets.ts")) {
  const rows = importSets(flag(process.argv, "--in"), flag(process.argv, "--out"));
  console.log(nestingTable(rows));
  if (rows.some((r) => (r.crossings ?? 0) > 0)) process.exitCode = 1;
}
