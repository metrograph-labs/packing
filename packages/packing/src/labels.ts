// The labels of points, of roadmap item k56 (docs/PACKER.md, "The labels of points"). No default uses it.

import { strongComponentsCompact } from "@mark1russell7/collections/graph";
import type { StageTrace } from "./contract.ts";
import { createContext } from "./strategy.ts";

/** The id of the trace stage of `placeLabels`. */
export const LABELS_STAGE = "labels";

/** The id of the trace stage of `fourPlaceLabels`. */
export const FOUR_PLACE_STAGE = "labels-four-place";

/** A place of a label: the corner of the label touches the point. `ne` is above the point and to the right, because y goes down. */
export type LabelPlace = "ne" | "se" | "nw" | "sw";

/** This constant lists the places, from the one that a tie takes first. */
export const LABEL_PLACES: readonly LabelPlace[] = ["ne", "se", "nw", "sw"];

/** A point. */
export interface LabelPoint {
  /** The id of the point. */
  readonly id: string;
  /** The x coordinate of the point. */
  readonly x: number;
  /** The y coordinate of the point. */
  readonly y: number;
}

/** A point with the size of its label. */
export interface LabelledPoint extends LabelPoint {
  /** The width of the label. */
  readonly w: number;
  /** The height of the label. */
  readonly h: number;
}

/** The place of a label, with its top left corner. */
export interface PlacedLabel {
  /** The id of the point. */
  readonly id: string;
  /** The place of the label at its point. */
  readonly place: LabelPlace;
  /** The left edge of the label. */
  readonly x: number;
  /** The top edge of the label. */
  readonly y: number;
}

/** The result of `placeLabels`. */
export interface LabelResult {
  /** The label of each point, in the order of the points. */
  readonly labels: readonly PlacedLabel[];
  /** The count of the pairs of labels that overlap, plus the count of the points that a label covers. */
  readonly overlaps: number;
  /** The facts of each stage. */
  readonly trace: readonly StageTrace[];
}

/** The options of `placeLabels`. */
export interface LabelOptions {
  /** `greedy` gives each point one choice in turn. `annealing` starts there and changes one label at a time. The default is `greedy`. */
  readonly by?: "greedy" | "annealing";
  /** The seed of the annealing. The default is 1. */
  readonly seed?: number;
  /** The count of the temperatures of the annealing. The default is 50. */
  readonly stages?: number;
  /** The count of the trials for each point at one temperature. The default is 20. */
  readonly trials?: number;
}

/** The first temperature: a change that adds one overlap passes two times in three. Christensen 1995 gives the value and the factor. */
const HOT = 1 / Math.log(1.5);
const COOL = 0.9;

const leftOf = (x: number, w: number, place: number): number => (place < 2 ? x : x - w);
const topOf = (y: number, h: number, place: number): number => (place % 2 === 0 ? y - h : y);

/** This function gives the corner of a label at a place. */
function labelAt(p: LabelPoint, w: number, h: number, place: number): PlacedLabel {
  return { id: p.id, place: LABEL_PLACES[place]!, x: leftOf(p.x, w, place), y: topOf(p.y, h, place) };
}

/** A near point: its index, and for each own place the bits of the places of the near point that overlap it. */
interface Near {
  readonly j: number;
  readonly bits: readonly number[];
}

/** This function gives the near points of each point, and the count of the points that each place covers. */
function conflictsOf(points: readonly LabelledPoint[]): { near: Near[][]; covers: number[][] } {
  const near: Near[][] = points.map(() => []);
  const covers = points.map(() => [0, 0, 0, 0]);
  for (let i = 0; i < points.length; i++) {
    const p = points[i]!;
    for (let j = 0; j < points.length; j++) {
      const q = points[j]!;
      if (i === j || Math.abs(p.x - q.x) >= p.w + q.w || Math.abs(p.y - q.y) >= p.h + q.h) continue;
      const bits = [0, 0, 0, 0];
      for (let a = 0; a < 4; a++) {
        const [x, y] = [leftOf(p.x, p.w, a), topOf(p.y, p.h, a)];
        if (q.x > x && q.x < x + p.w && q.y > y && q.y < y + p.h) covers[i]![a]!++;
        for (let b = 0; b < 4; b++) {
          const [u, v] = [leftOf(q.x, q.w, b), topOf(q.y, q.h, b)];
          if (x < u + q.w && u < x + p.w && y < v + q.h && v < y + p.h) bits[a]! |= 1 << b;
        }
      }
      if (bits.some((b) => b !== 0)) near[i]!.push({ j, bits });
    }
  }
  return { near, covers };
}

/**
 * This function gives each point one of four places for its label, with few overlaps. The labels keep their sizes.
 *
 * - `greedy`: the points take their places in the order of the input. Each one takes the place with the fewest overlaps with the
 *   labels before it and with all points. A tie takes the first place of `LABEL_PLACES`.
 * - `annealing` (Christensen 1995): from the greedy result, each trial gives one label a new place. A change that adds overlaps passes
 *   with a chance that falls with the temperature. The result is the best state of the run, so it has no more overlaps than `greedy`.
 *
 * The trace has one stage, `LABELS_STAGE`, with the overlaps of the greedy start, the overlaps of the result and the count of the trials.
 *
 * @example
 * ```ts
 * const { labels, overlaps } = placeLabels(points, { by: "annealing", seed: 1 });
 * ```
 */
export function placeLabels(points: readonly LabelledPoint[], options: LabelOptions = {}): LabelResult {
  for (const p of points) if (!(p.w > 0) || !(p.h > 0) || ![p.x, p.y, p.w, p.h].every(Number.isFinite)) throw new RangeError(`placeLabels: the point ${p.id} needs a finite place and positive sizes.`);
  const { near, covers } = conflictsOf(points);
  const at = new Array<number>(points.length).fill(-1);
  const costOf = (i: number, place: number): number => {
    let sum = covers[i]![place]!;
    for (const { j, bits } of near[i]!) if (at[j]! >= 0 && (bits[place]! >> at[j]!) & 1) sum++;
    return sum;
  };
  let cost = 0;
  for (let i = 0; i < points.length; i++) {
    let best = 0;
    let least = costOf(i, 0);
    for (let place = 1; place < 4; place++) {
      const c = costOf(i, place);
      if (c < least) [best, least] = [place, c];
    }
    at[i] = best;
    cost += least;
  }
  const start = cost;
  let kept = [...at];
  let tried = 0;
  if (options.by === "annealing" && points.length > 0) {
    const { rng } = createContext(options.seed ?? 1);
    const trials = (options.trials ?? 20) * points.length;
    let best = cost;
    for (let stage = 0, heat = HOT; stage < (options.stages ?? 50) && best > 0; stage++, heat *= COOL) {
      for (let t = 0; t < trials && best > 0; t++) {
        tried++;
        const i = Math.floor(rng() * points.length);
        const place = (at[i]! + 1 + Math.floor(rng() * 3)) % 4;
        const change = costOf(i, place) - costOf(i, at[i]!);
        if (change > 0 && rng() >= Math.exp(-change / heat)) continue;
        at[i] = place;
        cost += change;
        if (cost < best) [best, kept] = [cost, [...at]];
      }
    }
    cost = best;
  }
  return {
    labels: points.map((p, i) => labelAt(p, p.w, p.h, kept[i]!)),
    overlaps: cost,
    trace: [{ id: LABELS_STAGE, measures: { "overlap.start": start, "overlap.count": cost, "trial.count": tried } }],
  };
}

/** The result of `fourPlaceLabels`. */
export interface FourPlaceResult {
  /** The side of each label. */
  readonly size: number;
  /** The label of each point, in the order of the points. */
  readonly labels: readonly PlacedLabel[];
  /** The facts of each stage. */
  readonly trace: readonly StageTrace[];
}

/** This function gives a place for each point with square labels of the side `size` and no overlap, or `null` when it finds none. */
function fourPlaceAt(points: readonly LabelPoint[], size: number): number[] | null {
  const n = points.length;
  const near: { j: number; dx: number; dy: number }[][] = points.map(() => []);
  const live: number[][] = [];
  for (let i = 0; i < n; i++) {
    let dead = 0;
    for (let j = 0; j < n; j++) {
      const dx = points[j]!.x - points[i]!.x;
      const dy = points[j]!.y - points[i]!.y;
      if (i === j || Math.abs(dx) >= 2 * size || Math.abs(dy) >= 2 * size) continue;
      near[i]!.push({ j, dx, dy });
      // A label of two times the side can not cover the near point, so a layout of that side does not use this place.
      if (dx !== 0 && dy !== 0) dead |= 1 << ((dx > 0 ? 0 : 2) + (dy < 0 ? 0 : 1));
    }
    const places = [0, 1, 2, 3].filter((place) => ((dead >> place) & 1) === 0);
    if (places.length === 0) return null;
    live.push(places);
  }
  const clash = (place: number, { dx, dy }: { dx: number; dy: number }, other: number): boolean => {
    const x = leftOf(dx, size, other) - leftOf(0, size, place);
    const y = topOf(dy, size, other) - topOf(0, size, place);
    return Math.abs(x) < size && Math.abs(y) < size;
  };
  // A point with three places or more has one that no other label can reach. Points on one line can break that rule: they keep two places.
  const two = live.map((places, i) => {
    if (places.length < 3) return places;
    const free = places.find((place) => near[i]!.every((q) => live[q.j]!.every((other) => !clash(place, q, other))));
    return free === undefined ? places.slice(0, 2) : [free];
  });
  // 2-SAT: the literal `2i + k` is the choice of the place `k` of the point `i`.
  const next: number[][] = Array.from({ length: 2 * n }, () => []);
  for (let i = 0; i < n; i++) {
    if (two[i]!.length === 1) next[2 * i + 1]!.push(2 * i);
    two[i]!.forEach((place, k) => {
      for (const q of near[i]!) two[q.j]!.forEach((other, m) => clash(place, q, other) && next[2 * i + k]!.push(2 * q.j + 1 - m));
    });
  }
  const start = [0];
  for (const list of next) start.push(start.at(-1)! + list.length);
  const { of: componentOf } = strongComponentsCompact(2 * n, start, next.flat());
  const out: number[] = [];
  for (let i = 0; i < n; i++) {
    if (componentOf[2 * i] === componentOf[2 * i + 1]) return null;
    // The deepest component comes first, so the literal of the lower component is true.
    out.push(two[i]![componentOf[2 * i]! < componentOf[2 * i + 1]! ? 0 : 1]!);
  }
  return out;
}

/**
 * This function gives each point a square label at one of four places. All labels have one side, as large as the method finds.
 * No two labels overlap, and no label covers a point (Formann 1991).
 *
 * 1. For a trial side, a place stays when a label of two times that side covers no other point.
 * 2. A point with three or four of these places has one that no other label can reach. The other points have two places at most.
 * 3. The choice between two places for each point is a 2-SAT problem, and its strong components give the answer.
 * 4. The sides where a contact starts are the only trial sides. A binary search goes over them.
 *
 * The side is at least half of the best side when no two points have the same `x` or the same `y`. Step 2 needs that condition.
 * The option `most` limits the side. The trace has one stage, `FOUR_PLACE_STAGE`, with the side and the count of the trial sides.
 *
 * @example
 * ```ts
 * const { size, labels } = fourPlaceLabels(points, { most: 40 });
 * ```
 */
export function fourPlaceLabels(points: readonly LabelPoint[], options: { readonly most: number }): FourPlaceResult {
  const { most } = options;
  if (!(most > 0) || !Number.isFinite(most)) throw new RangeError("fourPlaceLabels: the option most needs a positive finite number.");
  const sides = new Set<number>([most]);
  for (let i = 0; i < points.length; i++) {
    if (!Number.isFinite(points[i]!.x) || !Number.isFinite(points[i]!.y)) throw new RangeError(`fourPlaceLabels: the point ${points[i]!.id} needs a finite place.`);
    for (let j = 0; j < i; j++) {
      for (const d of [Math.abs(points[i]!.x - points[j]!.x), Math.abs(points[i]!.y - points[j]!.y)]) for (const side of [d, d / 2]) if (side > 0 && side < most) sides.add(side);
    }
  }
  const order = [...sides].sort((a, b) => a - b);
  let size = 0;
  let places: number[] = points.map(() => 0);
  let tried = 0;
  for (let low = 0, high = order.length - 1; low <= high; ) {
    const middle = (low + high) >> 1;
    tried++;
    const found = fourPlaceAt(points, order[middle]!);
    if (found === null) high = middle - 1;
    else {
      [size, places] = [order[middle]!, found];
      low = middle + 1;
    }
  }
  return {
    size,
    labels: points.map((p, i) => labelAt(p, size, size, places[i]!)),
    trace: [{ id: FOUR_PLACE_STAGE, measures: { "label.side": size, "trial.count": tried } }],
  };
}
