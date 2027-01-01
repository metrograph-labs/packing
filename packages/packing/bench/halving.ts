// The screen of 1,000 configs by successive halving (docs/BENCH.md, "The screen by halving").
//
//   node bench/halving.ts plan --out <dir> [--corpus pack-classes-free-v1] [--configs 1008] [--seed 1] [--max-shards 24] [--target-minutes 20]
//   node bench/halving.ts run --plan <plan.json> --shard 0/24 --out <dir>
//   node bench/halving.ts join --plan <plan.json> --out <dir> <shard dir>...
//
// The grammar of `packSpace` gives the configs. Each group of configs halves alone, so one CI matrix holds the whole screen.
// The groups come from the plan and not from the shards. Thus the count of the jobs does not change the result.

import { appendFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { configId, enumerateSpace, type StrategyConfig, type StrategySpace } from "@mark1russell7/layout-contract";
import { checkHard, corpus, DEFAULT_TOLERANCE, outputHash, packSpace, round3, toPackInput, type PackInput, type PackOutput } from "@mark1russell7/packing";
import { runCost, type CostCells, type CostProbe, type RunCost } from "@mark1russell7/rigor-bench";
import { canonicalHash, random } from "@mark1russell7/rigor-generators";
import { GAP_TO_BOUND } from "./gap-to-bound.ts";
import { PackGuard } from "./pack-guard.ts";
import { SHORT_MS } from "./run-cost.ts";
import { hasClockLimit, pairValues, parseCorpus } from "./run.ts";
import { commitOf, envOf, FAMILY_STAGE, firstPackWithin, optionOf, SEARCH_STAGE, SLOW_PAIR, wholeOf } from "./sample-space.ts";
import { parseShard, shardInputs, type Shard } from "./shard.ts";

/** The schema of a plan, of the lines of a shard and of a joined screen. */
export const HALVING_SCHEMA = "packing-halving/1";

/** The count of the groups. It is also the largest count of the jobs, because a job packs one group or more. */
export const GROUPS = 24;

/** The configs of a screen: 42 in each group, more than 1,000 together. */
export const DEFAULT_CONFIGS = 1008;

/** The configs of each family in the draw: a placement option, or a search over orders. */
export const FAMILY_CONFIGS = 64;

/** The packs of one pair: the pack of the guard and the pack of the measures. */
export const PACKS_OF_PAIR = 2;

/** The largest time of one pack, in seconds. A slower pack gets the loss 1. */
export const PACK_SECONDS = 5;

/** The configs of each family in the pilot. The configs of one family can differ by 100 times in their time, so one config is not sufficient. */
export const PILOT_CONFIGS = 5;

/**
 * The minutes of a job for each minute of packs in its cost. The later rungs keep the better configs, and these are slower than the mean config.
 * A shard of 2 groups took 1.02 minutes on 2026-12-22, and its cost with the factor 1 was 0.37 minutes.
 */
export const OVERHEAD = 2.8;

/** The schedule of a screen. Rung `r` compares the live configs on the first `rungs[r]` inputs. */
export interface Schedule {
  readonly rungs: readonly number[];
  /** Each rung keeps one of `eta` configs. */
  readonly eta: number;
  /** A group keeps this count of configs or more. */
  readonly keep: number;
}

/** The default schedule. Each rung has 2 times the inputs of the rung before it and one half of the configs, so the rungs cost about the same. */
export const DEFAULT_SCHEDULE: Schedule = Object.freeze({ rungs: Object.freeze([4, 8, 16, 32, 64]), eta: 2, keep: 3 });

/** This function gives the count of the live configs at the start of each rung, for a group of `n` configs. */
export function liveCounts(n: number, { rungs, eta, keep }: Schedule): number[] {
  let live = n;
  return rungs.map((_, r) => (live = r === 0 ? n : Math.min(live, Math.max(keep, Math.ceil(live / eta)))));
}

/** This function throws a `RangeError` for a schedule with rungs that do not increase, an `eta` of 1 or less, or a `keep` below 1. */
export function checkSchedule({ rungs, eta, keep }: Schedule, inputs: number): void {
  if (rungs.length === 0 || rungs.some((n, i) => !Number.isInteger(n) || n <= (rungs[i - 1] ?? 0))) throw new RangeError(`The rungs are whole numbers above 0 that increase, not ${rungs.join(", ")}.`);
  if (rungs.at(-1)! > inputs) throw new RangeError(`The last rung has ${rungs.at(-1)} inputs, and the corpus has ${inputs}.`);
  if (!(eta > 1)) throw new RangeError(`The value of eta is more than 1, not ${eta}.`);
  if (!Number.isInteger(keep) || keep < 1) throw new RangeError(`A group keeps 1 config or more, not ${keep}.`);
}

/** One config of a screen, with its id and its family: the placement option, or the search of the stage `local-search`, for example `local-search.tabu`. */
export interface ScreenConfig {
  readonly id: string;
  readonly family: string;
  readonly config: StrategyConfig;
}

/**
 * This function draws `n` configs with different ids from a space. No config has a `combine` option.
 *
 * - Each placement option is a family, and each search of the stage `local-search` is a family. The families take turns.
 * - A family has a seeded sample of `FAMILY_CONFIGS` configs. In a sample, the options of each stage have equal shares.
 * - The full grid of `packSpace` has more configs than `enumerateSpace` permits: the order rules, the passes and the compactions multiply.
 * - A config with a clock limit is not in the draw, because its output can change each time.
 * - A draw with fewer than `n` configs gives a `RangeError`.
 */
export function drawConfigs(space: StrategySpace, n: number, seed: number): ScreenConfig[] {
  const idsOf = (stage: string): string[] => (space.stages.find((s) => s.name === stage)?.options ?? []).filter((o) => o.identity !== true).map((o) => o.id);
  const familyOf = (family: string, fixed: Readonly<Record<string, string>>): { family: string; configs: StrategyConfig[] } => {
    const sample = enumerateSpace(space, { mode: "sample", n: FAMILY_CONFIGS, seed, draw: "walk", fixed }).filter((config) => !hasClockLimit(config));
    return { family, configs: random(seed).fork(family).shuffle([...new Map(sample.map((config) => [configId(space, config), config])).values()]) };
  };
  const placements = idsOf(FAMILY_STAGE);
  const searches = idsOf(SEARCH_STAGE);
  const most = (placements.length + searches.length) * FAMILY_CONFIGS;
  if (most < n) throw new RangeError(`The draw has at most ${most} configs, and the screen needs ${n}.`);
  const queues = [
    ...placements.map((id) => familyOf(id, { [FAMILY_STAGE]: id, [SEARCH_STAGE]: "none" })),
    ...searches.map((id) => familyOf(`${SEARCH_STAGE}.${id}`, { [SEARCH_STAGE]: id })),
  ];
  const total = queues.reduce((sum, q) => sum + q.configs.length, 0);
  if (total < n) throw new RangeError(`The draw has ${total} configs, and the screen needs ${n}.`);
  const out: ScreenConfig[] = [];
  for (let turn = 0; out.length < n; turn++) {
    for (const { family, configs } of queues) {
      const config = configs[turn];
      if (config !== undefined && out.length < n) out.push({ id: configId(space, config), family, config });
    }
  }
  return out;
}

/** This function deals items to groups in turn. The items of a list that takes turns between families thus give each group a mix. */
export function dealGroups<T>(items: readonly T[], groups: number): T[][] {
  return Array.from({ length: groups }, (_, g) => items.filter((_x, i) => i % groups === g));
}

/** One input of a screen. */
export interface ScreenInput {
  readonly id: string;
  readonly nodes: number;
  readonly input: PackInput;
  readonly seed: number;
}

/**
 * This function gives the first `n` inputs of a screen. The specs of the corpus take turns in a seeded order.
 * So the first inputs, which decide most of the drops, come from different specs.
 */
export function screenInputs(name: string, n: number, seed: number): ScreenInput[] {
  const file = join(dirname(fileURLToPath(import.meta.url)), "corpora", `${name}.json`);
  if (!/^[a-z0-9][a-z0-9.-]*$/.test(name)) throw new Error(`The corpus name "${name}" has other characters than a-z, 0-9, dot and hyphen.`);
  const c = parseCorpus(readFileSync(file, "utf8"), name);
  const { inputs } = corpus(c.corpus, c.specs);
  // The inputs of one spec come one after the other, in the order of the seeds
  let at = 0;
  const specs = c.specs.map((s) => inputs.slice(at, (at += s.seeds.length)));
  const order = random(seed).fork("inputs").shuffle(specs);
  const longest = Math.max(...order.map((s) => s.length));
  const out: ScreenInput[] = [];
  for (let turn = 0; turn < longest && out.length < n; turn++) {
    for (const spec of order) {
      const f = spec[turn];
      if (f !== undefined && out.length < n) out.push({ id: f.id, nodes: f.boxes.length + (f.obstacles?.length ?? 0), input: toPackInput(f), seed: f.seed });
    }
  }
  return out;
}

/** The end of one pair. The word `measured` tells that the pack gave an output that keeps each hard rule. */
export type CellEnd = "measured" | "broken" | "refused" | "slow" | "error";

/** The result of one config on one input. */
export interface Cell {
  /** The loss, from 0 (the bound) to 1. A pair that is not `measured` has the loss 1. */
  readonly loss: number;
  readonly end: CellEnd;
  /** The hash of the output, or `null` for a pair with no output. */
  readonly hash: string | null;
  /** The time of one pack, in milliseconds. */
  readonly ms: number;
}

/**
 * This function gives the loss of an output: the distance of its fill from the bound, plus the share of the overflow above its bound.
 * The largest loss is 1. An output that breaks a hard rule gets the loss 1.
 */
export function lossOf(input: PackInput, output: PackOutput): { readonly loss: number; readonly end: CellEnd } {
  const broken = Object.values(checkHard(input, output, DEFAULT_TOLERANCE)).some((n) => n > 0);
  if (broken) return { loss: 1, end: "broken" };
  const values = pairValues(input, output, [0], undefined);
  return { loss: Math.min(1, (values[GAP_TO_BOUND] ?? 1) + (values["pack.overflow.excessArea"] ?? 0)), end: "measured" };
}

/** This function packs one pair with the hard cap of a guard, and gives its cell. An error of a config is a cell, so it does not stop a group. */
export function packCell(config: ScreenConfig, at: ScreenInput, guard: PackGuard | undefined, clock: () => number = () => performance.now(), seconds = PACK_SECONDS): Cell {
  // `firstPackWithin` reads the clock before and after the pack in this thread, and the pack of the guard is not in this time
  const reads: number[] = [];
  const read = (): number => {
    const now = clock();
    reads.push(now);
    return now;
  };
  const ms = (): number => (reads.length < 2 ? 0 : round3(reads.at(-1)! - reads[0]!));
  try {
    const first = firstPackWithin(at.input, config.config, at.seed, read, seconds, guard);
    if (typeof first === "string") return { loss: 1, end: first === SLOW_PAIR ? "slow" : "refused", hash: null, ms: first === SLOW_PAIR ? seconds * 1000 : 0 };
    return { ...lossOf(at.input, first), hash: outputHash(first), ms: ms() };
  } catch {
    return { loss: 1, end: "error", hash: null, ms: ms() };
  }
}

/** The rung of one config: the last rung that measured it, its mean loss there, and its place in the group. */
export interface Standing {
  readonly id: string;
  /** The index of the last rung that measured the config. */
  readonly rung: number;
  readonly inputs: number;
  readonly mean: number;
  /** The id of a config of the group with the same output on each input of that rung, and with an earlier place. */
  readonly sameAs?: string;
}

/** The result of a group. */
export interface HalvingResult {
  /** The configs that finished the last rung, from the best to the worst. */
  readonly live: readonly Standing[];
  /** The dropped configs, in the order of the drops. */
  readonly drops: readonly Standing[];
  readonly cells: number;
}

/**
 * This function halves one group of configs. A cell is measured one time, and each later rung uses it again.
 *
 * - The rank of a rung is the mean loss. A tie goes to the config with the first id in the text order.
 * - A config whose outputs are all equal to the outputs of a better place goes after each config with its own outputs. So a copy does not take a place of the next rung.
 */
export function halve(ids: readonly string[], cell: (id: string, input: number) => Cell, schedule: Schedule): HalvingResult {
  const counts = liveCounts(ids.length, schedule);
  const seen = new Map(ids.map((id): [string, Cell[]] => [id, []]));
  let live: Standing[] = ids.map((id) => ({ id, rung: 0, inputs: 0, mean: 0 }));
  const drops: Standing[] = [];
  let cells = 0;
  for (const [rung, inputs] of schedule.rungs.entries()) {
    if (rung > 0) {
      const next = counts[rung]!;
      drops.push(...live.slice(next));
      live = live.slice(0, next);
    }
    for (const { id } of live) {
      const row = seen.get(id)!;
      for (let i = row.length; i < inputs; i++, cells++) row.push(cell(id, i));
    }
    live = rankCells(live.map(({ id }) => ({ id, cells: seen.get(id)! }))).map((s) => ({ ...s, rung, inputs }));
  }
  return { live, drops, cells };
}

/** This function ranks configs on the same inputs by the rule of `halve`. */
export function rankCells(rows: readonly { readonly id: string; readonly cells: readonly Cell[] }[]): { readonly id: string; readonly mean: number; readonly sameAs?: string }[] {
  const ranked = rows
    .map(({ id, cells }) => ({ id, mean: cells.reduce((sum, c) => sum + c.loss, 0) / Math.max(1, cells.length), key: cells.some((c) => c.hash !== null) ? cells.map((c) => c.hash ?? "-").join() : undefined }))
    .sort((a, b) => a.mean - b.mean || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const first = new Map<string, string>();
  const own: { id: string; mean: number }[] = [];
  const copies: { id: string; mean: number; sameAs: string }[] = [];
  for (const { id, mean, key } of ranked) {
    const same = key === undefined ? undefined : first.get(key);
    if (same === undefined) {
      if (key !== undefined) first.set(key, id);
      own.push({ id, mean });
    } else copies.push({ id, mean, sameAs: same });
  }
  return [...own, ...copies];
}

/** The plan of a screen. Each job reads it, so each job has the same configs, the same inputs and the same schedule. */
export interface HalvingPlan {
  readonly schema: typeof HALVING_SCHEMA;
  readonly commit?: string;
  readonly corpus: string;
  readonly seed: number;
  readonly configs: number;
  readonly groups: number;
  readonly schedule: Schedule;
  /** The hash of the config ids by group and of the input ids. A job whose code gives other ids refuses the plan. */
  readonly hash: string;
  /** The count of the jobs of the matrix. */
  readonly shards: number;
  /** The cells of the screen, and the cells of a screen of each config on each input. */
  readonly cells: number;
  readonly fullCells: number;
  readonly cost: { readonly cpu: string; readonly minutes: number; readonly longestJob: number };
}

/** The configs by group and the inputs of a plan. */
export interface ScreenWork {
  readonly groups: readonly (readonly ScreenConfig[])[];
  readonly inputs: readonly ScreenInput[];
  readonly hash: string;
}

/** This function gives the work of a screen: the groups of configs, the inputs and their hash. */
export function workOf(p: Pick<HalvingPlan, "corpus" | "seed" | "configs" | "groups" | "schedule">): ScreenWork {
  const last = p.schedule.rungs.at(-1) ?? 0;
  const inputs = screenInputs(p.corpus, last, p.seed);
  checkSchedule(p.schedule, inputs.length);
  const groups = dealGroups(drawConfigs(packSpace, p.configs, p.seed), p.groups);
  return { groups, inputs, hash: canonicalHash([groups.map((g) => g.map((c) => c.id)), inputs.map((i) => i.id), p.schedule]) };
}

/**
 * This function gives the cells of each group for `runCost`. A job of the cost is one placement family.
 * The first rung has each config. A later rung keeps the families in proportion, because the plan does not know the drops.
 */
export function groupCells(work: ScreenWork, schedule: Schedule): CostCells[][] {
  return work.groups.map((group) => {
    const counts = liveCounts(group.length, schedule);
    const families = new Map<string, number>();
    for (const c of group) families.set(c.family, (families.get(c.family) ?? 0) + 1);
    const cells = new Map<string, CostCells>();
    for (const [family, n] of families) {
      for (const [i, input] of work.inputs.entries()) {
        const rung = schedule.rungs.findIndex((to) => i < to);
        // The sum over the inputs stays exact, and `runCost` takes a whole number: the count is in thousandths of a cell
        const share = Math.round((1000 * n * counts[rung]!) / group.length);
        const key = `${family}|${input.nodes}`;
        cells.set(key, { job: family, size: input.nodes, cells: (cells.get(key)?.cells ?? 0) + share });
      }
    }
    return [...cells.values()];
  });
}

/** This function gives the minutes of a cost on the CPU model of the probes. A family with no probe gives an `Error`. */
export function minutesOf(cells: readonly CostCells[], probes: readonly CostProbe[], packs = PACKS_OF_PAIR): number {
  const cost: RunCost = runCost(cells, probes, { calls: packs, overhead: OVERHEAD, budgets: [{ upTo: Number.MAX_SAFE_INTEGER, ms: packs * PACK_SECONDS * 1000 }], overruns: Number.MAX_SAFE_INTEGER });
  const model = cost.models[0];
  if (model === undefined || model.missing.length > 0) throw new Error(`The cost has no probe of ${model === undefined ? "each family" : model.missing.join(", ")}.`);
  return model.minutes / 1000;
}

/**
 * This function gives the count of the jobs: the smallest count whose longest job is at most `targetMinutes`, and at most `max`.
 * The minutes are the cost of each group. Each job packs one block of the groups, as `shardInputs` gives it.
 */
export function shardCount(minutes: readonly number[], targetMinutes: number, max: number): { readonly shards: number; readonly longest: number } {
  const most = Math.min(max, minutes.length);
  const longestOf = (count: number): number => Math.max(...Array.from({ length: count }, (_, index) => shardInputs(minutes, { index, count }).reduce((a, b) => a + b, 0)));
  for (let shards = 1; shards < most; shards++) if (longestOf(shards) <= targetMinutes) return { shards, longest: longestOf(shards) };
  return { shards: most, longest: longestOf(most) };
}

/** The options of `planScreen`. */
export interface PlanOptions extends Partial<Pick<HalvingPlan, "corpus" | "seed" | "configs" | "groups" | "schedule">> {
  readonly commit?: string;
  readonly maxShards?: number;
  readonly targetMinutes?: number;
  /** The CPU model of the pilot packs. */
  readonly cpu: string;
  /** The cell of one config on one input. The pilot gives the time of each family from it. */
  readonly cell: (config: ScreenConfig, input: ScreenInput) => Cell;
}

/**
 * This function makes the plan of a screen. A pilot packs the first `PILOT_CONFIGS` configs of each family on the smallest and the largest input.
 * `runCost` of `rigor-bench` gives the minutes of each group from these times, and the minutes give the count of the jobs.
 */
export function planScreen(options: PlanOptions): HalvingPlan {
  const base = {
    corpus: options.corpus ?? "pack-classes-free-v1",
    seed: options.seed ?? 1,
    configs: options.configs ?? DEFAULT_CONFIGS,
    groups: options.groups ?? GROUPS,
    schedule: options.schedule ?? DEFAULT_SCHEDULE,
  };
  if (base.groups < 1 || base.configs < base.groups) throw new RangeError(`A screen has 1 config or more in each group, not ${base.configs} configs in ${base.groups} groups.`);
  const work = workOf(base);
  const bySize = work.inputs.toSorted((a, b) => a.nodes - b.nodes);
  const ends = [bySize[0]!, bySize.at(-1)!].filter((x, i, all) => i === 0 || x.nodes !== all[0]!.nodes);
  const firsts = new Map<string, ScreenConfig[]>();
  for (const c of work.groups.flat()) firsts.set(c.family, [...(firsts.get(c.family) ?? []), c].slice(0, PILOT_CONFIGS));
  const probes = [...firsts.values()].flat().flatMap((c) => ends.map((input): CostProbe => ({ job: c.family, size: input.nodes, model: options.cpu, ms: Math.max(SHORT_MS, options.cell(c, input).ms) })));
  const minutes = groupCells(work, base.schedule).map((cells) => minutesOf(cells, probes));
  const { shards, longest } = shardCount(minutes, options.targetMinutes ?? 20, options.maxShards ?? GROUPS);
  const cells = work.groups.reduce((sum, g) => {
    const counts = liveCounts(g.length, base.schedule);
    return sum + base.schedule.rungs.reduce((s, to, r) => s + counts[r]! * (to - (base.schedule.rungs[r - 1] ?? 0)), 0);
  }, 0);
  return {
    schema: HALVING_SCHEMA,
    ...(options.commit === undefined ? {} : { commit: options.commit }),
    ...base,
    hash: work.hash,
    shards,
    cells,
    fullCells: base.configs * work.inputs.length,
    cost: { cpu: options.cpu, minutes: round3(minutes.reduce((a, b) => a + b, 0)), longestJob: round3(longest) },
  };
}

/** One line of a shard: a cell with its config and its input. */
export interface CellLine extends Cell {
  readonly group: number;
  readonly id: string;
  readonly family: string;
  /** The index of the input in the order of the screen. */
  readonly at: number;
  readonly input: string;
  readonly nodes: number;
}

/** The result of one group in the file of a shard. */
export interface GroupResult extends HalvingResult {
  readonly group: number;
}

/** The file `shard.json` of a job. */
export interface ShardResult {
  readonly schema: typeof HALVING_SCHEMA;
  readonly plan: string;
  readonly shard: Shard;
  readonly cpu: string;
  readonly groups: readonly GroupResult[];
}

/** This function runs the groups of one shard. It gives each cell to `onCell` at its end, so a job that a limit stops keeps its cells. */
export function runShard(plan: HalvingPlan, shard: Shard, cpu: string, cell: (config: ScreenConfig, input: ScreenInput) => Cell, onCell: (line: CellLine) => void, work: ScreenWork = workOf(plan)): ShardResult {
  if (work.hash !== plan.hash) throw new Error("This code gives other configs or other inputs than the plan. Make a new plan with this commit.");
  const groups = shardInputs(work.groups.map((configs, group) => ({ configs, group })), shard).map(({ configs, group }): GroupResult => {
    const byId = new Map(configs.map((c) => [c.id, c]));
    const one = (id: string, at: number): Cell => {
      const config = byId.get(id)!;
      const input = work.inputs[at]!;
      const result = cell(config, input);
      onCell({ group, id, family: config.family, at, input: input.id, nodes: input.nodes, ...result });
      return result;
    };
    return { group, ...halve([...byId.keys()], one, plan.schedule) };
  });
  return { schema: HALVING_SCHEMA, plan: plan.hash, shard, cpu, groups };
}

/** One finalist of a joined screen: a config that its group kept to the last rung. */
export interface Finalist {
  readonly rank: number;
  readonly id: string;
  readonly family: string;
  readonly mean: number;
  readonly sameAs?: string;
  readonly config: StrategyConfig;
}

/** The cost of one round of a screen: the cells that the rung added, over all the groups. */
export interface RoundCost {
  /** The round, from 1. */
  readonly round: number;
  /** The inputs of each live config at the end of the round. */
  readonly inputs: number;
  /** The live configs of all the groups in the round. */
  readonly configs: number;
  readonly cells: number;
  /**
   * The seconds of one pack of each cell, as the jobs measured them. A slow cell counts as `PACK_SECONDS`.
   * The guard packs each cell one more time, so a round takes about `PACKS_OF_PAIR` times this value.
   */
  readonly packSeconds: number;
}

/** The joined screen, in `screen.json`. */
export interface Screen {
  readonly schema: typeof HALVING_SCHEMA;
  readonly plan: HalvingPlan;
  /** The configs with a loss on each input of the first rung or more. */
  readonly screened: number;
  readonly cells: number;
  /** The cost of each round, in the order of the rounds. The cells of the rounds add up to `cells`. */
  readonly rounds: readonly RoundCost[];
  readonly ends: Readonly<Record<CellEnd, number>>;
  readonly cpus: readonly string[];
  /** The finalists of all the groups, ranked again on the same inputs. */
  readonly finalists: readonly Finalist[];
  /** The configs of each placement family: in the screen, and among the finalists. */
  readonly families: Readonly<Record<string, { readonly configs: number; readonly finalists: number }>>;
}

/** This function gives the cost of each round from the cells of a screen. A cell belongs to the first rung that needs its input. */
export function roundCosts(lines: readonly Pick<CellLine, "id" | "at" | "ms">[], { rungs }: Pick<Schedule, "rungs">): RoundCost[] {
  return rungs.map((inputs, r): RoundCost => {
    const from = rungs[r - 1] ?? 0;
    const own = lines.filter((l) => l.at >= from && l.at < inputs);
    return { round: r + 1, inputs, configs: new Set(own.map((l) => l.id)).size, cells: own.length, packSeconds: round3(own.reduce((sum, l) => sum + l.ms, 0) / 1000) };
  });
}

/** This function joins the shards of a plan. A missing group, a group that is present two times, or a shard of another plan gives an `Error`. */
export function joinShards(plan: HalvingPlan, parts: readonly { readonly result: ShardResult; readonly lines: readonly CellLine[] }[], work: ScreenWork = workOf(plan)): Screen {
  if (work.hash !== plan.hash) throw new Error("This code gives other configs or other inputs than the plan. Join with the commit of the plan.");
  const groups = new Map<number, GroupResult>();
  for (const { result } of parts) {
    if (result.schema !== HALVING_SCHEMA || result.plan !== plan.hash) throw new Error(`The shard ${result.shard.index}/${result.shard.count} is from another plan.`);
    for (const g of result.groups) {
      if (groups.has(g.group)) throw new Error(`The group ${g.group} is present two times.`);
      groups.set(g.group, g);
    }
  }
  const missing = work.groups.flatMap((_, g) => (groups.has(g) ? [] : [g]));
  if (missing.length > 0) throw new Error(`The groups ${missing.join(", ")} are missing.`);
  const configs = new Map(work.groups.flat().map((c) => [c.id, c]));
  const cells = new Map<string, Cell[]>();
  const ends: Record<CellEnd, number> = { measured: 0, broken: 0, refused: 0, slow: 0, error: 0 };
  let count = 0;
  const lines = parts.flatMap((p) => p.lines);
  for (const line of lines) {
    const row = cells.get(line.id) ?? [];
    row[line.at] = line;
    cells.set(line.id, row);
    ends[line.end]++;
    count++;
  }
  const expected = [...groups.values()].reduce((sum, g) => sum + g.cells, 0);
  if (count !== expected) throw new Error(`The shards have ${count} cells, and their groups measured ${expected}.`);
  const live = [...groups.values()].flatMap((g) => g.live.map((s) => s.id));
  const finalists = rankCells(live.map((id) => ({ id, cells: cells.get(id)! }))).map((s, i): Finalist => {
    const { family, config } = configs.get(s.id)!;
    return { rank: i + 1, id: s.id, family, mean: Math.round(s.mean * 1e6) / 1e6, ...(s.sameAs === undefined ? {} : { sameAs: s.sameAs }), config };
  });
  const families: Record<string, { configs: number; finalists: number }> = {};
  for (const c of configs.values()) (families[c.family] ??= { configs: 0, finalists: 0 }).configs++;
  for (const f of finalists) families[f.family]!.finalists++;
  const first = plan.schedule.rungs[0]!;
  return {
    schema: HALVING_SCHEMA,
    plan,
    screened: [...cells.values()].filter((row) => row.length >= first && !row.slice(0, first).includes(undefined as never)).length,
    cells: count,
    rounds: roundCosts(lines, plan.schedule),
    ends,
    cpus: [...new Set(parts.map((p) => p.result.cpu))].sort(),
    finalists,
    families,
  };
}

/** This function gives the Markdown text of a screen, with `top` finalists. */
export function screenText(screen: Screen, top = 20): string {
  const { plan, ends } = screen;
  const rows = screen.finalists.slice(0, top).map((f) => `| ${f.rank} | \`${f.id}\` | ${f.family} | ${f.mean.toFixed(4)} | ${f.sameAs === undefined ? "" : `\`${f.sameAs}\``} |`);
  const rounds = screen.rounds.map((r) => `| ${r.round} | ${r.inputs} | ${r.configs} | ${r.cells} | ${r.packSeconds.toFixed(1)} |`);
  const families = Object.entries(screen.families)
    .sort((a, b) => b[1].finalists - a[1].finalists || (a[0] < b[0] ? -1 : 1))
    .map(([family, n]) => `| ${family} | ${n.configs} | ${n.finalists} |`);
  return [
    `## The screen by halving of \`${plan.corpus}\``,
    "",
    `The screen measured ${screen.screened} configs with ${screen.cells} packs. A screen of each config on each input needs ${plan.fullCells}.`,
    "",
    `The ends of the pairs: ${ends.measured} measured, ${ends.refused} refused, ${ends.slow} slow, ${ends.broken} with a broken rule and ${ends.error} errors.`,
    "",
    "| Round | Inputs | Configs | Cells | Seconds of one pack of each cell |",
    "|---:|---:|---:|---:|---:|",
    ...rounds,
    "",
    "The mean loss of a finalist is too low, because the same inputs selected it. Measure the finalists on another corpus before a claim.",
    "",
    "| Rank | Config | Placement | Mean loss | Same outputs as |",
    "|---:|---|---|---:|---|",
    ...rows,
    "",
    "| Placement | Configs | Finalists |",
    "|---|---:|---:|",
    ...families,
    "",
  ].join("\n");
}

// ---- The command line ----

const readPlan = (argv: readonly string[]): HalvingPlan => {
  const file = optionOf(argv, "--plan");
  if (file === undefined) throw new Error("The command needs --plan <plan.json>.");
  const plan = JSON.parse(readFileSync(resolve(file), "utf8")) as HalvingPlan;
  if (plan.schema !== HALVING_SCHEMA) throw new Error(`The plan has the schema ${String(plan.schema)}, not ${HALVING_SCHEMA}.`);
  return plan;
};

const outOf = (argv: readonly string[]): string => {
  const out = optionOf(argv, "--out");
  if (out === undefined) throw new Error("The command needs --out <dir>.");
  mkdirSync(resolve(out), { recursive: true });
  return resolve(out);
};

/** This function starts one of the commands `plan`, `run` and `join`, and gives the exit code. */
export function halvingMain(argv: readonly string[]): number {
  const cpu = envOf().cpu;
  if (argv[0] === "plan") {
    const out = outOf(argv);
    const commit = commitOf(argv);
    const corpusName = optionOf(argv, "--corpus");
    const guard = new PackGuard();
    const plan = planScreen({
      ...(corpusName === undefined ? {} : { corpus: corpusName }),
      ...(commit === undefined ? {} : { commit }),
      seed: wholeOf(argv, "--seed", 1),
      configs: wholeOf(argv, "--configs", DEFAULT_CONFIGS),
      maxShards: Math.max(1, wholeOf(argv, "--max-shards", GROUPS)),
      targetMinutes: wholeOf(argv, "--target-minutes", 20),
      cpu,
      cell: (config, input) => packCell(config, input, guard),
    });
    guard.close();
    writeFileSync(join(out, "plan.json"), `${JSON.stringify(plan, null, 1)}\n`);
    // The standard output is the matrix of the workflow, and the facts go to the error stream
    process.stdout.write(`${JSON.stringify(Array.from({ length: plan.shards }, (_, i) => `${i}/${plan.shards}`))}\n`);
    process.stderr.write(`${plan.configs} configs, ${plan.cells} of ${plan.fullCells} cells, ${plan.cost.minutes} minutes in ${plan.shards} jobs. The longest job takes ${plan.cost.longestJob} minutes on ${cpu}.\n`);
    return 0;
  }
  if (argv[0] === "run") {
    const plan = readPlan(argv);
    const shard = parseShard(optionOf(argv, "--shard") ?? "0/1");
    const out = outOf(argv);
    const file = join(out, "cells.jsonl");
    writeFileSync(file, "");
    const guard = new PackGuard();
    const result = runShard(plan, shard, cpu, (config, input) => packCell(config, input, guard), (line) => appendFileSync(file, `${JSON.stringify(line)}\n`));
    guard.close();
    writeFileSync(join(out, "shard.json"), `${JSON.stringify(result)}\n`);
    process.stdout.write(`${result.groups.length} groups and ${result.groups.reduce((sum, g) => sum + g.cells, 0)} cells in ${out}\n`);
    return 0;
  }
  if (argv[0] === "join") {
    const plan = readPlan(argv);
    const out = outOf(argv);
    const dirs = argv.filter((arg, i) => i > 0 && !arg.startsWith("--") && argv[i - 1] !== "--plan" && argv[i - 1] !== "--out");
    const parts = dirs.map((dir) => ({
      result: JSON.parse(readFileSync(join(dir, "shard.json"), "utf8")) as ShardResult,
      lines: readFileSync(join(dir, "cells.jsonl"), "utf8").split("\n").filter((l) => l !== "").map((l) => JSON.parse(l) as CellLine),
    }));
    const screen = joinShards(plan, parts);
    const text = screenText(screen);
    writeFileSync(join(out, "screen.json"), `${JSON.stringify(screen, null, 1)}\n`);
    writeFileSync(join(out, "screen.md"), text);
    process.stdout.write(text);
    // An error or a broken rule of a config is a fault of the code, so the join names it with its exit code
    return screen.ends.error + screen.ends.broken > 0 ? 1 : 0;
  }
  throw new Error("Start the screen with: node bench/halving.ts plan|run|join. docs/BENCH.md gives the options.");
}

if (process.argv[1]?.endsWith("halving.ts") === true) {
  try {
    process.exitCode = halvingMain(process.argv.slice(2));
  } catch (error) {
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
    process.exitCode = 2;
  }
}
