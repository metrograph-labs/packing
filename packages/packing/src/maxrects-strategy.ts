// The strategy `maxrects` (roadmap item k132 gives it its own module and the subpath `@mark1russell7/packing/maxrects`).

import { packMaxRects } from "./maxrects.ts";
import { LAYOUT_DEFAULTS, layoutStrategy, type MaxRectsStrategyOptions } from "./layout-strategy.ts";
import { clearMoves } from "./moves.ts";
import type { Placer } from "./pack-sized.ts";
import type { Strategy } from "./strategy.ts";

/**
 * This function is the packer of `maxrects`. An orbit is a wish, so it does not push a box out of a container with a fixed size.
 * When a box finds no place there, the packer starts again without the orbits. It keeps that packing only when it has more boxes.
 */
const place: Placer = (rects, outer, options) => {
  const { orbits, orbitCost, ...plain } = options;
  if (orbits === undefined || !outer.fixedSize) {
    packMaxRects(rects, outer, options);
    return;
  }
  const turned = options.turned ?? new Set();
  const open = rects.filter((r) => !r.wasPacked && !r.locked);
  /** This function packs the open rectangles from the start, and gives the number of them with a place. */
  const pack = (read: typeof options): number => {
    for (const r of open) r.wasPacked = false;
    clearMoves();
    packMaxRects(rects, outer, { ...read, turned });
    return open.filter((r) => r.wasPacked).length;
  };
  const soft = pack(options);
  if (soft === open.length || pack(plain) > soft) return;
  // The orbits cost no box here. The packer has no clock and no random number, so the same call gives the first packing again.
  pack(options);
};

/**
 * The strategy `maxrects` uses `packMaxRects`: the MaxRects packer of roadmap item k24. It keeps the list of the maximal
 * free rectangles, and the option `rule` chooses the free rectangle for each item. The default rule is `bssf`.
 *
 * - The free rectangles go around the locked items and the fixed obstacles. A plain rectangle container gives exact free
 *   rectangles. Another shape gives an inner approximation with horizontal bands.
 * - With `rotate`, each turnable item that is not locked can turn by 90 degrees. Groups and item shapes throw `UnsupportedCell`.
 * - It reads the `orbit` of each item as a soft cost. An input with no orbit gets the same packing as before that field.
 */
export const maxrects: Strategy<MaxRectsStrategyOptions> = /* @__PURE__ */ layoutStrategy(
  "maxrects",
  "maxrects",
  ["maxrects-bssf", "maxrects-blsf", "maxrects-baf", "maxrects-bl", "maxrects-cp", "maxrects-wire", "maxrects-locked"],
  { obstacleMove: ["fixed"], order: ["free", "soft"], rotation: ["none", "quarter"] },
  { ...LAYOUT_DEFAULTS, rule: "bssf", rotate: false },
  place,
);
