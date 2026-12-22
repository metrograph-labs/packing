// The settle step of the shape packs: it moves each shape up and left to the real touch, with the collision engine.
// A pack on a grid leaves up to one cell between two shapes, and this step takes that space back.

import { boundsOf, EPS, type Rect } from "@mark1russell7/layout-contract";
import { CollisionEngine, collisionMeasures, collisionShape, type CollisionShape } from "./collision.ts";
import { turnItem, type Item, type PackInput, type Placement, type Region } from "./contract.ts";

/** The result of `settleShapes`. */
export interface Settled {
  /** The placements in the order of the input. Each `x` and `y` is at most the value before the step. */
  readonly placements: Placement[];
  /** The largest bottom of a placed shape, or 0 with no placement */
  readonly bottom: number;
  /** The trace measures: the moves, the rounds and the work of the collision engine */
  readonly measures: Readonly<Record<string, number>>;
}

/** The largest count of the rounds. Each round moves each shape one time up and one time left. */
const MAX_ROUNDS = 16;

/** One shape of the step */
interface Mover {
  readonly index: number;
  readonly id: string;
  readonly shape: CollisionShape;
  x: number;
  y: number;
}

/** This function gives the outline of a placed item, relative to its placement. */
function placedOutline(item: Item, placement: Placement): Region {
  const turned = placement.turn === 90 ? turnItem(item) : item;
  return turned.shape ?? { kind: "rect", x: 0, y: 0, w: turned.w, h: turned.h };
}

/** This function gives the corner of the container that the shapes move to. */
function cornerOf(input: PackInput): Pick<Rect, "x" | "y"> {
  const { shape, inset = 0 } = input.container;
  if (shape !== undefined && shape.kind !== "rect") throw new RangeError("The settle step needs a container that is a rectangle.");
  const origin = shape === undefined ? { x: 0, y: 0 } : boundsOf(shape);
  return { x: origin.x + inset, y: origin.y + inset };
}

/**
 * This function moves each placed shape up, then left, to the first touch, in rounds until no shape moves. It does 16 rounds at most.
 *
 * - The shape that is highest in the container moves first. An obstacle and a locked item stay.
 * - A shape stops at the outline of the next shape, at an obstacle or at the wall. Thus a layout with no overlap keeps no overlap, up to `EPS`.
 * - No shape moves down or right, so a free height does not grow.
 *
 * It reads no `gap` and no margin. It throws a `RangeError` for a container that is not a rectangle.
 */
export function settleShapes(input: PackInput, placements: readonly Placement[]): Settled {
  const corner = cornerOf(input);
  const engine = new CollisionEngine();
  const items = new Map(input.items.map((item) => [item.id, item]));
  const shapes = new Map<string, CollisionShape>();
  const shapeOf = (region: Region): CollisionShape => {
    const key = JSON.stringify(region);
    const known = shapes.get(key) ?? collisionShape(region);
    shapes.set(key, known);
    return known;
  };
  (input.obstacles ?? []).forEach((obstacle, i) => engine.add(`obstacle:${i}`, shapeOf(obstacle.region), 0, 0));
  const all = placements.map((p, index): Mover => ({ index, id: `item:${p.id}`, shape: shapeOf(placedOutline(items.get(p.id)!, p)), x: p.x, y: p.y }));
  for (const m of all) engine.add(m.id, m.shape, m.x, m.y);
  const free = all.filter((m) => items.get(placements[m.index]!.id)!.locked !== true);
  let moves = 0;
  let rounds = 0;
  for (let again = true; again && rounds < MAX_ROUNDS; rounds++) {
    again = false;
    free.sort((a, b) => a.y + a.shape.bounds.y - (b.y + b.shape.bounds.y) || a.x + a.shape.bounds.x - (b.x + b.shape.bounds.x) || a.index - b.index);
    for (const m of free) {
      engine.remove(m.id);
      const roomUp = Math.max(0, m.y + m.shape.bounds.y - corner.y);
      const up = engine.slide(m.shape, m.x, m.y, 0, -1, roomUp);
      if (up > EPS) m.y = up === roomUp ? corner.y - m.shape.bounds.y : m.y - up;
      const roomLeft = Math.max(0, m.x + m.shape.bounds.x - corner.x);
      const left = engine.slide(m.shape, m.x, m.y, -1, 0, roomLeft);
      if (left > EPS) m.x = left === roomLeft ? corner.x - m.shape.bounds.x : m.x - left;
      engine.add(m.id, m.shape, m.x, m.y);
      if (up > EPS || left > EPS) {
        moves++;
        again = true;
      }
    }
  }
  const bottom = Math.max(0, ...all.map((m) => m.y + m.shape.bounds.y + m.shape.bounds.h));
  const settled = placements.map((p, i): Placement => ({ ...p, x: all[i]!.x, y: all[i]!.y }));
  return { placements: settled, bottom, measures: { "settle.moves": moves, "settle.rounds": rounds, ...collisionMeasures(engine.counts) } };
}
