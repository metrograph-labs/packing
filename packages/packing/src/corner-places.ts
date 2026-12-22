// The strip packers that choose a place at a corner of the placed items (roadmap item k211, docs/PACKER.md, "The corner places"):
// the corner points of Martello 2000, the extreme points of Crainic 2008, and a skyline with the fit score of Wei 2011.
// The strategies `corner-points`, `extreme-points` and `skyline-score` of `src/standalone-strategies.ts` wrap the functions. No default uses them.

import { EPS, type Item, type PackInput, type PackOutput, type Placement } from "./contract.ts";
import { raised, type Stairs } from "./exact-strip.ts";
import { byRank } from "./frame.ts";
import { sleatorRefusal } from "./sleator.ts";

/** The result of a packer of this module. */
export interface CornerPlacesResult {
  /** The layout. Each item has a place, with no turn. */
  readonly output: PackOutput;
  /** The height of `output`: the bottom edge of the lowest item. */
  readonly height: number;
}

/**
 * This function gives the reason that the packers of this module refuse an input, or `null` when they accept the input.
 * They accept the same inputs as `sleatorStrip`. The container is a strip of a fixed width with no obstacle and no gap.
 * Each item has no lock and no margin, and fits the width with no turn.
 */
export function cornerPlacesRefusal(input: PackInput): string | null {
  return sleatorRefusal(input);
}

/** A placed item: its left, top, right and bottom edges. */
interface Box {
  readonly x0: number;
  readonly y0: number;
  readonly x1: number;
  readonly y1: number;
}

/** This type gives the next item and its place, or `undefined` after the last item. */
type NextPlace = () => { readonly item: Item; readonly x: number; readonly y: number } | undefined;

/** This function throws a `RangeError` with the name of the packer for an input that it refuses, and gives the width. */
function widthOf(input: PackInput, name: string): number {
  const reason = cornerPlacesRefusal(input);
  if (reason !== null) throw new RangeError(`${name}: ${reason}`);
  return input.container.w!;
}

/** This function gives the result for the places that `next` gives. */
function resultOf(input: PackInput, width: number, next: NextPlace): CornerPlacesResult {
  const places = new Map<string, Placement>();
  let height = 0;
  for (let step = next(); step !== undefined; step = next()) {
    places.set(step.item.id, { id: step.item.id, x: step.x, y: step.y });
    height = Math.max(height, step.y + step.item.h);
  }
  return { output: { placements: input.items.map((item) => places.get(item.id)!), overflow: [], size: { w: width, h: height }, moved: [] }, height };
}

/** This function gives the items in the order of their heights, the tallest first. Equal heights go by width, then in the order of `byRank`. */
function tallestFirst(items: readonly Item[]): Item[] {
  return byRank(items).toSorted((a, b) => b.h - a.h || b.w - a.w);
}

/**
 * This function packs a strip at the corner points of Martello 2000, in two dimensions. It throws a `RangeError` for an input that `cornerPlacesRefusal` refuses.
 *
 * 1. The envelope of the placed items is a staircase. No later item goes under it.
 * 2. Each inner corner of the staircase is a corner point. An item at a corner point touches the item above it and the item or the wall at its left.
 * 3. The items go in the order of decreasing height. Each item goes to the corner point with the lowest y, and a tie goes to the left.
 *
 * The space behind the staircase stays empty. `extremePoints` also uses that space.
 *
 * @example
 * ```ts
 * const { height, output } = cornerPoints({ container: { fixed: "width", w: 10 }, items });
 * ```
 */
export function cornerPoints(input: PackInput): CornerPlacesResult {
  const width = widthOf(input, "cornerPoints");
  let stairs: Stairs = { xs: [0], ys: [0] };
  const items = tallestFirst(input.items).values();
  return resultOf(input, width, () => {
    const item = items.next().value;
    if (item === undefined) return undefined;
    // The steps go down from left to right in y, so the last step with room is the lowest corner point
    let i = stairs.xs.length - 1;
    while (i > 0 && stairs.xs[i]! + item.w > width + EPS) i--;
    const x = stairs.xs[i]!;
    const y = stairs.ys[i]!;
    stairs = raised(stairs, i, item.w, item.h, width);
    return { item, x, y };
  });
}

/** This function tells if a box crosses a placed box by more than `EPS`. */
const crosses = (b: Box, x0: number, y0: number, x1: number, y1: number): boolean => b.x0 < x1 - EPS && x0 < b.x1 - EPS && b.y0 < y1 - EPS && y0 < b.y1 - EPS;

/**
 * This function packs a strip at the extreme points of Crainic 2008, in two dimensions. It throws a `RangeError` for an input that `cornerPlacesRefusal` refuses.
 *
 * 1. The first extreme point is the top left corner of the strip.
 * 2. A placed item gives two points. The top right corner moves up until it meets an item or the top of the strip.
 *    The bottom left corner moves left until it meets an item or the wall.
 * 3. The items go in the order of decreasing height. Each item goes to the first point where it fits. The points go by y, then by x.
 *
 * A point can be behind the staircase of `cornerPoints`, so an item can fill a hole that is open at one side.
 *
 * @example
 * ```ts
 * const { height, output } = extremePoints({ container: { fixed: "width", w: 10 }, items });
 * ```
 */
export function extremePoints(input: PackInput): CornerPlacesResult {
  const width = widthOf(input, "extremePoints");
  const boxes: Box[] = [];
  let points: { readonly x: number; readonly y: number }[] = [{ x: 0, y: 0 }];
  const items = tallestFirst(input.items).values();
  return resultOf(input, width, () => {
    const item = items.next().value;
    if (item === undefined) return undefined;
    // The bottom left corner of the lowest item moves to the wall, so one point always has room
    const { x, y } = points.find((p) => p.x + item.w <= width + EPS && !boxes.some((b) => crosses(b, p.x, p.y, p.x + item.w, p.y + item.h)))!;
    const right = x + item.w;
    const bottom = y + item.h;
    let up = 0;
    let left = 0;
    for (const b of boxes) {
      if (b.x0 <= right + EPS && right < b.x1 - EPS && b.y1 <= y + EPS) up = Math.max(up, b.y1);
      if (b.y0 <= bottom + EPS && bottom < b.y1 - EPS && b.x1 <= x + EPS) left = Math.max(left, b.x1);
    }
    boxes.push({ x0: x, y0: y, x1: right, y1: bottom });
    points = points.filter((p) => !(p.x >= x - EPS && p.x < right - EPS && p.y >= y - EPS && p.y < bottom - EPS));
    if (right < width - EPS) points.push({ x: right, y: up });
    points.push({ x: left, y: bottom });
    points.sort((a, b) => a.y - b.y || a.x - b.x);
    return { item, x, y };
  });
}

/** A segment of the skyline: the columns from `x` for a width of `w`, at the height `y`. */
interface Segment {
  x: number;
  y: number;
  w: number;
}

/**
 * This function gives the fit score of an item on a segment, from 0 to 4 (Wei 2011).
 *
 * An item as wide as the segment has the score 2. Each neighbor that ends at the height of the item adds 1.
 * A narrower item touches one neighbor only. It has the score 1 when that neighbor ends at the same height, else 0.
 *
 * @param item - The item to put on the segment.
 * @param w - The width of the segment.
 * @param left - The height of the left neighbor over the segment. A wall has the height `Infinity`.
 * @param right - The height of the right neighbor over the segment. A wall has the height `Infinity`.
 */
export function fitScore(item: { readonly w: number; readonly h: number }, w: number, left: number, right: number): number {
  const l = Math.abs(item.h - left) <= EPS;
  const r = Math.abs(item.h - right) <= EPS;
  if (Math.abs(item.w - w) <= EPS) return 2 + (l ? 1 : 0) + (r ? 1 : 0);
  return l || r ? 1 : 0;
}

/**
 * This function packs a strip on a skyline with the fit score of Wei 2011. It throws a `RangeError` for an input that `cornerPlacesRefusal` refuses.
 *
 * 1. The packer takes the lowest segment of the skyline. A tie goes to the left segment.
 * 2. Each item left that fits the width of the segment gets the score of `fitScore`. The item with the best score goes on the segment.
 *    A tie goes to the item with the largest area, then to the first item in the order of `byRank`.
 * 3. A narrower item goes next to the neighbor of its score. With the score 0, it goes next to the taller neighbor. A tie goes to the left.
 * 4. When no item fits, the segment rises to its lower neighbor. The space under it stays empty.
 *
 * @example
 * ```ts
 * const { height, output } = skylineScore({ container: { fixed: "width", w: 10 }, items });
 * ```
 */
export function skylineScore(input: PackInput): CornerPlacesResult {
  const width = widthOf(input, "skylineScore");
  const rest = byRank(input.items).toSorted((a, b) => b.w * b.h - a.w * a.h);
  const line: Segment[] = [{ x: 0, y: 0, w: width }];

  /** This function joins the segment `i` with each neighbor at the same height. */
  const join = (i: number): void => {
    for (const j of [i + 1, i]) {
      const a = line[j - 1];
      const b = line[j];
      if (a === undefined || b === undefined || Math.abs(a.y - b.y) > EPS) continue;
      a.y = Math.max(a.y, b.y);
      a.w = b.x + b.w - a.x;
      line.splice(j, 1);
    }
  };

  return resultOf(input, width, () => {
    while (rest.length > 0) {
      let at = 0;
      for (let i = 1; i < line.length; i++) if (line[i]!.y < line[at]!.y) at = i;
      const s = line[at]!;
      const left = at === 0 ? Infinity : line[at - 1]!.y - s.y;
      const right = at === line.length - 1 ? Infinity : line[at + 1]!.y - s.y;
      let pick = -1;
      let best = -1;
      for (let k = 0; k < rest.length && best < 4; k++) {
        const item = rest[k]!;
        if (item.w > s.w + EPS) continue;
        const score = fitScore(item, s.w, left, right);
        if (score > best) [pick, best] = [k, score];
      }
      if (pick < 0) {
        s.y += Math.min(left, right);
        join(at);
        continue;
      }
      const [item] = rest.splice(pick, 1) as [Item];
      const { y } = s;
      if (item.w >= s.w - EPS) {
        s.y += item.h;
        const { x } = s;
        join(at);
        return { item, x, y };
      }
      const same = (neighbor: number): boolean => Math.abs(item.h - neighbor) <= EPS;
      const toLeft = best === 1 ? same(left) : left >= right;
      const x = toLeft ? s.x : s.x + s.w - item.w;
      const top: Segment = { x, y: y + item.h, w: item.w };
      s.w -= item.w;
      if (toLeft) s.x += item.w;
      line.splice(toLeft ? at : at + 1, 0, top);
      join(toLeft ? at : at + 1);
      return { item, x, y };
    }
    return undefined;
  });
}
