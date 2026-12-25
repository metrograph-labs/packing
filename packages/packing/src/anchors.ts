// The anchors of items, and the hard rule `anchor-kept`. An anchor fixes an item to one side of the container.
// The rule reads the final size of the output. Thus the same rule holds when a free size grows.

import { anchorPoint } from "@mark1russell7/layout-contract";
import { RECORD_EPS, turnItem, type Item, type ItemAnchor, type PackInput, type PackOutput } from "./contract.ts";

/** This function gives the anchor of an item, or `undefined`. */
export function anchorOf(item: Item): ItemAnchor | undefined {
  return item.anchor;
}

/** This function gives an item without its anchor. */
export function withoutAnchor(item: Item): Item {
  if (anchorOf(item) === undefined) return item;
  const { anchor: _, ...rest } = item;
  return rest;
}

/**
 * This function gives the position of an item that keeps an anchor in a container of the size `w` by `h`.
 *
 * It is `anchorPoint` of the contract, so the packer and the hard rule of the contract read one place.
 */
export function anchorPlace(item: Item, anchor: ItemAnchor, w: number, h: number, inset: number): { x: number; y: number } {
  return anchorPoint(item, anchor, { w, h }, inset);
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
