// The calculations of the compare page: the input, one packing for each named entry, the best value of each measure and
// the sort. The list of the entries is `ENTRIES` of the benchmark. The sync test fails when the page list differs from it.

import { boundsOf, type CorpusFamily, type LayoutInput } from "@mark1russell7/layout-contract";
import { cellOf, measure, MEASURE_SPECS, type MeasureId, type PackInput, type PackOutput } from "@mark1russell7/packing";
import type { BenchEntry } from "@mark1russell7/packing/bench/entries";
import { DEFAULT_FAMILY, generateInput, MAX_SITE_COUNT, SITE_FAMILIES, type DimensionValues } from "./corpus-input.ts";
import { COMPARE_LABELS } from "./labels.ts";
import { frontChart, pointsOfFront, type FrontAxis, type FrontPoint } from "./front.ts";
import { errorText, inputOf, makeItems } from "./model.ts";
import { DEMO_STRATEGIES, NAMED_ENTRIES } from "./options.ts";
import type { Pack } from "./pack-engine.ts";
import { regionSvg } from "./region.ts";
import { partnerOrder } from "./verdicts.ts";

export { placeFrontLabels, type FrontPoint } from "./front.ts";
export { regionSvg } from "./region.ts";

/** This constant lists each entry of the compare page: `ENTRIES` of the benchmark, in its order. */
export const COMPARE_ENTRIES: readonly BenchEntry[] = NAMED_ENTRIES;

/** The facts of the strategies of one shape kind that is not a rectangle. */
const SHAPE_STRATEGIES = DEMO_STRATEGIES.filter((s) => s.shape === true);

/**
 * This constant lists the strategies of one shape kind, as entries with no options. They are not in `ENTRIES`. The page
 * adds them after `COMPARE_ENTRIES` when they support the shape of the input. The page has only rectangle containers, so a
 * strategy of a circle container is not here.
 */
export const SHAPE_ENTRIES: readonly BenchEntry[] = SHAPE_STRATEGIES.filter((s) => s.supports.containerShape.includes("rect")).map((s) => ({ id: s.id, strategy: s.id, options: {} }));

/** This constant lists each entry that the page can show: `COMPARE_ENTRIES`, then `SHAPE_ENTRIES`. */
const ALL_ENTRIES: readonly BenchEntry[] = [...COMPARE_ENTRIES, ...SHAPE_ENTRIES];

/** This function gives the entries of an input: each entry of `COMPARE_ENTRIES`, then each shape entry that supports its item shape. */
export function entriesFor(input: PackInput): readonly BenchEntry[] {
  const kind = cellOf(input).itemShape;
  const shaped = SHAPE_ENTRIES.filter((e) => SHAPE_STRATEGIES.some((s) => s.id === e.strategy && s.supports.itemShape.includes(kind)));
  return shaped.length === 0 ? COMPARE_ENTRIES : [...COMPARE_ENTRIES, ...shaped];
}

/** This constant lists each corpus family that the compare page offers: the families of the registry of the site. */
export const COMPARE_FAMILIES: readonly CorpusFamily<LayoutInput>[] = SITE_FAMILIES;

/** The largest count of boxes on the compare page. Each entry packs the input in this browser. */
export const MAX_COMPARE_COUNT = MAX_SITE_COUNT;

/** One input of the compare page: the packing input, its id and a short text of where it comes from. */
export interface CompareInput {
  input: PackInput;
  /** The id of the input. A board of a family has the id `<set>/<family>/s<seed>` of its file. */
  id: string;
  /** The family of a board of a corpus family, or the preset of the demo items. */
  family: string;
}

/**
 * This function makes a board of a corpus family with `generate` of the registry of the site: the values of the
 * dimensions and a seed. A count above `MAX_COMPARE_COUNT` becomes `MAX_COMPARE_COUNT`. A bad value throws a `RangeError`.
 */
export function boardInput(key: string, dims: DimensionValues, seed: number): CompareInput {
  const { file, input } = generateInput(key, dims, seed);
  return { input, id: file.id, family: file.family ?? key };
}

/** This function makes the items of a preset of the demo in a container of a fixed width. */
export function presetInput(presetId: string, count: number, width: number, seed: number): CompareInput {
  return { input: inputOf(makeItems(presetId, count, seed), width, "fixed"), id: `demo/${presetId}.n${count}.w${width}/s${seed}`, family: presetId };
}

/** One measure of the compare page: its id, its name, its direction and the text of a value. */
export interface CompareMeasure {
  id: MeasureId;
  label: string;
  note: string;
  direction: "higher" | "lower";
  /** The value `true` for a share, shown as a percent. */
  share: boolean;
}

/** The measures of the compare page: the measures of the results page, the ragged edge, the boxes not placed and the side skew. */
export const COMPARE_MEASURES: readonly CompareMeasure[] = (
  ["pack.fill", "pack.balance.side.right", "pack.order.inversions", "pack.aspectError", "pack.overflow.excessArea", "pack.raggedness", "pack.overflow", "pack.balance.sideRange", "pack.balance.gapCv"] as const
).map((id) => ({ id, label: COMPARE_LABELS[id]!.label, note: COMPARE_LABELS[id]!.note, share: COMPARE_LABELS[id]!.share, direction: MEASURE_SPECS[id].direction }));

/** This function gives the text of the value of a measure. */
export function valueText(m: Pick<CompareMeasure, "share" | "id">, v: number): string {
  if (m.share) return `${(v * 100).toFixed(1)}%`;
  if (m.id === "pack.overflow") return String(Math.round(v));
  return v.toFixed(3);
}

/** The start of the compare page: a board of the default family with the seed 1. */
export const COMPARE_START = { family: DEFAULT_FAMILY, params: {} as DimensionValues, seed: 1, packSeed: 0 } as const;

/** The part of an output that a card reads. */
export type DrawnOutput = Pick<PackOutput, "placements" | "size" | "moved">;

/** The result of one entry on one input. */
export interface EntryResult {
  entry: BenchEntry;
  /** The place of the entry in `COMPARE_ENTRIES`, then `SHAPE_ENTRIES` */
  index: number;
  output?: DrawnOutput;
  /** The value of each measure of `COMPARE_MEASURES`, and of `SHAPE_FILL_MEASURE` and `SPACING_MEASURE` */
  measures?: Partial<Record<MeasureId, number>>;
  /** The time of the call of the packer, in milliseconds. A saved result has none. */
  ms?: number;
  error?: string;
  /** The value `true` when the error is `UnsupportedCell`: the entry does not support the input. */
  unsupported?: boolean;
}

/**
 * This function packs an input with one entry: the packer of its strategy, with the options of the entry and the seed.
 * An error does not throw. The result has its text.
 */
export function runEntry(pack: Pack, entry: BenchEntry, input: PackInput, seed = 0, now: () => number = () => performance.now()): EntryResult {
  const index = ALL_ENTRIES.indexOf(entry);
  const start = now();
  try {
    const output = pack(entry.strategy, input, entry.options, seed);
    const ms = now() - start;
    const all = measure(input, output);
    const measures = Object.fromEntries([...COMPARE_MEASURES.map((m) => m.id), SHAPE_FILL_MEASURE, SPACING_MEASURE].map((id) => [id, all[id as keyof typeof all]]));
    return { entry, index, output, measures, ms };
  } catch (e) {
    return { entry, index, ms: now() - start, ...errorText(e) };
  }
}

/** This function gives the result of an entry whose packer did not load. */
export function failedLoad(entry: BenchEntry, e: unknown): EntryResult {
  return { entry, index: ALL_ENTRIES.indexOf(entry), error: `The packer did not load. ${errorText(e).error}`, unsupported: false };
}

/** A saved result: the fields of its `EntryResult` with no entry and no time. */
export type SavedResult = Pick<EntryResult, "output" | "measures" | "error" | "unsupported">;

/** This function gives the saved results as results of the entries of an input. A list of another length throws a `RangeError`. */
export function fromSaved(saved: readonly SavedResult[], entries: readonly BenchEntry[]): EntryResult[] {
  if (saved.length !== entries.length) throw new RangeError(`The saved run has ${saved.length} results for ${entries.length} strategies.`);
  return saved.map((r, i) => ({ ...r, entry: entries[i]!, index: ALL_ENTRIES.indexOf(entries[i]!) }));
}

// Later, with roadmap item k68: `packSpace` gives the ranges of the options of each strategy. Then the hybrid pipelines
// join the list of the compare page here, after the named entries.

/**
 * The fill that an objective reads. On rectangles it is `pack.fill`. On circles and other shapes it counts the area of
 * the shape. There `pack.fill` counts the box around each shape, so it can be above 1.
 */
export const SHAPE_FILL_MEASURE = "pack.shapeFill" satisfies MeasureId;

/** The measure of the spacing: the mean gap of each placed box to its nearest other box. */
export const SPACING_MEASURE = "pack.balance.gapMean" satisfies MeasureId;

/** This function gives the spacing of a result in px, for its card. A layout with fewer than 2 boxes has no spacing. */
export function spacingOf(r: Pick<EntryResult, "output" | "measures">): number | undefined {
  return (r.output?.placements.length ?? 0) < 2 ? undefined : r.measures?.[SPACING_MEASURE];
}

/** This function packs an input with each entry of `entriesFor` of the input. */
export function runAll(pack: Pack, input: PackInput, seed = 0, now?: () => number): EntryResult[] {
  return entriesFor(input).map((e) => runEntry(pack, e, input, seed, now));
}

/**
 * The partner of the fill on the compare page: the empty share of the right strip.
 * A packer that packs narrower than a given width leaves this strip empty, and its fill rises.
 */
export const FILL_PARTNER = "pack.balance.side.right" satisfies MeasureId;

/** The entry that each right strip is compared with. It is the baseline of the results page, and a test pins it to the snapshots. */
export const PARTNER_BASELINE = "rows";

/**
 * This function gives the right strip of the baseline on an input with a given width. The other results are compared with it.
 * It is `undefined` when the width is free or when the baseline has no value. Then the fill has no partner.
 */
export function partnerReference(input: PackInput, results: readonly EntryResult[]): number | undefined {
  if (input.container.fixed !== "width" && input.container.fixed !== "size") return undefined;
  const v = results.find((r) => r.entry.id === PARTNER_BASELINE)?.measures?.[FILL_PARTNER];
  return v !== undefined && Number.isFinite(v) ? v : undefined;
}

/**
 * This function tells if a result keeps the partner of the fill: its right strip is not more empty than the strip of the baseline.
 * The tolerance is the minimum effect of the spec of the partner. The spec of `pack.balance.side.right` has none at this time,
 * so only a difference above the noise of a float counts, as in `bestIds`. With no reference, each result keeps the partner.
 */
export function keepsPartner(r: EntryResult, reference: number | undefined): boolean {
  if (reference === undefined) return true;
  const v = r.measures?.[FILL_PARTNER];
  if (v === undefined || !Number.isFinite(v)) return false;
  const effect = MEASURE_SPECS[FILL_PARTNER].minEffect;
  return v <= reference + (typeof effect === "number" && effect > 0 ? effect : 1e-9 * Math.max(1, Math.abs(reference)));
}

/** A key of the sort: the order of the entries, the time, or a measure of `COMPARE_MEASURES`. */
export type SortKey = "entry" | "ms" | MeasureId;

/** This function gives the value of a sort key of a result, with a sign so that a lower value is better. */
function scoreOf(r: EntryResult, key: SortKey): number | undefined {
  if (r.output === undefined) return undefined;
  if (key === "entry") return r.index;
  if (key === "ms") return r.ms;
  const v = r.measures?.[key];
  if (v === undefined || !Number.isFinite(v)) return undefined;
  return MEASURE_SPECS[key].direction === "higher" ? -v : v;
}

/**
 * This function sorts the results by a key, best first. A tie keeps the order of the entries. A result without a value
 * comes last, in the order of the entries.
 * With a reference of the partner, the sort by the fill is `partnerOrder`: a result that gives up the right strip comes after the others.
 */
export function sortResults(results: readonly EntryResult[], key: SortKey, reference?: number): EntryResult[] {
  if (key === "pack.fill" && reference !== undefined) {
    const fill = (r: EntryResult): number | undefined => {
      const v = scoreOf(r, key);
      return v === undefined ? undefined : -v;
    };
    return partnerOrder(results, fill, (r) => keepsPartner(r, reference), (a, b) => a.index - b.index);
  }
  return results.toSorted((a, b) => {
    const x = scoreOf(a, key);
    const y = scoreOf(b, key);
    if (x === undefined || y === undefined) return (x === undefined ? 1 : 0) - (y === undefined ? 1 : 0) || a.index - b.index;
    return x - y || a.index - b.index;
  });
}

/**
 * This function gives the ids of the entries with the best value of a key. Values within 1e-9 of the best tie.
 * Only the results that `keep` accepts can be best. The page reads the fill with `keepsPartner` here.
 */
export function bestIds(results: readonly EntryResult[], key: Exclude<SortKey, "entry">, keep: (r: EntryResult) => boolean = () => true): Set<string> {
  const all = results.flatMap((r) => {
    const s = scoreOf(r, key);
    return s === undefined ? [] : [{ id: r.entry.id, s, keep: keep(r) }];
  });
  const scored = all.filter((x) => x.keep);
  if (all.length < 2 || scored.length === 0) return new Set();
  const best = Math.min(...scored.map((x) => x.s));
  return new Set(scored.filter((x) => Math.abs(x.s - best) <= 1e-9 * Math.max(1, Math.abs(best))).map((x) => x.id));
}

/** This function gives the axis of a front for a measure of `COMPARE_MEASURES`. */
export function measureAxis(id: MeasureId): FrontAxis<EntryResult> {
  const m = COMPARE_MEASURES.find((x) => x.id === id);
  if (m === undefined) throw new RangeError(`The measure ${id} is not a measure of the compare page.`);
  return { label: m.label, direction: m.direction, value: (r) => r.measures?.[id], text: (v) => valueText(m, v) };
}

/**
 * This function gives the points of the front of two axes. The default axes are the side skew (`x`) and the fill (`y`):
 * the front of compact against spread of roadmap item k123. A result without both values has no point.
 */
export function frontPoints(results: readonly EntryResult[], xAxis: FrontAxis<EntryResult> = measureAxis("pack.balance.sideRange"), yAxis: FrontAxis<EntryResult> = measureAxis("pack.fill")): FrontPoint[] {
  return pointsOfFront(results, xAxis, yAxis, (r) => r.entry.id);
}

/** This function gives the chart of a front, as `frontChart` does. The default axes are the axes of `frontPoints`. */
export function frontSvg(points: readonly FrontPoint[], xAxis: FrontAxis<EntryResult> = measureAxis("pack.balance.sideRange"), yAxis: FrontAxis<EntryResult> = measureAxis("pack.fill")): string {
  return frontChart(points, xAxis, yAxis);
}

/**
 * This function gives a small SVG drawing of an output: the container, the obstacles and each placed box. The color of
 * a box goes from the first to the last box of the input.
 */
export function drawingSvg(input: PackInput, output: DrawnOutput, label: string): string {
  const shape = input.container.shape;
  const box = shape === undefined ? { x: 0, y: 0, w: output.size.w, h: output.size.h } : boundsOf(shape);
  const items = new Map(input.items.map((item, i) => [item.id, { item, i }]));
  const n = Math.max(1, input.items.length - 1);
  let right = box.x + box.w;
  let bottom = box.y + box.h;
  const parts: string[] = [];
  for (const p of output.placements) {
    const found = items.get(p.id);
    if (found === undefined) continue;
    const turned = p.turn === 90;
    const w = turned ? found.item.h : found.item.w;
    const h = turned ? found.item.w : found.item.h;
    right = Math.max(right, p.x + w);
    bottom = Math.max(bottom, p.y + h);
    const t = Math.round((found.i / n) * 100);
    const fill = `style="fill:color-mix(in oklab, var(--early), var(--late) ${t}%)"`;
    const c = found.item.shape?.kind === "circle" ? found.item.shape : undefined;
    // A circle item shows its circle, not its box
    parts.push(c === undefined ? `<rect class="box" x="${p.x}" y="${p.y}" width="${w}" height="${h}" ${fill} />` : `<circle class="box" cx="${p.x + c.cx}" cy="${p.y + c.cy}" r="${c.r}" ${fill} />`);
  }
  const moved = new Map(output.moved.map((m) => [m.id, m]));
  const obstacles = (input.obstacles ?? []).map((o) => {
    const at = moved.get(o.id);
    if (at === undefined) return regionSvg(o.region, "obstacle");
    const b = boundsOf(o.region);
    return `<g transform="translate(${at.x - b.x} ${at.y - b.y})">${regionSvg(o.region, "obstacle")}</g>`;
  });
  const vx = Math.min(0, box.x);
  const vy = Math.min(0, box.y);
  const vw = Math.max(1, right - vx);
  const vh = Math.max(1, bottom - vy);
  const outline = shape === undefined ? `<rect class="well" x="${box.x}" y="${box.y}" width="${box.w}" height="${box.h}" />` : regionSvg(shape, "well");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vx} ${vy} ${vw} ${vh}" preserveAspectRatio="xMidYMid meet" role="img" aria-label="${label}">${outline}${obstacles.join("")}${parts.join("")}</svg>`;
}
