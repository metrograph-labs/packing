// The rank of the strategies of a response record under one objective (roadmap item k216). Only the build loads this file
// (`scripts/explorer-record.ts`), so the page gets the list of the ids and not the objective code of layout-contract.

import { measureEntry, type MeasureEntry, type Objective, OBJECTIVE_SCHEMA, rankByObjective } from "@mark1russell7/layout-contract";
import { strategyMeans, type StrategyMeans, type ViewData } from "./views-model.ts";

/** The objective of the rank: the least excess area, then the most fill, then the least time. A step of 5 % of the range is a tie. */
export const RECORD_OBJECTIVE: Objective = {
  schema: OBJECTIVE_SCHEMA,
  id: "record",
  tiers: [
    { terms: [{ measure: "pack.overflow.excessArea" }], tolerance: 0.05 },
    { terms: [{ measure: "pack.fill" }], tolerance: 0.05 },
    { terms: [{ measure: "ms" }] },
  ],
};

/**
 * This function gives the registry of the means of a record: one entry for each measure with a direction. The loss of a
 * mean is its place between the best and the worst strategy of the record. A mean is a fixed number of the record, so
 * its noise is `exact`, also for a time.
 */
export function recordRegistry(data: ViewData): MeasureEntry[] {
  return data.measures.flatMap((m) =>
    m.direction === "none"
      ? []
      : [measureEntry({ id: m.id, unit: "mean of the record", direction: m.direction, min: -Infinity, max: Infinity, family: "record" }, { source: "@packing/site", normalize: { kind: "none", reason: "The rank compares the strategies of one record." } })],
  );
}

/**
 * This function ranks the strategies of a record by an objective of layout-contract, best first. A strategy with no value
 * of a measure of the objective has no rank. A measure that the record does not have is an error.
 */
export function rankRecord(data: ViewData, objective: Objective = RECORD_OBJECTIVE): StrategyMeans[] {
  const means = strategyMeans(data).filter((s) => objective.tiers.every((tier) => tier.terms.every((t) => s.means.has(t.measure))));
  return rankByObjective(means.map((s) => ({ measures: Object.fromEntries(s.means) })), objective, recordRegistry(data)).map((r) => means[r.index]!);
}

/** This function joins words as a list: "a", "a and b", or "a, b and c". */
const listed = (words: readonly string[]): string => (words.length < 2 ? words.join("") : `${words.slice(0, -1).join(", ")} and ${words.at(-1)!}`);

/** This function gives the text of an objective over a record: its tiers in their order, and the tie of each tier. The page shows this text, so no text copies the tiers. */
export function ruleText(data: ViewData, objective: Objective = RECORD_OBJECTIVE): string {
  const measureOf = (id: string): ViewData["measures"][number] => {
    const m = data.measures.find((x) => x.id === id);
    if (m === undefined) throw new RangeError(`The record has no measure ${id}.`);
    return m;
  };
  const goal = ({ measure, target }: Objective["tiers"][number]["terms"][number]): string => {
    const { label, direction } = measureOf(measure);
    if (target !== undefined) return `a ${label} near ${target}`;
    return `the ${direction === "higher" ? "most" : "least"} ${label}`;
  };
  const order = objective.tiers.map((tier) => listed(tier.terms.map(goal))).join(", then ");
  const steps = [...new Set(objective.tiers.flatMap((tier) => tier.tolerance ?? []))];
  const ties = steps.map((step) => {
    const names = objective.tiers.filter((tier) => tier.tolerance === step).flatMap((tier) => tier.terms.map((t) => measureOf(t.measure).label));
    return ` For ${listed(names)}, a step of ${Number((step * 100).toPrecision(3))} % of the range is a tie.`;
  });
  return `The order is ${order}.${ties.join("")}`;
}
