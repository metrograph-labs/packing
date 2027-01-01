// The shards of a paired time test (`docs/BENCH.md`, "The shards of a paired time test"). A large corpus in one job can come to the limit of the job.
//
// - A shard has each `count`-th input (`spreadInputs`), so each shard gets small and large inputs.
// - All arms and all rounds of an input run in one shard. So the ratio of an input compares two times of one computer.
// - `joinPaired` puts the inputs back in the order of the corpus, and calculates each statistic again from all the inputs.

import { aaId, assertPairedOrder, reportOfRows, type PairedInput, type PairedReport } from "./paired-time.ts";

/**
 * The most children of one job when the workflow gets no count of shards. A child is one arm on one input in one round.
 * A run of 30,375 children (2025 inputs, 3 arms, 5 rounds) took 120 minutes or more in 2 of 5 jobs. So 8,000 children take approximately 32 minutes.
 */
export const SHARD_CHILDREN = 8000;

/** The most shards of one run. */
export const MAX_PAIRED_SHARDS = 32;

/** The largest matrix of GitHub Actions. */
const MATRIX_LIMIT = 256;

/** One job of the workflow: the run, the shard as `<index>/<count>`, and the name of its artifact. */
export interface PairedCell {
  readonly run: number;
  readonly shard: string;
  readonly name: string;
}

/** This function gives the count of the shards of one run, from 1 to `MAX_PAIRED_SHARDS`. It is the smallest count with at most `SHARD_CHILDREN` children in a job. */
export function pairedShardCount(size: { inputs: number; arms: number; repeats: number }): number {
  const needed = Math.ceil((size.inputs * size.arms * size.repeats) / SHARD_CHILDREN);
  return Math.max(1, Math.min(MAX_PAIRED_SHARDS, needed, size.inputs));
}

/** This function gives the name of the part of one shard. With 1 shard the name is `run<n>`. Else it is `run<n>.sNN`. */
export const partName = (run: number, index: number, shards: number): string => (shards === 1 ? `run${run}` : `run${run}.s${String(index).padStart(2, "0")}`);

/** This function gives the jobs of a paired time test, one for each run and shard. */
export function pairedCells(runs: number, shards: number): PairedCell[] {
  if (!Number.isInteger(runs) || runs < 1 || runs > 9) throw new RangeError(`The runs are a whole number from 1 to 9, not ${runs}.`);
  if (!Number.isInteger(shards) || shards < 1 || shards > MAX_PAIRED_SHARDS) throw new RangeError(`The shards are a whole number from 1 to ${MAX_PAIRED_SHARDS}, not ${shards}.`);
  if (runs * shards > MATRIX_LIMIT) throw new RangeError(`The test needs ${runs * shards} jobs, above the matrix limit of ${MATRIX_LIMIT}.`);
  return Array.from({ length: runs }, (_, r) => r + 1).flatMap((run) =>
    Array.from({ length: shards }, (_, i) => ({ run, shard: `${i}/${shards}`, name: partName(run, i, shards) })),
  );
}

/** The joined report of the shards that finished, and the inputs of the shards that did not. */
export interface PairedJoin {
  /** The report over all the present inputs, or `null` when no shard finished */
  report: PairedReport | null;
  /** The ids of the inputs with no result, in the order of the corpus */
  missing: string[];
}

/**
 * This function joins the reports of the shards of one run, in the order of their index. A shard with no report is `null`.
 *
 * - `inputs` has the ids of the inputs of the run without shards, in their order. An input that is not at its place throws an `Error`.
 * - The shards have the same mode, arms, passes and context. Another value throws an `Error`.
 * - The field `env` is the computer of the first shard. Its `cpu` names each CPU model of the shards.
 */
export function joinPaired(inputs: readonly string[], shards: readonly (PairedReport | null)[]): PairedJoin {
  const rows: PairedInput[] = [];
  const missing: string[] = [];
  const count = shards.length;
  for (const [at, id] of inputs.entries()) {
    const shard = shards[at % count];
    if (shard === null || shard === undefined) {
      missing.push(id);
      continue;
    }
    const row = shard.inputs[Math.floor(at / count)];
    if (row?.id !== id) throw new Error(`The input ${id} is not at its place in the shard ${at % count}/${count}.`);
    rows.push(row);
  }
  const present = shards.filter((s) => s !== null);
  if (present.reduce((n, s) => n + s.inputs.length, 0) !== rows.length) throw new Error("A shard has more inputs than the corpus gives it.");
  const first = present[0];
  if (first === undefined) return { report: null, missing };
  const settings = (r: PairedReport): string => JSON.stringify([r.schema, r.mode, r.arms, r.passes, r.context]);
  for (const s of present) {
    assertPairedOrder(s);
    if (settings(s) !== settings(first)) throw new Error(`The shards have different settings: ${settings(first)} and ${settings(s)}.`);
  }
  const walls = present.flatMap((s) => (s.wallMs === undefined ? [] : [s.wallMs]));
  const report = reportOfRows({
    mode: first.mode,
    ...(first.context === undefined ? {} : { context: first.context }),
    env: { ...first.env, cpu: [...new Set(present.map((s) => s.env.cpu))].sort().join(" + ") },
    arms: first.arms,
    rows,
    ...(first.passes === undefined ? {} : { passes: first.passes }),
    ...(walls.length === 0 ? {} : { wallMs: walls.reduce((sum, w) => sum + w, 0) }),
  });
  report.shards = present.map((s) => ({ env: s.env, inputs: s.inputs.length, ...(s.wallMs === undefined ? {} : { wallMs: s.wallMs }) }));
  return { report, missing };
}

/** This function gives the count of the arms of a run, with the A/A arm. */
export const armCount = (ids: readonly string[], aa: boolean): number => (aa && ids[0] !== undefined && !ids.includes(aaId(ids[0])) ? ids.length + 1 : ids.length);
