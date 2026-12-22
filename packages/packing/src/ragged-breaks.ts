// The line breaking of boxes of roadmap item k29 (docs/PACKER.md, "The breaks with the least raggedness"): rows in the reading order,
// with the least sum of the squared free widths. The method is the line breaking of Knuth 1981 for boxes of one fixed size. No default uses it.

import type { Item, PackInput, PackOutput, Placement } from "./contract.ts";
import { byRank } from "./frame.ts";
import { sleatorRefusal } from "./sleator.ts";

/** The id of the stage in the trace of `raggedBreaks`. */
export const RAGGED_BREAKS_STAGE = "ragged-breaks";

/** The result of `raggedBreaks`. */
export interface RaggedBreaksResult {
  /** The layout. Each item has a place, with no turn. */
  readonly output: PackOutput;
  /** The height of `output`: the sum of the heights of the rows. */
  readonly height: number;
  /** The free width of each row from the top. */
  readonly free: readonly number[];
  /** The sum of the squared free widths of all the rows but the last one. */
  readonly raggedness: number;
}

/**
 * This function breaks an order into runs that fit a width, with the least sum of a cost over the runs.
 * The cost gets the used width of a run, its tallest item, and `true` for a run that ends the order. On a tie, the run with the later start wins.
 */
export function breakRuns(order: readonly Item[], width: number, cost: (used: number, tallest: number, last: boolean) => number): Item[][] {
  const n = order.length;
  const best = new Array<number>(n + 1).fill(Number.POSITIVE_INFINITY);
  const start = new Array<number>(n + 1).fill(0);
  best[0] = 0;
  for (let i = 0; i < n; i++) {
    let used = 0;
    let tallest = 0;
    for (let j = i; j < n; j++) {
      const item = order[j]!;
      if (j > i && used + item.w > width) break;
      used += item.w;
      tallest = Math.max(tallest, item.h);
      const total = best[i]! + cost(used, tallest, j === n - 1);
      if (total <= best[j + 1]!) {
        best[j + 1] = total;
        start[j + 1] = i;
      }
    }
  }
  const runs: Item[][] = [];
  for (let end = n; end > 0; end = start[end]!) runs.push(order.slice(start[end]!, end));
  return runs.reverse();
}

/** This function gives the reason that `raggedBreaks` refuses an input, or `null` when it accepts the input. It accepts the same inputs as `sleatorStrip`. */
export function raggedBreaksRefusal(input: PackInput): string | null {
  return sleatorRefusal(input);
}

/**
 * This function packs a strip into rows that keep the reading order, with the most even right edge.
 * It throws a `RangeError` for an input that `raggedBreaksRefusal` refuses.
 *
 * 1. The items take the reading order of `byRank`. A row is a run of the order that fits the width.
 * 2. The cost of a row is the square of its free width. The last row has no cost.
 * 3. A dynamic program examines each run that fits. Thus no other way to break the order has a smaller sum of the costs.
 * 4. Each row starts at the left side, under the tallest item of the row above it.
 *
 * The greedy shelf fills each row as far as it can, and leaves a large hole before each wide item. This function moves some of that hole to the rows before it.
 * Its height can be more than the height of the greedy shelf, because the cost does not read the heights. Use `shelfBreaks` for the least height.
 *
 * @example
 * ```ts
 * const { output, raggedness } = raggedBreaks({ container: { fixed: "width", w: 10 }, items });
 * ```
 */
export function raggedBreaks(input: PackInput): RaggedBreaksResult {
  const reason = raggedBreaksRefusal(input);
  if (reason !== null) throw new RangeError(`raggedBreaks: ${reason}`);
  const width = input.container.w!;
  const runs = breakRuns(byRank(input.items), width, (used, _tallest, last) => (last ? 0 : (width - used) ** 2));
  const places = new Map<string, Placement>();
  const free: number[] = [];
  let top = 0;
  for (const run of runs) {
    let x = 0;
    for (const item of run) {
      places.set(item.id, { id: item.id, x, y: top });
      x += item.w;
    }
    free.push(width - x);
    top += Math.max(...run.map((item) => item.h));
  }
  const raggedness = free.slice(0, -1).reduce((sum, f) => sum + f * f, 0);
  const output: PackOutput = {
    placements: input.items.map((item) => places.get(item.id)!),
    overflow: [],
    size: { w: width, h: top },
    moved: [],
    trace: [{ id: RAGGED_BREAKS_STAGE, measures: { "pack.rows.count": runs.length, "pack.rows.raggedness": raggedness } }],
  };
  return { output, height: top, free, raggedness };
}
