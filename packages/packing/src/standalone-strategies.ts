// The strategies of roadmap item k141. Each strategy wraps one standalone function, so `packWith`, the bench and the sites reach it.
// The functions keep their own API. These strategies are not in the registry, `pack` or `SELECT_TABLE`. `strategy-list.ts` lists them, and `packSpace` has their points (roadmap item k142).
//
// The strategies are in `src/standalone/`, one module for each family. A bundler keeps a module whole, so a page can load one family with no other.

import { raggedBreaksStrategy, reverseFitStrategy, rowsStackStrategy, shelfBreaksStrategy, shelfFloorCeilingStrategy, shelfHarmonicStrategy, shelfKnapsackStrategy, shelfLookaheadStrategy, shelfOnlineStrategy, shelfSplitFitStrategy } from "./standalone/shelf.ts";
import { cornerPointsStrategy, extremePointsStrategy, skylineScoreStrategy } from "./standalone/corner.ts";
import { maxRectsEvolvedStrategy, rankMaxRectsStrategy } from "./standalone/maxrects.ts";
import { beamStrategy, binaryHeightStrategy, exactStripStrategy, fiveBlockStrategy, insertionStrategy, learnedOrderStrategy, sleatorStrategy, steinbergStrategy, widthReductionStrategy } from "./standalone/strip.ts";
import { frontChainStrategy, nearRectsStrategy, polygonBlfStrategy, polygonGlsStrategy, rasterNofitStrategy } from "./standalone/nest.ts";
import { flexGrowStrategy, flexWrapStrategy, gridTemplateStrategy, justifiedRowsStrategy, masonryStrategy, treemapShelfStrategy, treemapStrategy, treemapVoronoiStrategy, wordSpiralStrategy } from "./standalone/web.ts";
import { globalPlaceStrategy, legalizeStrategy } from "./standalone/place.ts";
import { phiNlpStrategy } from "./standalone/member.ts";
import type { Strategy } from "./strategy.ts";

export { STANDALONE_MAX_ITEMS } from "./standalone/shared.ts";
export { raggedBreaksStrategy, reverseFitStrategy, rowsStackStrategy, shelfBreaksStrategy, shelfFloorCeilingStrategy, shelfHarmonicStrategy, shelfKnapsackStrategy, shelfLookaheadStrategy, shelfOnlineStrategy, shelfSplitFitStrategy } from "./standalone/shelf.ts";
export { cornerPointsStrategy, extremePointsStrategy, skylineScoreStrategy } from "./standalone/corner.ts";
export { maxRectsEvolvedStrategy, rankMaxRectsStrategy } from "./standalone/maxrects.ts";
export { beamStrategy, BINARY_HEIGHT_TRIALS, binaryHeightStrategy, EXACT_STRATEGY_NODE_LIMIT, exactStripStrategy, fiveBlockStrategy, insertionStrategy, learnedOrderStrategy, sleatorStrategy, steinbergStrategy, widthReductionStrategy } from "./standalone/strip.ts";
export { frontChainStrategy, nearRectsStrategy, POLYGON_BLF_TRIALS, POLYGON_GLS_PASSES, polygonBlfStrategy, polygonGlsStrategy, rasterNofitStrategy } from "./standalone/nest.ts";
export { flexGrowStrategy, type FlexGrowStrategyOptions, flexWrapStrategy, GRID_TEMPLATE_PAGE, gridTemplateStrategy, type GridTemplateStrategyOptions, justifiedRowsStrategy, type JustifiedRowsStrategyOptions, MASONRY_METHOD_IDS, type MasonryMethod, masonryStrategy, type MasonryStrategyOptions, TREEMAP_METHOD_IDS, TREEMAP_PIVOT_IDS, type TreemapMethod, type TreemapPivot, treemapShelfStrategy, treemapStrategy, type TreemapStrategyOptions, treemapVoronoiStrategy, type TreemapVoronoiStrategyOptions, wordSpiralStrategy } from "./standalone/web.ts";
export { globalPlaceStrategy, legalizeStrategy } from "./standalone/place.ts";
export { phiNlpStrategy, sideAnchorsStrategy, type SideAnchorStrategyOptions } from "./standalone/member.ts";

/**
 * The single strategies that a bench entry reaches by id. Each corpus run skips the cells that a strategy does not support.
 */
export const standaloneStrategies: readonly Strategy[] = /* @__PURE__ */ Object.freeze([sleatorStrategy, shelfBreaksStrategy, shelfOnlineStrategy, shelfSplitFitStrategy, shelfFloorCeilingStrategy, shelfKnapsackStrategy, cornerPointsStrategy, extremePointsStrategy, skylineScoreStrategy, fiveBlockStrategy, widthReductionStrategy, globalPlaceStrategy, maxRectsEvolvedStrategy, beamStrategy, exactStripStrategy, binaryHeightStrategy, learnedOrderStrategy, nearRectsStrategy, phiNlpStrategy, rasterNofitStrategy, masonryStrategy, treemapStrategy, flexWrapStrategy, flexGrowStrategy, justifiedRowsStrategy, raggedBreaksStrategy, rowsStackStrategy, shelfHarmonicStrategy, shelfLookaheadStrategy, rankMaxRectsStrategy, reverseFitStrategy, steinbergStrategy, insertionStrategy, gridTemplateStrategy, treemapShelfStrategy, treemapVoronoiStrategy, wordSpiralStrategy, polygonBlfStrategy, polygonGlsStrategy, frontChainStrategy, legalizeStrategy] as Strategy[]);
