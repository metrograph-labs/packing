// The greedy legalization of a layout after a change (roadmap item k82): each box goes to the free place nearest to its
// target. `docs/PACKER.md`, "The nearest free place", tells the rule. The order by x is the rule of Hill 2002.

import { marginOf, RECORD_EPS, turnItem, type PackInput, type PackOutput, type Placement } from "./contract.ts";
import { buildFrame, frameTurn, now, readFrame, type Entry } from "./frame.ts";
import type { SpaceRect } from "./space.ts";
import { cellOf, UnsupportedCell } from "./strategy.ts";

/** The id of the trace stage. */
export const LEGALIZE_STAGE = "legalize";

/** The orders of the boxes that have a target: by the left edge, the top edge, the area (large first) or the rank. */
export const LEGALIZE_ORDERS = ["x", "y", "area", "rank"] as const;

/** The options of `legalizeNear`. */
export interface LegalizeNearOptions {
  /** The order of the boxes that have a target. The default is `"x"`. */
  readonly order?: (typeof LEGALIZE_ORDERS)[number];
}

/** A point of the frame. */
interface Point {
  readonly x: number;
  readonly y: number;
}

/** One box with its rectangle in the frame and its target. A new box has no target. */
interface Box {
  readonly entry: Entry;
  /** The index in the order of the rank. */
  readonly at: number;
  readonly target: Point | undefined;
}

/** This function gives the value from 0 to `end` that is nearest to a value. */
const clamp = (value: number, end: number): number => Math.max(0, Math.min(value, end));

/**
 * This function gives the free top nearest to `target` for a box at `x`, or `undefined` when the column has no free top.
 * A top is not free when the box overlaps a rectangle there.
 */
function nearestTop(blocked: readonly SpaceRect[], x: number, w: number, h: number, end: number, target: number): number | undefined {
  const spans = blocked
    .filter((r) => r.x + r.w > x + RECORD_EPS && r.x < x + w - RECORD_EPS && r.w > 0 && r.h > 0)
    .map((r) => ({ from: r.y - h, to: r.y + r.h }));
  const start = clamp(target, end);
  let down = start;
  for (const s of spans.toSorted((a, b) => a.from - b.from)) if (s.from < down - RECORD_EPS && s.to > down + RECORD_EPS) down = s.to;
  let up = start;
  for (const s of spans.toSorted((a, b) => b.to - a.to)) if (s.from < up - RECORD_EPS && s.to > up + RECORD_EPS) up = s.from;
  const low = down <= end + RECORD_EPS ? Math.min(down, end) : undefined;
  const high = up >= -RECORD_EPS ? Math.max(up, 0) : undefined;
  if (low === undefined || high === undefined) return low ?? high;
  return start - high < low - start ? high : low;
}

/**
 * This function gives the free place nearest to a target for a box of `w` by `h`, in an area with blocked rectangles.
 * It gives `undefined` when the box has no free place. A place with a smaller move in `x` wins between equal distances.
 *
 * The left edge of the nearest place is the target, a wall or an edge of a blocked rectangle.
 * Thus the function reads each such left edge from near to far, and it stops when no edge can win.
 */
export function nearestPlace(blocked: readonly SpaceRect[], area: { readonly w: number; readonly h: number }, w: number, h: number, target: Point): Point | undefined {
  const endX = area.w - w;
  const endY = area.h - h;
  if (endX < -RECORD_EPS || endY < -RECORD_EPS) return undefined;
  const right = Math.max(0, endX);
  const bottom = Math.max(0, endY);
  const edges = new Set<number>([clamp(target.x, right), 0]);
  if (Number.isFinite(right)) edges.add(right);
  for (const r of blocked) for (const x of [r.x - w, r.x + r.w]) if (x >= -RECORD_EPS && x <= right + RECORD_EPS) edges.add(clamp(x, right));
  let best: Point | undefined;
  let least = Infinity;
  for (const x of [...edges].sort((a, b) => Math.abs(a - target.x) - Math.abs(b - target.x) || a - b)) {
    if (Math.abs(x - target.x) >= least) break;
    const y = nearestTop(blocked, x, w, h, bottom, target.y);
    if (y === undefined) continue;
    const distance = Math.hypot(x - target.x, y - target.y);
    if (distance < least - RECORD_EPS) {
      least = distance;
      best = { x, y };
    }
  }
  return best;
}

/** This function gives the boxes that have a target in an order. The rank breaks each tie. */
function ordered(boxes: readonly Box[], order: NonNullable<LegalizeNearOptions["order"]>): Box[] {
  const key = (b: Box): number => {
    if (order === "x") return b.target!.x;
    if (order === "y") return b.target!.y;
    return order === "area" ? -(b.entry.rect.size.x * b.entry.rect.size.y) : 0;
  };
  return boxes.filter((b) => b.target !== undefined).sort((a, b) => key(a) - key(b) || a.at - b.at);
}

/**
 * This function gives a layout for a changed input, with each box at the free place nearest to its place in the base layout.
 *
 * - The target of a box is its place in `previous`. Without that place, the target is the `x` and the `y` of the item.
 * - The boxes with a target go first, in the order of the option. A box whose target is free does not move.
 * - Then each new box goes near the box before it: at its right, or at the start of the next row.
 * - It keeps the gap, the margins, the pair gaps, the inset, the obstacles and the locked items.
 * - An obstacle counts as its bounding box.
 * - A box with no free place goes to the overflow. Only a container with two fixed sides can have such a box.
 *
 * The trace has one stage, `legalize`, with the count of the boxes that moved and the sum of their distances.
 *
 * @throws UnsupportedCell for a container with a shape that is not a rectangle.
 */
export function legalizeNear(input: PackInput, previous?: Pick<PackOutput, "placements">, options: LegalizeNearOptions = {}): PackOutput {
  const started = now();
  const { order = "x" } = options;
  if (!LEGALIZE_ORDERS.includes(order)) throw new RangeError(`legalizeNear does not know the order "${String(order)}".`);
  const { containerShape } = cellOf(input);
  if (containerShape !== "rect") throw new UnsupportedCell("containerShape", containerShape);
  const frame = buildFrame(input, false, true);
  const places = new Map<string, Placement>((previous?.placements ?? []).map((p) => [p.id, p]));
  const turns = new Set<unknown>();
  const blocked: SpaceRect[] = [];
  const boxes: Box[] = [];
  const block = (e: Entry): void => void blocked.push({ x: e.rect.position.x, y: e.rect.position.y, w: e.rect.size.x, h: e.rect.size.y });

  for (const entry of frame.entries) {
    const { item, rect } = entry;
    if (item === undefined || rect.locked) {
      block(entry);
      continue;
    }
    const place = places.get(item.id);
    const fits = rect.size.x <= frame.w + RECORD_EPS && rect.size.y <= frame.h + RECORD_EPS;
    const fitsTurned = rect.size.y <= frame.w + RECORD_EPS && rect.size.x <= frame.h + RECORD_EPS;
    const turned = item.turnable === true && fitsTurned && (!fits || place?.turn === 90);
    const pad = entry.dx - marginOf(item).left;
    let { dx, dy } = entry;
    if (turned) {
      turns.add(rect);
      rect.size.set(rect.size.y, rect.size.x);
      const m = marginOf(turnItem(item));
      dx = m.left + pad;
      dy = m.top + pad;
    }
    const x = place?.x ?? item.x;
    const y = place?.y ?? item.y;
    const target = x === undefined || y === undefined ? undefined : { x: x - dx - frame.ox, y: y - dy - frame.oy };
    boxes.push({ entry, at: boxes.length, target });
  }

  let moved = 0;
  let distance = 0;
  // The frame adds and takes away an offset, and that sum can round. Thus a box that did not move keeps its given numbers.
  const kept = new Set<string>();
  const put = (box: Box, target: Point): boolean => {
    const { rect } = box.entry;
    const place = nearestPlace(blocked, frame, rect.size.x, rect.size.y, target);
    if (place === undefined) return false;
    rect.position.set(place.x, place.y);
    rect.wasPacked = true;
    block(box.entry);
    return true;
  };
  for (const box of ordered(boxes, order)) {
    const target = box.target!;
    if (!put(box, target)) continue;
    const far = Math.hypot(box.entry.rect.position.x - target.x, box.entry.rect.position.y - target.y);
    if (far > RECORD_EPS) {
      moved++;
      distance += far;
    } else kept.add(box.entry.item!.id);
  }
  let before: Entry | undefined;
  for (const box of boxes) {
    if (box.target === undefined) {
      const { size } = box.entry.rect;
      const right = before === undefined ? 0 : before.rect.position.x + before.rect.size.x;
      const top = before === undefined ? 0 : before.rect.position.y;
      put(box, right + size.x <= frame.w + RECORD_EPS ? { x: right, y: top } : { x: 0, y: top + before!.rect.size.y });
    }
    if (box.entry.rect.wasPacked) before = box.entry;
  }
  const measures = { "legalize.moved": moved, "legalize.distance": distance, "legalize.new": boxes.filter((b) => b.target === undefined).length };
  const output = readFrame(input, frame, [{ id: LEGALIZE_STAGE, ms: now() - started, measures }], [], { rects: turns, turn: frameTurn(false) });
  const items = new Map(input.items.map((item) => [item.id, item]));
  const exact = (p: Placement): Placement => {
    if (!kept.has(p.id)) return p;
    const { x, y } = places.get(p.id) ?? (items.get(p.id) as Point);
    return { ...p, x, y };
  };
  return { ...output, placements: output.placements.map(exact) };
}
