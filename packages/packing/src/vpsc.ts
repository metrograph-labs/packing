// The full solver of VPSC (Dwyer 2006): the places on one axis with the least sum of the squared movement, under separation
// constraints. `satisfy` of `separation.ts` only joins blocks, so its places keep the constraints and can be far from the least sum.
// This solver also splits a block. The passes of `mechanics.ts` use it.

import type { Constraint } from "./separation.ts";

/** The result of `solveSeparation` */
export interface Separation {
  /** The place of each variable */
  readonly places: Float64Array;
  /** The count of the steps of the solver */
  readonly steps: number;
  /** The value `true` tells that the places have the least sum. The value `false` tells that the solver stopped at its limit of steps. */
  readonly optimal: boolean;
}

/** An error in a place that is smaller than this share of a length is noise */
const NOISE = 1e-9;

/**
 * This function gives the places nearest to the targets that keep each constraint. The measure is the sum of the squared movement.
 * It is the active set method: the start keeps each constraint, and each step keeps them too. Thus a stop at the limit also gives legal places.
 *
 * - The tight constraints join the variables into blocks. Each block moves toward the mean of its targets, until a constraint stops it.
 * - A tight constraint that pulls two parts together splits its block.
 * - A variable with `fixed` 1 keeps its start place.
 *
 * @param start Places that keep each constraint. The caller must examine them.
 */
export function solveSeparation(start: Float64Array, targets: Float64Array, fixed: Uint8Array, constraints: readonly Constraint[], maxSteps: number = 40 * start.length + 100): Separation {
  const count = start.length;
  const places = start.slice();
  const active: Set<number>[] = Array.from({ length: count }, () => new Set<number>());
  const block = new Int32Array(count);
  const goal = new Float64Array(count);
  const move = new Float64Array(count);
  const seen = new Uint8Array(count);
  const size = targets.reduce((most, t, i) => Math.max(most, Math.abs(t), Math.abs(start[i]!)), 1);
  const noise = NOISE * size;

  /** This function walks one block from a variable. It gives the variables in the order of the walk, each with the constraint that led to it. */
  const walk = (from: number): { readonly vars: number[]; readonly via: number[]; readonly parent: number[] } => {
    const vars = [from];
    const via = [-1];
    const parent = [-1];
    seen[from] = 1;
    for (let k = 0; k < vars.length; k++) {
      const v = vars[k]!;
      for (const c of active[v]!) {
        const { left, right } = constraints[c]!;
        const next = left === v ? right : left;
        if (seen[next] === 1) continue;
        seen[next] = 1;
        vars.push(next);
        via.push(c);
        parent.push(k);
      }
    }
    return { vars, via, parent };
  };

  let steps = 0;
  for (; steps < maxSteps; steps++) {
    // The goal of each block, and the constraint with the largest pull. After many steps, the first such constraint: thus the steps do not go round in a circle.
    seen.fill(0);
    let split = -1;
    let pull = noise;
    const careful = steps > 8 * count;
    for (let i = 0; i < count; i++) {
      if (seen[i] === 1) continue;
      let tree = walk(i);
      const anchor = tree.vars.find((v) => fixed[v] === 1);
      // A fixed variable takes each force, so it is the root of its block
      if (anchor !== undefined && anchor !== i) {
        for (const v of tree.vars) seen[v] = 0;
        tree = walk(anchor);
      }
      const { vars, via, parent } = tree;
      let shift = 0;
      if (anchor === undefined) {
        for (const v of vars) shift += targets[v]! - places[v]!;
        shift /= vars.length;
      }
      for (const v of vars) {
        block[v] = i;
        move[v] = shift;
        goal[v] = places[v]! + shift;
      }
      // The sum of the movement of each branch is the force in the constraint that holds the branch
      const force = vars.map((v) => goal[v]! - targets[v]!);
      for (let k = vars.length - 1; k > 0; k--) {
        const c = via[k]!;
        const sum = constraints[c]!.right === vars[k]! ? force[k]! : -force[k]!;
        if (sum < -noise && (careful ? split < 0 || c < split : -sum > pull)) {
          split = c;
          pull = -sum;
        }
        force[parent[k]!] = force[parent[k]!]! + force[k]!;
      }
    }
    // The largest part of the move that keeps each constraint
    let part = 1;
    let stop = -1;
    for (const [c, { left, right, gap }] of constraints.entries()) {
      if (block[left] === block[right]) continue;
      const closing = move[left]! - move[right]!;
      if (closing <= 0) continue;
      const free = Math.max(places[right]! - places[left]! - gap, 0);
      if (free < part * closing) {
        part = free / closing;
        stop = c;
      }
    }
    for (let i = 0; i < count; i++) places[i] = places[i]! + part * move[i]!;
    if (stop >= 0) {
      active[constraints[stop]!.left]!.add(stop);
      active[constraints[stop]!.right]!.add(stop);
      continue;
    }
    if (split < 0) return { places, steps, optimal: true };
    active[constraints[split]!.left]!.delete(split);
    active[constraints[split]!.right]!.delete(split);
  }
  return { places, steps, optimal: false };
}
