// `packPortfolio` of roadmap item k20, part 1, with the strategies of the registry. `portfolio.ts` holds the portfolio.

import type { Portfolio } from "@mark1russell7/layout-contract";
import type { PackInput, PackOutput } from "./contract.ts";
import { portfolioOf, type PackPortfolioOptions, type PortfolioEntry } from "./portfolio.ts";
import { packWith, strategy } from "./registry.ts";

/**
 * This function makes an opt-in portfolio of strategies of the registry with `portfolio` of the contract.
 * Its `pick(input)` packs the input with each member and gives the output of the winner, its id and the trace.
 *
 * - A member is a strategy id, or a `PortfolioEntry` with options. The members run in the given order.
 * - `members` is a list, or a function of the input that gives the list. The strategy `portfolio` uses the function form.
 * - The key is the hard breaks, then `pack.overflow.excessArea`, then `pack.fill`. `PORTFOLIO_LEVELS` gives the specs.
 *   The option `key` gives other measures after the hard breaks.
 * - The key reads the measures after `roundMeasures`, as a record keeps them. A replay of the records gives the same pick.
 * - The hash of the key is `outputHash`. `selectBest` of the contract picks the winner.
 * - The output of the winner gets the trace stage `portfolio` with `move.pick` of `pickMoves`.
 * - `pick` hashes the output of each member. `run` does not hash. It compares the base and the winner with `samePlacements` (k130).
 *   Thus `run` gives the output of `pick` at a lower cost.
 * - With `budgetWork`, the stage also has `work.spent`, `work.budget` and `work.stopped`. A member that the work limit cuts has the status `cut`.
 * - The function throws a `RangeError` for a `budgetWork` that is not a whole number of 0 or more.
 * - The function throws a `RangeError` for an unknown strategy, an empty list, two members with the same id and an unknown measure of `key`.
 *   With the function form, `pick` throws this error for the list of an input.
 */
export function packPortfolio(
  members: readonly (string | PortfolioEntry)[] | ((input: PackInput) => readonly (string | PortfolioEntry)[]),
  options: PackPortfolioOptions = {},
): Portfolio<PackInput, PackOutput> {
  return portfolioOf({ strategy, packWith }, members, options);
}
