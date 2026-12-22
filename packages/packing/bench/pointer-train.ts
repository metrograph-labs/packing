// The training of roadmap item k89 (idea R20 of the survey, Vinyals 2015, Bello 2016, Fang 2023): a pointer network that gives the order of a
// bottom-left decoder. It is a separate program, and it writes the weights that `src/pointer-weights.ts` holds.
//
//   node bench/pointer-train.ts --out <file.json> [--width 16] [--steps 4000] [--batch 16] [--samples 8] [--rate 0.003] [--seed 1] [--max-items 60] [--gain mean] [--write]
//   node bench/pointer-train.ts --read --out <file.json>
//
// The training reads generated strips from the specs of `pack-strip-v1`, with seeds that the corpus does not hold. The read with `--read`
// packs the free-height inputs of that corpus with the committed weights. No choice of the training comes from them.
// The program reads no clock, so the same options give the same weights on the same Node version.

import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { parseArgs } from "node:util";
import { stepRandom } from "@mark1russell7/layout-contract";
import { mean, signTest } from "@mark1russell7/rigor-statistics";
import { LEARNED_MODEL, packLearnedOrder, packModelOrder } from "../src/learned-order.ts";
import { packWith, SORT_ORDERS, type PackInput } from "../src/index.ts";
import {
  decodeModel,
  drawBy,
  encodeModel,
  pickLargest,
  POINTER_FEATURES,
  pointerCost,
  pointerFeatures,
  pointerLayout,
  pointerOrder,
  rowLeft,
  type PointerModel,
} from "../src/pointer-order.ts";
import { freshInputs, heldOutSpecs, inputOf, ratioOf, type StripSpec } from "./gp-score.ts";

/** The id of the random stream of the training. */
export const TRAIN_STAGE: string = "pointer-train";

/** The first seed of the strips of the training. The corpus holds only small seeds. */
export const TRAIN_SEEDS = 1_000_000;

/** The first seed of the strips that choose the best weights of a training. */
export const VALIDATION_SEEDS = 900_000_000;

/** The first seed of the strips of a read with `--fresh`. No training and no choice of a model reads them. */
export const FRESH_SEEDS: number = 800_000_000;

/** The rule of the reward of an order. */
export type GainRule = "best" | "mean";

/** The options of `train`. */
export interface TrainOptions {
  readonly width: number;
  readonly steps: number;
  /** The count of the strips of one step. */
  readonly batch: number;
  /** The count of the drawn orders of one strip. Their mean height is the baseline of each one. */
  readonly samples: number;
  /** The rate of the first step. It goes down to a tenth in a line. */
  readonly rate: number;
  readonly seed: number;
  readonly maxItems: number;
  readonly gain: GainRule;
}

/** The result of `train`: the weights after the coding, and the `drawnRatio` of the validation strips at each check. */
export interface Trained {
  readonly model: PointerModel;
  readonly history: readonly { readonly step: number; readonly ratio: number }[];
}

/** This function gives the start weights: small random numbers, and a direct weight of the height, so the first order is near `height-desc`. */
export function startModel(width: number, rng: () => number): PointerModel {
  const at = pointerLayout(width);
  const values = new Float64Array(at.count);
  const fill = (from: number, size: number, scale: number): void => {
    for (let i = 0; i < size; i++) values[from + i] = (2 * rng() - 1) * scale;
  };
  const scale = 1 / Math.sqrt(width);
  fill(at.embed, POINTER_FEATURES * width, 1);
  fill(at.embedBias, width, 0.5);
  fill(at.mix, 2 * width * width, scale);
  fill(at.mixBias, width, 0.5);
  fill(at.rest, 2 * width * width, scale);
  fill(at.first, 4 * width, 0.5);
  values[at.direct + 3] = 8;
  return { width, values };
}

/** This function adds `m` transposed times `u` to `out`, and `scale` times the product of `u` and `v` to the gradient of `m`. */
function backProduct(m: Float64Array, grad: Float64Array, at: number, rows: number, cols: number, u: Float64Array, uFrom: number, v: Float64Array, vFrom: number, out?: Float64Array, outFrom = 0): void {
  for (let r = 0; r < rows; r++) {
    const g = u[uFrom + r]!;
    if (g === 0) continue;
    for (let c = 0; c < cols; c++) {
      grad[at + r * cols + c]! += g * v[vFrom + c]!;
      if (out !== undefined) out[outFrom + c]! += g * m[at + r * cols + c]!;
    }
  }
}

/** This function gives the log of the chance of an order, and it adds `scale` times the gradient of that log to `grad`. */
export function addGradient(model: PointerModel, features: Float64Array, order: readonly number[], scale: number, grad: Float64Array): number {
  const { width: d, values: w } = model;
  const at = pointerLayout(d);
  const n = order.length;
  const F = POINTER_FEATURES;
  const relu = (x: number): number => (x > 0 ? x : 0);
  // The forward pass of the encoder, with each number before its cut at 0.
  const e = new Float64Array(n * d);
  const g = new Float64Array(d);
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < d; k++) {
      let sum = w[at.embedBias + k]!;
      for (let c = 0; c < F; c++) sum += w[at.embed + k * F + c]! * features[i * F + c]!;
      e[i * d + k] = relu(sum);
      g[k]! += relu(sum) / n;
    }
  }
  const h = new Float64Array(n * d);
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < d; k++) {
      let sum = w[at.mixBias + k]!;
      for (let c = 0; c < d; c++) sum += w[at.global + k * d + c]! * g[c]! + w[at.mix + k * d + c]! * e[i * d + c]!;
      h[i * d + k] = relu(sum);
    }
  }
  const dh = new Float64Array(n * d);
  const live = new Set(Array.from({ length: n }, (_, i) => i));
  const rest = new Float64Array(d);
  for (let i = 0; i < n; i++) for (let k = 0; k < d; k++) rest[k]! += h[i * d + k]!;
  const m = new Float64Array(d);
  const q = new Float64Array(d);
  const dq = new Float64Array(d);
  const dm = new Float64Array(d);
  const score = new Float64Array(n);
  let left = 1;
  let log = 0;
  let last = -1;
  for (const next of order) {
    for (let k = 0; k < d; k++) m[k] = rest[k]! / live.size;
    let top = -Infinity;
    for (let k = 0; k < d; k++) {
      let sum = w[at.queryBias + k]! + w[at.left + k]! * left + (last < 0 ? w[at.first + k]! : 0);
      for (let c = 0; c < d; c++) sum += w[at.rest + k * d + c]! * m[c]! + (last < 0 ? 0 : w[at.last + k * d + c]! * h[last * d + c]!);
      q[k] = sum;
    }
    for (const i of live) {
      let sum = 0;
      for (let k = 0; k < d; k++) sum += w[at.point + k]! * relu(h[i * d + k]! + q[k]!);
      for (let c = 0; c < F; c++) sum += w[at.direct + c]! * features[i * F + c]!;
      score[i] = sum;
      top = Math.max(top, sum);
    }
    let total = 0;
    for (const i of live) total += Math.exp(score[i]! - top);
    log += score[next]! - top - Math.log(total);
    // The backward pass of the pointer and of the query.
    dq.fill(0);
    dm.fill(0);
    for (const i of live) {
      const u = scale * ((i === next ? 1 : 0) - Math.exp(score[i]! - top) / total);
      if (u === 0) continue;
      for (let c = 0; c < F; c++) grad[at.direct + c]! += u * features[i * F + c]!;
      for (let k = 0; k < d; k++) {
        const z = h[i * d + k]! + q[k]!;
        if (z <= 0) continue;
        grad[at.point + k]! += u * z;
        const back = u * w[at.point + k]!;
        dh[i * d + k]! += back;
        dq[k]! += back;
      }
    }
    for (let k = 0; k < d; k++) {
      grad[at.queryBias + k]! += dq[k]!;
      grad[at.left + k]! += dq[k]! * left;
      if (last < 0) grad[at.first + k]! += dq[k]!;
    }
    backProduct(w, grad, at.rest, d, d, dq, 0, m, 0, dm);
    if (last >= 0) backProduct(w, grad, at.last, d, d, dq, 0, h, last * d, dh, last * d);
    for (const i of live) for (let k = 0; k < d; k++) dh[i * d + k]! += dm[k]! / live.size;
    live.delete(next);
    for (let k = 0; k < d; k++) rest[k]! -= h[next * d + k]!;
    left = rowLeft(left, features[next * F]!);
    last = next;
  }
  // The backward pass of the encoder.
  const de = new Float64Array(n * d);
  const dg = new Float64Array(d);
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < d; k++) {
      if (h[i * d + k]! <= 0) dh[i * d + k] = 0;
      grad[at.mixBias + k]! += dh[i * d + k]!;
    }
    backProduct(w, grad, at.mix, d, d, dh, i * d, e, i * d, de, i * d);
    backProduct(w, grad, at.global, d, d, dh, i * d, g, 0, dg);
  }
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < d; k++) {
      de[i * d + k] = e[i * d + k]! > 0 ? de[i * d + k]! + dg[k]! / n : 0;
      grad[at.embedBias + k]! += de[i * d + k]!;
    }
    backProduct(w, grad, at.embed, d, F, de, i * d, features, i * F);
  }
  return log;
}

/**
 * This function gives the reward of each drawn order of one strip. The rule `mean` takes the ratio below the mean of the strip, over the
 * spread of the strip. The rule `best` gives 1 to the first best order, and 0 to each other one, when the strip has orders of different heights.
 */
export function gainsOf(ratios: readonly number[], rule: GainRule): number[] {
  const base = mean(ratios);
  const spread = Math.sqrt(mean(ratios.map((r) => (r - base) ** 2)));
  if (spread < 1e-9) return ratios.map(() => 0);
  const first = ratios.indexOf(Math.min(...ratios));
  return ratios.map((r, k) => (rule === "mean" ? (base - r) / spread : k === first ? 1 : 0));
}

/** This function gives the height of the decoder on an order, as a ratio to the objective bound. */
export function orderRatio(input: PackInput, order: readonly number[]): number {
  const output = packWith("maxrects", { ...input, items: order.map((i) => input.items[i]!) }, { rule: "bl", sortOrder: "input" });
  return ratioOf(input, output);
}

/**
 * This function gives the mean ratio of a model on some inputs, with the lowest layout of `samples` orders for each input. The first order
 * takes the largest scores, and each next one is a draw, as in `packLearnedOrder`. Each call has the same random stream, so two models compare.
 */
export function drawnRatio(model: PointerModel, inputs: readonly PackInput[], samples: number): number {
  const draw = drawBy(stepRandom(0, TRAIN_STAGE));
  return mean(
    inputs.map((input) => {
      const features = pointerFeatures(input);
      return Math.min(...Array.from({ length: samples }, (_, k) => orderRatio(input, pointerOrder(model, features, k === 0 ? pickLargest : draw))));
    }),
  );
}

/** This function trains a model with REINFORCE and Adam. `gainsOf` gives the reward of each order. The weights with the lowest `drawnRatio` win. */
export function train(specs: readonly StripSpec[], options: TrainOptions, log: (line: string) => void = () => {}): Trained {
  const rng = stepRandom(options.seed, TRAIN_STAGE);
  const model = startModel(options.width, rng);
  const { values } = model;
  const m = new Float64Array(values.length);
  const v = new Float64Array(values.length);
  const grad = new Float64Array(values.length);
  const validation = freshInputs(specs, VALIDATION_SEEDS, 160, options.maxItems);
  const coded = (): PointerModel => decodeModel(encodeModel(model));
  let best = coded();
  let least = drawnRatio(best, validation, options.samples);
  const history = [{ step: 0, ratio: least }];
  const each = Math.max(1, Math.floor(options.steps / 40));
  const draw = drawBy(rng);
  let spread = 0;
  for (let step = 1; step <= options.steps; step++) {
    grad.fill(0);
    let squares = 0;
    for (const input of freshInputs(specs, TRAIN_SEEDS + step * options.batch * specs.length + Math.floor(rng() * specs.length), options.batch, options.maxItems)) {
      const features = pointerFeatures(input);
      const orders = Array.from({ length: options.samples }, () => pointerOrder(model, features, draw));
      const ratios = orders.map((order) => orderRatio(input, order));
      const gains = gainsOf(ratios, options.gain);
      for (const [k, order] of orders.entries()) {
        const gain = gains[k]!;
        squares += gain * gain;
        if (gain !== 0) addGradient(model, features, order, gain, grad);
      }
    }
    // The scale of the gains makes the rate independent of the inputs.
    spread = step === 1 ? squares : 0.95 * spread + 0.05 * squares;
    const unit = Math.sqrt(spread * options.batch * options.samples) || 1;
    const rate = options.rate * (1 - (0.9 * step) / options.steps);
    for (let i = 0; i < values.length; i++) {
      const g = grad[i]! / unit;
      m[i] = 0.9 * m[i]! + 0.1 * g;
      v[i] = 0.999 * v[i]! + 0.001 * g * g;
      values[i]! += (rate * (m[i]! / (1 - 0.9 ** step))) / (Math.sqrt(v[i]! / (1 - 0.999 ** step)) + 1e-8);
    }
    if (step % each !== 0) continue;
    const now = coded();
    const ratio = drawnRatio(now, validation, options.samples);
    history.push({ step, ratio });
    log(`step ${step}: ${ratio.toFixed(4)}`);
    if (ratio >= least) continue;
    least = ratio;
    best = now;
  }
  return { model: best, history };
}

/** One line of the read: the mean ratio of a method over the held-out inputs, and its count of packs for each input. */
export interface ReadLine {
  readonly method: string;
  readonly packs: number;
  readonly mean: number;
}

/** A comparison of two methods over the same inputs, with a two-sided sign test. */
export interface ReadPair {
  readonly a: string;
  readonly b: string;
  /** The gain of `a` over `b`, in percent of `b`. */
  readonly gain: number;
  readonly wins: number;
  readonly losses: number;
  readonly p: number;
}

/** This function gives the ratios of each method on some inputs. `sorts` is the best result of all sort orders. */
export function readMethods(inputs: readonly PackInput[], samples: number): Map<string, { packs: number; ratios: number[] }> {
  const out = new Map<string, { packs: number; ratios: number[] }>();
  const add = (method: string, packs: number, run: (input: PackInput) => number): void => void out.set(method, { packs, ratios: inputs.map(run) });
  const sorted = SORT_ORDERS.map((sortOrder) => inputs.map((input) => ratioOf(input, packWith("maxrects", input, { rule: "bl", sortOrder }))));
  SORT_ORDERS.forEach((order, k) => out.set(order, { packs: 1, ratios: sorted[k]! }));
  out.set("sorts", { packs: SORT_ORDERS.length, ratios: inputs.map((_, i) => Math.min(...sorted.map((line) => line[i]!))) });
  add("restarts", samples, (input) => ratioOf(input, packWith("restarts", input, { iterations: samples })));
  // The control: the same decoder and the same draws, with the start weights. Its gain over a sort comes from the draws only.
  const start = startModel(LEARNED_MODEL.width, stepRandom(1, TRAIN_STAGE));
  add("start", 1, (input) => ratioOf(input, packModelOrder(start, input, { samples: 1 })));
  add("start-drawn", samples, (input) => ratioOf(input, packModelOrder(start, input, { samples })));
  add("learned", 1, (input) => ratioOf(input, packLearnedOrder(input, { samples: 1 })));
  add("learned-drawn", samples, (input) => ratioOf(input, packLearnedOrder(input, { samples })));
  return out;
}

/** This function compares two methods of a read. */
export function readPair(lines: ReadonlyMap<string, { readonly ratios: readonly number[] }>, a: string, b: string): ReadPair {
  const left = lines.get(a)!.ratios;
  const right = lines.get(b)!.ratios;
  const wins = left.filter((r, i) => r < right[i]! - 1e-9).length;
  const losses = left.filter((r, i) => r > right[i]! + 1e-9).length;
  return { a, b, gain: (100 * (mean(right) - mean(left))) / mean(right), wins, losses, p: wins + losses > 0 ? signTest(wins, losses, 2) : 1 };
}

/** This function gives the text of `src/pointer-weights.ts`. */
export function weightsText(model: PointerModel, source: string): string {
  return `// This file is generated. Do not edit it. \`bench/pointer-train.ts --write\` writes it.

/** The training that gave the weights. */
export const POINTER_SOURCE: string = ${JSON.stringify(source)};

/** The weights of the pointer network of roadmap item k89, as a text of \`encodeModel\`. */
export const POINTER_WEIGHTS: string = ${JSON.stringify(encodeModel(model))};
`;
}

/** This function writes a report as JSON, with its folder. */
function writeReport(file: string, report: object): void {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, `${JSON.stringify(report, null, 1)}\n`);
}

function main(): void {
  const { values: flags } = parseArgs({
    options: {
      out: { type: "string" },
      width: { type: "string", default: "16" },
      steps: { type: "string", default: "4000" },
      batch: { type: "string", default: "16" },
      samples: { type: "string", default: "8" },
      rate: { type: "string", default: "0.003" },
      seed: { type: "string", default: "1" },
      "max-items": { type: "string", default: "60" },
      gain: { type: "string", default: "mean" },
      write: { type: "boolean", default: false },
      read: { type: "boolean", default: false },
      fresh: { type: "string" },
    },
  });
  if (flags.out === undefined) throw new Error("Give --out <file>.");
  const specs = heldOutSpecs();
  if (flags.read) {
    // `--fresh <count>` reads new strips of the same specs, of each size. Without it, the read is over the corpus.
    const inputs = flags.fresh === undefined ? specs.flatMap((spec) => spec.seeds.map((seed) => inputOf(spec, seed))) : freshInputs(specs, FRESH_SEEDS, Number(flags.fresh), Infinity);
    const lines = readMethods(inputs, 16);
    const rows: ReadLine[] = [...lines].map(([method, { packs, ratios }]) => ({ method, packs, mean: mean(ratios) }));
    const single = rows.filter((row) => (SORT_ORDERS as readonly string[]).includes(row.method)).reduce((a, b) => (b.mean < a.mean ? b : a)).method;
    const pairs = [readPair(lines, "learned", single), readPair(lines, "learned", "height-desc"), readPair(lines, "learned", "start"), readPair(lines, "learned-drawn", "start-drawn"), readPair(lines, "learned-drawn", "sorts"), readPair(lines, "learned-drawn", "restarts")];
    const cost = [20, 50, 100, 200].map((n) => ({ n, ...pointerCost(LEARNED_MODEL.width, n) }));
    writeReport(flags.out, { inputs: inputs.length, single, rows, pairs, cost, ratios: Object.fromEntries([...lines].map(([method, { ratios }]) => [method, ratios])) });
    console.log(JSON.stringify({ inputs: inputs.length, rows, pairs, cost }, null, 1));
    return;
  }
  const options: TrainOptions = {
    width: Number(flags.width),
    steps: Number(flags.steps),
    batch: Number(flags.batch),
    samples: Number(flags.samples),
    rate: Number(flags.rate),
    seed: Number(flags.seed),
    maxItems: Number(flags["max-items"]),
    gain: flags.gain === "best" ? "best" : "mean",
  };
  const { model, history } = train(specs, options, (line) => console.log(line));
  writeReport(flags.out, { options, history, model: encodeModel(model) });
  const source = `bench/pointer-train.ts --width ${options.width} --steps ${options.steps} --batch ${options.batch} --samples ${options.samples} --rate ${options.rate} --seed ${options.seed} --max-items ${options.maxItems} --gain ${options.gain}`;
  if (flags.write) writeFileSync(join(import.meta.dirname, "..", "src", "pointer-weights.ts"), weightsText(model, source));
}

if (process.argv[1]?.endsWith("pointer-train.ts") === true) main();
