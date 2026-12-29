// The standalone strategies on maximal free rectangles.

import type { PackInput, PackOutput } from "../contract.ts";
import { type MaxRectsEvolvedOptions, packMaxRectsEvolved } from "../maxrects-evolved.ts";
import { rankMaxRects, type RankMaxRectsOptions, rankMaxRectsRefusal } from "../rank-maxrects.ts";
import { assertSupported, type PackContext, type Strategy } from "../strategy.ts";
import { PLAIN_SUPPORTS, refusing, STRIP_SUPPORTS, wrapped } from "./shared.ts";

/** The strategy `maxrects-evolved`: `packMaxRectsEvolved` for a strip. Each score is plain code, and no model starts at run time. */
export const maxRectsEvolvedStrategy: Strategy<MaxRectsEvolvedOptions> = {
  id: "maxrects-evolved",
  family: "maxrects",
  catalog: ["hh-gp-score", "llm-evolve-priority"],
  supports: STRIP_SUPPORTS,
  defaults: { score: "program" },
  deterministic: true,
  pack(input: PackInput, options: MaxRectsEvolvedOptions, context: PackContext): PackOutput {
    assertSupported(maxRectsEvolvedStrategy.supports, input);
    return refusing(() => packMaxRectsEvolved(input, options, context));
  },
};

/** The strategy `rank-maxrects`: `rankMaxRects` of roadmap item k31. The reading order is a part of the score of a place. */
export const rankMaxRectsStrategy: Strategy<RankMaxRectsOptions> = /* @__PURE__ */ wrapped<RankMaxRectsOptions>(
  { id: "rank-maxrects", family: "maxrects", catalog: [], supports: PLAIN_SUPPORTS, defaults: {} },
  rankMaxRectsRefusal,
  (input, options) => rankMaxRects(input, options).output,
);
