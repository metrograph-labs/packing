// The packing of the parts of a drawn graph, of roadmap item k55 (docs/PACKER.md, "The parts of a graph").
// No default uses it.

import { stronglyConnectedComponents } from "@mark1russell7/collections/graph";
import type { PackOutput, Placement } from "./contract.ts";
import type { ItemLink } from "./order.ts";

/** The id of the trace stage of `packComponents`. */
export const COMPONENTS_STAGE = "components";

/** A box of a drawing, with its place. */
export interface DrawnBox {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

/** A drawing of a graph that has more than one part. */
export interface DrawnGraph {
  readonly boxes: readonly DrawnBox[];
  /** The links between the boxes. `a` and `b` are indexes into `boxes`. */
  readonly links: readonly ItemLink[];
  /** The least space between the boxes of two parts. The default is 0. */
  readonly gap?: number;
  /** The width divided by the height that the whole aims at. The default is 1. */
  readonly aspect?: number;
}

/** A way to put the parts: as sets of grid cells, or as their bounding boxes. */
export type ComponentPacker = "polyomino" | "boxes";

/** The options of `packComponents`. */
export interface ComponentOptions {
  /** The way to put the parts. The default is `polyomino`. */
  readonly by?: ComponentPacker;
  /** The target count of the grid cells of each part, for `polyomino`. More cells are slower and closer. The default is 100. */
  readonly cells?: number;
}

/** A part of the drawing: its boxes, its links and its bounding box with half the gap on each side. */
interface Part {
  readonly boxes: readonly number[];
  readonly links: readonly ItemLink[];
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

/** A place of a part. */
interface Spot {
  x: number;
  y: number;
}

/**
 * This function gives the connected parts of a graph of `count` nodes. The direction of a link has no meaning.
 * Each part has its nodes in increasing order, and the parts are in the order of their first nodes.
 */
export function componentsOf(count: number, links: readonly ItemLink[]): number[][] {
  const near: number[][] = Array.from({ length: count }, () => []);
  for (const { a, b } of links) {
    if (near[a] === undefined || near[b] === undefined) throw new RangeError(`The link of ${a} and ${b} is not between two of the ${count} boxes.`);
    near[a].push(b);
    near[b].push(a);
  }
  return stronglyConnectedComponents(near.keys(), (i) => near[i]!)
    .map((part) => [...part].sort((a, b) => a - b))
    .sort((a, b) => a[0]! - b[0]!);
}

/** This function gives the parts of a drawing with their bounding boxes. */
function partsOf(graph: DrawnGraph): Part[] {
  const { boxes, links } = graph;
  const pad = (graph.gap ?? 0) / 2;
  const ids = componentsOf(boxes.length, links);
  const partOf = new Array<number>(boxes.length).fill(0);
  ids.forEach((part, k) => part.forEach((i) => (partOf[i] = k)));
  const lists: ItemLink[][] = ids.map(() => []);
  for (const link of links) lists[partOf[link.a]!]!.push(link);
  return ids.map((part, k) => {
    const all = part.map((i) => boxes[i]!);
    const x = Math.min(...all.map((b) => b.x)) - pad;
    const y = Math.min(...all.map((b) => b.y)) - pad;
    return { boxes: part, links: lists[k]!, x, y, w: Math.max(...all.map((b) => b.x + b.w)) + pad - x, h: Math.max(...all.map((b) => b.y + b.h)) + pad - y };
  });
}

/**
 * This function gives the side of a grid cell, so that the mean part has about `cells` cells.
 * A part of `w` by `h` takes about `(w / side + 1) * (h / side + 1)` cells. The side is the positive root of the sum of that rule.
 */
function cellSide(parts: readonly Part[], cells: number): number {
  const a = (cells - 1) * parts.length;
  const b = parts.reduce((sum, p) => sum + p.w + p.h, 0);
  const c = parts.reduce((sum, p) => sum + p.w * p.h, 0);
  return (b + Math.sqrt(b * b + 4 * a * c)) / (2 * a);
}

/** This function gives the cells of the parts of a line from one point to another, as `[column, row]`. */
function lineCells(x0: number, y0: number, x1: number, y1: number, side: number, visit: (cx: number, cy: number) => void): void {
  // Each crossing of a grid line starts a new cell. The middle of two crossings is inside its cell.
  const cuts = [0, 1];
  for (const [from, to] of [[x0, x1], [y0, y1]] as const) {
    if (from === to) continue;
    for (let k = Math.ceil(Math.min(from, to) / side); k * side < Math.max(from, to); k++) cuts.push((k * side - from) / (to - from));
  }
  cuts.sort((a, b) => a - b);
  for (let i = 1; i < cuts.length; i++) {
    const t = (cuts[i - 1]! + cuts[i]!) / 2;
    visit(Math.floor((x0 + t * (x1 - x0)) / side), Math.floor((y0 + t * (y1 - y0)) / side));
  }
}

/** This function gives the polyomino of a part: the cells that its boxes and its links touch, as `[column, row]`. */
function polyominoOf(graph: DrawnGraph, part: Part, side: number): [number, number][] {
  const pad = (graph.gap ?? 0) / 2;
  const cells = new Map<string, [number, number]>();
  const visit = (cx: number, cy: number): void => void cells.set(`${cx},${cy}`, [cx, cy]);
  for (const i of part.boxes) {
    const b = graph.boxes[i]!;
    const last = (v: number): number => Math.ceil(v / side - 1e-9) - 1;
    const x = b.x - pad - part.x;
    const y = b.y - pad - part.y;
    for (let cy = Math.floor(y / side + 1e-9); cy <= last(y + b.h + 2 * pad); cy++) {
      for (let cx = Math.floor(x / side + 1e-9); cx <= last(x + b.w + 2 * pad); cx++) visit(cx, cy);
    }
  }
  for (const { a, b } of part.links) {
    const [p, q] = [graph.boxes[a]!, graph.boxes[b]!];
    lineCells(p.x + p.w / 2 - part.x, p.y + p.h / 2 - part.y, q.x + q.w / 2 - part.x, q.y + q.h / 2 - part.y, side, visit);
  }
  return [...cells.values()];
}

/** This function puts the polyominoes from the largest, each one on the free cells nearest to the center. */
function placePolyominoes(graph: DrawnGraph, parts: readonly Part[], cells: number): { spots: Spot[]; side: number; used: number } {
  const side = cellSide(parts, cells);
  const root = Math.sqrt(graph.aspect ?? 1);
  const shapes = parts.map((part) => polyominoOf(graph, part, side));
  const used = new Set<number>();
  const key = (x: number, y: number): number => (x + 2 ** 20) * 2 ** 21 + y + 2 ** 20;
  const spots: Spot[] = parts.map(() => ({ x: 0, y: 0 }));
  const order = parts.map((_, k) => k).sort((a, b) => shapes[b]!.length - shapes[a]!.length || a - b);
  for (const k of order) {
    const shape = shapes[k]!;
    const midX = Math.floor(parts[k]!.w / side / 2);
    const midY = Math.floor(parts[k]!.h / side / 2);
    const fits = (dx: number, dy: number): boolean => shape.every(([cx, cy]) => !used.has(key(cx + dx - midX, cy + dy - midY)));
    let found: [number, number] | undefined;
    for (let ring = 0, wide = -1, high = -1; found === undefined; ring++) {
      const [w, h] = [Math.round(ring * root), Math.round(ring / root)];
      const next: [number, number][] = [];
      for (let dy = -h; dy <= h; dy++) for (let dx = -w; dx <= w; dx++) if (Math.abs(dx) > wide || Math.abs(dy) > high) next.push([dx, dy]);
      // The nearest place of the ring comes first. A tie takes the place higher up, then the place more to the left.
      next.sort((p, q) => (p[0] / root) ** 2 + (p[1] * root) ** 2 - (q[0] / root) ** 2 - (q[1] * root) ** 2 || p[1] - q[1] || p[0] - q[0]);
      found = next.find(([dx, dy]) => fits(dx, dy));
      [wide, high] = [w, h];
    }
    const [dx, dy] = [found[0] - midX, found[1] - midY];
    for (const [cx, cy] of shape) used.add(key(cx + dx, cy + dy));
    spots[k] = { x: dx * side, y: dy * side };
  }
  return { spots, side, used: used.size };
}

/** This function puts the bounding boxes from the largest, each one at the corner that keeps the whole smallest for its aspect. */
function placeBoxes(graph: DrawnGraph, parts: readonly Part[]): Spot[] {
  const aspect = graph.aspect ?? 1;
  const spots: Spot[] = parts.map(() => ({ x: 0, y: 0 }));
  const done: number[] = [];
  let [width, height] = [0, 0];
  for (const k of parts.map((_, i) => i).sort((a, b) => parts[b]!.w * parts[b]!.h - parts[a]!.w * parts[a]!.h || a - b)) {
    const { w, h } = parts[k]!;
    let best: { x: number; y: number; long: number; area: number } | null = null;
    for (const y of [0, ...done.map((i) => spots[i]!.y + parts[i]!.h)]) {
      for (const x of [0, ...done.map((i) => spots[i]!.x + parts[i]!.w)]) {
        const [W, H] = [Math.max(width, x + w), Math.max(height, y + h)];
        const at = { x, y, long: Math.max(W / aspect, H), area: W * H };
        if (best !== null && (at.long - best.long || at.area - best.area || at.y - best.y || at.x - best.x) >= 0) continue;
        if (done.every((i) => x + w <= spots[i]!.x || spots[i]!.x + parts[i]!.w <= x || y + h <= spots[i]!.y || spots[i]!.y + parts[i]!.h <= y)) best = at;
      }
    }
    spots[k] = { x: best!.x, y: best!.y };
    width = Math.max(width, best!.x + w);
    height = Math.max(height, best!.y + h);
    done.push(k);
  }
  return spots;
}

/**
 * This function packs the parts of a drawn graph. Each part moves as one rigid drawing, so its inner layout does not change.
 *
 * - `polyomino` (Freivalds 2002) covers the boxes and the links of each part with the cells of a grid. From the largest part, each one
 *   goes on the free cells nearest to the center. A small part can go in a bay of a large part, and no link of one part crosses another part.
 * - `boxes` puts the bounding box of each part, from the largest. The place is the corner that keeps the whole smallest for the aspect.
 *
 * A link is a straight line between the centers of its two boxes. The output has the new place of each box, from 0, 0.
 * The trace has one stage, `COMPONENTS_STAGE`: the count of the parts, and for `polyomino` the side and the count of the cells.
 *
 * @example
 * ```ts
 * const { placements } = packComponents({ boxes, links, gap: 10, aspect: 16 / 9 });
 * ```
 */
export function packComponents(graph: DrawnGraph, options: ComponentOptions = {}): PackOutput {
  const cells = options.cells ?? 100;
  if (!(cells > 1) || !Number.isFinite(cells)) throw new RangeError("packComponents: the option cells needs a finite number above 1.");
  if (!((graph.aspect ?? 1) > 0) || !((graph.gap ?? 0) >= 0)) throw new RangeError("packComponents: the aspect needs a number above 0, and the gap needs 0 or more.");
  for (const b of graph.boxes) if (!(b.w > 0) || !(b.h > 0) || ![b.x, b.y, b.w, b.h].every(Number.isFinite)) throw new RangeError(`packComponents: the box ${b.id} needs a finite place and positive sizes.`);
  const parts = partsOf(graph);
  if (parts.length === 0) return { placements: [], overflow: [], size: { w: 0, h: 0 }, moved: [], trace: [{ id: COMPONENTS_STAGE, measures: { "part.count": 0 } }] };
  const measures: Record<string, number> = { "part.count": parts.length };
  let spots: Spot[];
  if (options.by === "boxes") spots = placeBoxes(graph, parts);
  else {
    const { spots: found, side, used } = placePolyominoes(graph, parts, cells);
    spots = found;
    measures["cell.side"] = side;
    measures["cell.count"] = used;
  }
  const placements: Placement[] = graph.boxes.map((b) => ({ id: b.id, x: b.x, y: b.y }));
  parts.forEach((part, k) => {
    for (const i of part.boxes) placements[i] = { id: graph.boxes[i]!.id, x: graph.boxes[i]!.x - part.x + spots[k]!.x, y: graph.boxes[i]!.y - part.y + spots[k]!.y };
  });
  const left = Math.min(...placements.map((p) => p.x));
  const top = Math.min(...placements.map((p) => p.y));
  const moved = placements.map((p) => ({ id: p.id, x: p.x - left, y: p.y - top }));
  const size = { w: Math.max(...moved.map((p, i) => p.x + graph.boxes[i]!.w)), h: Math.max(...moved.map((p, i) => p.y + graph.boxes[i]!.h)) };
  return { placements: moved, overflow: [], size, moved: [], trace: [{ id: COMPONENTS_STAGE, measures }] };
}
