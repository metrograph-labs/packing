// The refinement of a finished layout (roadmap item k213). The passes of `relax`, `force` and `overlap-min` take a layout of any
// placement here. `docs/PACKER.md`, "The stage refine", tells the rules.

import type { PackInput, PackOutput } from "./contract.ts";
import { FORCE_SUPPORTS, forceOutput } from "./force.ts";
import { MECHANICS, mechanicOutput, type Mechanic } from "./mechanics.ts";
import { OVERLAP_MIN_SUPPORTS, overlapMinOutput } from "./overlap-min.ts";
import { RELAX_SUPPORTS, relaxOutput } from "./relax.ts";
import { assertSupported, type Supports } from "./strategy.ts";

/** The passes of the composite strategies with their default options */
export const COMPOSITE_REFINERS = ["relax", "relax-pull", "force", "overlap-min"] as const;

/**
 * The refinement passes. The first four are the passes of the composite strategies with their default options.
 *
 * - `relax`: the slack of each fixed side spreads evenly.
 * - `relax-pull`: each box moves toward the balance point of its links.
 * - `force`: forces move the boxes to a target gap.
 * - `overlap-min`: the strip gets shorter, with at most `REFINE_OVERLAP_MOVES` moves.
 * - `spring`, `repulsion`, `stress`, `prism`, `vpsc` and `force-scan`: the physical passes, one mechanism each (`MECHANICS`).
 */
export const REFINERS: readonly [...typeof COMPOSITE_REFINERS, ...typeof MECHANICS] = [...COMPOSITE_REFINERS, ...MECHANICS];

/** The id of a refinement pass. */
export type Refiner = (typeof REFINERS)[number];

/** The largest count of the moves of the refiner `overlap-min`. It is less than the default of the strategy, because the pass comes after another search. */
export const REFINE_OVERLAP_MOVES = 1024;

/** One pass: the inputs that it takes, and its function. */
interface Pass {
  readonly supports: Supports;
  readonly run: (input: PackInput, output: PackOutput, seed: number) => PackOutput;
}

/** This function gives a physical pass. It takes the inputs of `force`. */
const mechanicPass = (mechanic: Mechanic): Pass => ({ supports: FORCE_SUPPORTS, run: (input, output) => mechanicOutput(input, output, mechanic) });

const PASSES: Readonly<Record<Refiner, Pass>> = {
  relax: { supports: RELAX_SUPPORTS, run: (input, output) => relaxOutput(input, output, {}) },
  "relax-pull": { supports: RELAX_SUPPORTS, run: (input, output) => relaxOutput(input, output, { strength: 0, pull: 1 }) },
  force: { supports: FORCE_SUPPORTS, run: (input, output) => forceOutput(input, output, {}, {}) },
  "overlap-min": { supports: OVERLAP_MIN_SUPPORTS, run: (input, output, seed) => overlapMinOutput(input, output, { iterations: REFINE_OVERLAP_MOVES }, seed) },
  spring: mechanicPass("spring"),
  repulsion: mechanicPass("repulsion"),
  stress: mechanicPass("stress"),
  prism: mechanicPass("prism"),
  vpsc: mechanicPass("vpsc"),
  "force-scan": mechanicPass("force-scan"),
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
 * - A pass that fails gives the layout back. The last stage of `trace` tells it, for example with `relax.fallback` 1 or `mechanic.fallback` 1.
 * - The result has no more breaks of the hard rules than the layout.
 *
 * @throws RangeError for an unknown refiner, and `UnsupportedCell` for an input that the refiner does not take.
 */
export function refineWith(input: PackInput, output: PackOutput, refiner: Refiner, seed = 0): PackOutput {
  if (!REFINERS.includes(refiner)) throw new RangeError(`The refiner ${String(refiner)} is not one of ${REFINERS.join(", ")}.`);
  assertRefinable(input, refiner);
  return PASSES[refiner].run(input, output, seed);
}
