// The refinement of a finished layout (roadmap item k213). The passes of `relax`, `force` and `overlap-min` take a layout of any
// placement here. `docs/PACKER.md`, "The stage refine", tells the rules.

import type { PackInput, PackOutput } from "./contract.ts";
import { forceOutput, forceStrategy } from "./force.ts";
import { overlapMinOutput, overlapMinStrategy } from "./overlap-min.ts";
import { relaxOutput, relaxStrategy } from "./relax.ts";
import { assertSupported, type Supports } from "./strategy.ts";

/**
 * The refinement passes. Each one is the pass of a composite strategy with its default options.
 *
 * - `relax`: the slack of each fixed side spreads evenly.
 * - `relax-pull`: each box moves toward the balance point of its links.
 * - `force`: forces move the boxes to a target gap.
 * - `overlap-min`: the strip gets shorter, with at most `REFINE_OVERLAP_MOVES` moves.
 */
export const REFINERS = ["relax", "relax-pull", "force", "overlap-min"] as const;

/** The id of a refinement pass. */
export type Refiner = (typeof REFINERS)[number];

/** The largest count of the moves of the refiner `overlap-min`. It is less than the default of the strategy, because the pass comes after another search. */
export const REFINE_OVERLAP_MOVES = 1024;

/** One pass: the inputs that it takes, and its function. */
interface Pass {
  readonly supports: Supports;
  readonly run: (input: PackInput, output: PackOutput, seed: number) => PackOutput;
}

const PASSES: Readonly<Record<Refiner, Pass>> = {
  relax: { supports: relaxStrategy.supports, run: (input, output) => relaxOutput(input, output, {}) },
  "relax-pull": { supports: relaxStrategy.supports, run: (input, output) => relaxOutput(input, output, { strength: 0, pull: 1 }) },
  force: { supports: forceStrategy.supports, run: (input, output) => forceOutput(input, output, {}, {}) },
  "overlap-min": { supports: overlapMinStrategy.supports, run: (input, output, seed) => overlapMinOutput(input, output, { iterations: REFINE_OVERLAP_MOVES }, seed) },
};

/**
 * This function throws `UnsupportedCell` for an input that a refiner does not take, for example a container with a shape.
 * A caller uses it before it packs.
 */
export function assertRefinable(input: PackInput, refiner: Refiner): void {
  assertSupported(PASSES[refiner].supports, input);
}

/**
 * This function refines a layout of an input. The layout can come from each packer, or from the caller.
 *
 * - The function does not change an argument. The placed set does not change.
 * - A pass that fails gives the layout back. The last stage of `trace` tells it, for example with `relax.fallback` 1.
 * - The result has no more breaks of the hard rules than the layout.
 *
 * @throws RangeError for an unknown refiner, and `UnsupportedCell` for an input that the refiner does not take.
 */
export function refineWith(input: PackInput, output: PackOutput, refiner: Refiner, seed = 0): PackOutput {
  if (!REFINERS.includes(refiner)) throw new RangeError(`The refiner ${String(refiner)} is not one of ${REFINERS.join(", ")}.`);
  assertRefinable(input, refiner);
  return PASSES[refiner].run(input, output, seed);
}
