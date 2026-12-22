// The two-step search of roadmap item k10: a constraint search that chooses each x first, and then the y of each item.
// It is a second proof of the least height of a small strip. It shares no cut and no branch with the staircase of `exactStrip`.
import type { PackInput } from "@mark1russell7/layout-contract";
import { narrowStrip, rasterOf, type ExactStripOptions, type ExactStripResult, type Kind, type StripPass, type StripTask } from "./exact-strip.ts";

/** The most states that the memo of the first step keeps. A full memo makes the search slower, and the result stays exact. */
const STEP_MEMO_LIMIT = 200_000;

/** The sizes of a kind in one direction. A kind that can turn has 2 variants. */
interface Variant {
  readonly kind: number;
  readonly swapped: boolean;
  readonly w: number;
  readonly h: number;
}

/** An item with its x. The first step chooses it. */
interface Column {
  readonly variant: Variant;
  readonly x: number;
}

/** This function gives the variants of the kinds, in the order of the kinds. */
function variantsOf(kinds: readonly Kind[]): Variant[] {
  return kinds.flatMap(({ w, h, turns }, kind) => (turns ? [{ kind, swapped: false, w, h }, { kind, swapped: true, w: h, h: w }] : [{ kind, swapped: false, w, h }]));
}

/**
 * This function gives a y for each item of `columns`, up to the height `target`. It is the second step.
 *
 * The search puts the items in the order of their y. Each item goes on the top of the items below it.
 * No later item starts below the last y, so each part of the strip rises to that y.
 * A part whose top plus the heights that are left is above `target` cuts the branch.
 */
export function heightsOf(columns: readonly Column[], target: number, count: () => boolean): StripPass {
  const n = columns.length;
  const edges = [...new Set(columns.flatMap((c) => [c.x, c.x + c.variant.w]))].sort((a, b) => a - b);
  const from = columns.map((c) => edges.indexOf(c.x));
  const to = columns.map((c) => edges.indexOf(c.x + c.variant.w));
  const load = edges.map(() => 0);
  columns.forEach((c, i) => {
    for (let e = from[i]!; e < to[i]!; e++) load[e]! += c.variant.h;
  });
  const failed = new Set<string>();
  const ys = columns.map(() => 0);
  let stopped = false;

  const search = (left: number, tops: readonly number[]): boolean => {
    if (left === 0) return true;
    for (let e = 0; e < tops.length; e++) if (tops[e]! + load[e]! > target) return false;
    const key = `${left}|${tops.join()}`;
    if (failed.has(key)) return false;
    if (!count()) {
      stopped = true;
      return false;
    }
    for (let i = 0; i < n; i++) {
      if ((left & (1 << i)) === 0) continue;
      const { variant, x } = columns[i]!;
      // Of 2 equal items with the same x, the first one of the list goes below
      let twin = i - 1;
      while (twin >= 0 && !((left & (1 << twin)) !== 0 && columns[twin]!.variant === variant && columns[twin]!.x === x)) twin--;
      if (twin >= 0) continue;
      let y = 0;
      for (let e = from[i]!; e < to[i]!; e++) y = Math.max(y, tops[e]!);
      if (y + variant.h > target) continue;
      ys[i] = y;
      for (let e = from[i]!; e < to[i]!; e++) load[e]! -= variant.h;
      const found = search(left & ~(1 << i), tops.map((top, e) => (e >= from[i]! && e < to[i]! ? y + variant.h : Math.max(top, y))));
      for (let e = from[i]!; e < to[i]!; e++) load[e]! += variant.h;
      if (found) return true;
      if (stopped) return false;
    }
    failed.add(key);
    return false;
  };

  if (search(2 ** n - 1, edges.map(() => 0))) return columns.map(({ variant, x }, i) => ({ kind: variant.kind, x, y: ys[i]!, swapped: variant.swapped }));
  return stopped ? "stopped" : "none";
}

/**
 * This function gives the least height of a strip with a search in two steps, after Clautiaux, Carlier and Moukrim 2007.
 * It accepts the inputs of `exactStrip`, and it gives the same claims and the same optimum. The layout and the count of the nodes differ.
 *
 * - The first step goes from left to right. It chooses the items that start at each x, and the sum of the heights over a column stays in the target.
 * - The columns have a limit of free area: the target area less the area of the items. A choice that wastes more ends the branch.
 * - The second step gives a y to each item, with each x fixed. `heightsOf` is that step.
 *
 * Its use is a check of `exactStrip`: two searches with no common cut must agree on each proof.
 * It throws a `RangeError` for an input that `exactStripRefusal` refuses, or for a limit that is not a whole number of 1 or more.
 *
 * @example
 * ```ts
 * exactStripTwoStep(input).height === exactStrip(input).height; // when each status is "optimal"
 * ```
 */
export function exactStripTwoStep(input: PackInput, options: ExactStripOptions = {}): ExactStripResult {
  return narrowStrip("exactStripTwoStep", input, options, twoStepSearch);
}

/** This function gives the two-step search of one input. The memo stays from one target to the next. */
function twoStepSearch({ kinds, width, count }: StripTask): (target: number) => StripPass {
  const variants = variantsOf(kinds);
  const counts = kinds.map((k) => k.items.length);
  const area = kinds.reduce((sum, k) => sum + k.w * k.h * k.items.length, 0);
  const sidesOf = (side: (k: Kind) => number[]): number[][] => kinds.flatMap((k) => k.items.map(() => side(k)));
  const across = sidesOf((k) => (k.turns ? [k.w, k.h] : [k.w]));
  const up = sidesOf((k) => (k.turns ? [k.h, k.w] : [k.h]));
  // Each item goes left until it stops, so each right side is a sum of widths
  const right = rasterOf(across, width)[width]!;
  const failed = new Map<string, number>();

  return (target) => {
    // A line down the strip meets a set of items, so no column holds more than the longest sum of heights
    const most = rasterOf(up, target)[target]!;
    const spare = right * most - area;
    if (spare < 0) return "none";
    const columns: Column[] = [];
    let answer: StripPass = "none";
    // The count of the full choices of each x that the second step examined
    let reached = 0;

    /** This function tells if the items that are left can start at `x` or right of it. */
    const canFollow = (x: number): boolean => {
      let shared = 0;
      for (let k = 0; k < kinds.length; k++) {
        if (counts[k] === 0) continue;
        const { w, h, turns } = kinds[k]!;
        const least = turns ? Math.min(w, h) : w;
        if (x + least > right) return false;
        // Items wider than half of the free length all cross its middle
        if (2 * least > right - x) shared += counts[k]! * (turns ? Math.min(w, h) : h);
      }
      return shared <= most;
    };

    /**
     * This function chooses the items that start at `x`, from the variant `first`, and then the next `x`.
     * The value `true` ends the search. `open` has the items that cross `x`, and `load` is the sum of their heights.
     */
    const search = (x: number, first: number, open: readonly Column[], load: number, waste: number, rest: number): boolean => {
      if (rest === 0) {
        reached += 1;
        const pass = heightsOf(columns, target, count);
        if (pass === "none") return false;
        answer = pass;
        return true;
      }
      if (!count()) {
        answer = "stopped";
        return true;
      }
      for (let v = first; v < variants.length; v++) {
        const variant = variants[v]!;
        if (counts[variant.kind] === 0 || x + variant.w > right || load + variant.h > most) continue;
        const column = { variant, x };
        counts[variant.kind]! -= 1;
        columns.push(column);
        const done = search(x, v, [...open, column], load + variant.h, waste, rest - 1);
        counts[variant.kind]! += 1;
        columns.pop();
        if (done) return true;
      }
      if (open.length === 0) return false;
      // An item that goes left stops at the right side of an other item, so the next x is the nearest right side
      const next = Math.min(...open.map((c) => c.x + c.variant.w));
      const lost = waste + (most - load) * (next - x);
      if (lost > spare || !canFollow(next)) return false;
      const still = open.filter((c) => c.x + c.variant.w > next);
      const key = `${next}|${counts.join()}|${still.map((c) => `${c.x + c.variant.w}:${c.variant.h}`).sort().join()}`;
      if ((failed.get(key) ?? -1) >= target) return false;
      const before = reached;
      if (search(next, 0, still, still.reduce((sum, c) => sum + c.variant.h, 0), lost, rest)) return true;
      // The state is a proof only when no choice of each x got to the second step
      if (reached === before && (failed.size < STEP_MEMO_LIMIT || failed.has(key))) failed.set(key, target);
      return false;
    };
    search(0, 0, [], 0, 0, across.length);
    return answer;
  };
}
