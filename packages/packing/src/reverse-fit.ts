// The Reverse-Fit strip packer of roadmap item k52 (docs/PACKER.md, "Reverse-Fit and Steinberg"): a baseline with a proved bound.
// No default uses it.

import type { Item, PackInput, PackOutput, Placement } from "./contract.ts";
import { sleatorRefusal } from "./sleator.ts";

/** The id of the trace stage of `reverseFit`. */
export const REVERSE_FIT_STAGE = "reverse-fit";

/** The places of rounded values that count as one place. */
const EPS = 1e-9;

/** An item at its place. */
interface Put {
  readonly item: Item;
  x: number;
  y: number;
}

const right = (p: Put): number => p.x + p.item.w;
const top = (p: Put): number => p.y + p.item.h;

/** This function gives the distance that `upper` can fall before it touches an item of `lower`, and the last item that it touches. */
function fall(upper: readonly Put[], lower: readonly Put[]): { by: number; on: Put | null; from: Put | null } {
  let by = Infinity;
  let on: Put | null = null;
  let from: Put | null = null;
  for (const s of upper) {
    for (const f of lower) {
      if (right(f) <= s.x + EPS || right(s) <= f.x + EPS) continue;
      const gap = s.y - top(f);
      if (gap < by - EPS || (gap <= by + EPS && on !== null && right(f) > right(on))) {
        on = f;
        from = s;
      }
      by = Math.min(by, gap);
    }
  }
  return { by, on, from };
}

/** This function gives the lowest line from `line` up where `w` fits between the items at the left side and the right edge. */
function seat(puts: readonly Put[], line: number, w: number, width: number): { x: number; y: number } {
  let y = line;
  for (;;) {
    let x = 0;
    let next = Infinity;
    for (const p of puts) {
      if (top(p) <= y + EPS) continue;
      x = Math.max(x, right(p));
      next = Math.min(next, top(p));
    }
    if (x + w <= width + EPS || next === Infinity) return { x, y };
    y = next;
  }
}

/**
 * This function packs a strip with the algorithm Reverse-Fit of Schiermeyer 1994. The proved bound is two times the optimum.
 * It throws a `RangeError` for an input that `sleatorRefusal` refuses.
 *
 * 1. The items wider than half the strip go in one stack. The other items take the order of height, tallest first.
 * 2. The first level above the stack takes items from the left. An item that does not fit there goes to the reverse level.
 * 3. The reverse level takes items from the right edge, with their tops on one line, until they cover half the width.
 * 4. The reverse level falls until one of its items touches an item of the first level.
 * 5. Does the last contact end in the left half? Then only the last item `s` touches there, and the other items fall more.
 * 6. The item `s` then moves to the left at its height, or it starts the next level when that level is below it.
 * 7. The other items go on levels by first fit. A level starts at the right side of the items that stand above its line.
 *
 * The function has no turns and no search. The trace has one stage, `REVERSE_FIT_STAGE`, with the count of the levels and the two falls.
 *
 * @example
 * ```ts
 * const { size } = reverseFit({ container: { fixed: "width", w: 10 }, items });
 * ```
 */
export function reverseFit(input: PackInput): PackOutput {
  const reason = sleatorRefusal(input);
  if (reason !== null) throw new RangeError(`reverseFit: ${reason}`);
  const width = input.container.w!;
  const middle = width / 2;
  const puts: Put[] = [];
  const put = (item: Item, x: number, y: number): Put => {
    const p = { item, x, y };
    puts.push(p);
    return p;
  };

  let floor = 0;
  for (const item of input.items) {
    if (item.w <= middle) continue;
    put(item, 0, floor);
    floor += item.h;
  }
  const rest = input.items.filter((item) => item.w <= middle).sort((a, b) => b.h - a.h);

  // The first level and the reverse level.
  const first: Put[] = [];
  const reverse: Put[] = [];
  let used = 0;
  let back = 0;
  let line = 0;
  let next = 0;
  for (; next < rest.length && back < middle; next++) {
    const item = rest[next]!;
    if (used + item.w <= width) {
      first.push(put(item, used, floor));
      used += item.w;
      continue;
    }
    if (reverse.length === 0) line = floor + rest[0]!.h + item.h;
    back += item.w;
    reverse.push(put(item, width - back, line - item.h));
  }

  let fell = 0;
  let fellMore = 0;
  if (reverse.length > 0) {
    // The first item of the reverse level does not fit beside the first level, so it is above an item of that level.
    const { by, on, from } = fall(reverse, first);
    for (const p of reverse) p.y -= by;
    line -= by;
    fell = by;
    const others = reverse.filter((p) => p !== from);
    if (right(on!) < middle && others.length > 0) {
      const more = fall(others, first).by;
      const down = Math.min(more, others.reduce((least, p) => Math.min(least, p.y - floor), Infinity));
      for (const p of others) p.y -= down;
      line -= down;
      fellMore = down;
      // An item that stays at its height starts below the line. An item above the line goes down to it.
      if (from!.y > line) Object.assign(from!, seat(first, line, from!.item.w, width));
      else from!.x = seat(first, from!.y, from!.item.w, width).x;
    }
  }

  // The levels from the third one up.
  const levels: { y: number; x: number; h: number }[] = [];
  for (; next < rest.length; next++) {
    const item = rest[next]!;
    let level = levels.find((l) => l.x + item.w <= width);
    if (level === undefined) {
      const last = levels.at(-1);
      const start = seat(puts, last === undefined ? (reverse.length > 0 ? line : floor) : last.y + last.h, item.w, width);
      level = { ...start, h: item.h };
      levels.push(level);
    }
    put(item, level.x, level.y);
    level.x += item.w;
  }

  const places = new Map(puts.map((p): [string, Placement] => [p.item.id, { id: p.item.id, x: p.x, y: p.y }]));
  return {
    placements: input.items.map((item) => places.get(item.id)!),
    overflow: [],
    size: { w: width, h: puts.reduce((most, p) => Math.max(most, top(p)), 0) },
    moved: [],
    trace: [{ id: REVERSE_FIT_STAGE, measures: { "level.count": levels.length + (first.length > 0 ? 1 : 0) + (reverse.length > 0 ? 1 : 0), "fall.first": fell, "fall.more": fellMore } }],
  };
}
