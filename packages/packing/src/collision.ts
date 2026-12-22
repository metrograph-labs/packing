// A collision engine for placed shapes (idea S12 of the survey). It has three layers, as Gardeyn 2025 describes: a tree of cells finds the near shapes,
// a simple form of each shape decides most pairs, and an exact test on the convex parts decides the rest.

import { boundsOf, EPS, type Rect } from "@mark1russell7/layout-contract";
import type { Region } from "./contract.ts";
import { convexParts, type Corner } from "./convex.ts";

/** A circle inside a shape, or a round shape */
interface Disc {
  readonly x: number;
  readonly y: number;
  readonly r: number;
}

/** One convex part: its corners, and the outer normal and the offset of each side */
interface Part {
  readonly corners: readonly Corner[];
  /** Three numbers for each side: the x and the y of the unit normal, and the largest product of the normal and a corner */
  readonly sides: readonly (readonly [number, number, number])[];
}

/** The forms of one shape for the collision tests, relative to the origin of the shape. `collisionShape` makes it. */
export interface CollisionShape {
  /** The bounding box of the shape */
  readonly bounds: Rect;
  /** The low and the high value of `x`, `y`, `x + y` and `x - y`, the last two over the root of 2. It is a polygon with 8 sides at most around the shape. */
  readonly spans: readonly (readonly [number, number])[];
  /** Circles inside the shape, the largest first. Two shapes with crossing circles always overlap. */
  readonly poles: readonly Disc[];
  /** The convex parts. A circle has none. */
  readonly parts: readonly Part[];
  /** The circle of a round shape */
  readonly disc: Disc | undefined;
}

/** One shape at a place. The corner `x`, `y` is the origin of the shape. */
export interface CollisionBody {
  readonly id: string;
  readonly shape: CollisionShape;
  readonly x: number;
  readonly y: number;
}

/** The counts of the work of an engine. They tell how many pairs each layer decided. */
export interface CollisionCounts {
  /** The count of the questions to the engine */
  queries: number;
  /** The count of the pairs that the tree of cells gave */
  pairs: number;
  /** The count of the pairs that the polygons with 8 sides kept apart */
  sureMisses: number;
  /** The count of the pairs that the inside circles joined */
  sureHits: number;
  /** The count of the pairs that needed the convex parts */
  exact: number;
}

/** The options of a collision engine. */
export interface CollisionOptions {
  /** Two shapes overlap when they are deeper in each other than this length. The default is `EPS` of the contract. */
  tolerance?: number;
}

/** The largest count of the inside circles of a shape */
const POLES = 4;

const HALF_ROOT = Math.SQRT1_2;

/** This function gives the largest circle at the center of gravity of the corners of a convex part. */
function poleOf(part: Part): Disc {
  const n = part.corners.length;
  const x = part.corners.reduce((sum, c) => sum + c[0], 0) / n;
  const y = part.corners.reduce((sum, c) => sum + c[1], 0) / n;
  return { x, y, r: Math.min(...part.sides.map(([nx, ny, far]) => far - nx * x - ny * y)) };
}

/** This function gives a convex part with the normals of its sides. */
function partOf(corners: readonly Corner[]): Part {
  const sides = corners.flatMap(([x, y], i): [number, number, number][] => {
    const [nx, ny] = corners[(i + 1) % corners.length]!;
    const length = Math.hypot(nx - x, ny - y);
    if (length === 0) return [];
    const a = (ny - y) / length;
    const b = (x - nx) / length;
    return [[a, b, Math.max(...corners.map((c) => a * c[0] + b * c[1]))]];
  });
  return { corners, sides };
}

/** This function gives the low and the high value of a list. */
function spanOf(values: readonly number[]): [number, number] {
  return [Math.min(...values), Math.max(...values)];
}

/**
 * This function gives the collision forms of a region. Make them one time for each outline, and use them at each place.
 *
 * - A circle is exact. An ellipse is a polygon with 32 sides around it, so the engine keeps other shapes 0.5 % farther away at most.
 * - A region with no area has no part, and it collides with nothing.
 */
export function collisionShape(region: Region): CollisionShape {
  const parts = convexParts(region).map(partOf);
  const bounds = parts.length === 0 ? { x: 0, y: 0, w: 0, h: 0 } : boundsOf(region);
  if (region.kind === "circle" && parts.length > 0) {
    const { cx, cy, r } = region;
    const disc: Disc = { x: cx, y: cy, r };
    const spans = [cx, cy, (cx + cy) * HALF_ROOT, (cx - cy) * HALF_ROOT].map((v): [number, number] => [v - r, v + r]);
    return { bounds, spans, poles: [disc], parts: [], disc };
  }
  const corners = parts.flatMap((p) => p.corners);
  const spans = [spanOf(corners.map((c) => c[0])), spanOf(corners.map((c) => c[1])), spanOf(corners.map((c) => (c[0] + c[1]) * HALF_ROOT)), spanOf(corners.map((c) => (c[0] - c[1]) * HALF_ROOT))];
  const poles = parts
    .map(poleOf)
    .sort((a, b) => b.r - a.r)
    .slice(0, POLES);
  return { bounds, spans, poles, parts, disc: undefined };
}

/**
 * This function tells if the polygons with 8 sides keep two shapes apart. `dx`, `dy` is the place of `b` less the place of `a`.
 * With a travel `tx`, `ty`, it reads all of the way of `a`.
 */
function surelyApart(a: CollisionShape, b: CollisionShape, dx: number, dy: number, tolerance: number, tx = 0, ty = 0): boolean {
  const by = [dx, dy, (dx + dy) * HALF_ROOT, (dx - dy) * HALF_ROOT];
  const way = [tx, ty, (tx + ty) * HALF_ROOT, (tx - ty) * HALF_ROOT];
  for (let k = 0; k < 4; k++) {
    const [a0, a1] = a.spans[k]!;
    const [b0, b1] = b.spans[k]!;
    if (a1 + Math.max(0, way[k]!) - (b0 + by[k]!) <= tolerance || b1 + by[k]! - a0 - Math.min(0, way[k]!) <= tolerance) return true;
  }
  return false;
}

/** This function gives the depth of two circles in each other. */
function discDepth(a: Disc, b: Disc, dx: number, dy: number): number {
  return a.r + b.r - Math.hypot(b.x + dx - a.x, b.y + dy - a.y);
}

/** This function gives the least depth of `b` in `a` over the normals of `a`. */
function normalDepth(a: Part, b: Part, dx: number, dy: number, tolerance: number): number {
  let depth = Infinity;
  for (const [nx, ny, far] of a.sides) {
    let low = Infinity;
    for (const [x, y] of b.corners) low = Math.min(low, nx * x + ny * y);
    depth = Math.min(depth, far - low - nx * dx - ny * dy);
    if (depth <= tolerance) return depth;
  }
  return depth;
}

/** This function gives the depth of a circle in a convex part. A circle that is apart has a depth under 0. */
function discPartDepth(disc: Disc, part: Part, dx: number, dy: number): number {
  const x = disc.x - dx;
  const y = disc.y - dy;
  const out = Math.max(...part.sides.map(([nx, ny, far]) => nx * x + ny * y - far));
  if (out <= 0) return disc.r - out;
  let least = Infinity;
  part.corners.forEach(([ax, ay], i) => {
    const [bx, by] = part.corners[(i + 1) % part.corners.length]!;
    const t = Math.min(1, Math.max(0, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2)));
    least = Math.min(least, Math.hypot(ax + t * (bx - ax) - x, ay + t * (by - ay) - y));
  });
  return disc.r - least;
}

/** This function is the exact test: it tells if a convex part of `a` and a convex part of `b` overlap. */
function partsOverlap(a: CollisionShape, b: CollisionShape, dx: number, dy: number, tolerance: number): boolean {
  const { disc } = a;
  if (disc !== undefined && b.disc !== undefined) return discDepth(disc, b.disc, dx, dy) > tolerance;
  if (disc !== undefined) return b.parts.some((p) => discPartDepth(disc, p, dx, dy) > tolerance);
  if (b.disc !== undefined) return partsOverlap(b, a, -dx, -dy, tolerance);
  return a.parts.some((p) => b.parts.some((q) => normalDepth(p, q, dx, dy, tolerance) > tolerance && normalDepth(q, p, -dx, -dy, tolerance) > tolerance));
}

/** This function tells if two placed shapes overlap. The first layer that decides the pair gets the count. */
function overlapCounted(a: CollisionBody, b: CollisionBody, tolerance: number, counts: CollisionCounts): boolean {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  counts.pairs++;
  if (surelyApart(a.shape, b.shape, dx, dy, tolerance)) {
    counts.sureMisses++;
    return false;
  }
  if (a.shape.poles.some((p) => b.shape.poles.some((q) => discDepth(p, q, dx, dy) > tolerance))) {
    counts.sureHits++;
    return true;
  }
  counts.exact++;
  return partsOverlap(a.shape, b.shape, dx, dy, tolerance);
}

/** This function gives counts of 0. */
function noCounts(): CollisionCounts {
  return { queries: 0, pairs: 0, sureMisses: 0, sureHits: 0, exact: 0 };
}

/** This function tells if two placed shapes are deeper in each other than the tolerance. Shapes that touch do not overlap. */
export function shapesOverlap(a: Omit<CollisionBody, "id">, b: Omit<CollisionBody, "id">, tolerance: number = EPS): boolean {
  return overlapCounted({ id: "a", ...a }, { id: "b", ...b }, tolerance, noCounts());
}

/** A range of travel, empty when the start is at or after the end */
type Range = readonly [number, number];

const NO_RANGE: Range = [Infinity, -Infinity];

/** This function gives the common range of a range and `a * t < b`. */
function under(range: Range, a: number, b: number): Range {
  if (a === 0) return b > 0 ? range : NO_RANGE;
  return a > 0 ? [range[0], Math.min(range[1], b / a)] : [Math.max(range[0], b / a), range[1]];
}

/** This function gives the travel of `a` in the direction `ux`, `uy` with a depth of more than `least` in `b`. */
function partRange(a: Part, b: Part, dx: number, dy: number, ux: number, uy: number, least: number): Range {
  let range: Range = [-Infinity, Infinity];
  for (const [nx, ny, far] of a.sides) {
    const low = Math.min(...b.corners.map(([x, y]) => nx * x + ny * y));
    range = under(range, -(nx * ux + ny * uy), far - low - nx * dx - ny * dy - least);
  }
  for (const [nx, ny, far] of b.sides) {
    const low = Math.min(...a.corners.map(([x, y]) => nx * x + ny * y));
    range = under(range, nx * ux + ny * uy, far - low + nx * dx + ny * dy - least);
  }
  return range;
}

/** This function gives the travel of a point inside a circle at the origin. The direction has the length 1. */
function throughDisc(x: number, y: number, ux: number, uy: number, r: number): Range {
  const along = -(x * ux + y * uy);
  const half = r * r - (x * uy - y * ux) ** 2;
  if (!(r > 0) || half <= 0) return NO_RANGE;
  return [along - Math.sqrt(half), along + Math.sqrt(half)];
}

/** This function gives the travel of a circle inside a convex part. The part grown by the radius is convex, so the travel is one range. */
function discPartRange(disc: Disc, part: Part, dx: number, dy: number, ux: number, uy: number, least: number): Range {
  const x = disc.x - dx;
  const y = disc.y - dy;
  const r = disc.r - least;
  const ranges: Range[] = [];
  let inside: Range = [-Infinity, Infinity];
  part.corners.forEach(([ax, ay], i) => {
    const [bx, by] = part.corners[(i + 1) % part.corners.length]!;
    ranges.push(throughDisc(x - ax, y - ay, ux, uy, r));
    const length = Math.hypot(bx - ax, by - ay);
    const [ex, ey] = [(bx - ax) / length, (by - ay) / length];
    const along = (x - ax) * ex + (y - ay) * ey;
    const out = (x - ax) * ey - (y - ay) * ex;
    const [stepAlong, stepOut] = [ux * ex + uy * ey, ux * ey - uy * ex];
    inside = under(inside, stepOut, -out);
    ranges.push(under(under(under(under([-Infinity, Infinity], stepOut, r - out), -stepOut, r + out), stepAlong, length - along), -stepAlong, along));
  });
  const full = [...ranges, inside].filter((g) => g[0] < g[1]);
  return full.length === 0 ? NO_RANGE : [Math.min(...full.map((g) => g[0])), Math.max(...full.map((g) => g[1]))];
}

/** This function gives the travel ranges of `a` that overlap `b` by more than `least`, one for each pair of parts. */
function ranges(a: CollisionShape, b: CollisionShape, dx: number, dy: number, ux: number, uy: number, least: number): Range[] {
  const { disc } = a;
  const other = b.disc;
  if (disc !== undefined && other !== undefined) return [throughDisc(disc.x - other.x - dx, disc.y - other.y - dy, ux, uy, disc.r + other.r - least)];
  if (disc !== undefined) return b.parts.map((p) => discPartRange(disc, p, dx, dy, ux, uy, least));
  if (other !== undefined) return a.parts.map((p) => discPartRange(other, p, -dx, -dy, -ux, -uy, least));
  return a.parts.flatMap((p) => b.parts.map((q) => partRange(p, q, dx, dy, ux, uy, least)));
}

/** One level of the tree: cells with the side `side`, and the bodies with their center in each cell */
interface Level {
  readonly side: number;
  readonly cells: Map<string, Entry[]>;
  readonly entries: Set<Entry>;
}

/** A body in the tree */
interface Entry {
  readonly body: CollisionBody;
  readonly order: number;
  readonly level: Level;
  readonly cell: string;
}

/**
 * This class holds placed shapes, and it tells which of them a shape overlaps at a place.
 *
 * - The tree of cells has levels, and the side of a cell doubles from level to level. A shape is in one cell of the first level with cells as large as its box.
 * - Thus a question reads the near cells of each level only, and a mix of small and large shapes costs no more.
 * - Each result is in the order of the calls of `add`. Thus the same calls give the same results.
 */
export class CollisionEngine {
  readonly tolerance: number;
  /** The work of the engine from the start */
  readonly counts: CollisionCounts = noCounts();
  readonly #levels = new Map<number, Level>();
  readonly #entries = new Map<string, Entry>();
  #next = 0;

  constructor(options: CollisionOptions = {}) {
    this.tolerance = options.tolerance ?? EPS;
    if (!(this.tolerance >= 0) || !Number.isFinite(this.tolerance)) throw new RangeError(`The tolerance of a collision engine is a number of 0 or more, not ${String(this.tolerance)}.`);
  }

  /** The count of the shapes in the engine */
  get size(): number {
    return this.#entries.size;
  }

  /** This method adds a shape at a place. It throws a `RangeError` for an id that is in the engine, and for a place that is not finite. */
  add(id: string, shape: CollisionShape, x: number, y: number): void {
    if (this.#entries.has(id)) throw new RangeError(`The collision engine has the id ${id}.`);
    if (!Number.isFinite(x) || !Number.isFinite(y)) throw new RangeError(`The place of ${id} in a collision engine has finite numbers.`);
    const { bounds } = shape;
    const depth = Math.ceil(Math.log2(Math.max(bounds.w, bounds.h, Number.MIN_VALUE)));
    let level = this.#levels.get(depth);
    if (level === undefined) this.#levels.set(depth, (level = { side: Math.max(2 ** depth, bounds.w, bounds.h), cells: new Map(), entries: new Set() }));
    const cell = `${Math.floor((x + bounds.x + bounds.w / 2) / level.side)},${Math.floor((y + bounds.y + bounds.h / 2) / level.side)}`;
    const entry: Entry = { body: { id, shape, x, y }, order: this.#next++, level, cell };
    const list = level.cells.get(cell);
    if (list === undefined) level.cells.set(cell, [entry]);
    else list.push(entry);
    level.entries.add(entry);
    this.#entries.set(id, entry);
  }

  /** This method removes a shape. It tells if the engine had the id. */
  remove(id: string): boolean {
    const entry = this.#entries.get(id);
    if (entry === undefined) return false;
    const { level, cell } = entry;
    const rest = level.cells.get(cell)!.filter((e) => e !== entry);
    if (rest.length === 0) level.cells.delete(cell);
    else level.cells.set(cell, rest);
    level.entries.delete(entry);
    this.#entries.delete(id);
    return true;
  }

  /** This method gives the bodies with a box near a rectangle, in the order of the calls of `add`. */
  #near(x0: number, y0: number, x1: number, y1: number): CollisionBody[] {
    const found: Entry[] = [];
    const keep = (e: Entry): void => {
      const { shape, x, y } = e.body;
      const b = shape.bounds;
      if (x + b.x < x1 && x + b.x + b.w > x0 && y + b.y < y1 && y + b.y + b.h > y0) found.push(e);
    };
    for (const { side, cells, entries } of this.#levels.values()) {
      // One more cell on each side covers a center on a cell line after a float step
      const c0 = Math.floor(x0 / side - 0.5) - 1;
      const c1 = Math.floor(x1 / side + 0.5) + 1;
      const r0 = Math.floor(y0 / side - 0.5) - 1;
      const r1 = Math.floor(y1 / side + 0.5) + 1;
      if (!((c1 - c0 + 1) * (r1 - r0 + 1) < entries.size)) {
        entries.forEach(keep);
        continue;
      }
      for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) cells.get(`${c},${r}`)?.forEach(keep);
    }
    return found.sort((a, b) => a.order - b.order).map((e) => e.body);
  }

  /** This method gives the bodies with a box near the box of a shape at a place. */
  #nearShape(shape: CollisionShape, x: number, y: number): CollisionBody[] {
    const b = shape.bounds;
    return this.#near(x + b.x, y + b.y, x + b.x + b.w, y + b.y + b.h);
  }

  /** This method gives the ids of the shapes that a shape overlaps at a place. */
  hits(shape: CollisionShape, x: number, y: number): string[] {
    this.counts.queries++;
    const body: CollisionBody = { id: "", shape, x, y };
    return this.#nearShape(shape, x, y)
      .filter((other) => overlapCounted(body, other, this.tolerance, this.counts))
      .map((other) => other.id);
  }

  /** This method tells if a shape overlaps a shape of the engine at a place. It stops at the first overlap. */
  collides(shape: CollisionShape, x: number, y: number): boolean {
    this.counts.queries++;
    const body: CollisionBody = { id: "", shape, x, y };
    return this.#nearShape(shape, x, y).some((other) => overlapCounted(body, other, this.tolerance, this.counts));
  }

  /** This method gives each pair of shapes in the engine that overlaps. The shape that came first is the first of its pair. */
  overlaps(): [string, string][] {
    const pairs: [string, string][] = [];
    for (const { body, order } of this.#entries.values()) {
      this.counts.queries++;
      for (const other of this.#nearShape(body.shape, body.x, body.y)) {
        if (this.#entries.get(other.id)!.order > order && overlapCounted(body, other, this.tolerance, this.counts)) pairs.push([body.id, other.id]);
      }
    }
    return pairs;
  }

  /**
   * This method gives the length that a shape can move from a place in a direction before it touches a shape of the engine.
   * The result is `limit` at most, and it comes from the outlines with no search. A shape that is deep in another shape gets 0.
   *
   * @param ux The x part of the direction. The direction has the length 1.
   * @param uy The y part of the direction
   * @param limit A finite length of 0 or more
   */
  slide(shape: CollisionShape, x: number, y: number, ux: number, uy: number, limit: number): number {
    if (!(limit >= 0) || !Number.isFinite(limit)) throw new RangeError(`The limit of a slide is a finite length of 0 or more, not ${String(limit)}.`);
    if (!(Math.abs(Math.hypot(ux, uy) - 1) <= EPS)) throw new RangeError("The direction of a slide has the length 1.");
    this.counts.queries++;
    const b = shape.bounds;
    const x0 = x + b.x + Math.min(0, ux * limit);
    const y0 = y + b.y + Math.min(0, uy * limit);
    let free = limit;
    for (const other of this.#near(x0, y0, x0 + b.w + Math.abs(ux * limit), y0 + b.h + Math.abs(uy * limit))) {
      const [dx, dy] = [other.x - x, other.y - y];
      this.counts.pairs++;
      if (surelyApart(shape, other.shape, dx, dy, this.tolerance, ux * free, uy * free)) {
        this.counts.sureMisses++;
        continue;
      }
      this.counts.exact++;
      const touch = ranges(shape, other.shape, dx, dy, ux, uy, 0);
      ranges(shape, other.shape, dx, dy, ux, uy, this.tolerance).forEach((deep, i) => {
        // A range of travel that is behind the shape or not deep is not in the way
        if (deep[0] < deep[1] && deep[1] > 0) free = Math.min(free, Math.max(0, touch[i]![0]));
      });
    }
    return free;
  }
}

/** This function gives the counts of an engine as trace measures. */
export function collisionMeasures(counts: CollisionCounts): Record<string, number> {
  return { "collision.queries": counts.queries, "collision.pairs": counts.pairs, "collision.sureMisses": counts.sureMisses, "collision.sureHits": counts.sureHits, "collision.exact": counts.exact };
}
