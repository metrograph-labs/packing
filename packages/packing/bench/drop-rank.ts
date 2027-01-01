// The wrapper `drop-rank` of the bench. `docs/BENCH.md` ("The ranks by composition") tells it.
// A strategy with no cell for a soft order refuses each input with ranks. The wrapper gives it such an input without the ranks.
// The wrapper is not in the registry, the picker or the sites, because it does not make an output that follows the order.

import { packWith, strategy, type Item, type PackContext, type PackInput, type PackOutput, type Strategy, type Supports } from "../src/index.ts";
import { byRank } from "../src/frame.ts";
import { BOTTOM_LEFT_VARIANTS, type BenchEntry } from "./entries.ts";

/** The id of the wrapper, and of the stage that it adds to the trace. */
export const DROP_RANK = "drop-rank";

/** The options of `drop-rank`: the wrapped strategy and its options. */
export interface DropRankOptions {
  readonly strategy?: string;
  readonly options?: Readonly<Record<string, unknown>>;
}

/** The strategy that `drop-rank` wraps when no option names one. */
const DEFAULT_INNER = "best-fit";

/** This function gives an input with its items in the order of the ranks, and with no rank. Thus a rank only breaks a tie of the wrapped strategy. */
export function withoutRanks(input: PackInput): PackInput {
  const bare = ({ rank: _rank, ...item }: Item): Item => item;
  return { ...input, items: byRank(input.items).map(bare) };
}

/** This function gives the supports of a strategy with the cell `soft` of the dimension `order`. */
function withSoft(supports: Supports): Supports {
  return supports.order.includes("soft") ? supports : { ...supports, order: [...supports.order, "soft"] };
}

/**
 * The wrapper packs an input with ranks as `withoutRanks` gives it. The measure `pack.order.inversions` of the record reads the ranks of
 * the input, so the record shows the cost. The trace measure `move.dropRank` is the count of the items that lost a rank.
 *
 * @throws RangeError for an input with links, because a link names an item by its index.
 */
export const dropRank: Strategy<DropRankOptions> = {
  id: DROP_RANK,
  family: DROP_RANK,
  catalog: [],
  supports: withSoft(strategy(DEFAULT_INNER).supports),
  defaults: { strategy: DEFAULT_INNER },
  deterministic: true,
  pack(input: PackInput, { strategy: inner = DEFAULT_INNER, options }: DropRankOptions, context: PackContext): PackOutput {
    if (input.links !== undefined) throw new RangeError("drop-rank does not take links, because it changes the order of the items.");
    const ranked = input.items.filter((item) => item.rank !== undefined).length;
    const output = packWith(inner, ranked === 0 ? input : withoutRanks(input), options, context.seed);
    return { ...output, trace: [...(output.trace ?? []), { id: DROP_RANK, measures: { "move.dropRank": ranked } }] };
  },
};

/** The entries of the bench that refuse only the ranks of an input. */
const REFUSE_RANKS: readonly BenchEntry[] = [{ id: "best-fit", strategy: "best-fit", options: {} }, ...BOTTOM_LEFT_VARIANTS.filter((e) => e.strategy === "best-fit")];

/** One entry `drop-rank-<entry>` for each entry that refuses only the ranks. The name shows the wrapper. The word `rank-forms` of `--strategies` names them. */
export const DROP_RANK_ENTRIES: readonly BenchEntry[] = Object.freeze(
  REFUSE_RANKS.map((e) => ({ id: `${DROP_RANK}-${e.id}`, strategy: DROP_RANK, options: { strategy: e.strategy, options: e.options }, base: e.id })),
);
