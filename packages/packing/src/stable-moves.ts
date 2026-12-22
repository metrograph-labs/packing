// The local moves of roadmap item k29 (docs/PACKER.md, "The local moves"): a search over the orders of a changed input for the best mix of the area and the movement.
// The idea comes from the stable treemaps by local moves of Sondag 2018. The function takes any packer that reads the rank. No default uses it.

import { randomInt } from "@mark1russell7/layout-contract";
import type { PackInput, PackOutput } from "./contract.ts";
import { byRank } from "./frame.ts";
import { measureChange } from "./measures.ts";
import { mulberry32 } from "./strategy.ts";

/** The id of the stage in the trace of `stableMoves`. */
export const STABLE_MOVES_STAGE = "stable-moves";

/** The options of `stableMoves`. */
export interface StableMovesOptions {
  /** The cost of a mean move of one container width, against an area of the fresh pack. The default is `1`. With `0`, only the area counts. */
  readonly weight?: number;
  /** The count of the moves that the search tries. Each move costs one pack. The default is `200`. */
  readonly steps?: number;
  /** The seed of the moves. The default is `1`. */
  readonly seed?: number;
}

/** The result of `stableMoves`. */
export interface StableMovesResult {
  /** The best layout of the search. */
  readonly output: PackOutput;
  /** The score of `output`: its area over the area of the fresh pack, plus `weight` times `pack.stability.mean`. */
  readonly score: number;
  /** The score of the fresh pack in the order of the changed input. */
  readonly freshScore: number;
  /** The score of the pack in the reading order of the old layout. */
  readonly oldScore: number;
}

/**
 * This function packs a changed input again, and trades the area against the movement of the boxes. The argument `pack` is a packer that keeps the order of the ranks,
 * for example `maxrects` with `sortOrder: "input"`.
 *
 * 1. The first start is the order of the changed input. The second start is the order of the old layout: from the top, then from the left. A new box stays after the box before it in the list.
 * 2. The search takes the start with the lower score.
 * 3. Each step takes one box out of the order, puts it at another position, and packs. It keeps the new order when the score is not higher.
 *
 * A layout with fewer boxes in the overflow always wins against a layout with more. Then the lower score wins. Thus the result is not worse than the better start.
 * The same seed gives the same layout.
 *
 * @throws RangeError for a weight, a count of steps or a seed that is out of range.
 */
export function stableMoves(baseInput: PackInput, baseOutput: PackOutput, changeInput: PackInput, pack: (input: PackInput) => PackOutput, options: StableMovesOptions = {}): StableMovesResult {
  const { weight = 1, steps = 200, seed = 1 } = options;
  if (!(weight >= 0) || !Number.isFinite(weight)) throw new RangeError(`stableMoves: the weight ${weight} is not 0 or more and finite`);
  if (!Number.isInteger(steps) || steps < 0) throw new RangeError(`stableMoves: the count of steps ${steps} is not a whole number of 0 or more`);
  const fresh = byRank(changeInput.items).map((item) => item.id);
  const run = (order: readonly string[]): PackOutput => {
    const rank = new Map(order.map((id, i) => [id, i] as const));
    return pack({ ...changeInput, items: changeInput.items.map((item) => ({ ...item, rank: rank.get(item.id)! })) });
  };
  const first = run(fresh);
  const area = first.size.w * first.size.h || 1;
  const scoreOf = (output: PackOutput): number =>
    (output.size.w * output.size.h) / area + (weight === 0 ? 0 : weight * measureChange(baseInput, baseOutput, changeInput, output)["pack.stability.mean"]);
  /** This test tells if a layout is at least as good as another one: the overflow first, then the score. */
  const atLeast = (a: PackOutput, aScore: number, b: PackOutput, bScore: number): boolean =>
    a.overflow.length < b.overflow.length || (a.overflow.length === b.overflow.length && aScore <= bScore);

  const old = oldOrder(baseOutput, fresh);
  const second = run(old);
  const freshScore = scoreOf(first);
  const oldScore = scoreOf(second);
  const useOld = atLeast(second, oldScore, first, freshScore);
  let order: readonly string[] = useOld ? old : fresh;
  let output = useOld ? second : first;
  let score = useOld ? oldScore : freshScore;
  let kept = 0;
  const random = mulberry32(seed);
  const tries = order.length < 2 ? 0 : steps;
  for (let step = 0; step < tries; step++) {
    const from = randomInt(random, 0, order.length - 1);
    const next = order.slice();
    const [id] = next.splice(from, 1);
    next.splice(randomInt(random, 0, order.length - 1), 0, id!);
    const trial = run(next);
    const trialScore = scoreOf(trial);
    if (!atLeast(trial, trialScore, output, score)) continue;
    order = next;
    output = trial;
    score = trialScore;
    kept += 1;
  }
  const stage = { id: STABLE_MOVES_STAGE, measures: { "pack.search.steps": tries, "pack.search.kept": kept, "pack.search.score": score } };
  return { output: { ...output, trace: [...(output.trace ?? []), stage] }, score, freshScore, oldScore };
}

/** This function gives the order of the old layout, from the top and then from the left. A box with no old place stays after the box before it in the fresh order. */
function oldOrder(baseOutput: PackOutput, fresh: readonly string[]): string[] {
  const ids = new Set(fresh);
  const seen = new Set<string>();
  const order: string[] = [];
  for (const p of baseOutput.placements.toSorted((a, b) => a.y - b.y || a.x - b.x)) {
    if (!ids.has(p.id) || seen.has(p.id)) continue;
    seen.add(p.id);
    order.push(p.id);
  }
  for (const [i, id] of fresh.entries()) if (!seen.has(id)) order.splice(i === 0 ? 0 : order.indexOf(fresh[i - 1]!) + 1, 0, id);
  return order;
}
