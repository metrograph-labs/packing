// Identical boxes in five blocks (Birgin 2010, docs/PACKER.md, "The five blocks"): many boxes of one size, with turns.
// Two cuts of the width and two cuts of the height make five blocks around a block in the middle. Each block splits again.
// The strategy `five-block` of `src/standalone-strategies.ts` wraps the function. No default uses it.

import { EPS } from "@mark1russell7/layout-contract";
import { marginOf, type PackInput, type PackOutput, type Placement } from "./contract.ts";
import { pairedIds } from "./overflow.ts";

/** The id of the trace stage of `packFiveBlock`. */
export const FIVE_BLOCK_STAGE: string = "five-block";

/** The default limit of the splits that the search examines. */
export const FIVE_BLOCK_NODE_LIMIT = 200_000;

/** The largest depth of the splits. A deeper search gave no more boxes on the inputs of the tests. */
const MAX_DEPTH = 6;

/** The largest count of sums that the raster points come from. A container with more sums takes plain grids. */
const MAX_SUMS = 250_000;

/** The options of `packFiveBlock`. */
export interface FiveBlockOptions {
  /** The limit of the splits that the search examines. It is a whole number of 0 or more. With 0, the layout is a grid. The default is 200,000. */
  readonly nodeLimit?: number;
}

/** The result of `packFiveBlock`. */
export interface FiveBlockResult {
  /** The layout. In a container of a fixed size, the items with no place are in `overflow`. */
  readonly output: PackOutput;
  /** The count of boxes that the layout of the container holds. It can be more than the count of the items. */
  readonly capacity: number;
  /** The most boxes that the area of the container can hold. */
  readonly bound: number;
  /** The count of the splits that the search examined. */
  readonly splits: number;
}

/** A place of a box: its top left corner, and 1 when the box has a turn. */
type Place = readonly [x: number, y: number, turned: 0 | 1];

/** The two cuts of the width and the two cuts of the height. The order is `x1`, `x2`, `y1`, `y2`. */
type Cuts = readonly [number, number, number, number];

/** What the search knows approximately one container: the most boxes so far, the depth of the search, and the cuts of the best split. */
interface State {
  count: number;
  depth: number;
  cuts: Cuts | undefined;
}

/** This function gives the reason that `packFiveBlock` refuses an input, or `null` when it accepts the input. */
export function fiveBlockRefusal(input: PackInput): string | null {
  const { container, items } = input;
  if (container.fixed !== "width" && container.fixed !== "size") return "the container has no fixed width";
  if (!(container.w !== undefined && container.w > 0 && Number.isFinite(container.w))) return "the container needs a positive finite width";
  if (container.fixed === "size" && !(container.h !== undefined && container.h > 0 && Number.isFinite(container.h))) return "the container needs a positive finite height";
  if (container.shape !== undefined || (container.inset ?? 0) !== 0) return "the container has a shape or an inset";
  if ((input.obstacles?.length ?? 0) > 0) return "the input has obstacles";
  if ((input.gap ?? 0) !== 0 || pairedIds(input).size > 0) return "the input has a gap";
  const first = items[0];
  if (first === undefined) return null;
  if (!(first.w > 0 && first.h > 0 && Number.isFinite(first.w) && Number.isFinite(first.h))) return `item ${first.id} needs positive finite sizes`;
  for (const item of items) {
    if (item.w !== first.w || item.h !== first.h) return `item ${item.id} has a different size`;
    if (item.shape !== undefined || item.locked === true) return `item ${item.id} has a shape or a lock`;
    const m = marginOf(item);
    if (m.top !== 0 || m.right !== 0 || m.bottom !== 0 || m.left !== 0) return `item ${item.id} has a margin`;
  }
  if (container.fixed === "width" && Math.min(first.w, turnsOf(input) ? first.h : first.w) > container.w + EPS) return `item ${first.id} is wider than the strip`;
  return null;
}

/** This function tells if the boxes can turn. One item with no turn keeps each item, because the boxes of the layout have no names. */
const turnsOf = (input: PackInput): boolean => input.items.every((item) => item.turnable === true) && input.items[0]!.w !== input.items[0]!.h;

/** This function gives the count of whole times that a side goes into a length. */
const times = (length: number, side: number): number => Math.max(0, Math.floor((length + EPS) / side));

/** This function gives the places of a grid of boxes in a container. */
function gridPlaces(W: number, H: number, w: number, h: number, turned: 0 | 1): Place[] {
  const places: Place[] = [];
  const columns = times(W, w);
  const rows = times(H, h);
  for (let r = 0; r < rows; r++) for (let c = 0; c < columns; c++) places.push([c * w, r * h, turned]);
  return places;
}

/** The search over the splits of one box size. It keeps the best split of each container that it meets. */
class Splitter {
  splits = 0;
  /** The sums of whole counts of the two sides, in ascending order. Only these lengths matter for a container. */
  readonly sums: readonly number[];
  private readonly states = new Map<number, State>();
  private readonly cutsOf = new Map<number, readonly number[]>();
  private readonly w: number;
  private readonly h: number;
  /** The search stops when `splits` is at this value. */
  private limit = 0;

  constructor(w: number, h: number, longest: number) {
    this.w = w;
    this.h = h;
    const all: number[] = [];
    if ((times(longest, w) + 1) * (times(longest, h) + 1) <= MAX_SUMS) {
      for (let a = 0; a <= longest + EPS; a += w) for (let b = a; b <= longest + EPS; b += h) all.push(b);
    }
    all.sort((a, b) => a - b);
    this.sums = all.filter((s, i) => i === 0 || s - all[i - 1]! > EPS);
  }

  /** This method gives the index of the largest sum that is not above a length. */
  floorOf(length: number): number {
    let low = 0;
    let high = this.sums.length - 1;
    while (low < high) {
      const middle = (low + high + 1) >> 1;
      if (this.sums[middle]! <= length + EPS) low = middle;
      else high = middle - 1;
    }
    return low;
  }

  /** This method gives the count of boxes of the better grid. */
  private gridOf(W: number, H: number): number {
    return Math.max(times(W, this.w) * times(H, this.h), times(W, this.h) * times(H, this.w));
  }

  /** This method gives the most boxes that the area of a container can hold. The container has the lengths of two sums. */
  private boundOf(i: number, j: number): number {
    return times(this.sums[i]! * this.sums[j]!, this.w * this.h);
  }

  /** This method gives the reduced raster points of a length: the cuts that can matter, in ascending order. */
  private cuts(i: number): readonly number[] {
    let cuts = this.cutsOf.get(i);
    if (cuts === undefined) {
      const length = this.sums[i]!;
      const points = new Set<number>();
      for (let k = 0; k <= i; k++) points.add(this.floorOf(length - this.sums[k]!));
      cuts = [...points].sort((a, b) => a - b);
      this.cutsOf.set(i, cuts);
    }
    return cuts;
  }

  /** This method gives the most boxes that the search finds in a container, with splits up to a depth. */
  solve(i: number, j: number, depth: number): number {
    const key = i * this.sums.length + j;
    let state = this.states.get(key);
    if (state === undefined) {
      state = { count: this.gridOf(this.sums[i]!, this.sums[j]!), depth: 0, cuts: undefined };
      this.states.set(key, state);
    }
    if (state.depth >= depth || state.count >= this.boundOf(i, j)) return state.count;
    // The depth goes first, so a container that comes back inside its own split gives what the search knows now.
    const before = state.depth;
    state.depth = depth;
    this.split(state, i, j, depth - 1);
    // A search that the limit stopped is not complete, so a later search with more splits starts it again.
    if (this.splits >= this.limit) state.depth = before;
    return state.count;
  }

  /** This method examines the splits of a container. The splits with one cut go first, then the splits with a block in the middle. */
  private split(state: State, i: number, j: number, depth: number): void {
    const W = this.sums[i]!;
    const H = this.sums[j]!;
    const xs = this.cuts(i);
    const ys = this.cuts(j);
    for (const x of xs) if (x > 0 && x < i && this.sums[x]! * 2 <= W + EPS && !this.examine(state, i, j, [x, x, 0, 0], depth)) return;
    for (const y of ys) if (y > 0 && y < j && this.sums[y]! * 2 <= H + EPS && !this.examine(state, i, j, [0, 0, y, y], depth)) return;
    for (const x1 of xs) {
      if (x1 === 0) continue;
      for (const x2 of xs) {
        if (x2 < x1 || x2 >= i) continue;
        // A turn by 180 degrees changes `x1` into `W - x2`, so half of the pairs is enough.
        if (this.sums[x1]! + this.sums[x2]! > W + EPS) break;
        for (const y1 of ys) {
          if (y1 === 0) continue;
          for (const y2 of ys) {
            if (y2 < y1 || y2 >= j) continue;
            if (!this.examine(state, i, j, [x1, x2, y1, y2], depth)) return;
          }
        }
      }
    }
  }

  /** This method gives the blocks of a split: the left top corner and the sums of the two lengths of each block. */
  blocks(i: number, j: number, [x1, x2, y1, y2]: Cuts): { x: number; y: number; i: number; j: number }[] {
    const { sums } = this;
    const W = sums[i]!;
    const H = sums[j]!;
    const at = (x: number, y: number, right: number, bottom: number): { x: number; y: number; i: number; j: number } => ({ x, y, i: this.floorOf(right - x), j: this.floorOf(bottom - y) });
    const [X1, X2, Y1, Y2] = [sums[x1]!, sums[x2]!, sums[y1]!, sums[y2]!];
    if (y2 === 0) return [at(0, 0, X1, H), at(X1, 0, W, H)];
    if (x2 === 0) return [at(0, 0, W, Y1), at(0, Y1, W, H)];
    return [at(0, 0, X2, Y1), at(X2, 0, W, Y2), at(0, Y1, X1, H), at(X1, Y2, W, H), at(X1, Y1, X2, Y2)];
  }

  /** This method examines one split. It gives `false` when the search of the container ends: at the limit, or at the bound of the area. */
  private examine(state: State, i: number, j: number, cuts: Cuts, depth: number): boolean {
    if (this.splits >= this.limit) return false;
    this.splits++;
    const blocks = this.blocks(i, j, cuts);
    // `rest` is the most that all blocks can hold. Each solved block replaces its bound with its count.
    let rest = blocks.reduce((sum, b) => sum + this.boundOf(b.i, b.j), 0);
    for (const b of blocks) {
      if (rest <= state.count) return true;
      rest += this.solve(b.i, b.j, depth) - this.boundOf(b.i, b.j);
    }
    if (rest > state.count) {
      state.count = rest;
      state.cuts = cuts;
    }
    return state.count < this.boundOf(i, j);
  }

  /** This method gives the places of the best layout of a container. */
  places(i: number, j: number, x = 0, y = 0): Place[] {
    const W = this.sums[i]!;
    const H = this.sums[j]!;
    const state = this.states.get(i * this.sums.length + j);
    if (state?.cuts !== undefined) return this.blocks(i, j, state.cuts).flatMap((b) => this.places(b.i, b.j, x + b.x, y + b.y));
    const straight = times(W, this.w) * times(H, this.h) >= times(W, this.h) * times(H, this.w);
    const grid = straight ? gridPlaces(W, H, this.w, this.h, 0) : gridPlaces(W, H, this.h, this.w, 1);
    return grid.map(([a, b, turned]) => [x + a, y + b, turned]);
  }

  /** This method searches a container with one more depth each time, with some splits more. It ends at the bound of the area, at the limit, or at a depth with no gain. */
  deepen(i: number, j: number, enough: number, splits: number): number {
    this.limit = this.splits + splits;
    let count = this.solve(i, j, 0);
    for (let depth = 1; depth <= MAX_DEPTH && count < enough && this.splits < this.limit; depth++) {
      const next = this.solve(i, j, depth);
      if (next === count && depth > 2) break;
      count = next;
    }
    return count;
  }
}

/** A layout of boxes with no names. */
interface Blocks {
  readonly places: readonly Place[];
  readonly bound: number;
  readonly splits: number;
}

/** This function gives the layout with the most boxes in a container of a fixed size. */
function fillSize(W: number, H: number, w: number, h: number, turns: boolean, count: number, limit: number): Blocks {
  const bound = times(W * H, w * h);
  if (!turns) return { places: gridPlaces(W, H, w, h, 0), bound, splits: 0 };
  const splitter = new Splitter(w, h, Math.max(W, H));
  if (splitter.sums.length === 0) return { places: betterGrid(W, H, w, h), bound, splits: 0 };
  const i = splitter.floorOf(W);
  const j = splitter.floorOf(H);
  splitter.deepen(i, j, count, limit);
  return { places: splitter.places(i, j), bound, splits: splitter.splits };
}

/** This function gives the grid with more boxes: all boxes straight, or all boxes with a turn. A tie goes to the straight boxes. */
function betterGrid(W: number, H: number, w: number, h: number): Place[] {
  const straight = gridPlaces(W, H, w, h, 0);
  const turned = gridPlaces(W, H, h, w, 1);
  return turned.length > straight.length ? turned : straight;
}

/** This function gives the height of the lower grid of a count of boxes in a strip. A box that is too wide gives `Infinity`. */
const gridHeight = (W: number, w: number, h: number, count: number): number => (times(W, w) === 0 ? Infinity : Math.ceil(count / times(W, w)) * h);

/** This function gives a low layout of a count of boxes in a strip. A binary search goes over the heights that are sums of the two sides. */
function fillStrip(W: number, w: number, h: number, turns: boolean, count: number, limit: number): Blocks {
  const straight = gridHeight(W, w, h, count);
  if (!turns) return { places: gridPlaces(W, straight, w, h, 0), bound: count, splits: 0 };
  const top = Math.min(straight, gridHeight(W, h, w, count));
  const grid = straight <= top ? gridPlaces(W, top, w, h, 0) : gridPlaces(W, top, h, w, 1);
  const splitter = new Splitter(w, h, Math.max(W, top));
  let best: readonly Place[] = grid;
  if (splitter.sums.length > 0) {
    const i = splitter.floorOf(W);
    let low = splitter.floorOf((count * w * h) / W - 2 * EPS);
    let high = splitter.floorOf(top);
    const each = Math.floor(limit / Math.max(1, Math.ceil(Math.log2(high - low))));
    while (high - low > 1) {
      const middle = (low + high) >> 1;
      if (splitter.deepen(i, middle, count, each) >= count) {
        best = splitter.places(i, middle);
        high = middle;
      } else low = middle;
    }
  }
  return { places: best, bound: count, splits: splitter.splits };
}

/**
 * This function packs boxes of one size with the five blocks of Birgin 2010. It throws a `RangeError` for an input that `fiveBlockRefusal` refuses.
 *
 * 1. Two cuts of the width and two cuts of the height make a block in the middle and four blocks around it. One cut makes two blocks.
 * 2. The cuts come from the raster points: the sums of whole counts of the two sides, seen from the two ends.
 * 3. Each block splits again. At the end of the splits, a block has the better of two grids: straight boxes, or boxes with a turn.
 * 4. The search starts with one level of splits and adds a level at a time. It ends at the bound of the area or at `nodeLimit`.
 *
 * In a strip, a binary search finds a low height for all the items, and each height gets an equal share of `nodeLimit`. Without `turnable` on each item, the layout is a grid.
 * The items take the places from the top to the bottom, in the order of the input. The same input and options give the same bytes.
 */
export function packFiveBlock(input: PackInput, options: FiveBlockOptions = {}): FiveBlockResult {
  const reason = fiveBlockRefusal(input);
  if (reason !== null) throw new RangeError(`packFiveBlock refuses the input: ${reason}.`);
  const limit = options.nodeLimit ?? FIVE_BLOCK_NODE_LIMIT;
  if (!Number.isInteger(limit) || limit < 0) throw new RangeError(`The nodeLimit of packFiveBlock is a whole number of 0 or more, not ${limit}.`);
  const { container, items } = input;
  const W = container.w!;
  const first = items[0];
  const strip = container.fixed === "width";
  if (first === undefined) return { output: { placements: [], overflow: [], size: { w: W, h: strip ? 0 : container.h! }, moved: [] }, capacity: 0, bound: 0, splits: 0 };
  const turns = turnsOf(input);
  const blocks = strip ? fillStrip(W, first.w, first.h, turns, items.length, limit) : fillSize(W, container.h!, first.w, first.h, turns, items.length, limit);
  const places = [...blocks.places].sort((a, b) => a[1] - b[1] || a[0] - b[0]);
  const placements: Placement[] = [];
  let bottom = 0;
  for (const [n, [x, y, turned]] of places.slice(0, items.length).entries()) {
    const { id } = items[n]!;
    placements.push(turned === 1 ? { id, x, y, turn: 90 } : { id, x, y });
    bottom = Math.max(bottom, y + (turned === 1 ? first.w : first.h));
  }
  const measures = { "five-block.capacity": places.length, "five-block.bound": blocks.bound, "five-block.splits": blocks.splits };
  const output: PackOutput = {
    placements,
    overflow: items.slice(places.length).map((item) => item.id),
    size: { w: W, h: strip ? bottom : container.h! },
    moved: [],
    trace: [{ id: FIVE_BLOCK_STAGE, measures }],
  };
  return { output, capacity: places.length, bound: blocks.bound, splits: blocks.splits };
}
