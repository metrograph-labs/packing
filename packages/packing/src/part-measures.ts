// The measures of pack-around (roadmap item k44): the fill of each part of the free space, the slivers between the boxes,
// and the order breaks across the parts. `docs/MEASURES.md` defines them, in the section "Pack-around".

import { marginOf, RECORD_EPS, turnItem, type PackInput, type PackOutput } from "./contract.ts";
import { itemBoxesOf, type PartMeasureId } from "./measures.ts";
import type { SpaceRect } from "./space.ts";
import { freeBands } from "./split.ts";
import { UnsupportedCell } from "./strategy.ts";

/** The fill of one part of the free space. */
export interface PartFill {
  /** The id of the part: the index of its band and the index of the part. */
  readonly id: string;
  /** The area of the part, cut at the lower edge of the lowest place. */
  readonly area: number;
  /** The share of the area that the places of the items take, from 0 to 1. */
  readonly fill: number;
  /** The count of the boxes whose places have most of their area in this part. */
  readonly boxes: number;
}

/** The measures of pack-around for one layout. `partMeasures` gives them. The values are not rounded. */
export interface PartMeasures {
  readonly measures: Readonly<Record<PartMeasureId, number>>;
  /** The parts in reading order. A part below the lowest place is not in the list. */
  readonly parts: readonly PartFill[];
}

/** This function gives the area that two rectangles share. */
function sharedArea(a: SpaceRect, b: SpaceRect): number {
  const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
  const h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
  return w > 0 && h > 0 ? w * h : 0;
}

/** This function sorts numbers and drops the equal ones. */
const sortedSet = (values: readonly number[]): number[] => [...new Set(values)].sort((a, b) => a - b);

/** A step of a sweep: at `at`, the count of each cell from `from` to before `to` changes by `by`. */
interface Step {
  readonly at: number;
  readonly from: number;
  readonly to: number;
  readonly by: 1 | -1;
}

/** This function sorts the steps of a sweep. For equal places, a start comes before an end, so a count does not go to 0 and back. */
const inOrder = (steps: Step[]): Step[] => steps.sort((p, q) => p.at - q.at || q.by - p.by);

/**
 * This function gives the area of the empty region that a square of the side `given` can cover, with the square fully in the
 * region. The region is the rectangle from 0, 0 to `w`, `h` without the blockers. In morphology, it is the opening of the region by the square.
 *
 * - The corner of a square that touches no blocker stays out of each blocker grown to the left and to the top by the side.
 * - A sweep over y gives the free x-intervals of the corner for each slab. Each interval then covers a rectangle grown by the side.
 * - A second sweep gives the area of the union of these rectangles.
 */
export function openArea(w: number, h: number, blockers: readonly SpaceRect[], given: number): number {
  if (!(given > 0) || given > w || given > h) return 0;
  // A square as wide as the region has one place. The slack gives that place a width above 0, so a blocker can cut it.
  const side = Math.min(given, (1 - 1e-9) * Math.min(w, h));
  const cw = w - side;
  const ch = h - side;
  const grown: { x0: number; x1: number; y0: number; y1: number }[] = [];
  for (const b of blockers) {
    const x0 = Math.max(0, b.x - side);
    const x1 = Math.min(cw, b.x + b.w);
    const y0 = Math.max(0, b.y - side);
    const y1 = Math.min(ch, b.y + b.h);
    if (x1 > x0 && y1 > y0) grown.push({ x0, x1, y0, y1 });
  }
  const xs = sortedSet([0, cw, ...grown.flatMap((g) => [g.x0, g.x1])]);
  const ys = sortedSet([0, ch, ...grown.flatMap((g) => [g.y0, g.y1])]);
  const xAt = new Map(xs.map((x, i) => [x, i]));
  const enter = inOrder(grown.flatMap((g): Step[] => {
    const range = { from: xAt.get(g.x0)!, to: xAt.get(g.x1)! };
    return [{ at: g.y0, ...range, by: 1 }, { at: g.y1, ...range, by: -1 }];
  }));

  // The cells of the second sweep: the edges of the corner intervals, and the same edges moved by the side
  const ox = sortedSet([...xs, ...xs.map((x) => x + side)]);
  const oxAt = new Map(ox.map((x, i) => [x, i]));
  const cover: Step[] = [];
  const blocked = new Int32Array(xs.length);
  let next = 0;
  for (let j = 0; j + 1 < ys.length; j++) {
    const y0 = ys[j]!;
    const y1 = ys[j + 1]!;
    for (; next < enter.length && enter[next]!.at <= y0; next++) {
      const e = enter[next]!;
      for (let i = e.from; i < e.to; i++) blocked[i]! += e.by;
    }
    const add = (a: number, b: number): void => {
      const range = { from: oxAt.get(xs[a]!)!, to: oxAt.get(xs[b]! + side)! };
      cover.push({ at: y0, ...range, by: 1 }, { at: y1 + side, ...range, by: -1 });
    };
    let start = -1;
    for (let i = 0; i + 1 < xs.length; i++) {
      if (blocked[i] === 0) start = start < 0 ? i : start;
      else if (start >= 0) {
        add(start, i);
        start = -1;
      }
    }
    if (start >= 0) add(start, xs.length - 1);
  }

  inOrder(cover);
  const count = new Int32Array(ox.length);
  let width = 0;
  let area = 0;
  let y = 0;
  for (const c of cover) {
    area += width * (c.at - y);
    y = c.at;
    for (let i = c.from; i < c.to; i++) {
      const was = count[i]!;
      count[i] = was + c.by;
      if (was === 0) width += ox[i + 1]! - ox[i]!;
      else if (was + c.by === 0) width -= ox[i + 1]! - ox[i]!;
    }
  }
  return area;
}

/**
 * This function gives the measures of pack-around for one layout (roadmap item k44).
 *
 * - The parts are the free spans of `obstacle-cuts`: the bands between the edges of the obstacles and the locked items.
 * - The place of an item is its box with its margin, grown by half the gap on each side. Thus an exact tiling with a gap has the fill 1.
 * - The free area is the area of the parts, cut at the lower edge of the lowest place. The empty space below the last box is not waste.
 * - `pack.part.fill` is the area of the places in the parts divided by the free area. `parts` gives the fill of each part.
 * - `pack.slivers` is the empty area that is too narrow for a square with the smallest side of the places, divided by the free area.
 * - `pack.order.partBreaks` counts the steps of the rank order that go back to an earlier part.
 *
 * It gives `undefined` for an input that `obstacle-cuts` refuses, for an obstacle that is not a rectangle, and for an
 * output with no placed item. An input without obstacles has one part.
 *
 * @example
 * ```ts
 * const read = partMeasures(input, packWith("skyline", input));
 * read?.measures["pack.slivers"]; // the share of the free area that is too narrow for each placed item
 * ```
 */
export function partMeasures(input: PackInput, output: PackOutput): PartMeasures | undefined {
  let cut: ReturnType<typeof freeBands>;
  try {
    cut = freeBands(input);
  } catch (error) {
    if (error instanceof UnsupportedCell) return undefined;
    throw error;
  }
  const { frame, space, bands } = cut;
  if (!space.plain) return undefined;

  const half = (input.gap ?? 0) / 2;
  const places: (SpaceRect & { rank: number })[] = [];
  for (const b of itemBoxesOf(input, output)) {
    if (b.item.locked === true && b.item.x !== undefined && b.item.y !== undefined) continue;
    const m = marginOf(b.turned ? turnItem(b.item) : b.item);
    places.push({
      x: b.x - m.left - half - frame.ox,
      y: b.y - m.top - half - frame.oy,
      w: b.w + m.left + m.right + 2 * half,
      h: b.h + m.top + m.bottom + 2 * half,
      rank: b.rank,
    });
  }
  const bottom = Math.min(space.h, Math.max(0, ...places.map((p) => p.y + p.h)));
  const parts = bands.filter((b) => b.y < bottom).map((b) => ({ ...b, h: Math.min(b.h, bottom - b.y), used: 0, boxes: 0 }));
  const free = parts.reduce((sum, p) => sum + p.w * p.h, 0);
  if (!(free > 0)) return undefined;

  // The part of a place is the part with the largest area of it. The first part wins a tie.
  const partOf = places.map((place) => {
    let best = -1;
    let most = 0;
    for (const [i, part] of parts.entries()) {
      const area = sharedArea(place, part);
      part.used += area;
      if (area > most) [best, most] = [i, area];
    }
    if (best >= 0) parts[best]!.boxes++;
    return { rank: place.rank, part: best };
  });
  const steps = partOf.filter((p) => p.part >= 0).toSorted((a, b) => a.rank - b.rank);
  let breaks = 0;
  for (let i = 1; i < steps.length; i++) if (steps[i]!.part < steps[i - 1]!.part) breaks++;

  const used = parts.reduce((sum, p) => sum + p.used, 0);
  // The slack keeps a space with exactly the smallest side open, after the rounding of the positions
  const side = Math.min(...places.map((p) => Math.min(p.w, p.h))) - RECORD_EPS;
  const holes = frame.entries.filter((e) => e.rect.locked).map((e) => ({ x: e.rect.position.x, y: e.rect.position.y, w: e.rect.size.x, h: e.rect.size.y }));
  const open = openArea(space.w, bottom, [...holes, ...places], side);
  const share = (area: number): number => Math.min(1, Math.max(0, area / free));
  return {
    measures: {
      "pack.part.fill": share(used),
      "pack.slivers": share(free - used - open),
      "pack.order.partBreaks": breaks,
    },
    parts: parts.map((p, i) => ({ id: `band${p.band}.${i}`, area: p.w * p.h, fill: Math.min(1, p.used / (p.w * p.h)), boxes: p.boxes })),
  };
}
