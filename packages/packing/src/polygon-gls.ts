// The function `packPolygonGls` of roadmap item k96 (`docs/PACKER.md`, "Overlap minimization for polygons", idea S7 of the survey,
// catalog rows `nest-sparrow` and `nest-gls-depth`). It shrinks the strip, then it removes the overlaps one shape at a time with
// guided weights (Umetani 2009, Gardeyn 2025). Nothing default uses it.

import { EPS, stepRandom } from "@mark1russell7/layout-contract";
import type { PackInput, PackOutput } from "./contract.ts";
import { noFitDepth } from "./no-fit.ts";
import { bottomOf, nofitBoard, nofitOutput, nofitRefusal, placementsOf, type Extent, type NofitBoard, type OutlineStamp, type PlacedStamp } from "./nofit-table.ts";
import { placesByPiece, roomOf, searchBlf } from "./polygon-blf.ts";
import { settleShapes } from "./settle.ts";

/** The options of `packPolygonGls`. */
export interface PolygonGlsOptions {
  /** The limit of the search: the count of the passes over the shapes with an overlap. A whole number of 0 or more. The default is 400. */
  readonly passes?: number;
  /** The count of the orders that the bottom-left fill decodes for the first layout. A whole number of 1 or more. The default is 32. */
  readonly trials?: number;
  /** The seed of the moves. The default is 0. */
  readonly seed?: number;
}

/** The id of the trace stage of `packPolygonGls`. */
export const POLYGON_GLS_STAGE = "polygon-gls";

const DEFAULT_PASSES = 400;
const DEFAULT_TRIALS = 32;

/** The first share of the length that a shrink takes, and the least one. A try that fails halves the share, down to the least one. */
const SHRINK = 0.04;
const LEAST_SHRINK = 0.005;

/** The passes with no lower overlap after which a try fails. */
const PATIENCE = 25;

/** The random places of one move: over the whole strip, and near the place of the shape. */
const WIDE_SAMPLES = 24;
const NEAR_SAMPLES = 12;

/** The count of the best samples that go down to a local best place. */
const DESCENTS = 3;

/** The factors of a weight after a pass: the largest growth, the least growth and the decay of a pair with no overlap. */
const GROW_MOST = 2;
const GROW_LEAST = 1.2;
const DECAY = 0.95;

/** A layout of the pieces, by the index of the piece. */
type Layout = PlacedStamp[];

/** The state of one search. */
class Separation {
  readonly #board: NofitBoard;
  readonly #random: () => number;
  readonly #n: number;
  /** The weight of each pair: a row for each piece, and a column for each piece and each fixed stamp. */
  readonly #weights: Float64Array;
  readonly #others: number;
  /** The pieces of the layout. A piece that is not in it has no overlap. */
  readonly live: Set<number>;
  layout: Layout;
  passes = 0;
  moves = 0;

  constructor(board: NofitBoard, layout: Layout, live: Iterable<number>, random: () => number) {
    this.#board = board;
    this.#random = random;
    this.#n = board.pieces.length;
    this.#others = this.#n + board.fixed.length;
    this.#weights = new Float64Array(this.#n * this.#others).fill(1);
    this.layout = layout;
    this.live = new Set(live);
  }

  /** This function gives the depth of a stamp at a place in one other shape. A depth of `EPS` or less is a touch. */
  #depth(other: number, stamp: OutlineStamp, x: number, y: number): number {
    const o = other < this.#n ? this.layout[other]! : this.#board.fixed[other - this.#n]!;
    const { nofit, box } = this.#board.table.between(o.stamp, stamp);
    const dx = x - o.x;
    const dy = y - o.y;
    if (dx <= box.x0 || dx >= box.x1 || dy <= box.y0 || dy >= box.y1) return 0;
    const depth = noFitDepth(nofit, dx, dy);
    return depth > EPS ? depth : 0;
  }

  /** This function gives the sum of the weighted depths of a piece at a place. It stops when the sum is over the limit. */
  #loss(piece: number, stamp: OutlineStamp, x: number, y: number, limit: number): number {
    let sum = 0;
    for (let other = 0; other < this.#others && sum <= limit; other++) {
      if (other === piece || (other < this.#n && !this.live.has(other))) continue;
      const depth = this.#depth(other, stamp, x, y);
      if (depth > 0) sum += depth * this.#weights[piece * this.#others + other]!;
    }
    return sum;
  }

  /** This function goes down from a place to a local best place, with a step along one axis or both that grows and halves. */
  #descend(piece: number, stamp: OutlineStamp, room: Extent, from: { x: number; y: number; loss: number }): { x: number; y: number; loss: number } {
    let best = from;
    const { extent } = stamp;
    const size = Math.min(extent.x1 - extent.x0, extent.y1 - extent.y0);
    let step = size / 4;
    while (step > size * 1e-3 && best.loss > 0) {
      const turn = this.#random();
      const ux = turn < 0.25 ? 0 : step;
      const uy = turn >= 0.25 && turn < 0.5 ? 0 : turn < 0.75 ? step : -step;
      let next = best;
      for (const sign of [1, -1]) {
        const x = Math.min(room.x1, Math.max(room.x0, best.x + sign * ux));
        const y = Math.min(room.y1, Math.max(room.y0, best.y + sign * uy));
        const loss = this.#loss(piece, stamp, x, y, next.loss);
        if (loss < next.loss) next = { x, y, loss };
      }
      step *= next === best ? 0.5 : 1.1;
      best = next;
    }
    return best;
  }

  /** This function moves a piece to the best place that its samples find, when that place has a lower weighted depth. */
  #move(piece: number, walls: Extent): void {
    const now = this.layout[piece]!;
    let bestLoss = this.#loss(piece, now.stamp, now.x, now.y, Infinity);
    if (bestLoss === 0) return;
    let best: PlacedStamp | undefined;
    for (const stamp of this.#board.pieces[piece]!.stamps) {
      const room = roomOf(stamp, walls);
      if (room === undefined) continue;
      const w = room.x1 - room.x0;
      const h = room.y1 - room.y0;
      const reach = Math.max(stamp.extent.x1 - stamp.extent.x0, stamp.extent.y1 - stamp.extent.y0);
      const top: { x: number; y: number; loss: number }[] = [];
      for (let k = 0; k <= WIDE_SAMPLES + NEAR_SAMPLES; k++) {
        const near = k < NEAR_SAMPLES;
        const px = k === WIDE_SAMPLES + NEAR_SAMPLES ? now.x : near ? now.x + (this.#random() - 0.5) * reach : room.x0 + this.#random() * w;
        const py = k === WIDE_SAMPLES + NEAR_SAMPLES ? now.y : near ? now.y + (this.#random() - 0.5) * reach : room.y0 + this.#random() * h;
        const x = Math.min(room.x1, Math.max(room.x0, px));
        const y = Math.min(room.y1, Math.max(room.y0, py));
        const limit = top.length < DESCENTS ? Infinity : top.at(-1)!.loss;
        const loss = this.#loss(piece, stamp, x, y, limit);
        if (loss >= limit) continue;
        top.push({ x, y, loss });
        top.sort((a, b) => a.loss - b.loss);
        if (top.length > DESCENTS) top.pop();
      }
      for (const from of top) {
        const at = this.#descend(piece, stamp, room, from);
        if (at.loss >= bestLoss) continue;
        bestLoss = at.loss;
        best = { stamp, x: at.x, y: at.y };
      }
    }
    if (best === undefined) return;
    this.layout[piece] = best;
    this.moves++;
  }

  /** This function gives the pairs with an overlap and their depths. The first number is a piece, and the second is a later piece or a fixed stamp. */
  #overlaps(): { a: number; b: number; depth: number }[] {
    const out: { a: number; b: number; depth: number }[] = [];
    for (const a of this.live) {
      const { stamp, x, y } = this.layout[a]!;
      for (let b = 0; b < this.#others; b++) {
        if (b < this.#n && (b <= a || !this.live.has(b))) continue;
        const depth = this.#depth(b, stamp, x, y);
        if (depth > 0) out.push({ a, b, depth });
      }
    }
    return out;
  }

  /** This function makes the weights of the pairs with an overlap larger, the deepest pair most. The other weights go back to 1. */
  #guide(overlaps: readonly { a: number; b: number; depth: number }[]): void {
    const most = overlaps.reduce((m, o) => Math.max(m, o.depth), 0);
    for (let k = 0; k < this.#weights.length; k++) this.#weights[k] = Math.max(1, this.#weights[k]! * DECAY);
    for (const { a, b, depth } of overlaps) {
      const factor = (GROW_LEAST + (GROW_MOST - GROW_LEAST) * (depth / most)) / DECAY;
      this.#weights[a * this.#others + b]! *= factor;
      if (b < this.#n) this.#weights[b * this.#others + a]! *= factor;
    }
  }

  /** This function puts each piece back between the walls. A piece with no room takes its other orientation. It gives `false` when no orientation has room. */
  #clamp(walls: Extent): boolean {
    for (const piece of this.live) {
      const p = this.layout[piece]!;
      const stamp = [p.stamp, ...this.#board.pieces[piece]!.stamps].find((one) => roomOf(one, walls) !== undefined);
      if (stamp === undefined) return false;
      const room = roomOf(stamp, walls)!;
      this.layout[piece] = { stamp, x: Math.min(room.x1, Math.max(room.x0, p.x)), y: Math.min(room.y1, Math.max(room.y0, p.y)) };
    }
    return true;
  }

  /**
   * This function removes the overlaps between the walls. It gives `true` when no overlap is left.
   * It stops at the limit of the passes, and after 25 passes with no lower sum of the depths.
   */
  separate(walls: Extent, limit: number): boolean {
    this.#weights.fill(1);
    if (!this.#clamp(walls)) return false;
    let least = Infinity;
    let idle = 0;
    for (;;) {
      const overlaps = this.#overlaps();
      if (overlaps.length === 0) return true;
      const sum = overlaps.reduce((s, o) => s + o.depth, 0);
      idle = sum < least ? 0 : idle + 1;
      least = Math.min(least, sum);
      if (this.passes >= limit || idle >= PATIENCE) return false;
      this.passes++;
      this.#guide(overlaps);
      const pieces = [...new Set(overlaps.flatMap(({ a, b }) => (b < this.#n ? [a, b] : [a])))];
      for (const piece of shuffled(pieces, this.#random)) this.#move(piece, walls);
    }
  }
}

/** This function gives a copy of a list in a random order. */
function shuffled<T>(list: readonly T[], r: () => number): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

/** The facts of a search for the trace. */
interface Tally {
  tries: number;
  shrinks: number;
}

/** This function moves each shape of a layout up and left to the touch. A layout with no overlap keeps no overlap. */
function settled(input: PackInput, board: NofitBoard, layout: readonly (PlacedStamp | undefined)[]): (PlacedStamp | undefined)[] {
  const { placements } = settleShapes(input, placementsOf(input, board, layout));
  const at = new Map(placements.map((p) => [p.id, p]));
  return layout.map((p, i) => (p === undefined ? undefined : { stamp: p.stamp, x: at.get(board.pieces[i]!.id)!.x, y: at.get(board.pieces[i]!.id)!.y }));
}

/** This function swaps the centers of two random pieces of a layout, in place. */
function swapTwo(layout: Layout, r: () => number): void {
  const middle = ({ stamp: { extent: e } }: PlacedStamp): [number, number] => [(e.x0 + e.x1) / 2, (e.y0 + e.y1) / 2];
  const [i, j] = [Math.floor(r() * layout.length), Math.floor(r() * layout.length)];
  const [a, b] = [layout[i]!, layout[j]!];
  const [[ax, ay], [bx, by]] = [middle(a), middle(b)];
  layout[i] = { stamp: a.stamp, x: b.x + bx - ax, y: b.y + by - ay };
  layout[j] = { stamp: b.stamp, x: a.x + ax - bx, y: a.y + ay - by };
}

/** This function makes a strip of a free length shorter. It starts from a layout with no overlap, and it gives the shortest such layout. */
function shrinkStrip(input: PackInput, board: NofitBoard, from: Layout, passes: number, random: () => number, tally: Tally): { layout: Layout; search: Separation } {
  const all = board.pieces.map((_, i) => i);
  let best = from;
  let length = bottomOf(best);
  const search = new Separation(board, [...best], all, random);
  const tallest = board.pieces.reduce((most, p) => Math.max(most, Math.min(...p.stamps.map((s) => s.extent.y1 - s.extent.y0))), 0);
  let share = SHRINK;
  let failed = false;
  while (search.passes < passes && length - board.walls.y0 > tallest + EPS && length > board.lockedBottom) {
    tally.tries++;
    search.layout = [...best];
    if (failed) swapTwo(search.layout, random);
    const target = board.walls.y0 + (length - board.walls.y0) * (1 - share);
    if (!search.separate({ ...board.walls, y1: Math.max(target, board.walls.y0 + tallest) }, passes)) {
      share = Math.max(LEAST_SHRINK, share / 2);
      failed = true;
      continue;
    }
    failed = false;
    tally.shrinks++;
    best = settled(input, board, search.layout) as Layout;
    length = bottomOf(best);
  }
  return { layout: best, search };
}

/** This function puts the pieces that the first layout left out in a container of fixed size, the smallest one first. A piece stays only when the search removes each overlap. */
function insertRest(board: NofitBoard, from: readonly (PlacedStamp | undefined)[], passes: number, random: () => number, tally: Tally): { layout: (PlacedStamp | undefined)[]; search: Separation } {
  const start = board.pieces.map((piece, i): PlacedStamp => from[i] ?? { stamp: piece.stamps[0]!, x: board.walls.x0, y: board.walls.y0 });
  const kept = new Set(board.pieces.map((_, i) => i).filter((i) => from[i] !== undefined));
  let best = start;
  const search = new Separation(board, start, kept, random);
  const rest = board.pieces.filter((p) => !kept.has(p.index)).toSorted((a, b) => a.area - b.area || a.index - b.index);
  for (const piece of rest) {
    const stamp = piece.stamps.find((s) => roomOf(s, board.walls) !== undefined);
    if (stamp === undefined) continue;
    if (search.passes >= passes) break;
    tally.tries++;
    const room = roomOf(stamp, board.walls)!;
    search.layout = [...best];
    search.layout[piece.index] = { stamp, x: room.x0 + random() * (room.x1 - room.x0), y: room.y0 + random() * (room.y1 - room.y0) };
    search.live.add(piece.index);
    if (search.separate(board.walls, passes)) {
      tally.shrinks++;
      kept.add(piece.index);
      best = search.layout;
    } else search.live.delete(piece.index);
  }
  return { layout: best.map((p, i) => (kept.has(i) ? p : undefined)), search };
}

/**
 * This function packs shapes by overlap minimization (idea S7 of the survey, catalog rows `nest-sparrow` and `nest-gls-depth`).
 * It is a standalone function, and nothing default uses it.
 *
 * 1. The first layout is the best one of `packPolygonBlf` with `trials` orders.
 * 2. The strip loses 4 % of its length. The shapes that are out of it move in, so some shapes overlap.
 * 3. Each pass visits the shapes with an overlap in a random order. A shape goes to the place with the lowest sum of its weighted depths, from random samples and a local descent.
 * 4. After each pass the weight of a pair with an overlap grows, the deepest pair most. Thus the search leaves a local best layout.
 * 5. With no overlap left, the shapes settle up and left, and step 2 starts again. A try that fails halves the share, and the next try first swaps two random shapes of the best layout.
 *
 * - The depth of a pair is `noFitDepth`: the depth in the no-fit polygon. A depth of `EPS` or less is a touch.
 * - The result is not longer than the first layout, and `passes: 0` gives the first layout.
 * - In a container of fixed size, the search puts in the shapes that the first layout left out, one at a time.
 * - An obstacle stays, and a locked item keeps its place. The function reads no clock.
 * - It refuses a `gap`, `pairGaps`, a margin and a container that is not a rectangle with a `RangeError`.
 *
 * The same input and options give the same output, byte for byte.
 */
export function packPolygonGls(input: PackInput, options: PolygonGlsOptions = {}): PackOutput {
  const { passes = DEFAULT_PASSES, trials = DEFAULT_TRIALS, seed = 0 } = options;
  if (!Number.isInteger(passes) || passes < 0) throw new RangeError(`The passes of polygon-gls are a whole number of 0 or more, not ${String(passes)}.`);
  if (!Number.isInteger(trials) || trials < 1) throw new RangeError(`The trials of polygon-gls are a whole number of 1 or more, not ${String(trials)}.`);
  const refusal = nofitRefusal(input);
  if (refusal !== null) throw new RangeError(`polygon-gls cannot pack this input: ${refusal}.`);
  const board = nofitBoard(input);
  const first = searchBlf(board, trials, seed);
  const from = placesByPiece(board, first.best);
  const random = stepRandom(seed, POLYGON_GLS_STAGE);
  const tally: Tally = { tries: 0, shrinks: 0 };
  const strip = board.walls.y1 === Infinity && first.best.overflow === 0 && board.pieces.length > 0;
  const { layout, search } = strip ? shrinkStrip(input, board, from as Layout, passes, random, tally) : insertRest(board, from, passes, random, tally);
  return nofitOutput(input, board, layout, POLYGON_GLS_STAGE, {
    "gls.passes": search.passes,
    "gls.moves": search.moves,
    "gls.tries": tally.tries,
    "gls.kept": tally.shrinks,
    "gls.firstLength": first.best.length - board.walls.y0,
    "gls.nofits": board.table.size,
  });
}
