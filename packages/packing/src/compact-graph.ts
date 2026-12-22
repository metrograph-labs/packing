// The compaction of a layout by its constraint graph (`docs/PACKER.md`, "The compaction by a constraint graph"). The plain pass along one
// axis is `compactLeft` and `compactUp` of `compact.ts`. This module has the mixed constraints of Liao 1983: a linked pair also has
// a largest distance. It also has the compaction of the two axes at once of Klau 1999: a search that chooses the axis of each pair.

import { boundsOf, translate } from "@mark1russell7/layout-contract";
import { turnItem, type PackInput, type PackOutput, type Placement } from "./contract.ts";
import { containerBounds, extentOf } from "./frame.ts";
import { Boxes, TOUCH } from "./separation.ts";

/** The largest count of the boxes of the exact compaction. On a larger layout, the pass gives the plain compaction. */
export const EXACT_COMPACT_MAX_BOXES = 14;

/** The largest count of the search nodes of the exact compaction */
export const EXACT_COMPACT_NODES = 20_000;

/** A layout after a compaction by a constraint graph, with the measures that it adds to the trace stage */
export interface GraphCompaction {
  readonly output: PackOutput;
  readonly measures: Readonly<Record<string, number>>;
}

/** One constraint: the place of `to` is the place of `from` plus `length` or more. A length below 0 is a largest distance. */
interface Arc {
  readonly from: number;
  readonly to: number;
  readonly length: number;
}

const AXES = [0, 1] as const;

/** This function gives the boxes of a layout. It throws a `RangeError` for a container that is not a rectangle, for pair gaps and for an item with a parent. */
function boxesOf(input: PackInput, output: PackOutput, name: string): Boxes {
  if (input.container.shape !== undefined && input.container.shape.kind !== "rect") throw new RangeError(`${name} takes only a container that is a rectangle.`);
  if ((input.pairGaps?.length ?? 0) > 0) throw new RangeError(`${name} does not take pair gaps.`);
  if (input.items.some((item) => item.parent !== undefined)) throw new RangeError(`${name} does not take an item with a parent.`);
  // An obstacle that moves at a cost can have a new place in the output
  const moved = new Map(output.moved.map((m) => [m.id, m] as const));
  const obstacles = (input.obstacles ?? []).map((o) => {
    const at = moved.get(o.id);
    if (at === undefined) return o;
    const b = boundsOf(o.region);
    return { ...o, region: translate(o.region, at.x - b.x, at.y - b.y) };
  });
  return new Boxes({ ...input, obstacles }, output);
}

/** This function gives the output of a layout after the boxes moved. Each free side goes to the new far edge. */
function outputOf(input: PackInput, base: PackOutput, b: Boxes): PackOutput {
  const at = new Map<string, Placement>(b.output().map((p) => [p.id, p]));
  const placements = base.placements.map((p) => at.get(p.id) ?? p);
  const bounds = containerBounds(input);
  const { right, bottom } = extentOf(input, placements, base.moved, bounds, input.container.inset ?? 0, turnItem);
  return { ...base, placements, size: { w: Number.isFinite(bounds.w) ? base.size.w : right, h: Number.isFinite(bounds.h) ? base.size.h : bottom } };
}

/** This function tells if a box comes before another box on an axis, by the centers. */
const before = (b: Boxes, axis: 0 | 1, i: number, j: number): boolean => b.pos[axis][i]! + b.size[axis][i]! / 2 <= b.pos[axis][j]! + b.size[axis][j]! / 2;

/** This function gives the arcs of the pairs that overlap across an axis: the order of each pair stays. */
function orderArcs(b: Boxes, axis: 0 | 1): Arc[] {
  const count = b.pos[axis].length;
  const arcs: Arc[] = [];
  for (let i = 0; i < b.n; i++) {
    for (let j = i + 1; j < count; j++) {
      if (b.overlap(axis === 0 ? 1 : 0, i, j) <= TOUCH) continue;
      const [from, to] = before(b, axis, i, j) ? [i, j] : [j, i];
      arcs.push({ from, to, length: b.size[axis][from]! });
    }
  }
  return arcs;
}

/**
 * This function gives each moving box its least place on an axis: the longest path from the wall in the graph of the arcs.
 * The graph can have circles, because an arc can have a length below 0. The present places keep each arc, so the passes come to an end.
 * It gives the count of the passes.
 */
function leastPlaces(b: Boxes, axis: 0 | 1, arcs: readonly Arc[]): number {
  const p = b.pos[axis];
  const most = p.slice();
  for (let i = 0; i < b.n; i++) p[i] = Math.min(0, most[i]!);
  let passes = 0;
  for (let changed = true; changed && passes <= p.length + 1; passes++) {
    changed = false;
    for (const { from, to, length } of arcs) {
      // The present place is a bound, so the float noise of a circle does not move a box away from the wall
      const least = Math.min(p[from]! + length, most[to]!);
      if (to >= b.n || least <= p[to]!) continue;
      p[to] = least;
      changed = true;
    }
  }
  return passes;
}

/**
 * This function moves the boxes left, then up, and it holds the links (Liao 1983). On each axis, a linked pair does not get farther
 * apart than it was. Thus a box with a link to a box that cannot move stays near to it. With no links, the result is the plain compaction.
 *
 * @throws RangeError for a container that is not a rectangle, for pair gaps and for an item with a parent.
 */
export function compactLinked(input: PackInput, output: PackOutput): GraphCompaction {
  const b = boxesOf(input, output, "compactLinked");
  const links = (input.links ?? []).flatMap((link): [number, number][] => {
    const i = b.index.get(input.items[link.a]?.id ?? "");
    const j = b.index.get(input.items[link.b]?.id ?? "");
    return i === undefined || j === undefined || i === j ? [] : [[i, j]];
  });
  let passes = 0;
  for (const axis of AXES) {
    const p = b.pos[axis];
    const s = b.size[axis];
    const holds = links.flatMap(([i, j]): Arc[] => {
      const half = (s[i]! - s[j]!) / 2;
      const distance = Math.abs(p[j]! - p[i]! - half);
      return [{ from: i, to: j, length: half - distance }, { from: j, to: i, length: -half - distance }];
    });
    passes += leastPlaces(b, axis, [...orderArcs(b, axis), ...holds]);
  }
  return { output: outputOf(input, output, b), measures: { "compact.links": links.length, "compact.passes": passes } };
}

/** The state of the search of the exact compaction */
interface Search {
  readonly b: Boxes;
  /** The sides that the search makes shorter */
  readonly sides: readonly (0 | 1)[];
  /** The order of the boxes on each axis. Each arc goes along it. */
  readonly order: readonly [readonly number[], readonly number[]];
  /** The present places of the fixed boxes */
  readonly fixed: readonly [Float64Array, Float64Array];
  best: number;
  places: [Float64Array, Float64Array] | undefined;
  nodes: number;
}

/** This function gives the least place of each box for the chosen arcs, or `undefined` when a fixed box or a wall stops them. */
function placesOf(s: Search, axis: 0 | 1, arcs: readonly Arc[]): Float64Array | undefined {
  const { b } = s;
  const p = s.fixed[axis].slice();
  p.fill(0, 0, b.n);
  const after: Arc[][] = Array.from({ length: p.length }, () => []);
  for (const arc of arcs) after[arc.from]!.push(arc);
  for (const i of s.order[axis]) {
    if (i < b.n && p[i]! + b.size[axis][i]! > b.span[axis]! + TOUCH) return undefined;
    for (const { to, length } of after[i]!) {
      const least = p[i]! + length;
      if (least <= p[to]!) continue;
      if (to >= b.n && least > p[to]! + TOUCH) return undefined;
      if (to < b.n) p[to] = least;
    }
  }
  return p;
}

/** This function gives the length that the search makes shorter: the sum of the far edges of the boxes on the free sides. */
function lengthOf(b: Boxes, sides: readonly (0 | 1)[], places: readonly [Float64Array, Float64Array]): number {
  return sides.reduce<number>((sum, axis) => sum + places[axis].reduce((far, at, i) => Math.max(far, at + b.size[axis][i]!), 0), 0);
}

/** This function does one node of the search. It takes the pair with the largest overlap, and it puts the pair apart on each axis in turn. */
function visit(s: Search, arcs: readonly [readonly Arc[], readonly Arc[]]): void {
  if (s.nodes >= EXACT_COMPACT_NODES) return;
  s.nodes++;
  const x = placesOf(s, 0, arcs[0]);
  const y = x === undefined ? undefined : placesOf(s, 1, arcs[1]);
  if (x === undefined || y === undefined) return;
  const { b } = s;
  const length = lengthOf(b, s.sides, [x, y]);
  // Each arc only makes the places larger, so the length is a lower bound of each node below
  if (length >= s.best - TOUCH) return;
  let pair: readonly [number, number] | undefined;
  let most = TOUCH;
  for (let i = 0; i < b.n; i++) {
    for (let j = i + 1; j < x.length; j++) {
      const over = Math.min(x[i]! + b.size[0][i]!, x[j]! + b.size[0][j]!) - Math.max(x[i]!, x[j]!);
      const down = Math.min(y[i]! + b.size[1][i]!, y[j]! + b.size[1][j]!) - Math.max(y[i]!, y[j]!);
      if (Math.min(over, down) <= most) continue;
      most = Math.min(over, down);
      pair = [i, j];
    }
  }
  if (pair === undefined) {
    s.best = length;
    s.places = [x, y];
    return;
  }
  const arcOf = (axis: 0 | 1): Arc => {
    const [from, to] = before(b, axis, pair[0], pair[1]) ? pair : [pair[1], pair[0]];
    return { from, to, length: b.size[axis][from]! };
  };
  visit(s, [[...arcs[0], arcOf(0)], arcs[1]]);
  visit(s, [arcs[0], [...arcs[1], arcOf(1)]]);
}

/**
 * This function compacts the two axes at once (Klau 1999). Each pair of boxes keeps its order on an axis, and a branch and bound chooses
 * the axis that keeps the pair apart. The result has the shortest free side of all such layouts. With two free sides, it has the least sum of the sides.
 * With no free side, it has the least far edge down.
 *
 * - The start is `plain`, the compaction left and then up. The search only keeps a layout that is shorter by more than a touch.
 * - Above `EXACT_COMPACT_MAX_BOXES` boxes, the function gives `plain`. The measure `compact.optimal` is 1 when the search came to its end.
 *
 * @throws RangeError for a container that is not a rectangle, for pair gaps and for an item with a parent.
 */
export function compactExact(input: PackInput, output: PackOutput, plain: PackOutput): GraphCompaction {
  const b = boxesOf(input, output, "compactExact");
  if (b.n > EXACT_COMPACT_MAX_BOXES) return { output: plain, measures: { "compact.nodes": 0, "compact.optimal": 0 } };
  const start = boxesOf(input, plain, "compactExact");
  const free = AXES.filter((axis) => !Number.isFinite(b.span[axis]));
  const sides: readonly (0 | 1)[] = free.length === 0 ? ([1] as const) : free;
  const orderOf = (axis: 0 | 1): number[] => {
    const at = b.pos[axis].map((p, i) => p + b.size[axis][i]! / 2);
    return [...at.keys()].sort((i, j) => at[i]! - at[j]! || i - j);
  };
  const s: Search = { b, sides, order: [orderOf(0), orderOf(1)], fixed: b.pos, best: start.clean() ? lengthOf(b, sides, start.pos) : Infinity, places: undefined, nodes: 0 };
  visit(s, [[], []]);
  const measures = { "compact.nodes": s.nodes, "compact.optimal": s.nodes < EXACT_COMPACT_NODES ? 1 : 0 };
  if (s.places === undefined) return { output: plain, measures };
  for (const axis of AXES) b.pos[axis].set(s.places[axis]);
  return { output: outputOf(input, output, b), measures };
}
