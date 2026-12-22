// The rule of the ids of an output. Each reader of an output gets its placements here, so each one uses the same box for an id.

import type { PackOutput, Placement } from "./contract.ts";

/** The placements of an output by id, and the ids that break the rule. */
export interface OutputIds {
  /** The first placement of each id that is an item. */
  readonly placements: ReadonlyMap<string, Placement>;
  /** Each id that breaks the rule, one time, in the order of the output. */
  readonly breaks: readonly string[];
}

/**
 * This function reads the ids of an output by one rule. Each id of `placements` and of `overflow` is an item, and an
 * item is in these two lists one time at most.
 *
 * - The first placement of an id wins. A later placement of that id breaks the rule, and no reader uses it.
 * - A placement of an id that is not an item breaks the rule, and `placements` of the result does not have it.
 * - An item with a placement that is also in `overflow` breaks the rule, and it keeps its placement.
 *
 * An item that is in neither list is not a break here. The rule `complete` of `checkHard` counts it.
 */
export function outputIds(items: Iterable<string>, output: Pick<PackOutput, "placements" | "overflow">): OutputIds {
  const known = new Set(items);
  const placements = new Map<string, Placement>();
  const breaks = new Set<string>();
  for (const p of output.placements) {
    if (!known.has(p.id) || placements.has(p.id)) breaks.add(p.id);
    else placements.set(p.id, p);
  }
  const out = new Set<string>();
  for (const id of output.overflow) {
    if (!known.has(id) || placements.has(id) || out.has(id)) breaks.add(id);
    out.add(id);
  }
  return { placements, breaks: [...breaks] };
}
