// The Steinberg strip packer of roadmap item k52 (docs/PACKER.md, "Reverse-Fit and Steinberg"): a baseline with a proved bound.
// No default uses it.

import type { PackInput, PackOutput, Placement } from "./contract.ts";
import { sleatorRefusal } from "./sleator.ts";

/** The id of the trace stage of `steinbergStrip`. */
export const STEINBERG_STAGE = "steinberg";

/** The part of a value that rounding can take. */
const SLACK = 1e-11;

/** A rectangle: its index, its side along the region and its other side. */
interface Piece {
  readonly i: number;
  readonly a: number;
  readonly b: number;
}

/** A place of a piece in its region. */
interface Spot {
  readonly i: number;
  readonly x: number;
  readonly y: number;
}

/** A smaller region with the pieces that it takes. */
interface Part {
  readonly pieces: readonly Piece[];
  readonly x: number;
  readonly y: number;
  readonly u: number;
  readonly v: number;
}

/** The result of one step: the pieces that have a place, and the regions that stay. */
interface Step {
  readonly spots: readonly Spot[];
  readonly parts: readonly Part[];
}

const areaOf = (pieces: readonly Piece[]): number => pieces.reduce((sum, p) => sum + p.a * p.b, 0);
const most = (values: readonly number[]): number => values.reduce((a, b) => Math.max(a, b), 0);
const atMost = (a: number, b: number, scale: number): boolean => a <= b + SLACK * scale;

/** This function stacks the wide pieces at the bottom, and it puts the pieces too tall for the rest at the top right (procedure 1). */
function stackWide(pieces: readonly Piece[], u: number, v: number): Step | null {
  const wide = pieces.filter((p) => p.a >= u / 2).sort((p, q) => q.a - p.a);
  if (wide.length === 0) return null;
  const spots: Spot[] = [];
  let y = 0;
  for (const p of wide) {
    spots.push({ i: p.i, x: 0, y });
    y += p.b;
  }
  const rest: Piece[] = [];
  let x = u;
  for (const p of pieces.filter((q) => q.a < u / 2).sort((q, r) => r.b - q.b)) {
    if (atMost(p.b, v - y, v)) {
      rest.push(p);
      continue;
    }
    x -= p.a;
    spots.push({ i: p.i, x, y: v - p.b });
  }
  return { spots, parts: [{ pieces: rest, x: 0, y, u: x, v: v - y }] };
}

/** This function puts two large pieces in one stack at the left side (procedure 2). */
function stackTwo(pieces: readonly Piece[], area: number, u: number, v: number): Step | null {
  const large = pieces.filter((p) => p.a >= u / 4 && p.b >= v / 4).sort((p, q) => q.a - p.a);
  for (let i = 0; i < large.length; i++) {
    for (let k = i + 1; k < large.length; k++) {
      const [p, q] = [large[i]!, large[k]!];
      if (!atMost(2 * (area - p.a * p.b - q.a * q.b), (u - p.a) * v, u * v)) continue;
      return {
        spots: [{ i: p.i, x: 0, y: 0 }, { i: q.i, x: 0, y: p.b }],
        parts: [{ pieces: pieces.filter((r) => r !== p && r !== q), x: p.a, y: 0, u: u - p.a, v }],
      };
    }
  }
  return null;
}

/** This function cuts the region in two, with the wide pieces in the first part (procedure 3). */
function cutTwo(pieces: readonly Piece[], area: number, u: number, v: number): Step | null {
  const order = [...pieces].sort((p, q) => q.a - p.a);
  let sum = 0;
  for (let m = 1; m < order.length; m++) {
    sum += order[m - 1]!.a * order[m - 1]!.b;
    if (!atMost(area - (u * v) / 4, sum, u * v) || !atMost(sum, (3 * u * v) / 8, u * v) || !atMost(order[m]!.a, u / 4, u)) continue;
    const u1 = Math.max(u / 2, (2 * sum) / v);
    return {
      spots: [],
      parts: [
        { pieces: order.slice(0, m), x: 0, y: 0, u: u1, v },
        { pieces: order.slice(m), x: u1, y: 0, u: u - u1, v },
      ],
    };
  }
  return null;
}

/** This function puts one piece of a large area at the corner (procedure 0). */
function placeOne(pieces: readonly Piece[], area: number, u: number, v: number): Step | null {
  const p = pieces.find((q) => atMost(area - (u * v) / 4, q.a * q.b, u * v));
  if (p === undefined) return null;
  return { spots: [{ i: p.i, x: 0, y: 0 }], parts: [{ pieces: pieces.filter((q) => q !== p), x: p.a, y: 0, u: u - p.a, v }] };
}

/** This function does one step along the width, or `null` when no procedure applies in that direction. */
function stepAlong(pieces: readonly Piece[], u: number, v: number): Step | null {
  const wide = stackWide(pieces, u, v);
  if (wide !== null) return wide;
  if (pieces.some((p) => p.b >= v / 2)) return null;
  const area = areaOf(pieces);
  return stackTwo(pieces, area, u, v) ?? cutTwo(pieces, area, u, v) ?? placeOne(pieces, area, u, v);
}

/** This function does the same step with the two directions exchanged. */
function stepAcross(pieces: readonly Piece[], u: number, v: number): Step | null {
  const turned = ({ i, a, b }: Piece): Piece => ({ i, a: b, b: a });
  const step = stepAlong(pieces.map(turned), v, u);
  if (step === null) return null;
  return {
    spots: step.spots.map((s) => ({ i: s.i, x: s.y, y: s.x })),
    parts: step.parts.map((p) => ({ pieces: p.pieces.map(turned), x: p.y, y: p.x, u: p.v, v: p.u })),
  };
}

/**
 * This function gives the least height of a region of the width `u` that the theorem of Steinberg accepts for the pieces.
 *
 * The theorem accepts a region of the sides `u` and `v` when `2 * area <= u * v - max(0, 2a - u) * max(0, 2b - v)`.
 * The value `a` is the largest width, and `b` is the largest height. No side of a piece is more than its side of the region.
 */
export function steinbergHeight(sizes: readonly { readonly w: number; readonly h: number }[], u: number): number {
  const a = most(sizes.map((s) => s.w));
  const b = most(sizes.map((s) => s.h));
  const area = sizes.reduce((sum, s) => sum + s.w * s.h, 0);
  const over = Math.max(0, 2 * a - u);
  const plain = (2 * area) / u;
  return Math.max(b, plain >= 2 * b ? plain : (2 * area + 2 * over * b) / (u + over));
}

/**
 * This function packs a strip with the algorithm of Steinberg 1997. The proved bound is two times the larger of two values.
 * These values are the area over the width and the tallest item, so the bound is two times the optimum at most.
 * It throws a `RangeError` for an input that `sleatorRefusal` refuses.
 *
 * `steinbergHeight` gives the height of the region. Each step puts some items or cuts the region. Each smaller region meets the theorem again:
 *
 * 1. The items of half the width or more go in a stack. The items too tall for the rest go to the top right corner.
 * 2. Two items of a quarter of each side or more go in one stack at the left side.
 * 3. A cut makes two regions, with the wider items in the first one.
 * 4. One item of a large area goes to the corner.
 *
 * Each step also has a form with the two directions exchanged. The function has no turns, and it does not push the items together.
 * The trace has one stage, `STEINBERG_STAGE`, with the height of the region and the count of the steps.
 *
 * @example
 * ```ts
 * const { size } = steinbergStrip({ container: { fixed: "width", w: 10 }, items });
 * ```
 */
export function steinbergStrip(input: PackInput): PackOutput {
  const reason = sleatorRefusal(input);
  if (reason !== null) throw new RangeError(`steinbergStrip: ${reason}`);
  const { items } = input;
  const width = input.container.w!;
  const height = items.length === 0 ? 0 : steinbergHeight(items, width);
  const placements: Placement[] = items.map((item) => ({ id: item.id, x: 0, y: 0 }));
  const open: Part[] = [{ pieces: items.map((item, i) => ({ i, a: item.w, b: item.h })), x: 0, y: 0, u: width, v: height }];
  let steps = 0;
  for (let part = open.pop(); part !== undefined; part = open.pop()) {
    const { pieces, x, y, u, v } = part;
    if (pieces.length === 0) continue;
    const step = stepAlong(pieces, u, v) ?? stepAcross(pieces, u, v);
    if (step === null) throw new Error("steinbergStrip: no procedure applies, which the theorem excludes");
    steps++;
    for (const s of step.spots) placements[s.i] = { id: items[s.i]!.id, x: x + s.x, y: y + s.y };
    for (const p of step.parts) open.push({ ...p, x: x + p.x, y: y + p.y });
  }
  return {
    placements,
    overflow: [],
    size: { w: width, h: items.reduce((top, item, i) => Math.max(top, placements[i]!.y + item.h), 0) },
    moved: [],
    trace: [{ id: STEINBERG_STAGE, measures: { "region.height": height, "step.count": steps } }],
  };
}
