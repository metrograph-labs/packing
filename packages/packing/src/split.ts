// The split of the free space as a stage of its own (roadmap item k41, docs/PACKER.md "The stages").
// A split gives the parts of an input. `packParts` packs the items into the parts, one part after another, with one
// placement strategy. Thus a strategy that packs one rectangle packs around the obstacles through any split.

import { turnItem, type Item, type LayoutContainer, type PackInput, type PackOutput, type Placement } from "./contract.ts";
import { buildFrame, extentOf, type Frame } from "./frame.ts";
import { spaceOf, spaceParts, type FreeSpace, type SpaceRect } from "./space.ts";
import { cellOf, UnsupportedCell, type PackContext, type Strategy } from "./strategy.ts";

/**
 * A part of the free space: the rectangle of a container with no inset, in the coordinates of the container. An item with
 * its margin goes in the part, and the part keeps the gap to each other part.
 */
export interface Part {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  /** The width. `Infinity` is a free width. */
  readonly w: number;
  /** The height. `Infinity` is a free height. */
  readonly h: number;
  /** The value `true` tells that the part is the container of the input, with its shape, its inset and its obstacles. */
  readonly whole?: boolean;
}

/** A split of the free space around the obstacles and the locked items. */
export interface Split {
  readonly id: string;
  /** This method gives the parts of an input, in reading order. It throws `UnsupportedCell` for an input outside its cells. */
  split(input: PackInput): Part[];
}

/** The split `one-region` gives one part: the container itself. Through `packParts`, it gives the output of the placement. */
export const oneRegion: Split = {
  id: "one-region",
  split(input) {
    return [{ id: "whole", x: 0, y: 0, w: input.container.w ?? Infinity, h: input.container.h ?? Infinity, whole: true }];
  },
};

/** A free rectangle of a band, in the coordinates of the frame of `buildFrame`. The last band of a free height has the height `Infinity`. */
export interface FreeBand extends SpaceRect {
  /** The index of the band, from the top. */
  readonly band: number;
}

/**
 * This function cuts the free space of an input into bands. The cuts are the top edges and the bottom edges of the rectangle
 * obstacles and the locked items. It gives each free x-span of each band, in reading order. `obstacleCuts` and `partMeasures` read it.
 *
 * It throws `UnsupportedCell` for a shaped container, a free width, a container with no fixed side and an obstacle that moves.
 */
export function freeBands(input: PackInput): { frame: Frame; space: FreeSpace; bands: FreeBand[] } {
  const cell = cellOf(input);
  if (cell.containerShape !== "rect") throw new UnsupportedCell("containerShape", cell.containerShape);
  if (cell.containerSize !== "fixed" && cell.containerSize !== "freeHeight") throw new UnsupportedCell("containerSize", cell.containerSize);
  if (cell.obstacleMove !== undefined && cell.obstacleMove !== "fixed") throw new UnsupportedCell("obstacleMove", cell.obstacleMove);
  const frame = buildFrame(input);
  const space = spaceOf(input, frame);
  const end = space.h;
  const edges = new Set<number>([0]);
  for (const r of spaceParts(space)?.holes ?? []) for (const y of [r.y, r.y + r.h]) if (y > 0 && y < end) edges.add(y);
  const ys = [...edges].sort((a, b) => a - b);
  ys.push(end);
  const bands: FreeBand[] = [];
  for (let i = 0; i + 1 < ys.length; i++) {
    const y = ys[i]!;
    const h = ys[i + 1]! - y;
    for (const span of space.band(y, ys[i + 1]!)) {
      const x = Math.max(0, span.start);
      const w = Math.min(space.w, span.end) - x;
      if (w > 0 && h > 0) bands.push({ band: i, x, y, w, h });
    }
  }
  return { frame, space, bands };
}

/**
 * The split `obstacle-cuts` cuts the free space into bands at each top edge and each bottom edge of each rectangle
 * obstacle and locked item. Each free x-span of a band is a part.
 *
 * - It takes a rectangle container with a fixed size or a free height, and obstacles that do not move.
 * - The parts do not overlap. A span or a band that is no wider than the gap holds no item, so it is no part.
 * - Without a gap, the area of the parts is the free area of the frame of `freeSpace`.
 * - The last band of a free height has the height `Infinity`.
 */
export const obstacleCuts: Split = {
  id: "obstacle-cuts",
  split(input) {
    const { frame, bands } = freeBands(input);
    const g = input.gap ?? 0;
    const half = g / 2;
    const parts: Part[] = [];
    for (const b of bands) {
      const w = b.w - g;
      const h = b.h - g;
      if (!(w > 0) || !(h > 0)) continue;
      parts.push({ id: `band${b.band}.${parts.length}`, x: b.x + half + frame.ox, y: b.y + half + frame.oy, w, h });
    }
    return parts;
  },
};

/** The free space of an input as the free cells of a grid. The lines of the grid are the edges of the blockers. */
interface FreeCells {
  readonly frame: Frame;
  readonly xs: readonly number[];
  readonly ys: readonly number[];
  /** The value for the row and the column of a cell tells that the cell is free. */
  readonly free: boolean[][];
  /** The band under the last blocker of a free height. It has the full width and the height `Infinity`. */
  readonly rest: FreeBand | undefined;
}

/** This function gives the free cells of an input. The row below the last blocker of a free height is not in the grid. */
function freeCells(input: PackInput): FreeCells {
  const { frame, bands } = freeBands(input);
  const finite = bands.filter((b) => Number.isFinite(b.h));
  const sorted = (values: readonly number[]): number[] => [...new Set(values)].sort((a, b) => a - b);
  const xs = sorted(finite.flatMap((b) => [b.x, b.x + b.w]));
  const ys = sorted(finite.flatMap((b) => [b.y, b.y + b.h]));
  const free = ys.slice(1).map((_, row) => {
    const spans = finite.filter((b) => b.y <= ys[row]! && b.y + b.h >= ys[row + 1]!);
    return xs.slice(1).map((__, col) => spans.some((b) => b.x <= xs[col]! && b.x + b.w >= xs[col + 1]!));
  });
  return { frame, xs, ys, free, rest: bands.find((b) => !Number.isFinite(b.h)) };
}

/** This function gives rectangles of the frame as parts, in reading order. A rectangle that is no wider than the gap is no part. */
function partsOf(input: PackInput, cells: FreeCells, rects: readonly SpaceRect[], name: string): Part[] {
  const g = input.gap ?? 0;
  const { ox, oy } = cells.frame;
  return [...rects, ...(cells.rest === undefined ? [] : [cells.rest])]
    .filter((r) => r.w > g && r.h > g)
    .sort((a, b) => a.y - b.y || a.x - b.x)
    .map((r, i) => ({ id: `${name}${i}`, x: r.x + g / 2 + ox, y: r.y + g / 2 + oy, w: r.w - g, h: r.h - g }));
}

/** This function gives the rectangle from one cell to another cell of the grid, with the two cells. */
function cellRect({ xs, ys }: FreeCells, row0: number, col0: number, row1: number, col1: number): SpaceRect {
  return { x: xs[col0]!, y: ys[row0]!, w: xs[col1 + 1]! - xs[col0]!, h: ys[row1 + 1]! - ys[row0]! };
}

/** This function gives the largest rectangle of free cells as its first and last row and column, or `undefined` for no free cell. */
function largestFree(cells: FreeCells): readonly [number, number, number, number] | undefined {
  const { xs, free } = cells;
  let best: readonly [number, number, number, number] | undefined;
  let most = 0;
  for (let row0 = 0; row0 < free.length; row0++) {
    const open = xs.slice(1).map(() => true);
    for (let row1 = row0; row1 < free.length; row1++) {
      let start = 0;
      for (let col = 0; col < open.length; col++) {
        open[col] = open[col]! && free[row1]![col]!;
        if (!open[col]) {
          start = col + 1;
          continue;
        }
        const r = cellRect(cells, row0, start, row1, col);
        if (r.w * r.h > most) {
          most = r.w * r.h;
          best = [row0, start, row1, col];
        }
      }
    }
  }
  return best;
}

/**
 * The split `maximal-rects` takes the largest empty rectangle as a part, and it does so again in the free space that is
 * left. Thus each part is a maximal empty rectangle of the space that the parts before it leave.
 *
 * - It takes the inputs of `obstacleCuts`. The parts do not overlap, and without a gap they fill the free space.
 * - The band below the last obstacle of a free height is one part with the height `Infinity`.
 */
export const maximalRects: Split = {
  id: "maximal-rects",
  split(input) {
    const cells = freeCells(input);
    const rects: SpaceRect[] = [];
    for (let at = largestFree(cells); at !== undefined; at = largestFree(cells)) {
      const [row0, col0, row1, col1] = at;
      rects.push(cellRect(cells, row0, col0, row1, col1));
      for (let row = row0; row <= row1; row++) cells.free[row]!.fill(false, col0, col1 + 1);
    }
    return partsOf(input, cells, rects, "rect");
  },
};

/**
 * The split `slabs` cuts the free space into upright slabs at each left edge and each right edge of each obstacle and
 * locked item. Each free y-span of a slab is a part. It is `obstacleCuts` with the axes changed.
 *
 * - It takes the inputs of `obstacleCuts`. The parts do not overlap, and without a gap they fill the free space.
 * - With a free height, the slabs end at the last obstacle. The band below it is one part with the height `Infinity`.
 */
export const slabs: Split = {
  id: "slabs",
  split(input) {
    const cells = freeCells(input);
    const { xs, free } = cells;
    const rects: SpaceRect[] = [];
    for (let col = 0; col + 1 < xs.length; col++) {
      let start = 0;
      for (let row = 0; row <= free.length; row++) {
        if (row < free.length && free[row]![col]!) continue;
        if (row > start) rects.push(cellRect(cells, start, col, row - 1, col));
        start = row + 1;
      }
    }
    return partsOf(input, cells, rects, "slab");
  },
};

/**
 * The split `cells` cuts the free space at each edge of each obstacle and locked item, in the two axes. Each free cell of
 * that grid is a part. It gives the most parts and the smallest ones.
 *
 * - It takes the inputs of `obstacleCuts`. The parts do not overlap, and without a gap they fill the free space.
 * - With a free height, the grid ends at the last obstacle. The band below it is one part with the height `Infinity`.
 */
export const gridCells: Split = {
  id: "cells",
  split(input) {
    const cells = freeCells(input);
    const rects = cells.free.flatMap((line, row) => line.flatMap((free, col) => (free ? [cellRect(cells, row, col, row, col)] : [])));
    return partsOf(input, cells, rects, "cell");
  },
};

/** The splits of this module, by id. */
export const SPLITS: Readonly<Record<string, Split>> = Object.freeze(Object.fromEntries([oneRegion, obstacleCuts, maximalRects, slabs, gridCells].map((s) => [s.id, s])));

/** This function gives the container of a part. A part with the height `Infinity` gives a free height. */
function containerOf(part: Part): LayoutContainer {
  return Number.isFinite(part.h) ? { w: part.w, h: part.h, fixed: "size" } : { w: part.w, fixed: "width" };
}

/**
 * This function packs an input through a split. It gives the items to the parts in reading order. Each part, in the
 * order of the split, packs the items that are left with `place`. An item that no part takes goes to the overflow.
 *
 * - A split that gives one part with `whole` gives the output of `place` for the input, byte for byte.
 * - A locked item keeps its position. An obstacle stays out of each part, so a sub-input has no obstacle.
 * - The size of the output reads the placements, as each strategy does. The trace has one stage, `split:<id>`.
 * - It throws a `RangeError` for an input with `pairGaps`, because a part keeps only the gap of the input to the next part.
 */
export function packParts(input: PackInput, split: Split, place: Strategy, options: unknown, context: PackContext): PackOutput {
  const parts = split.split(input);
  if (parts.length === 1 && parts[0]!.whole === true) return place.pack(input, options, context);
  if (parts.some((p) => p.whole === true)) throw new RangeError(`The split "${split.id}" gives a whole part with other parts.`);
  if ((input.pairGaps ?? []).length > 0) throw new RangeError("packParts does not take an input with pairGaps.");

  const placements: Placement[] = [];
  let left: Item[] = [];
  for (const item of input.items) {
    if (item.locked === true && item.x !== undefined && item.y !== undefined) placements.push({ id: item.id, x: item.x, y: item.y });
    else left.push(item);
  }
  let used = 0;
  for (const part of parts) {
    if (left.length === 0) break;
    const sub: PackInput = { container: containerOf(part), items: left, ...(input.gap === undefined ? {} : { gap: input.gap }) };
    const out = place.pack(sub, options, context);
    if (out.placements.length === 0) continue;
    used++;
    const taken = new Set<string>();
    for (const p of out.placements) {
      placements.push({ ...p, x: p.x + part.x, y: p.y + part.y });
      taken.add(p.id);
    }
    left = left.filter((i) => !taken.has(i.id));
  }

  const frame = buildFrame(input);
  const { right, bottom } = extentOf(input, placements, [], frame.bounds, frame.inset, turnItem);
  return {
    placements,
    overflow: left.map((i) => i.id),
    size: { w: Number.isFinite(frame.bounds.w) ? frame.bounds.w : right, h: Number.isFinite(frame.bounds.h) ? frame.bounds.h : bottom },
    moved: [],
    trace: [{ id: `split:${split.id}`, measures: { "pack.split.parts": parts.length, "pack.split.used": used } }],
  };
}
