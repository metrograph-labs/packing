// The response of each entry of the record of the explorer to the dimensions of its input. Only the build and the tests load
// this file: `scripts/entry-responses.ts` gives its result to the page of the strategy cards, so the page does not load the record.

import type { ResponseRecord } from "@mark1russell7/rigor-statistics";
import { firstOrderIndex } from "@mark1russell7/packing/bench/coverage";
import { fitScaling } from "@mark1russell7/packing/bench/scaling";
import type { EntryResponse } from "../src/card-response.ts";

/** The measures of a card. `pack.gap` has no place here, because the record has it with its old definition. */
export const CARD_MEASURES: readonly string[] = ["pack.fill", "pack.overflow.excessArea", "ms"];

const mean = (values: readonly number[]): number => values.reduce((a, b) => a + b, 0) / values.length;
const digits = (v: number): number => Number(v.toPrecision(4));

/**
 * This function gives the response of each entry with a measured point. A time goes through the logarithm, so its index is about ratios
 * and its mean is the geometric mean.
 */
export function entryResponses(record: ResponseRecord): EntryResponse[] {
  const dimensions = record.dimensions.filter((d) => d.id !== "strategy");
  const byEntry = new Map<string, ResponseRecord["points"][number][]>();
  for (const p of record.points) {
    if (p.measures === undefined || CARD_MEASURES.some((m) => !Number.isFinite(p.measures![m]))) continue;
    const entry = String(p.values["strategy"]);
    byEntry.set(entry, [...(byEntry.get(entry) ?? []), p]);
  }
  return [...byEntry].map(([entry, points]) => {
    const fit = fitScaling(entry, points.map((p) => ({ arm: entry, n: Number(p.values["count"]), value: p.measures!["ms"]! })));
    return {
      entry,
      inputs: points.length,
      exponent: fit.exponent === null ? null : ([fit.exponent.estimate, fit.exponent.low, fit.exponent.high].map(digits) as [number, number, number]),
      growths: fit.reading.growths,
      curved: fit.reading.verdict === "curved",
      counts: [fit.nMin, fit.nMax],
      measures: CARD_MEASURES.map((measure) => {
        const time = measure === "ms";
        const kept = time ? points.filter((p) => p.measures![measure]! > 0) : points;
        const y = kept.map((p) => (time ? Math.log(p.measures![measure]!) : p.measures![measure]!));
        return {
          measure,
          dimensions: dimensions.map((d) => ({
            dimension: d.id,
            index: Number(firstOrderIndex(y, (i) => String(kept[i]!.values[d.id])).toFixed(4)),
            levels: ("levels" in d ? d.levels : []).flatMap((level) => {
              const at = y.filter((_, i) => kept[i]!.values[d.id] === level);
              return at.length === 0 ? [] : [[String(level), digits(time ? Math.exp(mean(at)) : mean(at))] as const];
            }),
          })),
        };
      }),
    };
  });
}
