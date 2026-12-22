// The reason of each item of the overflow (docs/PACKER.md, "The reasons of the overflow"): the item is too large for the empty
// container, or the packer found no free place for it. `overflowBound` uses the same fit test for its forced items.

import { boundsOf, sizeBoundsOf } from "@mark1russell7/layout-contract";
import { EPS, marginOf, type Item, type OverflowItem, type PackInput, type PackOutput, type Sides } from "./contract.ts";

/** A rectangle: its top-left corner and its size. */
export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** This function gives the rectangle of the container: the bounding box of its shape, or 0, 0, `w`, `h`. */
export function containerBox(input: PackInput): Box {
  const { container } = input;
  if (container.shape !== undefined) return boundsOf(container.shape);
  return { x: 0, y: 0, w: container.w ?? Infinity, h: container.h ?? Infinity };
}

/** This function gives the rectangle of an item at its position: the bounding box of its shape, or its size. */
export function itemBox(item: Item): Box {
  const s = item.shape === undefined ? { x: 0, y: 0, w: item.w, h: item.h } : boundsOf(item.shape);
  return { x: (item.x ?? 0) + s.x, y: (item.y ?? 0) + s.y, w: s.w, h: s.h };
}

/** This function gives the margin of an item on each side, with each side below 0 made 0. A smaller margin keeps a bound sound. */
export function sidesOf(item: Item): Sides {
  const m = marginOf(item);
  return { top: Math.max(0, m.top), right: Math.max(0, m.right), bottom: Math.max(0, m.bottom), left: Math.max(0, m.left) };
}

/** The largest width and the largest height of an item with its margin in the empty container. A free side is `Infinity`. */
export interface Room {
  readonly w: number;
  readonly h: number;
}

/** This function gives the room of the empty container: each fixed side less the inset, plus `slack`. */
export function roomOf(input: PackInput, slack: number): Room {
  const { fixed, inset = 0 } = input.container;
  const bounds = containerBox(input);
  return {
    w: fixed === "size" || fixed === "width" ? bounds.w - 2 * inset + slack : Infinity,
    h: fixed === "size" || fixed === "height" ? bounds.h - 2 * inset + slack : Infinity,
  };
}

/** This function tells if an item with its margin fits in a room. A `turnable` item needs one of its two turns to fit. */
export function fitsRoom(item: Item, room: Room): boolean {
  const box = itemBox(item);
  const m = sidesOf(item);
  const w = Math.min(item.w, box.w) + m.left + m.right;
  const h = Math.min(item.h, box.h) + m.top + m.bottom;
  // The turn moves each side of the margin one side clockwise, so the turned width is the height with its margin
  return (w <= room.w && h <= room.h) || (item.turnable === true && h <= room.w && w <= room.h);
}

/**
 * This function tells if a rectangle item fits in a circle or an ellipse container of a fixed size, less the inset.
 * The center is the best place of a rectangle, and the turn does not change its answer in a circle. Each other pair gives `true`.
 */
function fitsRound(input: PackInput, item: Item): boolean {
  const { shape, fixed, inset = 0 } = input.container;
  if (fixed !== "size" || item.shape !== undefined || (shape?.kind !== "circle" && shape?.kind !== "ellipse")) return true;
  const m = sidesOf(item);
  const w = (item.w + m.left + m.right) / 2 + inset;
  const h = (item.h + m.top + m.bottom) / 2 + inset;
  const rx = shape.kind === "circle" ? shape.r : shape.rx;
  const ry = shape.kind === "circle" ? shape.r : shape.ry;
  const inside = (x: number, y: number): boolean => (x / rx) ** 2 + (y / ry) ** 2 <= 1 + EPS;
  return inside(w, h) || (item.turnable === true && inside(h, w));
}

/**
 * This function gives the reason of each item of the overflow of an output, in the order of `overflow`.
 *
 * - `too-large`: the item with its margin does not fit in the empty container, in each turn that it can have. No packer can place it.
 * - `no-place`: the item fits in the empty container, but the packer found no free place. Another strategy can perhaps place it.
 *
 * The test reads the bounding box of a container, and the exact outline of a circle or an ellipse for a rectangle item.
 * Thus an item that is too large only for the outline of a polygon gets `no-place`. An item with `resize` counts with its smallest size.
 * An id that is not in the input gets no reason.
 */
export function overflowReasons(input: PackInput, output: Pick<PackOutput, "overflow">): OverflowItem[] {
  if (output.overflow.length === 0) return [];
  const items = new Map(input.items.map((item) => [item.id, item]));
  const room = roomOf(input, EPS);
  return output.overflow.flatMap((id): OverflowItem[] => {
    const item = items.get(id);
    if (item === undefined) return [];
    const least = item.resize === undefined ? item : { ...item, w: sizeBoundsOf(item).minW, h: sizeBoundsOf(item).minH };
    return [{ id, reason: fitsRoom(least, room) && fitsRound(input, least) ? "no-place" : "too-large" }];
  });
}

/** This function gives an output with the reason of each item of its overflow. An output with no overflow has no `overflowReasons`. */
export function withOverflowReasons(input: PackInput, output: PackOutput): PackOutput {
  if (output.overflow.length > 0) return { ...output, overflowReasons: overflowReasons(input, output) };
  if (output.overflowReasons === undefined) return output;
  const { overflowReasons: _reasons, ...rest } = output;
  return rest;
}
