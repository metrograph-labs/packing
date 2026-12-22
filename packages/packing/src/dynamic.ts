// The dynamic packing of roadmap item k30 (docs/PACKER.md, "Boxes that come and go"): each new box takes the first free place, and the boxes that are there stay.
// The model is the dynamic bin packing of Coffman 1983, with a place in a rectangle in the role of a bin. No default uses it.

import { boundsOf } from "@mark1russell7/layout-contract";
import { RECORD_EPS, marginOf, type Item, type PackInput, type PackOutput, type Placement } from "./contract.ts";
import type { Blocked } from "./pin.ts";

/** The id of the stage in the trace of `dynamicPack`. */
export const DYNAMIC_STAGE = "dynamic";

/** One event of a dynamic packing: a box comes, or the box with an id goes. */
export type DynamicEvent = { readonly add: Item } | { readonly remove: string };

/** The state of a dynamic packing: the boxes that are there, and their layout. */
export interface DynamicState {
  /** The input with the items that are in the packing. */
  readonly input: PackInput;
  /** The layout of these items. */
  readonly output: PackOutput;
}

/** The result of `dynamicPack`. */
export interface DynamicResult extends DynamicState {
  /** The largest height of the layout after any event. */
  readonly peak: number;
  /** The largest area of the boxes that are there at one time, divided by the width. No packer has a smaller peak. */
  readonly peakBound: number;
}

/** This function gives the reason that `dynamicStep` refuses an input, or `null` when it accepts the input. */
export function dynamicRefusal(input: PackInput): string | null {
  const { container } = input;
  if (container.fixed !== "width" && container.fixed !== "size") return "the container has no fixed width";
  if (!(container.w !== undefined && container.w > 0) || !Number.isFinite(container.w)) return "the container needs a positive finite width";
  if (container.fixed === "size" && !(container.h !== undefined && container.h > 0)) return "the container needs a positive height";
  if (container.shape !== undefined) return "the container has a shape";
  if ((container.inset ?? 0) !== 0) return "the container has an inset";
  if ((input.pairGaps?.length ?? 0) > 0) return "the input has pair gaps";
  for (const item of input.items) {
    const reason = itemRefusal(item);
    if (reason !== null) return reason;
  }
  return null;
}

/** This function gives the reason that the method refuses an item, or `null`. */
function itemRefusal(item: Item): string | null {
  if (!(item.w > 0 && item.h > 0) || !Number.isFinite(item.w) || !Number.isFinite(item.h)) return `item ${item.id} needs positive finite sizes`;
  const m = marginOf(item);
  if (m.top !== 0 || m.right !== 0 || m.bottom !== 0 || m.left !== 0) return `item ${item.id} has a margin`;
  return item.shape === undefined ? null : `item ${item.id} has a shape`;
}

/** This function gives the lowest place of a box, and of those places the leftmost one, or `undefined` when the box has no place. A place starts at a side of the container or at an edge of a taken rectangle. */
function firstPlace(item: Item, taken: readonly Blocked[], gap: number, w: number, h: number): { x: number; y: number } | undefined {
  const xs = [0, ...taken.map((b) => b.x + b.w + gap)].filter((x) => x >= 0 && x + item.w <= w + RECORD_EPS).toSorted((a, b) => a - b);
  const ys = [0, ...taken.map((b) => b.y + b.h + gap)].filter((y) => y >= 0 && y + item.h <= h + RECORD_EPS).toSorted((a, b) => a - b);
  for (const y of ys) {
    const near = taken.filter((b) => y < b.y + b.h + gap - RECORD_EPS && b.y < y + item.h + gap - RECORD_EPS);
    const x = xs.find((at) => near.every((b) => at >= b.x + b.w + gap - RECORD_EPS || b.x >= at + item.w + gap - RECORD_EPS));
    if (x !== undefined) return { x, y };
  }
  return undefined;
}

/**
 * This function applies one event to a dynamic packing, and gives the new state. It does not change its arguments.
 *
 * - A new box takes the lowest free place, and of those places the leftmost one. It goes around the obstacles and the boxes that are there.
 * - No box that is there moves. The place of a box that goes is free for the next box.
 * - A box with no place in a container of a fixed size goes to the overflow. It stays there until a `remove` takes it out.
 *
 * @throws RangeError for an input that `dynamicRefusal` refuses, for a new box with a known id, and for a `remove` of an unknown id.
 */
export function dynamicStep(state: DynamicState, event: DynamicEvent): DynamicState {
  const { input, output } = state;
  const reason = dynamicRefusal(input);
  if (reason !== null) throw new RangeError(`dynamicStep: ${reason}`);
  let items: readonly Item[];
  let placements: readonly Placement[] = output.placements;
  let overflow = output.overflow;
  if ("add" in event) {
    const item = event.add;
    const bad = itemRefusal(item);
    if (bad !== null) throw new RangeError(`dynamicStep: ${bad}`);
    if (input.items.some((i) => i.id === item.id)) throw new RangeError(`dynamicStep: the item ${item.id} is there already`);
    const byId = new Map(input.items.map((i) => [i.id, i] as const));
    const taken: Blocked[] = (input.obstacles ?? []).map((o) => boundsOf(o.region));
    for (const p of placements) taken.push({ x: p.x, y: p.y, w: byId.get(p.id)!.w, h: byId.get(p.id)!.h });
    const place = firstPlace(item, taken, input.gap ?? 0, input.container.w!, input.container.fixed === "size" ? input.container.h! : Number.POSITIVE_INFINITY);
    items = [...input.items, item];
    if (place === undefined) overflow = [...overflow, item.id];
    else placements = [...placements, { id: item.id, ...place }];
  } else {
    if (!input.items.some((i) => i.id === event.remove)) throw new RangeError(`dynamicStep: the item ${event.remove} is not there`);
    items = input.items.filter((i) => i.id !== event.remove);
    placements = placements.filter((p) => p.id !== event.remove);
    overflow = overflow.filter((id) => id !== event.remove);
  }
  const sizes = new Map(items.map((i) => [i.id, i.h] as const));
  const h = input.container.fixed === "size" ? input.container.h! : placements.reduce((most, p) => Math.max(most, p.y + sizes.get(p.id)!), 0);
  return { input: { ...input, items }, output: { placements, overflow, size: { w: input.container.w!, h }, moved: [] } };
}

/**
 * This function applies a list of events to an empty container, one after another, with `dynamicStep`. The items of `input` come first, in their order.
 * The result has the last state, the largest height and a lower bound of that height for each packer.
 *
 * @example
 * ```ts
 * const { output, peak } = dynamicPack({ container: { fixed: "width", w: 10 }, items: [] }, [{ add: a }, { add: b }, { remove: "a" }, { add: c }]);
 * ```
 */
export function dynamicPack(input: PackInput, events: readonly DynamicEvent[]): DynamicResult {
  const width = input.container.w ?? 0;
  let state: DynamicState = { input: { ...input, items: [] }, output: { placements: [], overflow: [], size: { w: width, h: 0 }, moved: [] } };
  let peak = 0;
  let live = 0;
  let largest = 0;
  for (const event of [...input.items.map((add) => ({ add })), ...events]) {
    state = dynamicStep(state, event);
    peak = Math.max(peak, state.output.placements.length === 0 ? 0 : state.output.size.h);
    live = state.input.items.reduce((sum, i) => sum + (state.output.overflow.includes(i.id) ? 0 : i.w * i.h), 0);
    largest = Math.max(largest, live);
  }
  const peakBound = width === 0 ? 0 : largest / width;
  const trace = [{ id: DYNAMIC_STAGE, measures: { "pack.dynamic.events": input.items.length + events.length, "pack.dynamic.peak": peak, "pack.dynamic.peakBound": peakBound } }];
  return { input: state.input, output: { ...state.output, trace }, peak, peakBound };
}
