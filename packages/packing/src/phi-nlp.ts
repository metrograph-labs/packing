// The function `packPhi` of roadmap item k99 (`docs/PACKER.md`, "Phi-functions", idea S10 of the survey, catalog row `nest-phi`).
// It writes a pack as a nonlinear program: the least height such that each phi-function of `phi-functions.ts` is 0 or more. A local
// solve starts from many layouts, and the function gives the best one. Nothing default uses it.

import { boundsOf, stepRandom, type Rect } from "@mark1russell7/layout-contract";
import { marginOf, turnItem, type PackInput, type PackOutput, type Placement, type Region } from "./contract.ts";
import { lbfgs, lbfgsWork, type LbfgsWork } from "./lbfgs.ts";
import { phiPieces, piecePhi, type PhiPiece, type PhiValue, type PiecePhi } from "./phi-functions.ts";
import { outlineOf, wallsOf } from "./raster-nofit.ts";
import { packWith } from "./registry.ts";

/** The options of `packPhi`. */
export interface PhiOptions {
  /** The count of the starts of the solve. It is the only limit of the search: the function reads no clock. The default is 32. */
  starts?: number;
  /** The seed of the starts. The default is 0. */
  seed?: number;
}

/** The id of the trace stage of `packPhi`. */
export const PHI_STAGE = "phi-nlp";

/** The default count of the starts. */
export const PHI_DEFAULT_STARTS = 32;

/** The distance that the solve asks over the gap, in units of the mean box side. It is far over the rounding, so a kept layout has no overlap at all. */
const CLEARANCE = 1e-7;

/** The energy that clears a layout. Each pair and each wall then lacks at most half the clearance. */
const CLEAR = (CLEARANCE * CLEARANCE) / 4;

/** The largest count of the energy evaluations of one solve at a fixed height. */
const FIXED_EVALS = 600;

/** The largest count of the energy evaluations of one solve with the height as a variable. */
const LEVEL_EVALS = 300;

/** The weights of the height. The solve lowers the weight from level to level, so the overlaps go to 0. */
const LEVELS: readonly number[] = [1e-1, 1e-2, 1e-3, 1e-4];

/** The shares of the height that a repair adds, one after the other, until each phi-function is 0 or more. */
const REPAIRS: readonly number[] = [0, 1e-4, 1e-3, 4e-3, 1.6e-2];

/** The share of the height that a move takes away before its solve. */
const SQUEEZE = 0.01;

/** One start in this count of starts begins from a random layout. Each other one begins from a change of the best layout. */
const FRESH_EACH = 4;

/** One state of an item: its turn, its box and its convex pieces, in units of the solve. */
interface Stance {
  readonly turn: 0 | 90;
  readonly box: Rect;
  readonly pieces: readonly PhiPiece[];
}

/** The problem in units of the mean box side, with the walls at 0. */
interface Model {
  /** The states of each item, in the order of the input. */
  readonly bodies: readonly (readonly Stance[])[];
  readonly unit: number;
  /** The inner width. */
  readonly width: number;
  /** The inner height, or `Infinity` for a free height. */
  readonly height: number;
  /** The least distance of two items. */
  readonly gap: number;
  /** The phi-functions of a pair of states. The model makes a list at its first use. */
  readonly pairs: Map<number, readonly PiecePhi[]>;
  /** The count of the energy evaluations. */
  evals: number;
}

/** A layout: the origin of each item as `x`, `y`, the height as the last number, and the state of each item. */
interface Layout {
  readonly v: Float64Array;
  readonly stance: Int32Array;
}

/** This function throws a `RangeError` for a field that this function does not read. */
function checkInput(input: PackInput, starts: number): void {
  const { container } = input;
  if (!Number.isInteger(starts) || starts < 1) throw new RangeError(`The starts of phi-nlp are a whole number of 1 or more, not ${String(starts)}.`);
  if (container.fixed !== "size" && container.fixed !== "width") throw new RangeError(`phi-nlp needs a container with fixed "size" or "width", not "${String(container.fixed)}".`);
  if (container.shape !== undefined && container.shape.kind !== "rect") throw new RangeError("phi-nlp reads only a rectangle as the container shape.");
  if ((input.pairGaps?.length ?? 0) > 0) throw new RangeError("phi-nlp reads no pairGaps.");
  if ((input.obstacles?.length ?? 0) > 0) throw new RangeError("phi-nlp reads no obstacle.");
  for (const item of input.items) {
    const m = marginOf(item);
    if (m.left !== 0 || m.right !== 0 || m.top !== 0 || m.bottom !== 0) throw new RangeError(`phi-nlp reads no margin, and the item ${item.id} has one.`);
    if (item.locked === true) throw new RangeError(`phi-nlp reads no locked item, and the item ${item.id} is locked.`);
  }
}

/** This function gives a region with each number divided by `unit`. */
function scaled(region: Region, unit: number): Region {
  const ring = (points: readonly (readonly [number, number])[]): [number, number][] => points.map(([x, y]) => [x / unit, y / unit]);
  switch (region.kind) {
    case "rect":
      return { kind: "rect", x: region.x / unit, y: region.y / unit, w: region.w / unit, h: region.h / unit };
    case "circle":
      return { kind: "circle", cx: region.cx / unit, cy: region.cy / unit, r: region.r / unit };
    case "ellipse":
      return { kind: "ellipse", cx: region.cx / unit, cy: region.cy / unit, rx: region.rx / unit, ry: region.ry / unit };
    case "polygon":
      return region.holes === undefined ? { kind: "polygon", points: ring(region.points) } : { kind: "polygon", points: ring(region.points), holes: region.holes.map(ring) };
  }
}

/** This function makes the model of an input. */
function modelOf(input: PackInput): Model {
  const walls = wallsOf(input);
  const sides = input.items.flatMap((i) => [i.w, i.h]).filter((s) => s > 0);
  const unit = sides.length === 0 ? 1 : sides.reduce((sum, s) => sum + s, 0) / sides.length;
  const bodies = input.items.map((item): Stance[] => {
    const turns: readonly (0 | 90)[] = item.turnable === true ? [0, 90] : [0];
    return turns.map((turn): Stance => {
      const region = scaled(outlineOf(turn === 90 ? turnItem(item) : item), unit);
      return { turn, box: boundsOf(region), pieces: phiPieces(region) };
    });
  });
  return { bodies, unit, width: (walls.x1 - walls.x0) / unit, height: (walls.y1 - walls.y0) / unit, gap: (input.gap ?? 0) / unit, pairs: new Map(), evals: 0 };
}

/** This function gives the phi-functions of the pieces of two items, with `i` before `j`. */
function pairOf(m: Model, i: number, si: number, j: number, sj: number): readonly PiecePhi[] {
  const key = (i * m.bodies.length + j) * 4 + si * 2 + sj;
  let list = m.pairs.get(key);
  if (list === undefined) {
    const others = m.bodies[j]![sj]!.pieces;
    list = m.bodies[i]![si]!.pieces.flatMap((p) => others.map((q) => piecePhi(p, q)));
    m.pairs.set(key, list);
  }
  return list;
}

/** The state of one search: the model, the items in the pack, the random numbers and the work arrays. */
interface Search {
  readonly m: Model;
  readonly live: readonly number[];
  readonly rng: () => number;
  readonly w: LbfgsWork;
}

/**
 * This function gives the energy of the live items, and it writes the gradient to `g`. Each phi-function below the needed distance adds the
 * square of its lack, and so does each wall. With `mu` above 0, the last coordinate is the height, and the energy adds `mu` times the height.
 * The array `pain` gets the energy of each item.
 */
function energy({ m, live }: Search, stance: Int32Array, v: Float64Array, height: number, mu: number, g: Float64Array, pain?: Float64Array): number {
  m.evals++;
  g.fill(0);
  const out: PhiValue = { value: 0, gx: 0, gy: 0 };
  const last = v.length - 1;
  const h = mu > 0 ? v[last]! : height;
  const need = m.gap + CLEARANCE;
  let e = mu > 0 ? mu * h : 0;
  let floor = 0;
  for (let a = 0; a < live.length; a++) {
    const i = live[a]!;
    const x = v[2 * i]!;
    const y = v[2 * i + 1]!;
    const { box } = m.bodies[i]![stance[i]!]!;
    const left = Math.max(-(x + box.x), 0);
    const right = Math.max(x + box.x + box.w - m.width, 0);
    const top = Math.max(-(y + box.y), 0);
    const bottom = Math.max(y + box.y + box.h - h, 0);
    const own = left * left + right * right + top * top + bottom * bottom;
    e += own;
    g[2 * i]! += 2 * (right - left);
    g[2 * i + 1]! += 2 * (bottom - top);
    floor += 2 * bottom;
    if (pain !== undefined) pain[i]! += own;
    for (let b = a + 1; b < live.length; b++) {
      const j = live[b]!;
      const dx = v[2 * j]! - x;
      const dy = v[2 * j + 1]! - y;
      const other = m.bodies[j]![stance[j]!]!.box;
      if (dx + other.x - box.x - box.w >= need || box.x - dx - other.x - other.w >= need || dy + other.y - box.y - box.h >= need || box.y - dy - other.y - other.h >= need) continue;
      for (const phi of pairOf(m, i, stance[i]!, j, stance[j]!)) {
        phi(dx, dy, out);
        const o = need - out.value;
        if (o <= 0) continue;
        e += o * o;
        const fx = 2 * o * out.gx;
        const fy = 2 * o * out.gy;
        g[2 * j]! -= fx;
        g[2 * j + 1]! -= fy;
        g[2 * i]! += fx;
        g[2 * i + 1]! += fy;
        if (pain === undefined) continue;
        pain[i]! += o * o;
        pain[j]! += o * o;
      }
    }
  }
  if (mu > 0) g[last] = mu - floor;
  return e;
}

/** This function lowers the energy of a layout in place at a fixed height. The value 0 tells that each phi-function is 0 or more. */
function separate(s: Search, layout: Layout, height: number): number {
  const e = lbfgs((v, g) => energy(s, layout.stance, v, height, 0, g), layout.v, s.w, { maxEvals: FIXED_EVALS, stopAt: CLEAR });
  return e <= CLEAR ? 0 : e;
}

/** This function gives the lowest point of the items of a layout. */
function depthOf(s: Search, layout: Layout): number {
  let depth = 0;
  for (const i of s.live) {
    const { box } = s.m.bodies[i]![layout.stance[i]!]!;
    depth = Math.max(depth, layout.v[2 * i + 1]! + box.y + box.h);
  }
  return depth;
}

/** This function gives a copy of a layout. */
function copyOf(layout: Layout): Layout {
  return { v: layout.v.slice(), stance: layout.stance.slice() };
}

/**
 * This function solves the nonlinear program from a layout: the height is a variable, and its weight goes down from level to level.
 * Then it repairs the last overlaps at a fixed height. It gives a layout with no overlap, or `undefined` when no height under `below` clears it.
 */
function solve(s: Search, start: Layout, height: number, below: number): Layout | undefined {
  const layout = copyOf(start);
  const last = layout.v.length - 1;
  layout.v[last] = height;
  for (const mu of LEVELS) lbfgs((v, g) => energy(s, layout.stance, v, 0, mu, g), layout.v, s.w, { maxEvals: LEVEL_EVALS, stopAt: -Infinity });
  const reached = layout.v[last]!;
  for (const share of REPAIRS) {
    const target = reached * (1 + share);
    if (target >= below) return undefined;
    if (separate(s, layout, target) === 0) return layout;
  }
  return undefined;
}

/** This function puts an item at a random place between the walls, in a random state that fits them. */
function scatter(s: Search, layout: Layout, i: number, height: number): void {
  const stances = s.m.bodies[i]!;
  const to = Math.floor(s.rng() * stances.length);
  if (stances[to]!.box.w <= s.m.width && stances[to]!.box.h <= s.m.height) layout.stance[i] = to;
  const { box } = stances[layout.stance[i]!]!;
  layout.v[2 * i] = s.rng() * Math.max(s.m.width - box.w, 0) - box.x;
  layout.v[2 * i + 1] = s.rng() * Math.max(height - box.h, 0) - box.y;
}

/** This function gives a random layout at a height. */
function fresh(s: Search, from: Layout, height: number): Layout {
  const layout = copyOf(from);
  for (const i of s.live) scatter(s, layout, i, height);
  return layout;
}

/** This function changes a layout: it swaps the centers of two items, or it puts one or two items at a random place. */
function changed(s: Search, from: Layout, height: number): Layout {
  const layout = copyOf(from);
  const pick = (): number => s.live[Math.floor(s.rng() * s.live.length)]!;
  if (s.rng() < 0.5) {
    const i = pick();
    const j = pick();
    const { v, stance } = layout;
    const a = s.m.bodies[i]![stance[i]!]!.box;
    const b = s.m.bodies[j]![stance[j]!]!.box;
    const dx = v[2 * j]! + b.x + b.w / 2 - (v[2 * i]! + a.x + a.w / 2);
    const dy = v[2 * j + 1]! + b.y + b.h / 2 - (v[2 * i + 1]! + a.y + a.h / 2);
    v[2 * i]! += dx;
    v[2 * i + 1]! += dy;
    v[2 * j]! -= dx;
    v[2 * j + 1]! -= dy;
    return layout;
  }
  const count = s.rng() < 0.5 ? 1 : 2;
  for (let k = 0; k < count; k++) scatter(s, layout, pick(), height);
  return layout;
}

/** The result of a search: the best layout, the count of the starts that gave a layout, and the count of the better layouts. */
interface Found {
  readonly layout: Layout | undefined;
  readonly solved: number;
  readonly kept: number;
}

/** This function searches the least height from a layout with no overlap. Each start solves the nonlinear program. */
function searchHeight(s: Search, from: Layout, starts: number): Found {
  let best: Layout | undefined;
  let height = depthOf(s, from);
  let solved = 0;
  let kept = 0;
  for (let k = 0; k < starts; k++) {
    const base = best ?? from;
    const target = height * (1 - SQUEEZE);
    let start = base;
    if (k > 0) {
      start = k % FRESH_EACH === 0 ? fresh(s, base, target) : changed(s, base, target);
      separate(s, start, target);
    }
    const found = solve(s, start, target, height);
    if (found === undefined) continue;
    solved++;
    const depth = depthOf(s, found);
    if (depth >= height) continue;
    kept++;
    best = found;
    height = depth;
  }
  return { layout: best, solved, kept };
}

/** This function searches a layout with no overlap at the fixed height. `nearest` is the layout with the least energy. */
function searchFit(s: Search, from: Layout, starts: number): Found & { readonly nearest: Layout; readonly done: number } {
  const { height } = s.m;
  let nearest = from;
  let least = Infinity;
  let kept = 0;
  for (let k = 0; k < starts; k++) {
    const start = k === 0 ? copyOf(from) : k % FRESH_EACH === 0 ? fresh(s, nearest, height) : changed(s, nearest, height);
    const e = separate(s, start, height);
    if (e >= least) continue;
    kept++;
    least = e;
    nearest = start;
    if (e === 0) return { layout: start, nearest, solved: 1, kept, done: k + 1 };
  }
  return { layout: undefined, nearest, solved: 0, kept, done: starts };
}

/** This function gives the layout of an output. An item that is not in the output gets a random place. */
function layoutOf(s: Search, input: PackInput, output: PackOutput): Layout {
  const { m } = s;
  const walls = wallsOf(input);
  const layout: Layout = { v: new Float64Array(2 * m.bodies.length + 1), stance: new Int32Array(m.bodies.length) };
  const at = new Map(output.placements.map((p) => [p.id, p]));
  for (const [i, item] of input.items.entries()) {
    const p = at.get(item.id);
    if (p === undefined) {
      scatter(s, layout, i, Number.isFinite(m.height) ? m.height : 0);
      continue;
    }
    if (p.turn === 90) layout.stance[i] = 1;
    layout.v[2 * i] = (p.x - walls.x0) / m.unit;
    layout.v[2 * i + 1] = (p.y - walls.y0) / m.unit;
  }
  return layout;
}

/** The fields of the output that a layout gives. */
type Packed = Pick<PackOutput, "placements" | "overflow" | "size">;

/** This function gives the output of a layout. Each item moves inside the walls exactly, by less than the clearance. */
function outputOf(input: PackInput, s: Search, layout: Layout): Packed {
  const { m } = s;
  const walls = wallsOf(input);
  const live = new Set(s.live);
  const placements: Placement[] = [];
  const overflow: string[] = [];
  const inside = (at: number, low: number, high: number): number => Math.max(Math.min(at, high), low);
  let depth = walls.y0;
  for (const [i, item] of input.items.entries()) {
    if (!live.has(i)) {
      overflow.push(item.id);
      continue;
    }
    const { turn } = m.bodies[i]![layout.stance[i]!]!;
    const box = boundsOf(outlineOf(turn === 90 ? turnItem(item) : item));
    const x = inside(walls.x0 + layout.v[2 * i]! * m.unit, walls.x0 - box.x, walls.x1 - box.x - box.w);
    const y = inside(walls.y0 + layout.v[2 * i + 1]! * m.unit, walls.y0 - box.y, walls.y1 - box.y - box.h);
    depth = Math.max(depth, y + box.y + box.h);
    placements.push(turn === 90 ? { id: item.id, x, y, turn: 90 } : { id: item.id, x, y });
  }
  const inset = 2 * (input.container.inset ?? 0);
  return { placements, overflow, size: { w: walls.x1 - walls.x0 + inset, h: (Number.isFinite(walls.y1) ? walls.y1 : depth) - walls.y0 + inset } };
}

/** This function packs into a container of fixed size. It drops the item with the most overlap until the rest has no overlap. */
function packFixed(input: PackInput, s: Search, from: Layout, base: PackOutput, starts: number): { packed: Packed; solved: number; kept: number; done: number } {
  const { m } = s;
  let live = s.live.filter((i) => m.bodies[i]!.some((t) => t.box.w <= m.width && t.box.h <= m.height));
  let layout = from;
  let kept = 0;
  let done = 0;
  while (live.length > base.placements.length) {
    const now: Search = { ...s, live };
    // The first search takes each start. A search after a drop takes an eighth of them.
    const found = searchFit(now, layout, done === 0 ? starts : Math.ceil(starts / 8));
    done += found.done;
    kept += found.kept;
    if (found.layout !== undefined) return { packed: outputOf(input, now, found.layout), solved: 1, kept, done };
    layout = found.nearest;
    const pain = new Float64Array(m.bodies.length);
    energy(now, layout.stance, layout.v, m.height, 0, new Float64Array(layout.v.length), pain);
    const worst = live.reduce((a, b) => (pain[b]! > pain[a]! ? b : a));
    live = live.filter((i) => i !== worst);
  }
  return { packed: base, solved: 0, kept, done };
}

/**
 * This function packs shapes by a nonlinear program on phi-functions (idea S10 of the survey, catalog row `nest-phi`). It is a standalone
 * function, and nothing default uses it.
 *
 * - The variables are the place of each item and the height. The constraints are the phi-functions of the pairs and the walls.
 * - The first start is the layout of `bbox`. Each next start is a change of the best layout, and one in 4 starts is a random layout.
 * - A start gives a layout only when each phi-function is 0 or more. Thus the layout is not taller than the layout of `bbox`.
 * - In a container of fixed size, the solve looks for a layout of all items. Then it drops the item with the most overlap, one after the other.
 * - A turnable item changes its turn only from start to start, because an output has only turns of 90 degrees.
 * - The function reads `gap` and the inset. It refuses `pairGaps`, a margin, an obstacle and a locked item with a `RangeError`.
 *
 * The same input and options give the same output, byte for byte.
 */
export function packPhi(input: PackInput, options: PhiOptions = {}): PackOutput {
  const starts = options.starts ?? PHI_DEFAULT_STARTS;
  checkInput(input, starts);
  const seed = options.seed ?? 0;
  const base = packWith("bbox", input, {}, seed);
  const m = modelOf(input);
  const out = new Set(base.overflow);
  const free = !Number.isFinite(m.height);
  const live = input.items.flatMap((item, i) => (free && out.has(item.id) ? [] : [i]));
  const s: Search = { m, live, rng: stepRandom(seed, PHI_STAGE), w: lbfgsWork(2 * m.bodies.length + 1) };
  let packed: Packed = base;
  let counts = { solved: 0, kept: 0, done: 0 };
  if (free && live.length > 0) {
    const found = searchHeight(s, layoutOf(s, input, base), starts);
    counts = { solved: found.solved, kept: found.kept, done: starts };
    if (found.layout !== undefined) packed = outputOf(input, s, found.layout);
  } else if (!free && base.overflow.length > 0) {
    const found = packFixed(input, s, layoutOf(s, input, base), base, starts);
    counts = found;
    packed = found.packed;
  }
  const measures = { "pack.overflow": packed.overflow.length, "phi.starts": counts.done, "phi.solved": counts.solved, "phi.kept": counts.kept, "phi.evals": m.evals };
  return { placements: packed.placements, overflow: packed.overflow, size: packed.size, moved: [], trace: [{ id: PHI_STAGE, measures }] };
}
