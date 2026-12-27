// The standalone strategies of a page: columns, flex rows, justified rows, grids, treemaps and word clouds.

import type { PackInput, PackOutput } from "../contract.ts";
import { type FlexGrowShare, flexWrapGrow, flexWrapGrowRefusal } from "../flex-grow.ts";
import { flexWrap, type FlexWrapOptions, flexWrapRefusal } from "../flex-wrap.ts";
import { gridTemplateLayout } from "../grid-template.ts";
import { type JustifiedMethod, justifiedRows, justifiedRowsRefusal } from "../justified-rows.ts";
import { columnsCssBalance, columnsLinearPartition, cssGridLanes, cssGridSparse, masonryDifferencing, masonryLpt, type MasonryOptions, masonryShortest } from "../masonry.ts";
import { assertSupported, type Strategy, type Supports } from "../strategy.ts";
import { treemapShelf, treemapShelfRefusal } from "../treemap-shelf.ts";
import { TREEMAP_VORONOI_DEFAULTS, treemapVoronoiPack } from "../treemap-voronoi.ts";
import { treemapHilbert, type TreemapLayout, treemapMoore, treemapPack, treemapPivotMiddle, treemapPivotSize, treemapPivotSplit, treemapSliceDice, treemapSpiral, treemapSquarified, treemapStrip } from "../treemap.ts";
import { wordSpiral, type WordSpiralOptions, wordSpiralRefusal } from "../word-spiral.ts";
import { BREAKS_SUPPORTS, cells, FREE_SUPPORTS, PLAIN_FREE_SUPPORTS, refusing, STANDALONE_MAX_ITEMS, withStage, wrapped } from "./shared.ts";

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
