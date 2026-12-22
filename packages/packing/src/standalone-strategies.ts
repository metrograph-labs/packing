// The strategies of roadmap item k141. Each strategy here wraps one standalone function, so `packWith`, the bench and the sites reach it.
// The functions keep their own API. These strategies are not in the registry, `pack` or `SELECT_TABLE`. `strategy-list.ts` lists them, and `packSpace` has their points (roadmap item k142).

import { beamStrip, type BeamOptions } from "./beam.ts";
import { packBinaryHeight, type BinaryHeightOptions } from "./binary-height.ts";
import type { PackInput, PackOutput } from "./contract.ts";
import { cornerPoints, extremePoints, skylineScore } from "./corner-places.ts";
import { exactStrip, exactStripRefusal, type ExactStripOptions } from "./exact-strip.ts";
import { FIVE_BLOCK_NODE_LIMIT, fiveBlockRefusal, packFiveBlock, type FiveBlockOptions } from "./five-block.ts";
import { columnsLinearPartition, masonryLpt, masonryShortest, type MasonryOptions } from "./masonry.ts";
import { LEARNED_ORDER_SAMPLES, packLearnedOrder, type LearnedOrderOptions } from "./learned-order.ts";
import { packNearRects, type NearRectsOptions } from "./near-rects.ts";
import { packPhi, PHI_DEFAULT_STARTS, type PhiOptions } from "./phi-nlp.ts";
import { packRasterNofit, type RasterNofitOptions } from "./raster-nofit.ts";
import { itemAnchors } from "./anchors.ts";
import { packSideAnchors, type SideAnchor, type SideAnchorOptions } from "./side-anchors.ts";
import { shelfBreaks, shelfBreaksRefusal } from "./shelf-breaks.ts";
import { shelfOnline, shelfOnlineRefusal, type ShelfOnlineOptions } from "./shelf-online.ts";
import { shelfFloorCeiling, shelfKnapsack, shelfLevelsRefusal, shelfSplitFit } from "./shelf-levels.ts";
import { sleatorRefusal, sleatorStrip } from "./sleator.ts";
import { assertSupported, refusal, type PackContext, type Strategy, type Supports } from "./strategy.ts";
import { packMaxRectsEvolved, type MaxRectsEvolvedOptions } from "./maxrects-evolved.ts";
import { GLOBAL_PLACE_DEPTH, GLOBAL_PLACE_ROUNDS, GLOBAL_PLACE_WINDOW, globalPlaceRefusal, packGlobalPlace, type GlobalPlaceOptions } from "./global-place.ts";
import { packWidthReduction, WIDTH_REDUCTION_TRIALS, WIDTH_REDUCTION_WIDTHS, widthReductionRefusal, type WidthReductionOptions } from "./width-reduction.ts";
import {
  treemapHilbert,
  treemapMoore,
  treemapPack,
  treemapPivotMiddle,
  treemapPivotSize,
  treemapPivotSplit,
  treemapSliceDice,
  treemapSpiral,
  treemapSquarified,
  treemapStrip,
  type TreemapLayout,
} from "./treemap.ts";

/** The largest count of items that `binary-height`, `width-reduction`, `learned-order`, `near-rects`, `phi-nlp` and `raster-nofit` take. Their search time grows fast with the count. */
export const STANDALONE_MAX_ITEMS = 256;

/** The node limit of the strategy `exact-strip`. The function `exactStrip` has a higher limit of its own. */
export const EXACT_STRATEGY_NODE_LIMIT = 100_000;

/** The trials of the strategy `binary-height`. The function `packBinaryHeight` has a higher default. */
export const BINARY_HEIGHT_TRIALS = 32;

/** The cells of a rectangle strip of a fixed width, with no obstacle and no group. */
const STRIP_SUPPORTS: Supports = {
  containerSize: ["freeHeight"],
  containerShape: ["rect"],
  obstacleMove: [],
  itemShape: ["rect"],
  rotation: ["none", "quarter"],
  order: ["free", "soft"],
  groups: ["none"],
  mode: ["offline"],
};

/** This function gives the cells of a strip with some changes. A call has the pure mark, so a bundle of `pack` drops these strategies. */
function cells(changes: Partial<Supports>): Supports {
  return { ...STRIP_SUPPORTS, ...changes };
}

/** The cells of a free container. The columns or the frame set its size. */
const FREE_SUPPORTS: Supports = /* @__PURE__ */ cells({ containerSize: ["freeAspect", "freeArea"] });

/**
 * This function starts a standalone function on an input. A `RangeError` of the function becomes an `UnsupportedCell`.
 * Thus the bench records a skip for an input that the function refuses, and not a failure.
 */
function refusing<T>(run: () => T): T {
  try {
    return run();
  } catch (error) {
    if (error instanceof RangeError) throw refusal(error.message);
    throw error;
  }
}

/** This function refuses an input with more items than the search takes. */
function assertCount(input: PackInput): void {
  if (input.items.length > STANDALONE_MAX_ITEMS) throw refusal(`the input has more than ${STANDALONE_MAX_ITEMS} items`);
}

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

/** The cells of `shelf-breaks`: a strip, with each order. The rows keep the reading order, so the cell `hard` holds. */
const BREAKS_SUPPORTS: Supports = /* @__PURE__ */ cells({ rotation: ["none"], order: ["free", "soft", "hard"] });

/** The strategy `shelf-breaks`: `shelfBreaks` of roadmap item k29. Its height is the least of all rows in the reading order. */
export const shelfBreaksStrategy: Strategy<Record<string, never>> = {
  id: "shelf-breaks",
  family: "shelf",
  catalog: [],
  supports: BREAKS_SUPPORTS,
  defaults: {},
  deterministic: true,
  pack(input: PackInput): PackOutput {
    assertSupported(shelfBreaksStrategy.supports, input);
    const reason = shelfBreaksRefusal(input);
    if (reason !== null) throw refusal(reason);
    return shelfBreaks(input).output;
  },
};

/** The strategy `shelf-online`: `shelfOnline` of roadmap item k30. Each box takes a shelf when it comes, and it does not move later. */
export const shelfOnlineStrategy: Strategy<ShelfOnlineOptions> = {
  id: "shelf-online",
  family: "shelf",
  catalog: [],
  supports: BREAKS_SUPPORTS,
  defaults: {},
  deterministic: true,
  pack(input: PackInput, options: ShelfOnlineOptions): PackOutput {
    assertSupported(shelfOnlineStrategy.supports, input);
    const reason = shelfOnlineRefusal(input);
    if (reason !== null) throw refusal(reason);
    return refusing(() => shelfOnline(input, options).output);
  },
};

/**
 * This function gives a strategy for a strip packer of roadmap item k211. Each one takes the cells of `sleator`.
 * The level packers have the family `shelf`, and the packers of `corner-places.ts` have their own families and catalog rows.
 */
function levelStrategy(id: string, pack: (input: PackInput) => { readonly output: PackOutput }, family = "shelf", catalog: string[] = []): Strategy<Record<string, never>> {
  const strategy: Strategy<Record<string, never>> = {
    id,
    family,
    catalog,
    supports: STRIP_SUPPORTS,
    defaults: {},
    deterministic: true,
    pack(input: PackInput): PackOutput {
      assertSupported(strategy.supports, input);
      const reason = shelfLevelsRefusal(input);
      if (reason !== null) throw refusal(reason);
      return refusing(() => pack(input).output);
    },
  };
  return strategy;
}

/** The strategy `shelf-split-fit`: `shelfSplitFit` of roadmap item k211. The narrow boxes go into a region at the side of the wide levels. */
export const shelfSplitFitStrategy: Strategy<Record<string, never>> = /* @__PURE__ */ levelStrategy("shelf-split-fit", shelfSplitFit);

/** The strategy `shelf-floor-ceiling`: `shelfFloorCeiling` of roadmap item k211. Each level takes boxes on its floor and under its ceiling. */
export const shelfFloorCeilingStrategy: Strategy<Record<string, never>> = /* @__PURE__ */ levelStrategy("shelf-floor-ceiling", shelfFloorCeiling);

/** The strategy `shelf-knapsack`: `shelfKnapsack` of roadmap item k211. A 0-1 knapsack on the area fills each level. */
export const shelfKnapsackStrategy: Strategy<Record<string, never>> = /* @__PURE__ */ levelStrategy("shelf-knapsack", shelfKnapsack);

/** The strategy `corner-points`: `cornerPoints` of roadmap item k211. Each box goes to the lowest inner corner of the staircase of the placed boxes. */
export const cornerPointsStrategy: Strategy<Record<string, never>> = /* @__PURE__ */ levelStrategy("corner-points", cornerPoints, "corner", ["corner-points"]);

/** The strategy `extreme-points`: `extremePoints` of roadmap item k211. Each box goes to the lowest projected corner where it fits. */
export const extremePointsStrategy: Strategy<Record<string, never>> = /* @__PURE__ */ levelStrategy("extreme-points", extremePoints, "corner", ["extreme-points"]);

/** The strategy `skyline-score`: `skylineScore` of roadmap item k211. The lowest segment of the skyline takes the box that fits it best. */
export const skylineScoreStrategy: Strategy<Record<string, never>> = /* @__PURE__ */ levelStrategy("skyline-score", skylineScore, "skyline", ["skyline-score"]);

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

/** The strategy `global-place`: `packGlobalPlace` for a strip with many linked boxes. The context gives the seed. It has no limit of the count, because its time grows almost in a line. */
export const globalPlaceStrategy: Strategy<GlobalPlaceOptions> = {
  id: "global-place",
  family: "global-place",
  catalog: ["place-electrostatic"],
  supports: STRIP_SUPPORTS,
  defaults: { rounds: GLOBAL_PLACE_ROUNDS, window: GLOBAL_PLACE_WINDOW, depth: GLOBAL_PLACE_DEPTH },
  deterministic: true,
  pack(input: PackInput, options: GlobalPlaceOptions, context: PackContext): PackOutput {
    assertSupported(globalPlaceStrategy.supports, input);
    const reason = globalPlaceRefusal(input);
    if (reason !== null) throw refusal(reason);
    return refusing(() => packGlobalPlace(input, { seed: context.seed, ...options }).output);
  },
};

/** The strategy `maxrects-evolved`: `packMaxRectsEvolved` for a strip. Each score is plain code, and no model starts at run time. */
export const maxRectsEvolvedStrategy: Strategy<MaxRectsEvolvedOptions> = {
  id: "maxrects-evolved",
  family: "maxrects",
  catalog: ["hh-gp-score", "llm-evolve-priority"],
  supports: STRIP_SUPPORTS,
  defaults: { score: "program" },
  deterministic: true,
  pack(input: PackInput, options: MaxRectsEvolvedOptions, context: PackContext): PackOutput {
    assertSupported(maxRectsEvolvedStrategy.supports, input);
    return refusing(() => packMaxRectsEvolved(input, options, context));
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

/** The strategy `near-rects`: `packNearRects` of roadmap item k97. It reads shapes on a grid. */
export const nearRectsStrategy: Strategy<NearRectsOptions> = {
  id: "near-rects",
  family: "near-rects",
  catalog: ["learn-super-patch"],
  supports: /* @__PURE__ */ cells({ containerSize: ["fixed", "freeHeight"], itemShape: ["rect", "polygon", "circle", "mixed"] }),
  defaults: {},
  deterministic: true,
  pack(input: PackInput, options: NearRectsOptions, context: PackContext): PackOutput {
    assertSupported(nearRectsStrategy.supports, input);
    assertCount(input);
    return refusing(() => packNearRects(input, { seed: context.seed, ...options }));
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

/** The strategy `phi-nlp`: `packPhi` of roadmap item k99. It solves a nonlinear program on the phi-functions of the shapes. */
export const phiNlpStrategy: Strategy<PhiOptions> = {
  id: "phi-nlp",
  family: "phi-nlp",
  catalog: ["nest-phi"],
  supports: /* @__PURE__ */ cells({ containerSize: ["fixed", "freeHeight"], itemShape: ["rect", "polygon", "circle", "mixed"] }),
  defaults: { starts: PHI_DEFAULT_STARTS },
  deterministic: true,
  pack(input: PackInput, options: PhiOptions, context: PackContext): PackOutput {
    assertSupported(phiNlpStrategy.supports, input);
    assertCount(input);
    return refusing(() => packPhi(input, { seed: context.seed, ...options }));
  },
};

/** The strategy `raster-nofit`: `packRasterNofit` of roadmap item k92. A fixed obstacle stays, and a locked item keeps its place. */
export const rasterNofitStrategy: Strategy<RasterNofitOptions> = {
  id: "raster-nofit",
  family: "raster-nofit",
  catalog: ["nest-raster-brkga"],
  supports: /* @__PURE__ */ cells({ containerSize: ["fixed", "freeHeight"], obstacleMove: ["fixed"], itemShape: ["rect", "polygon", "circle", "mixed"] }),
  defaults: {},
  deterministic: true,
  pack(input: PackInput, options: RasterNofitOptions, context: PackContext): PackOutput {
    assertSupported(rasterNofitStrategy.supports, input);
    assertCount(input);
    return refusing(() => packRasterNofit(input, { seed: context.seed, ...options }));
  },
};

/** The methods of the strategy `masonry`. */
export type MasonryMethod = "shortest" | "lpt" | "linear-partition";

/** The ids of the methods of the strategy `masonry`. */
export const MASONRY_METHOD_IDS: readonly MasonryMethod[] = ["shortest", "lpt", "linear-partition"];

/** The options of the strategy `masonry`. */
export interface MasonryStrategyOptions extends MasonryOptions {
  /** The method of the catalog. */
  readonly method: MasonryMethod;
}

const MASONRY_METHODS: Readonly<Record<MasonryMethod, (input: PackInput, options: MasonryOptions) => PackOutput>> = {
  shortest: masonryShortest,
  lpt: masonryLpt,
  "linear-partition": columnsLinearPartition,
};

/** The cells of the columns: a free container of each shape. A shape with free sides has only its holes. */
const COLUMN_SUPPORTS: Supports = /* @__PURE__ */ cells({ containerSize: ["freeAspect", "freeArea"], containerShape: ["rect", "convex", "polygon", "circle", "ellipse", "holes"] });

/** The strategy `masonry`: the three column layouts of roadmap item k28, one for each `method`. The default is 4 columns. */
export const masonryStrategy: Strategy<MasonryStrategyOptions> = {
  id: "masonry",
  family: "masonry",
  catalog: ["masonry-shortest", "masonry-lpt", "columns-linear-partition"],
  supports: COLUMN_SUPPORTS,
  defaults: { method: "shortest", columns: 4 },
  deterministic: true,
  pack(input: PackInput, options: MasonryStrategyOptions): PackOutput {
    assertSupported(masonryStrategy.supports, input);
    return refusing(() => MASONRY_METHODS[options.method](input, options));
  },
};

/** The methods of the strategy `treemap`. */
export type TreemapMethod = "squarified" | "slice-dice" | "strip" | "pivot-split" | "spiral" | "hilbert" | "moore";

/**
 * The pivot rule of the method `pivot-split`. `split` picks the item with the most equal weights before it and after it.
 * `middle` picks the item in the middle of the order, and `size` picks the largest item.
 */
export type TreemapPivot = "split" | "middle" | "size";

/** The ids of the pivot rules of the method `pivot-split`. */
export const TREEMAP_PIVOT_IDS: readonly TreemapPivot[] = ["split", "middle", "size"];

/** The options of the strategy `treemap`. */
export interface TreemapStrategyOptions {
  /** The layout of the cells. */
  readonly method: TreemapMethod;
  /** The pivot rule of the method `pivot-split`. The default is `split`. The other methods do not read it. */
  readonly pivot?: TreemapPivot;
}

const TREEMAP_PIVOTS: Readonly<Record<TreemapPivot, TreemapLayout>> = {
  split: treemapPivotSplit,
  middle: treemapPivotMiddle,
  size: treemapPivotSize,
};

const TREEMAP_METHODS: Readonly<Record<TreemapMethod, TreemapLayout>> = {
  squarified: treemapSquarified,
  "slice-dice": treemapSliceDice,
  strip: treemapStrip,
  "pivot-split": treemapPivotSplit,
  spiral: treemapSpiral,
  hilbert: treemapHilbert,
  moore: treemapMoore,
};

/** The ids of the methods of the strategy `treemap`. */
export const TREEMAP_METHOD_IDS: readonly TreemapMethod[] = ["squarified", "slice-dice", "strip", "pivot-split", "spiral", "hilbert", "moore"];

/** The strategy `treemap`: `treemapPack` of roadmap item k27 with the layout of `method`. Each box keeps its size. */
export const treemapStrategy: Strategy<TreemapStrategyOptions> = {
  id: "treemap",
  family: "treemap",
  catalog: ["treemap-squarified", "treemap-slice-dice", "treemap-strip", "treemap-pivot-split", "treemap-pivot-middle", "treemap-pivot-size", "treemap-spiral", "treemap-hilbert", "treemap-moore"],
  supports: FREE_SUPPORTS,
  defaults: { method: "squarified" },
  deterministic: true,
  pack(input: PackInput, options: TreemapStrategyOptions): PackOutput {
    assertSupported(treemapStrategy.supports, input);
    const layout = options.method === "pivot-split" ? TREEMAP_PIVOTS[options.pivot ?? "split"] : TREEMAP_METHODS[options.method];
    return refusing(() => treemapPack(input, layout));
  },
};

/** The options of the strategy `side-anchors`. */
export interface SideAnchorStrategyOptions extends Omit<SideAnchorOptions, "seed"> {
  /** The anchors of named items. The default is the `anchor` field of each item. */
  readonly anchors?: readonly SideAnchor[];
  /** One anchor for the first item of the input. An entry of the bench uses it, because an entry cannot name the items of each input. */
  readonly first?: Omit<SideAnchor, "id">;
}

/** The strategy `side-anchors`: `packSideAnchors` of roadmap item k110 around a member. With no anchor, it gives the layout of the member. */
export const sideAnchorsStrategy: Strategy<SideAnchorStrategyOptions> = {
  id: "side-anchors",
  family: "side-anchors",
  catalog: [],
  supports: /* @__PURE__ */ cells({ containerSize: ["fixed", "freeHeight", "freeWidth"] }),
  defaults: {},
  deterministic: true,
  pack(input: PackInput, options: SideAnchorStrategyOptions, context: PackContext): PackOutput {
    assertSupported(sideAnchorsStrategy.supports, input);
    const { anchors = itemAnchors(input), first, ...rest } = options;
    const head = input.items[0];
    const all = first === undefined || head === undefined ? anchors : [...anchors, { ...first, id: head.id }];
    return refusing(() => packSideAnchors(input, all, { seed: context.seed, ...rest }).output);
  },
};

/**
 * The single strategies that a bench entry reaches by id. Each corpus run skips the cells that a strategy does not support.
 */
export const standaloneStrategies: readonly Strategy[] = /* @__PURE__ */ Object.freeze([sleatorStrategy, shelfBreaksStrategy, shelfOnlineStrategy, shelfSplitFitStrategy, shelfFloorCeilingStrategy, shelfKnapsackStrategy, cornerPointsStrategy, extremePointsStrategy, skylineScoreStrategy, fiveBlockStrategy, widthReductionStrategy, globalPlaceStrategy, maxRectsEvolvedStrategy, beamStrategy, exactStripStrategy, binaryHeightStrategy, learnedOrderStrategy, nearRectsStrategy, phiNlpStrategy, rasterNofitStrategy, masonryStrategy, treemapStrategy] as Strategy[]);
