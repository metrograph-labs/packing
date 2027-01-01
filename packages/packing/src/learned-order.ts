// The function `packLearnedOrder` of roadmap item k89 (`docs/PACKER.md`, "The learned order"). A pointer network gives the order of the items,
// and `maxrects` with the rule `bl` places them in that order. Nothing default uses it.

import { stepRandom } from "@mark1russell7/layout-contract";
import type { PackInput, PackOutput } from "./contract.ts";
import { byRank, rankSorted } from "./frame.ts";
import { decodeModel, drawBy, pickLargest, pointerCost, pointerFeatures, pointerOrder, type PointerModel } from "./pointer-order.ts";
import { POINTER_WEIGHTS } from "./pointer-weights.ts";
import { maxrects } from "./maxrects-strategy.ts";
import { runStrategy } from "./pack-strategy.ts";

/** The options of `packLearnedOrder`. */
export interface LearnedOrderOptions {
  /** The count of the orders that the decoder packs. The first one takes the best score at each step, and each next one is a draw. The default is 16. */
  samples?: number;
  /** The seed of the draws. The default is 0. */
  seed?: number;
}

/** The id of the trace stage of `packLearnedOrder`. */
export const LEARNED_ORDER_STAGE = "learned-order";

/** The default count of the orders. */
export const LEARNED_ORDER_SAMPLES = 16;

/** The trained model of the package. */
export const LEARNED_MODEL: PointerModel = /* @__PURE__ */ decodeModel(POINTER_WEIGHTS);

/**
 * This function packs a strip with a learned order (idea R20 of the survey, catalog row `learn-order-pointer`).
 *
 * - A pointer network gives the order of the items. The decoder is `maxrects` with the rule `bl` and the sort order `input`.
 * - The first order takes the item with the largest score at each step. Each next order draws the items by their scores.
 * - The lowest layout wins, and an earlier order wins a tie. The count `samples` is the only limit, so no clock changes the output.
 * - On strips of 60 items or fewer it is lower than the best of the sort orders, and on larger strips it is higher (`docs/BENCH.md`).
 * - The network has weights from generated strips with no turns. The decoder reads each other field of the input.
 */
export function packLearnedOrder(input: PackInput, options: LearnedOrderOptions = {}): PackOutput {
  return packModelOrder(LEARNED_MODEL, input, options);
}

/** This function is `packLearnedOrder` with another model. The bench uses it for the model before the training. */
export function packModelOrder(model: PointerModel, input: PackInput, options: LearnedOrderOptions = {}): PackOutput {
  const samples = options.samples ?? LEARNED_ORDER_SAMPLES;
  if (!Number.isInteger(samples) || samples < 1) throw new RangeError(`The samples of the learned order are a whole number of 1 or more, not ${String(samples)}.`);
  const seed = options.seed ?? 0;
  const items = byRank(input.items);
  const features = pointerFeatures({ ...input, items });
  const draw = drawBy(stepRandom(seed, LEARNED_ORDER_STAGE));
  const seen = new Set<string>();
  let best: PackOutput | undefined;
  let kept = 0;
  for (let k = 0; k < samples; k++) {
    const order = pointerOrder(model, features, k === 0 ? pickLargest : draw);
    const key = order.join();
    if (seen.has(key)) continue;
    seen.add(key);
    const output = runStrategy(maxrects, { ...input, items: order.map((i, rank) => ({ ...items[i]!, rank })) }, { rule: "bl", sortOrder: "input" }, seed);
    if (best !== undefined && (output.overflow.length > best.overflow.length || (output.overflow.length === best.overflow.length && output.size.h >= best.size.h))) continue;
    best = output;
    kept = k;
  }
  const cost = pointerCost(model.width, items.length);
  const measures = { "order.parameters": cost.parameters, "order.operations": cost.operations * samples, "order.packs": seen.size, "order.kept": kept, "pack.overflow": best!.overflow.length };
  const output = rankSorted(best!, new Map(items.map((item, i) => [item.id, i])));
  return { ...output, trace: [{ id: LEARNED_ORDER_STAGE, measures }] };
}
