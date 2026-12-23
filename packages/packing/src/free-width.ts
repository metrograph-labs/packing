// The size search with a free width (`packFree`), with the packer as an argument.

import { EPS } from "./contract.ts";
import { clearMoves } from "./moves.ts";
import { packSized, type PackLayoutOptions, type Placer } from "./pack-sized.ts";
import { Rect } from "./rect.ts";

/** The options of `packFree` */
export interface FreeWidthOptions extends PackLayoutOptions {
  /** The target aspect: the width divided by the height. The default is 1, a square. */
  aspect?: number;
  /**
   * The weight of the aspect error in the objective. The objective is the area times `1 + aspectWeight * aspectError`.
   * The default is 1. With 0, only the area counts.
   */
  aspectWeight?: number;
  /** The number of widths that the first pass tries: a whole number from 2 to 512. The default is 48. */
  samples?: number;
}

/** The smallest value of the option `samples`: the width of the widest rectangle and the width of one row. */
const MIN_SAMPLES = 2;

/** The largest value of the option `samples`. The search does up to one and a half times that count of packs. */
const MAX_SAMPLES = 512;

/** This function gives the option `samples`, or its default 48. It throws a `RangeError` for a value out of the range. */
function samplesOf(value: number | undefined): number {
  const samples = value ?? 48;
  if (!Number.isInteger(samples) || samples < MIN_SAMPLES || samples > MAX_SAMPLES) {
    throw new RangeError(`The option "samples" is a whole number from ${MIN_SAMPLES} to ${MAX_SAMPLES}, not ${String(value)}.`);
  }
  return samples;
}

/** One width that `packFree` tried, and its result */
export interface FreeWidthTry {
  /** The width of the container for this try */
  width: number;
  /** The width of the content: the right edge of the rectangles */
  contentWidth: number;
  /** The height of the content */
  contentHeight: number;
  /** The objective of this try. Lower is better. */
  objective: number;
}

/** The result of `packFree` */
export interface FreeWidthResult<T> {
  /** The outer rectangle, with the size of the content */
  outer: Rect<T>;
  /** The area of the bounding box of the content */
  area: number;
  /** The area of the rectangles divided by the area of the bounding box */
  fill: number;
  /** The aspect of the bounding box: the width divided by the height */
  aspect: number;
  /** The distance from the target aspect: the absolute value of `log(aspect) - log(target)` */
  aspectError: number;
  /** The objective of the chosen width. Lower is better. */
  objective: number;
  /** Each width that the search tried, in the order of the search */
  tried: FreeWidthTry[];
}

/** This function gives the distance between an aspect and a target aspect on a log scale. */
export function aspectError(width: number, height: number, target = 1): number {
  if (!(width > 0 && height > 0 && target > 0)) return Infinity;
  return Math.abs(Math.log(width / height) - Math.log(target));
}

/** Two objectives with a smaller relative difference are equal. The rounding of a scaled input then does not change the choice. */
const SAME_OBJECTIVE = 1e-9;

/** This function tells if a try is better than the best try before it. An equal try does not win. */
const isBetter = (t: FreeWidthTry, best: FreeWidthTry | undefined): boolean => best === undefined || t.objective < best.objective * (1 - SAME_OBJECTIVE);

/**
 * This function is `packFree` with the packer `place`. `packFree` tells the search. Each layout strategy gives its own
 * packer, so the module of one strategy does not import the other packers.
 */
export function packFreeWith<T>(rects: Rect<T>[], outer: Rect<T>, options: FreeWidthOptions, place: Placer): FreeWidthResult<T> {
  const target = options.aspect ?? 1;
  const weight = options.aspectWeight ?? 1;
  const samples = samplesOf(options.samples);
  const ox = outer.position.x;
  const oy = outer.position.y;

  let itemArea = 0;
  let minWidth = 0;
  let rowWidth = 0;
  let whole = true;
  for (const r of rects) {
    whole &&= Number.isInteger(r.size.x) && (!r.locked || Number.isInteger(r.right() - ox));
    if (r.locked) {
      minWidth = Math.max(minWidth, r.right() - ox);
      continue;
    }
    if (!(r.size.x > 0 && r.size.y > 0)) continue;
    itemArea += r.area();
    minWidth = Math.max(minWidth, r.size.x);
    rowWidth += r.size.x;
  }
  for (const r of rects) if (r.locked) itemArea += r.area();
  const maxWidth = Math.max(minWidth, rowWidth);

  const tried: FreeWidthTry[] = [];
  const run = (width: number): FreeWidthTry => {
    // The counts of the moves come from the last run: the run with the best width
    clearMoves();
    Rect.resetPacked(rects);
    const box = new Rect<T>();
    box.position.setTo(outer.position);
    box.size.set(width, 0);
    box.fixedWidth = true;
    packSized(rects, box, options, place);
    const placed = Rect.packed(rects);
    const contentWidth = Math.max(0, Rect.maxRight(placed) - ox);
    const contentHeight = Math.max(0, Rect.maxBottom(placed) - oy);
    const area = contentWidth * contentHeight;
    const objective = area > 0 ? area * (1 + weight * aspectError(contentWidth, contentHeight, target)) : 0;
    const t = { width, contentWidth, contentHeight, objective };
    tried.push(t);
    return t;
  };

  // Whole sizes fill a width as they fill its floor. Thus the floor keeps each position whole, and it does not change the choice.
  // Two widths with the same floor need one pack
  const packs = new Map<number, FreeWidthTry>();
  const at = (width: number): FreeWidthTry => {
    const w = whole ? Math.floor(width + EPS) : width;
    const known = packs.get(w);
    if (known !== undefined) return known;
    const t = run(w);
    packs.set(w, t);
    return t;
  };

  // The first pass: widths on a log scale. The choice of the widths does not depend on the unit of the input.
  const widths: number[] = [];
  if (maxWidth > 0) {
    const ratio = maxWidth / minWidth;
    const count = ratio > 1 ? samples : 1;
    for (let i = 0; i < count; i++) widths.push(i > 0 && i === count - 1 ? maxWidth : minWidth * ratio ** (i / (samples - 1)));
  }
  let best: FreeWidthTry | undefined = undefined;
  let bestIndex = 0;
  for (const [i, w] of widths.entries()) {
    const t = at(w);
    if (isBetter(t, best)) {
      best = t;
      bestIndex = i;
    }
  }

  // The second pass: the widths between the two neighbours of the best width
  if (widths.length > 2) {
    const low = widths[Math.max(0, bestIndex - 1)]!;
    const high = widths[Math.min(widths.length - 1, bestIndex + 1)]!;
    const steps = Math.floor(samples / 2);
    for (let i = 1; i <= steps; i++) {
      const w = low + ((high - low) * i) / (steps + 1);
      const t = at(w);
      if (isBetter(t, best)) best = t;
    }
  }

  // The last run packs with the best width, so the positions of the rectangles are those of the best width
  const chosen = best === undefined ? undefined : run(best.width);
  tried.pop();
  const w = chosen?.contentWidth ?? 0;
  const h = chosen?.contentHeight ?? 0;
  if (!outer.fixedSize) outer.size.set(w, h);
  const area = w * h;
  return {
    outer,
    area,
    fill: area > 0 ? itemArea / area : 0,
    aspect: h > 0 ? w / h : 0,
    aspectError: aspectError(w, h, target),
    objective: chosen?.objective ?? 0,
    tried,
  };
}
