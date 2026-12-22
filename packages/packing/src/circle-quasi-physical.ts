// The strategy `circle-quasi-physical` of roadmap item k94 (`docs/PACKER.md`, "Circles in a circle by the overlap energy", idea S5 of the
// survey). It packs circle items into a circle: a local solve lowers the elastic energy of the overlaps, and quasi-human moves leave
// each local minimum (Wang 2002, Huang 2011b, Huang 1999). Nothing default uses it.

import { circlesOutside as contractCirclesOutside } from "@mark1russell7/layout-contract";
import { circleBoxes } from "./check.ts";
import { CLEAR, DEEP_LEVELS, descend, GAIN, kick, MOVE_EVALS, move, movesOf, packCircles, PATIENCE, pointIn, QUICK_LEVELS, shrink, SQUEEZE_EQUAL, SQUEEZE_UNEQUAL, START_DENSITY, type Fixed, type Found, type Model, type Solve } from "./circle-energy.ts";
import { DEFAULT_TOLERANCE, type PackInput, type PackOutput } from "./contract.ts";
import type { LbfgsWork } from "./lbfgs.ts";
import { assertSupported, type PackContext, type Strategy, type Supports } from "./strategy.ts";

/** The options of the strategy `circle-quasi-physical` */
export interface CircleQuasiPhysicalOptions {
  /** The count of the moves after the first layout. The value 0 keeps the first local minimum. The default is 256. */
  iterations: number;
}

/** The largest value of the option `iterations` */
export const CIRCLE_QUASI_PHYSICAL_MAX_ITERATIONS = 65536;

/** The id of the trace stage of `circle-quasi-physical` */
export const CIRCLE_QUASI_PHYSICAL_STAGE = "circle-quasi-physical";

/**
 * This function searches the smallest radius of a container of free size. Each move works at a target radius below the best radius.
 * A move that lowers the energy stays, and a radius solve then measures the exact radius of the layout. The search keeps the best one.
 */
function searchFree(m: Model, iterations: number, rng: () => number, w: LbfgsWork): Found {
  const start = new Float64Array(m.dim);
  if (m.n === 1) {
    start[2] = m.r[0]!;
    return { tight: { v: start, radius: m.r[0]! }, kept: 0, moves: 0 };
  }
  let area = 0;
  for (let i = 0; i < m.n; i++) area += m.r[i]! * m.r[i]!;
  const first = Math.sqrt(area / START_DENSITY);
  for (let i = 0; i < m.n; i++) {
    const [x, y] = pointIn(rng, Math.max(first - m.r[i]!, 0));
    start[2 * i] = x;
    start[2 * i + 1] = y;
  }
  let best = shrink(m, start, first, QUICK_LEVELS, w);
  const s = movesOf(m, rng);
  const patience = Math.max(32, PATIENCE * m.n);
  let kept = 0;
  let stale = 0;
  const squeeze = m.equal ? SQUEEZE_EQUAL : SQUEEZE_UNEQUAL;
  let target = 0;
  let current = best.v;
  let eCurrent = 0;
  /** This function solves the best layout at a target below its radius. A target with no overlap gives a new best radius, and one more turn. */
  const aim = (): void => {
    for (;;) {
      target = best.radius * (1 - squeeze);
      current = best.v.slice();
      eCurrent = descend(m, current, { radius: target, mu: 0, maxEvals: MOVE_EVALS }, w);
      if (eCurrent > CLEAR) return;
      const tight = shrink(m, current, target, QUICK_LEVELS, w);
      if (tight.radius >= best.radius) return;
      best = tight;
    }
  };
  aim();
  for (let k = 0; k < iterations; k++) {
    const tried = current.slice();
    move(s, tried, target);
    const e = descend(m, tried, { radius: target, mu: 0, maxEvals: MOVE_EVALS }, w);
    if (e < eCurrent) {
      kept++;
      current = tried;
      eCurrent = e;
      const tight = shrink(m, tried, target, QUICK_LEVELS, w);
      if (tight.radius < best.radius * (1 - GAIN)) {
        best = tight;
        stale = 0;
        aim();
        continue;
      }
    }
    if (++stale >= patience) {
      stale = 0;
      kick(s, current, target);
      eCurrent = descend(m, current, { radius: target, mu: 0, maxEvals: MOVE_EVALS }, w);
    }
  }
  const last = shrink(m, best.v, best.radius, DEEP_LEVELS, w);
  if (last.radius < best.radius) best = last;
  return { tight: best, kept, moves: iterations };
}

/** This function lowers the energy at a fixed radius with moves. It stops at the first layout with no overlap. */
function searchFixed(m: Model, radius: number, iterations: number, rng: () => number, w: LbfgsWork): Fixed {
  const v = new Float64Array(m.dim);
  for (let i = 0; i < m.n; i++) {
    const [x, y] = pointIn(rng, Math.max(radius - m.r[i]!, 0));
    v[2 * i] = x;
    v[2 * i + 1] = y;
  }
  const solve: Solve = { radius, mu: 0, maxEvals: MOVE_EVALS };
  let current = v;
  let eCurrent = descend(m, current, solve, w);
  let best = current.slice();
  let eBest = eCurrent;
  const s = movesOf(m, rng);
  const patience = Math.max(32, PATIENCE * m.n);
  let kept = 0;
  let stale = 0;
  let k = 0;
  for (; k < iterations && eBest > CLEAR; k++) {
    const tried = current.slice();
    move(s, tried, radius);
    const e = descend(m, tried, solve, w);
    if (e < eCurrent) {
      kept++;
      current = tried;
      eCurrent = e;
      stale = 0;
      if (e < eBest) {
        best = tried.slice();
        eBest = e;
      }
    } else if (++stale >= patience) {
      stale = 0;
      kick(s, current, radius);
      eCurrent = descend(m, current, solve, w);
    }
  }
  return { v: best, energy: eBest, kept, moves: k };
}

/** This function checks the options of `circle-quasi-physical`. It throws a `RangeError` for a bad value. */
function checkOptions(o: CircleQuasiPhysicalOptions): void {
  if (!Number.isInteger(o.iterations) || o.iterations < 0 || o.iterations > CIRCLE_QUASI_PHYSICAL_MAX_ITERATIONS)
    throw new RangeError(`The option iterations of circle-quasi-physical is a whole number from 0 to ${CIRCLE_QUASI_PHYSICAL_MAX_ITERATIONS}, not ${String(o.iterations)}.`);
}

/**
 * The strategy `circle-quasi-physical`: circles in a circle by the overlap energy (catalog rows `circle-quasi-physical`, `circle-quasi-human`
 * and `circle-mbh`, roadmap item k94). `docs/PACKER.md` tells the method, its sources and its limits.
 *
 * - It packs only circle items into a circle container of fixed or free size. Obstacles and locked items throw `UnsupportedCell`.
 * - The energy is the sum of the squares of the overlaps of each pair and of each circle with the wall.
 * - A limited-memory solve lowers the energy. A move leaves a local minimum: it relocates the circle with the most pain, swaps two circles or shakes some circles.
 * - A free container gets the smallest radius of the run. Its center is at the shape corner plus that radius, and `size` is the diameter.
 * - In a fixed container, a run that keeps an overlap puts the circles with the most pain in the overflow.
 * - The strategy reads the random numbers of the context, and no clock. Thus the same input and seed give the same bytes.
 * - The limit `budget.steps` of the context caps the moves. The strategy does not read the limit `budget.ms`.
 */
export const circleQuasiPhysical: Strategy<CircleQuasiPhysicalOptions> = {
  id: "circle-quasi-physical",
  family: "circles",
  catalog: ["circle-quasi-physical", "circle-quasi-human", "circle-mbh"],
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
  pack(input: PackInput, options: CircleQuasiPhysicalOptions, context: PackContext): PackOutput {
    assertSupported(circleQuasiPhysical.supports, input);
    const o = { ...circleQuasiPhysical.defaults, ...options };
    checkOptions(o);
    const iterations = Math.min(o.iterations, context.budget?.steps ?? Infinity);
    return packCircles({ id: CIRCLE_QUASI_PHYSICAL_STAGE, free: searchFree, fixed: searchFixed }, input, iterations, context);
  },
};

/**
 * This function counts the placed circle items that go out of a circle container, by the distance of the centers (roadmap item k94).
 * It gives `circlesOutside` of the contract for an output.
 *
 * - A circle breaks the rule when the reach is more than the container radius plus `tolerance`.
 * - The reach is the sum of the center distance, the radius, the largest side of the margin and the inset.
 * - A free container reads its radius from `size`, and its center is the corner of the shape plus that radius.
 * - An item without a circle shape and a placement of an unknown id do not count.
 * - The function throws a `RangeError` for a container that is not a circle.
 */
export function circlesOutside(input: PackInput, output: Pick<PackOutput, "placements" | "size">, tolerance: number = DEFAULT_TOLERANCE.overlap): number {
  const container = { ...input.container, w: output.size.w, h: output.size.h };
  return contractCirclesOutside({ schema: "layout-input/1", id: "check", container, boxes: circleBoxes(input, output.placements) }, tolerance);
}
