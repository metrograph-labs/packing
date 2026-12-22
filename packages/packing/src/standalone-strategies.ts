// The strategies of roadmap item k141. Each strategy here wraps one standalone function, so `packWith`, the bench and the sites reach it.
// The functions keep their own API. These strategies are not in the registry, `pack` or `SELECT_TABLE`. `strategy-list.ts` lists them, and `packSpace` has their points (roadmap item k142).

import { beamStrip, type BeamOptions } from "./beam.ts";
import { packBinaryHeight, type BinaryHeightOptions } from "./binary-height.ts";
import type { PackInput, PackOutput } from "./contract.ts";
import { cornerPoints, extremePoints, skylineScore } from "./corner-places.ts";
import { frontChainRefusal, packFrontChain, type FrontChainOptions } from "./front-chain.ts";
import { flexWrapGrow, flexWrapGrowRefusal, type FlexGrowShare } from "./flex-grow.ts";
import { flexWrap, flexWrapRefusal, type FlexWrapOptions } from "./flex-wrap.ts";
import { gridTemplateLayout } from "./grid-template.ts";
import { insertionPack, insertionRefusal } from "./insertion.ts";
import { justifiedRows, justifiedRowsRefusal, type JustifiedMethod } from "./justified-rows.ts";
import { raggedBreaks, raggedBreaksRefusal } from "./ragged-breaks.ts";
import { rankMaxRects, rankMaxRectsRefusal, type RankMaxRectsOptions } from "./rank-maxrects.ts";
import { reverseFit } from "./reverse-fit.ts";
import { rowsStack, rowsStackRefusal } from "./rows-stack.ts";
import { shelfHarmonic, shelfHarmonicRefusal, type ShelfHarmonicOptions } from "./shelf-harmonic.ts";
import { shelfLookahead, shelfLookaheadRefusal, type ShelfLookaheadOptions } from "./shelf-lookahead.ts";
import { steinbergStrip } from "./steinberg.ts";
import { treemapShelf, treemapShelfRefusal } from "./treemap-shelf.ts";
import { treemapVoronoiPack, TREEMAP_VORONOI_DEFAULTS } from "./treemap-voronoi.ts";
import { wordSpiral, wordSpiralRefusal, type WordSpiralOptions } from "./word-spiral.ts";
import { exactStrip, exactStripRefusal, type ExactStripOptions } from "./exact-strip.ts";
import { FIVE_BLOCK_NODE_LIMIT, fiveBlockRefusal, packFiveBlock, type FiveBlockOptions } from "./five-block.ts";
import { columnsCssBalance, columnsLinearPartition, cssGridLanes, cssGridSparse, masonryDifferencing, masonryLpt, masonryShortest, type MasonryOptions } from "./masonry.ts";
import { LEARNED_ORDER_SAMPLES, packLearnedOrder, type LearnedOrderOptions } from "./learned-order.ts";
import { legalizeNear, type LegalizeNearOptions } from "./legalize-near.ts";
import { packNearRects, type NearRectsOptions } from "./near-rects.ts";
import { packPhi, PHI_DEFAULT_STARTS, type PhiOptions } from "./phi-nlp.ts";
import { packPolygonBlf, type PolygonBlfOptions } from "./polygon-blf.ts";
import { packPolygonGls, type PolygonGlsOptions } from "./polygon-gls.ts";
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

/** The largest count of items that `binary-height`, `width-reduction`, `learned-order`, `near-rects`, `phi-nlp`, `polygon-blf`, `polygon-gls`, `raster-nofit`, `treemap-voronoi` and `word-spiral` take. Their search time grows fast with the count. */
export const STANDALONE_MAX_ITEMS = 256;

/** The node limit of the strategy `exact-strip`. The function `exactStrip` has a higher limit of its own. */
export const EXACT_STRATEGY_NODE_LIMIT = 100_000;

/** The trials of the strategy `binary-height`. The function `packBinaryHeight` has a higher default. */
export const BINARY_HEIGHT_TRIALS = 32;

/** The trials of the strategy `polygon-blf`: the count of the orders that it packs. */
export const POLYGON_BLF_TRIALS = 32;

/** The passes of the strategy `polygon-gls`. The function `packPolygonGls` has a higher default. */
export const POLYGON_GLS_PASSES = 100;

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

/** The cells of the packers on no-fit polygons. A fixed obstacle stays, and a locked item keeps its place. */
const NOFIT_SUPPORTS: Supports = /* @__PURE__ */ cells({ containerSize: ["fixed", "freeHeight"], obstacleMove: ["fixed"], itemShape: ["rect", "polygon", "circle", "mixed"] });

/** The strategy `polygon-blf`: `packPolygonBlf` of roadmap item k95. Each shape goes to its lowest place, and a search changes the order. */
export const polygonBlfStrategy: Strategy<PolygonBlfOptions> = {
  id: "polygon-blf",
  family: "polygon-blf",
  catalog: ["nest-blf"],
  supports: NOFIT_SUPPORTS,
  defaults: { trials: POLYGON_BLF_TRIALS },
  deterministic: true,
  pack(input: PackInput, options: PolygonBlfOptions, context: PackContext): PackOutput {
    assertSupported(polygonBlfStrategy.supports, input);
    assertCount(input);
    return refusing(() => packPolygonBlf(input, { seed: context.seed, ...options }));
  },
};

/** The strategy `polygon-gls`: `packPolygonGls` of roadmap item k96. The strip gets shorter, and the moves with weights remove each overlap. */
export const polygonGlsStrategy: Strategy<PolygonGlsOptions> = {
  id: "polygon-gls",
  family: "polygon-gls",
  catalog: ["nest-sparrow", "nest-gls-depth"],
  supports: NOFIT_SUPPORTS,
  defaults: { passes: POLYGON_GLS_PASSES },
  deterministic: true,
  pack(input: PackInput, options: PolygonGlsOptions, context: PackContext): PackOutput {
    assertSupported(polygonGlsStrategy.supports, input);
    assertCount(input);
    return refusing(() => packPolygonGls(input, { seed: context.seed, ...options }));
  },
};

/** The strategy `front-chain`: `packFrontChain` of roadmap item k93. It packs circles into a free circle, with no search. */
export const frontChainStrategy: Strategy<FrontChainOptions> = {
  id: "front-chain",
  family: "circles",
  catalog: ["circle-pack-front-chain"],
  supports: /* @__PURE__ */ cells({ containerSize: ["freeAspect", "freeArea"], containerShape: ["circle"], itemShape: ["circle"], rotation: ["none"] }),
  defaults: { order: "radius" },
  deterministic: true,
  pack(input: PackInput, options: FrontChainOptions): PackOutput {
    assertSupported(frontChainStrategy.supports, input);
    const reason = frontChainRefusal(input);
    if (reason !== null) throw refusal(reason);
    return packFrontChain(input, options);
  },
};

/**
 * The strategy `legalize`: `legalizeNear` of roadmap item k82. It is a strategy for a change of a layout: each box goes to the free place
 * nearest to its place in `context.previous`. Without that place, the target is the `x` and the `y` of the item.
 */
export const legalizeStrategy: Strategy<LegalizeNearOptions> = {
  id: "legalize",
  family: "legalize",
  catalog: ["legalize-greedy"],
  supports: /* @__PURE__ */ cells({ containerSize: ["fixed", "freeHeight", "freeWidth"], obstacleMove: ["fixed"], mode: ["offline", "incremental"] }),
  defaults: { order: "x" },
  deterministic: true,
  pack(input: PackInput, options: LegalizeNearOptions, context: PackContext): PackOutput {
    assertSupported(legalizeStrategy.supports, input);
    return refusing(() => legalizeNear(input, context.previous, options));
  },
};

/** The methods of the strategy `masonry`. */
export type MasonryMethod = "shortest" | "lpt" | "linear-partition" | "differencing" | "css-balance" | "grid-lanes" | "grid-sparse";

/** The ids of the methods of the strategy `masonry`. */
export const MASONRY_METHOD_IDS: readonly MasonryMethod[] = ["shortest", "lpt", "linear-partition", "differencing", "css-balance", "grid-lanes", "grid-sparse"];

/** The options of the strategy `masonry`. */
export interface MasonryStrategyOptions extends MasonryOptions {
  /** The method of the catalog. */
  readonly method: MasonryMethod;
}

const MASONRY_METHODS: Readonly<Record<MasonryMethod, (input: PackInput, options: MasonryOptions) => PackOutput>> = {
  shortest: masonryShortest,
  lpt: masonryLpt,
  "linear-partition": columnsLinearPartition,
  differencing: masonryDifferencing,
  "css-balance": columnsCssBalance,
  "grid-lanes": cssGridLanes,
  "grid-sparse": cssGridSparse,
};

/** The cells of the columns: a free container of each shape. A shape with free sides has only its holes. */
const COLUMN_SUPPORTS: Supports = /* @__PURE__ */ cells({ containerSize: ["freeAspect", "freeArea"], containerShape: ["rect", "convex", "polygon", "circle", "ellipse", "holes"] });

/** The strategy `masonry`: the column layouts of roadmap item k28, one for each `method`. The default is 4 columns. */
export const masonryStrategy: Strategy<MasonryStrategyOptions> = {
  id: "masonry",
  family: "masonry",
  catalog: ["masonry-shortest", "masonry-lpt", "columns-linear-partition", "masonry-differencing", "columns-css-balance", "css-grid-lanes", "css-grid-sparse"],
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

/** This function gives an output with one more stage in its trace. A function with no trace of its own gets the telemetry of its strategy. */
function withStage(output: PackOutput, id: string, measures: Readonly<Record<string, number>>): PackOutput {
  return { ...output, trace: [...(output.trace ?? []), { id, measures }] };
}

/**
 * This function gives a strategy around a function with a refusal and an output (roadmap item k9). The strategy refuses an input of another cell,
 * then an input that the function refuses.
 */
function wrapped<O extends object>(
  row: { readonly id: string; readonly family: string; readonly catalog: string[]; readonly supports: Supports; readonly defaults: O },
  refuse: (input: PackInput, options: O) => string | null,
  run: (input: PackInput, options: O, seed: number) => PackOutput,
): Strategy<O> {
  const strategy: Strategy<O> = {
    ...row,
    deterministic: true,
    pack(input: PackInput, options: O, context: PackContext): PackOutput {
      assertSupported(row.supports, input);
      const reason = refuse(input, options);
      if (reason !== null) throw refusal(reason);
      return refusing(() => run(input, options, context.seed));
    },
  };
  return strategy;
}

/** The cells of a strip with no turn, in an order that is not hard. */
const PLAIN_SUPPORTS: Supports = /* @__PURE__ */ cells({ rotation: ["none"] });

/** The cells of a free container with no turn. */
const PLAIN_FREE_SUPPORTS: Supports = /* @__PURE__ */ cells({ containerSize: ["freeAspect", "freeArea"], rotation: ["none"] });

/** The strategy `flex-wrap`: `flexWrap` of roadmap item k28, the rows of a flex container that wraps. */
export const flexWrapStrategy: Strategy<FlexWrapOptions> = /* @__PURE__ */ wrapped<FlexWrapOptions>(
  { id: "flex-wrap", family: "flex", catalog: ["flex-wrap"], supports: BREAKS_SUPPORTS, defaults: {} },
  flexWrapRefusal,
  (input, options) => {
    const { output, rows } = flexWrap(input, options);
    return withStage(output, "flex-wrap", { "pack.rows.count": rows });
  },
);

/** The options of the strategy `flex-grow`. */
export interface FlexGrowStrategyOptions {
  /** The rule that divides the free width of a row. The default is `equal`. */
  readonly share?: FlexGrowShare;
}

/** The strategy `flex-grow`: `flexWrapGrow` of roadmap item k28. The boxes that can be wider take the free width of their row. */
export const flexGrowStrategy: Strategy<FlexGrowStrategyOptions> = /* @__PURE__ */ wrapped<FlexGrowStrategyOptions>(
  { id: "flex-grow", family: "flex", catalog: ["flex-wrap-grow"], supports: BREAKS_SUPPORTS, defaults: {} },
  flexWrapGrowRefusal,
  (input, options) => flexWrapGrow(input, options).output,
);

/** The options of the strategy `justified-rows`. */
export interface JustifiedRowsStrategyOptions {
  /** The method of the row breaks. */
  readonly method: JustifiedMethod;
}

/** The strategy `justified-rows`: `justifiedRows` of roadmap item k28, one method for each value of `method`. A box with no `resize` keeps its size. */
export const justifiedRowsStrategy: Strategy<JustifiedRowsStrategyOptions> = /* @__PURE__ */ wrapped<JustifiedRowsStrategyOptions>(
  { id: "justified-rows", family: "justified", catalog: ["justified-greedy", "justified-linear-partition", "justified-line-break"], supports: BREAKS_SUPPORTS, defaults: { method: "greedy" } },
  justifiedRowsRefusal,
  (input, options) => {
    const { output, rows } = justifiedRows(input, options);
    return withStage(output, "justified-rows", { "pack.rows.count": rows });
  },
);

/** The strategy `ragged-breaks`: `raggedBreaks` of roadmap item k29. Its rows have the most even right edge. */
export const raggedBreaksStrategy: Strategy<Record<string, never>> = /* @__PURE__ */ wrapped<Record<string, never>>(
  { id: "ragged-breaks", family: "shelf", catalog: ["line-break-knuth-plass"], supports: BREAKS_SUPPORTS, defaults: {} },
  raggedBreaksRefusal,
  (input) => raggedBreaks(input).output,
);

/** The strategy `rows-stack`: `rowsStack` of roadmap item k31. A low box can have the next box of the order under it. */
export const rowsStackStrategy: Strategy<Record<string, never>> = /* @__PURE__ */ wrapped<Record<string, never>>(
  { id: "rows-stack", family: "shelf", catalog: [], supports: BREAKS_SUPPORTS, defaults: {} },
  rowsStackRefusal,
  (input) => rowsStack(input).output,
);

/** The strategy `shelf-harmonic`: `shelfHarmonic` of roadmap item k30. Each class of height and width has one open shelf. */
export const shelfHarmonicStrategy: Strategy<ShelfHarmonicOptions> = /* @__PURE__ */ wrapped<ShelfHarmonicOptions>(
  { id: "shelf-harmonic", family: "shelf", catalog: ["shelf-online-harmonic"], supports: PLAIN_SUPPORTS, defaults: {} },
  shelfHarmonicRefusal,
  (input, options) => shelfHarmonic(input, options).output,
);

/** The strategy `shelf-lookahead`: `shelfLookahead` of roadmap item k31. A row can leave a few boxes for a later row. */
export const shelfLookaheadStrategy: Strategy<ShelfLookaheadOptions> = /* @__PURE__ */ wrapped<ShelfLookaheadOptions>(
  { id: "shelf-lookahead", family: "shelf", catalog: [], supports: PLAIN_SUPPORTS, defaults: {} },
  shelfLookaheadRefusal,
  (input, options) => shelfLookahead(input, options).output,
);

/** The strategy `rank-maxrects`: `rankMaxRects` of roadmap item k31. The reading order is a part of the score of a place. */
export const rankMaxRectsStrategy: Strategy<RankMaxRectsOptions> = /* @__PURE__ */ wrapped<RankMaxRectsOptions>(
  { id: "rank-maxrects", family: "maxrects", catalog: [], supports: PLAIN_SUPPORTS, defaults: {} },
  rankMaxRectsRefusal,
  (input, options) => rankMaxRects(input, options).output,
);

/** The strategy `reverse-fit`: `reverseFit` of roadmap item k52. Its proved bound is two times the optimum. */
export const reverseFitStrategy: Strategy<Record<string, never>> = /* @__PURE__ */ wrapped<Record<string, never>>(
  { id: "reverse-fit", family: "shelf", catalog: ["approx-reverse-fit"], supports: PLAIN_SUPPORTS, defaults: {} },
  sleatorRefusal,
  (input) => reverseFit(input),
);

/** The strategy `steinberg`: `steinbergStrip` of roadmap item k52. Its proved bound is two times the larger of the area bound and the tallest box. */
export const steinbergStrategy: Strategy<Record<string, never>> = /* @__PURE__ */ wrapped<Record<string, never>>(
  { id: "steinberg", family: "steinberg", catalog: ["approx-steinberg"], supports: PLAIN_SUPPORTS, defaults: {} },
  sleatorRefusal,
  (input) => steinbergStrip(input),
);

/** The strategy `insertion`: `insertionPack` of roadmap item k30 with no earlier tree. Each box goes next to the node that adds the least height. */
export const insertionStrategy: Strategy<Record<string, never>> = /* @__PURE__ */ wrapped<Record<string, never>>(
  { id: "insertion", family: "insertion", catalog: ["incremental-git"], supports: PLAIN_SUPPORTS, defaults: {} },
  insertionRefusal,
  (input) => insertionPack(input).output,
);

/** The options of the strategy `grid-template`. */
export interface GridTemplateStrategyOptions {
  /** The height of a page as a share of the width of the strip. A taller box makes the page as tall as the box. */
  readonly page: number;
  /** The cost of each page against the free area of the pages. The default is 1. */
  readonly pageCost?: number;
}

/** The share of the width that is the height of a page of `grid-template` by default. */
export const GRID_TEMPLATE_PAGE = 0.75;

/** The strategy `grid-template`: `gridTemplateLayout` of roadmap item k28 with the templates of the package. */
export const gridTemplateStrategy: Strategy<GridTemplateStrategyOptions> = /* @__PURE__ */ wrapped<GridTemplateStrategyOptions>(
  { id: "grid-template", family: "grid-template", catalog: ["grid-template-layout"], supports: BREAKS_SUPPORTS, defaults: { page: GRID_TEMPLATE_PAGE } },
  (_, { page }) => (page > 0 && Number.isFinite(page) ? null : "the option page needs a positive finite number"),
  (input, { page, pageCost }) => {
    const pageHeight = input.items.reduce((most, item) => Math.max(most, item.h), page * (input.container.w ?? 0));
    const { output, pages, cost } = gridTemplateLayout(input, { pageHeight, ...(pageCost === undefined ? {} : { pageCost }) });
    return withStage(output, "grid-template", { "pack.pages.count": pages.length, "pack.pages.cost": cost });
  },
);

/** The strategy `treemap-shelf`: `treemapShelf` of roadmap item k31. The rows of a squarified treemap give the groups of the shelves. */
export const treemapShelfStrategy: Strategy<Record<string, never>> = /* @__PURE__ */ wrapped<Record<string, never>>(
  { id: "treemap-shelf", family: "treemap", catalog: [], supports: PLAIN_FREE_SUPPORTS, defaults: {} },
  treemapShelfRefusal,
  (input) => treemapShelf(input),
);

/** The options of the strategy `treemap-voronoi`. */
export interface TreemapVoronoiStrategyOptions {
  /** The largest count of iterations of the one level. */
  readonly maxIterations: number;
}

/** The strategy `treemap-voronoi`: `treemapVoronoiPack` of roadmap item k27. Each box goes to the centroid of its cell. The context gives the seed. */
export const treemapVoronoiStrategy: Strategy<TreemapVoronoiStrategyOptions> = /* @__PURE__ */ wrapped<TreemapVoronoiStrategyOptions>(
  { id: "treemap-voronoi", family: "treemap", catalog: ["treemap-voronoi-fast"], supports: PLAIN_FREE_SUPPORTS, defaults: { maxIterations: TREEMAP_VORONOI_DEFAULTS.maxIterations } },
  (input) => (input.items.length > STANDALONE_MAX_ITEMS ? `the input has more than ${STANDALONE_MAX_ITEMS} items` : null),
  (input, options, seed) => {
    const output = treemapVoronoiPack(input, { ...options, seed });
    const area = input.items.reduce((sum, item) => sum + item.w * item.h, 0);
    return withStage(output, "treemap-voronoi", { "pack.cells.scale": area > 0 ? Math.sqrt((output.size.w * output.size.h) / area) : 1 });
  },
);

/** The strategy `word-spiral`: `wordSpiral`, the word cloud of Viégas 2009. Each box goes along a spiral from the center to its first free place. */
export const wordSpiralStrategy: Strategy<WordSpiralOptions> = /* @__PURE__ */ wrapped<WordSpiralOptions>(
  { id: "word-spiral", family: "word-spiral", catalog: ["word-cloud-spiral"], supports: PLAIN_FREE_SUPPORTS, defaults: {} },
  (input) => (input.items.length > STANDALONE_MAX_ITEMS ? `the input has more than ${STANDALONE_MAX_ITEMS} items` : wordSpiralRefusal(input)),
  (input, options) => wordSpiral(input, options),
);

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
export const standaloneStrategies: readonly Strategy[] = /* @__PURE__ */ Object.freeze([sleatorStrategy, shelfBreaksStrategy, shelfOnlineStrategy, shelfSplitFitStrategy, shelfFloorCeilingStrategy, shelfKnapsackStrategy, cornerPointsStrategy, extremePointsStrategy, skylineScoreStrategy, fiveBlockStrategy, widthReductionStrategy, globalPlaceStrategy, maxRectsEvolvedStrategy, beamStrategy, exactStripStrategy, binaryHeightStrategy, learnedOrderStrategy, nearRectsStrategy, phiNlpStrategy, rasterNofitStrategy, masonryStrategy, treemapStrategy, flexWrapStrategy, flexGrowStrategy, justifiedRowsStrategy, raggedBreaksStrategy, rowsStackStrategy, shelfHarmonicStrategy, shelfLookaheadStrategy, rankMaxRectsStrategy, reverseFitStrategy, steinbergStrategy, insertionStrategy, gridTemplateStrategy, treemapShelfStrategy, treemapVoronoiStrategy, wordSpiralStrategy, polygonBlfStrategy, polygonGlsStrategy, frontChainStrategy, legalizeStrategy] as Strategy[]);
