import type { Strategy } from "@mark1russell7/packing";
import { raggedBreaksStrategy, reverseFitStrategy, rowsStackStrategy, shelfBreaksStrategy, shelfFloorCeilingStrategy, shelfHarmonicStrategy, shelfKnapsackStrategy, shelfLookaheadStrategy, shelfOnlineStrategy, shelfSplitFitStrategy } from "@mark1russell7/packing/standalone/shelf";

/** The strategies of this load: the standalone strategies of the shelf family. */
export const packers: readonly Strategy[] = [raggedBreaksStrategy, reverseFitStrategy, rowsStackStrategy, shelfBreaksStrategy, shelfFloorCeilingStrategy, shelfHarmonicStrategy, shelfKnapsackStrategy, shelfLookaheadStrategy, shelfOnlineStrategy, shelfSplitFitStrategy] as Strategy[];
