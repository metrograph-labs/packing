// The gate on the slope of `skyline` against the width (docs/BENCH.md, "The gate on the slope"). `skyline-width.ts --gate` applies it.

import type { WidthLine } from "./skyline-width.ts";

/** The limit of one cell of the gate, with the values that gave it. */
export interface SlopeCell {
  readonly form: string;
  readonly sizes: string;
  readonly count: number;
  /** The limit of the median slope. */
  readonly max: number;
  /** The highest value of the runs. */
  readonly worst: number;
  /** The highest value of the runs less the lowest value. */
  readonly spread: number;
  /** The median slope of each run, in the order of `runs` of the gate. */
  readonly values: readonly number[];
}

/** The record of the gate: `bench/gates/skyline-width.json`. */
export interface SlopeGate {
  readonly schema: "skyline-width-gate/1";
  /** The arm of the read that the gate judges. */
  readonly arm: string;
  /** The largest scale of the read. A line that stops at a lower scale is a break. */
  readonly scale: number;
  readonly rule: string;
  /** The CI runs that gave the values. */
  readonly runs: readonly string[];
  readonly cells: readonly SlopeCell[];
}

/** The verdict of one cell. A cell with no `slope` has no line that reaches the largest scale. */
export interface SlopeVerdict {
  readonly cell: SlopeCell;
  readonly slope?: number;
  readonly holds: boolean;
}

/** The least count of CI runs under a limit. */
export const SLOPE_RUNS = 5;

/** The part of a limit for the values, which have two decimals. */
const ROUNDING = 0.01;

/** This function gives the limit of a list of slopes: the worst slope or 0, plus the spread, plus the rounding. */
export function slopeLimit(values: readonly number[]): { max: number; worst: number; spread: number } {
  const worst = Math.max(...values);
  const spread = worst - Math.min(...values);
  const two = (v: number): number => Math.round(v * 100) / 100;
  // A flat time has the slope 0, so a limit below the spread would refuse the claim itself
  return { max: two(Math.max(worst, 0) + spread + ROUNDING), worst, spread: two(spread) };
}

/** This function parses the record of the gate. A limit that does not come from its values throws an `Error`. */
export function parseSlopeGate(text: string): SlopeGate {
  const gate = JSON.parse(text) as SlopeGate;
  if (gate.schema !== "skyline-width-gate/1") throw new Error(`The schema of the gate is ${String(gate.schema)}, not skyline-width-gate/1.`);
  if (new Set(gate.runs).size < SLOPE_RUNS) throw new Error(`A limit needs ${SLOPE_RUNS} CI runs, and the gate has ${new Set(gate.runs).size}.`);
  if (gate.cells.length === 0) throw new Error("The gate has no cell.");
  for (const c of gate.cells) {
    const name = `${c.form} ${c.sizes} ${c.count}`;
    if (c.values.length !== gate.runs.length) throw new Error(`The cell ${name} has ${c.values.length} values for ${gate.runs.length} runs.`);
    const want = slopeLimit(c.values);
    if (c.max !== want.max || c.worst !== want.worst || c.spread !== want.spread) throw new Error(`The limit of the cell ${name} is not its worst value plus its spread: ${want.max}.`);
  }
  return gate;
}

/** This function judges the lines of a read. It reads the cells of the counts `counts`, and a cell with no full line does not hold. */
export function slopeVerdicts(gate: SlopeGate, lines: readonly WidthLine[], counts: readonly number[]): SlopeVerdict[] {
  const verdicts = gate.cells
    .filter((cell) => counts.includes(cell.count))
    .map((cell): SlopeVerdict => {
      const line = lines.find((l) => l.arm === gate.arm && l.form === cell.form && l.sizes === cell.sizes && l.count === cell.count);
      if (line === undefined || line.largest !== gate.scale) return { cell, holds: false };
      return { cell, slope: line.slope.median, holds: line.slope.median <= cell.max };
    });
  if (verdicts.length === 0) throw new Error("The read has no count of the gate.");
  return verdicts;
}

/** This function gives the table of the verdicts in Markdown, with the count of the breaks in its last line. */
export function slopeMarkdown(gate: SlopeGate, verdicts: readonly SlopeVerdict[]): string {
  const rows = verdicts.map(({ cell, slope, holds }) => `| ${cell.form} | ${cell.sizes} | ${cell.count} | ${slope === undefined ? `no line to ${gate.scale}x` : slope.toFixed(2)} | ${cell.max.toFixed(2)} | ${holds ? "holds" : "over the limit"} |`);
  return [
    `## The gate on the slope of ${gate.arm}`,
    "",
    "| Form | Sizes | Items | Slope | Limit | Result |",
    "| --- | --- | ---: | ---: | ---: | --- |",
    ...rows,
    "",
    `${verdicts.filter((v) => !v.holds).length} of ${verdicts.length} cells are over their limit. ${gate.runs.length} CI runs gave the limits.`,
    "",
  ].join("\n");
}
