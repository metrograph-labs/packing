// The shelf with a look-ahead of roadmap item k31 (docs/PACKER.md, "The shelf with a look-ahead"): a row can take some boxes before their turn.
// It is an idea of this project, between the shelf of the input order and the shelf of a knapsack. No default uses it.

import type { Item, PackInput, PackOutput, Placement } from "./contract.ts";
import { byRank } from "./frame.ts";
import { sleatorRefusal } from "./sleator.ts";

/** The id of the stage in the trace of `shelfLookahead`. */
export const SHELF_LOOKAHEAD_STAGE = "shelf-lookahead";

/** The most sets of one row that `shelfLookahead` examines. */
const SETS = 4096;

/** The options of `shelfLookahead`. */
export interface ShelfLookaheadOptions {
  /** The size of the window, a whole number of 1 or more. A row can leave at most `k - 1` boxes for a later row. The default is `4`, and `1` gives the shelf of the input order. */
  readonly k?: number;
  /** The cost of each box that a row leaves for a later row, in the units of the score. The default is `0.02`. */
  readonly cost?: number;
}

/** The result of `shelfLookahead`. */
export interface ShelfLookaheadResult {
  /** The layout. Each item has a place, with no turn. */
  readonly output: PackOutput;
  /** The height of `output`. */
  readonly height: number;
  /** The count of the boxes that a row left for a later row. A box counts for each row that left it. */
  readonly left: number;
}

/** This function gives the reason that `shelfLookahead` refuses an input, or `null` when it accepts the input. It accepts the same inputs as `sleatorStrip`. */
export function shelfLookaheadRefusal(input: PackInput): string | null {
  return sleatorRefusal(input);
}

/** This function gives the best row of an order: the indexes of its boxes. The first box is always in the row. */
function bestRow(order: readonly Item[], width: number, k: number, cost: number): number[] {
  let best: number[] = [0];
  let bestScore = Number.NEGATIVE_INFINITY;
  let sets = 0;
  const chosen: number[] = [];
  const visit = (at: number, used: number, area: number, tallest: number, skipped: number, inside: number): void => {
    if (sets >= SETS) return;
    // `inside` counts the boxes that the row leaves before its last box. Only those boxes lose their turn
    if (chosen.length > 0 && chosen[chosen.length - 1] === at - 1) {
      sets += 1;
      const score = used / width + area / (width * tallest) - cost * inside;
      if (score > bestScore) {
        bestScore = score;
        best = [...chosen];
      }
    }
    const item = order[at];
    if (item === undefined) return;
    if (chosen.length === 0 || used + item.w <= width) {
      chosen.push(at);
      visit(at + 1, used + item.w, area + item.w * item.h, Math.max(tallest, item.h), skipped, skipped);
      chosen.pop();
    }
    if (chosen.length > 0 && skipped < k - 1) visit(at + 1, used, area, tallest, skipped + 1, inside);
  };
  visit(0, 0, 0, 0, 0, 0);
  return best;
}

/**
 * This function packs a strip into rows near the reading order. A row can leave a few boxes when that gives a fuller row.
 * It throws a `RangeError` for an input that `shelfLookaheadRefusal` refuses, and for an option out of range.
 *
 * 1. A row starts with the first box that has no place, so each box gets a place after a small count of rows.
 * 2. The row reads the next boxes in the reading order. It takes a box or leaves it, and it leaves at most `k - 1` boxes.
 * 3. The score of a row is its used share of the width plus its fill. Each box that it leaves behind a later box takes `cost` off. The best score wins.
 * 4. The boxes of a row keep the reading order from the left to the right.
 *
 * With `k = 1`, no box leaves its turn. A row then ends at the first box that does not fit, or before a tall box that makes the row less full.
 * A search of all the sets is small for a small `k`. It stops at 4096 sets for one row, thus a large `k` is a heuristic.
 */
export function shelfLookahead(input: PackInput, options: ShelfLookaheadOptions = {}): ShelfLookaheadResult {
  const reason = shelfLookaheadRefusal(input);
  if (reason !== null) throw new RangeError(`shelfLookahead: ${reason}`);
  const { k = 4, cost = 0.02 } = options;
  if (!Number.isInteger(k) || k < 1) throw new RangeError(`shelfLookahead: the window ${k} is not a whole number of 1 or more`);
  if (!(cost >= 0)) throw new RangeError(`shelfLookahead: the cost ${cost} is not 0 or more`);
  const width = input.container.w!;
  const places = new Map<string, Placement>();
  let rest = byRank(input.items);
  let top = 0;
  let rows = 0;
  let left = 0;
  while (rest.length > 0) {
    const row = new Set(bestRow(rest, width, k, cost));
    const last = Math.max(...row);
    let x = 0;
    let tallest = 0;
    for (const at of row) {
      const item = rest[at]!;
      places.set(item.id, { id: item.id, x, y: top });
      x += item.w;
      tallest = Math.max(tallest, item.h);
    }
    left += last + 1 - row.size;
    rest = rest.filter((_, at) => !row.has(at));
    top += tallest;
    rows += 1;
  }
  const output: PackOutput = {
    placements: input.items.map((item) => places.get(item.id)!),
    overflow: [],
    size: { w: width, h: top },
    moved: [],
    trace: [{ id: SHELF_LOOKAHEAD_STAGE, measures: { "pack.rows.count": rows, "pack.rows.left": left } }],
  };
  return { output, height: top, left };
}
