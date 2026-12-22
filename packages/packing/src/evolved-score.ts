// The place scores of `packMaxRects` that a search found (docs/BENCH.md, "The evolved place score"). Each score is plain code: no search and no model starts at run time.
// `bench/gp-score.ts` found `evolvedTreeScore`.

import type { MaxRectsScore } from "./maxrects.ts";

/**
 * This score comes from genetic programming (Burke 2010). It compares the free width that stays next to the box, but only up to one sixth of the width of the box.
 * Above that width, all places have the same score, and `packMaxRects` takes the place with the lowest bottom edge.
 */
export const evolvedTreeScore: MaxRectsScore = (bw, _bh, lw, _lh, _x, _y, _top, width) => Math.min(bw / width, 6 * (lw / width));
