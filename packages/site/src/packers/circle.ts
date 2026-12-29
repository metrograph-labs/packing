import { circleQuasiPhysical, circleThreshold, holeDegree, type Strategy } from "@mark1russell7/packing";

/** The strategies of this load: the packers of circles. */
export const packers: readonly Strategy[] = [holeDegree, circleQuasiPhysical, circleThreshold] as Strategy[];
