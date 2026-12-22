// The physical passes on a finished layout (`docs/PACKER.md`, "The physical passes"): one mechanism for each pass. A combinator makes a
// hybrid from a packer and a pass, so no hybrid has a name of its own. `force.ts` mixes three of the mechanisms in one strategy.

import { mean } from "@mark1russell7/rigor-statistics";
import type { PackFallbackReason, PackInput, PackOutput } from "./contract.ts";
import { ownLayout } from "./fallback.ts";
import { clamp, clearance, FORCE_MAX_BOXES, FORCE_MAX_FIXED, framed, hardSum, overlapCount, prismRound, targetGap } from "./force.ts";
import { TOUCH, type Boxes, type Constraint } from "./separation.ts";
import { solveSeparation } from "./vpsc.ts";

/**
 * The mechanisms of the physical passes.
 *
 * - `spring`: a spring joins each two near boxes, and each two boxes with a link. Its rest length is the target gap.
 * - `repulsion`: each box pushes each other box, and each wall pushes each box. The push gets less with the distance.
 * - `stress`: the boxes keep their distances, but a near pair wants the target gap, and a linked pair wants to be near.
 * - `prism`: the boxes grow by the target gap, then PRISM removes the overlaps.
 * - `vpsc`: each box moves the least squared distance that gives the pairs the target gap. In a full row, a pair gets less.
 * - `force-scan`: the boxes grow by the target gap, then a scan along each axis moves the boxes behind each overlap.
 */
export const MECHANICS = ["spring", "repulsion", "stress", "prism", "vpsc", "force-scan"] as const;

/** The id of one mechanism. It is also the id of the trace stage of its pass. */
export type Mechanic = (typeof MECHANICS)[number];

/** The count of the steps of `spring` and `repulsion` */
const STEPS = 60;

/** The count of the sweeps of `stress` */
const STRESS_SWEEPS = 30;

/** The largest count of the rounds of `prism` */
const PRISM_ROUNDS = 20;

/** The largest count of the constraints on one axis */
const MAX_CONSTRAINTS = 200_000;

/** A link between two boxes: their indices in `Boxes` and the weight */
interface Tie {
  readonly a: number;
  readonly b: number;
  readonly weight: number;
}

/** This function gives the links of an input as pairs of boxes. A link of an item that has no box is not in the list. */
function tiesOf(input: PackInput, b: Boxes): Tie[] {
  return (input.links ?? []).flatMap((link): Tie[] => {
    const from = b.index.get(input.items[link.a]?.id ?? "");
    const to = b.index.get(input.items[link.b]?.id ?? "");
    return from === undefined || to === undefined || from === to ? [] : [{ a: from, b: to, weight: link.weight ?? 1 }];
  });
}

/** This function gives the center of a box on an axis. */
const center = (b: Boxes, axis: 0 | 1, i: number): number => b.pos[axis][i]! + b.size[axis][i]! / 2;

/** This function gives the direction from the center of one box to the center of another box, with the distance of the centers. */
function between(b: Boxes, i: number, j: number): readonly [number, number, number] {
  const x = center(b, 0, j) - center(b, 0, i);
  const y = center(b, 1, j) - center(b, 1, i);
  const d = Math.hypot(x, y);
  return d <= TOUCH ? [1, 0, 0] : [x / d, y / d, d];
}

/** This function gives the distance of two centers at which the boxes have a clearance on their present line. */
function reachOf(b: Boxes, i: number, j: number, gap: number): number {
  const [ux, uy] = between(b, i, j);
  const along = (axis: 0 | 1, u: number): number => (Math.abs(u) <= TOUCH ? Infinity : ((b.size[axis][i]! + b.size[axis][j]!) / 2 + gap) / Math.abs(u));
  return Math.min(along(0, ux), along(1, uy));
}

/** This function moves each box by its force. The step of a box is at most `reach`. */
function step(b: Boxes, forces: readonly [Float64Array, Float64Array], reach: number): void {
  for (let i = 0; i < b.n; i++) {
    const length = Math.hypot(forces[0][i]!, forces[1][i]!);
    const scale = length > reach ? reach / length : 1;
    for (const axis of [0, 1] as const) b.pos[axis][i] = b.pos[axis][i]! + forces[axis][i]! * scale;
  }
  clamp(b);
}

/** This function adds a push between two boxes to the forces. A fixed box does not move, so its partner gets the full push. */
function pushPair(b: Boxes, forces: readonly [Float64Array, Float64Array], i: number, j: number, push: number): void {
  const [ux, uy] = between(b, i, j);
  const both = i < b.n && j < b.n;
  for (const [axis, u] of [[0, ux], [1, uy]] as const) {
    if (i < b.n) forces[axis][i] = forces[axis][i]! - (both ? push / 2 : push) * u;
    if (j < b.n) forces[axis][j] = forces[axis][j]! + (both ? push / 2 : push) * u;
  }
}

/** This function adds a push of the walls to the forces. The function `push` gives the force for a distance to a wall. */
function pushWalls(b: Boxes, forces: readonly [Float64Array, Float64Array], push: (distance: number) => number): void {
  for (const axis of [0, 1] as const) {
    for (let i = 0; i < b.n; i++) {
      const near = b.pos[axis][i]!;
      forces[axis][i] = forces[axis][i]! + push(near) - push(b.span[axis] - near - b.size[axis][i]!);
    }
  }
}

/** This function does the steps of `spring`. The springs of the near pairs come from the start, so a spring does not break. */
function springs(b: Boxes, gap: number, ties: readonly Tie[]): void {
  const count = b.pos[0].length;
  const pairs: Tie[] = [...ties];
  for (let i = 0; i < b.n; i++) for (let j = i + 1; j < count; j++) if (clearance(b, i, j) < 2 * gap) pairs.push({ a: i, b: j, weight: 1 });
  const degree = new Float64Array(count);
  for (const { a, b: to, weight } of pairs) for (const v of [a, to]) degree[v] = degree[v]! + weight;
  for (let k = 0; k < STEPS; k++) {
    const forces = [new Float64Array(b.n), new Float64Array(b.n)] as const;
    // The most springs of the two ends bound the stiffness, so the steps do not swing.
    for (const { a, b: to, weight } of pairs) pushPair(b, forces, a, to, ((gap - clearance(b, a, to)) * weight * 2) / Math.max(degree[a]!, degree[to]!, 1));
    pushWalls(b, forces, (distance) => Math.max(gap / 2 - distance, 0) / 2);
    step(b, forces, gap * (1 - k / STEPS));
  }
}

/** This function does the steps of `repulsion`. The push is the square of the target gap over the clearance, as in Fruchterman 1991. */
function repulsions(b: Boxes, gap: number): void {
  const count = b.pos[0].length;
  const push = (distance: number): number => (gap * gap) / Math.max(distance, gap / 8) / 8;
  for (let k = 0; k < STEPS; k++) {
    const forces = [new Float64Array(b.n), new Float64Array(b.n)] as const;
    for (let i = 0; i < b.n; i++) for (let j = i + 1; j < count; j++) pushPair(b, forces, i, j, push(clearance(b, i, j)));
    pushWalls(b, forces, (distance) => push(2 * distance) / 2);
    step(b, forces, (gap / 2) * (1 - k / STEPS));
  }
}

/** This function does the sweeps of `stress`: the majorization of Gansner 2004, one box after the other. A wanted distance `d` has the weight `1 / d²`. */
function stress(b: Boxes, gap: number, ties: readonly Tie[]): void {
  const count = b.pos[0].length;
  const wanted = new Float64Array(b.n * count);
  const weights = new Float64Array(b.n * count).fill(1);
  for (let i = 0; i < b.n; i++) for (let j = 0; j < count; j++) if (i !== j) wanted[i * count + j] = Math.max(between(b, i, j)[2], reachOf(b, i, j, gap));
  for (const { a, b: to, weight } of ties) {
    const near = reachOf(b, a, to, gap);
    for (const [i, j] of [[a, to], [to, a]] as const) {
      if (i >= b.n) continue;
      wanted[i * count + j] = near;
      weights[i * count + j] = 1 + weight;
    }
  }
  for (let sweep = 0; sweep < STRESS_SWEEPS; sweep++) {
    for (let i = 0; i < b.n; i++) {
      let [x, y, sum] = [0, 0, 0];
      for (let j = 0; j < count; j++) {
        const d = wanted[i * count + j]!;
        if (i === j || !(d > TOUCH)) continue;
        const [ux, uy] = between(b, i, j);
        const w = weights[i * count + j]! / (d * d);
        x += w * (center(b, 0, j) - d * ux);
        y += w * (center(b, 1, j) - d * uy);
        sum += w;
      }
      if (sum === 0) continue;
      b.pos[0][i] = x / sum - b.size[0][i]! / 2;
      b.pos[1][i] = y / sum - b.size[1][i]! / 2;
    }
    clamp(b);
  }
}

/** This function grows each moving box by half of a gap on each side. With a negative gap, the boxes go back to their sizes. */
function grow(b: Boxes, gap: number): void {
  for (const axis of [0, 1] as const) {
    for (let i = 0; i < b.n; i++) {
      b.pos[axis][i] = b.pos[axis][i]! - gap / 2;
      b.size[axis][i] = b.size[axis][i]! + gap;
    }
  }
}

/** This function gives the move on one axis that ends the overlap of two boxes along the line of their centers. Boxes with no overlap give 0. */
function pushOf(b: Boxes, axis: 0 | 1, i: number, j: number): number {
  if (b.overlap(0, i, j) <= TOUCH || b.overlap(1, i, j) <= TOUCH) return 0;
  const d = between(b, i, j)[2];
  if (d === 0) return axis === 0 ? b.size[0][i]! : 0;
  return Math.max(reachOf(b, i, j, 0) / d - 1, 0) * Math.abs(center(b, axis, j) - center(b, axis, i));
}

/**
 * This function does the scans of `force-scan` (Misue 1995): along each axis, the boxes behind a box move. The distance is the largest push of the
 * boxes at its place. The scan only makes the layout larger, so the centers then shrink to the frame.
 */
function forceScan(b: Boxes): void {
  for (const axis of [0, 1] as const) {
    const order = [...Array(b.n).keys()].sort((i, j) => center(b, axis, i) - center(b, axis, j) || i - j);
    for (let from = 0; from < order.length; ) {
      const at = center(b, axis, order[from]!);
      let to = from + 1;
      while (to < order.length && center(b, axis, order[to]!) - at <= TOUCH) to++;
      let push = 0;
      for (const i of order.slice(from, to)) for (const j of order.slice(to)) push = Math.max(push, pushOf(b, axis, i, j));
      for (const j of order.slice(to)) b.pos[axis][j] = b.pos[axis][j]! + push;
      from = to;
    }
    if (order.length === 0) continue;
    const near = Math.min(...order.map((i) => b.pos[axis][i]!));
    const far = Math.max(...order.map((i) => b.pos[axis][i]! + b.size[axis][i]!));
    if (near >= -TOUCH && far <= b.span[axis] + TOUCH) continue;
    // Each box keeps its share of the free length before it
    for (const i of order) {
      const free = far - near - b.size[axis][i]!;
      const share = free <= 0 ? 0 : (b.pos[axis][i]! - near) / free;
      b.pos[axis][i] = share * Math.max(b.span[axis] - b.size[axis][i]!, 0);
    }
  }
}

/** The result of `separateExact`: the steps of the solver, and the least gap of a pair or a wall */
interface Exact {
  readonly steps: number;
  readonly gap: number;
}

/**
 * This function moves the boxes of a clean layout on one axis to the places nearest to the targets. Each two boxes that overlap on the
 * other axis keep their order.
 *
 * A pair gets the wanted gap, or less when its row is too full. Then the slack of the longest path through the pair goes in equal parts to the
 * gaps of the longest chain through the pair. Thus the sum of the gaps of a chain is at most its slack, and the gaps always fit.
 * The function gives `undefined` for a layout with too many constraints, and for a layout that is not clean.
 */
export function separateExact(b: Boxes, axis: 0 | 1, targets: Float64Array, wanted = 0): Exact | undefined {
  const count = b.pos[axis].length;
  const [p, s] = [b.pos[axis], b.size[axis]];
  const [near, far] = [count, count + 1];
  let constraints: Constraint[] = [];
  for (let i = 0; i < b.n; i++) {
    constraints.push({ left: near, right: i, gap: 0 }, { left: i, right: far, gap: s[i]! });
    for (let j = i + 1; j < count; j++) {
      if (b.overlap(axis === 0 ? 1 : 0, i, j) <= TOUCH) continue;
      const first = p[i]! + s[i]! / 2 <= p[j]! + s[j]! / 2;
      constraints.push(first ? { left: i, right: j, gap: s[i]! } : { left: j, right: i, gap: s[j]! });
    }
    if (constraints.length > MAX_CONSTRAINTS) {
      b.capped = true;
      return undefined;
    }
  }
  const goal = new Float64Array(count + 2);
  const fixed = new Uint8Array(count + 2);
  for (let i = 0; i < count; i++) {
    goal[i] = i < b.n ? targets[i]! : p[i]!;
    fixed[i] = i < b.n ? 0 : 1;
  }
  goal[far] = b.span[axis];
  fixed[near] = fixed[far] = 1;
  const middle = p.map((at, i) => at + s[i]! / 2);
  const order = [near, ...[...middle.keys()].sort((i, j) => middle[i]! - middle[j]! || i - j), far];
  /** This function gives the longest path to each variable from the fixed variables, or `undefined` when a fixed variable stops it. The paths with `back` go from the far wall. */
  const paths = (back: boolean): { readonly at: Float64Array; readonly links: Int32Array } | undefined => {
    const at = goal.map((place, v) => (fixed[v] === 1 ? place : back ? Infinity : 0));
    const links = new Int32Array(count + 2);
    const next: Constraint[][] = Array.from({ length: count + 2 }, () => []);
    for (const c of constraints) next[back ? c.right : c.left]!.push(c);
    for (const v of back ? order.toReversed() : order) {
      for (const c of next[v]!) {
        const to = back ? c.left : c.right;
        const least = back ? at[v]! - c.gap : at[v]! + c.gap;
        const past = back ? at[to]! - least : least - at[to]!;
        if (fixed[to] === 1) {
          if (past > TOUCH) return undefined;
          continue;
        }
        links[to] = Math.max(links[to]!, links[v]! + 1);
        if (past > 0) at[to] = least;
      }
    }
    return { at, links };
  };
  let start = paths(false);
  if (start === undefined) return undefined;
  let gap = wanted;
  if (wanted > 0) {
    const end = paths(true);
    if (end === undefined) return undefined;
    const { at, links } = start;
    constraints = constraints.map((c) => {
      const slack = Math.max(end.at[c.right]! - at[c.left]! - c.gap, 0);
      const wall = c.left === near || c.right === far;
      const part = Math.min(wall ? wanted / 2 : wanted, slack / (links[c.left]! + end.links[c.right]! + 1));
      gap = Math.min(gap, wall ? 2 * part : part);
      return { ...c, gap: c.gap + part };
    });
    start = paths(false);
    if (start === undefined) return undefined;
  }
  const solved = solveSeparation(start.at, goal, fixed, constraints);
  for (let i = 0; i < b.n; i++) p[i] = solved.places[i]!;
  return { steps: solved.steps, gap };
}

/** This function moves a clean layout to targets, first on x, then on y. The two passes keep the order of each pair, so the result is clean too. */
function settleAt(b: Boxes, targets: readonly [Float64Array, Float64Array], gap: number): Exact | undefined {
  const x = separateExact(b, 0, targets[0], gap);
  const y = x === undefined ? undefined : separateExact(b, 1, targets[1], gap);
  return x === undefined || y === undefined ? undefined : { steps: x.steps + y.steps, gap: Math.min(x.gap, y.gap) };
}

/**
 * This function gives a layout one physical pass. The boxes stay in the size of the layout, and the placed set does not change.
 *
 * - The mechanism gives a target for each box. Its targets can overlap.
 * - Then `solveSeparation` moves the boxes on each axis to the places nearest to the targets, and it keeps the order of each pair. Thus the result has no overlap.
 * - The trace stage has the id of the mechanism. `mechanic.gap` is the target gap, and the least gap of the result for `vpsc`. `mechanic.overlaps` gives the overlaps of the targets,
 *   `mechanic.steps` the steps of the solver, `mechanic.shift` the mean distance of the moved boxes, and `move.mechanic` their count.
 * - The function gives the layout of `base` back for a layout with an overlap, and above the limits of `force`. Then `mechanic.fallback` is 1.
 */
export function mechanicOutput(input: PackInput, base: PackOutput, mechanic: Mechanic): PackOutput {
  const measures: Record<string, number> = { "move.mechanic": 0, "mechanic.gap": 0, "mechanic.overlaps": 0, "mechanic.steps": 0, "mechanic.shift": 0, "mechanic.fallback": 0, "mechanic.capped": 0 };
  const keep = (reason?: PackFallbackReason): PackOutput => {
    const facts = { ...measures, "mechanic.fallback": reason === undefined ? 0 : 1, "mechanic.capped": reason === "cap" ? 1 : 0 };
    return { ...base, trace: [...(base.trace ?? []), { id: mechanic, measures: facts }] };
  };
  if (base.placements.length === 0) return keep();
  const boxes = framed(input, base);
  if (boxes.n > FORCE_MAX_BOXES || boxes.pos[0].length - boxes.n > FORCE_MAX_FIXED) return keep("cap");
  if (boxes.n === 0) return keep();
  if (!boxes.clean()) return keep("start");
  const from = [boxes.pos[0].slice(0, boxes.n), boxes.pos[1].slice(0, boxes.n)] as const;
  const gap = targetGap(boxes);
  measures["mechanic.gap"] = gap;
  if (gap <= TOUCH) return keep();
  // The pass `vpsc` has the start as its target, and the solver gives it the gap. Each other pass gives its own targets.
  const plan = framed(input, base);
  if (mechanic !== "vpsc") {
    const ties = tiesOf(input, plan);
    if (mechanic === "spring") springs(plan, gap, ties);
    else if (mechanic === "repulsion") repulsions(plan, gap);
    else if (mechanic === "stress") stress(plan, gap, ties);
    else {
      grow(plan, gap);
      if (mechanic === "force-scan") forceScan(plan);
      else for (let r = 0; r < PRISM_ROUNDS && prismRound(plan, 0) > 0; r++);
      grow(plan, -gap);
    }
    measures["mechanic.overlaps"] = overlapCount(plan);
  }
  const done = settleAt(boxes, plan.pos, mechanic === "vpsc" ? gap : 0);
  if (done === undefined) return keep(boxes.capped ? "cap" : "no-layout");
  measures["mechanic.steps"] = done.steps;
  if (mechanic === "vpsc") measures["mechanic.gap"] = done.gap;
  if (!boxes.clean()) return keep("no-layout");
  const shifts = [...from[0].keys()].map((i) => Math.hypot(boxes.pos[0][i]! - from[0][i]!, boxes.pos[1][i]! - from[1][i]!)).filter((d) => d > TOUCH);
  measures["move.mechanic"] = shifts.length;
  measures["mechanic.shift"] = shifts.length === 0 ? 0 : mean(shifts);
  const byId = new Map(boxes.output().map((p) => [p.id, p]));
  const output: PackOutput = { ...ownLayout(base), placements: base.placements.map((p) => byId.get(p.id) ?? p), trace: [...(base.trace ?? []), { id: mechanic, measures }] };
  if (hardSum(input, output) > hardSum(input, base)) return keep("hard-breaks");
  return output;
}
