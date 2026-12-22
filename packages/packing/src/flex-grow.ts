// The flexbox wrap with grow of `docs/research/CATALOG.md` (roadmap item k28): rows in the reading order, and boxes that take the space that is left.
// A box takes space only when its `resize` lets it be wider. The function is standalone, and no default uses it.

import { sizeBoundsOf } from "@mark1russell7/layout-contract";
import { marginOf, type Item, type PackInput, type PackOutput, type Placement } from "./contract.ts";
import { byRank } from "./frame.ts";

/** The id of the stage in the trace of `flexWrapGrow`. */
export const FLEX_GROW_STAGE = "flex-wrap-grow";

/** The share of the free space that a box gets: `equal` gives each box one share, and `width` gives each box its width. */
export type FlexGrowShare = "equal" | "width";

/** The options of `flexWrapGrow`. */
export interface FlexWrapGrowOptions {
  /** The share of each box in the free space of its row, as the `flex-grow` of CSS. The default is `equal`. */
  readonly share?: FlexGrowShare;
  /** With `false`, the last row keeps the widths of its boxes. The default is `true`, as in CSS. */
  readonly growLast?: boolean;
}

/** The result of `flexWrapGrow`. */
export interface FlexWrapGrowResult {
  /** The layout. A placement has `w` and `h` only when its box has a new size. */
  readonly output: PackOutput;
  /** The count of the rows. */
  readonly rows: number;
  /** The free width of each row from the top, after the boxes of the row grow. */
  readonly free: readonly number[];
}

/**
 * This function gives the reason that `flexWrapGrow` refuses an input, or `null` when it accepts the input.
 * The container is a rectangle strip of a fixed width with no inset, no obstacle and no `pairGaps`.
 * Each item is a rectangle with no lock, and it fits the width with its margins.
 */
export function flexWrapGrowRefusal(input: PackInput): string | null {
  const { container, items } = input;
  if (container.fixed !== "width") return "the container is not a strip of a fixed width";
  const width = container.w;
  if (width === undefined || !(width > 0) || !Number.isFinite(width)) return "the strip needs a positive finite width";
  if (container.shape !== undefined) return "the strip has a shape";
  if ((container.inset ?? 0) !== 0) return "the strip has an inset";
  if ((input.obstacles?.length ?? 0) > 0) return "the input has obstacles";
  if ((input.pairGaps?.length ?? 0) > 0) return "the input has pair gaps";
  const gap = input.gap ?? 0;
  if (!(gap >= 0) || !Number.isFinite(gap)) return "the gap is not finite or is less than 0";
  for (const item of items) {
    if (!(item.w > 0 && item.h > 0) || !Number.isFinite(item.w) || !Number.isFinite(item.h)) return `item ${item.id} needs positive finite sizes`;
    if (item.shape !== undefined) return `item ${item.id} has a shape`;
    if (item.locked === true) return `item ${item.id} is locked`;
    if (outerWidth(item) > width) return `item ${item.id} is wider than the strip`;
  }
  return null;
}

/** This function gives the width of an item with its margins. */
function outerWidth(item: Item): number {
  const m = marginOf(item);
  return item.w + m.left + m.right;
}

/** This function gives the largest width of an item. An item that keeps its aspect also stops at its largest height. */
function widest(item: Item): number {
  const b = sizeBoundsOf(item);
  const most = b.aspect === "keep" ? Math.min(b.maxW, (b.maxH * item.w) / item.h) : b.maxW;
  return Math.max(item.w, most);
}

/**
 * This function gives the widths of the boxes of one row after they grow, with the flexible lengths of CSS.
 * Each open box gets its share of the free space. A box over its largest width stops there, and the other boxes share the rest.
 */
function grow(row: readonly Item[], free: number, share: FlexGrowShare): number[] {
  const widths = row.map((item) => item.w);
  let open = row.map((_, i) => i).filter((i) => widest(row[i]!) > row[i]!.w);
  let left = free;
  while (open.length > 0 && left > 0) {
    const weightOf = (i: number): number => (share === "equal" ? 1 : row[i]!.w);
    const total = open.reduce((sum, i) => sum + weightOf(i), 0);
    const over = open.filter((i) => row[i]!.w + (left * weightOf(i)) / total >= widest(row[i]!));
    if (over.length === 0) {
      for (const i of open) widths[i] = row[i]!.w + (left * weightOf(i)) / total;
      break;
    }
    for (const i of over) {
      widths[i] = widest(row[i]!);
      left -= widths[i]! - row[i]!.w;
    }
    open = open.filter((i) => !over.includes(i));
  }
  return widths;
}

/**
 * This function packs a strip into rows in the reading order, and lets the boxes take the free width of their row.
 * It is `flex-wrap: wrap` of CSS with a `flex-grow` for each box that can be wider.
 * It throws a `RangeError` for an input that `flexWrapGrowRefusal` refuses.
 *
 * 1. The items take the reading order of `byRank`. A row takes the next box while the box fits the width with its gap and its margins.
 * 2. The free width of a row goes to the boxes that `resize` lets be wider. The option `share` gives the part of each box.
 * 3. A box stops at its `maxW`. Its unused part goes to the other boxes of the row.
 * 4. A box with the aspect `keep` gets a new height in the same ratio, and it stops at its `maxH` too. Each other box keeps its height.
 * 5. The height of a row is its tallest box after step 4. The next row starts one gap under it.
 *
 * The breaks of the rows do not change when the boxes grow. Thus an input with no `resize` gives the rows of the greedy shelf in the reading order.
 * The function has no search and no seed.
 *
 * @example
 * ```ts
 * const items = [{ id: "a", w: 4, h: 2, resize: { maxW: 9 } }, { id: "b", w: 3, h: 2 }];
 * const { output } = flexWrapGrow({ container: { fixed: "width", w: 10 }, items });
 * // The box "a" has the width 7, and the row has no free width.
 * ```
 */
export function flexWrapGrow(input: PackInput, options: FlexWrapGrowOptions = {}): FlexWrapGrowResult {
  const reason = flexWrapGrowRefusal(input);
  if (reason !== null) throw new RangeError(`flexWrapGrow: ${reason}`);
  const share = options.share ?? "equal";
  if (share !== "equal" && share !== "width") throw new RangeError(`flexWrapGrow: the share ${String(share)} is not equal or width`);
  const width = input.container.w!;
  const gap = input.gap ?? 0;

  const rows: Item[][] = [];
  let used = 0;
  for (const item of byRank(input.items)) {
    const w = outerWidth(item);
    const row = rows.at(-1);
    if (row !== undefined && used + gap + w <= width) {
      row.push(item);
      used += gap + w;
    } else {
      rows.push([item]);
      used = w;
    }
  }

  const places = new Map<string, Placement>();
  const free: number[] = [];
  let top = 0;
  let grown = 0;
  let taken = 0;
  for (const [at, row] of rows.entries()) {
    const spare = Math.max(0, width - row.reduce((sum, item) => sum + outerWidth(item), 0) - gap * (row.length - 1));
    const stay = options.growLast === false && at === rows.length - 1;
    const widths = stay ? row.map((item) => item.w) : grow(row, spare, share);
    let x = 0;
    let tallest = 0;
    for (const [i, item] of row.entries()) {
      const m = marginOf(item);
      const w = widths[i]!;
      const h = item.resize?.aspect === "keep" ? (item.h * w) / item.w : item.h;
      const resized = w > item.w;
      if (resized) grown += 1;
      taken += w - item.w;
      places.set(item.id, { id: item.id, x: x + m.left, y: top + m.top, ...(resized ? { w, h } : {}) });
      x += m.left + w + m.right + gap;
      tallest = Math.max(tallest, m.top + h + m.bottom);
    }
    free.push(Math.max(0, spare - widths.reduce((sum, w, i) => sum + w - row[i]!.w, 0)));
    top += tallest + (at < rows.length - 1 ? gap : 0);
  }
  const output: PackOutput = {
    placements: input.items.map((item) => places.get(item.id)!),
    overflow: [],
    size: { w: width, h: top },
    moved: [],
    trace: [{ id: FLEX_GROW_STAGE, measures: { "pack.flex.rows": rows.length, "pack.flex.grown": grown, "pack.flex.taken": taken } }],
  };
  return { output, rows: rows.length, free };
}
