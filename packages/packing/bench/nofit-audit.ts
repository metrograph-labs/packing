// The audit of the packs of real shapes, for the tests and the benches of the packers on no-fit polygons. It uses the collision engine, not the no-fit polygons.

import { boundsOf, turnBox } from "@mark1russell7/layout-contract";
import { CollisionEngine, collisionShape, type Item, type PackInput, type PackOutput, type Region } from "@mark1russell7/packing";

/** The result of `auditShapes`. */
export interface ShapeAudit {
  /** The count of the pairs that overlap: two items, or an item and an obstacle. */
  readonly overlaps: number;
  /** The largest distance of an item over a wall. It is 0 or less for a layout between the walls. */
  readonly over: number;
}

/** This function counts the overlaps of an output, and it gives the largest distance of an item over a wall. The container is a rectangle at the origin. */
export function auditShapes(input: PackInput, output: PackOutput): ShapeAudit {
  const items = new Map(input.items.map((i) => [i.id, i]));
  const outline = (item: Item): Region => item.shape ?? { kind: "rect", x: 0, y: 0, w: item.w, h: item.h };
  const inset = input.container.inset ?? 0;
  const engine = new CollisionEngine();
  (input.obstacles ?? []).forEach((o, i) => engine.add(`obstacle:${i}`, collisionShape(o.region), 0, 0));
  let overlaps = 0;
  let over = -Infinity;
  for (const p of output.placements) {
    const item = items.get(p.id)!;
    const region = outline(p.turn === 90 ? turnBox(item) : item);
    const shape = collisionShape(region);
    const b = boundsOf(region);
    over = Math.max(over, inset - p.x - b.x, inset - p.y - b.y, p.x + b.x + b.w + inset - output.size.w, p.y + b.y + b.h + inset - output.size.h);
    overlaps += engine.hits(shape, p.x, p.y).length;
    engine.add(`item:${p.id}`, shape, p.x, p.y);
  }
  return { overlaps, over };
}
