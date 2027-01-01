import type { Strategy } from "@mark1russell7/packing";
import { beamStrategy, binaryHeightStrategy, exactStripStrategy, fiveBlockStrategy, insertionStrategy, learnedOrderStrategy, sleatorStrategy, steinbergStrategy, widthReductionStrategy } from "@mark1russell7/packing/standalone/strip";

/** The strategies of this load: the standalone strategies of strip packing. */
export const packers: readonly Strategy[] = [beamStrategy, binaryHeightStrategy, exactStripStrategy, fiveBlockStrategy, insertionStrategy, learnedOrderStrategy, sleatorStrategy, steinbergStrategy, widthReductionStrategy] as Strategy[];
