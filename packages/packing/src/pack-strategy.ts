// One strategy object packs one input (k187). `packWith` takes an id, so it reaches each strategy. These functions take the
// strategy itself, so an app loads only the strategies that it imports.

import type { PackInput, PackOutput } from "./contract.ts";
import { withOverflowReasons } from "./overflow-reasons.ts";
import { createContext, type Strategy } from "./strategy.ts";

/** This function runs a strategy object on an input, with its options over the defaults of the strategy. The output has no reasons of its overflow. */
export function runStrategy<O>(strategy: Strategy<O>, input: PackInput, options: Partial<O> | undefined, seed: number): PackOutput {
  return strategy.pack(input, { ...strategy.defaults, ...options }, createContext(seed));
}

/**
 * This function packs an input with a strategy object. It gives the same output as `packWith` with the id of the strategy.
 * The options go over the defaults of the strategy. The context gets `mulberry32` with the seed. The default seed is 0.
 * An output with an overflow has the reason of each item in `overflowReasons`.
 */
export function packStrategy<O>(strategy: Strategy<O>, input: PackInput, options?: Partial<O>, seed = 0): PackOutput {
  return withOverflowReasons(input, runStrategy(strategy, input, options, seed));
}
