// The anchors of items, and the hard rule `anchor-kept`. An anchor fixes an item to one side of the container.
// The rule reads the final size of the output. Thus the same rule holds when a free size grows.

import { boundsOf } from "@mark1russell7/layout-contract";
import { marginOf, RECORD_EPS, turnItem, type AnchoredItem, type Item, type ItemAnchor, type PackInput, type PackOutput } from "./contract.ts";

/** This function gives the anchor of an item, or `undefined`. */
export function anchorOf(item: Item): ItemAnchor | undefined {
  return (item as AnchoredItem).anchor;
}

/** This function gives an item without its anchor. */
export function withoutAnchor(item: Item): Item {
  if (anchorOf(item) === undefined) return item;
  const { anchor: _, ...rest } = item as AnchoredItem;
  return rest;
}

/**
 * This function gives the position of an item that keeps an anchor in a container of the size `w` by `h`.
 *
 * - The item with its margin touches the side of the container made smaller by `inset`.
 * - An item with a shape counts as the bounding box of the shape.
 */
export function anchorPlace(item: Item, anchor: ItemAnchor, w: number, h: number, inset: number): { x: number; y: number } {
  const m = marginOf(item);
  const area = item.shape === undefined ? { x: 0, y: 0, w: item.w, h: item.h } : boundsOf(item.shape);
  const outerW = area.w + m.left + m.right;
  const outerH = area.h + m.top + m.bottom;
  const across = anchor.side === "top" || anchor.side === "bottom";
  const free = across ? w - 2 * inset - outerW : h - 2 * inset - outerH;
  const along = inset + (anchor.at === undefined ? (anchor.offset ?? 0) : anchor.at * free);
  const left = anchor.side === "left" ? inset : anchor.side === "right" ? w - inset - outerW : along;
  const top = anchor.side === "top" ? inset : anchor.side === "bottom" ? h - inset - outerH : along;
  return { x: left + m.left - area.x, y: top + m.top - area.y };
}

/**
 * This function counts the breaks of `anchor-kept` for named anchors.
 *
 * - An anchor with no item or no placement is one break.
 * - An item further than `RECORD_EPS` from the point of `anchorPlace` is one break.
 * - A turned or resized item counts with its new size.
 */
export function anchorBreaks(input: PackInput, output: PackOutput, anchors: readonly (ItemAnchor & { readonly id: string })[]): number {
  const inset = input.container.inset ?? 0;
  const items = new Map(input.items.map((item) => [item.id, item]));
  const placements = new Map(output.placements.map((p) => [p.id, p]));
  let breaks = 0;
  for (const anchor of anchors) {
    const item = items.get(anchor.id);
    const p = placements.get(anchor.id);
    if (item === undefined || p === undefined) {
      breaks += 1;
      continue;
    }
    const placed = p.turn === 90 ? turnItem(item) : item;
    const shape = p.shape ?? placed.shape;
    const box: Item = { ...placed, w: p.w ?? placed.w, h: p.h ?? placed.h, ...(shape === undefined ? {} : { shape }) };
    const want = anchorPlace(box, anchor, output.size.w, output.size.h, inset);
    if (!(Math.abs(p.x - want.x) <= RECORD_EPS && Math.abs(p.y - want.y) <= RECORD_EPS)) breaks += 1;
  }
  return breaks;
}

/** This function gives the anchors of the items of an input, each with the id of its item. */
export function itemAnchors(input: Pick<PackInput, "items">): (ItemAnchor & { readonly id: string })[] {
  return input.items.flatMap((item) => {
    const anchor = anchorOf(item);
    return anchor === undefined ? [] : [{ ...anchor, id: item.id }];
  });
}
