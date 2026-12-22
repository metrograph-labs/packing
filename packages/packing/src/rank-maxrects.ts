// The max-rects with a cost of the order of roadmap item k31 (docs/PACKER.md, "The max-rects with a cost of the order").
// It is an idea of this project: the order of the boxes is in the score of a place. No default uses it.

import type { PackInput, PackOutput, Placement } from "./contract.ts";
import { byRank } from "./frame.ts";
import { cut } from "./maxrects.ts";
import { readsBefore } from "./measures.ts";
import { sleatorRefusal } from "./sleator.ts";

/** The id of the stage in the trace of `rankMaxRects`. */
export const RANK_MAXRECTS_STAGE = "rank-maxrects";

/** The options of `rankMaxRects`. */
export interface RankMaxRectsOptions {
  /** The cost of a place that is in the wrong order with each placed box, in mean heights of a box. The default is `20`. With `0`, the function gives the bottom-left rule. */
  readonly weight?: number;
}

/** The result of `rankMaxRects`. */
export interface RankMaxRectsResult {
  /** The layout. Each item has a place, with no turn. */
  readonly output: PackOutput;
  /** The height of `output`. */
  readonly height: number;
}

/** This function gives the reason that `rankMaxRects` refuses an input, or `null` when it accepts the input. It accepts the same inputs as `sleatorStrip`. */
export function rankMaxRectsRefusal(input: PackInput): string | null {
  return sleatorRefusal(input);
}

/**
 * This function packs a strip with the free rectangles of max-rects, and puts the reading order into the score of a place.
 * It throws a `RangeError` for an input that `rankMaxRectsRefusal` refuses, and for a weight below 0.
 *
 * 1. The boxes take their turns from the tallest one, as in the strategy `maxrects`.
 * 2. Each free rectangle offers the place at its top left corner.
 * 3. The score of a place is its lower edge, plus `weight` mean heights times a share. That share is the placed boxes in the wrong order with it.
 * 4. The least score wins, and then the place on the left.
 *
 * A pair of boxes is in the wrong order when the box of the higher rank reads before the other one, as `pack.order.inversions` counts it.
 * The turns from the tallest box set most of the order, so the weight removes only a part of the wrong pairs.
 * The cost is one read of the placed boxes for each free rectangle, so the function is slower than `maxrects`.
 */
export function rankMaxRects(input: PackInput, options: RankMaxRectsOptions = {}): RankMaxRectsResult {
  const reason = rankMaxRectsRefusal(input);
  if (reason !== null) throw new RangeError(`rankMaxRects: ${reason}`);
  const { weight = 20 } = options;
  if (!(weight >= 0)) throw new RangeError(`rankMaxRects: the weight ${weight} is not 0 or more`);
  const width = input.container.w!;
  const order = byRank(input.items).map((item, rank) => ({ item, rank }));
  const total = order.reduce((sum, { item }) => sum + item.h, 0);
  const unit = (weight * total) / Math.max(1, order.length);
  const minW = Math.min(...order.map(({ item }) => item.w));
  const minH = Math.min(...order.map(({ item }) => item.h));
  let free = [{ x0: 0, y0: 0, x1: width, y1: total }];
  const placed: { x: number; y: number; h: number; rank: number }[] = [];
  const places = new Map<string, Placement>();
  let height = 0;
  for (const { item, rank } of order.toSorted((a, b) => b.item.h - a.item.h || a.rank - b.rank)) {
    let best: { x: number; y: number; score: number } | undefined;
    for (const f of free) {
      if (f.x0 + item.w > f.x1 || f.y0 + item.h > f.y1) continue;
      let score = f.y0 + item.h;
      if (unit > 0 && placed.length > 0 && (best === undefined || score <= best.score)) {
        const box = { x: f.x0, y: f.y0, h: item.h };
        let wrong = 0;
        for (const p of placed) if (p.rank < rank ? readsBefore(box, p) : readsBefore(p, box)) wrong += 1;
        score += (unit * wrong) / placed.length;
      }
      if (best === undefined || score < best.score || (score === best.score && f.x0 < best.x)) best = { x: f.x0, y: f.y0, score };
    }
    // The start rectangle has the sum of the heights, so a rectangle over the full width always has room
    const { x, y } = best!;
    places.set(item.id, { id: item.id, x, y });
    placed.push({ x, y, h: item.h, rank });
    height = Math.max(height, y + item.h);
    free = cut(free, { x0: x, y0: y, x1: x + item.w, y1: y + item.h }, minW, minH).free;
  }
  const output: PackOutput = {
    placements: input.items.map((item) => places.get(item.id)!),
    overflow: [],
    size: { w: width, h: height },
    moved: [],
    trace: [{ id: RANK_MAXRECTS_STAGE, measures: { "pack.order.weight": weight } }],
  };
  return { output, height };
}
