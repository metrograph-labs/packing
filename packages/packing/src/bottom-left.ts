// The slide packers of roadmap item k25: each box starts above the strip at the right, and it slides down and left until it
// stops. A slide does not jump. Thus a hole with a closed top stays empty. `docs/research/CATALOG.md` tells the sources.

import { EPS } from "./contract.ts";
import { countMove, MOVES } from "./moves.ts";
import { orderRects, type ItemLink, type ItemOrder } from "./order.ts";
import type { Rect } from "./rect.ts";
import { lowestAt, lowestPlace, SPAN_NOISE, spaceParts, spanAcross, spanAlong, type FreeSpace } from "./space.ts";

/**
 * The rules of `bottomLeft` to slide a box.
 *
 * - `baker`: the box moves down as far as it goes, then left as far as it goes. It does this again until it stops (Baker 1980).
 * - `liu-teng`: the box moves down as far as it goes. It moves left only until it can move down again (Liu 1999).
 */
export const BOTTOM_LEFT_RULES: readonly ["baker", "liu-teng"] = Object.freeze(["baker", "liu-teng"] as const);

/** A rule of `bottomLeft`: `baker` or `liu-teng`. `BOTTOM_LEFT_RULES` tells each rule. */
export type BottomLeftRule = (typeof BOTTOM_LEFT_RULES)[number];

/** The options of `runBottomLeft` */
export interface BottomLeftOptions {
  /** The order of the rectangles before the packing. The default is `width-desc`, the order of the bound of Baker 1980. */
  sortOrder?: ItemOrder;
  /** The links between the rectangles, as indexes into the array of the rectangles. Only a graph order reads them. */
  links?: readonly ItemLink[];
  /** The rule to slide a box. The default is `baker`. `BOTTOM_LEFT_RULES` tells each rule. */
  rule?: BottomLeftRule;
  /** The free space of the container. The packer reads it only when it is not plain: then the outline and each hole stop a slide. */
  space?: FreeSpace;
}

/** The operation counts of one run of `runBottomLeft`. The tests read them. */
export interface BottomLeftCounts {
  /** The legs of all slides: a move down or a move left. */
  legs: number;
  /** The walls that the slides examined. Each leg examines each wall one or more times. */
  scans: number;
}

/** A placed box or a locked rectangle, in the coordinates of the outer rectangle. */
interface Wall {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/** This function gives the y of a box after a move down: the top of the highest wall below it, else 0. */
function dropTo(walls: readonly Wall[], x: number, w: number, y: number): number {
  let to = 0;
  for (const o of walls) if (o.x0 < x + w - EPS && x < o.x1 - EPS && o.y1 <= y + EPS && o.y1 > to) to = o.y1;
  return Math.min(to, y);
}

/** This function gives the x of a box after a move left: the right edge of the nearest wall at its left, else 0. */
function leftTo(walls: readonly Wall[], x: number, y: number, h: number): number {
  let to = 0;
  for (const o of walls) if (o.y0 < y + h - EPS && y < o.y1 - EPS && o.x1 <= x + EPS && o.x1 > to) to = o.x1;
  return Math.min(to, x);
}

/**
 * This function gives the x of a box after a left move of the rule `liu-teng`. The box stops at the first x with no wall
 * under it, or at `limit`. A box on the floor of the strip or on the outline of a shape goes to `limit`. `counts` gets the walls that the search examines.
 */
function nextOpening(walls: readonly Wall[], x: number, w: number, y: number, limit: number, counts: BottomLeftCounts): number {
  if (y <= EPS) return limit;
  let at = x;
  for (;;) {
    counts.scans += walls.length;
    let low = Infinity;
    for (const o of walls) if (Math.abs(o.y1 - y) <= EPS && o.x0 < at + w - EPS && at < o.x1 - EPS) low = Math.min(low, o.x0);
    // No wall holds the box at its first x: the outline of a shape holds it
    if (low === Infinity) return at === x ? limit : at;
    const next = low - w;
    if (next <= limit) return limit;
    at = next;
  }
}

/** This function moves a box until it stops, and it gives the place. The move count has each box that turns down after a left move. */
function slide(walls: readonly Wall[], w: number, h: number, start: { x: number; y: number }, rule: BottomLeftRule, counts: BottomLeftCounts, room?: Room): { x: number; y: number } {
  let { x, y } = start;
  // In a shape, a move under the float noise is no move, so a slide on a slope ends
  const least = room === undefined ? 0 : SPAN_NOISE;
  let turns = 0;
  for (;;) {
    counts.scans += walls.length;
    const low = Math.max(dropTo(walls, x, w, y), room === undefined ? 0 : Math.min(y, (spanAlong(room.space, { x: x + room.ox, y: y + room.oy, w, h })?.start ?? Infinity) - room.oy));
    if (low < y - least) {
      counts.legs++;
      if (x !== start.x) turns++;
      y = low;
    }
    counts.scans += walls.length;
    const limit = Math.max(leftTo(walls, x, y, h), room === undefined ? 0 : Math.min(x, (spanAcross(room.space, { x: x + room.ox, y: y + room.oy, w, h })?.start ?? Infinity) - room.ox));
    const next = rule === "baker" ? limit : nextOpening(walls, x, w, y, limit, counts);
    if (next >= x - least) break;
    counts.legs++;
    x = next;
  }
  if (turns > 0) countMove(MOVES.slide);
  return { x, y };
}

/** The free space of a container with a shape, with the corner of the outer rectangle in it. */
interface Room {
  readonly space: FreeSpace;
  readonly ox: number;
  readonly oy: number;
}

/** This function gives the place of a box that is wider than the strip: the left edge, above each wall under it. */
function wideStart({ space, ox, oy }: Room, walls: readonly Wall[], width: number, w: number, h: number): { x: number; y: number } {
  return { x: 0, y: lowestAt(space, ox, width, h, dropTo(walls, 0, w, Infinity) + oy) - oy };
}

/** This function gives the parts of the width that are open from a level to the far end: no wall ends above the level there. */
function openParts(walls: readonly Wall[], width: number, level: number): [number, number][] {
  const parts: [number, number][] = [];
  let x = 0;
  for (const o of walls.filter((wall) => wall.y1 > level + EPS).sort((a, b) => a.x0 - b.x0)) {
    if (o.x0 > x) parts.push([x, Math.min(o.x0, width)]);
    x = Math.max(x, o.x1);
  }
  if (x < width) parts.push([x, width]);
  return parts;
}

/**
 * This function gives the start of a box in a shape, or `undefined` when no start has room. A shape has no strip above it.
 * So the box starts at the highest level with no wall between it and the far end.
 * The levels are the top of the walls first, and then the top of each lower wall.
 * At a level, the box is as low and as far right as the outline permits. Thus a hole with a closed top stays empty, as in a rectangle.
 */
function startIn({ space, ox, oy }: Room, walls: readonly Wall[], width: number, w: number, h: number, counts: BottomLeftCounts): { x: number; y: number } | undefined {
  const levels = [...new Set([0, ...walls.map((o) => o.y1)])].sort((a, b) => b - a);
  let above = Infinity;
  for (const level of levels) {
    counts.scans += walls.length;
    for (const [x0, x1] of openParts(walls, width, level).reverse()) {
      const place = lowestPlace(space, x0 + ox, x1 + ox, w, h, level + oy);
      if (place !== undefined && place.y - oy < above) return { x: place.right - ox, y: place.y - oy };
    }
    above = level;
  }
  return undefined;
}

/**
 * This function packs rectangles with a slide rule, and it gives the operation counts. The tests read the counts.
 *
 * - The cost is `O(n L)`, with `L` the legs of all slides. The worst case is `O(n^3)`, thus this code does not meet `O(n^2)`.
 * - Each box starts above each wall at the right edge. A box with a final top over a fixed height is not packed.
 * - A `locked` rectangle keeps its position, and it stops a slide as a placed box does.
 * - In a space that is not plain, `startIn` gives the start, and the outline and each hole stop a slide. A box with no start is not packed.
 */
export function runBottomLeft<T>(rects: Rect<T>[], outer: Rect<T>, options: BottomLeftOptions = {}): BottomLeftCounts {
  const rule = options.rule ?? "baker";
  if (!(BOTTOM_LEFT_RULES as readonly string[]).includes(rule)) throw new RangeError(`The rule of bottom-left is one of ${BOTTOM_LEFT_RULES.join(", ")}, not "${String(rule)}".`);
  const counts: BottomLeftCounts = { legs: 0, scans: 0 };
  for (const r of rects) if (r.locked) r.wasPacked = true;
  const W = outer.size.x;
  if (!(W > 0)) return counts;
  const ox = outer.position.x;
  const oy = outer.position.y;
  const end = outer.fixedSize ? outer.size.y : Infinity;
  const space = options.space?.plain === false ? options.space : undefined;
  const room: Room | undefined = space === undefined ? undefined : { space, ox, oy };
  const walls: Wall[] = [];
  let top = 0;
  // In a shape, only the rectangle holes of the space are walls. The space itself has the outline of each other obstacle.
  if (space !== undefined) {
    for (const hole of spaceParts(space)?.holes ?? []) walls.push({ x0: hole.x - ox, y0: hole.y - oy, x1: hole.x + hole.w - ox, y1: hole.y + hole.h - oy });
    for (const r of rects) if (r.locked) top = Math.max(top, r.bottom() - oy);
  }
  for (const r of rects) {
    if (!r.locked || space !== undefined) continue;
    const wall = { x0: r.position.x - ox, y0: r.position.y - oy, x1: r.right() - ox, y1: r.bottom() - oy };
    walls.push(wall);
    top = Math.max(top, wall.y1);
  }
  for (const r of orderRects(rects, options.sortOrder ?? "width-desc", options.links)) {
    const w = r.size.x;
    const h = r.size.y;
    if (r.wasPacked || !(w > 0 && h > 0)) continue;
    const start = room === undefined ? { x: Math.max(0, W - w), y: top } : w > W ? wideStart(room, walls, W, w, h) : startIn(room, walls, W, w, h, counts);
    if (start === undefined) continue;
    const { x, y } = room !== undefined && w > W ? start : slide(walls, w, h, start, rule, counts, room);
    if (y + h > end + EPS) continue;
    r.position.set(x + ox, y + oy);
    r.wasPacked = true;
    walls.push({ x0: x, y0: y, x1: x + w, y1: y + h });
    top = Math.max(top, y + h);
  }
  if (!outer.fixedSize) outer.size.y = Math.max(outer.size.y, top);
  return counts;
}
