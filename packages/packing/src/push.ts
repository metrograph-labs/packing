import { EPS } from "@mark1russell7/layout-contract";
import type { Rect } from "./rect.ts";

/** The options of `pushCascade`. */
export interface PushOptions {
  /** The space between a shoved rectangle and the rectangle that shoves it. The default is 8. */
  gap?: number;
  /** The most shoves: a finite number of 0 or more. The default is eight for each rectangle. The cascade stops at this limit. */
  maxShoves?: number;
}

/** A direction of a shove: an axis and a sign. */
interface Direction {
  readonly axis: "x" | "y";
  readonly sign: 1 | -1;
}

/** This function gives the overlap of two rectangles on each axis. A value of 0 or less is no overlap. */
function overlapOf(a: Rect, b: Rect): { x: number; y: number } {
  return {
    x: Math.min(a.right(), b.right()) - Math.max(a.position.x, b.position.x),
    y: Math.min(a.bottom(), b.bottom()) - Math.max(a.position.y, b.position.y),
  };
}

/**
 * This function gives the direction of a first shove. The axis has the smaller overlap. The sign points away from the
 * center of the pusher. When that shove crosses 0, the sign is positive.
 */
function firstDirection(pusher: Rect, r: Rect, gap: number): Direction {
  const overlap = overlapOf(pusher, r);
  if (overlap.x < overlap.y) {
    const back = r.position.x + r.size.x / 2 < pusher.position.x + pusher.size.x / 2 && pusher.position.x - r.size.x - gap >= 0;
    return { axis: "x", sign: back ? -1 : 1 };
  }
  const back = r.position.y + r.size.y / 2 < pusher.position.y + pusher.size.y / 2 && pusher.position.y - r.size.y - gap >= 0;
  return { axis: "y", sign: back ? -1 : 1 };
}

/** This function gives the place of a rectangle past the pusher, along a direction. The place can be under 0. */
function pastPusher(pusher: Rect, r: Rect, direction: Direction, gap: number): Place {
  if (direction.axis === "x") return { x: direction.sign > 0 ? pusher.right() + gap : pusher.position.x - r.size.x - gap, y: r.position.y };
  return { x: r.position.x, y: direction.sign > 0 ? pusher.bottom() + gap : pusher.position.y - r.size.y - gap };
}

/** The position of a shoved rectangle. */
interface Place {
  readonly x: number;
  readonly y: number;
}

/** This function tells if a rectangle at a place overlaps a rectangle that stays: the placed one, or a locked one. */
function hitsFixed(r: Rect, at: Place, placed: Rect, rects: readonly Rect[]): boolean {
  const hits = (f: Rect): boolean =>
    f !== r && Math.min(at.x + r.size.x, f.right()) > Math.max(at.x, f.position.x) && Math.min(at.y + r.size.y, f.bottom()) > Math.max(at.y, f.position.y);
  return hits(placed) || rects.some((f) => f.locked && hits(f));
}

/**
 * This function puts a rectangle past the pusher and gives the direction that it used. The rectangle does not go under 0.
 * A place under 0 or on a rectangle that stays gets two more tries. They take the positive sign on the same axis, then on the other axis.
 * It takes the first try that overlaps no rectangle that stays. When each try overlaps one, it takes the first place that is not under 0.
 */
function shove(pusher: Rect, r: Rect, direction: Direction, gap: number, placed: Rect, rects: readonly Rect[]): Direction {
  let used = direction;
  let at = pastPusher(pusher, r, used, gap);
  if (at[direction.axis] < 0 || hitsFixed(r, at, placed, rects)) {
    const tries: Direction[] = [
      { axis: direction.axis, sign: 1 },
      { axis: direction.axis === "x" ? "y" : "x", sign: 1 },
    ];
    used = tries.find((d) => !hitsFixed(r, pastPusher(pusher, r, d, gap), placed, rects)) ?? (at[direction.axis] < 0 ? tries[0]! : direction);
    at = pastPusher(pusher, r, used, gap);
  }
  // A pusher under 0 can give a place under 0 for the positive sign too
  if (used.axis === "x") r.position.set(Math.max(0, at.x), at.y);
  else r.position.set(at.x, Math.max(0, at.y));
  return used;
}

/** The result of `pushCascadeReport`. */
export interface PushReport<T = unknown> {
  /** The rectangles that moved, in the order of their first shove. `pushCascade` gives this list. */
  readonly moved: readonly Rect<T>[];
  /**
   * The pairs that still overlap by more than `EPS` on each axis. Each pair has the placed rectangle or a rectangle that moved.
   * A pair of two rectangles that the cascade did not touch is not in the list.
   */
  readonly overlaps: readonly (readonly [Rect<T>, Rect<T>])[];
  /** The value `true` tells that the cascade stopped at `maxShoves`, with a rectangle that had not shoved yet. */
  readonly stopped: boolean;
}

/** This function does the cascade and gives the rectangles that moved, and if the cascade stopped at `maxShoves`. */
function cascade<T>(placed: Rect<T>, rects: readonly Rect<T>[], options: PushOptions): { moved: Rect<T>[]; stopped: boolean } {
  const gap = options.gap ?? 8;
  const maxShoves = options.maxShoves ?? rects.length * 8;
  if (!(Number.isFinite(maxShoves) && maxShoves >= 0)) throw new RangeError(`The maxShoves of a push cascade is a finite number of 0 or more, not ${maxShoves}.`);
  const moved = new Set<Rect<T>>();
  const queue: { pusher: Rect<T>; direction?: Direction }[] = [{ pusher: placed }];
  let shoves = 0;
  while (shoves < maxShoves) {
    const step = queue.shift();
    if (!step) break;
    const { pusher, direction } = step;
    for (const r of rects) {
      if (r === pusher || r === placed || r.locked) continue;
      const overlap = overlapOf(pusher, r);
      if (overlap.x <= 0 || overlap.y <= 0) continue;
      const { x, y } = r.position;
      const used = shove(pusher, r, direction ?? firstDirection(pusher, r, gap), gap, placed, rects);
      shoves++;
      // A rectangle that a rounding error keeps in its place shoves no other rectangle
      if (r.position.x !== x || r.position.y !== y) {
        moved.add(r);
        queue.push({ pusher: r, direction: used });
      }
      if (shoves >= maxShoves) break;
    }
  }
  return { moved: [...moved], stopped: queue.length > 0 };
}

/**
 * This function moves each rectangle that a placed rectangle overlaps, and the rectangles that those overlap in turn.
 * A shove takes the axis of the smaller overlap, away from the pusher. A shoved rectangle keeps the direction of its first
 * shove when it shoves the next one, so the cascade goes outward. The placed rectangle and each locked rectangle stay.
 * A shove that goes under 0 or onto a rectangle that stays takes the positive sign or the other axis, when that place is free.
 * The function moves the rectangles in place and gives the rectangles that moved.
 *
 * An overlap can stay, for example between two locked rectangles or at the limit `maxShoves`. `pushCascadeReport` tells these overlaps.
 * The function throws a `RangeError` for a `maxShoves` that is not a finite number of 0 or more.
 *
 * @example
 * ```ts
 * const moved = pushCascade(dropped, cards, { gap: 8 });
 * ```
 */
export function pushCascade<T>(placed: Rect<T>, rects: readonly Rect<T>[], options: PushOptions = {}): Rect<T>[] {
  return cascade(placed, rects, options).moved;
}

/**
 * This function does the same cascade as `pushCascade`, and also gives the pairs that still overlap and a flag for a stop at the limit.
 * The cost of the pairs is the count of the moved rectangles times the count of the rectangles.
 *
 * @example
 * ```ts
 * const { overlaps, stopped } = pushCascadeReport(dropped, cards, { gap: 8 });
 * ```
 */
export function pushCascadeReport<T>(placed: Rect<T>, rects: readonly Rect<T>[], options: PushOptions = {}): PushReport<T> {
  const { moved, stopped } = cascade(placed, rects, options);
  const overlaps: (readonly [Rect<T>, Rect<T>])[] = [];
  const done = new Set<Rect<T>>();
  for (const a of [placed, ...moved]) {
    done.add(a);
    for (const b of rects) {
      if (done.has(b)) continue;
      const overlap = overlapOf(a, b);
      if (overlap.x > EPS && overlap.y > EPS) overlaps.push([a, b]);
    }
  }
  return { moved, overlaps, stopped };
}
