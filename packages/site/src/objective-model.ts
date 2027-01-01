// The objectives of the compare page and of the explorer (roadmap item k216). An objective is data in the format
// `layout-objective/1` of layout-contract, and `rankByObjective` of the contract ranks by it. This module has the
// presets of the page, the registry of their measures, and the step from a result of the page to a candidate.
import {
  measureEntry,
  type MeasureEntry,
  type Objective,
  OBJECTIVE_SCHEMA,
  type ObjectiveCandidate,
  type ObjectiveTerm,
  type ObjectiveTier,
  rankByObjective,
} from "@mark1russell7/layout-contract";
import { MEASURE_SPECS } from "@mark1russell7/packing";
import { keepsPartner, SHAPE_FILL_MEASURE, SPACING_MEASURE, type EntryResult } from "./compare-model.ts";

/** The id of the measure of the partner of the fill: 0 keeps the right strip, 1 gives it up. The reference comes from the results of the page. */
export const PARTNER_MEASURE = "compare.partner";

/** The registry of the page: each measure of `packing`, and the partner of the fill. The entries come from `MEASURE_SPECS`, with no hand list. */
export const OBJECTIVE_REGISTRY: readonly MeasureEntry[] = [
  ...Object.values(MEASURE_SPECS).map((spec) => measureEntry(spec, { source: "@mark1russell7/packing", noise: spec.id === "pack.search.ms" ? "timed" : "exact" })),
  measureEntry({ id: PARTNER_MEASURE, unit: "share", direction: "lower", min: 0, max: 1, minEffect: 0, family: "balance" }, { source: "@packing/site" }),
];

/** The ids of the objectives of the compare page. */
export const OBJECTIVE_IDS = ["densest", "balanced", "spacing"] as const;

/** An id of an objective of the compare page. */
export type ObjectiveId = (typeof OBJECTIVE_IDS)[number];

/** The spacing target of the objective `spacing`, in px, when the page gives none. */
export const DEFAULT_SPACING = 8;

/** The distance from the spacing target with the loss 0.5, in px. It does not follow the target, so a target of 0 also has a loss. */
export const SPACING_HALF = 8;

/** A preset of the page: the objective as data, with a name and a note for the reader. */
export interface ObjectivePreset {
  readonly label: string;
  readonly note: string;
  readonly objective: Objective;
}

/**
 * This function gives a preset of the compare page. The preset `spacing` takes its target from `spacing`, in px.
 * Each preset puts no overflow first.
 */
export function objectiveOf(id: ObjectiveId, spacing = DEFAULT_SPACING): ObjectivePreset {
  const tier = (...terms: ObjectiveTerm[]): ObjectiveTier => ({ terms });
  const preset = (label: string, note: string, ...tiers: ObjectiveTier[]): ObjectivePreset => ({
    label,
    note,
    objective: { schema: OBJECTIVE_SCHEMA, id, tiers: [tier({ measure: "pack.overflow" }), ...tiers] },
  });
  switch (id) {
    case "densest":
      return preset(
        "Densest",
        "No overflow first, then keep the right strip, then the most fill, then the smallest raggedness.",
        tier({ measure: PARTNER_MEASURE }),
        tier({ measure: SHAPE_FILL_MEASURE }),
        tier({ measure: "pack.raggedness" }),
      );
    case "balanced":
      return preset(
        "Balanced",
        "No overflow first, then a mix: the fill counts two times, and the side skew and the gap spread count one time each.",
        tier({ measure: SHAPE_FILL_MEASURE, weight: 2 }, { measure: "pack.balance.sideRange" }, { measure: "pack.balance.gapCv" }),
      );
    case "spacing":
      return preset(
        `Spacing ${spacing} px`,
        `No overflow first, then a mean gap near ${spacing} px to the nearest box, then the most fill. Near the target, gaps less than 1 px apart tie.`,
        { terms: [{ measure: SPACING_MEASURE, target: spacing, half: SPACING_HALF }], tolerance: 0.1 },
        tier({ measure: SHAPE_FILL_MEASURE }),
      );
  }
}

/** This function tells if a text is an id of an objective of the compare page. */
export function isObjectiveId(id: string | null): id is ObjectiveId {
  return OBJECTIVE_IDS.some((x) => x === id);
}

/** One result of `rankResults`: the result, its rank from 1, and the loss of each tier (0 is best, 1 is worst). */
export interface RankedResult {
  readonly result: EntryResult;
  /** The rank from 1. Results that tie in each tier have one rank. A result without an output has no rank. */
  readonly rank: number | undefined;
  readonly losses: readonly number[];
}

/** This function gives the candidate of a result for the contract. A result without an output is a skipped candidate. */
export function candidateOf(r: EntryResult, reference?: number): ObjectiveCandidate {
  if (r.output === undefined || r.measures === undefined) return { measures: {}, skipped: r.error ?? "no output" };
  return { measures: { ...r.measures, [PARTNER_MEASURE]: keepsPartner(r, reference) ? 0 : 1 } };
}

/**
 * This function ranks the results by an objective, best first, with `rankByObjective` of layout-contract. A tie of each
 * tier keeps the order of the entries. A result without an output comes last, with no rank. The reference is the
 * `partnerReference` of the fill.
 */
export function rankResults(results: readonly EntryResult[], objective: Objective, reference?: number): RankedResult[] {
  const list = results.toSorted((a, b) => a.index - b.index);
  return rankByObjective(list.map((r) => candidateOf(r, reference)), objective, OBJECTIVE_REGISTRY).map(({ index, rank, losses }) => ({ result: list[index]!, rank, losses }));
}
