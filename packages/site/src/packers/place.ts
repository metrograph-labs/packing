import type { Strategy } from "@mark1russell7/packing";
import { globalPlaceStrategy, legalizeStrategy } from "@mark1russell7/packing/standalone/place";

/** The strategies of this load: the standalone strategies of placement near a wanted place. */
export const packers: readonly Strategy[] = [globalPlaceStrategy, legalizeStrategy] as Strategy[];
