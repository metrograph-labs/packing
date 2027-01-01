// The function `packPolygonBlf` of roadmap item k95 (`docs/PACKER.md`, "Bottom-left fill for polygons", idea S6 of the survey, catalog
// row `nest-blf`). It puts each shape at its lowest, then leftmost free place, and it searches the order (Burke 2006). The places
// are exact: they come from the no-fit polygons, not from a grid. Nothing default uses it.

import { EPS, stepRandom } from "@mark1russell7/layout-contract";
import type { PackInput, PackOutput } from "./contract.ts";
import { insideNoFit } from "./no-fit.ts";
import { bottomOf, nofitBoard, nofitOutput, nofitRefusal, type Extent, type NofitBoard, type OutlinePiece, type OutlineStamp, type PairNofit, type PlacedStamp } from "./nofit-table.ts";
import { moved } from "./raster-nofit.ts";

/** The options of `packPolygonBlf`. */
export interface PolygonBlfOptions {
  /** The count of the orders that the search decodes. A whole number of 1 or more. The default is 32. */
  readonly trials?: number;
  /** The seed of the moves of the search. The default is 0. */
  readonly seed?: number;
}

/** The id of the trace stage of `packPolygonBlf`. */
export const POLYGON_BLF_STAGE = "polygon-blf";

/** The default count of the decoded orders. */
const DEFAULT_TRIALS = 32;

/** The no-fit polygon of one placed shape, at its place. */
interface Zone {
  readonly pair: PairNofit;
  readonly x: number;
  readonly y: number;
  readonly box: Extent;
}

/** The work of the search. */
interface Counts {
  tested: number;
  cut: number;
}

/** This function tells if the place `(ax, ay)` comes before `(bx, by)`: its y is smaller, or its y is the same and its x is smaller. Two values closer than `EPS` are the same. */
function before(ax: number, ay: number, bx: number, by: number): boolean {
  return ay < by - EPS || (ay <= by + EPS && ax < bx - EPS);
}

/** This function gives the places of a stamp between the walls, as the extent of its origin. It gives `undefined` with no such place. */
export function roomOf(stamp: OutlineStamp, walls: Extent): Extent | undefined {
  const room = { x0: walls.x0 - stamp.extent.x0, y0: walls.y0 - stamp.extent.y0, x1: walls.x1 - stamp.extent.x1, y1: walls.y1 - stamp.extent.y1 };
  if (room.x1 < room.x0 - EPS || room.y1 < room.y0 - EPS) return undefined;
  return { ...room, x1: Math.max(room.x0, room.x1), y1: Math.max(room.y0, room.y1) };
}

/** One search of the first free place of a stamp. */
class PlaceSearch {
  readonly #room: Extent;
  readonly #zones: readonly Zone[];
  readonly #counts: Counts;
  #x = Infinity;
  #y = Infinity;

  constructor(room: Extent, zones: readonly Zone[], counts: Counts) {
    this.#room = room;
    this.#zones = zones;
    this.#counts = counts;
  }

  /** This function takes a place when it comes before the best one, it is in the room, and no zone holds it. */
  #offer(px: number, py: number): void {
    const { x0, y0, x1, y1 } = this.#room;
    if (px < x0 - EPS || px > x1 + EPS || py < y0 - EPS || py > y1 + EPS) return;
    const x = Math.min(x1, Math.max(x0, px));
    const y = Math.min(y1, Math.max(y0, py));
    if (!before(x, y, this.#x, this.#y)) return;
    this.#counts.tested++;
    for (const z of this.#zones) {
      if (x > z.box.x0 && x < z.box.x1 && y > z.box.y0 && y < z.box.y1 && insideNoFit(z.pair.nofit, x - z.x, y - z.y)) return;
    }
    this.#x = x;
    this.#y = y;
  }

  /** This function offers the points where a side crosses the left wall, the right wall and the top wall. */
  #offerWalls(ax: number, ay: number, bx: number, by: number): void {
    const { x0, y0, x1 } = this.#room;
    for (const x of [x0, x1]) if (ax !== bx && Math.min(ax, bx) <= x && Math.max(ax, bx) >= x) this.#offer(x, ay + ((by - ay) * (x - ax)) / (bx - ax));
    if (ay !== by && Math.min(ay, by) <= y0 && Math.max(ay, by) >= y0) this.#offer(ax + ((bx - ax) * (y0 - ay)) / (by - ay), y0);
  }

  /** This function gives the sides of a zone that can hold a place before the best one, at their places. */
  #sidesOf(zone: Zone, clip: Extent): number[] {
    const { sides } = zone.pair;
    const out: number[] = [];
    for (let k = 0; k < sides.length; k += 4) {
      const ax = sides[k]! + zone.x;
      const ay = sides[k + 1]! + zone.y;
      const bx = sides[k + 2]! + zone.x;
      const by = sides[k + 3]! + zone.y;
      if (Math.min(ax, bx) <= clip.x1 && Math.max(ax, bx) >= clip.x0 && Math.min(ay, by) <= clip.y1 && Math.max(ay, by) >= clip.y0) out.push(ax, ay, bx, by);
    }
    return out;
  }

  /** This function offers the points where the sides of two zones cross. */
  #offerCrossings(a: Zone, b: Zone): void {
    const clip = {
      x0: Math.max(a.box.x0, b.box.x0, this.#room.x0) - EPS,
      y0: Math.max(a.box.y0, b.box.y0, this.#room.y0) - EPS,
      x1: Math.min(a.box.x1, b.box.x1, this.#room.x1) + EPS,
      y1: Math.min(a.box.y1, b.box.y1, this.#y) + EPS,
    };
    if (clip.x0 > clip.x1 || clip.y0 > clip.y1) return;
    const p = this.#sidesOf(a, clip);
    if (p.length === 0) return;
    const q = this.#sidesOf(b, clip);
    for (let i = 0; i < p.length; i += 4) {
      const ax = p[i]!;
      const ay = p[i + 1]!;
      const ux = p[i + 2]! - ax;
      const uy = p[i + 3]! - ay;
      for (let j = 0; j < q.length; j += 4) {
        const wx = q[j]! - ax;
        const wy = q[j + 1]! - ay;
        const vx = q[j + 2]! - q[j]!;
        const vy = q[j + 3]! - q[j + 1]!;
        const turn = ux * vy - uy * vx;
        if (turn === 0) continue;
        const s = (wx * vy - wy * vx) / turn;
        const t = (wx * uy - wy * ux) / turn;
        if (s >= 0 && s <= 1 && t >= 0 && t <= 1) this.#offer(ax + s * ux, ay + s * uy);
      }
    }
  }

  /** This function gives the first free place, or `undefined`. */
  run(): { x: number; y: number } | undefined {
    this.#offer(this.#room.x0, this.#room.y0);
    for (const z of this.#zones) {
      const { sides, corners } = z.pair;
      for (let k = 0; k < corners.length; k += 2) this.#offer(corners[k]! + z.x, corners[k + 1]! + z.y);
      for (let k = 0; k < sides.length; k += 4) this.#offerWalls(sides[k]! + z.x, sides[k + 1]! + z.y, sides[k + 2]! + z.x, sides[k + 3]! + z.y);
    }
    for (let i = 0; i < this.#zones.length; i++) for (let j = 0; j < i; j++) this.#offerCrossings(this.#zones[i]!, this.#zones[j]!);
    return this.#y === Infinity ? undefined : { x: this.#x, y: this.#y };
  }
}

/**
 * This function gives the lowest, then leftmost place of a stamp between the walls where it overlaps no placed stamp. It gives `undefined` with no such place.
 *
 * The free places have a border of no-fit sides and walls. Thus their first place is one of these points:
 *
 * - the corner of the walls
 * - a corner of a no-fit polygon, or a single place of an exact fit
 * - a point where a side or a slit meets a wall
 * - a point where two sides cross
 *
 * The function tests these points and keeps the first free one.
 */
export function lowestPlace(stamp: OutlineStamp, placed: readonly PlacedStamp[], board: Pick<NofitBoard, "table" | "walls">, counts: Counts = { tested: 0, cut: 0 }): PlacedStamp | undefined {
  const room = roomOf(stamp, board.walls);
  if (room === undefined) return undefined;
  const zones = placed.flatMap((p): Zone[] => {
    const pair = board.table.between(p.stamp, stamp);
    const box = { x0: pair.box.x0 + p.x, y0: pair.box.y0 + p.y, x1: pair.box.x1 + p.x, y1: pair.box.y1 + p.y };
    return box.x1 < room.x0 || box.x0 > room.x1 || box.y1 < room.y0 || box.y0 > room.y1 ? [] : [{ pair, x: p.x, y: p.y, box }];
  });
  const at = new PlaceSearch(room, zones, counts).run();
  return at === undefined ? undefined : { stamp, ...at };
}

/** The result of one order. */
export interface BlfLayout {
  readonly order: readonly OutlinePiece[];
  /** The place of each piece, by the position in the order. */
  readonly places: readonly (PlacedStamp | undefined)[];
  readonly overflow: number;
  readonly length: number;
  readonly bottoms: number;
}

/**
 * This function decodes one order. The first `keep` pieces take their places from `best`, because the two orders start with the same pieces.
 * It gives `undefined` as soon as the order is longer than `best`.
 */
function decode(order: readonly OutlinePiece[], board: NofitBoard, counts: Counts, best?: BlfLayout, keep = 0): BlfLayout | undefined {
  const places: (PlacedStamp | undefined)[] = best === undefined ? [] : best.places.slice(0, keep);
  const placed = [...board.fixed, ...places.filter((p) => p !== undefined)];
  let overflow = places.filter((p) => p === undefined).length;
  let length = bottomOf(places);
  for (const piece of order.slice(keep)) {
    let first: PlacedStamp | undefined;
    let low = Infinity;
    for (const stamp of piece.stamps) {
      const at = lowestPlace(stamp, placed, board, counts);
      if (at === undefined) continue;
      const bottom = at.y + stamp.extent.y1;
      if (first === undefined || before(at.x + stamp.extent.x0, bottom, first.x + first.stamp.extent.x0, low)) [first, low] = [at, bottom];
    }
    places.push(first);
    if (first === undefined) overflow++;
    else {
      placed.push(first);
      length = Math.max(length, low);
    }
    if (best !== undefined && (overflow > best.overflow || (best.overflow === 0 && length > best.length + EPS))) {
      counts.cut++;
      return undefined;
    }
  }
  const bottoms = places.reduce((sum, p) => sum + (p === undefined ? 0 : p.y + p.stamp.extent.y1), 0);
  return { order, places, overflow, length, bottoms };
}

/** This function tells if `a` is better than `b`: fewer pieces left out, then a shorter length, then a lower sum of the bottoms. */
function better(a: BlfLayout, b: BlfLayout): boolean {
  if (a.overflow !== b.overflow) return a.overflow < b.overflow;
  if (Math.abs(a.length - b.length) > EPS) return a.length < b.length;
  return a.bottoms < b.bottoms - EPS;
}

/** This function gives the start orders of the search: by area, by height, by width and the input order. Each sort is stable. */
function startOrders(pieces: readonly OutlinePiece[]): OutlinePiece[][] {
  const height = (p: OutlinePiece): number => p.stamps[0]!.extent.y1 - p.stamps[0]!.extent.y0;
  const width = (p: OutlinePiece): number => p.stamps[0]!.extent.x1 - p.stamps[0]!.extent.x0;
  return [pieces.toSorted((a, b) => b.area - a.area), pieces.toSorted((a, b) => height(b) - height(a)), pieces.toSorted((a, b) => width(b) - width(a)), [...pieces]];
}

/** The result of the search over the orders. */
export interface BlfSearch {
  readonly best: BlfLayout;
  /** The count of the orders that became the best one, with the first one. */
  readonly kept: number;
  /** The count of the tested places and of the orders that stopped early. */
  readonly counts: Readonly<Counts>;
}

/** This function searches the order of the pieces of a board. It starts from the 4 sorted orders, then it swaps two pieces of the best order or puts one at a new place. */
export function searchBlf(board: NofitBoard, trials: number, seed: number): BlfSearch {
  const r = stepRandom(seed, POLYGON_BLF_STAGE);
  const counts: Counts = { tested: 0, cut: 0 };
  const starts = startOrders(board.pieces);
  let best = decode(starts[0]!, board, counts)!;
  let kept = 1;
  for (let k = 1; k < trials && board.pieces.length > 1; k++) {
    const order = starts[k] ?? moved(best.order, r);
    const change = order.findIndex((p, i) => p !== best.order[i]);
    if (change < 0) continue;
    const tried = decode(order, board, counts, best, change);
    if (tried === undefined || better(best, tried)) continue;
    if (better(tried, best)) kept++;
    best = tried;
  }
  return { best, kept, counts };
}

/** This function gives the place of each piece of a board, by the index of the piece. */
export function placesByPiece(board: NofitBoard, layout: BlfLayout): (PlacedStamp | undefined)[] {
  const out: (PlacedStamp | undefined)[] = board.pieces.map(() => undefined);
  layout.order.forEach((piece, i) => (out[piece.index] = layout.places[i]));
  return out;
}

/**
 * This function packs shapes with a bottom-left fill (idea S6 of the survey, catalog row `nest-blf`). It is a standalone function, and nothing default uses it.
 *
 * - Each shape goes to its lowest free place, then to its leftmost one. "Lowest" is the smallest y, because the strip grows down the page.
 * - The free places come from the exact no-fit polygons of `noFit`. Thus a shape touches its neighbours, and a small shape can go in a hole or between two larger shapes.
 * - A curve is the polygon with 32 sides around it. A turnable item tries the two orientations.
 * - The search decodes `trials` orders. It starts from 4 sorted orders, then it moves one shape of the best order. It reads no clock.
 * - The container is a rectangle with a fixed size or a fixed width. An obstacle stays, and a locked item keeps its place.
 * - The function refuses a `gap`, `pairGaps`, a margin and each other container with a `RangeError`.
 *
 * The same input and options give the same output, byte for byte.
 */
export function packPolygonBlf(input: PackInput, options: PolygonBlfOptions = {}): PackOutput {
  const { trials = DEFAULT_TRIALS, seed = 0 } = options;
  if (!Number.isInteger(trials) || trials < 1) throw new RangeError(`The trials of polygon-blf are a whole number of 1 or more, not ${String(trials)}.`);
  const refusal = nofitRefusal(input);
  if (refusal !== null) throw new RangeError(`polygon-blf cannot pack this input: ${refusal}.`);
  const board = nofitBoard(input);
  const { best, kept, counts } = searchBlf(board, trials, seed);
  return nofitOutput(input, board, placesByPiece(board, best), POLYGON_BLF_STAGE, {
    "blf.trials": trials,
    "blf.kept": kept,
    "blf.cut": counts.cut,
    "blf.tested": counts.tested,
    "blf.nofits": board.table.size,
  });
}
