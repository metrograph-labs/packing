import type { Strategy } from "@mark1russell7/packing";
import { frontChainStrategy, nearRectsStrategy, polygonBlfStrategy, polygonGlsStrategy, rasterNofitStrategy } from "@mark1russell7/packing/standalone/nest";

/** The strategies of this load: the standalone strategies of nesting of shapes. */
export const packers: readonly Strategy[] = [frontChainStrategy, nearRectsStrategy, polygonBlfStrategy, polygonGlsStrategy, rasterNofitStrategy] as Strategy[];
