// The strategy `circle-threshold` of roadmap item k100 (`docs/PACKER.md`, "Circles by a threshold search", idea S11 of the survey).
// It packs circle items into a circle with the energy solve of `circle-quasi-physical`. Its search accepts some worse layouts (Lai 2022),
// and a hash of each layout lets it skip a layout that it saw before (Zhou 2025). Nothing default uses it.

import { fnv1a32 } from "@mark1russell7/rigor-generators";
import { CLEAR, DEEP_LEVELS, descend, GAIN, kick, MOVE_EVALS, move, movesOf, packCircles, pointIn, QUICK_LEVELS, shrink, SQUEEZE_EQUAL, SQUEEZE_UNEQUAL, START_DENSITY, type Fixed, type Found, type Model, type Moves, type Solve, type Tight } from "./circle-energy.ts";
import type { PackInput, PackOutput } from "./contract.ts";
import type { LbfgsWork } from "./lbfgs.ts";
import { assertSupported, type PackContext, type Strategy, type Supports } from "./strategy.ts";

/** The options of the strategy `circle-threshold` */
export interface CircleThresholdOptions {
  /** The count of the moves after the first layout. The value 0 keeps the first local minimum. The default is 256. */
  iterations: number;
}

/** The largest value of the option `iterations` of `circle-threshold` */
export const CIRCLE_THRESHOLD_MAX_ITERATIONS = 65536;

/** The id of the trace stage of `circle-threshold` */
export const CIRCLE_THRESHOLD_STAGE = "circle-threshold";

/** The threshold at the start of a walk: the share by which the energy of the next layout can be above the current energy. */
const THRESHOLD_START = 0.05;

/** The largest threshold */
const THRESHOLD_MOST = 0.15;

/** The factor of the threshold after a refused or a repeated layout */
const THRESHOLD_UP = 1.05;

/** The factor of the threshold after the walk accepts a layout that is not better */
const THRESHOLD_DOWN = 0.98;

/** The shares of the circles that the kicks of one walk move, one after the other. Then the list starts again. */
const KICK_SCALES: readonly number[] = [0.1, 0.2, 0.4, 0.8];

/** The count of the moves without a lower energy, for each circle, that starts a kick */
const STALE_MOVES = 3;

/** The distance at which two circles touch in the graph of a layout, in units of the largest radius */
const TOUCH = 1e-4;

/** The count of the rounds that give each circle the colors of its neighbors */
const COLOR_ROUNDS = 4;

/**
 * This function gives a hash of a layout: the graph of the contacts, with the radius of each circle and its contact with the wall.
 *
 * - Each circle starts with a color from its radius and its wall contact. Each round mixes the sorted colors of the circles that it touches.
 * - Thus a turn, a mirror image and a swap of two equal circles keep the hash.
 * - Two layouts with one hash are the same layout for the search. An error costs one skipped move, and it does not break a layout.
 */
export function layoutHash(m: Pick<Model, "n" | "r" | "sep">, v: Float64Array, radius: number): string {
  const { n, r, sep } = m;
  const near: number[][] = Array.from({ length: n }, () => []);
  let colors = Array.from({ length: n }, (_, i) => {
    const x = v[2 * i]!;
    const y = v[2 * i + 1]!;
    for (let j = i + 1; j < n; j++) {
      const reach = sep[i * n + j]! + TOUCH;
      const dx = x - v[2 * j]!;
      const dy = y - v[2 * j + 1]!;
      if (dx * dx + dy * dy >= reach * reach) continue;
      near[i]!.push(j);
      near[j]!.push(i);
    }
    return fnv1a32(`${r[i]!}|${Math.sqrt(x * x + y * y) + r[i]! + TOUCH > radius ? "wall" : "in"}`);
  });
  const inOrder = (list: number[]): string => list.sort((a, b) => a - b).join();
  for (let round = 0; round < COLOR_ROUNDS; round++) colors = colors.map((color, i) => fnv1a32(`${color}|${inOrder(near[i]!.map((j) => colors[j]!))}`));
  const text = inOrder(colors);
  return `${fnv1a32(text)}:${fnv1a32(`|${text}`)}`;
}

/** A walk over the local minima at one target radius. */
interface Walk {
  current: Float64Array;
  energy: number;
  /** The layout with the lowest energy of the walk. */
  low: Float64Array;
  lowEnergy: number;
  threshold: number;
  /** The count of the moves since the last lower energy. */
  stale: number;
  /** The count of the kicks of the walk. */
  kicks: number;
  /** The hashes of the layouts of the walk. */
  seen: Set<string>;
}

/** The counts of a run. */
interface Counts {
  kept: number;
  repeats: number;
}

/** This function starts a walk at a local minimum. */
function walkOf(m: Model, v: Float64Array, energy: number, radius: number): Walk {
  return { current: v, energy, low: v, lowEnergy: energy, threshold: THRESHOLD_START, stale: 0, kicks: 0, seen: new Set([layoutHash(m, v, radius)]) };
}

/**
 * This function does one move of a walk: a move of `circle-quasi-physical`, a solve and the rule of the threshold.
 * The value `true` tells that the walk has a new lowest energy.
 */
function step(s: Moves, walk: Walk, solve: Solve, w: LbfgsWork, counts: Counts): boolean {
  const { m } = s;
  const tried = walk.current.slice();
  move(s, tried, solve.radius);
  const energy = descend(m, tried, solve, w);
  const hash = layoutHash(m, tried, solve.radius);
  const repeat = walk.seen.has(hash);
  if (repeat) counts.repeats++;
  walk.seen.add(hash);
  const lower = !repeat && energy < walk.lowEnergy;
  if (!repeat && energy < walk.energy * (1 + walk.threshold)) {
    counts.kept++;
    if (energy >= walk.energy) walk.threshold *= THRESHOLD_DOWN;
    walk.current = tried;
    walk.energy = energy;
  } else walk.threshold = Math.min(THRESHOLD_MOST, walk.threshold * THRESHOLD_UP);
  if (lower) {
    walk.low = tried;
    walk.lowEnergy = energy;
    walk.stale = 0;
  } else if (++walk.stale >= Math.max(16, STALE_MOVES * m.n)) {
    // A kick changes a copy, because `low` can be the same array
    walk.current = walk.current.slice();
    kick(s, walk.current, solve.radius, KICK_SCALES[walk.kicks++ % KICK_SCALES.length]!);
    walk.energy = descend(m, walk.current, solve, w);
    walk.threshold = THRESHOLD_START;
    walk.stale = 0;
  }
  return lower;
}

/** This function puts each circle at a random place in a container of a radius. */
function scatter(m: Model, radius: number, rng: () => number): Float64Array {
  const v = new Float64Array(m.dim);
  for (let i = 0; i < m.n; i++) {
    const [x, y] = pointIn(rng, Math.max(radius - m.r[i]!, 0));
    v[2 * i] = x;
    v[2 * i + 1] = y;
  }
  return v;
}

/**
 * This function searches the smallest radius of a container of free size. Each walk has a target radius below the best radius.
 * A new lowest energy of the walk gets a radius solve. A smaller radius starts a new walk, with a lower target and an empty memory.
 */
function searchFree(m: Model, iterations: number, rng: () => number, w: LbfgsWork): Found {
  if (m.n === 1) return { tight: { v: new Float64Array([0, 0, m.r[0]!]), radius: m.r[0]! }, kept: 0, moves: 0, repeats: 0 };
  const first = Math.sqrt(m.r.reduce((sum, r) => sum + r * r, 0) / START_DENSITY);
  let best = shrink(m, scatter(m, first, rng), first, QUICK_LEVELS, w);
  const squeeze = m.equal ? SQUEEZE_EQUAL : SQUEEZE_UNEQUAL;
  const solve: Solve = { radius: 0, mu: 0, maxEvals: MOVE_EVALS };
  /** This function starts the walk below the best radius. A target with no overlap gives a new best radius, and one more turn. */
  const aim = (): Walk => {
    for (;;) {
      solve.radius = best.radius * (1 - squeeze);
      const v = best.v.slice();
      const energy = descend(m, v, solve, w);
      const tight: Tight | undefined = energy > CLEAR ? undefined : shrink(m, v, solve.radius, QUICK_LEVELS, w);
      if (tight === undefined || tight.radius >= best.radius) return walkOf(m, v, energy, solve.radius);
      best = tight;
    }
  };
  const s = movesOf(m, rng);
  const counts: Counts = { kept: 0, repeats: 0 };
  let walk = aim();
  for (let k = 0; k < iterations; k++) {
    if (!step(s, walk, solve, w, counts)) continue;
    const tight = shrink(m, walk.low, solve.radius, QUICK_LEVELS, w);
    if (tight.radius >= best.radius * (1 - GAIN)) continue;
    best = tight;
    walk = aim();
  }
  const last = shrink(m, best.v, best.radius, DEEP_LEVELS, w);
  return { tight: last.radius < best.radius ? last : best, moves: iterations, ...counts };
}

/** This function lowers the energy at a fixed radius with one walk. It stops at the first layout with no overlap. */
function searchFixed(m: Model, radius: number, iterations: number, rng: () => number, w: LbfgsWork): Fixed {
  const solve: Solve = { radius, mu: 0, maxEvals: MOVE_EVALS };
  const v = scatter(m, radius, rng);
  const walk = walkOf(m, v, descend(m, v, solve, w), radius);
  const s = movesOf(m, rng);
  const counts: Counts = { kept: 0, repeats: 0 };
  let moves = 0;
  for (; moves < iterations && walk.lowEnergy > CLEAR; moves++) step(s, walk, solve, w, counts);
  return { v: walk.low, energy: walk.lowEnergy, moves, ...counts };
}

/**
 * The strategy `circle-threshold`: circles in a circle by a threshold search over local minima (catalog rows `circle-threshold` and
 * `circle-solution-hashing`, roadmap item k100). `docs/PACKER.md` tells the method, its sources and its limits.
 *
 * - It supports the inputs of `circle-quasi-physical`, and it has the same energy, solve and moves. Only the search differs.
 * - The walk accepts a layout whose energy is above the current energy by less than a threshold. The threshold changes with each move.
 * - A hash of the contact graph finds a layout that the walk saw before. The walk does not accept it again.
 * - After many moves with no lower energy, a kick moves a share of the circles. The share grows from one kick to the next.
 * - The strategy reads the random numbers of the context, and no clock. Thus the same input and seed give the same bytes.
 * - The limit `budget.steps` of the context caps the moves. The strategy does not read the limit `budget.ms`.
 */
export const circleThreshold: Strategy<CircleThresholdOptions> = {
  id: "circle-threshold",
  family: "circles",
  catalog: ["circle-threshold", "circle-solution-hashing"],
  supports: {
    containerSize: ["fixed", "freeAspect", "freeArea"],
    containerShape: ["circle"],
    obstacleMove: [],
    itemShape: ["circle"],
    rotation: ["none", "quarter"],
    order: ["free", "soft"],
    groups: ["none"],
    mode: ["offline"],
  } satisfies Supports,
  defaults: { iterations: 256 },
  deterministic: true,
  pack(input: PackInput, options: CircleThresholdOptions, context: PackContext): PackOutput {
    assertSupported(circleThreshold.supports, input);
    const { iterations } = { ...circleThreshold.defaults, ...options };
    if (!Number.isInteger(iterations) || iterations < 0 || iterations > CIRCLE_THRESHOLD_MAX_ITERATIONS)
      throw new RangeError(`The option iterations of circle-threshold is a whole number from 0 to ${CIRCLE_THRESHOLD_MAX_ITERATIONS}, not ${String(iterations)}.`);
    return packCircles({ id: CIRCLE_THRESHOLD_STAGE, free: searchFree, fixed: searchFixed }, input, Math.min(iterations, context.budget?.steps ?? Infinity), context);
  },
};
