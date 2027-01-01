import { hubBreadthFirstOrder } from "@mark1russell7/collections/graph";
import type { PackLink } from "@mark1russell7/layout-contract";
import type { Rect } from "./rect.ts";

/**
 * An order of the rectangles before the packing. The order changes the layout much. `input` keeps the order of
 * the array of the caller: the row packing then fills no gaps, so its rows read in that order.
 *
 * - The keys `perimeter-desc`, `long-side-desc`, `short-side-desc`, `side-diff-desc` and `ratio-desc` come from
 *   Jylänki 2010 (roadmap item k210). `diagonal-desc` sorts by the length of the diagonal.
 * - `height-width-desc`, `long-short-desc` and `short-long-desc` have two keys. The second key orders the items with an equal first key.
 * - Each key of a sort order gives the item with the larger key first. Equal keys keep the input order.
 */
export type SortOrder =
  | "height-desc"
  | "height-asc"
  | "width-desc"
  | "area-desc"
  | "perimeter-desc"
  | "long-side-desc"
  | "short-side-desc"
  | "side-diff-desc"
  | "ratio-desc"
  | "diagonal-desc"
  | "height-width-desc"
  | "long-short-desc"
  | "short-long-desc"
  | "input";

/** This constant lists each sort order. The first one is the default. */
export const SORT_ORDERS: readonly SortOrder[] = [
  "height-desc",
  "height-asc",
  "width-desc",
  "area-desc",
  "perimeter-desc",
  "long-side-desc",
  "short-side-desc",
  "side-diff-desc",
  "ratio-desc",
  "diagonal-desc",
  "height-width-desc",
  "long-short-desc",
  "short-long-desc",
  "input",
];

/**
 * A change of the direction or of the tie-break of a sort order (roadmap item k210).
 *
 * - `reverse` gives the item with the smaller key first. Equal keys keep the input order, so the result is not the reversed list.
 * - `tie-area` puts the larger area first when the keys are equal. Then equal areas keep the input order.
 * - `reverse-tie-area` does both: the smaller key first, and the larger area first when the keys are equal.
 *
 * A tie-break by the id has no value here. It is the input order of items that the caller sorts by their id.
 */
export type OrderRule = "reverse" | "tie-area" | "reverse-tie-area";

/** This constant lists each order rule. The first one is the default of the stage `order-rule` of `packSpace`. */
export const ORDER_RULES: readonly OrderRule[] = ["reverse", "tie-area", "reverse-tie-area"];

/** A sort order that has a key. `input` has none, so no rule changes it. */
export type KeyedOrder = Exclude<SortOrder, "input">;

/** A sort order with an order rule, for example `area-desc:reverse` for the smallest area first. */
export type RuledOrder = `${KeyedOrder}:${OrderRule}`;

/** The parts of a sort order: its key and its rule. A sort order of `SORT_ORDERS` has no rule. */
export interface OrderParts {
  readonly order: SortOrder;
  readonly rule: OrderRule | undefined;
}

/**
 * This function gives the parts of a sort order.
 *
 * @throws RangeError for an order that is not in `SORT_ORDERS`, for a rule that is not in `ORDER_RULES`, and for `input` with a rule.
 */
export function orderParts(order: SortOrder | RuledOrder): OrderParts {
  const [key = "", rule, ...rest] = order.split(":");
  const known = (SORT_ORDERS as readonly string[]).includes(key) && rest.length === 0;
  if (!known || (rule !== undefined && (key === "input" || !(ORDER_RULES as readonly string[]).includes(rule)))) throw new RangeError(`${order} is not a sort order.`);
  return { order: key as SortOrder, rule: rule as OrderRule | undefined };
}

/** The key of each sort order from the width `w` and the height `h`. The item with the larger key comes first. */
const KEYS: Readonly<Record<SortOrder, (w: number, h: number) => number>> = {
  "height-desc": (_w, h) => h,
  "height-asc": (_w, h) => -h,
  "width-desc": (w) => w,
  "area-desc": (w, h) => w * h,
  "perimeter-desc": (w, h) => w + h,
  "long-side-desc": (w, h) => Math.max(w, h),
  "short-side-desc": (w, h) => Math.min(w, h),
  "side-diff-desc": (w, h) => Math.abs(w - h),
  "ratio-desc": (w, h) => (Math.min(w, h) > 0 ? Math.max(w, h) / Math.min(w, h) : Number.MAX_VALUE),
  "diagonal-desc": (w, h) => w * w + h * h,
  "height-width-desc": (_w, h) => h,
  "long-short-desc": (w, h) => Math.max(w, h),
  "short-long-desc": (w, h) => Math.min(w, h),
  input: () => 0,
};

/** The second key of each order with two keys. The item with the larger second key comes first. */
const SECOND_KEYS: Readonly<Partial<Record<SortOrder, (w: number, h: number) => number>>> = {
  "height-width-desc": (w) => w,
  "long-short-desc": (w, h) => Math.min(w, h),
  "short-long-desc": (w, h) => Math.max(w, h),
};

/** The width and the height of a box */
export interface BoxSize {
  readonly w: number;
  readonly h: number;
}

/** This function gives the comparator of the sizes of a sort order without a rule. */
function compareKeys(order: SortOrder): (a: BoxSize, b: BoxSize) => number {
  const key = KEYS[order];
  const second = SECOND_KEYS[order];
  if (second === undefined) return (a, b) => key(b.w, b.h) - key(a.w, a.h);
  return (a, b) => key(b.w, b.h) - key(a.w, a.h) || second(b.w, b.h) - second(a.w, a.h);
}

/** This function gives the comparator of the sizes of a sort order. A reversed order of two keys turns the two keys. */
function compareSizes(order: SortOrder | RuledOrder): (a: BoxSize, b: BoxSize) => number {
  const parts = orderParts(order);
  const keys = compareKeys(parts.order);
  if (parts.rule === undefined) return keys;
  const compare = parts.rule === "tie-area" ? keys : (a: BoxSize, b: BoxSize): number => keys(b, a);
  return parts.rule === "reverse" ? compare : (a, b) => compare(a, b) || b.w * b.h - a.w * a.h;
}

/**
 * This function gives the key of a sort order for a box of the width `w` and the height `h`. The item with the larger key
 * comes first. The key of `input` is 0 for each box. The key of `ratio-desc` is the longer side over the shorter side, and
 * `Number.MAX_VALUE` for a side of 0. The keys of `perimeter-desc` and `diagonal-desc` keep the order of the perimeter
 * and of the diagonal: they are `w + h` and `w * w + h * h`. An order with two keys gives its first key.
 * A reversed order gives the key with the other sign.
 */
export function sortKey(order: SortOrder | RuledOrder, w: number, h: number): number {
  const parts = orderParts(order);
  const key = KEYS[parts.order](w, h);
  return parts.rule === undefined || parts.rule === "tie-area" ? key : -key;
}

/** This function gives the comparator of a sort order. The sort is stable, so `input` and equal keys keep the order. */
export function compareRects(order: SortOrder | RuledOrder): <T>(a: Rect<T>, b: Rect<T>) => number {
  const compare = compareSizes(order);
  return (a, b) => compare({ w: a.size.x, h: a.size.y }, { w: b.size.x, h: b.size.y });
}

/**
 * This function gives items in a window order (the idea `new-rank-window`, roadmap item k31). Each step takes the tallest
 * of the next `window` items that remain, and the first of them on a tie. A `window` of 1 keeps the input order, and a
 * `window` of the item count gives the sort `height-desc`. No item comes more than `window - 1` places before its input
 * place. The function does not change its argument.
 *
 * @throws RangeError for a `window` that is not a whole number above 0.
 */
export function windowOrder<T extends { readonly h: number }>(items: readonly T[], window: number): T[] {
  if (!Number.isInteger(window) || window < 1) throw new RangeError("A window is a whole number above 0.");
  const left = items.slice();
  const out: T[] = [];
  while (left.length > 0) {
    let best = 0;
    for (let i = 1; i < Math.min(window, left.length); i++) if (left[i]!.h > left[best]!.h) best = i;
    out.push(left.splice(best, 1)[0]!);
  }
  return out;
}

/**
 * A link between two items: the `PackLink` of `@mark1russell7/layout-contract`. `a` and `b` are indexes into the
 * array of the items. The weight is a finite number above 0. The default weight is 1.
 */
export type ItemLink = PackLink;

/**
 * An order that reads the links of the items. `graph-bfs` starts at the item with the largest sum of link weights and
 * goes breadth-first. Each next component starts at its own hub.
 */
export type GraphOrder = "graph-bfs";

/** This constant lists each graph order. */
export const GRAPH_ORDERS: readonly GraphOrder[] = ["graph-bfs"];

/**
 * An order that puts the items into bins by their area. The largest area gives the scale, so the order is not a sort by one key of an item.
 *
 * - The first bin of `area-bins` has the areas above 1/4 of the largest area. Each next bin has the areas above 1/4 of the bin before it.
 * - The bins come from the largest areas to the smallest. In a bin, the tallest item comes first, and equal heights keep the input order.
 * - Thus the large items come first, as in `area-desc`, and items of near areas form rows of near heights, as in `height-desc`.
 */
export type BinOrder = "area-bins";

/** This constant lists each bin order. */
export const BIN_ORDERS: readonly BinOrder[] = ["area-bins"];

/** An order of the items: a sort order, a sort order with a rule, a graph order or a bin order. */
export type ItemOrder = SortOrder | RuledOrder | GraphOrder | BinOrder;

/** This function tells if an order is a graph order. */
export function isGraphOrder(order: ItemOrder): order is GraphOrder {
  return (GRAPH_ORDERS as readonly string[]).includes(order);
}

/**
 * This function gives the order `graph-bfs` of the rectangles, as indexes into `rects`.
 *
 * - The hub of a component is the rectangle with the largest sum of link weights. Ties go to the larger area, then to the lower index.
 * - From the hub, the order goes breadth-first. The neighbours of a rectangle are in the order of their area, the largest first.
 * - Without links, each rectangle is a component, so the order is `area-desc`.
 * - A link with an index outside `rects`, or with a weight that is not a finite number above 0, throws a `RangeError`.
 */
export function graphOrder<T>(rects: readonly Rect<T>[], links: readonly ItemLink[] = []): number[] {
  return graphOrderOf(rects.map((r) => r.area()), links);
}

/** This function gives the order `graph-bfs` of items with these areas, as indexes. `graphOrder` tells the rules. */
export function graphOrderOf(area: readonly number[], links: readonly ItemLink[] = []): number[] {
  return hubBreadthFirstOrder(area.length, links, (i, j) => area[j]! - area[i]!);
}

/**
 * This function gives the bin of each size for the order `area-bins`. An area above 1/4 of the largest area has the bin 0.
 * An area above 1/16 of it has the bin 1, and so on. An area of 0 has the bin `Infinity`.
 */
export function areaBins(sizes: readonly BoxSize[]): number[] {
  const largest = sizes.reduce((max, s) => Math.max(max, s.w * s.h), 0);
  return sizes.map((s) => (s.w * s.h > 0 ? Math.floor(Math.log2(largest / (s.w * s.h)) / 2) : Infinity));
}

/**
 * This function gives an order of boxes, as indexes into `sizes`. `orderRects` and the member order of the searches read this one function.
 * A sort order gives a stable sort, a graph order gives `graphOrderOf`, and the order `area-bins` gives its bins.
 */
export function orderIndexes(sizes: readonly BoxSize[], order: ItemOrder, links?: readonly ItemLink[]): number[] {
  if (isGraphOrder(order)) return graphOrderOf(sizes.map((s) => s.w * s.h), links);
  const indexes = sizes.map((_, i) => i);
  if (order === "area-bins") {
    const bins = areaBins(sizes);
    return indexes.toSorted((a, b) => (bins[a] === bins[b] ? sizes[b]!.h - sizes[a]!.h : bins[a]! < bins[b]! ? -1 : 1));
  }
  const compare = compareSizes(order);
  return indexes.toSorted((a, b) => compare(sizes[a]!, sizes[b]!));
}

/**
 * This function gives a copy of the rectangles in an order. A sort order gives the stable sort of `compareRects`. A
 * graph order gives `graphOrder` of `rects` and `links`, and a bin order gives its bins (`orderIndexes`).
 */
export function orderRects<T>(rects: readonly Rect<T>[], order: ItemOrder, links?: readonly ItemLink[]): Rect<T>[] {
  if (!isGraphOrder(order) && order !== "area-bins") return rects.toSorted(compareRects(order));
  return orderIndexes(rects.map((r) => ({ w: r.size.x, h: r.size.y })), order, links).map((i) => rects[i]!);
}
