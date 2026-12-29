import type { Strategy } from "@mark1russell7/packing";
import { maxRectsEvolvedStrategy, rankMaxRectsStrategy } from "@mark1russell7/packing/standalone/maxrects";

/** The strategies of this load: the standalone strategies of the variants of max-rects. */
export const packers: readonly Strategy[] = [maxRectsEvolvedStrategy, rankMaxRectsStrategy] as Strategy[];
