import type { Strategy } from "@mark1russell7/packing";
import { cornerPointsStrategy, extremePointsStrategy, skylineScoreStrategy } from "@mark1russell7/packing/standalone/corner";

/** The strategies of this load: the standalone strategies of the corner family. */
export const packers: readonly Strategy[] = [cornerPointsStrategy, extremePointsStrategy, skylineScoreStrategy] as Strategy[];
