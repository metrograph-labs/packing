// The ways to give the items to the parts of roadmap item k43 (docs/PACKER.md, "The items of each part").
// A split gives the parts of the free space, and an `Assign` gives each item a part before a placement strategy packs the parts. No default uses it.

import { marginOf, turnItem, type Item, type PackInput, type PackOutput, type Placement } from "./contract.ts";
import { buildFrame, byRank, extentOf } from "./frame.ts";
import type { Part, Split } from "./split.ts";
import type { PackContext, Strategy } from "./strategy.ts";

/** The options of an `Assign`. */
export interface AssignOptions {
  /** The space between two items. */
  readonly gap?: number;
  /** The share of the area of a part that the items can fill, more than 0. The default is `0.85`. A lower share leaves fewer items for the repair, and more parts half empty. */
  readonly fill?: number;
}

/** A way to give items to parts. It is the stage before the placement. */
export interface Assign {
  readonly id: string;
  /** This method gives the items of each part, by the id of the part. An item that no part can hold is in no list. */
  assign(items: readonly Item[], parts: readonly Part[], options?: AssignOptions): Map<string, Item[]>;
}

/** The width, the height and the area that an item takes from a part, with its margin and the gap. */
interface Need {
  readonly item: Item;
  readonly w: number;
  readonly h: number;
  readonly area: number;
}

/** This function gives the need of an item. */
function needOf(item: Item, gap: number): Need {
  const m = marginOf(item);
  const w = item.w + m.left + m.right;
  const h = item.h + m.top + m.bottom;
  return { item, w, h, area: (w + gap) * (h + gap) };
}

/** This function tells if the sides of an item fit a part. */
function fits(need: Need, part: Part): boolean {
  return (need.w <= part.w && need.h <= part.h) || (need.item.turnable === true && need.h <= part.w && need.w <= part.h);
}

/** This function gives the area that the items can fill in a part. A free side gives `Infinity`. */
function roomOf(part: Part, { gap = 0, fill = 0.85 }: AssignOptions): number {
  if (!(fill > 0)) throw new RangeError(`An assignment needs a fill of more than 0, not ${fill}`);
  return (part.w + gap) * (part.h + gap) * fill;
}

/** This function gives the empty lists of the parts. */
function listsOf(parts: readonly Part[]): Map<string, Item[]> {
  return new Map(parts.map((part): [string, Item[]] => [part.id, []]));
}

/**
 * The assignment `reading-greedy`: each item in the reading order goes to the first part that has room for its area and its sides.
 * A small item can go back to an earlier part, so the parts are full but the order can break.
 */
export const readingGreedy: Assign = {
  id: "reading-greedy",
  assign(items, parts, options = {}) {
    const lists = listsOf(parts);
    const room = parts.map((part) => roomOf(part, options));
    for (const need of byRank(items).map((item) => needOf(item, options.gap ?? 0))) {
      const at = parts.findIndex((part, p) => fits(need, part) && need.area <= room[p]!);
      if (at < 0) continue;
      room[at]! -= need.area;
      lists.get(parts[at]!.id)!.push(need.item);
    }
    return lists;
  },
};

/**
 * The assignment `bin-assignment`: the parts are bins, and each item goes to the part with the least room left, from the largest item.
 * It is the rule best fit decreasing of bin packing, on the areas. A part with a free side has room without a limit, so it gets only the items that no other part can hold.
 * The items of each part keep the reading order, but the parts do not.
 */
export const binAssignment: Assign = {
  id: "bin-assignment",
  assign(items, parts, options = {}) {
    const room = parts.map((part) => roomOf(part, options));
    const needs = byRank(items).map((item) => needOf(item, options.gap ?? 0));
    const owner = new Map<Item, string>();
    for (const need of needs.toSorted((a, b) => b.area - a.area)) {
      let best = -1;
      for (const [p, part] of parts.entries()) if (fits(need, part) && need.area <= room[p]! && (best < 0 || room[p]! < room[best]!)) best = p;
      if (best < 0) continue;
      room[best]! -= need.area;
      owner.set(need.item, parts[best]!.id);
    }
    const lists = listsOf(parts);
    for (const { item } of needs) {
      const id = owner.get(item);
      if (id !== undefined) lists.get(id)!.push(item);
    }
    return lists;
  },
};

/**
 * The assignment `order-flow`: the reading order flows through the parts, so no item goes to a part before the part of an earlier item.
 *
 * A dynamic program gives each part one run of the reading order. An item can stay out of the runs when no part of the flow can hold it.
 * The result has the least area out of the runs, and then the least area in the parts with a free side. The cost is the count of the parts times the square of the count of the items.
 */
export const orderFlow: Assign = {
  id: "order-flow",
  assign(items, parts, options = {}) {
    const needs = byRank(items).map((item) => needOf(item, options.gap ?? 0));
    const n = needs.length;
    // `best[i]` is the least cost of the first `i` items: the area out of the runs, and the area in the free parts
    let best: { out: number; open: number }[] = [{ out: 0, open: 0 }];
    for (const need of needs) best.push({ out: best.at(-1)!.out + need.area, open: 0 });
    const less = (a: { out: number; open: number }, b: { out: number; open: number }): boolean => a.out < b.out || (a.out === b.out && a.open < b.open);
    const from: Int32Array[] = [];
    for (const part of parts) {
      const room = roomOf(part, options);
      const open = room === Number.POSITIVE_INFINITY;
      const next = [...best];
      // The start of the run of this part that ends before item `i`: -1 for no run, and -2 for an item out of the runs
      const start = new Int32Array(n + 1).fill(-1);
      for (let i = 0; i < n; i += 1) {
        let area = 0;
        for (let j = i; j < n; j += 1) {
          const need = needs[j]!;
          area += need.area;
          if (!fits(need, part) || area > room) break;
          const cost = { out: best[i]!.out, open: best[i]!.open + (open ? area : 0) };
          // On a tie, the shorter run of this part wins, so the earlier parts get more items
          const old = next[j + 1]!;
          if (less(cost, old) || (start[j + 1]! >= 0 && !less(old, cost))) {
            next[j + 1] = cost;
            start[j + 1] = i;
          }
        }
      }
      for (let i = 1; i <= n; i += 1) {
        const cost = { out: next[i - 1]!.out + needs[i - 1]!.area, open: next[i - 1]!.open };
        if (less(cost, next[i]!)) {
          next[i] = cost;
          start[i] = -2;
        }
      }
      best = next;
      from.push(start);
    }
    const lists = listsOf(parts);
    let end = n;
    for (let p = parts.length - 1; p >= 0; p -= 1) {
      while (end > 0 && from[p]![end] === -2) end -= 1;
      const start = from[p]![end]!;
      if (start < 0) continue;
      lists.set(parts[p]!.id, needs.slice(start, end).map((need) => need.item));
      end = start;
    }
    return lists;
  },
};

/** The assignments of this module, by id. */
export const ASSIGNS: Readonly<Record<string, Assign>> = Object.freeze({ [readingGreedy.id]: readingGreedy, [binAssignment.id]: binAssignment, [orderFlow.id]: orderFlow });

/**
 * This function packs an input through a split and an assignment.
 *
 * 1. The split gives the parts, and the assignment gives each part its items.
 * 2. Each part, in the order of the split, packs its items with `place`. An item that did not fit goes to the next part, after the items of that part.
 * 3. An item with no place then tries each part again, together with the items that are there. The part takes it only when each item of the part keeps a place.
 * 4. An item that still has no place goes to the overflow.
 *
 * `packParts` gives the items to the parts with the packer itself: each part gets each item that is left. This function decides before the first pack.
 * The trace has the stage `assign:<id>`. The function throws a `RangeError` for an input with `pairGaps`, as `packParts` does.
 */
export function packAssigned(input: PackInput, split: Split, assign: Assign, place: Strategy, options: unknown, context: PackContext, assignOptions: Omit<AssignOptions, "gap"> = {}): PackOutput {
  const parts = split.split(input);
  if (parts.length === 1 && parts[0]!.whole === true) return place.pack(input, options, context);
  if (parts.some((p) => p.whole === true)) throw new RangeError(`The split "${split.id}" gives a whole part with other parts.`);
  if ((input.pairGaps ?? []).length > 0) throw new RangeError("packAssigned does not take an input with pairGaps.");

  const fixed: Placement[] = [];
  const free: Item[] = [];
  for (const item of input.items) {
    if (item.locked === true && item.x !== undefined && item.y !== undefined) fixed.push({ id: item.id, x: item.x, y: item.y });
    else free.push(item);
  }
  const gap = input.gap ?? 0;
  const lists = assign.assign(free, parts, { ...assignOptions, gap });
  const pack = (part: Part, items: readonly Item[]): PackOutput => place.pack({ container: Number.isFinite(part.h) ? { w: part.w, h: part.h, fixed: "size" } : { w: part.w, fixed: "width" }, items, gap }, options, context);

  const given = new Set([...lists.values()].flat());
  let left: Item[] = [];
  const state = parts.map((part) => {
    const items = [...lists.get(part.id)!, ...left];
    if (items.length === 0) return { part, items, placements: [] as readonly Placement[] };
    const { placements } = pack(part, items);
    const taken = new Set(placements.map((p) => p.id));
    left = items.filter((item) => !taken.has(item.id));
    return { part, items: items.filter((item) => taken.has(item.id)), placements };
  });
  left.push(...free.filter((item) => !given.has(item)));
  let repaired = 0;
  for (const own of state) {
    if (left.length === 0) break;
    const again = left.filter((item) => fits(needOf(item, gap), own.part));
    if (again.length === 0) continue;
    const { placements } = pack(own.part, [...own.items, ...again]);
    const taken = new Set(placements.map((p) => p.id));
    if (!own.items.every((item) => taken.has(item.id))) continue;
    own.items = [...own.items, ...again.filter((item) => taken.has(item.id))];
    own.placements = placements;
    repaired += again.length;
    left = left.filter((item) => !taken.has(item.id));
    repaired -= again.filter((item) => !taken.has(item.id)).length;
  }

  const placements = [...fixed, ...state.flatMap(({ part, placements: own }) => own.map((p) => ({ ...p, x: p.x + part.x, y: p.y + part.y })))];
  const frame = buildFrame(input);
  const { right, bottom } = extentOf(input, placements, [], frame.bounds, frame.inset, turnItem);
  return {
    placements,
    overflow: left.map((item) => item.id),
    size: { w: Number.isFinite(frame.bounds.w) ? frame.bounds.w : right, h: Number.isFinite(frame.bounds.h) ? frame.bounds.h : bottom },
    moved: [],
    trace: [{ id: `assign:${assign.id}`, measures: { "pack.split.parts": parts.length, "pack.split.used": state.filter((s) => s.placements.length > 0).length, "pack.assign.repaired": repaired } }],
  };
}
