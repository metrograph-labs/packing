// The measured response of each strategy card (roadmap item k74, part 2): the growth of the time with the box count, the share
// of each dimension of the input, and the loss at each level of each param. The build derives the first two from
// `data/response-coverage.json` (`scripts/dimension-response.ts`). The script `bench/param-response.ts` writes the third.

import type { OperatorParams, ParamResponseDoc } from "./data.ts";
import { esc } from "./format.ts";

/** The response of one measure of an entry to one dimension of the input */
export interface DimensionShare {
  readonly dimension: string;
  /** The first-order index: the share of the variance of the measure that the dimension alone explains, from 0 to 1 */
  readonly index: number;
  /** The mean of the measure at each level. A time has the geometric mean. */
  readonly levels: readonly (readonly [level: string, mean: number])[];
}

/** The response of one entry of the record */
export interface EntryResponse {
  readonly entry: string;
  readonly inputs: number;
  /** The exponent of the time over the box count with its 95 % interval, or `null` with too few counts */
  readonly exponent: readonly [estimate: number, low: number, high: number] | null;
  /** The growths that the interval holds */
  readonly growths: readonly string[];
  readonly curved: boolean;
  readonly counts: readonly [min: number, max: number];
  readonly measures: readonly { readonly measure: string; readonly dimensions: readonly DimensionShare[] }[];
}

/** The part of the design of the sweep that a card shows */
export type CardDesign = Pick<ParamResponseDoc["design"], "maxItems">;

/** The names of the measures and of the dimensions on a card */
const NAMES: Readonly<Record<string, string>> = { "pack.fill": "Fill", "pack.overflow.excessArea": "Excess area", ms: "Time", class: "Class", containerSize: "Container", count: "Boxes" };
const nameOf = (id: string): string => NAMES[id] ?? id;

/** This function gives a share as a percentage. A share that is not 0 and rounds to 0 reads `< 1 %`. */
export function shareText(share: number): string {
  const percent = Math.round(share * 100);
  return percent === 0 && share > 0 ? "&lt; 1 %" : `${percent} %`;
}

const numberText = (v: number): string => (v !== 0 && Math.abs(v) < 0.01 ? v.toExponential(1) : String(Number(v.toPrecision(3))));

/** This function gives the bars of the values of the levels. The largest value has the full height, and the smallest one keeps a line. */
export function barsSvg(levels: readonly (readonly [string, number])[], label: string): string {
  const values = levels.map(([, v]) => v);
  const top = Math.max(...values);
  const low = Math.min(...values);
  const height = (v: number): number => (top === low ? 8 : 2 + (14 * (v - low)) / (top - low));
  const bars = levels.map(([level, v], i) => `<rect x="${i * 6}" y="${(16 - height(v)).toFixed(1)}" width="5" height="${height(v).toFixed(1)}"><title>${esc(level)}: ${numberText(v)}</title></rect>`).join("");
  return `<svg class="sc-bars" role="img" aria-label="${esc(`${label}: ${levels.map(([level, v]) => `${level} ${numberText(v)}`).join(", ")}`)}" width="${levels.length * 6}" height="16">${bars}</svg>`;
}

/** This function gives the text of the growth of the time of an entry. */
export function growthText(e: EntryResponse): string {
  const range = `${e.counts[0]} to ${e.counts[1]} boxes`;
  if (e.exponent === null) return `No exponent: the record has too few box counts.`;
  const [estimate, low, high] = e.exponent;
  const growth = e.growths.length === 0 ? "between the named growths" : e.growths.length === 1 ? `reads as <code>${esc(e.growths[0]!)}</code>` : `cannot tell ${e.growths.map((g) => `<code>${esc(g)}</code>`).join(" from ")}`;
  return `Time grows as n<sup>${estimate.toFixed(2)}</sup> (95 % interval ${low.toFixed(2)} to ${high.toFixed(2)}) from ${range}: ${e.curved ? "curved, and the upper half " : ""}${growth}.`;
}

/** This function gives the HTML of the response of one entry: its growth, and a table of each measure against each dimension. */
export function entryResponseHtml(e: EntryResponse): string {
  const dimensions = e.measures[0]?.dimensions.map((d) => d.dimension) ?? [];
  const head = dimensions.map((d) => `<th scope="col">${esc(nameOf(d))}</th>`).join("");
  const rows = e.measures
    .map((m) => `<tr><th scope="row">${esc(nameOf(m.measure))}</th>${m.dimensions.map((d) => `<td>${barsSvg(d.levels, `${nameOf(m.measure)} by ${nameOf(d.dimension)}`)} <span>${shareText(d.index)}</span></td>`).join("")}</tr>`)
    .join("");
  return `<details class="sc-resp"><summary><code>${esc(e.entry)}</code></summary><p>${growthText(e)}</p><table class="sc-rtable"><caption class="sr">The share of the variance of each measure of ${esc(e.entry)} that each dimension explains alone</caption><thead><tr><th scope="col"><span class="sr">Measure</span></th>${head}</tr></thead><tbody>${rows}</tbody></table></details>`;
}

const levelName = (value: string | number | boolean | null): string => (value === null ? "off" : String(value));

/** The most pairs of params on a card. */
export const CARD_PAIRS = 5;

/** This function gives the HTML of the pairs of params that act together. An operator with one param has no pair, and it gives no text. */
export function pairsHtml(o: OperatorParams): string {
  const { read, leftOut, rows } = o.pairs;
  if (read + leftOut === 0) return "";
  const lost = leftOut === 0 ? "" : ` Pairs with no share, because a config has no output: ${leftOut}.`;
  if (rows.length === 0) return `<p>No pair of params acts together on these inputs: ${read} pairs read.${lost}</p>`;
  const shown = rows.slice(0, CARD_PAIRS);
  const body = shown.map((r) => `<tr><th scope="row"><code>${esc(r.a)}</code> and <code>${esc(r.b)}</code></th><td>${shareText(r.index)}</td><td>${numberText(r.range)}</td></tr>`).join("");
  const count = rows.length > shown.length ? `the ${shown.length} largest of ${rows.length}` : String(rows.length);
  return `<p>The pairs of params that act together: ${count}, from ${read} pairs read. Each other param has its default.${lost}</p><table class="sc-rtable"><caption class="sr">The share of the variance of the loss that each pair of params of ${esc(o.id)} explains only together</caption><thead><tr><th scope="col">Pair</th><th scope="col">Share together</th><th scope="col">Range of the loss</th></tr></thead><tbody>${body}</tbody></table>`;
}

/** This function gives the HTML of the response of an operator to its params. It has the levels with their loss, the index of each param and the pairs. */
export function paramsHtml(o: OperatorParams, design: CardDesign): string {
  const sample = o.grid > o.configs + o.leftOut ? `a seeded sample of ${o.configs + o.leftOut} of ${o.grid} configs` : `all ${o.grid} configs of the grid`;
  const out = o.leftOut === 0 ? "" : ` ${o.leftOut} configs have no output on an input, and the means leave them out.`;
  const flat = o.low === o.high ? ` No param changes the loss on these inputs.` : ` The loss goes from ${numberText(o.low)} to ${numberText(o.high)}, and the defaults have ${numberText(o.base)}.`;
  const rows = o.params
    .map((p) => {
      const levels = p.levels.map((l) => `<span class="sc-level${l.value === p.default ? " on" : ""}"><code>${esc(levelName(l.value))}</code> ${numberText(l.loss)}</span>`).join(" ");
      return `<tr><th scope="row"><code>${esc(p.name)}</code></th><td>${levels}</td><td>${shareText(p.index)}</td></tr>`;
    })
    .join("");
  return `<details class="sc-resp"><summary>Each param</summary><p>The mean loss over ${o.inputs} inputs with ${design.maxItems} items or fewer, on ${sample}. A smaller loss is better.${flat}${out}</p><table class="sc-rtable"><caption class="sr">The mean loss at each level of each param of ${esc(o.id)}</caption><thead><tr><th scope="col">Param</th><th scope="col">Loss at each level</th><th scope="col">Share alone</th></tr></thead><tbody>${rows}</tbody></table>${pairsHtml(o)}</details>`;
}

/**
 * This function gives the operator of a strategy. A search over orders is an operator of the stages `combine` and `local-search`.
 * Its card shows the one of `combine`, because this one packs the default member of the strategy.
 */
export const operatorOf = (operators: readonly OperatorParams[], id: string): OperatorParams | undefined => operators.find((o) => o.id === id && o.stage !== "local-search");

/** This function gives the HTML of the measured response of a card, from the entries and the operator that have its strategy. */
export function responseHtml(entries: readonly EntryResponse[], operator: OperatorParams | undefined, design: CardDesign): string {
  if (entries.length === 0 && operator === undefined) return `<p class="hint">No measured response: the record has no entry of this strategy, and the sweep has no param of it.</p>`;
  return `${entries.map(entryResponseHtml).join("")}${operator === undefined ? "" : paramsHtml(operator, design)}`;
}
