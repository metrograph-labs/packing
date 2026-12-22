// The dynamic reduction of the width (He 2015, docs/PACKER.md, "The reduction of the width"): a container with a free width and a free height.
// The search starts with a wide strip. Each step looks for a better layout at one width, then the strip gets narrower.
// The strategy `width-reduction` of `src/standalone-strategies.ts` wraps the function. No default uses it.

import { EPS, stepRandom } from "@mark1russell7/layout-contract";
import { boxesOf, decode, firstOrders, outputOf, searchOrder, type Box, type Layout } from "./binary-height.ts";
import { marginOf, type PackInput, type PackOutput } from "./contract.ts";
import { aspectError } from "./free-width.ts";
import { pairedIds } from "./overflow.ts";

/** The id of the random stream and of the trace stage of `packWidthReduction`. */
export const WIDTH_REDUCTION_STAGE: string = "width-reduction";

/** The default count of the widths. */
export const WIDTH_REDUCTION_WIDTHS = 96;

/** The default count of the decoded orders of one search. */
export const WIDTH_REDUCTION_TRIALS = 32;

/** The first width and the last width, as a factor on the width of a full container with the target aspect. */
const SPREAD = 1.6;

/** The part of the objective that a new layout must gain. It keeps the search from steps of the size of a rounding error. */
const GAIN = 1e-9;

/** The options of `packWidthReduction`. */
export interface WidthReductionOptions {
  /** The count of the widths between the first width and the last width. It is a whole number of 1 or more. The default is 96. */
  readonly widths?: number;
  /** The count of the decoded orders of one search. It is a whole number of 1 or more. The default is 32. */
  readonly trials?: number;
  /** The seed of the random stream. The default is 0. */
  readonly seed?: number;
}

/** The result of `packWidthReduction`. */
export interface WidthReductionResult {
  /** The layout, with each item placed. Its size is the box of the content. */
  readonly output: PackOutput;
  /** The objective of `output`: the area times `1 + aspectWeight * aspectError`, as in `packFree`. Lower is better. */
  readonly objective: number;
  /** The objective of the best layout at the first width, before the search. */
  readonly firstObjective: number;
  /** The count of the searches. A width with a better layout gets one more search. */
  readonly steps: number;
  /** The count of the decoded orders, over all widths. */
  readonly decoded: number;
}

/** The target of the shape: the aspect and the weight of its error. */
interface Target {
  readonly aspect: number;
  readonly weight: number;
}

/** This function gives the reason that `packWidthReduction` refuses an input, or `null` when it accepts the input. */
export function widthReductionRefusal(input: PackInput): string | null {
  const { container, items } = input;
  if (container.fixed !== "none") return "the container has a fixed side";
  if (container.shape !== undefined || (container.inset ?? 0) !== 0) return "the container has a shape or an inset";
  if ((input.obstacles?.length ?? 0) > 0) return "the input has obstacles";
  if ((input.gap ?? 0) !== 0 || pairedIds(input).size > 0) return "the input has a gap";
  if (!((container.aspect ?? 1) > 0) || !((container.aspectWeight ?? 1) >= 0)) return "the aspect must be above 0, and its weight must be 0 or more";
  for (const item of items) {
    if (!(item.w > 0 && item.h > 0 && Number.isFinite(item.w) && Number.isFinite(item.h))) return `item ${item.id} needs positive finite sizes`;
    if (item.shape !== undefined || item.locked === true) return `item ${item.id} has a shape or a lock`;
    const m = marginOf(item);
    if (m.top !== 0 || m.right !== 0 || m.bottom !== 0 || m.left !== 0) return `item ${item.id} has a margin`;
  }
  return null;
}

/** This function gives the objective of a box: its area times `1 + weight * aspectError`. */
const objectiveOf = (w: number, h: number, target: Target): number => w * h * (1 + target.weight * aspectError(w, h, target.aspect));

/**
 * This function gives the largest height at which a box of the width `w` has an objective below `best`.
 * Above the height of the target aspect the objective grows with the height. Below it, the objective grows up to one peak, and it is not below `best` after the peak.
 */
export function heightLimit(w: number, best: number, target: Target): number {
  const middle = w / target.aspect;
  const over = objectiveOf(w, middle, target) < best;
  const peak = target.weight > 1 ? middle * Math.exp(1 / target.weight - 1) : middle;
  let low = over ? middle : 0;
  let high = over ? best / w : peak;
  if (!over && objectiveOf(w, peak, target) < best) return peak;
  for (let k = 0; k < 60; k++) {
    const h = (low + high) / 2;
    if (objectiveOf(w, h, target) < best) low = h;
    else high = h;
  }
  return low;
}

/** This function gives the width of the content of a layout. */
function contentWidth(input: PackInput, layout: Layout): number {
  return layout.spots.reduce((right, s) => Math.max(right, s.x + (s.turned ? input.items[s.index]!.h : input.items[s.index]!.w)), 0);
}

/**
 * This function packs a container of a free width and a free height with the least-injury idea of a reduction step by step. It throws a `RangeError` for an input that `widthReductionRefusal` refuses.
 *
 * 1. The first strip is wide. Its best layout of three orders gives the first objective.
 * 2. Each step takes one width, and it calculates the height at which a layout is better than the best layout.
 * 3. A swap search looks for an order that places each item under that height. The best order so far is one of its starts. A width with too little area gets no search.
 * 4. A better layout keeps the width, with a lower height. A search with no layout makes the strip narrower.
 *
 * The aspect and its weight come from the container, as in `packFree`. The same input and options give the same bytes.
 */
export function packWidthReduction(input: PackInput, options: WidthReductionOptions = {}): WidthReductionResult {
  const reason = widthReductionRefusal(input);
  if (reason !== null) throw new RangeError(`packWidthReduction refuses the input: ${reason}.`);
  const widths = options.widths ?? WIDTH_REDUCTION_WIDTHS;
  const trials = options.trials ?? WIDTH_REDUCTION_TRIALS;
  for (const [name, value] of [["widths", widths], ["trials", trials]] as const) {
    if (!Number.isInteger(value) || value < 1) throw new RangeError(`The ${name} of packWidthReduction are a whole number of 1 or more, not ${value}.`);
  }
  if (input.items.length === 0) return { output: { placements: [], overflow: [], size: { w: 0, h: 0 }, moved: [] }, objective: 0, firstObjective: 0, steps: 0, decoded: 0 };
  const target: Target = { aspect: input.container.aspect ?? 1, weight: input.container.aspectWeight ?? 1 };
  const boxes = boxesOf(input);
  const starts = firstOrders(boxes);
  const least = Math.max(...boxes.map((b) => (b.turns ? Math.min(b.w, b.h) : b.w)));
  const area = boxes.reduce((sum, b) => sum + b.w * b.h, 0);
  const full = Math.sqrt(area * target.aspect);
  const last = Math.max(least, full / SPREAD);
  const first = Math.max(least, full * SPREAD);
  const step = Math.max(EPS, (first - last) / widths);
  const read = (layout: Layout): { layout: Layout; w: number; objective: number } => {
    const w = contentWidth(input, layout);
    return { layout, w, objective: objectiveOf(w, layout.top, target) };
  };
  let best = starts.map((order) => read(decode(order, first, Infinity))).reduce((a, b) => (b.objective < a.objective ? b : a));
  const firstObjective = best.objective;
  const r = stepRandom(options.seed ?? 0, WIDTH_REDUCTION_STAGE);
  let decoded = starts.length;
  let steps = 0;
  let width = first;
  while (width >= last - EPS) {
    const limit = heightLimit(width, best.objective * (1 - GAIN), target);
    // The area of the boxes needs more height than the limit, so no layout of this width is better.
    if (area / width > limit + EPS) {
      width -= step;
      continue;
    }
    const warm: readonly (readonly Box[])[] = [best.layout.order, ...starts];
    // The start with the least area that has no place goes into the search. A tie goes to the best order so far.
    const start = warm.map((order) => decode(order, width, limit)).reduce((a, b) => (b.missing < a.missing ? b : a));
    const found = start.missing === 0 ? { layout: start, decoded: 0 } : searchOrder(start.order, width, limit, trials, r);
    decoded += warm.length + found.decoded;
    steps++;
    const next = found.layout.missing === 0 ? read(found.layout) : undefined;
    // A layout can be narrower than the strip, and then its aspect error can be larger. Only the real objective counts.
    if (next !== undefined && next.objective < best.objective * (1 - GAIN)) {
      best = next;
      width = Math.min(width, best.w);
    } else width -= step;
  }
  const measures = { "width-reduction.steps": steps, "width-reduction.decoded": decoded, "width-reduction.gain": 1 - best.objective / firstObjective };
  const output: PackOutput = { ...outputOf(input, best.layout, best.w), trace: [{ id: WIDTH_REDUCTION_STAGE, measures }] };
  return { output, objective: best.objective, firstObjective, steps, decoded };
}
