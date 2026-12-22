// The read of the mental map of roadmap item k29 (docs/PACKER.md, "The mental map"): how much of the picture of an old layout a new layout keeps.
// The three parts come from Misue 1995 and Eades 1991: the orthogonal order, the near neighbors and the topology.

import { RECORD_EPS, turnItem, type PackInput, type PackOutput } from "./contract.ts";

/** The part of the mental map that a change keeps. Each value goes from 0 to 1, and 1 is best. */
export interface MentalMap {
  /** The count of the boxes in the two layouts. Each other value reads only these boxes. */
  readonly staying: number;
  /** The share of the pairs that keep their order on the two axes. A pair with equal centers on an axis in one layout keeps its order on that axis. */
  readonly order: number;
  /** The mean share of the nearest neighbors of a box that stay its nearest neighbors. */
  readonly neighbors: number;
  /** The share of the touching pairs of the old layout that touch in the new layout. An old layout with no touching pair gives 1. */
  readonly touching: number;
}

/** The options of `mentalMap`. */
export interface MentalMapOptions {
  /** The count of the nearest neighbors of each box. The default is `4`. */
  readonly near?: number;
  /** The largest distance of two boxes that touch. The default is the `gap` of the input of each layout. */
  readonly touch?: number;
}

/** A placed box with its size and its center. */
interface Seen {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  readonly cx: number;
  readonly cy: number;
}

/** This function gives the placed boxes of a layout by id. */
function seenOf(input: PackInput, output: PackOutput): Map<string, Seen> {
  const items = new Map(input.items.map((item) => [item.id, item] as const));
  const out = new Map<string, Seen>();
  for (const p of output.placements) {
    const item = items.get(p.id);
    if (item === undefined || out.has(p.id)) continue;
    const placed = p.turn === 90 ? turnItem(item) : item;
    const w = p.w ?? placed.w;
    const h = p.h ?? placed.h;
    out.set(p.id, { x: p.x, y: p.y, w, h, cx: p.x + w / 2, cy: p.y + h / 2 });
  }
  return out;
}

/** This function tells if two boxes are at most a distance apart on each axis, and share a part of an edge. A corner contact does not count. */
function touches(a: Seen, b: Seen, distance: number): boolean {
  const dx = Math.max(a.x, b.x) - Math.min(a.x + a.w, b.x + b.w);
  const dy = Math.max(a.y, b.y) - Math.min(a.y + a.h, b.y + b.h);
  return dx <= distance + RECORD_EPS && dy <= distance + RECORD_EPS && Math.min(dx, dy) < -RECORD_EPS;
}

/** This function gives the indexes of the `count` nearest boxes of a box, by the distance of the centers. A tie takes the smaller index. */
function nearest(boxes: readonly Seen[], at: number, count: number): number[] {
  const own = boxes[at]!;
  return boxes
    .map((b, i) => ({ i, d: Math.hypot(b.cx - own.cx, b.cy - own.cy) }))
    .filter(({ i }) => i !== at)
    .toSorted((a, b) => a.d - b.d || a.i - b.i)
    .slice(0, count)
    .map(({ i }) => i);
}

/**
 * This function compares two layouts, and gives the part of the mental map that the change keeps. The items match by id.
 * A new box and a removed box do not count. The three values are shares, so layouts of different sizes compare.
 * Fewer than two staying boxes give 1 for each value. The cost is `O(n^2 log n)`.
 *
 * @throws RangeError for a count of neighbors that is not a whole number of 1 or more.
 */
export function mentalMap(baseInput: PackInput, baseOutput: PackOutput, changeInput: PackInput, changeOutput: PackOutput, options: MentalMapOptions = {}): MentalMap {
  const near = options.near ?? 4;
  if (!Number.isInteger(near) || near < 1) throw new RangeError(`mentalMap: the count of neighbors ${near} is not a whole number of 1 or more`);
  const before = seenOf(baseInput, baseOutput);
  const after = seenOf(changeInput, changeOutput);
  const ids = [...before.keys()].filter((id) => after.has(id));
  const a = ids.map((id) => before.get(id)!);
  const b = ids.map((id) => after.get(id)!);
  const n = ids.length;
  if (n < 2) return { staying: n, order: 1, neighbors: 1, touching: 1 };
  const touchA = options.touch ?? baseInput.gap ?? 0;
  const touchB = options.touch ?? changeInput.gap ?? 0;

  let ordered = 0;
  let touched = 0;
  let still = 0;
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      if ((a[i]!.cx - a[j]!.cx) * (b[i]!.cx - b[j]!.cx) >= 0 && (a[i]!.cy - a[j]!.cy) * (b[i]!.cy - b[j]!.cy) >= 0) ordered += 1;
      if (!touches(a[i]!, a[j]!, touchA)) continue;
      touched += 1;
      if (touches(b[i]!, b[j]!, touchB)) still += 1;
    }
  }
  const count = Math.min(near, n - 1);
  let same = 0;
  for (let i = 0; i < n; i++) {
    const old = new Set(nearest(a, i, count));
    same += nearest(b, i, count).filter((j) => old.has(j)).length;
  }
  return { staying: n, order: ordered / ((n * (n - 1)) / 2), neighbors: same / (n * count), touching: touched === 0 ? 1 : still / touched };
}
