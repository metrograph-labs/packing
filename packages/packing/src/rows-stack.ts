// The line breaking with a fill of roadmap item k31 (docs/PACKER.md, "The breaks with a fill in the row"): the breaks of `raggedBreaks`, where a low box can have the next box under it.
// It is an idea of this project. No default uses it.

import type { Item, PackInput, PackOutput, Placement } from "./contract.ts";
import { byRank } from "./frame.ts";
import { sleatorRefusal } from "./sleator.ts";

/** The id of the stage in the trace of `rowsStack`. */
export const ROWS_STACK_STAGE = "rows-stack";

/** The result of `rowsStack`. */
export interface RowsStackResult {
  /** The layout. Each item has a place, with no turn. */
  readonly output: PackOutput;
  /** The height of `output`: the sum of the heights of the rows. */
  readonly height: number;
  /** The count of the boxes that are under a box of their row. */
  readonly stacked: number;
}

/** A column of a row: its boxes from the top, its width and its height. */
interface Column {
  readonly items: Item[];
  w: number;
  h: number;
}

/** This function gives the reason that `rowsStack` refuses an input, or `null` when it accepts the input. It accepts the same inputs as `sleatorStrip`. */
export function rowsStackRefusal(input: PackInput): string | null {
  return sleatorRefusal(input);
}

/** This function puts a run of boxes into columns of a height limit, so that each box reads before the next one. */
function columnsOf(run: readonly Item[], limit: number): Column[] {
  const columns: Column[] = [];
  const start = (item: Item): void => {
    const last = columns.at(-1);
    // A box at the top of a new column reads after the box on its left only when it goes below the top of that box
    if (last !== undefined && last.items.length > 1 && item.h <= last.h - last.items.at(-1)!.h) {
      const under = last.items.pop()!;
      last.h -= under.h;
      last.w = Math.max(...last.items.map((i) => i.w));
      start(under);
    }
    columns.push({ items: [item], w: item.w, h: item.h });
  };
  for (const item of run) {
    const last = columns.at(-1);
    if (last !== undefined && item.w <= last.w && last.h + item.h <= limit) {
      last.items.push(item);
      last.h += item.h;
    } else start(item);
  }
  return columns;
}

/**
 * This function packs a strip into rows that keep the reading order. A low box can have the next box under it.
 * It throws a `RangeError` for an input that `rowsStackRefusal` refuses.
 *
 * 1. A row is a run of the reading order. Its height is the height of its tallest box.
 * 2. In the row, a box goes under the box before it if it is not wider and the two fit the height. Otherwise, it starts a new column at the right side.
 * 3. A box that reads before the box on its left takes that box out of its column. Thus each box still reads before the next box of the order.
 * 4. A dynamic program gives the breaks with the least sum of the squared free widths, as `raggedBreaks` does. The last row has no cost. On a tie, the less high layout wins.
 *
 * No box comes from another row. The fill of the `rows` strategy takes boxes of later rows, and that breaks the order.
 */
export function rowsStack(input: PackInput): RowsStackResult {
  const reason = rowsStackRefusal(input);
  if (reason !== null) throw new RangeError(`rowsStack: ${reason}`);
  const width = input.container.w!;
  const order = byRank(input.items);
  const n = order.length;
  const best = new Array<number>(n + 1).fill(Number.POSITIVE_INFINITY);
  const back: { from: number; columns: Column[] }[] = [];
  const heights = new Array<number>(n + 1).fill(0);
  best[0] = 0;
  for (let i = 0; i < n; i++) {
    let tallest = 0;
    for (let j = i; j < n; j++) {
      tallest = Math.max(tallest, order[j]!.h);
      const columns = columnsOf(order.slice(i, j + 1), tallest);
      const used = columns.reduce((sum, c) => sum + c.w, 0);
      if (used > width) break;
      const total = best[i]! + (j === n - 1 ? 0 : (width - used) ** 2);
      const height = heights[i]! + tallest;
      if (total < best[j + 1]! || (total === best[j + 1]! && height < heights[j + 1]!)) {
        best[j + 1] = total;
        heights[j + 1] = height;
        back[j + 1] = { from: i, columns };
      }
    }
  }
  const rows: Column[][] = [];
  for (let end = n; end > 0; end = back[end]!.from) rows.push(back[end]!.columns);
  rows.reverse();
  const places = new Map<string, Placement>();
  let top = 0;
  let stacked = 0;
  for (const columns of rows) {
    let x = 0;
    for (const column of columns) {
      let y = top;
      for (const item of column.items) {
        places.set(item.id, { id: item.id, x, y });
        y += item.h;
      }
      stacked += column.items.length - 1;
      x += column.w;
    }
    top += Math.max(...columns.map((c) => c.h));
  }
  const output: PackOutput = {
    placements: input.items.map((item) => places.get(item.id)!),
    overflow: [],
    size: { w: width, h: top },
    moved: [],
    trace: [{ id: ROWS_STACK_STAGE, measures: { "pack.rows.count": rows.length, "pack.rows.stacked": stacked } }],
  };
  return { output, height: top, stacked };
}
