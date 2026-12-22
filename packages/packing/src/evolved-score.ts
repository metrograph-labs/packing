// The place scores of `packMaxRects` that a search found (docs/PACKER.md, "The evolved scores"). Each score is plain code: no search and no model starts at run time.
// `bench/gp-score.ts` found `evolvedTreeScore`, and `bench/llm-score.ts` found `evolvedProgramScore`.

import type { MaxRectsScore } from "./maxrects.ts";

/**
 * This score comes from genetic programming (Burke 2010). It compares the free width that stays next to the box, but only up to one sixth of the width of the box.
 * Above that width, all places have the same score, and `packMaxRects` takes the place with the lowest bottom edge.
 */
export const evolvedTreeScore: MaxRectsScore = (bw, _bh, lw, _lh, _x, _y, _top, width) => Math.min(bw / width, 6 * (lw / width));

/**
 * This score comes from a loop where a language model writes the programs (Romera-Paredes 2024). A lost gap is a free width below 0.7 times the width of the box.
 *
 * 1. A place that keeps the height of the layout is better than each other place. Of these places, the one with the smallest free width is the best.
 * 2. Of the places that make the layout higher, the highest place in the strip is the best. A lost gap adds a cost: half its area, divided by the width of the box.
 */
export const evolvedProgramScore: MaxRectsScore = (bw, bh, lw, _lh, _x, y, top, width) => {
  const w = bw / width;
  const h = bh / width;
  const free = lw / width;
  const at = y / width;
  const gap = free < 0.7 * w ? free / w : 0;
  return Math.max(at + h - top / width, 0) < 0.0001 ? free + 0.1 * gap : 2 + at + gap * h * 0.5;
};
