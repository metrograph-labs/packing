// The standalone strategies that pack a strip with a proved bound or with a search.

import { type BeamOptions, beamStrip } from "../beam.ts";
import { type BinaryHeightOptions, packBinaryHeight } from "../binary-height.ts";
import type { PackInput, PackOutput } from "../contract.ts";
import { exactStrip, type ExactStripOptions, exactStripRefusal } from "../exact-strip.ts";
import { FIVE_BLOCK_NODE_LIMIT, type FiveBlockOptions, fiveBlockRefusal, packFiveBlock } from "../five-block.ts";
import { insertionPack, insertionRefusal } from "../insertion.ts";
import { LEARNED_ORDER_SAMPLES, type LearnedOrderOptions, packLearnedOrder } from "../learned-order.ts";
import { sleatorRefusal, sleatorStrip } from "../sleator.ts";
import { steinbergStrip } from "../steinberg.ts";
import { assertSupported, type PackContext, refusal, type Strategy } from "../strategy.ts";
import { packWidthReduction, WIDTH_REDUCTION_TRIALS, WIDTH_REDUCTION_WIDTHS, type WidthReductionOptions, widthReductionRefusal } from "../width-reduction.ts";
import { assertCount, cells, FREE_SUPPORTS, PLAIN_SUPPORTS, refusing, STRIP_SUPPORTS, wrapped } from "./shared.ts";

/** The node limit of the strategy `exact-strip`. The function `exactStrip` has a higher limit of its own. */
export const EXACT_STRATEGY_NODE_LIMIT = 100_000;

/** The trials of the strategy `binary-height`. The function `packBinaryHeight` has a higher default. */
export const BINARY_HEIGHT_TRIALS = 32;

/** The strategy `sleator`: `sleatorStrip` of roadmap item k52. Its proved bound is 2.5 times the optimum. */
export const sleatorStrategy: Strategy<Record<string, never>> = {
  id: "sleator",
  family: "sleator",
  catalog: [],
  supports: STRIP_SUPPORTS,
  defaults: {},
  deterministic: true,
  pack(input: PackInput): PackOutput {
    assertSupported(sleatorStrategy.supports, input);
    const reason = sleatorRefusal(input);
    if (reason !== null) throw refusal(reason);
    return sleatorStrip(input).output;
  },
};

/** The strategy `five-block`: `packFiveBlock` for boxes of one size. It refuses an input with two sizes. */
export const fiveBlockStrategy: Strategy<FiveBlockOptions> = {
  id: "five-block",
  family: "five-block",
  catalog: ["identical-five-block"],
  supports: /* @__PURE__ */ cells({ containerSize: ["fixed", "freeHeight"] }),
  defaults: { nodeLimit: FIVE_BLOCK_NODE_LIMIT },
  deterministic: true,
  pack(input: PackInput, options: FiveBlockOptions): PackOutput {
    assertSupported(fiveBlockStrategy.supports, input);
    const reason = fiveBlockRefusal(input);
    if (reason !== null) throw refusal(reason);
    return refusing(() => packFiveBlock(input, options).output);
  },
};

/** The strategy `width-reduction`: `packWidthReduction` for a free width and a free height. The context gives the seed. */
export const widthReductionStrategy: Strategy<WidthReductionOptions> = {
  id: "width-reduction",
  family: "width-reduction",
  catalog: ["width-dynamic-reduction"],
  supports: FREE_SUPPORTS,
  defaults: { widths: WIDTH_REDUCTION_WIDTHS, trials: WIDTH_REDUCTION_TRIALS },
  deterministic: true,
  pack(input: PackInput, options: WidthReductionOptions, context: PackContext): PackOutput {
    assertSupported(widthReductionStrategy.supports, input);
    assertCount(input);
    const reason = widthReductionRefusal(input);
    if (reason !== null) throw refusal(reason);
    return refusing(() => packWidthReduction(input, { seed: context.seed, ...options }).output);
  },
};

/** The strategy `beam`: `beamStrip` of roadmap item k85. It has no catalog row, because this first slice is not the method of either beam row. */
export const beamStrategy: Strategy<BeamOptions> = {
  id: "beam",
  family: "beam",
  catalog: [],
  supports: STRIP_SUPPORTS,
  defaults: {},
  deterministic: true,
  pack(input: PackInput, options: BeamOptions): PackOutput {
    assertSupported(beamStrategy.supports, input);
    const reason = sleatorRefusal(input);
    if (reason !== null) throw refusal(reason);
    return refusing(() => beamStrip(input, options).output);
  },
};

/** The strategy `exact-strip`: `exactStrip` of roadmap item k10, with a lower node limit. At the limit, it gives its best layout with no proof. */
export const exactStripStrategy: Strategy<ExactStripOptions> = {
  id: "exact-strip",
  family: "exact",
  catalog: [],
  supports: STRIP_SUPPORTS,
  defaults: { nodeLimit: EXACT_STRATEGY_NODE_LIMIT },
  deterministic: true,
  pack(input: PackInput, options: ExactStripOptions): PackOutput {
    assertSupported(exactStripStrategy.supports, input);
    const reason = exactStripRefusal(input);
    if (reason !== null) throw refusal(reason);
    return exactStrip(input, options).output;
  },
};

/** The strategy `binary-height`: `packBinaryHeight` of roadmap item k81, with fewer trials. The context gives the seed. */
export const binaryHeightStrategy: Strategy<BinaryHeightOptions> = {
  id: "binary-height",
  family: "binary-height",
  catalog: ["search-binary-height"],
  supports: STRIP_SUPPORTS,
  defaults: { trials: BINARY_HEIGHT_TRIALS },
  deterministic: true,
  pack(input: PackInput, options: BinaryHeightOptions, context: PackContext): PackOutput {
    assertSupported(binaryHeightStrategy.supports, input);
    assertCount(input);
    return refusing(() => packBinaryHeight(input, { seed: context.seed, ...options }).output);
  },
};

/** The strategy `learned-order`: `packLearnedOrder` of roadmap item k89. A trained network gives the orders of a bottom-left packer. */
export const learnedOrderStrategy: Strategy<LearnedOrderOptions> = {
  id: "learned-order",
  family: "learned-order",
  catalog: ["learn-order-pointer"],
  supports: /* @__PURE__ */ cells({ containerSize: ["fixed", "freeHeight"] }),
  defaults: { samples: LEARNED_ORDER_SAMPLES },
  deterministic: true,
  pack(input: PackInput, options: LearnedOrderOptions, context: PackContext): PackOutput {
    assertSupported(learnedOrderStrategy.supports, input);
    assertCount(input);
    return refusing(() => packLearnedOrder(input, { seed: context.seed, ...options }));
  },
};

/** The strategy `steinberg`: `steinbergStrip` of roadmap item k52. Its proved bound is two times the larger of the area bound and the tallest box. */
export const steinbergStrategy: Strategy<Record<string, never>> = /* @__PURE__ */ wrapped<Record<string, never>>(
  { id: "steinberg", family: "steinberg", catalog: [], supports: PLAIN_SUPPORTS, defaults: {} },
  sleatorRefusal,
  (input) => steinbergStrip(input),
);

/** The strategy `insertion`: `insertionPack` of roadmap item k30 with no earlier tree. Each box goes next to the node that adds the least height. */
export const insertionStrategy: Strategy<Record<string, never>> = /* @__PURE__ */ wrapped<Record<string, never>>(
  { id: "insertion", family: "insertion", catalog: ["incremental-git"], supports: PLAIN_SUPPORTS, defaults: {} },
  insertionRefusal,
  (input) => insertionPack(input).output,
);
