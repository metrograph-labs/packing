import type { Strategy } from "@mark1russell7/packing";
import { flexGrowStrategy, flexWrapStrategy, gridTemplateStrategy, justifiedRowsStrategy, masonryStrategy, treemapShelfStrategy, treemapStrategy, treemapVoronoiStrategy, wordSpiralStrategy } from "@mark1russell7/packing/standalone/web";

/** The strategies of this load: the standalone strategies of the layouts of web pages. */
export const packers: readonly Strategy[] = [flexGrowStrategy, flexWrapStrategy, gridTemplateStrategy, justifiedRowsStrategy, masonryStrategy, treemapShelfStrategy, treemapStrategy, treemapVoronoiStrategy, wordSpiralStrategy] as Strategy[];
