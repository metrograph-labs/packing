import { bestFit, bottomLeft, type Strategy } from "@mark1russell7/packing";

/** The strategies of this load: `bottom-left` and `best-fit`. */
export const packers: readonly Strategy[] = [bottomLeft, bestFit] as Strategy[];
