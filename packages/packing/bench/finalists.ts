// The finalists of a screen on a second corpus (docs/BENCH.md, "The finalists on a second corpus").
//
//   node bench/finalists.ts --screen <screen.json> --out <dir> [--corpus pack-known-v1] [--inputs 288] [--run <id>] [--cells <dir>]
//   node bench/finalists.ts --screen <screen.json> --out <dir> --shard 0/4 [--corpus pack-known-v1] [--inputs 288]
//   node bench/finalists.ts --kept bench/fixtures/screen-finalists.json --write ../../docs/BENCH.md
//
// The inputs of a screen select its finalists, so the loss of a finalist on those inputs is too low.
// This script measures each finalist on inputs that did not select it, and ranks the finalists by that loss.
// With `--shard`, it only measures its part of the inputs. With `--cells`, it ranks the cells of the shards and packs nothing.

import { appendFileSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import type { StrategyConfig } from "@mark1russell7/layout-contract";
import { canonicalHash } from "@mark1russell7/rigor-generators";
import { bootstrapClusters, mean, spearman } from "@mark1russell7/rigor-statistics";
import { rankCells } from "@mark1russell7/strategy-search";
import { HALVING_SCHEMA, packCell, screenInputs, type Cell, type CellEnd, type Finalist, type Screen, type ScreenInput } from "./halving.ts";
import { PackGuard } from "./pack-guard.ts";
import { commitOf, optionOf, wholeOf } from "./sample-space.ts";
import { withTables } from "./scaling.ts";
import { parseShard, shardInputs } from "./shard.ts";

/** The schema of the record of the finalists. */
export const FINALISTS_SCHEMA = "packing-finalists/1";

/** The default second corpus. It has the rectangle containers of the default screen, and its items come from other generators. */
export const SECOND_CORPUS = "pack-known-v1";

/** The default count of the inputs: each input of `SECOND_CORPUS`. */
export const SECOND_INPUTS = 288;

/**
 * The largest time of one pack, in seconds. It is much more than the limit of the screen.
 * A pack of `beam` takes 4.3 seconds on a fast computer, so the limit of 5 seconds gives another loss on a slow one.
 */
export const FINALIST_SECONDS = 60;

/** This function gives the inputs that a test packs again. The first 24 inputs are one of each spec of `SECOND_CORPUS`, and the test takes those with at most 30 items. */
export const replayInputs = (inputs: readonly ScreenInput[]): readonly ScreenInput[] => inputs.slice(0, 24).filter((i) => i.nodes <= 30);

/** The first places that the record compares between the two rankings. */
export const TOP = 10;

/** The marks of the table in the document. */
export const FINALIST_MARKS = { start: "<!-- finalists: start -->", end: "<!-- finalists: end -->" } as const;

/** The interval of a mean over the inputs, at the level 0.95. It draws item sets and not inputs, because the inputs of one item set are not independent. */
export interface LossInterval {
  readonly mean: number;
  readonly low: number;
  readonly high: number;
}

/** One finalist, with its place on the second corpus and its place in the screen. */
export interface RankedFinalist {
  /** The place on the second corpus, from 1. */
  readonly rank: number;
  readonly id: string;
  readonly family: string;
  /** The mean loss on the second corpus. */
  readonly loss: number;
  /** The loss of this config minus the loss of the first place, in pairs of the same input. The first place has no value. */
  readonly behind?: LossInterval;
  /** The id of a config with a better place and the same output on each input. */
  readonly sameAs?: string;
  /** The place and the mean loss on the inputs that selected the config. */
  readonly screen: { readonly rank: number; readonly loss: number };
  readonly ends: Readonly<Partial<Record<CellEnd, number>>>;
  /** The hash of the outputs on the inputs of `replayInputs`. A test packs them again and compares it. */
  readonly outputs: string;
  readonly config: StrategyConfig;
}

/** The record of the finalists of one screen on a second corpus. */
export interface FinalistsRecord {
  readonly schema: typeof FINALISTS_SCHEMA;
  /** The id of the CI run that measured the finalists. A record of a local computer has no id. */
  readonly run?: string;
  readonly commit?: string;
  /** The screen that selected the finalists. */
  readonly screen: { readonly corpus: string; readonly seed: number; readonly inputs: number; readonly plan: string };
  readonly corpus: string;
  readonly seed: number;
  readonly inputs: number;
  /** The count of the different item sets of the inputs. It is the sample size of the intervals. */
  readonly itemSets: number;
  readonly ends: Readonly<Record<CellEnd, number>>;
  /** The rank correlation of the two losses, from -1 to 1. */
  readonly spearman: number;
  /** The count of the first `TOP` places of the screen that are also in the first `TOP` places here. */
  readonly topKept: number;
  /** The finalists, from the lowest loss on the second corpus to the highest. */
  readonly finalists: readonly RankedFinalist[];
}

const round6 = (x: number): number => Math.round(x * 1e6) / 1e6;

/**
 * This function gives the key of the item set of an input: the sizes of its items in order, as parts of the largest side.
 * The container, the seed and the scale are not in the key. `SECOND_CORPUS` has the same pieces in three containers, and the same squares at more than one scale.
 */
export function itemsKey({ input }: ScreenInput): string {
  const largest = Math.max(...input.items.map((b) => Math.max(b.w, b.h)));
  return canonicalHash(input.items.map((b) => [round6(b.w / largest), round6(b.h / largest)]).toSorted((a, b) => a[0]! - b[0]! || a[1]! - b[1]!));
}

/**
 * This function gives the ids of the inputs that have the items of an input of the screen. The container can be different.
 * For example, `pack-classes-v1` has the items of `pack-classes-free-v1` in other containers, so it is not a second corpus for that screen.
 */
export function seenInputs(screen: readonly ScreenInput[], second: readonly ScreenInput[]): string[] {
  const seen = new Set(screen.map(itemsKey));
  return second.filter((i) => seen.has(itemsKey(i))).map((i) => i.id);
}

/** The options of `rankFinalists`. */
export interface FinalistsOptions {
  readonly corpus?: string;
  readonly inputs?: number;
  readonly run?: string;
  readonly commit?: string;
  /** The cell of one finalist on one input of the second corpus. */
  readonly cell: (config: Finalist, input: ScreenInput) => Cell;
}

/**
 * This function measures the finalists of a screen on a second corpus, and ranks them by the loss there.
 *
 * - The rule of the rank is `rankCells` of `strategy-search`, the same as in the screen.
 * - It gives an `Error` when an input has the items of an input of the screen, because that input selected the finalists.
 * - It gives an `Error` when the corpus has fewer inputs than the options ask for.
 */
export function rankFinalists({ plan, finalists }: Pick<Screen, "plan" | "finalists">, { corpus = SECOND_CORPUS, inputs: count = SECOND_INPUTS, run, commit, cell }: FinalistsOptions): FinalistsRecord {
  const selected = screenInputs(plan.corpus, plan.schedule.rungs.at(-1)!, plan.seed);
  const inputs = screenInputs(corpus, count, plan.seed);
  if (inputs.length < count) throw new Error(`The corpus ${corpus} has ${inputs.length} inputs, and the options ask for ${count}.`);
  const seen = seenInputs(selected, inputs);
  if (seen.length > 0) throw new Error(`${seen.length} inputs of ${corpus} have the items of an input that selected the finalists, for example ${seen[0]}. Use another corpus.`);
  const ends: Record<CellEnd, number> = { measured: 0, broken: 0, refused: 0, slow: 0, error: 0 };
  const cells = new Map(finalists.map((f): [string, Cell[]] => [f.id, inputs.map((input) => cell(f, input))]));
  const byId = new Map(finalists.map((f) => [f.id, f]));
  const ranked = rankCells([...cells].map(([id, row]) => ({ id, cells: row })));
  const best = cells.get(ranked[0]!.id)!;
  const replay = replayInputs(inputs);
  const keys = inputs.map(itemsKey);
  const rows = ranked.map(({ id, mean: loss, sameAs }, i): RankedFinalist => {
    const f = byId.get(id)!;
    const row = cells.get(id)!;
    const own: Partial<Record<CellEnd, number>> = {};
    for (const { end } of row) {
      own[end] = (own[end] ?? 0) + 1;
      ends[end]++;
    }
    const gap = bootstrapClusters(
      row.map((c, at) => ({ key: keys[at]!, gap: c.loss - best[at]!.loss })),
      (r) => r.key,
      (rs) => mean(rs.map((r) => r.gap)),
      { runs: 2000, seed: 1 },
    );
    return {
      rank: i + 1,
      id,
      family: f.family,
      loss: round6(loss),
      ...(i === 0 ? {} : { behind: { mean: round6(gap.estimate), low: round6(gap.low), high: round6(gap.high) } }),
      ...(sameAs === undefined ? {} : { sameAs }),
      screen: { rank: f.rank, loss: f.mean },
      ends: own,
      outputs: canonicalHash(replay.map((input) => row[inputs.indexOf(input)]!.hash)),
      config: f.config,
    };
  });
  return {
    schema: FINALISTS_SCHEMA,
    ...(run === undefined ? {} : { run }),
    ...(commit === undefined ? {} : { commit }),
    screen: { corpus: plan.corpus, seed: plan.seed, inputs: selected.length, plan: plan.hash },
    corpus,
    seed: plan.seed,
    inputs: inputs.length,
    itemSets: new Set(keys).size,
    ends,
    spearman: round6(spearman(rows.map((r) => r.screen.loss), rows.map((r) => r.loss))),
    topKept: rows.slice(0, TOP).filter((r) => r.screen.rank <= TOP).length,
    finalists: rows,
  };
}

/** This function gives the Markdown text of a record, with its first `top` places. */
export function finalistsText(record: FinalistsRecord, top = 20): string {
  const { ends, screen } = record;
  const gap = (b: LossInterval | undefined): string => (b === undefined ? "" : `${b.mean.toFixed(4)} (${b.low.toFixed(4)} to ${b.high.toFixed(4)})`);
  return [
    `The ${record.finalists.length} finalists of the screen of \`${screen.corpus}\` on ${record.inputs} inputs of \`${record.corpus}\`, ${record.run === undefined ? "from a local run" : `from the run ${record.run}`}.`,
    "",
    `- The ends of the pairs: ${ends.measured} measured, ${ends.refused} refused, ${ends.slow} slow, ${ends.broken} with a broken rule and ${ends.error} errors.`,
    `- The inputs have ${record.itemSets} different item sets, and each interval draws item sets.`,
    `- The rank correlation of the two losses is ${record.spearman.toFixed(2)}.`,
    `- Of the first ${TOP} places of the screen, ${record.topKept} stay in the first ${TOP} places.`,
    "",
    "| Rank | Config | Placement | Loss | Behind the first place (95 %) | Rank in the screen | Loss in the screen |",
    "|---:|---|---|---:|---:|---:|---:|",
    ...record.finalists.slice(0, top).map((f) => `| ${f.rank} | \`${f.id}\` | ${f.family} | ${f.loss.toFixed(4)} | ${gap(f.behind)} | ${f.screen.rank} | ${f.screen.loss.toFixed(4)} |`),
    "",
  ].join("\n");
}

/** One line of a shard: the cell of a finalist on an input of the second corpus. */
export interface FinalistCell extends Cell {
  readonly id: string;
  readonly input: string;
}

/** The first line of the file of a shard: the measurement and the place of the shard in it. */
export interface ShardHead {
  /** The hash of the plan of the screen. */
  readonly plan: string;
  readonly commit?: string;
  readonly corpus: string;
  readonly inputs: number;
  /** The shard as `<index>/<count>`. */
  readonly shard: string;
}

/**
 * This function joins the files of the shards of one measurement, and gives their cells.
 * It gives an `Error` when a file is from another measurement, when a shard is not there and when two files have the same shard.
 */
export function joinCells(files: readonly string[], measurement: Omit<ShardHead, "shard">): FinalistCell[] {
  const parts = files.map((text) => text.split("\n").filter((l) => l !== "").map((l) => JSON.parse(l) as unknown));
  const shards = parts.map(([first]) => {
    const { shard, ...of } = first as ShardHead;
    if (canonicalHash(of) !== canonicalHash(measurement)) throw new Error(`The shard ${shard} is from another measurement: ${JSON.stringify(of)}, not ${JSON.stringify(measurement)}.`);
    return shard;
  });
  const count = shards[0] === undefined ? 1 : parseShard(shards[0]).count;
  const want = Array.from({ length: count }, (_, i) => `${i}/${count}`);
  if (shards.toSorted().join() !== want.toSorted().join()) throw new Error(`The shards are ${shards.join(", ")}, and the measurement needs ${want.join(", ")}. Measure them in an empty folder.`);
  return parts.flatMap(([, ...lines]) => lines as FinalistCell[]);
}

/** This function gives the cells of the shards to `rankFinalists`. A pair that no shard measured gives an `Error`, and a pair that is there two times also. */
export function cellsOf(lines: readonly FinalistCell[]): FinalistsOptions["cell"] {
  const byPair = new Map(lines.map((line) => [`${line.id}|${line.input}`, line]));
  if (byPair.size !== lines.length) throw new Error(`The shards have ${lines.length - byPair.size} pairs two times.`);
  return (config, input) => {
    const line = byPair.get(`${config.id}|${input.id}`);
    if (line === undefined) throw new Error(`No shard has the config ${config.id} on the input ${input.id}.`);
    return line;
  };
}

// ---- The command line ----

/** This function packs one pair with the limit of `FINALIST_SECONDS`. The guard stops a pack with no end, because the screen did not test these inputs. */
export const packFinalist = (config: Finalist, input: ScreenInput, guard?: PackGuard): Cell => packCell(config, input, guard, undefined, FINALIST_SECONDS);

/** This function measures the finalists of a screen, or writes the table of a kept record. It gives the exit code. */
export function finalistsMain(argv: readonly string[]): number {
  const kept = optionOf(argv, "--kept");
  if (kept !== undefined) {
    const doc = optionOf(argv, "--write");
    if (doc === undefined) throw new Error("The option --kept needs --write <document>.");
    const record = JSON.parse(readFileSync(resolve(kept), "utf8")) as FinalistsRecord;
    writeFileSync(doc, withTables(readFileSync(doc, "utf8"), finalistsText(record), FINALIST_MARKS));
    return 0;
  }
  const file = optionOf(argv, "--screen");
  const out = optionOf(argv, "--out");
  if (file === undefined || out === undefined) throw new Error("Start the script with --screen <screen.json> and --out <dir>. docs/BENCH.md gives the options.");
  const screen = JSON.parse(readFileSync(resolve(file), "utf8")) as Screen;
  if (screen.schema !== HALVING_SCHEMA) throw new Error(`The screen has the schema ${String(screen.schema)}, not ${HALVING_SCHEMA}.`);
  const corpus = optionOf(argv, "--corpus") ?? SECOND_CORPUS;
  const run = optionOf(argv, "--run");
  const commit = commitOf(argv);
  const inputs = wholeOf(argv, "--inputs", SECOND_INPUTS);
  const measurement = { plan: screen.plan.hash, ...(commit === undefined ? {} : { commit }), corpus, inputs };
  const guard = new PackGuard();
  mkdirSync(resolve(out), { recursive: true });
  const part = optionOf(argv, "--shard");
  if (part !== undefined) {
    const shard = parseShard(part);
    const cells = join(out, `cells-${shard.index}.jsonl`);
    writeFileSync(cells, `${JSON.stringify({ ...measurement, shard: part } satisfies ShardHead)}\n`);
    // A block of 72 inputs has 3 inputs of each spec, so the shards have about the same work
    for (const input of shardInputs(screenInputs(corpus, inputs, screen.plan.seed), shard)) {
      for (const f of screen.finalists) appendFileSync(cells, `${JSON.stringify({ id: f.id, input: input.id, ...packFinalist(f, input, guard) } satisfies FinalistCell)}\n`);
    }
    guard.close();
    return 0;
  }
  const from = optionOf(argv, "--cells");
  const files = from === undefined ? undefined : readdirSync(from).filter((name) => /^cells-\d+\.jsonl$/.test(name)).map((name) => readFileSync(join(from, name), "utf8"));
  const record = rankFinalists(screen, {
    corpus,
    ...(run === undefined ? {} : { run }),
    ...(commit === undefined ? {} : { commit }),
    inputs,
    cell: files === undefined ? (config, input) => packFinalist(config, input, guard) : cellsOf(joinCells(files, measurement)),
  });
  guard.close();
  const text = finalistsText(record);
  writeFileSync(join(out, "finalists.json"), `${JSON.stringify(record, null, 1)}\n`);
  writeFileSync(join(out, "finalists.md"), text);
  process.stdout.write(text);
  // An error or a broken rule of a config is a fault of the code, so the exit code names it
  return record.ends.error + record.ends.broken > 0 ? 1 : 0;
}

if (import.meta.main) {
  try {
    process.exitCode = finalistsMain(process.argv.slice(2));
  } catch (error) {
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
    process.exitCode = 2;
  }
}
