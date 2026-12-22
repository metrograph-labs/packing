// The spatial order of roadmap item k29 (docs/PACKER.md, "Rows near the given places"): rows of boxes that each have a given place.
// The idea comes from the spatially ordered treemaps of Wood 2008 and Nmap of Duarte 2014. The boxes keep their sizes here. No default uses it.

import { rectCenter } from "@mark1russell7/layout-contract";
import type { Item, PackInput, PackOutput, Placement } from "./contract.ts";
import { byRank } from "./frame.ts";
import { sleatorRefusal } from "./sleator.ts";

/** The id of the stage in the trace of `spatialShelf`. */
export const SPATIAL_SHELF_STAGE = "spatial-shelf";

/** The given place of an item: the top-left corner that the item wants. */
export type WantedPlace = Pick<Placement, "id" | "x" | "y">;

/** This function gives the reason that `spatialShelf` refuses an input, or `null` when it accepts the input. It accepts the same inputs as `sleatorStrip`. */
export function spatialShelfRefusal(input: PackInput): string | null {
  return sleatorRefusal(input);
}

/**
 * This function packs a strip into rows that follow a given place of each item. A place is for example a point on a map or a place in an old layout.
 * It throws a `RangeError` for an input that `spatialShelfRefusal` refuses, and for a place that is not finite.
 *
 * 1. The items with a place take the order of the `y` of their centers. A tie takes the order of `x`, and then the reading order.
 * 2. The items without a place come after them, in the reading order.
 * 3. A row takes the next item while the item fits the width.
 * 4. In a row, the items with a place take the order of the `x` of their centers. The items without a place stay at the right.
 *
 * Thus an item that wants to be above another one is in the same row or in a row above it. In one row, the wanted order from left to right stays.
 * A place of an unknown id does nothing. The function has no search and no seed.
 */
export function spatialShelf(input: PackInput, places: readonly WantedPlace[]): PackOutput {
  const reason = spatialShelfRefusal(input);
  if (reason !== null) throw new RangeError(`spatialShelf: ${reason}`);
  const wanted = new Map<string, WantedPlace>();
  for (const p of places) {
    if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) throw new RangeError(`spatialShelf: the place of ${p.id} is not finite`);
    if (!wanted.has(p.id)) wanted.set(p.id, p);
  }
  const centers = new Map<Item, { readonly x: number; readonly y: number }>();
  for (const item of input.items) {
    const p = wanted.get(item.id);
    if (p !== undefined) centers.set(item, rectCenter({ x: p.x, y: p.y, w: item.w, h: item.h }));
  }
  const order = byRank(input.items);
  const known = order.filter((item) => centers.has(item)).toSorted((a, b) => centers.get(a)!.y - centers.get(b)!.y || centers.get(a)!.x - centers.get(b)!.x);

  const width = input.container.w!;
  const rows: Item[][] = [];
  let used = 0;
  for (const item of [...known, ...order.filter((i) => !centers.has(i))]) {
    const row = rows.at(-1);
    if (row !== undefined && used + item.w <= width) {
      row.push(item);
      used += item.w;
    } else {
      rows.push([item]);
      used = item.w;
    }
  }
  const out = new Map<string, Placement>();
  let top = 0;
  for (const row of rows) {
    const xOf = (item: Item): number => centers.get(item)?.x ?? Number.MAX_VALUE;
    let x = 0;
    for (const item of row.toSorted((a, b) => xOf(a) - xOf(b))) {
      out.set(item.id, { id: item.id, x, y: top });
      x += item.w;
    }
    top += Math.max(...row.map((item) => item.h));
  }
  return {
    placements: input.items.map((item) => out.get(item.id)!),
    overflow: [],
    size: { w: width, h: top },
    moved: [],
    trace: [{ id: SPATIAL_SHELF_STAGE, measures: { "pack.rows.count": rows.length, "pack.spatial.placed": centers.size } }],
  };
}
