// The dotted-board model of roadmap item k104 (idea S15 of the survey, catalog row `nest-dotted-board`): an exact search for a strip with few polygons.
// The origin of each shape goes to a dot of a grid. No-fit polygons give the pairs of dots that conflict, and a branch and bound solves the integer model.
// Nothing default uses it. The bench compares the shape packs with its proved heights.

import { boundsOf, regionArea, type Region } from "@mark1russell7/layout-contract";
import { marginOf, turnItem, type Item, type PackInput, type PackOutput, type Placement } from "./contract.ts";
import { insideNoFit, noFit } from "./no-fit.ts";
import { pairedIds } from "./overflow.ts";
import { outlineOf, packRasterNofit, rasterCell } from "./raster-nofit.ts";

/** The largest count of items of `exactNest`. The node limit stops many inputs above 6 items: `docs/PACKER.md`, "The exact nest". */
export const EXACT_NEST_MAX_ITEMS = 12;

/** The largest count of columns of dots in the strip of `exactNest`. */
export const EXACT_NEST_MAX_COLUMNS = 128;

/** The default limit of the nodes of `exactNest`. */
export const EXACT_NEST_NODE_LIMIT = 200_000;

/** The id of the trace stage of `exactNest`. */
export const EXACT_NEST_STAGE = "exact-nest";

/** The default count of dots in the width of the strip. */
const DEFAULT_COLUMNS = 16;

/** The options of `exactNest`. */
export interface ExactNestOptions {
  /** The distance between two dots. The function rounds it down with `rasterCell`. The default is the width of the strip divided by 16. */
  readonly dot?: number;
  /** The largest count of search nodes, over all heights. It is a whole number of 1 or more. The default is `EXACT_NEST_NODE_LIMIT`. */
  readonly nodeLimit?: number;
}

/** The result of `exactNest`. */
export interface ExactNestResult {
  /** The value `optimal` tells that no layout on the dots is lower than `height`. The value `limit` tells that the node limit stopped the search. */
  readonly status: "optimal" | "limit";
  /** The reason for `optimal`: `height` meets the first bound, or the search exhausted each lower height. The value is `null` for `limit`. */
  readonly proof: "bound" | "exhausted" | null;
  /** The height of `output`: the best height that the search has. Only `optimal` makes it the optimum on the dots. */
  readonly height: number;
  /** A proved lower bound of the optimum on the dots. It equals `height` for `optimal`. A layout off the dots can be lower. */
  readonly lowerBound: number;
  /** The layout of the height `height`, with each item placed. */
  readonly output: PackOutput;
  /** The distance between two dots after `rasterCell`. */
  readonly dot: number;
  /** The count of the search nodes. The same input and options give the same count on each machine. */
  readonly nodes: number;
}

/** One orientation of a kind, with the first and the last column and the first row that keep it in the strip. */
interface Pose {
  readonly region: Region;
  readonly turn: 0 | 90;
  readonly bottom: number;
  readonly firstCol: number;
  readonly cols: number;
  readonly firstRow: number;
}

/** A class of items with the same outline. Equal items are not different branches. */
interface Kind {
  readonly poses: readonly Pose[];
  readonly items: readonly number[];
  readonly area: number;
}

/** One placed item: its kind, its pose and its dot. */
interface Spot {
  readonly kind: number;
  readonly pose: number;
  readonly col: number;
  readonly row: number;
}

/** The dots of one pose for one target: a count of the conflicts of each dot, row by row. */
interface Dots {
  readonly pose: number;
  readonly rows: number;
  readonly hits: Uint16Array;
}

/** The dots of one kind for one target, and the count of the dots with no conflict. */
interface Domain {
  readonly dots: readonly Dots[];
  free: number;
}

/** The outcome of one target: a layout, no layout, or a stop at the node limit. */
type Pass = readonly Spot[] | "none" | "stopped";

/** This function gives the reason that `exactNest` refuses an item, or `null` when it accepts the item. */
function itemRefusal(item: Item): string | null {
  const kind = item.shape?.kind ?? "rect";
  if (kind !== "rect" && kind !== "polygon") return `item ${item.id} has a shape with a curve`;
  if (!(regionArea(outlineOf(item)) > 0)) return `item ${item.id} has no area`;
  if (item.locked === true) return `item ${item.id} is locked`;
  const m = marginOf(item);
  return m.top !== 0 || m.right !== 0 || m.bottom !== 0 || m.left !== 0 ? `item ${item.id} has a margin` : null;
}

/**
 * This function gives the reason that `exactNest` refuses an input, or `null` when it accepts the input.
 *
 * - The input is a strip: `fixed` is `width`, with no shape, no inset and no obstacle.
 * - The items are rectangles and polygons, with no lock, no margin and no gap. A curve has no exact no-fit polygon here.
 * - The count of the items is at most `EXACT_NEST_MAX_ITEMS`.
 */
export function exactNestRefusal(input: PackInput): string | null {
  const { container, items } = input;
  if (container.fixed !== "width") return "the container is not a strip of a fixed width";
  if (!(container.w! > 0) || !Number.isFinite(container.w)) return "the strip needs a width above 0";
  if (container.shape !== undefined) return "the strip has a shape";
  if ((container.inset ?? 0) !== 0) return "the strip has an inset";
  if ((input.obstacles?.length ?? 0) > 0) return "the input has obstacles";
  if ((input.gap ?? 0) !== 0 || pairedIds(input).size > 0) return "the input has a gap";
  if (items.length > EXACT_NEST_MAX_ITEMS) return `the input has more than ${EXACT_NEST_MAX_ITEMS} items`;
  for (const item of items) {
    const reason = itemRefusal(item);
    if (reason !== null) return reason;
  }
  return null;
}

/** This function gives one orientation of an item, or `undefined` when no dot keeps it in the strip. */
function poseOf(item: Item, turn: 0 | 90, dot: number, width: number): Pose | undefined {
  const region = outlineOf(turn === 90 ? turnItem(item) : item);
  const { x, y, w, h } = boundsOf(region);
  let firstCol = Math.floor(-x / dot) - 1;
  while (firstCol * dot + x < 0) firstCol++;
  let lastCol = Math.ceil((width - x - w) / dot) + 1;
  while (lastCol * dot + x + w > width) lastCol--;
  let firstRow = Math.floor(-y / dot) - 1;
  while (firstRow * dot + y < 0) firstRow++;
  return lastCol < firstCol ? undefined : { region, turn, bottom: y + h, firstCol, cols: lastCol - firstCol + 1, firstRow };
}

/** This function gives the kinds of the items, the largest area first. A tie keeps the order of the input. */
function kindsOf(items: readonly Item[], dot: number, width: number): Kind[] {
  const found = new Map<string, { poses: Pose[]; items: number[]; area: number }>();
  items.forEach((item, index) => {
    const region = outlineOf(item);
    const key = `${item.turnable === true}:${JSON.stringify(region)}`;
    const kind = found.get(key);
    if (kind !== undefined) {
      kind.items.push(index);
      return;
    }
    const poses = (item.turnable === true ? [0, 90] as const : [0] as const).flatMap((turn) => poseOf(item, turn, dot, width) ?? []);
    if (poses.length === 0) throw new RangeError(`exactNest refuses the input: item ${item.id} has no dot in the strip.`);
    found.set(key, { poses, items: [index], area: regionArea(region) });
  });
  return [...found.values()].sort((a, b) => b.area - a.area);
}

/**
 * This function gives the steps from a pose `a` to a pose `b` that make them overlap. Each step is a pair: the columns, then the rows.
 * These steps are the dots inside the no-fit polygon of the two shapes.
 */
function conflictsOf(a: Pose, b: Pose, dot: number): Int32Array {
  const nofit = noFit(a.region, b.region);
  const corners = nofit.parts.flat();
  const range = (axis: 0 | 1): [number, number] => {
    const values = corners.map((p) => p[axis] / dot);
    return [Math.floor(Math.min(...values)), Math.ceil(Math.max(...values))];
  };
  const [c0, c1] = range(0);
  const [r0, r1] = range(1);
  const steps: number[] = [];
  for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) if (insideNoFit(nofit, c * dot, r * dot)) steps.push(c, r);
  return Int32Array.from(steps);
}

/** The model of one input: the kinds, the grid and the conflicts between each two poses. */
interface Model {
  readonly kinds: readonly Kind[];
  readonly dot: number;
  /** The conflicts by kind and pose of the placed item, then by kind and pose of the other item. */
  readonly conflicts: readonly (readonly (readonly (readonly Int32Array[])[])[])[];
}

/** This function gives the dots of each kind that keep the bottom of the item at or above the target. */
function domainsOf({ kinds, dot }: Model, target: number): Domain[] {
  return kinds.map((kind) => {
    const dots = kind.poses.map((p, pose): Dots => {
      let last = Math.ceil((target - p.bottom) / dot) + 1;
      while (last * dot + p.bottom > target) last--;
      const rows = Math.max(0, last - p.firstRow + 1);
      return { pose, rows, hits: new Uint16Array(rows * p.cols) };
    });
    return { dots, free: dots.reduce((sum, d) => sum + d.hits.length, 0) };
  });
}

/** This function looks for a layout with each bottom at or above the target. `count` gives `false` at the node limit. */
function searchTarget(model: Model, target: number, count: () => boolean): Pass {
  const { kinds, conflicts } = model;
  const domains = domainsOf(model, target);
  const left = kinds.map((k) => k.items.length);
  const path: Spot[] = [];
  let stopped = false;

  /** This function adds or removes the conflicts of a placed item on the dots of each kind that has items left. */
  const mark = (spot: Spot, step: 1 | -1): void => {
    const own = conflicts[spot.kind]![spot.pose]!;
    kinds.forEach((kind, k) => {
      const domain = domains[k]!;
      for (const { pose, rows, hits } of domain.dots) {
        const { firstCol, firstRow, cols } = kind.poses[pose]!;
        const steps = own[k]![pose]!;
        for (let i = 0; i < steps.length; i += 2) {
          const c = spot.col + steps[i]! - firstCol;
          const r = spot.row + steps[i + 1]! - firstRow;
          if (c < 0 || r < 0 || c >= cols || r >= rows) continue;
          const at = r * cols + c;
          if (step === 1 ? hits[at]!++ === 0 : --hits[at]! === 0) domain.free -= step;
        }
      }
    });
  };

  /** This function gives the kind with the fewest free dots for each item that is left, or -1 when a kind has too few dots. */
  const nextKind = (): number => {
    let best = -1;
    for (let k = 0; k < kinds.length; k++) {
      if (left[k] === 0) continue;
      if (domains[k]!.free < left[k]!) return -1;
      if (best < 0 || domains[k]!.free < domains[best]!.free) best = k;
    }
    return best;
  };

  const search = (rest: number): boolean => {
    if (rest === 0) return true;
    const k = nextKind();
    if (k < 0) return false;
    const domain = domains[k]!;
    const tried: [Uint16Array, number][] = [];
    left[k]!--;
    let found = false;
    // A dot that failed for one item of the kind also fails for each other item of the kind in this node. Thus it stays closed.
    scan: for (const { pose, rows, hits } of domain.dots) {
      const { firstCol, firstRow, cols } = kinds[k]!.poses[pose]!;
      for (let at = 0; at < rows * cols; at++) {
        if (hits[at] !== 0) continue;
        if (!count()) {
          stopped = true;
          break scan;
        }
        const spot: Spot = { kind: k, pose, col: firstCol + (at % cols), row: firstRow + Math.floor(at / cols) };
        path.push(spot);
        mark(spot, 1);
        found = search(rest - 1);
        mark(spot, -1);
        if (found || stopped) break scan;
        path.pop();
        hits[at]!++;
        domain.free--;
        tried.push([hits, at]);
      }
    }
    for (const [hits, at] of tried) hits[at]!--;
    domain.free += tried.length;
    left[k]!++;
    return found;
  };

  if (search(left.reduce((a, b) => a + b, 0))) return path;
  return stopped ? "stopped" : "none";
}

/** This function gives each height that a layout can have from `low` to `high`, in order. A height is the bottom of a pose on a row of dots. */
function levelsOf({ kinds, dot }: Model, low: number, high: number): number[] {
  const levels = new Set<number>();
  for (const { bottom, firstRow } of kinds.flatMap((k) => k.poses)) {
    for (let row = Math.max(firstRow, Math.floor((low - bottom) / dot)); row * dot + bottom <= high; row++) if (row * dot + bottom >= low) levels.add(row * dot + bottom);
  }
  return [...levels].sort((a, b) => a - b);
}

/** This function gives the layout of the spots, in the order of the input items. */
function placementsOf({ kinds, dot }: Model, items: readonly Item[], spots: readonly Spot[]): Placement[] {
  const next = kinds.map((k) => [...k.items]);
  const placed = new Array<Placement>(items.length);
  for (const { kind, pose, col, row } of spots) {
    const index = next[kind]!.shift()!;
    const place: Placement = { id: items[index]!.id, x: col * dot, y: row * dot };
    placed[index] = kinds[kind]!.poses[pose]!.turn === 90 ? { ...place, turn: 90 } : place;
  }
  return placed;
}

/**
 * This function gives the least height of a strip for few polygons on a grid of dots. When the node limit stops it, it gives the best height and a lower bound.
 * It throws a `RangeError` for an input that `exactNestRefusal` refuses, for an item with no dot in the strip, and for a bad option.
 *
 * The model is the dotted-board model of Toledo 2013. It has one binary for each kind of item, turn and dot, and one constraint for each conflict of two dots.
 *
 * - The origin of each item is on a dot: a whole multiple of `dot` on each axis. A turnable item can also turn by 90 degrees.
 * - Two dots conflict when the second one is inside the no-fit polygon of the two shapes. Shapes that touch do not conflict.
 * - The first layout comes from `packRasterNofit` on the same dots. The first bound is the largest of the area and the tallest item.
 * - Each pass looks for a layout up to a target height, and it halves the range of the heights that a layout can have.
 * - A node takes the kind with the fewest free dots, and it tries each of these dots. It closes the dots that conflict for each other kind.
 *   A kind with fewer free dots than items ends the branch.
 *
 * The status `optimal` is exact on the dots only: a layout off the dots can be lower. Half the distance keeps each dot, so its optimum is not higher.
 * The node limit is the only limit. There is no clock, so the same input gives the same result on each machine.
 *
 * @example
 * ```ts
 * const result = exactNest({ container: { fixed: "width", w: 10 }, items }, { dot: 0.5 });
 * if (result.status === "optimal") result.height; // no layout of these items on the dots is lower
 * ```
 */
export function exactNest(input: PackInput, options: ExactNestOptions = {}): ExactNestResult {
  const refusal = exactNestRefusal(input);
  if (refusal !== null) throw new RangeError(`exactNest refuses the input: ${refusal}.`);
  const nodeLimit = options.nodeLimit ?? EXACT_NEST_NODE_LIMIT;
  if (!Number.isInteger(nodeLimit) || nodeLimit < 1) throw new RangeError(`The node limit of exactNest is a whole number of 1 or more, not ${String(nodeLimit)}.`);
  const width = input.container.w!;
  const dot = rasterCell(options.dot ?? width / DEFAULT_COLUMNS);
  if (width / dot > EXACT_NEST_MAX_COLUMNS) throw new RangeError(`The dot ${dot} of exactNest gives more than ${EXACT_NEST_MAX_COLUMNS} columns. Use a larger dot.`);

  const kinds = kindsOf(input.items, dot, width);
  const conflicts = kinds.map((a) => a.poses.map((p) => kinds.map((b) => b.poses.map((q) => conflictsOf(p, q, dot)))));
  const model: Model = { kinds, dot, conflicts };
  let nodes = 0;
  const count = (): boolean => nodes < nodeLimit && ++nodes > 0;

  const first = packRasterNofit(input, { cell: dot });
  let placements: readonly Placement[] = first.placements;
  const tallest = Math.max(0, ...kinds.map((k) => Math.min(...k.poses.map((p) => p.firstRow * dot + p.bottom))));
  // The share keeps the float error of the area sum out of the bound.
  const area = (kinds.reduce((sum, k) => sum + k.area * k.items.length, 0) / width) * (1 - 1e-9);
  const levels = levelsOf(model, Math.max(tallest, area), first.size.h!);
  let low = 0;
  let high = Math.max(0, levels.length - 1);
  let status: ExactNestResult["status"] = "optimal";
  while (low < high) {
    // The first target is the bound itself. Then the targets halve the range.
    const target = nodes === 0 ? low : low + Math.floor((high - 1 - low) / 2);
    const pass = searchTarget(model, levels[target]!, count);
    if (pass === "stopped") {
      status = "limit";
      break;
    }
    if (pass === "none") {
      low = target + 1;
      continue;
    }
    placements = placementsOf(model, input.items, pass);
    high = levels.indexOf(Math.max(...pass.map((s) => s.row * dot + kinds[s.kind]!.poses[s.pose]!.bottom)));
  }
  const height = levels[high] ?? 0;
  const measures = { "pack.overflow": 0, "nest.dot": dot, "nest.nodes": nodes, "nest.optimal": status === "optimal" ? 1 : 0, "nest.lowerBound": levels[low] ?? 0 };
  const output: PackOutput = { placements, overflow: [], size: { w: width, h: height }, moved: [], trace: [{ id: EXACT_NEST_STAGE, measures }] };
  return { status, proof: status === "limit" ? null : high === 0 ? "bound" : "exhausted", height, lowerBound: levels[low] ?? 0, output, dot, nodes };
}
