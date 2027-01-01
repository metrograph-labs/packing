// This script gives the response of each operator of `packSpace` to each of its params: the mean loss at each level, and
// the first-order Sobol index of the param. It also gives the interaction of each pair of params. The strategy cards of the site show the output.
//
//   node bench/param-response.ts [--check] [--out <file>]
//
// The design is the full grid of the levels, or a seeded sample of a large grid. The output has no time, so two runs give the same bytes.

import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { isMainThread } from "node:worker_threads";
import { COMPACT_DIRECTIONS, packConfig, packSpace, WALK_ACCEPTS, WALK_RESTARTS } from "@mark1russell7/packing";
import { mean } from "@mark1russell7/rigor-statistics";
import { random } from "@mark1russell7/rigor-generators";
import { canonicalConfig, checkConfig, configId, paramActive, paramLevels, type ParamValue, type SpaceParam, type StrategyConfig } from "@mark1russell7/strategy-space";
import { firstOrderIndex } from "./coverage.ts";
import { lossOf, screenInputs, type ScreenInput } from "./halving.ts";
import { splitRead, type RowReader } from "./split-read.ts";
import { CLOCK_PARAMS, operatorConfigs, variantProbes, withParams, type VariantConfig } from "./variants.ts";

/** The schema of the output. */
export const PARAM_RESPONSE_SCHEMA = "packing-param-response/2";

/** The file of the output. The strategy cards of the site read it. */
export const PARAM_RESPONSE_FILE: URL = new URL("../../site/data/param-response.json", import.meta.url);

/** The rules of the design. A change of a rule changes the file. */
export const DESIGN = { corpus: "pack-select-v2", maxItems: 40, inputs: 8, levels: 3, maxConfigs: 48, seed: 1 } as const;

/** The value of a level: the level of a param that another param switches off has the value `null`. */
export type LevelValue = ParamValue | null;

/** One param of an operator. */
export interface ParamResponse {
  readonly name: string;
  readonly default: ParamValue;
  /** The levels in the order of the param. Each one has the mean loss over the configs with this level. */
  readonly levels: readonly { readonly value: LevelValue; readonly configs: number; readonly loss: number }[];
  /** The first-order index: the share of the variance of the loss between the configs that this param alone explains. */
  readonly index: number;
}

/**
 * The interaction of two params. The design is the full grid of the levels of the two params, with each other param at its default.
 * A level that switches the other param off is a part of the interaction, because the other param has no effect there.
 */
export interface PairResponse {
  readonly a: string;
  readonly b: string;
  /** The second-order index: the share of the variance of the loss on this grid that no param explains alone. */
  readonly index: number;
  /** The largest loss of the grid less the smallest loss. A large index on a small range is not important. */
  readonly range: number;
}

/** The pairs of the params of an operator. */
export interface PairsRead {
  /** The pairs with a full grid of losses. */
  readonly read: number;
  /** The pairs with a config that has no output on one input or more. They have no index. */
  readonly leftOut: number;
  /** The pairs with an index above 0, the largest index first. */
  readonly rows: readonly PairResponse[];
}

/** The response of one operator. */
export interface OperatorResponse {
  readonly id: string;
  readonly stage: string;
  readonly inputs: number;
  /** The configs with an output on each input. */
  readonly configs: number;
  /** The configs of the design with no output on one input or more. They are not in the means. */
  readonly leftOut: number;
  /** The size of the full grid. A value above `configs + leftOut` tells that the design is a sample. */
  readonly grid: number;
  /** The loss of the defaults, from 0 (the bound) to 1. */
  readonly base: number;
  /** The smallest and the largest loss of the configs. Equal values tell that no param has an effect. */
  readonly low: number;
  readonly high: number;
  readonly params: readonly ParamResponse[];
  readonly pairs: PairsRead;
}

/** The content of the output. */
export interface ParamResponseFile {
  readonly schema: typeof PARAM_RESPONSE_SCHEMA;
  readonly design: { readonly corpus: string; readonly maxItems: number; readonly inputs: number; readonly levels: number; readonly maxConfigs: number; readonly seed: number };
  /** The operators in the order of `packOperators`, then the strategies of `CHOICE_STRATEGIES`. */
  readonly operators: readonly OperatorResponse[];
}

const r4 = (v: number): number => Math.round(v * 1e4) / 1e4;

/** This function gives the params of an operator, without the params that read a clock. */
export function sweptParams(operator: VariantConfig): SpaceParam[] {
  const option = packSpace.stages.find((s) => s.name === operator.stage)!.options.find((o) => o.id === operator.id)!;
  return (option.params ?? []).filter((p) => !CLOCK_PARAMS.has(p.name));
}

/** One config of a design with the value of each param. */
export interface DesignPoint {
  readonly config: StrategyConfig;
  readonly values: Readonly<Record<string, LevelValue>>;
}

/** This function gives the full grid of an operator: each level of each param, with the default. A param with no effect at a point has the value `null`. */
export function gridOf(operator: VariantConfig): DesignPoint[] {
  const params = sweptParams(operator);
  let rows: Record<string, ParamValue>[] = [{}];
  for (const p of params) rows = rows.flatMap((row) => [...new Set([p.default, ...paramLevels(p, DESIGN.levels)])].map((value) => ({ ...row, [p.name]: value })));
  const out = new Map<string, DesignPoint>();
  for (const row of rows) {
    const active = params.filter((p) => paramActive(p, row));
    const config = withParams(operator.config, operator.stage, Object.fromEntries(active.map((p) => [p.name, row[p.name]!])));
    if (checkConfig(packSpace, config).length > 0) continue;
    const id = configId(packSpace, config);
    if (!out.has(id)) out.set(id, { config: canonicalConfig(packSpace, config), values: Object.fromEntries(params.map((p) => [p.name, active.includes(p) ? row[p.name]! : null])) });
  }
  return [...out.values()];
}

/** This function gives the design of an operator: its grid, or a seeded sample of a grid with more points than `maxConfigs`. */
export function designOf(operator: VariantConfig, grid: readonly DesignPoint[] = gridOf(operator)): { readonly points: readonly DesignPoint[]; readonly grid: number } {
  return { grid: grid.length, points: grid.length <= DESIGN.maxConfigs ? grid : random(DESIGN.seed).fork(operator.id).shuffle(grid).slice(0, DESIGN.maxConfigs) };
}

/** This function gives the mean loss of a config on the inputs, or `undefined` when one input has no output that keeps each hard rule. */
export function meanLoss(config: StrategyConfig, inputs: readonly ScreenInput[]): number | undefined {
  const losses: number[] = [];
  for (const { input, seed } of inputs) {
    try {
      const { loss, end } = lossOf(input, packConfig(input, config, seed));
      if (end !== "measured") return undefined;
      losses.push(loss);
    } catch {
      return undefined;
    }
  }
  return losses.length === 0 ? undefined : mean(losses);
}

/** This function gives the levels and the index of a param over the losses of a design. */
export function paramResponse(param: Pick<SpaceParam, "name" | "default">, points: readonly DesignPoint[], losses: readonly number[]): ParamResponse {
  const groups = new Map<LevelValue, number[]>();
  points.forEach((p, i) => groups.set(p.values[param.name]!, [...(groups.get(p.values[param.name]!) ?? []), losses[i]!]));
  const order = (v: LevelValue): number => (typeof v === "number" ? v : 0);
  const levels = [...groups].sort(([a], [b]) => Number(a === null) - Number(b === null) || order(a) - order(b)).map(([value, l]) => ({ value, configs: l.length, loss: r4(mean(l)) }));
  return { name: param.name, default: param.default, levels, index: r4(firstOrderIndex(losses, (i) => String(points[i]!.values[param.name]))) };
}

/** The function that gives the mean loss of a config on the inputs of an operator. */
type LossOf = (config: StrategyConfig) => number | undefined;

/** This function gives `meanLoss` on some inputs, and packs each config one time. */
function cachedLoss(inputs: readonly ScreenInput[]): LossOf {
  const known = new Map<string, number | undefined>();
  return (config) => {
    const id = configId(packSpace, config);
    if (!known.has(id)) known.set(id, meanLoss(config, inputs));
    return known.get(id);
  };
}

/**
 * This function gives the second-order index of a full grid of two params. The index is the share of the variance that is left after
 * the share of each param alone. The grid has each pair of levels one time, thus the three shares have the sum 1.
 */
export function pairIndex(losses: readonly (readonly number[])[]): number {
  const cells = losses.flatMap((row, a) => row.map((loss, b) => ({ a, b, loss })));
  const all = cells.map((c) => c.loss);
  const joint = firstOrderIndex(all, (i) => `${cells[i]!.a}|${cells[i]!.b}`);
  // A sum of floats can be below 0 by the rounding
  return Math.max(0, joint - firstOrderIndex(all, (i) => cells[i]!.a) - firstOrderIndex(all, (i) => cells[i]!.b));
}

/** This function gives the grid without each level that has no output at all: a value of a param that refuses these inputs. The levels that stay are a full grid. */
function readLevels(grid: readonly (readonly (number | undefined)[])[]): (number | undefined)[][] {
  const rows = grid.filter((row) => row.some((loss) => loss !== undefined));
  return rows.map((row) => row.filter((_, b) => rows.some((r) => r[b] !== undefined)));
}

/** This function gives the interactions of the pairs of params of an operator. */
export function pairsOf(operator: VariantConfig, lossOf: LossOf): PairsRead {
  const params = sweptParams(operator);
  const defaults = Object.fromEntries(params.map((p) => [p.name, p.default]));
  const levelsOf = (p: SpaceParam): ParamValue[] => [...new Set([p.default, ...paramLevels(p, DESIGN.levels)])];
  const lossAt = (over: Readonly<Record<string, ParamValue>>): number | undefined => {
    const row = { ...defaults, ...over };
    const config = withParams(operator.config, operator.stage, Object.fromEntries(params.filter((p) => paramActive(p, row)).map((p) => [p.name, row[p.name]!])));
    return checkConfig(packSpace, config).length > 0 ? undefined : lossOf(canonicalConfig(packSpace, config));
  };
  const rows: PairResponse[] = [];
  let read = 0;
  let leftOut = 0;
  for (const [i, a] of params.entries()) {
    for (const b of params.slice(i + 1)) {
      const grid = readLevels(levelsOf(a).map((x) => levelsOf(b).map((y) => lossAt({ [a.name]: x, [b.name]: y }))));
      if (grid.length < 2 || grid[0]!.length < 2 || grid.some((row) => row.includes(undefined))) {
        leftOut += 1;
        continue;
      }
      read += 1;
      const losses = grid as number[][];
      const index = r4(pairIndex(losses));
      if (index > 0) rows.push({ a: a.name, b: b.name, index, range: r4(Math.max(...losses.flat()) - Math.min(...losses.flat())) });
    }
  }
  return { read, leftOut, rows: rows.sort((x, y) => y.index - x.index || y.range - x.range) };
}

/** This function gives the first inputs of the corpus that the operator packs. An operator that packs none of them gets the first probes that it packs. */
export function inputsOf(operator: VariantConfig, corpus: readonly ScreenInput[], probes: readonly ScreenInput[]): ScreenInput[] {
  const packed = (list: readonly ScreenInput[]): ScreenInput[] => {
    const out: ScreenInput[] = [];
    for (const f of list) if (out.length < DESIGN.inputs && meanLoss(operator.config, [f]) !== undefined) out.push(f);
    return out;
  };
  const own = packed(corpus);
  return own.length > 0 ? own : packed(probes);
}

/** This function gives the response over the points of a design, or `undefined` when no point has an output on each input. */
function responseOf(head: Pick<OperatorResponse, "id" | "stage" | "grid">, base: number, inputs: readonly ScreenInput[], points: readonly DesignPoint[], params: readonly Pick<SpaceParam, "name" | "default">[], pairs: PairsRead, lossOf: LossOf): OperatorResponse | undefined {
  const read = points.map((p) => ({ p, loss: lossOf(p.config) })).flatMap((x) => (x.loss === undefined ? [] : [{ p: x.p, loss: x.loss }]));
  if (read.length === 0) return undefined;
  const losses = read.map((x) => x.loss);
  const kept = read.map((x) => x.p);
  return {
    id: head.id,
    stage: head.stage,
    inputs: inputs.length,
    configs: read.length,
    leftOut: points.length - read.length,
    grid: head.grid,
    base: r4(base),
    low: r4(Math.min(...losses)),
    high: r4(Math.max(...losses)),
    params: params.map((p) => paramResponse(p, kept, losses)),
    pairs,
  };
}

/** This function gives the response of one operator, or `undefined` for an operator with no param or with no input that it packs. */
export function operatorResponse(operator: VariantConfig, corpus: readonly ScreenInput[], probes: readonly ScreenInput[]): OperatorResponse | undefined {
  const params = sweptParams(operator);
  if (params.length === 0) return undefined;
  const inputs = inputsOf(operator, corpus, probes);
  const lossOf = cachedLoss(inputs);
  const base = lossOf(operator.config);
  if (base === undefined) return undefined;
  const { points, grid } = designOf(operator);
  return responseOf({ id: operator.id, stage: operator.stage, grid }, base, inputs, points, params, pairsOf(operator, lossOf), lossOf);
}

/** A strategy with one option that names an operator of a stage. The strategy has no operator with its own id. */
export interface ChoiceStrategy {
  readonly id: string;
  readonly stage: string;
  /** The name of the choice on the card. */
  readonly param: string;
  /** The operators, with the default first. */
  readonly operators: readonly string[];
}

/** The strategies of the registry whose options name an operator: `walk` names a rule of the walk, and `compact` names a direction. */
export const CHOICE_STRATEGIES: readonly ChoiceStrategy[] = [
  { id: "walk", stage: "combine", param: "rule", operators: [...WALK_ACCEPTS, ...WALK_RESTARTS.filter((restart) => restart !== "none")] },
  { id: "compact", stage: "compact", param: "direction", operators: COMPACT_DIRECTIONS },
];

/** This function gives the response of a strategy to its choice. Each level is an operator with its defaults, on the base config of the first one. */
export function choiceResponse(choice: ChoiceStrategy, operators: readonly VariantConfig[], corpus: readonly ScreenInput[], probes: readonly ScreenInput[]): OperatorResponse | undefined {
  const [first] = choice.operators;
  const base = operators.find((o) => o.stage === choice.stage && o.id === first);
  if (base === undefined) return undefined;
  const inputs = inputsOf(base, corpus, probes);
  const lossOf = cachedLoss(inputs);
  const loss = lossOf(base.config);
  if (loss === undefined) return undefined;
  const points = choice.operators.map((option) => ({ config: canonicalConfig(packSpace, { ...base.config, stages: { ...base.config.stages, [choice.stage]: { ...base.config.stages[choice.stage], option, params: {} } } }), values: { [choice.param]: option } }));
  return responseOf({ id: choice.id, stage: choice.stage, grid: points.length }, loss, inputs, points, [{ name: choice.param, default: first! }], { read: 0, leftOut: 0, rows: [] }, lossOf);
}

/** This function gives the two lists of inputs: small inputs of the corpus, and the probes of the variants. */
export function responseInputs(): { corpus: ScreenInput[]; probes: ScreenInput[] } {
  const corpus = screenInputs(DESIGN.corpus, Number.POSITIVE_INFINITY, DESIGN.seed).filter((f) => f.nodes <= DESIGN.maxItems);
  return { corpus, probes: variantProbes().map((p) => ({ id: p.id, nodes: p.input.items.length, input: p.input, seed: DESIGN.seed })) };
}

/** This function gives the reader of the rows for `splitRead`: the response of each operator, then of each strategy of `CHOICE_STRATEGIES`. */
export const rowReader: RowReader<OperatorResponse | undefined> = () => {
  const operators = operatorConfigs();
  const { corpus, probes } = responseInputs();
  return (index) => (index < operators.length ? operatorResponse(operators[index]!, corpus, probes) : choiceResponse(CHOICE_STRATEGIES[index - operators.length]!, operators, corpus, probes));
};

/** This function gives the output from the rows of `rowReader`. A row with no response is not in the output. */
export function paramResponseFile(rows: readonly (OperatorResponse | undefined)[]): ParamResponseFile {
  return { schema: PARAM_RESPONSE_SCHEMA, design: { ...DESIGN }, operators: rows.flatMap((r) => r ?? []) };
}

/** This function gives the text of the output, with one operator on each line. */
export function paramResponseText({ operators, ...head }: ParamResponseFile): string {
  const fields = Object.entries(head).map(([key, value]) => `  ${JSON.stringify(key)}: ${JSON.stringify(value)},\n`).join("");
  return `{\n${fields}  "operators": [\n${operators.map((o) => `    ${JSON.stringify(o)}`).join(",\n")}\n  ]\n}\n`;
}

async function main(): Promise<void> {
  const rows = await splitRead<OperatorResponse | undefined>(new URL(import.meta.url), operatorConfigs().length + CHOICE_STRATEGIES.length);
  const text = paramResponseText(paramResponseFile(rows));
  if (process.argv.includes("--check")) {
    if (readFileSync(PARAM_RESPONSE_FILE, "utf8") !== text) {
      console.error("param-response.json is not the output of the script. Start node bench/param-response.ts.");
      process.exitCode = 1;
    }
    return;
  }
  const at = process.argv.indexOf("--out");
  writeFileSync(at === -1 ? fileURLToPath(PARAM_RESPONSE_FILE) : process.argv[at + 1]!, text);
}

// A thread of the read has the arguments of the process too, and it only gives rows
if (isMainThread && process.argv[1]?.endsWith("param-response.ts") === true) await main();
