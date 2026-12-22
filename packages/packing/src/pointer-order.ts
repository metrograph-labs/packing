// The pointer network of roadmap item k89 (`docs/PACKER.md`, "The learned order", idea R20 of the survey, catalog row `learn-order-pointer`).
// It reads the items of a strip and points at the next item, step by step, until each item has a place in the order (Vinyals 2015).
// The code has only the four operations and comparisons, so the order is the same on each platform. `bench/pointer-train.ts` trains it.

import type { PackInput } from "./contract.ts";

/** The count of the features of one item. */
export const POINTER_FEATURES = 6;

/** The model: the width of its hidden layer and its parameters in the layout of `pointerLayout`. */
export interface PointerModel {
  readonly width: number;
  readonly values: Float64Array;
}

/**
 * The start index of each part of the parameters, and their count.
 *
 * - The encoder: `embed`, `embedBias`, `mix`, `global` and `mixBias`.
 * - The query of a step: `rest` reads the items without a place, and `last` reads the last item. At the start, `first` stands for the last item.
 * - The rest of the query: `left` reads the free width of the row, and `queryBias` is a constant.
 * - The pointer: `point` reads the hidden layer, and `direct` reads the features.
 */
export type PointerLayout = Readonly<Record<"embed" | "embedBias" | "mix" | "global" | "mixBias" | "rest" | "last" | "first" | "left" | "queryBias" | "point" | "direct" | "count", number>>;

/** The cost of the model on one input. No value depends on a clock. */
export interface PointerCost {
  /** The count of the parameters. */
  readonly parameters: number;
  /** The count of the multiplications of one order. */
  readonly operations: number;
}

/** This function picks the next item from the scores of the items without a place. It gives a position of `live`. */
export type PointerChoice = (scores: Float64Array, live: readonly number[]) => number;

/** This function gives the place of each part of the parameters of a model with a hidden layer of `width` numbers. */
export function pointerLayout(width: number): PointerLayout {
  const sizes = {
    embed: POINTER_FEATURES * width,
    embedBias: width,
    mix: width * width,
    global: width * width,
    mixBias: width,
    rest: width * width,
    last: width * width,
    first: width,
    left: width,
    queryBias: width,
    point: width,
    direct: POINTER_FEATURES,
  };
  let count = 0;
  const at = Object.entries(sizes).map(([name, size]) => {
    const start = count;
    count += size;
    return [name, start] as const;
  });
  return { ...(Object.fromEntries(at) as Record<keyof typeof sizes, number>), count };
}

/**
 * This function gives the features of each item, one row for each item.
 *
 * - The first two are the width and the height over the strip width.
 * - The next three are the width, the height and the area over the largest one.
 * - The last one is the short side over the long side.
 */
export function pointerFeatures(input: PackInput): Float64Array {
  const { items } = input;
  const strip = input.container.w ?? 0;
  if (!(strip > 0) || !Number.isFinite(strip)) throw new RangeError("The learned order needs a strip with a positive finite width.");
  let w = 0;
  let h = 0;
  let area = 0;
  for (const item of items) {
    w = Math.max(w, item.w);
    h = Math.max(h, item.h);
    area = Math.max(area, item.w * item.h);
  }
  const share = (a: number, b: number): number => (b > 0 ? a / b : 0);
  const out = new Float64Array(items.length * POINTER_FEATURES);
  items.forEach((item, i) => {
    const long = Math.max(item.w, item.h);
    out.set([item.w / strip, item.h / strip, share(item.w, w), share(item.h, h), share(item.w * item.h, area), share(Math.min(item.w, item.h), long)], i * POINTER_FEATURES);
  });
  return out;
}

/** This function adds the product of a matrix at `at` and a vector to `out`. The matrix has `rows` rows, one for each number of `out`. */
function addProduct(out: Float64Array, to: number, rows: number, m: Float64Array, at: number, v: Float64Array, from: number, size: number): void {
  for (let r = 0; r < rows; r++) {
    let sum = 0;
    for (let c = 0; c < size; c++) sum += m[at + r * size + c]! * v[from + c]!;
    out[to + r]! += sum;
  }
}

/** This function gives the hidden layer of each item: its features, then the mean of all items. */
export function pointerHidden(model: PointerModel, features: Float64Array): Float64Array {
  const { width: d, values } = model;
  const at = pointerLayout(d);
  const n = features.length / POINTER_FEATURES;
  const first = new Float64Array(n * d);
  const mean = new Float64Array(d);
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < d; k++) first[i * d + k] = values[at.embedBias + k]!;
    addProduct(first, i * d, d, values, at.embed, features, i * POINTER_FEATURES, POINTER_FEATURES);
    for (let k = 0; k < d; k++) {
      const e = Math.max(first[i * d + k]!, 0);
      first[i * d + k] = e;
      mean[k]! += e / n;
    }
  }
  const base = values.slice(at.mixBias, at.mixBias + d);
  addProduct(base, 0, d, values, at.global, mean, 0, d);
  const hidden = new Float64Array(n * d);
  for (let i = 0; i < n; i++) {
    hidden.set(base, i * d);
    addProduct(hidden, i * d, d, values, at.mix, first, i * d, d);
    for (let k = 0; k < d; k++) hidden[i * d + k] = Math.max(hidden[i * d + k]!, 0);
  }
  return hidden;
}

/** This function gives the free width of a row after an item, as a share of the strip width. An item that does not fit starts a new row. */
export function rowLeft(left: number, width: number): number {
  return width <= left ? left - width : Math.max(1 - width, 0);
}

/** This function gives the order of a model: at each step, `choose` picks one of the items without a place. The result has indexes of items. */
export function pointerOrder(model: PointerModel, features: Float64Array, choose: PointerChoice): number[] {
  const { width: d, values } = model;
  const at = pointerLayout(d);
  const n = features.length / POINTER_FEATURES;
  const hidden = pointerHidden(model, features);
  const live = Array.from({ length: n }, (_, i) => i);
  const rest = new Float64Array(d);
  for (let i = 0; i < n; i++) for (let k = 0; k < d; k++) rest[k]! += hidden[i * d + k]!;
  const mean = new Float64Array(d);
  const query = new Float64Array(d);
  const scores = new Float64Array(n);
  const order: number[] = [];
  let left = 1;
  while (live.length > 0) {
    for (let k = 0; k < d; k++) {
      mean[k] = rest[k]! / live.length;
      query[k] = values[at.queryBias + k]! + values[at.left + k]! * left;
    }
    addProduct(query, 0, d, values, at.rest, mean, 0, d);
    const last = order.at(-1);
    if (last === undefined) for (let k = 0; k < d; k++) query[k]! += values[at.first + k]!;
    else addProduct(query, 0, d, values, at.last, hidden, last * d, d);
    for (const [slot, i] of live.entries()) {
      let score = 0;
      for (let k = 0; k < d; k++) score += values[at.point + k]! * Math.max(hidden[i * d + k]! + query[k]!, 0);
      for (let k = 0; k < POINTER_FEATURES; k++) score += values[at.direct + k]! * features[i * POINTER_FEATURES + k]!;
      scores[slot] = score;
    }
    const slot = choose(scores, live);
    const next = live[slot]!;
    live.splice(slot, 1);
    order.push(next);
    for (let k = 0; k < d; k++) rest[k]! -= hidden[next * d + k]!;
    left = rowLeft(left, features[next * POINTER_FEATURES]!);
  }
  return order;
}

/** This function picks the largest score. A tie keeps the earlier item. */
export const pickLargest: PointerChoice = (scores, live) => {
  let best = 0;
  for (let slot = 1; slot < live.length; slot++) if (scores[slot]! > scores[best]!) best = slot;
  return best;
};

/** This function gives the weight of a score `x` under the largest score, with `x` of 0 or less. It is near `exp(x)`, with products only. */
export function softWeight(x: number): number {
  let y = Math.max(1 + x / 1024, 0);
  for (let i = 0; i < 10; i++) y *= y;
  return y;
}

/** This function gives a choice that draws an item, each with a chance in proportion to `softWeight` of its score. */
export function drawBy(rng: () => number): PointerChoice {
  return (scores, live) => {
    const top = scores[pickLargest(scores, live)]!;
    let sum = 0;
    for (let slot = 0; slot < live.length; slot++) sum += softWeight(scores[slot]! - top);
    let mark = rng() * sum;
    for (let slot = 0; slot < live.length; slot++) {
      mark -= softWeight(scores[slot]! - top);
      if (mark < 0) return slot;
    }
    return live.length - 1;
  };
}

/** This function gives the cost of one order of `n` items. The step loop reads each item without a place, so the count grows with the square of `n`. */
export function pointerCost(width: number, n: number): PointerCost {
  const encoder = n * (POINTER_FEATURES * width + width * width) + width * width;
  const queries = n * (2 * width * width + width);
  const pointers = ((n * (n + 1)) / 2) * (width + POINTER_FEATURES);
  return { parameters: pointerLayout(width).count, operations: n === 0 ? 0 : encoder + queries + pointers };
}

/** The largest level of a stored parameter. A level is a whole number from `-LEVELS` to `LEVELS`. */
const LEVELS = 45;

/** The character code of the level 0. Each level is one printable character, with no quote and no control character. */
const ZERO = 80;

/** This function gives the text of a model: for each part, its largest value and one character for each parameter. */
export function encodeModel(model: PointerModel): string {
  const at = pointerLayout(model.width);
  const starts = Object.values(at);
  const parts = starts.slice(0, -1).map((start, i) => {
    const part = model.values.subarray(start, starts[i + 1]);
    const top = part.reduce((a, v) => Math.max(a, Math.abs(v)), 0);
    const scale = Number((top / LEVELS).toPrecision(6));
    const text = Array.from(part, (v) => String.fromCharCode(ZERO + (scale === 0 ? 0 : Math.max(-LEVELS, Math.min(LEVELS, Math.round(v / scale)))))).join("");
    return `${scale} ${text}`;
  });
  return [String(model.width), ...parts].join("\n");
}

/** This function reads a text of `encodeModel`. It throws a `RangeError` for a text with a wrong length. */
export function decodeModel(text: string): PointerModel {
  const [head, ...parts] = text.split("\n");
  const width = Number(head);
  const at = pointerLayout(width);
  const starts = Object.values(at);
  const values = new Float64Array(at.count);
  if (parts.length !== starts.length - 1) throw new RangeError(`The model text has ${parts.length} parts, not ${starts.length - 1}.`);
  for (const [i, part] of parts.entries()) {
    const cut = part.indexOf(" ");
    const scale = Number(part.slice(0, cut));
    const size = starts[i + 1]! - starts[i]!;
    if (part.length - cut - 1 !== size) throw new RangeError(`The part ${i} of the model text has ${part.length - cut - 1} parameters, not ${size}.`);
    for (let k = 0; k < size; k++) values[starts[i]! + k] = (part.charCodeAt(cut + 1 + k) - ZERO) * scale;
  }
  return { width, values };
}
