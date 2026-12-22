// The harmonic shelf of roadmap item k30 (docs/PACKER.md, "The harmonic shelf"): the online shelf with classes of width too, after Csirik 1997.
// A box does not move after it gets its place. No default uses it.

import type { PackInput, PackOutput, Placement } from "./contract.ts";
import { byRank } from "./frame.ts";
import { classOf } from "./shelf-online.ts";
import { sleatorRefusal } from "./sleator.ts";

/** The id of the stage in the trace of `shelfHarmonic`. */
export const SHELF_HARMONIC_STAGE = "shelf-harmonic";

/** The options of `shelfHarmonic`. */
export interface ShelfHarmonicOptions {
  /** The ratio of the heights of two classes that follow each other, more than 0 and less than 1. The default is `0.5`. */
  readonly r?: number;
  /** The count of the classes of width, a whole number of 2 or more. The default is `6`. */
  readonly classes?: number;
}

/** The result of `shelfHarmonic`. */
export interface ShelfHarmonicResult {
  /** The layout. Each item has a place, with no turn. */
  readonly output: PackOutput;
  /** The height of `output`: the sum of the heights of the shelves. */
  readonly height: number;
  /** The count of the shelves. */
  readonly shelves: number;
}

/** This function gives the reason that `shelfHarmonic` refuses an input, or `null` when it accepts the input. It accepts the same inputs as `sleatorStrip`. */
export function shelfHarmonicRefusal(input: PackInput): string | null {
  return sleatorRefusal(input);
}

/**
 * This function packs a strip online: each item takes a place in the reading order, and no later item changes it.
 * It throws a `RangeError` for an input that `shelfHarmonicRefusal` refuses, and for an option out of range.
 *
 * 1. An item of height `h` has the height class `k` with `r^(k+1) < h <= r^k`, as in `shelfOnline`. The shelf has the height `r^k`.
 * 2. An item of width `w` in a strip of width `W` has the width class `j` with `W / (j + 1) < w <= W / j`. Each narrower item has the last class.
 * 3. Each pair of classes has one open shelf. The item goes on that shelf if it fits. Otherwise it opens a new shelf on top.
 *
 * A closed shelf of the class `j` holds `j` items, so more than half of its width is full. A closed shelf of the last class is full to more than `1 - 1 / classes`.
 * Thus the height is less than `2 / r` times the area over the width, plus `classes * hmax / (r (1 - r))`. Csirik 1997 gives the asymptotic ratio `1.69 / r` for many classes.
 * The function keeps one shelf for each pair of classes, so its memory does not grow with the count of items.
 */
export function shelfHarmonic(input: PackInput, options: ShelfHarmonicOptions = {}): ShelfHarmonicResult {
  const reason = shelfHarmonicRefusal(input);
  if (reason !== null) throw new RangeError(`shelfHarmonic: ${reason}`);
  const { r = 0.5, classes = 6 } = options;
  if (!(r > 0 && r < 1)) throw new RangeError(`shelfHarmonic: r must be more than 0 and less than 1, not ${r}`);
  if (!Number.isInteger(classes) || classes < 2) throw new RangeError(`shelfHarmonic: the count of classes ${classes} is not a whole number of 2 or more`);
  const width = input.container.w!;
  const open = new Map<string, { readonly y: number; used: number }>();
  const places = new Map<string, Placement>();
  let top = 0;
  let count = 0;
  for (const item of byRank(input.items)) {
    const k = classOf(item.h, r);
    const j = Math.min(classes, Math.floor(width / item.w));
    const key = `${k} ${j}`;
    let shelf = open.get(key);
    if (shelf === undefined || shelf.used + item.w > width) {
      shelf = { y: top, used: 0 };
      open.set(key, shelf);
      top += r ** k;
      count += 1;
    }
    places.set(item.id, { id: item.id, x: shelf.used, y: shelf.y });
    shelf.used += item.w;
  }
  const output: PackOutput = {
    placements: input.items.map((item) => places.get(item.id)!),
    overflow: [],
    size: { w: width, h: top },
    moved: [],
    trace: [{ id: SHELF_HARMONIC_STAGE, measures: { "pack.shelf.count": count, "pack.shelf.open": open.size } }],
  };
  return { output, height: top, shelves: count };
}
