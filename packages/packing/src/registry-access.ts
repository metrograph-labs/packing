// The access of a composite strategy to the registry. `registry.ts` gives itself to the function of each composite, so
// no composite imports the registry. Thus the modules have no import cycle, and a bundler drops each unused strategy.

import type { PackInput, PackOutput } from "./contract.ts";
import type { PackRun } from "./pack-run.ts";
import type { Strategy } from "./strategy.ts";

/** The two functions of the registry that a composite strategy uses to pack with its members. */
export interface Registry {
  /** The function gives the strategy with an id. It throws a `RangeError` for an unknown id. */
  readonly strategy: (id: string) => Strategy;
  /** The function packs an input with the strategy of an id. The options go over the defaults of the strategy. */
  readonly packWith: (id: string, input: PackInput, options?: unknown, seed?: number, run?: PackRun) => PackOutput;
  /** The strategies without the option `sortOrder` that a search over orders takes: they place the items in the order of the input. */
  readonly inputOrder?: readonly string[];
}
