// The trainer of the table of `select` (`docs/BENCH.md`, "The training of the table of select"). It fits the table and the wins of
// each leaf from the records of `rows` and `maxrects-bl` on the training corpora, and it scores the table on the test corpora.
//
//   node bench/select-train.ts --train <run folder>=<id> [...] --test <run folder>=<id> [...] [--write] [--summary <file>]
//
// With --write, the script changes the generated parts of `src/select-table.ts`, `bench/snapshot.ts` and `docs/PACKER.md`, the
// training samples of `bench/fixtures/select-train.json`, and it adds a changeset. Without --write, it only tells the result.
// The script does not read the clock, so the same records give the same files.

import { appendFileSync, readFileSync, writeFileSync } from "node:fs";
import { SELECT_MAX_DEPTH, SELECT_MEMBERS, SELECT_TABLE, SPREAD_THRESHOLDS, selectLeaf, type SelectFeatures, type SelectNode } from "@mark1russell7/packing";
import { featuresOfRun, pairWins, readRun, tableLeaves, type LeafWins, type SnapshotRecord } from "./snapshot.ts";

/** One training input: its features, and the value `true` when `maxrects-bl` wins against `rows` */
export interface SelectSample extends SelectFeatures {
  win: boolean;
}

/** One test of a node: a flag feature, or a number feature with its threshold */
type SelectTest = { feature: "count" | "spread"; below: number } | { feature: "rect" };

/**
 * The tests that a branch can use, in the order that decides a tie. The thresholds are values that other code uses: the ends of the
 * bands of `countCell`, and `SPREAD_THRESHOLDS`. So a table holds no threshold that fits only the noise of one run.
 */
export const TRAIN_TESTS: readonly SelectTest[] = Object.freeze([
  ...[4, 32, 317, 3163].map((below) => ({ feature: "count" as const, below })),
  ...[SPREAD_THRESHOLDS.identical, SPREAD_THRESHOLDS.uniform].map((below) => ({ feature: "spread" as const, below })),
  { feature: "rect" as const },
]);

/** A leaf with fewer training inputs than this count does not get its own split. */
export const MIN_LEAF_INPUTS = 10;

/** This function tells if the features take the branch `yes` of a test. */
const goes = (test: SelectTest, f: SelectFeatures): boolean => ("below" in test ? f[test.feature] < test.below : f[test.feature]);

/** A fitted branch: its node with no leaf numbers, the count of its right picks and the count of its leaves */
interface Fit {
  node: SelectNode;
  right: number;
  leaves: number;
}

/** This function gives the best single leaf. A leaf picks `maxrects-bl` when it wins on more than half of the inputs. */
function leafOf(samples: readonly SelectSample[]): Fit {
  const wins = samples.filter((s) => s.win).length;
  const pick = wins * 2 > samples.length ? 1 : 0;
  return { node: { leaf: 0, pick }, right: pick === 1 ? wins : samples.length - wins, leaves: 1 };
}

/** This function gives the branch with the most right picks, over each tree of at most `depth` tests. A tie takes fewer leaves, then the first test. */
function bestBranch(samples: readonly SelectSample[], depth: number): Fit {
  let best = leafOf(samples);
  if (depth === 0) return best;
  for (const test of TRAIN_TESTS) {
    const inside = samples.filter((s) => goes(test, s));
    const outside = samples.filter((s) => !goes(test, s));
    if (inside.length < MIN_LEAF_INPUTS || outside.length < MIN_LEAF_INPUTS) continue;
    const yes = bestBranch(inside, depth - 1);
    const no = bestBranch(outside, depth - 1);
    const right = yes.right + no.right;
    const leaves = yes.leaves + no.leaves;
    if (right > best.right || (right === best.right && leaves < best.leaves)) best = { node: { ...test, yes: yes.node, no: no.node } as SelectNode, right, leaves };
  }
  return best;
}

/** This function gives a table with its leaves numbered from 0, in the order of a walk: `yes` before `no`. */
function numbered(node: SelectNode, next: { leaf: number }): SelectNode {
  if ("leaf" in node) return { leaf: next.leaf++, pick: node.pick };
  const yes = numbered(node.yes, next);
  return { ...node, yes, no: numbered(node.no, next) };
}

/**
 * This function fits the table of `select`: the tree with the most right picks on the training inputs, over all trees of `TRAIN_TESTS`.
 *
 * - The root is always the test `fixed`, because `pack` without a strategy reads only the branch of a fixed size (`PACK_DEFAULT_TABLE`).
 * - A path has at most `SELECT_MAX_DEPTH` tests, and each leaf has `MIN_LEAF_INPUTS` inputs or more.
 * - It throws a `RangeError` when one of the two container kinds has too few inputs.
 */
export function trainSelectTable(samples: readonly SelectSample[]): SelectNode {
  const fixed = samples.filter((s) => s.fixed);
  const free = samples.filter((s) => !s.fixed);
  if (Math.min(fixed.length, free.length) < MIN_LEAF_INPUTS) throw new RangeError(`The training needs ${MIN_LEAF_INPUTS} inputs or more of a fixed size and of a free size, not ${fixed.length} and ${free.length}.`);
  const depth = SELECT_MAX_DEPTH - 1;
  return numbered({ feature: "fixed", yes: bestBranch(fixed, depth).node, no: bestBranch(free, depth).node }, { leaf: 0 });
}

/** This function counts the inputs and the wins of `maxrects-bl` in each leaf of a table. */
export function winsOfTable(samples: readonly SelectSample[], table: SelectNode): LeafWins {
  const out: LeafWins = new Map(tableLeaves(table).map((l) => [l.leaf, { wins: 0, of: 0 }]));
  for (const s of samples) {
    const t = out.get(selectLeaf(s, table).leaf)!;
    t.of++;
    if (s.win) t.wins++;
  }
  return out;
}

/** The score of a table on some inputs */
export interface TableScore {
  inputs: number;
  /** The share of the inputs where the pick is the better member */
  right: number;
  /** The mean fill of the pick, of `rows` and of the better member of each input */
  fill: { pick: number; rows: number; best: number };
}

/** One scored input: its sample and the fills of `rows` and `maxrects-bl` */
export interface ScoredSample extends SelectSample {
  fills: readonly [number, number];
}

/** This function scores a table: the right picks, and the mean fill between `rows` for each input and the better member for each input. */
export function scoreTable(samples: readonly ScoredSample[], table: SelectNode): TableScore {
  const mean = (value: (s: ScoredSample) => number): number => (samples.length === 0 ? NaN : samples.reduce((sum, s) => sum + value(s), 0) / samples.length);
  const pickOf = (s: ScoredSample): number => selectLeaf(s, table).pick;
  return {
    inputs: samples.length,
    right: mean((s) => ((pickOf(s) === 1) === s.win ? 1 : 0)),
    fill: { pick: mean((s) => s.fills[pickOf(s)]!), rows: mean((s) => s.fills[0]), best: mean((s) => s.fills[s.win ? 1 : 0]) },
  };
}

/** This function gives the training inputs of a run: each input that both members measured. */
export function samplesOf(records: readonly SnapshotRecord[], featuresOf: (input: string) => SelectFeatures): ScoredSample[] {
  return pairWins(records, "rows", "maxrects-bl").map(({ input, win, fills }) => ({ ...featuresOf(input), win, fills }));
}

/** The text of a fixture of training inputs: the corpora, each with the rows `[count, fixed, rect, spread, win]` */
export type SampleRows = Readonly<Record<string, readonly (readonly number[])[]>>;

/** This function gives the compact rows of the training inputs. The spread has 4 decimals. */
export function rowsOfSamples(samples: readonly SelectSample[]): number[][] {
  return samples.map((s) => [s.count, s.fixed ? 1 : 0, s.rect ? 1 : 0, Math.round(s.spread * 1e4) / 1e4, s.win ? 1 : 0]);
}

/** This function reads the training inputs from the rows of a fixture. */
export function samplesOfRows(rows: SampleRows): SelectSample[] {
  return Object.values(rows)
    .flat()
    .map(([count, fixed, rect, spread, win]) => ({ count: count!, fixed: fixed === 1, rect: rect === 1, spread: spread!, win: win === 1 }));
}

/** This function replaces the text between the lines `begin` and `end` of a generated part. It throws when the text does not have one such part. */
export function replacePart(text: string, name: string, body: string, comment: readonly [string, string] = ["// ", ""]): string {
  const begin = `${comment[0]}select-train:begin ${name}${comment[1]}\n`;
  const end = `${comment[0]}select-train:end ${name}${comment[1]}\n`;
  const from = text.indexOf(begin);
  const to = text.indexOf(end);
  if (from < 0 || to < from || text.indexOf(begin, from + 1) >= 0) throw new Error(`The file has no part "${name}", or more than one.`);
  return text.slice(0, from + begin.length) + body + text.slice(text.lastIndexOf("\n", to) + 1);
}

/** This function writes the source of `SELECT_TABLE`. A comment gives the wins of each leaf. */
export function tableText(table: SelectNode, wins: LeafWins): string {
  const lines: string[] = ["export const SELECT_TABLE: SelectNode = Object.freeze({"];
  const inside = (node: Exclude<SelectNode, { leaf: number }>, pad: string): void => {
    lines.push(`${pad}feature: ${JSON.stringify(node.feature)},`);
    if ("below" in node) lines.push(`${pad}below: ${node.below},`);
    for (const branch of ["yes", "no"] as const) {
      const child = node[branch];
      if ("leaf" in child) {
        const w = wins.get(child.leaf)!;
        lines.push(`${pad}// ${SELECT_MEMBERS[child.pick]!.id}: maxrects-bl has ${w.wins} wins of ${w.of}.`, `${pad}${branch}: { leaf: ${child.leaf}, pick: ${child.pick} },`);
      } else {
        lines.push(`${pad}${branch}: {`);
        inside(child, `${pad}  `);
        lines.push(`${pad}},`);
      }
    }
  };
  if ("leaf" in table) throw new RangeError("The table of select needs one test or more.");
  inside(table, "  ");
  lines.push("} satisfies SelectNode) as SelectNode;", "");
  return lines.join("\n");
}

/** This function writes the rows of `SELECT_LEAF_WINS`. */
export function winsText(table: SelectNode, wins: LeafWins): string {
  return tableLeaves(table)
    .map(({ leaf }) => `  { leaf: ${leaf}, wins: ${wins.get(leaf)!.wins}, of: ${wins.get(leaf)!.of} },\n`)
    .join("");
}

/** This function writes the rows of the table of `docs/PACKER.md`. */
export function docsText(table: SelectNode, wins: LeafWins): string {
  const words = (test: string, yes: boolean): string => (test === "fixed" ? (yes ? "fixed" : "free") : test === "rect" ? (yes ? "a rectangle" : "another shape") : yes ? test : `${test.replace(" below ", " ")} or more`);
  const rows = tableLeaves(table).map((l) => `| ${l.leaf} | ${l.path.map((p) => words(p.test, p.yes)).join(", ")} | \`${SELECT_MEMBERS[l.pick]!.id}\` | ${wins.get(l.leaf)!.wins} of ${wins.get(l.leaf)!.of} |\n`);
  return `\n| Leaf | Path | Pick | Wins of \`maxrects-bl\` in the training records |\n|---:|---|---|---:|\n${rows.join("")}\n`;
}

/** This function tells if two tables have the same tests, thresholds, leaves and picks. */
export const sameTable = (a: SelectNode, b: SelectNode): boolean => JSON.stringify(tableLeaves(a)) === JSON.stringify(tableLeaves(b));

/**
 * This function writes the changeset of a training run. A new table changes the outputs of `select` and of `pack`, so it is a break:
 * a MINOR version before 1.0. New counts with the same table change no output, so they are a PATCH version.
 */
export function changesetText(changed: boolean, runs: readonly string[]): string {
  const from = `The training runs are ${runs.join(" and ")}.`;
  const text = changed
    ? `The strategy \`select\` and \`pack\` without a strategy have a new decision table. Their layouts can change. ${from}`
    : `The training counts in the comments of \`SELECT_TABLE\` are new. The table and each layout stay the same. ${from}`;
  return `---\n"@mark1russell7/packing": ${changed ? "minor" : "patch"}\n---\n\n${text}\n`;
}

/** This function writes the report of a training run: the leaves, and the score of the old and the new table on each corpus. */
export function trainMarkdown(table: SelectNode, wins: LeafWins, scores: readonly { name: string; samples: readonly ScoredSample[] }[]): string {
  const three = (x: number): string => x.toFixed(4);
  const lines = [`### The table of select: ${sameTable(table, SELECT_TABLE) ? "no change of the table" : "a new table"}`, docsText(table, wins)];
  lines.push("| Corpus | Table | Inputs | Right picks | Mean fill | Mean fill of `rows` | Mean fill of the better member |", "|---|---|---:|---:|---:|---:|---:|");
  for (const { name, samples } of scores) {
    for (const [label, t] of [["committed", SELECT_TABLE], ["trained", table]] as const) {
      const s = scoreTable(samples, t);
      lines.push(`| \`${name}\` | ${label} | ${s.inputs} | ${three(s.right)} | ${three(s.fill.pick)} | ${three(s.fill.rows)} | ${three(s.fill.best)} |`);
    }
  }
  return `${lines.join("\n")}\n`;
}

/** This function starts the training from the arguments of the command line. */
export function selectTrainMain(argv: readonly string[]): void {
  const specs = (name: string): { corpus: string; run: string; samples: ScoredSample[] }[] =>
    argv.flatMap((a, i) => {
      if (a !== name) return [];
      const spec = argv[i + 1] ?? "";
      const at = spec.lastIndexOf("=");
      if (at <= 0 || !/^\d+$/.test(spec.slice(at + 1))) throw new Error(`Each ${name} must be <run folder>=<run id>, not "${spec}".`);
      const data = readRun(spec.slice(0, at));
      return [{ corpus: data.run.corpus, run: spec.slice(at + 1), samples: samplesOf(data.records, featuresOfRun(data.run.corpus, data.specs, data.records)) }];
    });
  const train = specs("--train").toSorted((a, b) => (a.corpus < b.corpus ? 1 : -1));
  const tests = specs("--test");
  if (train.length === 0) throw new Error("Start the training with: node bench/select-train.ts --train <run folder>=<id> [...] --test <run folder>=<id> [...] [--write] [--summary <file>]");
  const samples = train.flatMap((t) => t.samples);
  const table = trainSelectTable(samples);
  const wins = winsOfTable(samples, table);
  const report = trainMarkdown(table, wins, [...train, ...tests].map((t) => ({ name: t.corpus, samples: t.samples })));
  console.log(report);
  const summary = argv[argv.indexOf("--summary") + 1];
  if (argv.includes("--summary") && summary !== undefined) appendFileSync(summary, report);
  if (!argv.includes("--write")) return;
  const change = (file: string, next: (text: string) => string): boolean => {
    const url = new URL(file, import.meta.url);
    const text = readFileSync(url, "utf8");
    const out = next(text);
    if (out !== text) writeFileSync(url, out);
    return out !== text;
  };
  const changes = [
    change("../src/select-table.ts", (t) => replacePart(t, "table", tableText(table, wins))),
    change("./snapshot.ts", (t) => replacePart(t, "wins", winsText(table, wins))),
    change("../../../docs/PACKER.md", (t) => replacePart(t, "table", docsText(table, wins), ["<!-- ", " -->"])),
  ];
  if (!changes.includes(true)) {
    console.log("The records give the committed table and the committed wins, so no file changes.");
    return;
  }
  writeFileSync(new URL("./fixtures/select-train.json", import.meta.url), fixtureText(Object.fromEntries(train.map((t) => [t.corpus, rowsOfSamples(t.samples)]))));
  writeFileSync(new URL("../../../.changeset/select-table.md", import.meta.url), changesetText(!sameTable(table, SELECT_TABLE), train.map((t) => `${t.run} (\`${t.corpus}\`)`)));
}

/** This function writes a fixture with one line for each corpus. */
export function fixtureText(rows: SampleRows): string {
  return `{\n${Object.entries(rows)
    .map(([corpus, list]) => `  ${JSON.stringify(corpus)}: ${JSON.stringify(list)}`)
    .join(",\n")}\n}\n`;
}

if (process.argv[1]?.endsWith("select-train.ts") === true) selectTrainMain(process.argv.slice(2));
