// The packer `maxrects` with a score that a search found (docs/PACKER.md, "The evolved scores").
// The strategy `maxrects-evolved` of `src/standalone-strategies.ts` wraps the function. No default uses it.

import type { PackInput, PackOutput } from "./contract.ts";
import { evolvedProgramScore, evolvedTreeScore } from "./evolved-score.ts";
import { LAYOUT_DEFAULTS, layoutStrategy, type MaxRectsStrategyOptions } from "./layout-strategy.ts";
import { packMaxRects, type MaxRectsScore } from "./maxrects.ts";
import { createContext, type PackContext, type Strategy } from "./strategy.ts";

/** The ids of the scores of `packMaxRectsEvolved`: `program` is `evolvedProgramScore`, and `tree` is `evolvedTreeScore`. */
export const EVOLVED_SCORE_IDS = ["program", "tree"] as const;

/** The id of a score of `packMaxRectsEvolved`. */
export type EvolvedScoreId = (typeof EVOLVED_SCORE_IDS)[number];

/** The options of `packMaxRectsEvolved`. */
export interface MaxRectsEvolvedOptions {
  /** The score that chooses each place. The default is `program`. */
  readonly score?: EvolvedScoreId;
}

/** This function gives the strategy `maxrects` with a score in the place of its rule. The rule `bl` only sets the counts of the trace. */
const scored = (score: MaxRectsScore): Strategy<MaxRectsStrategyOptions> =>
  layoutStrategy("maxrects", "maxrects", [], { obstacleMove: ["fixed"], order: ["free", "soft"], rotation: ["none", "quarter"] }, { ...LAYOUT_DEFAULTS, rule: "bl", rotate: false }, (rects, outer, options) => {
    packMaxRects(rects, outer, { ...options, score });
  });

/** The packer of each score. */
const PACKERS: Readonly<Record<EvolvedScoreId, Strategy<MaxRectsStrategyOptions>>> = { program: /* @__PURE__ */ scored(evolvedProgramScore), tree: /* @__PURE__ */ scored(evolvedTreeScore) };

/**
 * This function packs a strip with `maxrects` and an evolved score. The boxes come in the order of their heights, and they do not turn.
 * The scores come from strips of a fixed width, so the function throws a `RangeError` for another container size.
 */
export function packMaxRectsEvolved(input: PackInput, options: MaxRectsEvolvedOptions = {}, context: PackContext = createContext(0)): PackOutput {
  if (input.container.fixed !== "width") throw new RangeError("packMaxRectsEvolved needs a strip of a fixed width.");
  const packer = PACKERS[options.score ?? "program"];
  if (packer === undefined) throw new RangeError(`packMaxRectsEvolved does not know the score ${options.score}.`);
  return packer.pack(input, packer.defaults, context);
}
