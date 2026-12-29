// The standalone strategies that start from given places or links.

import type { PackInput, PackOutput } from "../contract.ts";
import { GLOBAL_PLACE_DEPTH, GLOBAL_PLACE_ROUNDS, GLOBAL_PLACE_WINDOW, type GlobalPlaceOptions, globalPlaceRefusal, packGlobalPlace } from "../global-place.ts";
import { legalizeNear, type LegalizeNearOptions } from "../legalize-near.ts";
import { assertSupported, type PackContext, refusal, type Strategy } from "../strategy.ts";
import { cells, refusing, STRIP_SUPPORTS } from "./shared.ts";

/** The strategy `global-place`: `packGlobalPlace` for a strip with many linked boxes. The context gives the seed. It has no limit of the count, because its time grows almost in a line. */
export const globalPlaceStrategy: Strategy<GlobalPlaceOptions> = {
  id: "global-place",
  family: "global-place",
  catalog: ["place-electrostatic"],
  supports: STRIP_SUPPORTS,
  defaults: { rounds: GLOBAL_PLACE_ROUNDS, window: GLOBAL_PLACE_WINDOW, depth: GLOBAL_PLACE_DEPTH },
  deterministic: true,
  pack(input: PackInput, options: GlobalPlaceOptions, context: PackContext): PackOutput {
    assertSupported(globalPlaceStrategy.supports, input);
    const reason = globalPlaceRefusal(input);
    if (reason !== null) throw refusal(reason);
    return refusing(() => packGlobalPlace(input, { seed: context.seed, ...options }).output);
  },
};

/**
 * The strategy `legalize`: `legalizeNear` of roadmap item k82. It is a strategy for a change of a layout: each box goes to the free place
 * nearest to its place in `context.previous`. Without that place, the target is the `x` and the `y` of the item.
 */
export const legalizeStrategy: Strategy<LegalizeNearOptions> = {
  id: "legalize",
  family: "legalize",
  catalog: ["legalize-greedy"],
  supports: /* @__PURE__ */ cells({ containerSize: ["fixed", "freeHeight", "freeWidth"], obstacleMove: ["fixed"], mode: ["offline", "incremental"] }),
  defaults: { order: "x" },
  deterministic: true,
  pack(input: PackInput, options: LegalizeNearOptions, context: PackContext): PackOutput {
    assertSupported(legalizeStrategy.supports, input);
    return refusing(() => legalizeNear(input, context.previous, options));
  },
};
