import { median } from "@mark1russell7/rigor-statistics";

/**
 * This function gives the median of some values: `median` of `@mark1russell7/rigor-statistics`. No value gives 0, because
 * a report with no input keeps 0. The home refuses an empty list.
 */
export function medianOrZero(values: ArrayLike<number>): number {
  return values.length === 0 ? 0 : median(Array.from(values));
}
