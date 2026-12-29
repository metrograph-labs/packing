// The whole list of the strategies (roadmap item k141): the registry, then the standalone strategies.
// The registry stays the list that `pack` and the composites reach, so an import of `pack` does not pay for a standalone strategy.

import { allStrategies as registered, createAspectFit, strategy as registeredStrategy, type StrategyKind, type StrategyListing } from "./registry.ts";
import { createAnneal, createGenetic, createTabu, createWalk } from "./order-search.ts";
import type { Registry } from "./registry-access.ts";
import { sideAnchorsStrategy, standaloneStrategies } from "./standalone-strategies.ts";
import type { Strategy } from "./strategy.ts";
import type { LayoutFrame } from "@mark1russell7/layout-contract";
import type { PackInput, PackOutput } from "./contract.ts";
import { withOverflowReasons } from "./overflow-reasons.ts";
import { framesOfRun, packRun, type PackRun } from "./pack-run.ts";
import { packStrategy } from "./pack-strategy.ts";

/** The standalone strategies, each with its kind. */
const STANDALONE_LISTS: readonly (readonly [StrategyKind, readonly Strategy[]])[] = [
  ["single", standaloneStrategies],
  ["composite", [sideAnchorsStrategy]],
];

/** This function builds `allStrategies`. The call has the pure mark, so a bundle of `pack` drops the standalone strategies. */
function listing(): readonly StrategyListing[] {
  const standalone = STANDALONE_LISTS.flatMap(([kind, list]) => list.map(({ id, family, supports, deterministic }): StrategyListing => ({ id, family, kind, supports, deterministic })));
  return Object.freeze([...registered, ...standalone]);
}

/**
 * Each strategy of the package, with its kind and its supports (roadmap item k140). Use this list to find the strategies.
 * The lists `strategies`, `shapeStrategies` and `composites` stay for their own uses, and each one holds only one kind.
 */
export const allStrategies: readonly StrategyListing[] = /* @__PURE__ */ listing();

/** The strategy `aspect-fit` around a strategy of the registry or a standalone strategy. */
const wideAspectFit: Strategy = /* @__PURE__ */ createAspectFit((id) => strategy(id)) as Strategy;

/**
 * The standalone strategies that place the items in the order of the input (roadmap item k212). A search over orders takes them as its member.
 *
 * - The other standalone strategies sort the items themselves, so a new order changes only their ties.
 * - `global-place` is not in the list. It reads `links`, and a link names its items by their indexes in the input.
 */
export const INPUT_ORDER_STRATEGIES: readonly string[] = Object.freeze(["shelf-breaks", "shelf-online", "masonry", "treemap"]);

/** The registry of the searches over orders. It also finds the strategies of `INPUT_ORDER_STRATEGIES`. */
const WIDE: Registry = { strategy, packWith, inputOrder: INPUT_ORDER_STRATEGIES };

/** The searches over orders around a strategy of the registry or a strategy of `INPUT_ORDER_STRATEGIES`. */
const wideSearches: readonly Strategy[] = /* @__PURE__ */ Object.freeze([/* @__PURE__ */ createAnneal(WIDE), /* @__PURE__ */ createGenetic(WIDE), /* @__PURE__ */ createTabu(WIDE), /* @__PURE__ */ createWalk(WIDE)] as Strategy[]);

/**
 * This function gives the strategy with an id, from the registry or the standalone strategies.
 * It throws a `RangeError` for an id that neither has. A composite finds only a member of the registry, but `aspect-fit` also
 * finds a standalone strategy. Thus `aspect-fit` gives a strategy that packs only a strip each free size.
 *
 * The strategies `anneal`, `genetic`, `tabu` and `walk` also find the strategies of `INPUT_ORDER_STRATEGIES` as members.
 */
export function strategy(id: string): Strategy {
  if (id === "aspect-fit") return wideAspectFit;
  return wideSearches.find((s) => s.id === id) ?? STANDALONE_LISTS.flatMap(([, list]) => list).find((s) => s.id === id) ?? registeredStrategy(id);
}

/**
 * This function packs an input with the strategy of an id. The options go over the defaults of the strategy. The
 * context gets `mulberry32` with the seed. The default seed is 0. The run gives a start frame and a callback of the
 * frames (roadmap item k220). The run is not part of the options, so the config id does not change.
 * An output with an overflow has the reason of each item in `overflowReasons`.
 */
export function packWith(id: string, input: PackInput, options?: unknown, seed = 0, run?: PackRun): PackOutput {
  const s = strategy(id);
  if (run === undefined) return packStrategy(s, input, options as object | undefined, seed);
  const merged: unknown = { ...(s.defaults as object), ...(options as object | undefined) };
  return withOverflowReasons(input, packRun(input, seed, run, (context) => s.pack(input, merged, context)));
}

/** This function packs an input with the strategy of an id, as `packWith` does, and gives the output and each frame of the run. */
export function packFrames(id: string, input: PackInput, options?: unknown, seed = 0, run: Omit<PackRun, "onFrame"> = {}): {
  /** The output of the strategy. */
  output: PackOutput;
  /** Each frame of the run, in its order. */
  frames: LayoutFrame[];
} {
  const s = strategy(id);
  const merged: unknown = { ...(s.defaults as object), ...(options as object | undefined) };
  const { output, frames } = framesOfRun(input, seed, run, (context) => s.pack(input, merged, context));
  return { output: withOverflowReasons(input, output), frames };
}
