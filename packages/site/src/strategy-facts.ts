// The facts of the strategies that the home page and the compare page read before a run: the ids, the supports, the defaults, the
// values of each option and the named entries. Each strategy holds its packer, so a page that reads a strategy loads its code.
//
// The build puts the value of this module in the place of its code (`scripts/build-values.ts`), so no page loads a packer to read a fact.

import { BEST_FIT_SIDES, BOTTOM_LEFT_RULES, COMPACT_DIRECTIONS, composites, EVOLVED_SCORE_IDS, FLEX_ALIGN, FLEX_JUSTIFY, FRONT_CHAIN_ORDERS, GUILLOTINE_CHOICES, GUILLOTINE_SPLITS, JUSTIFIED_METHODS, LEGALIZE_ORDERS, MASONRY_METHOD_IDS, MAXRECTS_RULES, RESTART_PERTURBS, RUIN_KINDS, shapeStrategies, SHELF_FITS, sideAnchorsStrategy, SKYLINE_RULES, SORT_ORDERS, standaloneStrategies, strategies, strategy, TREEMAP_METHOD_IDS, WALK_ACCEPTS, WALK_MOVES, WALK_RESTARTS, type Strategy, type Supports } from "@mark1russell7/packing";
import { ENTRIES, isComposite, STANDALONE_IDS, type BenchEntry } from "@mark1russell7/packing/bench/entries";

/** The facts of one strategy */
export interface StrategyFact {
  id: string;
  supports: Supports;
  /** Each option of the defaults: its key and its value. An entry with no value is a default of `undefined`. */
  defaults: readonly (readonly [key: string, value?: unknown])[];
  /** The value `true` for a composite strategy */
  composite?: boolean;
  /** The value `true` for a strategy of one shape kind that is not a rectangle */
  shape?: boolean;
}

/** The facts of the strategies, of their options and of the named entries of the benchmark */
export interface StrategyFacts {
  /** Each strategy of the demo, in the order of its list */
  strategies: readonly StrategyFact[];
  /** Each named entry of the benchmark, in its order */
  entries: readonly BenchEntry[];
  /** The ids of the entries that a composite strategy can take as a member */
  members: readonly string[];
  /** The ids of the entries of the standalone strategies */
  standalone: readonly string[];
  /** The known values of each option with a string value, by the name of the option */
  sets: Readonly<Record<string, readonly string[]>>;
  /** The known values of an option of one strategy, when they are not the values of `sets`, by strategy id */
  strategySets: Readonly<Record<string, Readonly<Record<string, readonly string[]>>>>;
}

/** The known values of each option with a string value, by the name of the option */
const KNOWN_SETS: StrategyFacts["sets"] = {
  sortOrder: SORT_ORDERS,
  rule: MAXRECTS_RULES,
  score: EVOLVED_SCORE_IDS,
  fit: SHELF_FITS,
  perturb: RESTART_PERTURBS,
  ruin: RUIN_KINDS,
  choice: GUILLOTINE_CHOICES,
  split: GUILLOTINE_SPLITS,
  side: BEST_FIT_SIDES,
  accept: WALK_ACCEPTS,
  move: WALK_MOVES,
  restart: WALK_RESTARTS,
  direction: COMPACT_DIRECTIONS,
};

/** The known values of an option of one strategy, when they are not the values of `KNOWN_SETS`, by strategy id */
const STRATEGY_SETS: StrategyFacts["strategySets"] = {
  skyline: { rule: SKYLINE_RULES },
  "bottom-left": { rule: BOTTOM_LEFT_RULES },
  masonry: { method: MASONRY_METHOD_IDS },
  treemap: { method: TREEMAP_METHOD_IDS },
  "front-chain": { order: FRONT_CHAIN_ORDERS },
  legalize: { order: LEGALIZE_ORDERS },
  "flex-wrap": { justify: FLEX_JUSTIFY, align: FLEX_ALIGN },
  "flex-grow": { share: ["equal", "width"] },
  "justified-rows": { method: JUSTIFIED_METHODS },
};

/** This function gives the facts of one strategy. A default with no value stays as a key with no value, because JSON has no `undefined`. */
function factOf(s: Strategy, composite: boolean, shape: boolean): StrategyFact {
  const defaults = Object.entries(strategy(s.id).defaults as Record<string, unknown>).map(([key, value]): readonly [string, unknown?] => (value === undefined ? [key] : [key, value]));
  return { id: s.id, supports: s.supports, defaults, ...(composite ? { composite } : {}), ...(shape ? { shape } : {}) };
}

/** This function gives the facts of each strategy: the single strategies, the strategies of one shape kind, the standalone strategies, then the composite strategies. */
function strategyFacts(): StrategyFacts {
  return {
    strategies: [
      ...strategies.map((s) => factOf(s, false, false)),
      ...shapeStrategies.map((s) => factOf(s, false, true)),
      ...standaloneStrategies.map((s) => factOf(s, false, false)),
      ...[...composites, sideAnchorsStrategy].map((s) => factOf(s, true, false)),
    ],
    entries: ENTRIES,
    members: ENTRIES.filter((e) => !isComposite(e.id) && !STANDALONE_IDS.has(e.id)).map((e) => e.id),
    standalone: [...STANDALONE_IDS],
    sets: KNOWN_SETS,
    strategySets: STRATEGY_SETS,
  };
}

/** This constant is the facts of the strategies. */
export const STRATEGY_FACTS: StrategyFacts = strategyFacts();
