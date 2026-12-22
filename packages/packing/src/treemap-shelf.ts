// The treemap rows with boxes of roadmap item k31 (docs/PACKER.md, "The rows of a treemap"): a squarified treemap chooses the groups of boxes, and a shelf packs each group.
// It is an idea of this project. No default uses it.

import type { PackInput, PackOutput, Placement } from "./contract.ts";
import { sleatorRefusal } from "./sleator.ts";
import { squarify, type SquarifiedRow } from "./treemap.ts";

/** The id of the stage in the trace of `treemapShelf`. */
export const TREEMAP_SHELF_STAGE = "treemap-shelf";

/** This function gives the reason that `treemapShelf` refuses an input, or `null` when it accepts the input. The container has no fixed side, and the items are the ones of `sleatorStrip`. */
export function treemapShelfRefusal(input: PackInput): string | null {
  if (input.container.fixed !== "none") return "the container has a fixed side";
  const w = input.items.reduce((sum, item) => sum + (item.w > 0 ? item.w : 0), 1);
  return sleatorRefusal({ ...input, container: { ...input.container, fixed: "width", w } });
}

/**
 * This function packs a container with no fixed side, with the rows of a squarified treemap.
 * It throws a `RangeError` for an input that `treemapShelfRefusal` refuses.
 *
 * 1. The frame has the target aspect of the container and the area of the boxes.
 * 2. The treemap of Bruls 2000 on the areas of the boxes gives rows. Each row lies at the top of the free frame, or stands at its left side.
 * 3. The last row packs first, with shelves of the width of a square. Then each row before it goes around that block.
 * 4. A row goes above the block when the block is wide for the target aspect, and its shelves have the width of the block. Otherwise it goes to the left side, and its shelves stand on end.
 *
 * A treemap changes the shape of a box. This function keeps each size, and takes only the groups from the treemap.
 */
export function treemapShelf(input: PackInput): PackOutput {
  const reason = treemapShelfRefusal(input);
  if (reason !== null) throw new RangeError(`treemapShelf: ${reason}`);
  const { items } = input;
  const places = new Map<string, Placement>();
  const rows: SquarifiedRow[] = [];
  let size = { w: 0, h: 0 };
  if (items.length > 0) {
    const areas = items.map((item) => item.w * item.h);
    const area = areas.reduce((sum, a) => sum + a, 0);
    const aspect = input.container.aspect ?? 1;
    squarify(areas, { x: 0, y: 0, w: Math.sqrt(area * aspect), h: Math.sqrt(area / aspect) }, rows);
    for (const { members } of rows.toReversed()) {
      const row = members.map((m) => items[m]!);
      const above = places.size === 0 || size.w >= size.h * aspect;
      const start = Math.sqrt(row.reduce((sum, item) => sum + item.w * item.h, 0));
      const pack = above ? shelfOf(row, size.w || start) : turned(shelfOf(row.map((item) => ({ id: item.id, w: item.h, h: item.w })), size.h));
      for (const [id, p] of places) places.set(id, { id, x: p.x + (above ? 0 : pack.w), y: p.y + (above ? pack.h : 0) });
      for (const p of pack.places) places.set(p.id, p);
      size = above ? { w: Math.max(size.w, pack.w), h: size.h + pack.h } : { w: size.w + pack.w, h: Math.max(size.h, pack.h) };
    }
  }
  return {
    placements: items.map((item) => places.get(item.id)!),
    overflow: [],
    size,
    moved: [],
    trace: [{ id: TREEMAP_SHELF_STAGE, measures: { "pack.rows.count": rows.length } }],
  };
}

/** The places of a row and the size of its hull. */
interface RowPack {
  readonly places: readonly Placement[];
  readonly w: number;
  readonly h: number;
}

/** This function swaps the axes of a row. */
function turned({ places, w, h }: RowPack): RowPack {
  return { places: places.map((p) => ({ id: p.id, x: p.y, y: p.x })), w: h, h: w };
}

/** This function packs boxes into shelves of a width, from the tallest box, with the rule next fit. The size is the size of the hull. */
function shelfOf(items: readonly { id: string; w: number; h: number }[], limit: number): RowPack {
  const width = Math.max(limit, ...items.map((item) => item.w));
  const places: Placement[] = [];
  let x = 0;
  let y = 0;
  let height = 0;
  let w = 0;
  for (const item of items.toSorted((a, b) => b.h - a.h)) {
    if (x > 0 && x + item.w > width) {
      y += height;
      x = 0;
      height = 0;
    }
    places.push({ id: item.id, x, y });
    x += item.w;
    w = Math.max(w, x);
    height = Math.max(height, item.h);
  }
  return { places, w, h: y + height };
}
