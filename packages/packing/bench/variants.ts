// This script gives the distinct variants of the operators of `packSpace`. A variant is the base config of an option with
// one param at another value. The gate is `distinctness` of `@mark1russell7/strategy-space`. This file gives it the hashes
// of the probes and adds no verdict of its own.
//
//   node bench/variants.ts [--check] [--out <file>]
//
// The output has no time and no random number, so two runs give the same bytes.

import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { isMainThread } from "node:worker_threads";
import { packOutputForm, probeHash, REFUSED_PROBE } from "@mark1russell7/layout-contract";
import { canonicalConfig, checkConfig, configId, distinctCount, distinctness, paramActive, paramLevels, type DistinctRow, type OutputHashes, type ParamValue, type StrategyConfig } from "@mark1russell7/strategy-space";
import { packConfig, packOperators, packSpace } from "../src/index.ts";
import { isRefusal, probes, type Probe } from "./fingerprints.ts";
import { splitRead, type RowReader } from "./split-read.ts";

/** The schema of the output. */
export const VARIANTS_SCHEMA = "packing-distinct-variants/1";

/** The file of the output. The build of the site reads it for `kpi.json`. */
export const VARIANTS_FILE: URL = new URL("../../site/data/distinct-variants.json", import.meta.url);

/** The count of the levels of each number param: its ends and its middle. */
export const VARIANT_LEVELS = 3;

/** The largest count of items of a probe. Each search packs a probe many times. */
export const VARIANT_MAX_ITEMS = 20;

/** The seed of each pack. */
const VARIANT_SEED = 1;

/** The params that read a clock, so their outputs can differ between two runs. */
export const CLOCK_PARAMS: ReadonlySet<string> = new Set(["limitTime", "budgetMs"]);

/** A config to pack, with its id and its stage. */
export interface VariantConfig {
  /** The id: `<option>` for an operator, and `<option>.<param>=<value>` for a variant. */
  readonly id: string;
  readonly stage: string;
  readonly config: StrategyConfig;
}

/** The content of the output. */
export interface VariantsFile {
  readonly schema: typeof VARIANTS_SCHEMA;
  /** The count of the levels of each number param. */
  readonly levels: number;
  /** The count of the probes. */
  readonly probes: number;
  /** The count of the operators with a base config. */
  readonly operators: number;
  /** The count of the variants that the gate examined. */
  readonly examined: number;
  /** The count of the distinct variants, from `distinctCount`. */
  readonly distinct: number;
  /** The verdict of each variant. The field `sameAs` names the operators with the same output on each probe. */
  readonly rows: readonly Pick<DistinctRow, "id" | "stage" | "verdict" | "canonical" | "sameAs">[];
}

/** This function gives the probes of the read: each probe of `probes` with `VARIANT_MAX_ITEMS` items or fewer. */
export const variantProbes = (): Probe[] => probes().filter((p) => p.input.items.length <= VARIANT_MAX_ITEMS);

/** This function gives a config with other params at one stage. */
export function withParams(config: StrategyConfig, stage: string, params: Readonly<Record<string, ParamValue>>): StrategyConfig {
  return { ...config, stages: { ...config.stages, [stage]: { ...config.stages[stage]!, params } } };
}

/**
 * This function gives the base config of an operator, or `undefined` with none. It is the first named config of `packSpace`
 * with the option, with the default of each param of the option. When no named config has the option, it is the first
 * named config that takes the option. The stages `order-rule` and `local-search` have such options.
 */
export function baseConfig(stage: string, option: string): StrategyConfig | undefined {
  const named = Object.values(packSpace.named ?? {}).map((config) => canonicalConfig(packSpace, config));
  for (const config of named) {
    if (config.stages[stage]?.option !== option) continue;
    const base = withParams(config, stage, {});
    if (checkConfig(packSpace, base).length === 0) return canonicalConfig(packSpace, base);
  }
  for (const config of named) {
    const base = { ...config, stages: { ...config.stages, [stage]: { option } } };
    if (checkConfig(packSpace, base).length === 0) return canonicalConfig(packSpace, base);
  }
  return undefined;
}

/** This function gives the operators with their base configs, in the order of `packOperators`. */
export const operatorConfigs = (): VariantConfig[] =>
  packOperators.operators.flatMap(({ id, stage }) => {
    const config = baseConfig(stage, id);
    return config === undefined ? [] : [{ id, stage, config }];
  });

/**
 * This function gives the variants of an operator: one param at each other level, and each other param at its default.
 * A param that needs a value of another param gets the first value that makes it active. A param that reads a clock gives
 * no variant.
 */
export function variantsOf(operator: VariantConfig): VariantConfig[] {
  const option = packSpace.stages.find((s) => s.name === operator.stage)!.options.find((o) => o.id === operator.id)!;
  const params = option.params ?? [];
  const base = configId(packSpace, operator.config);
  const out = new Map<string, VariantConfig>();
  for (const param of params.filter((p) => !CLOCK_PARAMS.has(p.name))) {
    for (const value of paramLevels(param, VARIANT_LEVELS)) {
      const set: Record<string, ParamValue> = {};
      for (let p = param.when; p !== undefined; p = params.find((q) => q.name === p!.param)?.when) set[p.param] = p.in[0]!;
      set[param.name] = value;
      const all = { ...Object.fromEntries(params.map((p) => [p.name, p.default])), ...set };
      if (!paramActive(param, all)) continue;
      const config = withParams(operator.config, operator.stage, set);
      if (checkConfig(packSpace, config).length > 0) continue;
      const id = configId(packSpace, config);
      if (id !== base && !out.has(id)) out.set(id, { id: `${operator.id}.${param.name}=${String(value)}`, stage: operator.stage, config: canonicalConfig(packSpace, config) });
    }
  }
  return [...out.values()];
}

/** This function gives the hashes of the outputs of a config on the probes. A refusal gives `REFUSED_PROBE`. */
export function outputsOf({ id, stage, config }: VariantConfig, list: readonly Probe[]): OutputHashes {
  return { id, stage, outputs: Object.fromEntries(list.map((p) => [p.id, probeHash(() => packOutputForm(packConfig(p.input, config, VARIANT_SEED)), isRefusal)])) };
}

/**
 * This function gives the row of the gate for each variant, sorted by stage and id. The gate gets only the operators that
 * pack at least one probe that the variant packs too. An operator with no shared probe has no output to compare. For
 * example, `hole-degree` packs only circles. Two variants with the same hashes get the same operators, so the gate finds
 * each duplicate.
 */
export function gateRows(operators: readonly OutputHashes[], variants: readonly OutputHashes[], inputs: readonly string[]): DistinctRow[] {
  const packs = (a: OutputHashes, b: OutputHashes): boolean => inputs.some((id) => a.outputs[id] !== REFUSED_PROBE && b.outputs[id] !== REFUSED_PROBE);
  const groups = new Map<string, { readonly operators: OutputHashes[]; readonly variants: OutputHashes[] }>();
  for (const v of variants) {
    const shared = operators.filter((o) => o.stage === v.stage && packs(o, v));
    const key = [v.stage, ...shared.map((o) => o.id)].join(" ");
    const group = groups.get(key) ?? { operators: shared, variants: [] };
    group.variants.push(v);
    groups.set(key, group);
  }
  const text = (row: DistinctRow): string => `${row.stage} ${row.id}`;
  return [...groups.values()]
    .flatMap((g) => distinctness(g.operators, g.variants, { inputs, refused: REFUSED_PROBE }))
    .sort((a, b) => (text(a) < text(b) ? -1 : 1));
}

/** This function gives the reader of the rows for `splitRead`: the hashes of each operator, then the hashes of each variant. */
export const rowReader: RowReader<OutputHashes> = () => {
  const operators = operatorConfigs();
  const configs = [...operators, ...operators.flatMap(variantsOf)];
  const list = variantProbes();
  return (index) => outputsOf(configs[index]!, list);
};

/** This function gives the output from the operators, the variants and the probes. The hashes have the operators first, then the variants. */
export function variantsFile(
  operators: readonly VariantConfig[],
  variants: readonly VariantConfig[],
  list: readonly Probe[],
  hashes: readonly OutputHashes[] = [...operators, ...variants].map((c) => outputsOf(c, list)),
): VariantsFile {
  const rows = gateRows(hashes.slice(0, operators.length), hashes.slice(operators.length), list.map((p) => p.id));
  return {
    schema: VARIANTS_SCHEMA,
    levels: VARIANT_LEVELS,
    probes: list.length,
    operators: operators.length,
    examined: variants.length,
    distinct: distinctCount(rows),
    rows: rows.map(({ id, stage, verdict, canonical, sameAs }) => ({ id, stage, verdict, canonical, sameAs })),
  };
}

/** This function gives the text of the output, with one row on each line. */
export function variantsText({ rows, ...head }: VariantsFile): string {
  const fields = Object.entries(head).map(([key, value]) => `  ${JSON.stringify(key)}: ${JSON.stringify(value)},\n`).join("");
  return `{\n${fields}  "rows": [\n${rows.map((row) => `    ${JSON.stringify(row)}`).join(",\n")}\n  ]\n}\n`;
}

async function main(): Promise<void> {
  const operators = operatorConfigs();
  const variants = operators.flatMap(variantsOf);
  const hashes = await splitRead<OutputHashes>(new URL(import.meta.url), operators.length + variants.length);
  const file = variantsFile(operators, variants, variantProbes(), hashes);
  const text = variantsText(file);
  console.log(`${file.distinct} distinct variants of ${file.examined} examined, ${file.operators} operators, ${file.probes} probes`);
  if (process.argv.includes("--check")) {
    if (readFileSync(VARIANTS_FILE, "utf8") !== text) {
      console.error("distinct-variants.json is not the output of the script. Start node bench/variants.ts.");
      process.exitCode = 1;
    }
    return;
  }
  const at = process.argv.indexOf("--out");
  writeFileSync(at === -1 ? fileURLToPath(VARIANTS_FILE) : process.argv[at + 1]!, text);
}

// A thread of the read has the arguments of the process too, and it only gives rows
if (isMainThread && process.argv[1]?.endsWith("variants.ts") === true) await main();
