// The obstacles that move at a cost of roadmap item k38 (docs/PACKER.md, "Obstacles that move at a cost"): a search over the places of the movable obstacles around a packer.
// No default uses it. The strategy `push` moves an obstacle too, but it does not read the cost.

import { boundsOf, translate, type Region } from "@mark1russell7/layout-contract";
import { RECORD_EPS, type Obstacle, type PackInput, type PackOutput } from "./contract.ts";
import { boxesOf } from "./measures.ts";
import { packWith } from "./strategy-list.ts";

/** The id of the stage in the trace of `packMovable`. */
export const OBSTACLE_MOVES_STAGE = "obstacle-moves";

/** The options of `packMovable`. */
export interface PackMovableOptions {
  /** The packer of the items around the obstacles. No obstacle of its input has `move`. The default is `maxrects` with the rule `bl`. */
  readonly pack?: (input: PackInput) => PackOutput;
  /** The most packs of the search, a whole number of 1 or more. The default is `200`. */
  readonly maxPacks?: number;
}

/** The result of `packMovable`. */
export interface PackMovableResult {
  /** The layout. `moved` has each obstacle that is not at its start. */
  readonly output: PackOutput;
  /** The length of the layout plus the cost of the moves. */
  readonly score: number;
  /** The score with each obstacle at its start. `score` is not more than it. */
  readonly startScore: number;
  /** The sum of the cost of each move: the `cost` of the obstacle times its distance. */
  readonly moveCost: number;
  /** The count of the packs. */
  readonly packs: number;
}

/** This function gives the reason that `packMovable` refuses an input, or `null` when it accepts the input. The packer of the options can refuse more. */
export function packMovableRefusal(input: PackInput): string | null {
  const { container } = input;
  if (container.shape !== undefined) return "the container has a shape";
  if (container.fixed !== "width" && container.fixed !== "size") return "the container has no fixed width";
  if (!(container.w !== undefined && container.w > 0) || !Number.isFinite(container.w)) return "the container needs a positive finite width";
  if (container.fixed === "size" && !(container.h !== undefined && container.h > 0)) return "the container needs a positive height";
  for (const o of input.obstacles ?? []) if (o.move !== undefined && !(o.move.cost >= 0)) return `obstacle ${o.id} needs a move cost of 0 or more`;
  return null;
}

interface Box {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

/** This function tells if two boxes overlap by more than the tolerance of a record. */
function overlaps(a: Box, b: Box): boolean {
  return a.x + a.w > b.x + RECORD_EPS && b.x + b.w > a.x + RECORD_EPS && a.y + a.h > b.y + RECORD_EPS && b.y + b.h > a.y + RECORD_EPS;
}

/**
 * This function packs an input and moves its movable obstacles when a move pays for itself.
 * It throws a `RangeError` for an input that `packMovableRefusal` refuses, and for a count of packs below 1.
 *
 * The score is a length, and less is better. It is the sum of three parts:
 *
 * 1. The lowest edge of the items and the obstacles.
 * 2. The area of the items with no place, over the width of the container.
 * 3. For each obstacle, its `move.cost` times the distance from its start.
 *
 * Thus a cost of 1 tells that a move of one unit must make the layout one unit less high. The cost 0 lets an obstacle go to any place.
 *
 * The search goes over the movable obstacles in turn, until no move of one obstacle makes the score less.
 * It tries the places at the sides of the container and at the sides of the other obstacles, from the nearest one. It skips a place whose move costs more than it can gain.
 * An obstacle does not go out of the container, onto another obstacle or onto a locked item. An obstacle without `move` stays.
 *
 * @example
 * ```ts
 * const { output, moveCost } = packMovable({ container, items, obstacles: [{ id: "ad", region, move: { cost: 0.2 } }] });
 * ```
 */
export function packMovable(input: PackInput, options: PackMovableOptions = {}): PackMovableResult {
  const reason = packMovableRefusal(input);
  if (reason !== null) throw new RangeError(`packMovable: ${reason}`);
  const { maxPacks = 200, pack = (level: PackInput): PackOutput => packWith("maxrects", level, { rule: "bl" }) } = options;
  if (!Number.isInteger(maxPacks) || maxPacks < 1) throw new RangeError(`packMovable: the count of packs ${maxPacks} is not a whole number of 1 or more`);
  const width = input.container.w!;
  const limit = input.container.fixed === "size" ? input.container.h! : Number.POSITIVE_INFINITY;
  const obstacles = input.obstacles ?? [];
  const starts = obstacles.map((o): Box => boundsOf(o.region));
  const locked = input.items.filter((item) => item.locked === true && item.x !== undefined && item.y !== undefined).map((item): Box => ({ x: item.x!, y: item.y!, w: item.w, h: item.h }));
  const itemArea = input.items.reduce((sum, item) => sum + item.w * item.h, 0);

  const costOf = (index: number, at: Box): number => (obstacles[index]!.move?.cost ?? 0) * Math.hypot(at.x - starts[index]!.x, at.y - starts[index]!.y);
  let packs = 0;
  const evaluate = (boxes: readonly Box[]): { output: PackOutput; length: number } => {
    packs += 1;
    const level: PackInput = {
      ...input,
      ...(obstacles.length === 0 ? {} : {
        obstacles: obstacles.map(({ move: _move, ...o }, i): Obstacle => ({ ...o, region: movedRegion(o.region, boxes[i]!.x - starts[i]!.x, boxes[i]!.y - starts[i]!.y) })),
      }),
    };
    const output = pack(level);
    const out = new Set(output.overflow);
    let length = input.items.reduce((sum, item) => sum + (out.has(item.id) ? item.w * item.h : 0), 0) / width;
    let bottom = 0;
    for (const b of [...boxesOf(level, output), ...boxes]) bottom = Math.max(bottom, b.y + b.h);
    length += bottom;
    return { output, length };
  };

  let boxes: readonly Box[] = starts;
  let best = evaluate(boxes);
  let moveCost = 0;
  const startScore = best.length;
  let score = startScore;
  for (let again = true; again && packs < maxPacks; ) {
    again = false;
    for (const [index, o] of obstacles.entries()) {
      if (o.move === undefined) continue;
      const own = boxes[index]!;
      const others = [...boxes.filter((_, i) => i !== index), ...locked];
      const otherCost = moveCost - costOf(index, own);
      // No layout is less high than the area over the width, or than another obstacle
      const floor = Math.max(itemArea / width, ...others.map((b) => b.y + b.h));
      const right = width - own.w;
      const xs = new Set([starts[index]!.x, own.x, 0, right, ...others.flatMap((b) => [b.x - own.w, b.x + b.w])]);
      const ys = new Set([starts[index]!.y, own.y, 0, ...(Number.isFinite(limit) ? [limit - own.h] : [Math.max(0, best.length - own.h)]), ...others.flatMap((b) => [b.y - own.h, b.y + b.h])]);
      const places = [...xs].flatMap((x) => [...ys].map((y): Box => ({ x, y, w: own.w, h: own.h })))
        .filter((b) => b.x >= 0 && b.x <= right && b.y >= 0 && b.y + b.h <= limit && (b.x !== own.x || b.y !== own.y) && !others.some((other) => overlaps(other, b)))
        .map((box) => ({ box, cost: costOf(index, box) }))
        .toSorted((a, b) => a.cost - b.cost || a.box.y - b.box.y || a.box.x - b.box.x);
      for (const { box, cost } of places) {
        if (packs >= maxPacks) break;
        if (otherCost + cost + floor >= score) break;
        const next = boxes.map((b, i) => (i === index ? box : b));
        const result = evaluate(next);
        if (result.length + otherCost + cost < score - RECORD_EPS) {
          boxes = next;
          best = result;
          moveCost = otherCost + cost;
          score = result.length + moveCost;
          again = true;
        }
      }
    }
  }

  const moved = obstacles.flatMap((o, i) => (boxes[i]!.x === starts[i]!.x && boxes[i]!.y === starts[i]!.y ? [] : [{ id: o.id, x: boxes[i]!.x, y: boxes[i]!.y }]));
  const trace = [
    ...(best.output.trace ?? []),
    { id: OBSTACLE_MOVES_STAGE, measures: { "pack.obstacle.moved": moved.length, "pack.obstacle.cost": moveCost, "pack.obstacle.gain": startScore - score, "pack.search.packs": packs } },
  ];
  return { output: { ...best.output, moved, trace }, score, startScore, moveCost, packs };
}

/** This function moves a region. A move of 0 gives the same region. */
function movedRegion(region: Region, dx: number, dy: number): Region {
  return dx === 0 && dy === 0 ? region : translate(region, dx, dy);
}
