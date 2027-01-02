// Version 2 of the adversarial search (roadmap item k164). Version 1 (`bench/adversary.ts`) takes each draw of a pair from
// one stream, and a draw reads the length of a list. Thus a new container form or a new class moves the later draws of the
// other origins. Version 2 splits each pair into cells: one generator with one container form. Each cell has its own stream
// from its name and its own budget. `docs/BENCH.md` ("The adversarial search, version 2") tells the search.
// Version 3 is the search of version 2 with a larger pool of `best`. It has only the pairs against `best`, because no other pair reads the pool.
//
//   node bench/adversary-v2.ts                 writes the file
//   node bench/adversary-v2.ts --rows          exits with the code 1 when the stored rows changed. It starts no search.
//   node bench/adversary-v2.ts --check         exits with the code 1 when the file is not the output of the builder
//   node bench/adversary-v2.ts --report        tells the rows that a new search does not find, and exits with the code 0
//   node bench/adversary-v2.ts --check --pair 2  examines only the pair with the index 2
//   node bench/adversary-v2.ts --out <file>    writes the file to that path
//   node bench/adversary-v2.ts --rows --file <file>  reads that file in place of the stored file
//   node bench/adversary-v2.ts --version 3 ...  uses the corpus of version 3 for each command above

import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { CORPUS_MANIFEST_SCHEMA, lineJson, manifestText } from "@mark1russell7/layout-contract";
import { corpusFamilies, generator, hashInput, type GeneratedInput, type GeneratorParams } from "@mark1russell7/packing";
import { random, stablePick, type Random } from "@mark1russell7/rigor-generators";
import { ADVERSARY_MAX_COUNT, ADVERSARY_NAME, ADVERSARY_PAIRS, ADVERSARY_SEED, BEST, cellOf, familyOfPair, lossOf, mutateSizes, ORIGINS, PARAM_SHARE, round6, startMove, stateOf, valueOf, type AdversaryStep, type Loss, type Origin, type State, type ValueRead } from "./adversary.ts";
import { entry } from "./entries.ts";

/** The name of the corpus of version 2. */
export const ADVERSARY_V2_CORPUS = "pack-adversary-v2";

/** The version of the search in the stamp of each input that version 2 makes. */
export const ADVERSARY_V2_VERSION = 2;

/** The file of the corpus of version 2. */
export const ADVERSARY_V2_FILE: string = join(import.meta.dirname, "corpora", `${ADVERSARY_V2_CORPUS}.json`);

/** The budget of each cell, in evaluations. A new cell adds its own budget, and the budget of each other cell stays. */
export const CELL_BUDGET = 400;

/** The evaluations of a cell without a better input before the search of that cell starts again from a new origin. */
export const CELL_PATIENCE = 100;

/**
 * The entries of the benchmark that no pool of `best` reads, with the reason of each. An entry that comes after the newest
 * version of the search goes here too, until a new version reads it. The composite entries are out by the rule
 * `isComposite`, because each one packs with other entries. The costs come from one pack of 60 items of `berkey-wang`
 * class `III` on 2026-11-06.
 */
export const POOL_OUT: Readonly<Record<string, string>> = Object.freeze({
  push: "It packs only a change of an earlier layout, so it has no value on a new input.",
  beam: "One pack of 60 items took 63 ms on `freeHeight`, more than 50 ms.",
  "near-rects": "One pack of 60 items took 143 to 156 ms, more than 50 ms.",
  "learned-order": "It came to the benchmark after the read of the stored rows. Item k189 adds it to the pool of the next version.",
  "phi-nlp": "One pack of 60 items took 568 to 632 ms on `freeHeight`, more than 50 ms.",
  "raster-nofit": "One pack of 60 items took 146 to 2045 ms, more than 50 ms.",
  "exact-strip": "It is an exact search that refuses 60 items.",
  "corner-points": "It came to the benchmark after the search of version 3. The next version of the search adds it to its pool.",
  "extreme-points": "It came to the benchmark after the search of version 3. The next version of the search adds it to its pool.",
  "skyline-score": "It came to the benchmark after the search of version 3. The next version of the search adds it to its pool.",
  "five-block": "It came to the benchmark after the search of version 3. The next version of the search adds it to its pool.",
  "width-reduction": "It came to the benchmark after the search of version 3. The next version of the search adds it to its pool.",
  "global-place": "It came to the benchmark after the search of version 3. The next version of the search adds it to its pool.",
  "treemap-hilbert": "It came to the benchmark after the read of the stored rows. Item k189 adds it to the pool of the next version.",
  "treemap-moore": "It came to the benchmark after the read of the stored rows. Item k189 adds it to the pool of the next version.",
  "maxrects-evolved": "It came to the benchmark after the read of the stored rows. Item k189 adds it to the pool of the next version.",
  "flex-wrap": "It came to the benchmark after the search of version 3. The next version of the search adds it to its pool.",
  "flex-grow": "It came to the benchmark after the search of version 3. The next version of the search adds it to its pool.",
  "justified-greedy": "It came to the benchmark after the search of version 3. The next version of the search adds it to its pool.",
  "justified-linear-partition": "It came to the benchmark after the search of version 3. The next version of the search adds it to its pool.",
  "justified-line-break": "It came to the benchmark after the search of version 3. The next version of the search adds it to its pool.",
  "ragged-breaks": "It came to the benchmark after the search of version 3. The next version of the search adds it to its pool.",
  "rows-stack": "It came to the benchmark after the search of version 3. The next version of the search adds it to its pool.",
  "shelf-harmonic": "It came to the benchmark after the search of version 3. The next version of the search adds it to its pool.",
  "shelf-lookahead": "It came to the benchmark after the search of version 3. The next version of the search adds it to its pool.",
  "rank-maxrects": "It came to the benchmark after the search of version 3. The next version of the search adds it to its pool.",
  "reverse-fit": "It came to the benchmark after the search of version 3. The next version of the search adds it to its pool.",
  steinberg: "It came to the benchmark after the search of version 3. The next version of the search adds it to its pool.",
  insertion: "It came to the benchmark after the search of version 3. The next version of the search adds it to its pool.",
  "grid-template": "It came to the benchmark after the search of version 3. The next version of the search adds it to its pool.",
  "treemap-shelf": "It came to the benchmark after the search of version 3. The next version of the search adds it to its pool.",
  "treemap-voronoi": "It came to the benchmark after the search of version 3. The next version of the search adds it to its pool.",
  "word-spiral": "It came to the benchmark after the search of version 3. The next version of the search adds it to its pool.",
  "masonry-differencing": "It came to the benchmark after the search of version 3. The next version of the search adds it to its pool.",
  "columns-css-balance": "It came to the benchmark after the search of version 3. The next version of the search adds it to its pool.",
  "css-grid-lanes": "It came to the benchmark after the search of version 3. The next version of the search adds it to its pool.",
  "css-grid-sparse": "It came to the benchmark after the search of version 3. The next version of the search adds it to its pool.",
  "polygon-blf": "One pack of 60 items took 142 ms on `freeHeight`, more than 50 ms.",
  "polygon-gls": "One pack of 60 items took 348 ms on `freeHeight`, more than 50 ms.",
  legalize: "It packs only a change of an earlier layout, so it has no value on a new input.",
});

/**
 * The pool of `best` for version 2, in the order of `ENTRIES`. The first entry wins a tie. The pool is frozen, because a
 * change of this list changes the stored rows.
 */
export const POOL_V2: readonly string[] = Object.freeze([
  "rows", "skyline", "shelf", "bottom-left", "best-fit", "shelf-next", "shelf-first", "shelf-best",
  "shelf-first-input", "maxrects-bssf", "maxrects-blsf", "maxrects-baf", "maxrects-bl", "maxrects-cp", "skyline-mw",
  "skyline-bl-waste", "skyline-mw-waste", "guillotine-baf-sas", "guillotine-bssf-sas-merge", "bottom-left-liu-teng",
  "best-fit-tall", "best-fit-short", "sleator", "binary-height", "masonry-shortest", "masonry-lpt",
  "columns-linear-partition", "treemap-squarified", "treemap-slice-dice", "treemap-strip", "treemap-pivot-split",
  "side-anchors-first-left",
]);

/**
 * The pool of `best` for version 3, in the order of `ENTRIES`. It has the pool of version 2 and the 8 entries that came
 * after its rows. Each new entry packs 60 items of `berkey-wang` class `III` in less than 1 ms on 2026-12-22. Each entry of the
 * benchmark that is not composite is in this list or in `POOL_OUT`. A test fails on an entry that is in neither list, so a
 * new entry needs a choice.
 */
export const POOL_V3: readonly string[] = Object.freeze([
  ...POOL_V2.slice(0, POOL_V2.indexOf("binary-height")),
  "shelf-breaks", "shelf-online", "shelf-split-fit", "shelf-floor-ceiling", "shelf-knapsack",
  ...POOL_V2.slice(POOL_V2.indexOf("binary-height"), POOL_V2.indexOf("side-anchors-first-left")),
  "treemap-pivot-middle", "treemap-pivot-size", "treemap-spiral", "side-anchors-first-left",
]);

/** A version of the search with cells: its corpus, its pairs and its pool of `best`. */
export interface SearchVersion {
  /** The version in the stamp of each input that the search makes. */
  readonly version: number;
  /** The name of the corpus. */
  readonly corpus: string;
  /** The file of the corpus. */
  readonly file: string;
  readonly pairs: readonly (readonly [string, string])[];
  readonly pool: readonly string[];
  /** The SHA-256 hash of the file. A change of the rows needs a new version of the corpus. */
  readonly sha256: string;
  /** The rows that a change of a strategy moved after the search wrote the file, each with the reason that the stored row stays. */
  readonly kept: readonly KeptRow[];
}

/**
 * A stored row that a new search does not find, because a strategy changed. The stored row stays, because its input stays
 * valid. The check `--check` accepts only the result of the search in this record. So a change of the draws still fails.
 */
export interface KeptRow {
  readonly a: string;
  readonly b: string;
  /** The name of the cell. */
  readonly cell: string;
  /** The SHA-256 hash of the line that the new search gives for the cell in the field `found`. */
  readonly line: string;
  /** The day of the record, as YYYY-MM-DD. */
  readonly date: string;
  /** The change that moved the row, and why the stored row stays. */
  readonly reason: string;
}

/** The change of a strategy that moved 3 rows of version 2. */
const OPEN_ROW_REASON = "A box with no place in a fixed size does not close the open row of the row and shelf strategies any more. The hill climb of the cell then takes other moves. The stored input stays valid.";

/** The change of the size search that moved 22 rows of version 2, all with a free width. */
const EXACT_WIDTH_REASON = "The size search does not round a width to a whole number any more. The packs of the free forms change, and the hill climb of the cell then takes other moves. The stored input stays valid.";

/** The rows of version 2 that the exact widths moved: the pair, the cell and the hash of the new line. */
const EXACT_WIDTH_ROWS: readonly (readonly [string, string, string, string])[] = [
  ["skyline", "maxrects-bl", "berkey-wang.freeAspect", "87197c8bd59df41ebcee4a266e32641019297fd9886569ace3df4ef0ac92cef4"],
  ["skyline", "maxrects-bl", "berkey-wang.freeArea", "332cae232b61602cd3e42a62ff3c57149c5e0534d5f527f977e9828d34da8006"],
  ["skyline", "maxrects-bl", "martello-vigo.freeAspect", "4f28a622dfb30401fdc32a43d63f4a41631490a4d6c016c0d1685a9ef96a7942"],
  ["skyline", "maxrects-bl", "martello-vigo.freeArea", "e85c24798f9e323e077d8f8abb161de2ce01f0ce0b66a3bdd6194c6d41b40a1e"],
  ["shelf-best", "maxrects-bl", "berkey-wang.freeArea", "7b721dd25f0e85caed35f6bb0f2d6d22485eefcf0babe38473343efe4b6fa9ce"],
  ["shelf-best", "maxrects-bl", "martello-vigo.freeArea", "cc721517a6c51195aabaced236a7ba7074f1d6bd8cfc0e1029dd80a5f3f47505"],
  ["rows", "maxrects-bl", "berkey-wang.freeAspect", "a8c145b5b2cb0344b8a742e7925e057a168c496b03fa8ed941df675c7e92201f"],
  ["rows", "maxrects-bl", "berkey-wang.freeArea", "a4566023a19dfb0fc1ff89cf236fef4637d0d49823a555b4e1e217780564919b"],
  ["rows", "maxrects-bl", "martello-vigo.freeAspect", "12794f2956b06f0b048c5b8729d15697e642c475e7bb22b741715d0f198e3d87"],
  ["rows", "maxrects-bl", "martello-vigo.freeArea", "722f321b5be365838c95f71037e5c6d1aba5801005bacde4229f01d039c1c736"],
  ["maxrects-bl", "skyline", "berkey-wang.freeAspect", "cf61f69a70d32c3e7b3221016ff35d0284e85a4b6953a571b34e5aa505614d7e"],
  ["maxrects-bl", "skyline", "berkey-wang.freeArea", "a20b8a1e4483ab3d0b47dd7e0a06ed2c71960cbb284f6d4ebb5621216ca2bad2"],
  ["maxrects-bl", "skyline", "martello-vigo.freeAspect", "6bc99947c033caaecc4a063dac4587e58c7efa58b6731cf42b986a300eb515f8"],
  ["maxrects-bl", "skyline", "martello-vigo.freeArea", "e08928d02e52f81b7fadf2f52e81bbd5d13172daa5ab3bd9a730622d74d937d9"],
  ["maxrects-bl", "restarts-maxrects-bl-k16", "berkey-wang.freeAspect", "22cd292733a596ab6afb161576ceea9d6d4b52f887710df88b7a14dbb9e30ef4"],
  ["maxrects-bl", "restarts-maxrects-bl-k16", "berkey-wang.freeArea", "3e1d6e582ee157fe57ef88ff0428767adbd51f76d74ccee705b5da951a070b35"],
  ["maxrects-bl", "restarts-maxrects-bl-k16", "martello-vigo.freeAspect", "9276df1d75e39cb1b2569e87c56e96d8e12bf52b317c0f6ce5a9cb3427a5370a"],
  ["maxrects-bl", "restarts-maxrects-bl-k16", "martello-vigo.freeArea", "0c336b05091b08ee0c3fc9f918fc8afd33772fd27996d2c117a846d0895e6239"],
  ["select-rows-bl", BEST, "berkey-wang.freeAspect", "dc5a8fc33cd2300a7292a61f5d01cfc27285c36c5cde5982b8e706aef01d9a1e"],
  ["select-rows-bl", BEST, "berkey-wang.freeArea", "9c034ad6568d7dd9e08fa3f217498d8ca4e993e01f7c26fc57291648bc36535c"],
  ["select-rows-bl", BEST, "martello-vigo.freeAspect", "ea46f2dbda83e6aea7295d84c1a3c6e56fe12e055496a3d682d0080daedcb6a4"],
  ["select-rows-bl", BEST, "martello-vigo.freeArea", "eec0e0f2185bbafef774cd5e6e272d98502148a4ace54b2517645ecf3a6bc508"],
];

/** Version 2 of the search: the 6 pairs of version 1. */
export const SEARCH_V2: SearchVersion = Object.freeze({
  version: ADVERSARY_V2_VERSION,
  corpus: ADVERSARY_V2_CORPUS,
  file: ADVERSARY_V2_FILE,
  pairs: ADVERSARY_PAIRS,
  pool: POOL_V2,
  sha256: "82428bfe066d2843c3d8eeaeb79bbb9c6e92ace75a0db3cd110114aebf71547d",
  kept: [
    { a: "select-rows-bl", b: BEST, cell: "tall-row.fixed", line: "0bb139a7172d612885b48cd9434347eae3fe3b20c1df12b0c1bc2293d7eb8735", date: "2026-12-22", reason: OPEN_ROW_REASON },
    { a: "select-rows-bl", b: BEST, cell: "berkey-wang.fixed", line: "66b366827bf9694a24e02ef7bca10ff6b42aa068ed138eb828fcb63066e57d33", date: "2026-12-22", reason: OPEN_ROW_REASON },
    { a: "select-rows-bl", b: BEST, cell: "martello-vigo.fixed", line: "9512974541bb736aaa7ea3b01863b113d6c3f2c444a3d90b264a41e564a3a0ca", date: "2026-12-22", reason: OPEN_ROW_REASON },
    ...EXACT_WIDTH_ROWS.map(([a, b, cell, line]) => ({ a, b, cell, line, date: "2026-12-22", reason: EXACT_WIDTH_REASON })),
  ],
});

/** Version 3 of the search: the pairs against `best` with the pool `POOL_V3`. The streams of the cells are the streams of version 2. */
export const SEARCH_V3: SearchVersion = Object.freeze({
  version: 3,
  corpus: "pack-adversary-v3",
  file: join(import.meta.dirname, "corpora", "pack-adversary-v3.json"),
  pairs: ADVERSARY_PAIRS.filter(([, b]) => b === BEST),
  pool: POOL_V3,
  sha256: "020e0fdef899d4de8a4f6881c505e7d25c6770dc3bd44b3920a510f2ac455766",
  kept: [],
});

/** The versions of the search that this file has. */
export const SEARCH_VERSIONS: readonly SearchVersion[] = Object.freeze([SEARCH_V2, SEARCH_V3]);

/** A cell of the search: one generator of `ORIGINS` with one container form. A generator with no form has one cell. */
export interface SearchCell {
  /** The generator of the origins of the cell. */
  readonly generator: string;
  /** The value of `containerSize` of each origin of the cell, or `undefined` for a generator with no such parameter. */
  readonly form?: string;
  /** The name of the cell: the generator, a dot and the form. The stream of the cell comes from this name. */
  readonly key: string;
}

/** This function gives the values of a dimension that the generator supports, or `undefined` for a range. */
function listOf(name: string, dimension: string): readonly (string | number)[] | undefined {
  const d = corpusFamilies.find((f) => f.name === name)?.dimensions.find((x) => x.name === dimension);
  if (d === undefined) return undefined;
  return Array.isArray(d.supported) ? (d.supported as readonly (string | number)[]) : d.values;
}

/** This function gives the cells of a list of generators: one cell for each form of `containerSize`, in the order of the list. */
export function searchCells(origins: readonly string[] = ORIGINS): SearchCell[] {
  return origins.flatMap((name): SearchCell[] => {
    const keys = Object.keys(generator(name).defaults);
    const forms = keys.includes("containerSize") ? listOf(name, "containerSize") : undefined;
    if (forms === undefined) return [{ generator: name, key: name }];
    return forms.map((form) => ({ generator: name, form: String(form), key: `${name}.${String(form)}` }));
  });
}

/** A parameter of an origin that the search changes, with its values or its range. The knobs and `containerSize` are not in it. */
interface ParamSpace {
  readonly name: string;
  readonly values?: readonly (string | number)[];
  readonly min?: number;
  readonly max?: number;
}

/** This function gives the parameters of a generator that a cell changes. The range of `count` ends at `maxCount`. */
function paramSpace(name: string, maxCount: number): ParamSpace[] {
  const family = corpusFamilies.find((f) => f.name === name);
  if (family === undefined) throw new RangeError(`The package has no family "${name}".`);
  const keys = Object.keys(generator(name).defaults);
  return family.dimensions
    .filter((d) => keys.includes(d.name) && d.name !== "containerSize")
    .map((d): ParamSpace => {
      const values = Array.isArray(d.supported) ? (d.supported as readonly (string | number)[]) : d.values;
      if (values !== undefined) return { name: d.name, values };
      if (d.name === "count") return { name: d.name, min: Math.max(1, d.min ?? 1), max: Math.min(maxCount, d.max ?? maxCount) };
      return { name: d.name, min: d.min ?? 0, max: d.max ?? 0 };
    });
}

/** This function gives a 32-bit seed for one `stablePick`. Each choice reads one number of the stream, for any length of the list. */
const pickSeed = (r: Random): number => r.int(0, 0xffff_ffff);

/** This function gives a random value of a parameter. A value of a list comes from `stablePick`, so a new value moves only the draws that it wins. */
const randomValue = (p: ParamSpace, r: Random): string | number => (p.values !== undefined ? stablePick(pickSeed(r), p.values, String) : r.int(p.min!, p.max!));

/** This function gives a random origin of a cell: random parameters, the form of the cell and a random seed. */
export function originOf(cell: SearchCell, maxCount: number, r: Random): Origin {
  const gen = generator(cell.generator);
  const params: GeneratorParams = {};
  for (const p of paramSpace(cell.generator, maxCount)) params[p.name] = randomValue(p, r);
  if (cell.form !== undefined) params["containerSize"] = cell.form;
  return { generator: cell.generator, version: gen.version, params: gen.withDefaults(params), seed: r.int(1, 999_999) };
}

/** This function changes one parameter or the seed of an origin. The form of the cell does not change. */
function mutateOrigin(origin: Origin, maxCount: number, r: Random): { origin: Origin; move: string } {
  const space = paramSpace(origin.generator, maxCount);
  const name = stablePick(pickSeed(r), [...space.map((p) => p.name), "seed"]);
  const p = space.find((x) => x.name === name);
  if (p === undefined) {
    const seed = r.int(1, 999_999);
    return { origin: { ...origin, seed }, move: `seed ${origin.seed} to ${seed}` };
  }
  const old = origin.params[p.name]!;
  let value: string | number;
  if (p.values === undefined && typeof old === "number" && r.next() < 0.5) value = Math.min(p.max!, Math.max(p.min!, old + (r.next() < 0.5 ? -1 : 1)));
  else value = randomValue(p, r);
  return { origin: { ...origin, params: { ...origin.params, [p.name]: value } }, move: `${p.name} ${old} to ${value}` };
}

/** The options of the search of one pair. */
export interface PairOptions {
  /** The entry that loses. */
  readonly a: string;
  /** The entry that wins, or `best`. */
  readonly b: string;
  /** The seed of the search. The same options give the same rows. */
  readonly seed: number;
  /** The count of evaluations of each cell. */
  readonly budget: number;
  /** The largest count of items of a candidate. */
  readonly maxCount: number;
  /** The pool of `best`. The default is the pool of the version. */
  readonly pool?: readonly string[];
  /** The version of the search. The default is `SEARCH_V2`. */
  readonly search?: SearchVersion;
}

/** The result of the search of one cell. */
export interface CellResult {
  readonly options: PairOptions;
  readonly cell: SearchCell;
  /** The count of evaluations: the budget. */
  evaluations: number;
  /** The count of candidates with a loss. */
  valid: number;
  /** The count of starts from an origin. */
  starts: number;
  /** The worst input of the cell, or `null` when no candidate has a loss. */
  worst: { input: GeneratedInput; score: Loss; origin: Origin; evaluation: number } | null;
  /** The moves from the origin of the worst input to the worst input. */
  path: AdversaryStep[];
}

/** This function gives the input file of a state of a cell, with the stamp of its version and its hash. */
export function candidateFileV2(options: PairOptions, cell: SearchCell, state: Pick<State, "container" | "sizes">): GeneratedInput {
  const family = familyOfPair(options.a, options.b);
  const { corpus, version } = options.search ?? SEARCH_V2;
  const params: GeneratorParams = { a: options.a, b: options.b, seed: options.seed, budget: options.budget, maxCount: options.maxCount, cell: cell.key };
  const file: Omit<GeneratedInput, "hash"> = {
    schema: "layout-input/1",
    id: `${corpus}/${family}/${cell.key}/s${options.seed}`,
    set: corpus,
    family,
    seed: options.seed,
    source: "made-up",
    generator: { name: ADVERSARY_NAME, version, params, seed: options.seed },
    container: state.container,
    obstacles: [],
    boxes: state.sizes.map(([w, h], i) => ({ id: `b${i}`, w, h })),
    edges: [],
  };
  return { ...file, hash: hashInput(file) };
}

/** This function gives the stream of a cell. It reads only the pair, the seed and the name of the cell. So two versions that differ only in the pool start from the same origins. */
export const cellStream = (options: PairOptions, cell: SearchCell): Random => random(`${ADVERSARY_NAME}:${ADVERSARY_V2_VERSION}:${options.a}:${options.b}:${options.seed}`).fork(cell.key);

/**
 * This function searches one cell for the input where A loses most to B. It is the hill climb of version 1 in one cell.
 *
 * - The stream of the cell comes from `cellStream`, so no other cell changes its draws.
 * - A start takes a random origin of the cell. A move changes one parameter or the seed, or one item.
 * - The search keeps a move when its loss is not less than the loss before it. After `CELL_PATIENCE` evaluations with no gain, it starts again.
 * - The search stops after `budget` evaluations of the cell. It reads no clock.
 */
export function searchCell(options: PairOptions, cell: SearchCell, read: ValueRead = valueOf): CellResult {
  const { a, b, budget, maxCount } = options;
  if (!Number.isInteger(budget) || budget < 1) throw new RangeError("The budget is a whole number of 1 or more.");
  if (!Number.isInteger(maxCount) || maxCount < 1) throw new RangeError("The largest count is a whole number of 1 or more.");
  entry(a);
  if (b !== BEST) entry(b);
  const pool = options.pool ?? (options.search ?? SEARCH_V2).pool;
  const r = cellStream(options, cell);
  const next = (): number => r.next();
  const result: CellResult = { options, cell, evaluations: 0, valid: 0, starts: 0, worst: null, path: [] };

  let current: { state: State; loss: number; path: AdversaryStep[] } | undefined;
  let stale = 0;
  const evaluate = (state: State): { file: GeneratedInput; score: Loss | undefined } => {
    const file = candidateFileV2(options, cell, state);
    const score = lossOf(a, b, file, cellOf(state), read, pool);
    result.evaluations++;
    if (score !== undefined) result.valid++;
    return { file, score };
  };
  const keepWorst = (state: State, file: GeneratedInput, score: Loss, path: AdversaryStep[]): void => {
    if (result.worst === null || score.loss > result.worst.score.loss) {
      result.worst = { input: file, score, origin: state.origin, evaluation: result.evaluations };
      result.path = path;
    }
  };

  while (result.evaluations < budget) {
    if (current === undefined || stale >= CELL_PATIENCE) {
      const origin = originOf(cell, maxCount, r);
      const state = stateOf(origin, maxCount);
      result.starts++;
      const { file, score } = evaluate(state);
      const path = [{ evaluation: result.evaluations, move: startMove(origin), loss: score?.loss ?? -Infinity }];
      current = { state, loss: score?.loss ?? -Infinity, path };
      stale = 0;
      if (score !== undefined) keepWorst(state, file, score, path);
      continue;
    }
    let state: State;
    let move: string;
    if (next() < PARAM_SHARE) {
      const changed = mutateOrigin(current.state.origin, maxCount, r);
      state = stateOf(changed.origin, maxCount);
      move = `${changed.move}, then ${startMove(changed.origin)}`;
    } else {
      const c = current.state.container;
      const changed = mutateSizes(current.state.sizes, c.w ?? Number.MAX_SAFE_INTEGER, c.fixed === "size" ? c.h : undefined, maxCount, next);
      state = { ...current.state, sizes: changed.sizes };
      move = changed.move;
    }
    const { file, score } = evaluate(state);
    if (score === undefined || score.loss < current.loss) {
      stale++;
      continue;
    }
    const gain = score.loss > current.loss;
    const path = gain ? [...current.path, { evaluation: result.evaluations, move, loss: score.loss }] : current.path;
    current = { state, loss: score.loss, path };
    stale = gain ? 0 : stale + 1;
    keepWorst(state, file, score, path);
  }
  return result;
}

/** This function gives the options of the search of a pair of the corpus. */
export const pairOptionsV2 = ([a, b]: readonly [string, string], search: SearchVersion = SEARCH_V2): PairOptions => ({ a, b, seed: ADVERSARY_SEED, budget: CELL_BUDGET, maxCount: ADVERSARY_MAX_COUNT, search });

/** This function searches each cell of a pair, in the order of the cells. */
export const searchPair = (options: PairOptions, cells: readonly SearchCell[] = searchCells(), read: ValueRead = valueOf): CellResult[] => cells.map((cell) => searchCell(options, cell, read));

/**
 * This function gives the worst row of a pair for each measure. A loss of `fill` and a loss of `gap` are not on one
 * scale. Thus the pair has one worst row for each measure of its cells.
 */
export function pairWorst(results: readonly CellResult[]): Partial<Record<Loss["measure"], CellResult>> {
  const out: Partial<Record<Loss["measure"], CellResult>> = {};
  for (const res of results) {
    if (res.worst === null) continue;
    const kept = out[res.worst.score.measure];
    if (kept === undefined || res.worst.score.loss > kept.worst!.score.loss) out[res.worst.score.measure] = res;
  }
  return out;
}

/** This function gives the line of a cell in the field `found`: the pair, the cell, the loss, the origin and the path. */
export const foundLineV2 = (result: CellResult): string => lineJson(foundRowV2(result));

/** This function gives the row of a cell result in the field `found` of the file. */
function foundRowV2(result: CellResult): Record<string, unknown> {
  const { a, b, seed, budget, maxCount } = result.options;
  const w = result.worst;
  const head = { a, b, cell: result.cell.key, seed, budget, maxCount };
  if (w === null) return { ...head, input: null, evaluations: result.evaluations, valid: result.valid, starts: result.starts };
  return {
    ...head,
    input: w.input.id,
    hash: w.input.hash,
    count: w.input.boxes.length,
    measure: w.score.measure,
    loss: round6(w.score.loss),
    valueA: round6(w.score.valueA),
    valueB: round6(w.score.valueB),
    winner: w.score.winner,
    hardA: w.score.hardA,
    origin: w.origin,
    evaluation: w.evaluation,
    evaluations: result.evaluations,
    valid: result.valid,
    starts: result.starts,
    path: result.path.map((s) => [s.evaluation, s.move, round6(s.loss)]),
  };
}

/** This function gives the line of the worst input of a cell in the field `inputs` of the file, or `undefined` with no input. */
export const inputLineV2 = (result: CellResult): string | undefined => (result.worst === null ? undefined : JSON.stringify(result.worst.input));

/** This function gives the text of the corpus file from the results of the cells, pair by pair and cell by cell. */
export function adversaryV2Text(results: readonly CellResult[], cells: readonly SearchCell[] = searchCells(), version: SearchVersion = SEARCH_V2): string {
  const inputs = results.flatMap((res) => (res.worst === null ? [] : [res.worst.input]));
  const search = { name: ADVERSARY_NAME, version: version.version, seed: ADVERSARY_SEED, budget: CELL_BUDGET, patience: CELL_PATIENCE, maxCount: ADVERSARY_MAX_COUNT, cells: cells.map((c) => c.key), pool: version.pool };
  return manifestText(
    [
      { key: "schema", value: CORPUS_MANIFEST_SCHEMA },
      { key: "corpus", value: version.corpus },
      { key: "heldOut", value: "all" },
      { key: "search", value: search },
      { key: "found", value: results.map(foundRowV2), rows: true },
      { key: "inputs", value: inputs, rows: true, style: "compact" },
    ],
    { emptyRows: "line" },
  );
}

/** The parts of a corpus file that a test reads. */
export interface AdversaryV2File {
  schema: "layout-corpus/1";
  corpus: string;
  search: { cells: string[]; pool: string[]; budget: number };
  found: Record<string, unknown>[];
  inputs: GeneratedInput[];
}

/** This function reads a corpus file. The default is the file of version 2. */
export const readAdversaryV2 = (text: string = readFileSync(ADVERSARY_V2_FILE, "utf8")): AdversaryV2File => JSON.parse(text) as AdversaryV2File;

/** This function tells what is wrong when the text is not the stored corpus. It starts no search, so a change of a strategy cannot fail it. */
export function storedRowsFaultV2(text: string, search: SearchVersion = SEARCH_V2): string | undefined {
  const hash = createHash("sha256").update(text).digest("hex");
  return hash === search.sha256 ? undefined : `The stored rows of ${search.corpus} changed: the hash is ${hash}, not ${search.sha256}.`;
}

/** This function gives the SHA-256 hash of the line of a cell in the field `found`, for the record of a kept row. */
export const foundHashV2 = (result: CellResult): string => createHash("sha256").update(foundLineV2(result)).digest("hex");

/** This function tells if the text holds the row and the input of a cell result. */
const isStored = (text: string, res: CellResult): boolean => text.includes(foundLineV2(res)) && (inputLineV2(res) === undefined || text.includes(inputLineV2(res)!));

/** This function gives the record of a kept row for the cell of a result, or `undefined`. */
const keptOf = (res: CellResult, kept: readonly KeptRow[]): KeptRow | undefined => kept.find((k) => k.a === res.options.a && k.b === res.options.b && k.cell === res.cell.key);

/**
 * This function gives a line for each record of a kept row that the search does not confirm. A record is wrong when the
 * search finds the stored row again, or when it finds a third row.
 */
export function keptRowFaults(text: string, results: readonly CellResult[], kept: readonly KeptRow[]): string[] {
  return results.flatMap((res) => {
    const record = keptOf(res, kept);
    if (record === undefined || (!isStored(text, res) && record.line === foundHashV2(res))) return [];
    return [`${record.a} to ${record.b} in ${record.cell}: the record of the kept row from ${record.date} is not the result of the search. The hash of the new line is ${foundHashV2(res)}.`];
  });
}

/**
 * This function gives a line for each cell result that the text does not hold, with the stored loss and the loss of the
 * search. A row with a record in `kept` gives no line. `keptRowFaults` checks these records.
 */
export function movedRowsV2(text: string, results: readonly CellResult[], kept: readonly KeptRow[] = []): string[] {
  const found = readAdversaryV2(text).found;
  return results
    .filter((res) => !isStored(text, res) && keptOf(res, kept) === undefined)
    .map((res) => {
      const { a, b } = res.options;
      const stored = found.find((row) => row["a"] === a && row["b"] === b && row["cell"] === res.cell.key)?.["loss"];
      return `${a} to ${b} in ${res.cell.key}: the search does not find the stored row. Stored loss ${String(stored)}, loss of the search ${res.worst === null ? "none" : round6(res.worst.score.loss)}.`;
    });
}

/** This function gives the line of a pair for the console: the worst row of each measure. */
function pairLine([a, b]: readonly [string, string], results: readonly CellResult[]): string {
  const worst = pairWorst(results);
  const parts = (["fill", "gap"] as const).flatMap((m) => {
    const res = worst[m];
    return res === undefined ? [] : [`${m} loss ${round6(res.worst!.score.loss)} in ${res.cell.key} (${res.worst!.input.boxes.length} items, winner ${res.worst!.score.winner})`];
  });
  const empty = results.filter((res) => res.worst === null).map((res) => res.cell.key);
  return `${a} to ${b}: ${parts.length === 0 ? "no input" : parts.join(", ")}${empty.length === 0 ? "" : `. No valid candidate in ${empty.join(", ")}`}`;
}

function main(): void {
  const optionOf = (name: string): string | undefined => {
    const at = process.argv.indexOf(name);
    return at === -1 ? undefined : process.argv[at + 1];
  };
  const wanted = optionOf("--version") ?? String(SEARCH_V2.version);
  const search = SEARCH_VERSIONS.find((v) => String(v.version) === wanted);
  if (search === undefined) throw new RangeError(`--version is one of ${SEARCH_VERSIONS.map((v) => v.version).join(", ")}.`);
  const stored = optionOf("--file") ?? search.file;
  if (process.argv.includes("--rows")) {
    const fault = storedRowsFaultV2(readFileSync(stored, "utf8"), search);
    console.log(fault ?? `${stored}: the stored rows did not change.`);
    if (fault !== undefined) process.exitCode = 1;
    return;
  }
  const pairAt = optionOf("--pair");
  const only = pairAt === undefined ? undefined : Number(pairAt);
  if (only !== undefined && !(Number.isInteger(only) && only >= 0 && only < search.pairs.length)) throw new RangeError(`--pair is a whole number from 0 to ${search.pairs.length - 1}.`);
  const pairs = only === undefined ? search.pairs : [search.pairs[only]!];
  const cells = searchCells();
  const results = pairs.flatMap((pair) => {
    const res = searchPair(pairOptionsV2(pair, search), cells);
    console.log(pairLine(pair, res));
    return res;
  });
  if (process.argv.includes("--report") || process.argv.includes("--check")) {
    const text = readFileSync(stored, "utf8");
    const moved = movedRowsV2(text, results);
    for (const line of moved) console.log(line);
    const faults = [...movedRowsV2(text, results, search.kept), ...keptRowFaults(text, results, search.kept)];
    if (process.argv.includes("--report")) {
      console.log(`${moved.length} of ${results.length} rows moved. A moved row is not a fault of the corpus, because the stored inputs stay valid.`);
    } else if (search.kept.length > 0) {
      // A new file differs in the kept rows, so this check reads each row and the hash of the stored file.
      for (const line of keptRowFaults(text, results, search.kept)) console.log(line);
      const rows = storedRowsFaultV2(text, search);
      if (rows !== undefined) console.log(rows);
      if (faults.length > 0 || rows !== undefined) {
        console.error(`${stored}: ${faults.length} rows moved with no record in kept of the search.`);
        process.exitCode = 1;
      } else console.log(`${moved.length} moved rows have a record: the stored rows stay. Reasons: ${[...new Set(search.kept.map((k) => k.reason))].join(" ")}`);
    } else if (moved.length > 0 || (only === undefined && text !== adversaryV2Text(results, cells, search))) {
      console.error(`${stored} is not the output of the builder. Start node bench/adversary-v2.ts --version ${search.version}.`);
      process.exitCode = 1;
    }
  } else if (only === undefined) {
    const out = optionOf("--out") ?? search.file;
    const text = adversaryV2Text(results, cells, search);
    writeFileSync(out, text);
    console.log(`${out}: ${results.length} rows of ${pairs.length} pairs, SHA-256 ${createHash("sha256").update(text).digest("hex")}`);
  }
}

if (process.argv[1]?.endsWith("adversary-v2.ts") === true) main();
