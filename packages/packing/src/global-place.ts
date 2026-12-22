// The global placement of a large strip (Lu 2015, docs/PACKER.md, "The global placement"). It has two steps.
// The spread moves all boxes at one time: each box is a charge, and links pull boxes together. Boxes can overlap here.
// The legalization then gives each box a place with no overlap, low on a skyline and close to its target.
// The strategy `global-place` of `src/standalone-strategies.ts` wraps the function. No default uses it.

import { EPS, stepRandom } from "@mark1russell7/layout-contract";
import { marginOf, type Item, type PackInput, type PackOutput, type Placement } from "./contract.ts";
import { pairedIds } from "./overflow.ts";

/** The id of the random stream and of the trace stage of `packGlobalPlace`. */
export const GLOBAL_PLACE_STAGE: string = "global-place";

/** The default limit of the rounds of the spread. */
export const GLOBAL_PLACE_ROUNDS = 500;

/** The default count of the boxes that the legalization compares for one place. */
export const GLOBAL_PLACE_WINDOW = 32;

/** The default cost of one unit of height in the legalization, against one unit of distance on x. */
export const GLOBAL_PLACE_DEPTH = 8;

/** The share of the target region that the boxes fill. The rest is free space for the spread. */
const DENSITY = 0.9;

/** The spread stops when the area of the boxes above a full bin is at most this share of the total area. */
const OVERFLOW = 0.1;

/** The factor on the weight of the density after each round, as the penalty of Lu 2015. */
const GROWTH = 1.03;

/** The part of the region, around its middle, that has the first places of the boxes. The links then find an order before the field pushes the boxes apart. */
const START = 0.1;

/** The first weight of the density, as a share of the weight that makes the two forces equal. */
const FIRST_WEIGHT = 0.01;

/** The options of `packGlobalPlace`. */
export interface GlobalPlaceOptions {
  /** The limit of the rounds of the spread. It is a whole number of 0 or more. The default is 500. With 0, there is no spread. */
  readonly rounds?: number;
  /** The count of the boxes that the legalization compares for one place. It is a whole number of 1 or more. The default is 32. */
  readonly window?: number;
  /** The cost of one unit of height in the legalization, against one unit of distance on x. A higher value gives a lower strip and longer wires. It is above 0. The default is 8. */
  readonly depth?: number;
  /** The seed of the first places. The default is 0. */
  readonly seed?: number;
}

/** The result of `packGlobalPlace`. */
export interface GlobalPlaceResult {
  /** The layout, with each item placed. */
  readonly output: PackOutput;
  /** The count of the rounds of the spread. */
  readonly rounds: number;
  /** The share of the box area above a full bin after the spread. */
  readonly overflow: number;
  /** The wire length of the targets: the sum over the links of the weight times the Manhattan distance between the centers. */
  readonly spreadWire: number;
  /** The wire length of `output`. */
  readonly wire: number;
  /** The mean distance between the target of a box and its place. */
  readonly displacement: number;
}

/** A link of two boxes that are not the same box. */
interface Wire {
  readonly a: number;
  readonly b: number;
  readonly weight: number;
}

/** The centers of the boxes. */
interface Points {
  readonly x: Float64Array;
  readonly y: Float64Array;
}

/** This function gives the reason that `packGlobalPlace` refuses an input, or `null` when it accepts the input. */
export function globalPlaceRefusal(input: PackInput): string | null {
  const { container, items } = input;
  if (container.fixed !== "width") return "the container is not a strip of a fixed width";
  if (!(container.w !== undefined && container.w > 0 && Number.isFinite(container.w))) return "the container needs a positive finite width";
  if (container.shape !== undefined || (container.inset ?? 0) !== 0) return "the container has a shape or an inset";
  if ((input.obstacles?.length ?? 0) > 0) return "the input has obstacles";
  if ((input.gap ?? 0) !== 0 || pairedIds(input).size > 0) return "the input has a gap";
  for (const item of items) {
    if (!(item.w > 0 && item.h > 0 && Number.isFinite(item.w) && Number.isFinite(item.h))) return `item ${item.id} needs positive finite sizes`;
    if (item.shape !== undefined || item.locked === true) return `item ${item.id} has a shape or a lock`;
    if (item.w > container.w + EPS) return `item ${item.id} is wider than the strip`;
    const m = marginOf(item);
    if (m.top !== 0 || m.right !== 0 || m.bottom !== 0 || m.left !== 0) return `item ${item.id} has a margin`;
  }
  return null;
}

/** This function gives the links that pull: two different items and a positive weight. */
function wiresOf(input: PackInput): Wire[] {
  const n = input.items.length;
  return (input.links ?? []).filter(({ a, b, weight = 1 }) => a !== b && a >= 0 && b >= 0 && a < n && b < n && weight > 0).map(({ a, b, weight = 1 }) => ({ a, b, weight }));
}

/** This function gives the wire length of the centers. */
function wireOf(wires: readonly Wire[], at: Points): number {
  let sum = 0;
  for (const { a, b, weight } of wires) sum += weight * (Math.abs(at.x[a]! - at.x[b]!) + Math.abs(at.y[a]! - at.y[b]!));
  return sum;
}

/**
 * This function gives the cosine and the sine of `pi * j / (2 * m)` for each `j` below `4 * m`, where `m` is a power of 2.
 * It halves the angle with square roots and then turns step by step, so each JavaScript engine gives the same bytes.
 */
export function angleTables(m: number): { cos: Float64Array; sin: Float64Array } {
  let c = 0;
  let s = 1;
  for (let k = m; k > 1; k /= 2) {
    const half = Math.sqrt((1 + c) / 2);
    s /= 2 * half;
    c = half;
  }
  const cos = new Float64Array(4 * m);
  const sin = new Float64Array(4 * m);
  cos[0] = 1;
  for (let j = 1; j < 4 * m; j++) {
    cos[j] = cos[j - 1]! * c - sin[j - 1]! * s;
    sin[j] = sin[j - 1]! * c + cos[j - 1]! * s;
  }
  return { cos, sin };
}

/** This function gives the product of two square matrices of the side `m`, in rows. With `turn`, the first matrix is transposed. */
function multiply(m: number, a: Float64Array, b: Float64Array, turn = false): Float64Array {
  const out = new Float64Array(m * m);
  for (let i = 0; i < m; i++) {
    for (let k = 0; k < m; k++) {
      const f = turn ? a[k * m + i]! : a[i * m + k]!;
      if (f === 0) continue;
      for (let j = 0; j < m; j++) out[i * m + j]! += f * b[k * m + j]!;
    }
  }
  return out;
}

/** This function gives the transpose of a square matrix of the side `m`. */
function transposed(m: number, a: Float64Array): Float64Array {
  const out = new Float64Array(m * m);
  for (let i = 0; i < m; i++) for (let j = 0; j < m; j++) out[j * m + i] = a[i * m + j]!;
  return out;
}

/** The electric field of the charges on a grid of `m` by `m` bins over a region of the size `W` by `H`. No field line leaves the region. */
export class Field {
  readonly m: number;
  readonly binW: number;
  readonly binH: number;
  readonly charge: Float64Array;
  /** The field on each axis, in rows of `y`. */
  ex: Float64Array;
  ey: Float64Array;
  readonly #cos: Float64Array;
  readonly #cosT: Float64Array;
  readonly #sin: Float64Array;
  readonly #sinT: Float64Array;

  constructor(m: number, W: number, H: number) {
    this.m = m;
    this.binW = W / m;
    this.binH = H / m;
    this.charge = new Float64Array(m * m);
    this.ex = new Float64Array(m * m);
    this.ey = new Float64Array(m * m);
    const table = angleTables(m);
    this.#cos = new Float64Array(m * m);
    this.#sin = new Float64Array(m * m);
    for (let u = 0; u < m; u++) {
      for (let i = 0; i < m; i++) {
        this.#cos[u * m + i] = table.cos[(u * (2 * i + 1)) % (4 * m)]!;
        this.#sin[u * m + i] = table.sin[(u * (2 * i + 1)) % (4 * m)]!;
      }
    }
    this.#cosT = transposed(m, this.#cos);
    this.#sinT = transposed(m, this.#sin);
  }

  /** This method solves the equation of Poisson for `charge` with cosine series, and it writes `ex` and `ey`. */
  solve(): void {
    const { m } = this;
    const area = this.binW * this.binH;
    const density = this.charge.map((q) => q / area);
    // The row index of the coefficients is the wave number on y, and the column index is the wave number on x.
    const waves = multiply(m, multiply(m, this.#cos, density), this.#cosT);
    const onX = new Float64Array(m * m);
    const onY = new Float64Array(m * m);
    for (let v = 0; v < m; v++) {
      for (let u = v === 0 ? 1 : 0; u < m; u++) {
        const wu = (Math.PI * u) / (m * this.binW);
        const wv = (Math.PI * v) / (m * this.binH);
        const scale = ((u === 0 ? 1 : 2) * (v === 0 ? 1 : 2)) / (m * m);
        const a = (scale * waves[v * m + u]!) / (wu * wu + wv * wv);
        onX[v * m + u] = a * wu;
        onY[v * m + u] = a * wv;
      }
    }
    this.ex = multiply(m, multiply(m, this.#cosT, onX), this.#sin);
    this.ey = multiply(m, multiply(m, this.#sinT, onY), this.#cos);
  }
}

/** The boxes in the spread: a small box counts as a larger and thinner box, so that it covers more than one bin. */
interface Cells {
  readonly w: Float64Array;
  readonly h: Float64Array;
  readonly area: Float64Array;
}

/** This function gives to `visit` each bin under a box and the part of the box on that bin, from 0 to 1. */
function overBins(field: Field, x: number, y: number, w: number, h: number, visit: (bin: number, part: number) => void): void {
  const { m, binW, binH } = field;
  const left = x - w / 2;
  const top = y - h / 2;
  const i0 = Math.max(0, Math.floor(left / binW));
  const i1 = Math.min(m - 1, Math.floor((left + w) / binW));
  const j0 = Math.max(0, Math.floor(top / binH));
  const j1 = Math.min(m - 1, Math.floor((top + h) / binH));
  for (let j = j0; j <= j1; j++) {
    const partY = (Math.min(top + h, (j + 1) * binH) - Math.max(top, j * binH)) / h;
    if (partY <= 0) continue;
    for (let i = i0; i <= i1; i++) {
      const partX = (Math.min(left + w, (i + 1) * binW) - Math.max(left, i * binW)) / w;
      if (partX > 0) visit(j * m + i, partX * partY);
    }
  }
}

/** This function gives the side of the grid: the largest power of 2 from 8 to 64 with at most one bin for each box. */
function gridSide(n: number): number {
  let m = 8;
  while (m < 64 && 4 * m * m <= n) m *= 2;
  return m;
}

/** The result of the spread. */
interface Spread extends Points {
  readonly rounds: number;
  readonly overflow: number;
}

/**
 * This function spreads the boxes over a region of the size `W` by `H`. It makes the wire length plus the energy of the field small.
 * It uses the method of Nesterov with the step length of Lu 2015. The weight of the energy grows in each round. It stops at `rounds` or at a small overflow.
 */
function spread(items: readonly Item[], wires: readonly Wire[], W: number, H: number, rounds: number, r: () => number): Spread {
  const n = items.length;
  const field = new Field(gridSide(n), W, H);
  const cells: Cells = {
    w: Float64Array.from(items, (b) => Math.min(W, Math.max(b.w, Math.SQRT2 * field.binW))),
    h: Float64Array.from(items, (b) => Math.min(H, Math.max(b.h, Math.SQRT2 * field.binH))),
    area: Float64Array.from(items, (b) => b.w * b.h),
  };
  const total = cells.area.reduce((a, b) => a + b, 0);
  const degree = new Float64Array(n);
  for (const { a, b, weight } of wires) {
    degree[a]! += weight;
    degree[b]! += weight;
  }
  const keep = (v: number, half: number, span: number): number => Math.min(Math.max(v, half), span - half);
  // One vector holds the x places and then the y places.
  const clampAll = (p: Float64Array): void => {
    for (let i = 0; i < n; i++) {
      p[i] = keep(p[i]!, cells.w[i]! / 2, W);
      p[n + i] = keep(p[n + i]!, cells.h[i]! / 2, H);
    }
  };
  let u: Float64Array = new Float64Array(2 * n);
  for (let i = 0; i < n; i++) {
    u[i] = W * (0.5 + START * (r() - 0.5));
    u[n + i] = H * (0.5 + START * (r() - 0.5));
  }
  clampAll(u);
  let v = u.slice();
  let last: { v: Float64Array; g: Float64Array } | undefined;
  let weight = 0;
  let momentum = 1;
  let overflow = Infinity;
  let round = 0;
  const binArea = field.binW * field.binH;
  // The wire length has a corner at a distance of 0, and this smooth form has none.
  const smooth = ((field.binW + field.binH) / 2) ** 2;
  const charge = (p: Float64Array): void => {
    field.charge.fill(0);
    for (let i = 0; i < n; i++) overBins(field, p[i]!, p[n + i]!, cells.w[i]!, cells.h[i]!, (bin, part) => void (field.charge[bin]! += part * cells.area[i]!));
    overflow = field.charge.reduce((sum, q) => sum + Math.max(0, q - binArea), 0) / total;
  };
  for (; round < rounds; round++) {
    charge(v);
    if (overflow <= OVERFLOW) break;
    field.solve();
    const pull = new Float64Array(2 * n);
    for (const { a, b, weight: w } of wires) {
      for (const at of [0, n]) {
        const d = v[at + a]! - v[at + b]!;
        const f = (w * d) / Math.sqrt(d * d + smooth);
        pull[at + a]! += f;
        pull[at + b]! -= f;
      }
    }
    const push = new Float64Array(2 * n);
    for (let i = 0; i < n; i++) {
      let fx = 0;
      let fy = 0;
      overBins(field, v[i]!, v[n + i]!, cells.w[i]!, cells.h[i]!, (bin, part) => {
        fx += part * field.ex[bin]!;
        fy += part * field.ey[bin]!;
      });
      push[i] = -cells.area[i]! * fx;
      push[n + i] = -cells.area[i]! * fy;
    }
    const size = (p: Float64Array): number => p.reduce((sum, value) => sum + Math.abs(value), 0);
    if (round === 0) weight = wires.length > 0 ? FIRST_WEIGHT * size(pull) / (size(push) || 1) : 1;
    const g = new Float64Array(2 * n);
    for (let i = 0; i < n; i++) {
      const scale = 1 / Math.max(degree[i]! + weight * cells.area[i]!, EPS);
      g[i] = scale * (pull[i]! + weight * push[i]!);
      g[n + i] = scale * (pull[n + i]! + weight * push[n + i]!);
    }
    const most = g.reduce((a, b) => Math.max(a, Math.abs(b)), 0);
    if (!(most > 0)) break;
    let step = (0.5 * Math.min(field.binW, field.binH)) / most;
    if (last !== undefined) {
      let moved = 0;
      let changed = 0;
      for (let i = 0; i < 2 * n; i++) {
        moved += (v[i]! - last.v[i]!) ** 2;
        changed += (g[i]! - last.g[i]!) ** 2;
      }
      if (moved > 0 && changed > 0) step = Math.sqrt(moved / changed);
    }
    const next = u.slice();
    for (let i = 0; i < 2 * n; i++) next[i] = v[i]! - step * g[i]!;
    clampAll(next);
    const after = (1 + Math.sqrt(4 * momentum * momentum + 1)) / 2;
    const ahead = next.slice();
    for (let i = 0; i < 2 * n; i++) ahead[i] = next[i]! + ((momentum - 1) / after) * (next[i]! - u[i]!);
    clampAll(ahead);
    last = { v, g };
    u = next;
    v = ahead;
    momentum = after;
    weight *= GROWTH;
  }
  charge(v);
  return { x: v.slice(0, n), y: v.slice(n), rounds: round, overflow };
}

/** One piece of the skyline: its left edge, its right edge and its height. */
interface Piece {
  readonly x: number;
  readonly right: number;
  readonly y: number;
}

/** This function gives the skyline after a box of the top `y` from `x` to `right`. It joins two neighbors of one height. */
function raised(line: readonly Piece[], x: number, right: number, y: number): Piece[] {
  const out: Piece[] = [];
  const add = (piece: Piece): void => {
    const last = out.at(-1);
    if (last !== undefined && Math.abs(last.y - piece.y) <= EPS) out[out.length - 1] = { ...last, right: piece.right };
    else out.push(piece);
  };
  let done = false;
  for (const piece of line) {
    if (piece.x < x - EPS) add({ x: piece.x, right: Math.min(piece.right, x), y: piece.y });
    if (!done && piece.right > x + EPS) {
      add({ x, right, y });
      done = true;
    }
    if (piece.right > right + EPS) add({ x: Math.max(piece.x, right), right: piece.right, y: piece.y });
  }
  return out;
}

/**
 * This function gives the place of each box, with no overlap. The boxes come in the order of the top of their targets.
 * Each step tests the next `window` boxes at each end of each piece of the skyline. The best place has the least sum of its distance to the target on x and the cost of its height.
 */
function legalize(items: readonly Item[], targets: Points, W: number, window: number, depth: number): Placement[] {
  const left = items.map((b, i) => targets.x[i]! - b.w / 2);
  const top = items.map((b, i) => targets.y[i]! - b.h / 2);
  const order = items.map((_, i) => i).sort((a, b) => top[a]! - top[b]! || a - b);
  const waiting = order.slice(0, window);
  const placements: Placement[] = [];
  let next = waiting.length;
  let line: Piece[] = [{ x: 0, right: W, y: 0 }];
  while (waiting.length > 0) {
    const floor = line.reduce((least, p) => Math.min(least, p.y), Infinity);
    let least = Infinity;
    let best = { k: 0, x: 0, y: 0 };
    for (const [k, i] of waiting.entries()) {
      const { w } = items[i]!;
      // A box with a target above the others comes first, because a late box pays for its wait with a longer wire.
      const wait = (depth * top[i]!) / 2;
      for (let s = 0; s < line.length; s++) {
        for (const end of [false, true]) {
          const x = end ? line[s]!.right - w : line[s]!.x;
          if (x < -EPS || x + w > W + EPS) continue;
          const away = Math.abs(x - left[i]!) + wait;
          if (away + depth * floor >= least) continue;
          let y = line[s]!.y;
          if (end) for (let p = s - 1; p >= 0 && line[p]!.right > x + EPS; p--) y = Math.max(y, line[p]!.y);
          else for (let p = s + 1; p < line.length && line[p]!.x < x + w - EPS; p++) y = Math.max(y, line[p]!.y);
          if (away + depth * y >= least) continue;
          least = away + depth * y;
          best = { k, x: Math.max(0, x), y };
        }
      }
    }
    const i = waiting[best.k]!;
    const { id, w, h } = items[i]!;
    placements[i] = { id, x: best.x, y: best.y };
    line = raised(line, best.x, best.x + w, best.y + h);
    waiting.splice(best.k, 1);
    if (next < order.length) waiting.push(order[next++]!);
  }
  return placements;
}

/**
 * This function packs a strip of a fixed width with a global placement, as for the cells of a chip (Lu 2015). It throws a `RangeError` for an input that `globalPlaceRefusal` refuses.
 *
 * 1. Each box starts at a random place in a region of the width of the strip.
 * 2. The spread moves all boxes in each round. The links pull boxes together, and the field pushes boxes out of the full bins. Boxes can overlap.
 * 3. The legalization takes the boxes in the order of their targets. Each box gets a low place on a skyline that is close to its target.
 *
 * The boxes do not turn. The time grows almost in a line with the count of the boxes. The same input and options give the same bytes.
 */
export function packGlobalPlace(input: PackInput, options: GlobalPlaceOptions = {}): GlobalPlaceResult {
  const reason = globalPlaceRefusal(input);
  if (reason !== null) throw new RangeError(`packGlobalPlace refuses the input: ${reason}.`);
  const rounds = options.rounds ?? GLOBAL_PLACE_ROUNDS;
  const window = options.window ?? GLOBAL_PLACE_WINDOW;
  if (!Number.isInteger(rounds) || rounds < 0) throw new RangeError(`The rounds of packGlobalPlace are a whole number of 0 or more, not ${rounds}.`);
  if (!Number.isInteger(window) || window < 1) throw new RangeError(`The window of packGlobalPlace is a whole number of 1 or more, not ${window}.`);
  const depth = options.depth ?? GLOBAL_PLACE_DEPTH;
  if (!(depth > 0 && Number.isFinite(depth))) throw new RangeError(`The depth of packGlobalPlace is a finite number above 0, not ${depth}.`);
  const { items } = input;
  const W = input.container.w!;
  const wires = wiresOf(input);
  const area = items.reduce((sum, b) => sum + b.w * b.h, 0);
  const H = items.reduce((most, b) => Math.max(most, b.h), area / (W * DENSITY));
  const targets: Spread = items.length === 0 ? { x: new Float64Array(0), y: new Float64Array(0), rounds: 0, overflow: 0 } : spread(items, wires, W, H, rounds, stepRandom(options.seed ?? 0, GLOBAL_PLACE_STAGE));
  const placements = legalize(items, targets, W, window, depth);
  const centers: Points = {
    x: Float64Array.from(placements, (p, i) => p.x + items[i]!.w / 2),
    y: Float64Array.from(placements, (p, i) => p.y + items[i]!.h / 2),
  };
  const height = placements.reduce((top, p, i) => Math.max(top, p.y + items[i]!.h), 0);
  const moved = items.reduce((sum, _, i) => sum + Math.sqrt((centers.x[i]! - targets.x[i]!) ** 2 + (centers.y[i]! - targets.y[i]!) ** 2), 0) / Math.max(1, items.length);
  const spreadWire = wireOf(wires, targets);
  const wire = wireOf(wires, centers);
  const measures = {
    "global-place.rounds": targets.rounds,
    "global-place.overflow": targets.overflow,
    "global-place.spread-wire": spreadWire,
    "global-place.wire": wire,
    "global-place.displacement": moved,
  };
  const output: PackOutput = { placements, overflow: [], size: { w: W, h: height }, moved: [], trace: [{ id: GLOBAL_PLACE_STAGE, measures }] };
  return { output, rounds: targets.rounds, overflow: targets.overflow, spreadWire, wire, displacement: moved };
}
