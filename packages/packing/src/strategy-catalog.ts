// The strategy catalog of the engine `packing` (roadmap item k144). It gives each strategy and each option as data of the schema
// `strategy-catalog/3` of `@mark1russell7/layout-contract`, so a chooser renders them with no code for each strategy.
// The ids, the families, the kinds, the supports and the defaults come from the live strategies. This module holds only the text and the ranges.
// The subpath `./strategy-catalog` exports the constant, so the root bundle does not pay for the declarations.
// The range of a number option is the range of a control. A strategy can take a value outside it, as the option comments of each strategy tell.

import {
  catalogOptions,
  outputGridClass,
  type AnyOption,
  type CatalogEntry,
  type CatalogLimit,
  type NoDefaultReason,
  type OptionSchema,
  type OutputRow,
  type StrategyCatalogSource,
} from "@mark1russell7/layout-contract";
import { BEST_FIT_SIDES } from "./best-fit.ts";
import { STRATEGY_FINGERPRINT } from "./strategy-fingerprint.ts";
import { BOTTOM_LEFT_RULES } from "./bottom-left.ts";
import type { BboxStrategyOptions } from "./bbox.ts";
import type { BeamOptions } from "./beam.ts";
import { FIVE_BLOCK_NODE_LIMIT, type FiveBlockOptions } from "./five-block.ts";
import { BEAM_WIDTH } from "./beam.ts";
import { ORBIT_COST } from "./orbit-cost.ts";
import { EVOLVED_SCORE_IDS, type MaxRectsEvolvedOptions } from "./maxrects-evolved.ts";
import { GLOBAL_PLACE_DEPTH, GLOBAL_PLACE_ROUNDS, GLOBAL_PLACE_WINDOW, type GlobalPlaceOptions } from "./global-place.ts";
import { WIDTH_REDUCTION_TRIALS, WIDTH_REDUCTION_WIDTHS, type WidthReductionOptions } from "./width-reduction.ts";
import type { ShelfOnlineOptions } from "./shelf-online.ts";
import { FLEX_ALIGN, FLEX_JUSTIFY, type FlexWrapOptions } from "./flex-wrap.ts";
import type { ShelfHarmonicOptions } from "./shelf-harmonic.ts";
import type { ShelfLookaheadOptions } from "./shelf-lookahead.ts";
import type { RankMaxRectsOptions } from "./rank-maxrects.ts";
import { JUSTIFIED_METHODS } from "./justified-rows.ts";
import { TREEMAP_VORONOI_DEFAULTS } from "./treemap-voronoi.ts";
import type { WordSpiralOptions } from "./word-spiral.ts";
import type { BestFitStrategyOptions, BottomLeftStrategyOptions } from "./bottom-left-strategy.ts";
import type { BinaryHeightOptions } from "./binary-height.ts";
import { EXACT_STRIP_MAX_ITEMS, EXACT_STRIP_MAX_SIDE, type ExactStripOptions } from "./exact-strip.ts";
import type { ForceStrategyOptions } from "./force.ts";
import { GUILLOTINE_CHOICES, GUILLOTINE_SPLITS } from "./guillotine.ts";
import { FRONT_CHAIN_ORDERS, type FrontChainOptions } from "./front-chain.ts";
import { LEGALIZE_ORDERS, type LegalizeNearOptions } from "./legalize-near.ts";
import type { PolygonBlfOptions } from "./polygon-blf.ts";
import type { PolygonGlsOptions } from "./polygon-gls.ts";
import { HOLE_DEGREE_MAX_STEPS, type HoleDegreeStrategyOptions } from "./hole-degree.ts";
import type { GuillotineStrategyOptions, LayoutStrategyOptions, MaxRectsStrategyOptions, SkylineStrategyOptions } from "./layout-strategy.ts";
import { MAXRECTS_RULES } from "./maxrects.ts";
import { OUTPUT_READ_VERSION, OUTPUT_SOURCE, STRATEGY_OUTPUT, type GridCount, type OutputRead } from "./strategy-output.ts";
import type { LearnedOrderOptions } from "./learned-order.ts";
import type { NearRectsOptions } from "./near-rects.ts";
import { BIN_ORDERS, GRAPH_ORDERS, SORT_ORDERS } from "./order.ts";
import type { AnnealStrategyOptions, GeneticStrategyOptions, TabuStrategyOptions, WalkStrategyOptions } from "./order-search.ts";
import type { OverlapMinStrategyOptions } from "./overlap-min.ts";
import type { PortfolioStrategyOptions } from "./portfolio-strategy.ts";
import type { PushStrategyOptions } from "./push-strategy.ts";
import type { PhiOptions } from "./phi-nlp.ts";
import type { RasterNofitOptions } from "./raster-nofit.ts";
import { allStrategies as registered, type AspectFitStrategyOptions, type CompactStrategyOptions, type StrategyListing } from "./registry.ts";
import { COMPACT_DIRECTIONS } from "./compact.ts";
import type { RelaxStrategyOptions } from "./relax.ts";
import { RESTART_PERTURBS, type RestartsStrategyOptions } from "./restarts.ts";
import { RUIN_KINDS, type RuinRecreateStrategyOptions } from "./ruin-recreate.ts";
import { SELECT_MEMBERS, type SelectStrategyOptions } from "./select-core.ts";
import { SHELF_FITS } from "./shelf.ts";
import { SKYLINE_RULES } from "./skyline.ts";
import { WALK_ACCEPTS, WALK_MOVES, WALK_RESTARTS } from "./walk-rules.ts";
import {
  GRID_TEMPLATE_PAGE, MASONRY_METHOD_IDS,
  STANDALONE_MAX_ITEMS,
  TREEMAP_METHOD_IDS,
  TREEMAP_PIVOT_IDS,
  type FlexGrowStrategyOptions, type GridTemplateStrategyOptions, type JustifiedRowsStrategyOptions, type MasonryStrategyOptions,
  type SideAnchorStrategyOptions,
  type TreemapStrategyOptions, type TreemapVoronoiStrategyOptions,
} from "./standalone-strategies.ts";
import { allStrategies, strategy } from "./strategy-list.ts";

/** The name of the engine in the catalog: the npm name without its scope. */
export const STRATEGY_CATALOG_ENGINE = "packing";

/** The largest seed of the seeded strategies. */
const MAX_SEED = 0xffffffff;

/** This function gives the statement of an option without a default value. */
function none(reason: NoDefaultReason, describe: string): { readonly noDefault: { readonly reason: NoDefaultReason; readonly describe: string } } {
  return { noDefault: { reason, describe } };
}

/** The member of a composite with a default: `maxrects` with the rule `bl`. */
const MAXRECTS_BL = { id: "maxrects-bl", strategy: "maxrects", options: { rule: "bl" } };

/** The declaration of one member. A composite finds only a strategy of the registry, so the declaration leaves out the opt-in strategies. */
const MEMBER_ITEM = { type: "strategy", kinds: ["single"], inlineOptions: true, optIn: false } as const;

/** The declaration of the option `member` of a composite. */
const MEMBER = { ...MEMBER_ITEM, describe: "The strategy that the composite packs with.", default: MAXRECTS_BL } as const;

/** The declaration of the option `sortOrder` with the orders of the items and the graph orders. */
const SORT_ORDER = { type: "enum", describe: "The order of the items before the packing.", values: [...SORT_ORDERS, ...GRAPH_ORDERS, ...BIN_ORDERS] } as const;

/** The declaration of the option `samples`. */
const SAMPLES = { type: "integer", describe: "The number of widths that the first pass of the size search tries.", min: 12, max: 192, scale: "log" } as const;

/** The declaration of the option `rotate`. */
const ROTATE = { type: "boolean", describe: "This option lets each turnable item that is not locked turn by 90 degrees." } as const;

/** The declaration of the option `iterations` of a search with a default of some tens. */
const ITERATIONS = { type: "integer", describe: "The count of the steps of the search.", min: 1, max: 256, scale: "log" } as const;

/** The declaration of the option `budgetWork`. A cut by this limit is the same on each computer. */
const BUDGET_WORK = {
  type: "integer",
  describe: "The limit of the work, in work units of packWork. A cut by this limit is the same on each computer.",
  min: 4000,
  max: 256000,
  scale: "log",
  marks: [4000, 16000, 64000, 256000],
  ...none("unset", "Without a limit, each step starts."),
} as const;

/** The declaration of the option `budgetMs`. A cut by this limit makes the result depend on the clock. */
const BUDGET_MS = {
  type: "number",
  describe: "The time limit in milliseconds. A cut by this limit makes the result depend on the clock.",
  min: 1,
  max: 2000,
  scale: "log",
  ...none("unset", "Without a limit, the clock has no effect."),
} as const;

/** The declaration of the option `key` of a search. */
const KEY = {
  type: "list",
  describe: "The measure ids of the key after the hard breaks.",
  ...none("derived", "Without a key, the strategy uses the levels of PORTFOLIO_LEVELS."),
} as const;

/** The declaration of the option `seed` of a seeded strategy. */
const SEED = {
  type: "integer",
  describe: "The seed of the random stream.",
  min: 0,
  max: MAX_SEED,
  ...none("derived", "Without a seed, the strategy uses the seed of the call."),
} as const;

/** The declaration of the option `settle` of a strategy that places shapes. */
const SETTLE = { type: "boolean", describe: "This option moves each placed shape up and left to the real touch after the search.", default: false } as const;

/** The declaration of the option `cell`. */
const CELL = {
  type: "number",
  describe: "The side of a grid cell. The function rounds it down.",
  min: 1,
  max: 256,
  scale: "log",
  ...none("derived", "Without a side, the strategy calculates it from the boxes."),
} as const;

/** The schema of `rows`. `fit` is only an option of `shelf`. */
const ROWS = { sortOrder: SORT_ORDER, samples: SAMPLES } satisfies OptionSchema<Omit<LayoutStrategyOptions, "fit">>;

/** The schema of `aspect-fit`. */
const ASPECT_FIT = {
  strategy: {
    type: "strategy",
    describe: "The inner strategy.",
    kinds: ["single"],
    optionsKey: "options",
    optIn: false,
    ...none("required", "The strategy refuses a call without this option."),
  },
  options: { type: "object", describe: "The options of the inner strategy.", ...none("unset", "Without options, the inner strategy uses its defaults.") },
  targetAspect: {
    type: "number",
    describe: "The width over the height that the layout aims at.",
    min: 0.25,
    max: 4,
    scale: "log",
    ...none("derived", "Without a target, the strategy uses the aspect of the container, else 1."),
  },
} satisfies OptionSchema<AspectFitStrategyOptions>;

/** The schema of the strategy `compact` of roadmap item k213. */
const COMPACT = {
  strategy: {
    type: "strategy",
    describe: "The inner strategy.",
    kinds: ["single"],
    optionsKey: "options",
    optIn: false,
    ...none("required", "The strategy refuses a call without this option."),
  },
  options: { type: "object", describe: "The options of the inner strategy.", ...none("unset", "Without options, the inner strategy uses its defaults.") },
  direction: { type: "enum", describe: "The direction in which the boxes move.", values: COMPACT_DIRECTIONS },
  sortOrder: {
    type: "enum",
    describe: "The order of the inner strategy, over its options.",
    values: [...SORT_ORDERS, ...GRAPH_ORDERS],
    ...none("derived", "Without an order, the inner strategy uses its own order."),
  },
} satisfies OptionSchema<CompactStrategyOptions>;

/** The schema of a search of orders: the options of `anneal`, `genetic` and `tabu` that are the same. */
const ORDER_SEARCH = { member: MEMBER, iterations: ITERATIONS, budgetWork: BUDGET_WORK } as const;

/** The schemas of the strategies, by id. Each schema has a key for each option of the type of the strategy, so a new option fails the build. */
const SCHEMAS: Readonly<Record<string, Readonly<Record<string, AnyOption>>>> = {
  rows: ROWS,
  skyline: {
    ...ROWS,
    rule: { type: "enum", describe: "The rule to choose a place on the skyline.", values: SKYLINE_RULES },
    wasteMap: { type: "boolean", describe: "This option keeps the free areas below the skyline, and each item tries them first." },
    rotate: ROTATE,
  } satisfies OptionSchema<Omit<SkylineStrategyOptions, "fit">>,
  shelf: {
    ...ROWS,
    fit: { type: "enum", describe: "The rule to choose a shelf.", values: SHELF_FITS, ...none("unset", "Without a rule, each item goes on the last shelf or on a new shelf.") },
  } satisfies OptionSchema<LayoutStrategyOptions>,
  maxrects: {
    ...ROWS,
    rule: { type: "enum", describe: "The rule to choose a free rectangle.", values: MAXRECTS_RULES },
    rotate: ROTATE,
    bandHeight: {
      type: "number",
      describe: "The largest height of a band of a container that is not a plain rectangle.",
      min: 1,
      max: 64,
      scale: "log",
      ...none("derived", "Without a height, the strategy calculates it from the container."),
    },
    orbitCost: { type: "number", describe: "The cost of one unit of depth in the orbit of a box, against one unit of free length. The value 0 ignores the orbits.", min: 0, max: 16, default: ORBIT_COST },
  } satisfies OptionSchema<Omit<MaxRectsStrategyOptions, "fit">>,
  guillotine: {
    ...ROWS,
    choice: { type: "enum", describe: "The rule to choose a free rectangle.", values: GUILLOTINE_CHOICES },
    split: { type: "enum", describe: "The rule to split a free rectangle.", values: GUILLOTINE_SPLITS },
    rotate: ROTATE,
    merge: { type: "boolean", describe: "This option joins two free rectangles with a common full edge after each item." },
  } satisfies OptionSchema<Omit<GuillotineStrategyOptions, "fit">>,
  push: {
    sortOrder: { type: "enum", describe: "The order of the items that the cascade does not place.", values: SORT_ORDERS },
    maxShovesPerItem: { type: "integer", describe: "The most shoves for each item. The cascade stops at this limit.", min: 1, max: 64, scale: "log" },
  } satisfies OptionSchema<PushStrategyOptions>,
  "bottom-left": {
    ...ROWS,
    rule: { type: "enum", describe: "The rule to slide a box.", values: BOTTOM_LEFT_RULES },
  } satisfies OptionSchema<BottomLeftStrategyOptions>,
  "best-fit": {
    ...ROWS,
    side: { type: "enum", describe: "The side of a gap for a box.", values: BEST_FIT_SIDES },
  } satisfies OptionSchema<BestFitStrategyOptions>,
  "hole-degree": {
    steps: { type: "integer", describe: "The count of the halving steps of the height search. The value 0 keeps the open strip.", min: 0, max: HOLE_DEGREE_MAX_STEPS },
  } satisfies OptionSchema<HoleDegreeStrategyOptions>,
  "circle-quasi-physical": {
    iterations: { type: "integer", describe: "The count of the moves after the first layout. The value 0 keeps the first local minimum.", min: 0, max: 1024 },
  },
  "circle-threshold": {
    iterations: { type: "integer", describe: "The count of the moves after the first layout. The value 0 keeps the first local minimum.", min: 0, max: 1024 },
  },
  portfolio: {
    k: {
      type: "integer",
      describe: "The size of the set of the cell. The strategy refuses this option with the option members.",
      min: 2,
      max: 3,
      values: [2, 3],
      ...none("unset", "Without a size, the strategy uses the set of 3."),
    },
    maxMembers: {
      type: "integer",
      describe: "The largest count of the members that run.",
      min: 1,
      max: 5,
      ...none("derived", "Without a count, the cell gives the count."),
    },
    budgetMs: BUDGET_MS,
    budgetWork: BUDGET_WORK,
    members: {
      type: "list",
      describe: "The members for each input, in place of the set of the cell.",
      of: MEMBER_ITEM,
      min: 1,
      ...none("derived", "Without members, the table of the sets gives the members of the cell of the input."),
    },
    key: KEY,
  } satisfies OptionSchema<PortfolioStrategyOptions>,
  "aspect-fit": ASPECT_FIT,
  compact: COMPACT,
  select: {
    members: { type: "list", describe: "The members. A pick of the table is an index of this list.", of: MEMBER_ITEM, min: 1, default: SELECT_MEMBERS },
    table: { type: "object", describe: "The decision table.", ...none("unset", "Without a table, the strategy uses SELECT_TABLE.") },
  } satisfies OptionSchema<SelectStrategyOptions>,
  restarts: {
    member: MEMBER,
    iterations: { ...ITERATIONS, describe: "The count of the restarts, restart 0 included." },
    perturb: { type: "enum", describe: "The change of the order of each restart after restart 0.", values: RESTART_PERTURBS },
    strength: { type: "number", describe: "The share of the positions that move.", min: 0, max: 1 },
    key: KEY,
    limitTime: { type: "boolean", describe: "This option sets the time limit budgetMs." },
    budgetMs: { ...BUDGET_MS, when: { param: "limitTime", in: [true] } },
    budgetWork: BUDGET_WORK,
  } satisfies OptionSchema<RestartsStrategyOptions>,
  bbox: {
    member: MEMBER,
    turn: { type: "boolean", describe: "This option lets the strategy turn each turnable item that is not locked. Without it, the member decides the turns." },
  } satisfies OptionSchema<BboxStrategyOptions>,
  "ruin-recreate": {
    member: { ...MEMBER, needs: { obstacleMove: "fixed" } },
    iterations: { ...ITERATIONS, describe: "The count of the ruin and recreate steps after the member layout." },
    ruin: { type: "enum", describe: "The rule that chooses the items to remove.", values: RUIN_KINDS },
    strength: { type: "number", describe: "The largest share of the placed items that one ruin removes.", min: 0, max: 1 },
    shrink: { type: "number", describe: "The share by which a met goal shrinks the free side of the goal box.", min: 0.001, max: 0.5, scale: "log" },
  } satisfies OptionSchema<RuinRecreateStrategyOptions>,
  "overlap-min": {
    member: MEMBER,
    iterations: { type: "integer", describe: "The largest count of the item moves.", min: 64, max: 65536, scale: "log" },
    step: { type: "number", describe: "The share by which one cut makes the strip shorter.", min: 0.001, max: 0.5, scale: "log" },
  } satisfies OptionSchema<OverlapMinStrategyOptions>,
  anneal: {
    ...ORDER_SEARCH,
    temperature: { type: "number", describe: "The start temperature, as a share in the units of the key levels.", min: 0.0001, max: 1, scale: "log" },
    cooling: { type: "number", describe: "The temperature of the last step as a share of the start temperature.", min: 0.0001, max: 1, scale: "log" },
  } satisfies OptionSchema<AnnealStrategyOptions>,
  genetic: {
    ...ORDER_SEARCH,
    population: { type: "integer", describe: "The count of the orders in one generation.", min: 2, max: 64, scale: "log" },
    mutation: { type: "number", describe: "The chance that a child gets one random change.", min: 0, max: 1 },
  } satisfies OptionSchema<GeneticStrategyOptions>,
  tabu: {
    ...ORDER_SEARCH,
    tenure: { type: "integer", describe: "The count of the steps in which a swapped pair of items stays tabu.", min: 0, max: 64 },
    neighbors: { type: "integer", describe: "The count of the random moves that one step tries.", min: 1, max: 64, scale: "log" },
  } satisfies OptionSchema<TabuStrategyOptions>,
  walk: {
    ...ORDER_SEARCH,
    accept: { type: "enum", describe: "The rule that tells when a worse order replaces the current order.", values: WALK_ACCEPTS },
    move: { type: "enum", describe: "The change of the order at each step.", values: WALK_MOVES },
    band: { type: "number", describe: "The largest loss that the rules threshold and record take, in the units of the key levels.", min: 0.0001, max: 1, scale: "log" },
    history: { type: "integer", describe: "The count of the steps back that the rule late compares with.", min: 1, max: 64, scale: "log" },
    restart: { type: "enum", describe: "The rule that gives the order that starts the next round. With none, the walk has one round.", values: WALK_RESTARTS },
    patience: { type: "integer", describe: "The count of the steps with no better order that end a round.", min: 1, max: 64, scale: "log" },
    alpha: { type: "number", describe: "The share of the items that remain from which the rule grasp picks the next item. The rule reactive-grasp does not read it.", min: 0.05, max: 1 },
    kicks: { type: "integer", describe: "The count of the random swaps of the rule ils.", min: 1, max: 32, scale: "log" },
  } satisfies OptionSchema<WalkStrategyOptions>,
  relax: {
    member: MEMBER,
    strength: { type: "number", describe: "The share of the move from the member layout to the target. With 0, the output is the member output.", min: 0, max: 1 },
    pull: { type: "number", describe: "The share of the move of a box to the balance point of its links.", min: 0, max: 1, default: 0 },
  } satisfies OptionSchema<RelaxStrategyOptions>,
  force: {
    member: MEMBER,
    iterations: { ...ITERATIONS, describe: "The count of the force steps. With 0, the output is the member output." },
    rounds: { type: "integer", describe: "The most rounds of the overlap removal.", min: 0, max: 32 },
  } satisfies OptionSchema<ForceStrategyOptions>,
  "shelf-breaks": {},
  "shelf-online": {
    r: { type: "number", describe: "The ratio of the heights of two classes of shelves that follow each other.", min: 0.1, max: 0.9, default: 0.5 },
    fit: { type: "enum", describe: "The rule to choose a shelf in the class of the item.", values: ["next", "first"], default: "first" },
  } satisfies OptionSchema<ShelfOnlineOptions>,
  "shelf-split-fit": {},
  "shelf-floor-ceiling": {},
  "shelf-knapsack": {},
  "corner-points": {},
  "extreme-points": {},
  "skyline-score": {},
  sleator: {},
  "five-block": {
    nodeLimit: { type: "integer", describe: "The limit of the splits that the search examines.", min: 1, max: 100_000_000, scale: "log", default: FIVE_BLOCK_NODE_LIMIT },
  } satisfies OptionSchema<FiveBlockOptions>,
  "width-reduction": {
    widths: { type: "integer", describe: "The count of the widths between the first width and the last width.", min: 1, max: 1024, scale: "log", default: WIDTH_REDUCTION_WIDTHS },
    trials: { type: "integer", describe: "The count of the decoded orders of one search.", min: 1, max: 1024, scale: "log", default: WIDTH_REDUCTION_TRIALS },
    seed: SEED,
  } satisfies OptionSchema<WidthReductionOptions>,
  "global-place": {
    rounds: { type: "integer", describe: "The limit of the rounds of the spread.", min: 0, max: 10_000, default: GLOBAL_PLACE_ROUNDS },
    window: { type: "integer", describe: "The count of the boxes that the legalization compares for one place.", min: 1, max: 1024, scale: "log", default: GLOBAL_PLACE_WINDOW },
    depth: { type: "number", describe: "The cost of one unit of height against one unit of distance on x.", min: 0.001, max: 1000, scale: "log", default: GLOBAL_PLACE_DEPTH },
    seed: SEED,
  } satisfies OptionSchema<GlobalPlaceOptions>,
  "maxrects-evolved": {
    score: { type: "enum", describe: "The score that chooses each place: the program of a language model, or the tree of genetic programming.", values: EVOLVED_SCORE_IDS, default: "program" },
  } satisfies OptionSchema<MaxRectsEvolvedOptions>,
  beam: {
    width: { type: "integer", describe: "The count of the states that each level keeps, and the count of the children of a state.", min: 1, max: 64, scale: "log", default: BEAM_WIDTH },
  } satisfies OptionSchema<BeamOptions>,
  "exact-strip": {
    nodeLimit: { type: "integer", describe: "The largest count of search nodes, over all heights.", min: 1000, max: 100000, scale: "log", marks: [1000, 10000, 100000] },
  } satisfies OptionSchema<ExactStripOptions>,
  "binary-height": {
    trials: { type: "integer", describe: "The count of the decoded orders at one height.", min: 1, max: 1024, scale: "log" },
    seed: SEED,
    precision: { type: "number", describe: "The search stops when the range of the height is at most this value.", min: 0.01, max: 8, scale: "log", default: 0.5 },
  } satisfies OptionSchema<BinaryHeightOptions>,
  "near-rects": {
    cell: CELL,
    rounds: { type: "integer", describe: "The count of the join rounds. A group has at most 2 to the power of this count shapes.", min: 0, max: 4, default: 2 },
    seed: SEED,
    keep: { type: "enum", describe: "The layout to give: the one after the last round, or the shortest one of each round and rule.", values: ["last", "best"], default: "last" },
    settle: SETTLE,
  } satisfies OptionSchema<NearRectsOptions>,
  "learned-order": {
    samples: { type: "integer", describe: "The count of the orders that the decoder packs. The first one takes the best score at each step.", min: 1, max: 1024, scale: "log" },
    seed: SEED,
  } satisfies OptionSchema<LearnedOrderOptions>,
  "phi-nlp": {
    starts: { type: "integer", describe: "The count of the starts of the nonlinear program.", min: 1, max: 1024, scale: "log" },
    seed: SEED,
  } satisfies OptionSchema<PhiOptions>,
  "raster-nofit": {
    cell: CELL,
    trials: { type: "integer", describe: "The count of the orders that the search decodes.", min: 1, max: 256, scale: "log", default: 64 },
    seed: SEED,
    settle: SETTLE,
  } satisfies OptionSchema<RasterNofitOptions>,
  masonry: {
    method: { type: "enum", describe: "The rule that gives each box its column.", values: MASONRY_METHOD_IDS },
    columns: { type: "integer", describe: "The count of the columns.", min: 1, max: 16 },
    columnWidth: { type: "number", describe: "The width of each column.", min: 1, max: 4096, scale: "log", ...none("derived", "Without a width, the strategy uses the widest box with its margins.") },
  } satisfies OptionSchema<MasonryStrategyOptions>,
  treemap: {
    method: { type: "enum", describe: "The layout of the cells.", values: TREEMAP_METHOD_IDS },
    pivot: {
      type: "enum",
      describe: "The pivot rule of the method pivot-split: the most equal split, the middle item or the largest item.",
      values: TREEMAP_PIVOT_IDS,
      default: "split",
      when: { param: "method", in: ["pivot-split"] },
    },
  } satisfies OptionSchema<TreemapStrategyOptions>,
  "flex-wrap": {
    justify: { type: "enum", describe: "The rule for the space that is left in each row.", values: FLEX_JUSTIFY, default: "start" },
    align: { type: "enum", describe: "The place of each box in the height of its row.", values: FLEX_ALIGN, default: "start" },
  } satisfies OptionSchema<FlexWrapOptions>,
  "flex-grow": {
    share: { type: "enum", describe: "The share of each box in the free width of its row.", values: ["equal", "width"], default: "equal" },
  } satisfies OptionSchema<FlexGrowStrategyOptions>,
  "justified-rows": {
    method: { type: "enum", describe: "The rule of the row breaks.", values: JUSTIFIED_METHODS, default: "greedy" },
  } satisfies OptionSchema<JustifiedRowsStrategyOptions>,
  "ragged-breaks": {},
  "rows-stack": {},
  "shelf-harmonic": {
    r: { type: "number", describe: "The ratio of the heights of two classes of shelves that follow each other.", min: 0.1, max: 0.9, default: 0.5 },
    classes: { type: "integer", describe: "The count of the classes of width.", min: 2, max: 64, default: 6 },
  } satisfies OptionSchema<ShelfHarmonicOptions>,
  "shelf-lookahead": {
    k: { type: "integer", describe: "The size of the window. A row can leave at most this count less 1 boxes for a later row.", min: 1, max: 64, default: 4 },
    cost: { type: "number", describe: "The cost of each box that a row leaves for a later row.", min: 0, max: 1, default: 0.02 },
  } satisfies OptionSchema<ShelfLookaheadOptions>,
  "rank-maxrects": {
    weight: { type: "number", describe: "The cost of a place in the wrong reading order, in mean heights of a box.", min: 0, max: 1000, default: 20 },
  } satisfies OptionSchema<RankMaxRectsOptions>,
  "reverse-fit": {},
  steinberg: {},
  insertion: {},
  "grid-template": {
    page: { type: "number", describe: "The height of a page as a share of the width of the strip.", min: 0.1, max: 10, scale: "log", default: GRID_TEMPLATE_PAGE },
    pageCost: { type: "number", describe: "The cost of each page against the free area of the pages.", min: 0, max: 100, default: 1 },
  } satisfies OptionSchema<GridTemplateStrategyOptions>,
  "treemap-shelf": {},
  "treemap-voronoi": {
    maxIterations: { type: "integer", describe: "The largest count of the iterations.", min: 1, max: 1000, scale: "log", default: TREEMAP_VORONOI_DEFAULTS.maxIterations },
  } satisfies OptionSchema<TreemapVoronoiStrategyOptions>,
  "word-spiral": {
    step: { type: "number", describe: "The space between two turns of the spiral.", min: 0.01, max: 4096, scale: "log", ...none("derived", "Without a step, the strategy uses half of the shortest side of the items.") },
  } satisfies OptionSchema<WordSpiralOptions>,
  "polygon-blf": {
    trials: { type: "integer", describe: "The count of the orders that the search packs. The first order is the shapes by their area.", min: 1, max: 1024, scale: "log" },
    seed: SEED,
  } satisfies OptionSchema<PolygonBlfOptions>,
  "polygon-gls": {
    passes: { type: "integer", describe: "The count of the passes over the shapes that overlap. With 0, the first layout is the result.", min: 0, max: 4096 },
    trials: { type: "integer", describe: "The count of the orders of the first layout.", min: 1, max: 1024, scale: "log", default: 32 },
    seed: SEED,
  } satisfies OptionSchema<PolygonGlsOptions>,
  "front-chain": {
    order: { type: "enum", describe: "The order of the circles from the center.", values: FRONT_CHAIN_ORDERS, default: "radius" },
  } satisfies OptionSchema<FrontChainOptions>,
  legalize: {
    order: { type: "enum", describe: "The order of the boxes that have a place in the base layout.", values: LEGALIZE_ORDERS, default: "x" },
  } satisfies OptionSchema<LegalizeNearOptions>,
  "side-anchors": {
    first: { type: "object", describe: "One anchor for the first item of the input.", ...none("unset", "Without it, only the option anchors holds anchors.") },
    strategy: { type: "strategy", describe: "The member that packs the other items.", kinds: ["single"], optionsKey: "strategyOptions", optIn: false, default: "maxrects" },
    strategyOptions: { type: "object", describe: "The options of the member.", default: { rule: "bl" } },
    anchors: { type: "list", describe: "The anchors of named items.", of: { type: "object" }, default: [] },
    precision: { type: "number", describe: "The search stops when the range is at most this share of its top.", min: 0.0001, max: 0.1, scale: "log", default: 0.005 },
  } satisfies OptionSchema<SideAnchorStrategyOptions>,
};

/** The line of each strategy for a chooser, by id. */
const DESCRIBES: Readonly<Record<string, string>> = {
  rows: "This strategy packs the items in rows, and it searches the width of the rows.",
  skyline: "This strategy keeps the top line of the packed items, and it puts each item on that line.",
  shelf: "This strategy packs the items on shelves of the height of their tallest item.",
  push: "This strategy puts each item at its own place, and it shoves the items that overlap.",
  maxrects: "This strategy keeps each maximal free rectangle, and it puts each item in the best one.",
  guillotine: "This strategy cuts the free area with straight cuts, one for each item.",
  "bottom-left": "This strategy slides each item down and left until it stops.",
  "best-fit": "This strategy gives the lowest gap the item that fits it best.",
  "hole-degree": "This strategy packs circles, each one at the corner place that touches the most neighbors.",
  "circle-quasi-physical": "This strategy packs circles with a local search that lets them push each other.",
  "circle-threshold": "This strategy packs circles with a search that takes some worse layouts and skips the layouts that it saw.",
  portfolio: "This strategy packs with each member, and it keeps the best layout.",
  "aspect-fit": "This strategy searches the size that gives the inner strategy the target aspect.",
  compact: "This strategy packs with the inner strategy, then it moves each free box up or left until it touches a box or a wall.",
  select: "This strategy reads the input, and a decision table picks one member.",
  restarts: "This strategy packs with changed orders of the items, and it keeps the best layout.",
  bbox: "This strategy packs with the member, and it turns the items to make the box of each one smaller.",
  "ruin-recreate": "This strategy removes some items and packs them again, step by step.",
  "overlap-min": "This strategy shortens the strip, and it moves the items until no two overlap.",
  anneal: "This strategy searches the orders of the items with simulated annealing.",
  genetic: "This strategy searches the orders of the items with a genetic algorithm.",
  tabu: "This strategy searches the orders of the items with a tabu list.",
  walk: "This strategy walks over the orders of the items with one move, one acceptance rule and one restart rule.",
  relax: "This strategy moves the boxes of the member layout to equal gaps and to their linked boxes.",
  force: "This strategy moves the boxes of the member layout with forces, then it removes the overlaps.",
  "shelf-breaks": "This strategy packs a strip into rows in the reading order, with the breaks of the least height.",
  "shelf-online": "This strategy packs a strip online: each box takes a shelf of its class of height and does not move later.",
  "shelf-split-fit": "This strategy packs the wide boxes on levels, then the narrow boxes in a region at the side of those levels.",
  "shelf-floor-ceiling": "This strategy packs each level on its floor from the left and under its ceiling from the right.",
  "shelf-knapsack": "This strategy opens each level with the tallest box left, and a knapsack on the area fills the rest of its width.",
  "corner-points": "This strategy puts each box in the lowest inner corner of the staircase of the placed boxes.",
  "extreme-points": "This strategy puts each box at the lowest projected corner of the placed boxes where it fits, also in an open hole.",
  "skyline-score": "This strategy fills the lowest segment of the skyline with the box that has the most sides that fit exactly.",
  sleator: "This strategy packs a strip with the algorithm of Sleator, with a proved bound of 2.5 times the optimum.",
  "five-block": "This strategy packs boxes of one size, with turns, in five blocks that split again.",
  "width-reduction": "This strategy reduces the width of a free container step by step, with a seeded search at each width.",
  "global-place": "This strategy moves all boxes at one time, with pulls from the links, and then puts each box close to its target.",
  "maxrects-evolved": "This strategy is maxrects for a strip, with a place score that a search found. No model starts at run time.",
  beam: "This strategy packs a strip with a beam search over the next item.",
  "exact-strip": "This strategy searches a small strip until it proves the smallest height.",
  "binary-height": "This strategy does a binary search of the height with a seeded search of orders.",
  "near-rects": "This strategy joins shapes into near rectangles, then it packs the groups.",
  "learned-order": "This strategy packs the orders of a trained pointer network with a bottom-left packer.",
  "phi-nlp": "This strategy solves a nonlinear program on the phi-functions of the shapes from many starts.",
  "raster-nofit": "This strategy puts shapes on a grid, and it searches the orders of the items.",
  masonry: "This strategy puts each box in a column, for a layout of equal columns.",
  treemap: "This strategy gives each box a cell with an area in proportion to its own area.",
  "flex-wrap": "This strategy puts the boxes in rows in the reading order, as a CSS flex container that wraps.",
  "flex-grow": "This strategy is flex-wrap, and the boxes that can be wider take the free width of their row.",
  "justified-rows": "This strategy makes rows of the full width, as a gallery of photos.",
  "ragged-breaks": "This strategy packs a strip into rows in the reading order, with the most even right edge.",
  "rows-stack": "This strategy packs rows in the reading order, and it stacks the next box under a low box where it fits.",
  "shelf-harmonic": "This strategy packs a strip online, with one open shelf for each class of width and height.",
  "shelf-lookahead": "This strategy fills each row from a small window of the reading order.",
  "rank-maxrects": "This strategy is maxrects for a strip, with the reading order in the score of each place.",
  "reverse-fit": "This strategy packs a strip with the algorithm of Schiermeyer, with a proved bound of 2 times the optimum.",
  steinberg: "This strategy packs a strip with the algorithm of Steinberg, with a proved bound of 2 times the lower bound.",
  insertion: "This strategy adds the boxes to a slicing tree one at a time, at the place that adds the least height.",
  "grid-template": "This strategy splits the reading order into pages, and it gives each page the grid template that fits best.",
  "treemap-shelf": "This strategy takes the groups of a squarified treemap, and it puts each group on shelves.",
  "treemap-voronoi": "This strategy puts each box in a cell of a Voronoi treemap. The cells grow until each box fits.",
  "word-spiral": "This strategy puts the boxes around a center, as the words of a word cloud.",
  "polygon-blf": "This strategy puts each shape at its lowest free place, with exact no-fit polygons.",
  "polygon-gls": "This strategy makes a strip of shapes shorter, then it moves the shapes until no two overlap.",
  "front-chain": "This strategy puts each circle against the chain of the circles before it, with no search.",
  legalize: "This strategy keeps an earlier layout. Each box goes to the free place nearest to its old place.",
  "side-anchors": "This strategy keeps the anchored items at their sides, and a member packs the other items.",
};

/** The limit on the items of the searches of `STANDALONE_MAX_ITEMS`. */
const STANDALONE_LIMIT: Readonly<Record<string, CatalogLimit>> = {
  items: { max: STANDALONE_MAX_ITEMS, describe: "The strategy refuses an input with more items, because its search time grows fast." },
};

/** The limits in the code of the engine, by id. A strategy that is not here has no limit. */
const LIMITS: Readonly<Record<string, Readonly<Record<string, CatalogLimit>>>> = {
  "exact-strip": {
    items: { max: EXACT_STRIP_MAX_ITEMS, describe: "The strategy refuses an input with more items." },
    side: { max: EXACT_STRIP_MAX_SIDE, describe: "The strategy refuses an item with a longer side." },
  },
  "binary-height": STANDALONE_LIMIT,
  "width-reduction": STANDALONE_LIMIT,
  "near-rects": STANDALONE_LIMIT,
  "learned-order": STANDALONE_LIMIT,
  "phi-nlp": STANDALONE_LIMIT,
  "raster-nofit": STANDALONE_LIMIT,
  "polygon-blf": STANDALONE_LIMIT,
  "polygon-gls": STANDALONE_LIMIT,
  "treemap-voronoi": STANDALONE_LIMIT,
  "word-spiral": STANDALONE_LIMIT,
};

/** The notes of the determinism claim, by id. */
const DETERMINISM_NOTES: Readonly<Record<string, string>> = {
  portfolio: "The option budgetMs makes the result depend on the clock.",
  restarts: "The option budgetMs makes the result depend on the clock.",
};

/** This function gives the two rows of one read. The contract gives the class from the counts, so a row cannot state another class. */
function rowsOf(read: OutputRead): OutputRow[] {
  const row = (property: string, count: GridCount): OutputRow => {
    const counts = { inputs: read.inputs, fractionalInputs: count.fractional, nearWholeInputs: count.nearWhole };
    return { property, class: outputGridClass(counts), evidence: { ...counts, source: OUTPUT_SOURCE, optionSet: read.optionSet, catalogVersion: OUTPUT_READ_VERSION } };
  };
  return [row("position-grid", read.position), row("size-grid", read.size)];
}

/** This function gives the output rows of one strategy, from the generated table. */
function outputRows(id: string): OutputRow[] {
  const reads = STRATEGY_OUTPUT[id];
  if (reads === undefined) throw new RangeError(`The table of output rows has no strategy "${id}". Start bench/whole-positions.ts --write.`);
  return reads.flatMap(rowsOf);
}

/** This function gives the entry of one strategy, from the live fields and the declarations of this module. */
function entryOf(listing: StrategyListing): CatalogEntry {
  const { id, family, kind, supports, deterministic } = listing;
  const schema = SCHEMAS[id];
  const describe = DESCRIBES[id];
  if (schema === undefined || describe === undefined) throw new RangeError(`The catalog has no declaration of the strategy "${id}".`);
  const note = DETERMINISM_NOTES[id];
  return {
    key: id,
    id,
    family,
    kind,
    describe,
    supports,
    limits: LIMITS[id] ?? {},
    deterministic,
    ...(note === undefined ? {} : { determinismNote: note }),
    optIn: !registered.some((s) => s.id === id),
    options: catalogOptions(strategy(id).defaults as Readonly<Record<string, unknown>>, schema),
    output: outputRows(id),
    ...(STRATEGY_FINGERPRINT[id] === undefined ? {} : { fingerprint: STRATEGY_FINGERPRINT[id] }),
  };
}

/** This function builds the catalog. The call has the pure mark, so an import that does not read the constant drops it. */
function catalog(): StrategyCatalogSource {
  return { engine: STRATEGY_CATALOG_ENGINE, strategies: allStrategies.map(entryOf).sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0)) };
}

/** Each strategy and each option of the engine, with the output fingerprint of each strategy, as the source of `strategy-catalog/3`. The file `strategy-catalog.json` holds the same data with the version. */
export const strategyCatalog: StrategyCatalogSource = /* @__PURE__ */ catalog();
