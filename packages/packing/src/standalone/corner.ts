// The standalone strategies that place a box in a corner or on the skyline.

import { cornerPoints, extremePoints, skylineScore } from "../corner-places.ts";
import type { Strategy } from "../strategy.ts";
import { levelStrategy } from "./levels.ts";

/** The strategy `corner-points`: `cornerPoints` of roadmap item k211. Each box goes to the lowest inner corner of the staircase of the placed boxes. */
export const cornerPointsStrategy: Strategy<Record<string, never>> = /* @__PURE__ */ levelStrategy("corner-points", cornerPoints, "corner", ["corner-points"]);

/** The strategy `extreme-points`: `extremePoints` of roadmap item k211. Each box goes to the lowest projected corner where it fits. */
export const extremePointsStrategy: Strategy<Record<string, never>> = /* @__PURE__ */ levelStrategy("extreme-points", extremePoints, "corner", ["extreme-points"]);

/** The strategy `skyline-score`: `skylineScore` of roadmap item k211. The lowest segment of the skyline takes the box that fits it best. */
export const skylineScoreStrategy: Strategy<Record<string, never>> = /* @__PURE__ */ levelStrategy("skyline-score", skylineScore, "skyline", ["skyline-score"]);
