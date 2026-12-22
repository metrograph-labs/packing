// This script gives the response of each operator of `packSpace` to each of its params: the mean loss at each level, and
// the first-order Sobol index of the param. The strategy cards of the site show the output.
//
//   node bench/param-response.ts [--check] [--out <file>]
//
// The design is the full grid of the levels, or a seeded sample of a large grid. The output has no time, so two runs give the same bytes.

import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { packConfig, packSpace } from "@mark1russell7/packing";
import { mean } from "@mark1russell7/rigor-statistics";
import { random } from "@mark1russell7/rigor-generators";
import { canonicalConfig, checkConfig, configId, paramActive, paramLevels, type ParamValue, type SpaceParam, type StrategyConfig } from "@mark1russell7/strategy-space";
import { firstOrderIndex } from "./coverage.ts";
import { lossOf, screenInputs, type ScreenInput } from "./halving.ts";
import { CLOCK_PARAMS, operatorConfigs, variantProbes, withParams, type VariantConfig } from "./variants.ts";

/** The schema of the output. */
export const PARAM_RESPONSE_SCHEMA = "packing-param-response/1";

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
}

/** The content of the output. */
export interface ParamResponseFile {
  readonly schema: typeof PARAM_RESPONSE_SCHEMA;
  readonly design: { readonly corpus: string; readonly maxItems: number; readonly inputs: number; readonly levels: number; readonly maxConfigs: number; readonly seed: number };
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
export function designOf(operator: VariantConfig): { readonly points: readonly DesignPoint[]; readonly grid: number } {
  const grid = gridOf(operator);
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

/** This function gives the response of one operator, or `undefined` for an operator with no param or with no input that it packs. */
export function operatorResponse(operator: VariantConfig, corpus: readonly ScreenInput[], probes: readonly ScreenInput[]): OperatorResponse | undefined {
  const params = sweptParams(operator);
  if (params.length === 0) return undefined;
  const inputs = inputsOf(operator, corpus, probes);
  const base = meanLoss(operator.config, inputs);
  if (base === undefined) return undefined;
  const { points, grid } = designOf(operator);
  const read = points.map((p) => ({ p, loss: meanLoss(p.config, inputs) })).flatMap((x) => (x.loss === undefined ? [] : [{ p: x.p, loss: x.loss }]));
  if (read.length === 0) return undefined;
  const losses = read.map((x) => x.loss);
  const kept = read.map((x) => x.p);
  return {
    id: operator.id,
    stage: operator.stage,
    inputs: inputs.length,
    configs: read.length,
    leftOut: points.length - read.length,
    grid,
    base: r4(base),
    low: r4(Math.min(...losses)),
    high: r4(Math.max(...losses)),
    params: params.map((p) => paramResponse(p, kept, losses)),
  };
}

/** This function gives the two lists of inputs: small inputs of the corpus, and the probes of the variants. */
export function responseInputs(): { corpus: ScreenInput[]; probes: ScreenInput[] } {
  const corpus = screenInputs(DESIGN.corpus, Number.POSITIVE_INFINITY, DESIGN.seed).filter((f) => f.nodes <= DESIGN.maxItems);
  return { corpus, probes: variantProbes().map((p) => ({ id: p.id, nodes: p.input.items.length, input: p.input, seed: DESIGN.seed })) };
}

/** This function gives the output for a list of operators. */
export function paramResponseFile(operators: readonly VariantConfig[] = operatorConfigs()): ParamResponseFile {
  const { corpus, probes } = responseInputs();
  return { schema: PARAM_RESPONSE_SCHEMA, design: { ...DESIGN }, operators: operators.flatMap((o) => operatorResponse(o, corpus, probes) ?? []) };
}

/** This function gives the text of the output, with one operator on each line. */
export function paramResponseText({ operators, ...head }: ParamResponseFile): string {
  const fields = Object.entries(head).map(([key, value]) => `  ${JSON.stringify(key)}: ${JSON.stringify(value)},\n`).join("");
  return `{\n${fields}  "operators": [\n${operators.map((o) => `    ${JSON.stringify(o)}`).join(",\n")}\n  ]\n}\n`;
}

function main(): void {
  const text = paramResponseText(paramResponseFile());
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

if (process.argv[1]?.endsWith("param-response.ts") === true) main();
