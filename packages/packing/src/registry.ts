import { bestFit, bottomLeft, guillotine, maxrects, push, rows, shelf, skyline } from "./adapters.ts";
import { aspectFit } from "./aspect-fit.ts";
import { circleQuasiPhysical } from "./circle-quasi-physical.ts";
import { circleThreshold } from "./circle-threshold.ts";
import { compactWith, type CompactDirection } from "./compact.ts";
import { holeDegree } from "./hole-degree.ts";
import type { PackInput, PackOutput } from "./contract.ts";
import type { ItemOrder } from "./order.ts";
import { packRun, type PackRun } from "./pack-run.ts";
import { createBbox, type BboxStrategyOptions } from "./bbox.ts";
import { createForce, type ForceStrategyOptions } from "./force.ts";
import { createAnneal, createGenetic, createTabu, createWalk, type AnnealStrategyOptions, type GeneticStrategyOptions, type TabuStrategyOptions, type WalkStrategyOptions } from "./order-search.ts";
import { createOverlapMin, type OverlapMinStrategyOptions } from "./overlap-min.ts";
import { createPortfolioStrategy, type PortfolioStrategyOptions } from "./portfolio-strategy.ts";
import type { Registry } from "./registry-access.ts";
import { createRelax, type RelaxStrategyOptions } from "./relax.ts";
import { createRestarts, type RestartsStrategyOptions } from "./restarts.ts";
import { createRuinRecreate, type RuinRecreateStrategyOptions } from "./ruin-recreate.ts";
import { createSelect, type SelectStrategyOptions } from "./select-core.ts";
import { assertSupported, createContext, type PackContext, type Strategy, type Supports } from "./strategy.ts";

/**
 * Each single strategy of the package. The benchmark starts each one on each input of the corpus.
 * Roadmap item k25 adds `bottom-left` and `best-fit`. They are not in `pack`, in a default or in `SELECT_TABLE`.
 */
export const strategies: readonly Strategy[] = Object.freeze([rows, skyline, shelf, push, maxrects, guillotine, bottomLeft, bestFit] as Strategy[]);

/**
 * The single strategies of one shape kind that is not `rect`. Roadmap item k90 adds `hole-degree` for circles, and roadmap item k94 adds `circle-quasi-physical`.
 * Roadmap item k100 adds `circle-threshold`.
 * Each corpus of the benchmark has only `rect` items. Thus these strategies are not in `strategies`, and the benchmark does not start them.
 */
export const shapeStrategies: readonly Strategy[] = Object.freeze([holeDegree, circleQuasiPhysical, circleThreshold] as Strategy[]);

/** The options of the strategy `aspect-fit` */
export interface AspectFitStrategyOptions {
  /** The id of the wrapped strategy of the registry. The option is necessary. */
  strategy?: string;
  /** The options of the wrapped strategy over its defaults */
  options?: unknown;
  /** The target aspect of `aspectFit`. The default is `aspect` of the container, else 1. */
  targetAspect?: number;
}

/** This function gives the union of the supports of some strategies. */
function unionOf(list: readonly Strategy[]): Supports {
  const out: Record<string, string[]> = {};
  for (const s of list) {
    for (const [dim, values] of Object.entries(s.supports) as [string, string[]][]) {
      const own = (out[dim] ??= []);
      for (const v of values) if (!own.includes(v)) own.push(v);
    }
  }
  return out as unknown as Supports;
}

/** The supports of `aspect-fit` and of `compact`. Each strategy of `createAspectFit` has this one object, so the list of the strategies and `strategy` agree. */
const SINGLE_SUPPORTS: Supports = /* @__PURE__ */ unionOf(strategies);

/**
 * This function makes the strategy `aspect-fit` with a lookup of its inner strategy: `aspectFit` of roadmap item k62 around the
 * strategy of the option `strategy`. Its supports are the union of the supports of the single strategies. A cell that the wrapped
 * strategy does not support throws its error. The strategy throws a `RangeError` without the option `strategy`.
 */
export function createAspectFit(lookup: (id: string) => Strategy): Strategy<AspectFitStrategyOptions> {
  return {
    id: "aspect-fit",
    family: "aspect-fit",
    catalog: [],
    supports: SINGLE_SUPPORTS,
    defaults: {},
    deterministic: true,
    pack(input: PackInput, options: AspectFitStrategyOptions, context: PackContext): PackOutput {
      if (options.strategy === undefined) throw new RangeError("The strategy aspect-fit needs the option strategy.");
      const inner = lookup(options.strategy);
      const merged: unknown = { ...(inner.defaults as object), ...(options.options as object | undefined) };
      return aspectFit(inner, options.targetAspect === undefined ? {} : { targetAspect: options.targetAspect }).pack(input, merged, context);
    },
  };
}

/** The strategy `aspect-fit` around a strategy of the registry. `packWith` of the package also takes a standalone strategy inside it. */
export const aspectFitStrategy: Strategy<AspectFitStrategyOptions> = createAspectFit((id) => strategy(id));

/** The registry that each composite strategy gets. The two functions read the lists of this module at the time of a call. */
const REGISTRY: Registry = { strategy, packWith };

/**
 * The strategy `portfolio`: `packPortfolio` with the function form `(input) => portfolioMembers(input, k)`. The seed of the context
 * goes to each member. Its supports are the union of the supports of the members.
 *
 * - Without `k` and `maxMembers`, the members are the set of 3 of the cell, and `maxMembers` is `defaultMembers` of the cell.
 *   The default output thus does not depend on the clock.
 * - A member that does not support the cell of an input throws, and it does not win. When each member throws, the strategy throws the first error.
 * - The option `budgetMs` goes to `portfolio` of the contract. The first member always runs.
 * - The option `budgetWork` goes to `packPortfolio`. With `budgetMs`, the limit that ends first cuts.
 * - With `members`, each input gets these members, and `maxMembers` has no default. The id of the portfolio stays `portfolio`.
 * - The strategy throws a `RangeError` for a `k` other than 2 or 3, and for `k` with `members`.
 */
export const portfolioStrategy: Strategy<PortfolioStrategyOptions> = /* @__PURE__ */ createPortfolioStrategy(REGISTRY);

/**
 * The strategy `select`: it gives the features of the input to the table, and it packs with the one member of the leaf.
 *
 * - The seed of the context goes to the member. The output of the member does not change.
 * - The output gets the trace stage `select` (`SELECT_STAGE`) after the stages of the member.
 * - The stage has `move.select`, `select.member` (the index of the pick), `select.pick.<member id>` (1), `select.leaf` and each feature.
 * - Its supports are the union of the supports of `rows` and `maxrects`. A member that does not support the cell gives its place to the next member.
 * - With no member that supports the cell, the member of the leaf throws its error.
 * - The strategy throws a `RangeError` for an unknown strategy of a member and for a table that `checkSelectTable` refuses.
 */
export const selectStrategy: Strategy<SelectStrategyOptions> = /* @__PURE__ */ createSelect(strategy);

/**
 * The strategy `restarts`: random restarts around one member (catalog row `search-random-restart`, Yang 2013).
 *
 * - Restart 0 is the member with its options. Each later restart packs the items in a changed order of the member, with the sort order `input`.
 * - The order of the member is the rank order, then a stable sort by its `sortOrder`. The changed copy of the input has no rank.
 * - Restart `i` gets the random numbers `stepRandom(seed, "restarts:<i>")` of the contract. The seed of the context goes to each restart.
 * - The key is the hard breaks, then `PORTFOLIO_LEVELS` or the option `key`, then `outputHash`. A tie keeps the earlier restart.
 * - The output gets the trace stage `restarts` with `move.restartPick`, `restarts.run` (the index of the pick) and `restarts.runs`.
 * - With `budgetWork`, the stage also has `work.spent`, `work.budget` and `work.stopped`. With `limitTime` too, the limit that ends first cuts.
 * - The strategy throws a `RangeError` for a member without the option `sortOrder` and for a bad option.
 */
export const restartsStrategy: Strategy<RestartsStrategyOptions> = /* @__PURE__ */ createRestarts(REGISTRY);

/**
 * The strategy `bbox`: each shape by its bounding box (idea S2 of the survey, catalog row `bbox-shapes`).
 *
 * - The member packs one rectangle for each item: the bounding box of its shape, with the margin of the item. The other fields stay.
 * - The placement of an item is the place of its box minus the offset of the bounding box. Thus the shape is inside its box.
 * - A locked item keeps its position. Its box is at the position plus the offset.
 * - With `turn`, `bbox` turns each turnable item that is not locked, by the rule of the option. The member then gets no turnable item.
 * - Without `turn`, a turn of the member turns the shape. The placement then uses the bounding box of the turned shape.
 * - An input with no shape and without `turn` gives the output of the member.
 */
export const bboxStrategy: Strategy<BboxStrategyOptions> = /* @__PURE__ */ createBbox(REGISTRY);

/**
 * The strategy `ruin-recreate`: a goal-driven ruin and recreate around one member (catalog row `search-ruin-recreate`,
 * Gardeyn 2022 and Wei 2013). `docs/PACKER.md` tells the method and the choices of this project.
 *
 * - The start is the layout of the member. Each iteration removes some items, and packs them and the unplaced items again with the member.
 * - The member packs around the kept items: they are locked items of the input of the recreate. A ruin does not remove a locked item or an obstacle.
 * - A free container gets a goal box that is smaller than the best layout. The items out of the goal box are unplaced.
 * - The compare of two layouts is the pick of `restarts`: the hard breaks, then `PORTFOLIO_LEVELS`, with `selectBest` of the contract.
 * - A recreate that is not worse than the current layout replaces it. A better layout replaces the best layout.
 * - In a fixed container, the search stops when each item has a place.
 * - In a free container, the goal is met when each item is in the goal box. Then the goal box shrinks by `shrink`.
 * - Iteration `i` gets the random numbers `stepRandom(seed, "ruin-recreate:<i>")` of the contract. The budget is a count of iterations, not a time.
 * - The output gets the trace stage `ruin-recreate` with `move.ruinRecreate`, `ruin-recreate.iterations`, `.accepted`, `.goalSteps` and `.bestAt`.
 * - The strategy throws a `RangeError` for a member without the option `sortOrder` and for a bad option.
 */
export const ruinRecreateStrategy: Strategy<RuinRecreateStrategyOptions> = /* @__PURE__ */ createRuinRecreate(REGISTRY);

/**
 * The strategy `overlap-min`: the strip packing by overlap minimization (catalog row `nest-gls-overlap`, Egeblad 2007,
 * Umetani 2009 and Imamichi 2009). `docs/PACKER.md` tells the method and the choices of this project.
 *
 * - The start is the layout of the member. The length of the strip is the far edge of the items on the free side.
 * - A cut makes the strip shorter by `step`. Each item out of the strip moves back in. Then the items can overlap.
 * - A move puts one overlapped item at its place of least weighted overlap along the fixed axis, then along the free axis.
 * - The overlap is linear in parts along one axis. The move reads its value at each break point of the parts.
 * - At a local minimum, the pair with the largest overlap divided by 1 plus its penalty gets 1 more penalty.
 * - With no overlap, the search keeps the strip and cuts again. After `iterations` moves, the output is the last strip with no overlap.
 * - The container has a free height or a free width. Another container size gives `UnsupportedCell`.
 * - The cut `k` gets the random numbers `stepRandom(seed, "overlap-min:<k>")` of the contract. The strategy reads no clock.
 * - The output gets the trace stage `overlap-min` with `move.overlapMin` and the counts of the search.
 */
export const overlapMinStrategy: Strategy<OverlapMinStrategyOptions> = /* @__PURE__ */ createOverlapMin(REGISTRY);

/**
 * The strategy `anneal`: simulated annealing over the order of the items (catalog row `search-sa-order`, Kirkpatrick 1983, Hopper 2001).
 * `docs/PACKER.md` tells the method and the choices of this project.
 *
 * - The start is the member output. Each step changes the current genome: a swap or an insert, or a turn when the member turns items.
 * - The member packs the new order with the sort order `input`. The compare is the key of `restarts`, with `selectBest`.
 * - A better candidate or a tie replaces the current genome. A worse candidate replaces it with the chance `exp(-delta / T)`.
 * - `delta` is the loss on the first worse level of the key. A candidate with more hard breaks does not replace the current genome at any time.
 * - The temperature `T` falls geometrically from `temperature` to `temperature * cooling` over the packs.
 * - Step `t` gets the random numbers `stepRandom(seed, "anneal:<t>")` of the contract. The strategy reads no clock.
 * - The output gets the trace stage `anneal` with `move.anneal`, `anneal.packs`, `anneal.bestAt`, `anneal.accepted` and `anneal.uphill`.
 */
export const annealStrategy: Strategy<AnnealStrategyOptions> = /* @__PURE__ */ createAnneal(REGISTRY);

/**
 * The strategy `genetic`: a genetic algorithm over the order of the items (catalog row `search-ga-order`, Jakobs 1996, Hopper 2001).
 * `docs/PACKER.md` tells the method and the choices of this project.
 *
 * - The first generation is the member output and `population - 1` random changes of the member order. Child `i` has `i` changes.
 * - Each next generation keeps the best genome (elitism). Each other child comes from two parents of two tournaments of 2.
 * - A child is the order crossover (OX) of its parents. With the chance `mutation`, it gets one more random change: a swap or a turn.
 * - The compare is the key of `restarts`, with `selectBest`. A tie of a tournament keeps the first genome.
 * - Child `t` gets the random numbers `stepRandom(seed, "genetic:<t>")` of the contract. The strategy reads no clock.
 * - The output gets the trace stage `genetic` with `move.genetic`, `genetic.packs`, `genetic.bestAt` and `genetic.generations`.
 */
export const geneticStrategy: Strategy<GeneticStrategyOptions> = /* @__PURE__ */ createGenetic(REGISTRY);

/**
 * The strategy `tabu`: a tabu search over swaps of two items in the order (catalog row `search-tabu`, Glover 1986, Iori 2003).
 * `docs/PACKER.md` tells the method and the choices of this project.
 *
 * - The start is the member output. Each step tries `neighbors` random swaps of the current genome, or turns when the member turns items.
 * - The step moves to the best move that is not tabu, also when it is worse than the current genome.
 * - A swapped pair of items, or a turned item, stays tabu for `tenure` steps.
 * - The aspiration rule: the search can take a tabu move when it is better than the best genome.
 * - The compare is the key of `restarts`, with `selectBest`. A tie keeps the earlier move.
 * - Step `t` gets the random numbers `stepRandom(seed, "tabu:<t>")` of the contract. The strategy reads no clock.
 * - The output gets the trace stage `tabu` with `move.tabu`, `tabu.packs`, `tabu.bestAt`, `tabu.steps` and `tabu.aspirations`.
 */
export const tabuStrategy: Strategy<TabuStrategyOptions> = /* @__PURE__ */ createTabu(REGISTRY);

/**
 * The strategy `walk`: one walk over the orders of the items, with a move, an acceptance rule and a restart rule (roadmap item k212).
 * `docs/PACKER.md` tells the method and the choices of this project.
 *
 * - The start is the member output. Each step changes the current genome with the move, or turns an item when the member turns items.
 * - The member packs the new order with the sort order `input`. The compare is the key of `restarts`, with `selectBest`.
 * - `climb` is the naive evolution of Hopper 2001: a better candidate or a tie replaces the current genome.
 * - `threshold` is threshold accepting (Dueck 1990). The band falls linearly from `band` to 0 over the packs.
 * - `record` is the record-to-record travel (Dueck 1993). The band is a distance to the best genome.
 * - `late` is the late acceptance hill climbing (Burke 2017). The history holds the current genome of each of the last `history` steps.
 * - The loss of a worse candidate is its loss on its first worse level of the key. No rule takes a candidate with more hard breaks.
 * - With `restart`, a round ends after `patience` steps with no better genome. `grasp` (Feo 1995) then starts from a random greedy order.
 * - `ils` (Lourenço 2003) starts from the best genome after `kicks` swaps. `vns` (Mladenović 1997) starts from it after one move of the next kind.
 * - Step `t` gets the random numbers `stepRandom(seed, "walk:<t>")` of the contract. The strategy reads no clock.
 * - The output gets the trace stage `walk` with `move.walk`, `walk.packs`, `walk.bestAt`, `walk.accepted` and `walk.uphill`.
 * - With `restart`, the stage also has `walk.restarts`.
 * - With `reactive-grasp`, `walk.share.<i>` is the count of the rounds from the share `REACTIVE_SHARES[i]`.
 */
export const walkStrategy: Strategy<WalkStrategyOptions> = /* @__PURE__ */ createWalk(REGISTRY);

/**
 * The composite strategy `relax` of roadmap item k124. The member packs the input. Then the pass moves the boxes on
 * each fixed side, so that the slack is even. The placed set and the size do not change. A free side does not move.
 *
 * With the option `pull`, the boxes then move along their free space toward their linked boxes. The pull also moves
 * the boxes on a free side, in the output size of the member. The output keeps that size, and the wire length does not grow.
 *
 * When the pass gives more hard breaks than the member, the output is the output of the member.
 * The trace stage `relax` has `move.relax` (the count of the moved boxes), `relax.constraints` and `relax.fallback`.
 * With `pull`, it also has `relax.pull.rounds`, `relax.pull.before` and `relax.pull.after` (the wire lengths).
 */
export const relaxStrategy: Strategy<RelaxStrategyOptions> = /* @__PURE__ */ createRelax(REGISTRY);

/**
 * The composite strategy `force` of roadmap item k125. The member packs the input. Then the boxes push each other and
 * the walls, and the overlap removal of PRISM and the satisfy step of VPSC make the layout legal. The placed set and
 * the size do not change. The origin is not part of the contract: a lone box stops at half of the target gap from a wall.
 *
 * When the pass fails or gives more hard breaks than the member, the output is the output of the member. The trace
 * stage `force` has `move.force`, `force.gap`, `force.tries`, `force.overlaps`, `force.rounds`, `force.vpsc` and `force.fallback`.
 * The measure `force.capped` is 1 when `FORCE_MAX_BOXES` or `FORCE_MAX_FIXED` stops the pass.
 *
 * With `context.previous`, the pass starts from the previous output and not from the member output (roadmap item
 * k220). Only the boxes that overlap move, so a clean start gives the same placements. The trace stage then has
 * `force.start` 1 and `force.steps`. When the start cannot settle, the pass starts from the member output.
 */
export const forceStrategy: Strategy<ForceStrategyOptions> = /* @__PURE__ */ createForce(REGISTRY);

/** The options of the strategy `compact` (roadmap item k213). */
export interface CompactStrategyOptions {
  /** The id of the wrapped strategy of the registry. The option is necessary. */
  strategy?: string;
  /** The options of the wrapped strategy over its defaults */
  options?: unknown;
  /** The direction of the compaction. The default is `up`. */
  direction?: CompactDirection;
  /**
   * The order of the inner strategy, over its options. A search over orders (`restarts`, `ruin-recreate`, `anneal`,
   * `genetic`, `tabu`) sets it on its member. Without it, the inner strategy uses its own order.
   */
  sortOrder?: ItemOrder | undefined;
}

/**
 * The strategy `compact` of roadmap item k213: `compactWith` on the output of the strategy of the option `strategy`.
 * A member of a composite with the stage `compact` of `packSpace` packs with it. Its supports are the union of the
 * supports of the single strategies. It refuses pair gaps and an item with a parent.
 * The strategy throws a `RangeError` without the option `strategy`.
 */
export const compactStrategy: Strategy<CompactStrategyOptions> = {
  id: "compact",
  family: "compact",
  catalog: [],
  supports: SINGLE_SUPPORTS,
  defaults: { direction: "up", sortOrder: undefined },
  deterministic: true,
  pack(input: PackInput, options: CompactStrategyOptions, context: PackContext): PackOutput {
    if (options.strategy === undefined) throw new RangeError("The strategy compact needs the option strategy.");
    assertSupported(SINGLE_SUPPORTS, input);
    const inner = strategy(options.strategy);
    const order = options.sortOrder === undefined ? {} : { sortOrder: options.sortOrder };
    const merged: unknown = { ...(inner.defaults as object), ...(options.options as object | undefined), ...order };
    return compactWith(input, inner.pack(input, merged, context), options.direction ?? "up");
  },
};

/**
 * The composite strategies of the registry: each one packs an input with other strategies. They are not in `strategies`.
 * Since 0.2.7, the list has `portfolio` of roadmap item k20. Roadmap item k62 adds `aspect-fit`, and roadmap item k66 adds `select`.
 * Roadmap item k78 adds `restarts`, roadmap item k91 adds `bbox`, and roadmap item k79 adds `ruin-recreate`.
 * Roadmap item k80 adds `overlap-min`, and roadmap item k26 adds `anneal`, `genetic` and `tabu`.
 *
 * Roadmap item k124 adds `relax`, and roadmap item k125 adds `force`. Roadmap item k212 adds `walk`. Roadmap item k213 adds `compact`.
 */
export const composites: readonly Strategy[] = Object.freeze([portfolioStrategy, aspectFitStrategy, selectStrategy, restartsStrategy, bboxStrategy, ruinRecreateStrategy, overlapMinStrategy, annealStrategy, geneticStrategy, tabuStrategy, walkStrategy, relaxStrategy, forceStrategy, compactStrategy] as Strategy[]);

/** The kind of a strategy: `single` packs alone, `shape` packs one shape kind that is not `rect`, and `composite` packs with other strategies. */
export type StrategyKind = "single" | "shape" | "composite";

/** One strategy of `allStrategies`, as data. `strategy` gives the strategy of the `id`. */
export interface StrategyListing {
  readonly id: string;
  readonly family: string;
  readonly kind: StrategyKind;
  /** The cells that the strategy supports. */
  readonly supports: Supports;
  /** The value `true` tells that the result depends only on the input, the options and the seed. */
  readonly deterministic: boolean;
}

/** The lists of the registry, each with its kind. A new list goes here, so `allStrategies` and `strategy` read it. */
const LISTS: readonly (readonly [StrategyKind, readonly Strategy[]])[] = [
  ["single", strategies],
  ["shape", shapeStrategies],
  ["composite", composites],
];

/** Each strategy of `LISTS`, in one array. `strategy` is on the path of each `packWith` of a composite, so this array is built one time. */
const EACH_STRATEGY: readonly Strategy[] = LISTS.flatMap(([, list]) => list);

/**
 * Each strategy of the registry, with its kind and its supports (roadmap item k140). Use this list to find the strategies.
 * The lists `strategies`, `shapeStrategies` and `composites` stay for their own uses, and each one holds only one kind.
 */
export const allStrategies: readonly StrategyListing[] = Object.freeze(
  LISTS.flatMap(([kind, list]) => list.map(({ id, family, supports, deterministic }): StrategyListing => ({ id, family, kind, supports, deterministic }))),
);

/**
 * This function gives the strategy with an id, from each list of the registry.
 * It throws a `RangeError` for an id that the registry does not have.
 */
export function strategy(id: string): Strategy {
  const found = EACH_STRATEGY.find((s) => s.id === id);
  if (found === undefined) throw new RangeError(`The registry has no strategy "${id}".`);
  return found;
}

/**
 * This function packs an input with the strategy of an id. The options go over the defaults of the strategy. The
 * context gets `mulberry32` with the seed. The default seed is 0. The run gives a start frame and a callback of the
 * frames (roadmap item k220). The run is not part of the options, so the config id does not change.
 */
export function packWith(id: string, input: PackInput, options?: unknown, seed = 0, run?: PackRun): PackOutput {
  const s = strategy(id);
  const merged: unknown = { ...(s.defaults as object), ...(options as object | undefined) };
  if (run === undefined) return s.pack(input, merged, createContext(seed));
  return packRun(input, seed, run, (context) => s.pack(input, merged, context));
}
