// The shared parts of the packers on exact no-fit polygons (`src/polygon-blf.ts` and `src/polygon-gls.ts`): the outlines of the items,
// one no-fit polygon for each pair of outlines, the walls and the output.

import { boundsOf, regionArea } from "@mark1russell7/layout-contract";
import { marginOf, turnItem, type Item, type PackInput, type PackOutput, type Placement, type Region } from "./contract.ts";
import type { Corner } from "./convex.ts";
import { noFit, type NoFit } from "./no-fit.ts";
import { outlineOf, wallsOf } from "./raster-nofit.ts";

/** A box by its two corners. */
export interface Extent {
  readonly x0: number;
  readonly y0: number;
  readonly x1: number;
  readonly y1: number;
}

/** One orientation of one outline. Items with the same outline share one stamp. */
export interface OutlineStamp {
  readonly index: number;
  readonly region: Region;
  readonly extent: Extent;
  readonly turn: 0 | 90;
}

/** One free item with its orientations. The first one has no turn. */
export interface OutlinePiece {
  readonly index: number;
  readonly id: string;
  readonly area: number;
  readonly stamps: readonly OutlineStamp[];
}

/** An outline at a place. */
export interface PlacedStamp {
  readonly stamp: OutlineStamp;
  readonly x: number;
  readonly y: number;
}

/** The no-fit polygon of a fixed and a moving stamp, with the box around it and its sides as a flat list. */
export interface PairNofit {
  readonly nofit: NoFit;
  readonly box: Extent;
  /** The sides of the outlines and the slits, as `x0, y0, x1, y1` for each one. */
  readonly sides: Float64Array;
  /** The corners of the sides and the single places, as `x, y` for each one. */
  readonly corners: Float64Array;
}

/** This function gives the extent of a region. */
function extentOf(region: Region): Extent {
  const b = boundsOf(region);
  return { x0: b.x, y0: b.y, x1: b.x + b.w, y1: b.y + b.h };
}

/** This function gives the box around rings of points. */
function boxOf(rings: readonly (readonly (readonly [number, number])[])[]): Extent {
  let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const [x, y] of rings.flat()) {
    x0 = Math.min(x0, x);
    y0 = Math.min(y0, y);
    x1 = Math.max(x1, x);
    y1 = Math.max(y1, y);
  }
  return { x0, y0, x1, y1 };
}

/** The stamps of a pack and the no-fit polygon of each pair of them. It makes a no-fit polygon at the first question. */
export class NofitTable {
  readonly #stamps = new Map<string, OutlineStamp>();
  readonly #pairs = new Map<number, PairNofit>();

  /** The count of the no-fit polygons that the table has. */
  get size(): number {
    return this.#pairs.size;
  }

  /** This function gives the stamp of an outline. The same outline gives the same stamp. */
  stamp(region: Region, turn: 0 | 90 = 0): OutlineStamp {
    const key = `${turn}:${JSON.stringify(region)}`;
    let stamp = this.#stamps.get(key);
    if (stamp === undefined) this.#stamps.set(key, (stamp = { index: this.#stamps.size, region, extent: extentOf(region), turn }));
    return stamp;
  }

  /** This function gives the no-fit polygon of a fixed stamp and a moving stamp. */
  between(fixed: OutlineStamp, moving: OutlineStamp): PairNofit {
    const key = fixed.index * 2 ** 26 + moving.index;
    let pair = this.#pairs.get(key);
    if (pair === undefined) this.#pairs.set(key, (pair = pairOf(noFit(fixed.region, moving.region))));
    return pair;
  }
}

/** This function gives the flat lists of a no-fit polygon. */
function pairOf(nofit: NoFit): PairNofit {
  const sides: number[] = [];
  const corners: number[] = nofit.points.flat();
  const add = (a: Corner | readonly [number, number], b: Corner | readonly [number, number]): void => {
    sides.push(a[0], a[1], b[0], b[1]);
    corners.push(a[0], a[1]);
  };
  for (const outline of nofit.outlines) {
    for (const ring of [outline.points, ...(outline.holes ?? [])]) ring.forEach((p, i) => add(p, ring[(i + 1) % ring.length]!));
  }
  for (const [a, b] of nofit.slits) {
    add(a, b);
    corners.push(b[0], b[1]);
  }
  return { nofit, box: boxOf(nofit.parts), sides: Float64Array.from(sides), corners: Float64Array.from(corners) };
}

/** The facts of a pack for a packer on no-fit polygons. */
export interface NofitBoard {
  readonly table: NofitTable;
  readonly walls: Extent;
  readonly pieces: readonly OutlinePiece[];
  /** The obstacles and the locked items. */
  readonly fixed: readonly PlacedStamp[];
  /** The lowest bottom of a locked item, or `-Infinity`. */
  readonly lockedBottom: number;
}

/** This function tells if an item keeps its place. */
function isLocked(item: Item): boolean {
  return item.locked === true && item.x !== undefined && item.y !== undefined;
}

/** This function gives the reason why the packers on no-fit polygons cannot pack an input, or `null`. */
export function nofitRefusal(input: PackInput): string | null {
  const { container } = input;
  if (container.fixed !== "size" && container.fixed !== "width") return `it needs a container with fixed "size" or "width", not "${container.fixed}"`;
  if (container.shape !== undefined && container.shape.kind !== "rect") return "it reads only a rectangle as the container shape";
  if ((input.gap ?? 0) !== 0 || (input.pairGaps?.length ?? 0) > 0) return "it reads no gap and no pairGaps";
  for (const item of input.items) {
    const m = marginOf(item);
    if (m.left !== 0 || m.right !== 0 || m.top !== 0 || m.bottom !== 0) return `it reads no margin, and the item ${item.id} has one`;
  }
  return null;
}

/** This function makes the board of an input that `nofitRefusal` accepts. */
export function nofitBoard(input: PackInput): NofitBoard {
  const table = new NofitTable();
  const pieces = input.items
    .filter((item) => !isLocked(item))
    .map((item, index): OutlinePiece => {
      const stamps = [table.stamp(outlineOf(item))];
      if (item.turnable === true) stamps.push(table.stamp(outlineOf(turnItem(item)), 90));
      return { index, id: item.id, area: regionArea(outlineOf(item)), stamps };
    });
  const locked = input.items.filter(isLocked).map((item): PlacedStamp => ({ stamp: table.stamp(outlineOf(item)), x: item.x!, y: item.y! }));
  const obstacles = (input.obstacles ?? []).map((o): PlacedStamp => ({ stamp: table.stamp(o.region), x: 0, y: 0 }));
  const lockedBottom = locked.reduce((most, p) => Math.max(most, p.y + p.stamp.extent.y1), -Infinity);
  return { table, walls: wallsOf(input), pieces, fixed: [...obstacles, ...locked], lockedBottom };
}

/** This function gives the lowest bottom of the placed stamps, or `-Infinity`. */
export function bottomOf(placed: readonly (PlacedStamp | undefined)[]): number {
  return placed.reduce((most, p) => (p === undefined ? most : Math.max(most, p.y + p.stamp.extent.y1)), -Infinity);
}

/** This function gives the placements of a layout in the order of the input items. `placed` has one value for each piece. */
export function placementsOf(input: PackInput, board: NofitBoard, placed: readonly (PlacedStamp | undefined)[]): Placement[] {
  const at = new Map<string, Placement>();
  board.pieces.forEach((piece, i) => {
    const p = placed[i];
    if (p !== undefined) at.set(piece.id, p.stamp.turn === 90 ? { id: piece.id, x: p.x, y: p.y, turn: 90 } : { id: piece.id, x: p.x, y: p.y });
  });
  for (const item of input.items) if (isLocked(item)) at.set(item.id, { id: item.id, x: item.x!, y: item.y! });
  return input.items.flatMap((item) => at.get(item.id) ?? []);
}

/** This function gives the output of a layout. `placed` has one value for each piece, and a missing one is overflow. */
export function nofitOutput(input: PackInput, board: NofitBoard, placed: readonly (PlacedStamp | undefined)[], stage: string, measures: Readonly<Record<string, number>>): PackOutput {
  const { container } = input;
  const inset = container.inset ?? 0;
  const { walls } = board;
  const overflow = board.pieces.filter((_, i) => placed[i] === undefined).map((p) => p.id);
  const bottom = Math.max(bottomOf(placed), board.lockedBottom);
  const height = container.fixed === "size" ? (container.h ?? walls.y1 - walls.y0 + 2 * inset) : Number.isFinite(bottom) ? bottom - walls.y0 + 2 * inset : 0;
  return {
    placements: placementsOf(input, board, placed),
    overflow,
    size: { w: walls.x1 - walls.x0 + 2 * inset, h: height },
    moved: [],
    trace: [{ id: stage, measures: { "pack.overflow": overflow.length, ...measures } }],
  };
}
