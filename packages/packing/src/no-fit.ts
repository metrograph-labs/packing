// No-fit polygons by Minkowski sums (idea S13 of the survey). Each pair of convex parts gives one convex sum, and the union of the sums is the no-fit polygon.
// The union keeps the parts of each side that are outside all other sums, and it joins them into rings.

import { EPS, pointInRings, type Ring } from "@mark1russell7/layout-contract";
import type { Region } from "./contract.ts";
import { convexParts, minkowskiSum, reflected, type Corner } from "./convex.ts";

/** A line segment with its two ends */
export type Segment = readonly [Corner, Corner];

/**
 * The no-fit polygon of a fixed shape and a moving shape. A place is the place of the moving shape less the place of the fixed shape.
 * The two shapes overlap at each place inside the no-fit polygon. They touch at a place on its border.
 */
export interface NoFit {
  /** The convex sums, one for each pair of convex parts. Their union is the no-fit polygon, and `insideNoFit` reads them. */
  readonly parts: readonly Ring[];
  /** The union as polygons. A hole is a set of places where the moving shape is free inside the fixed shape. */
  readonly outlines: readonly Extract<Region, { kind: "polygon" }>[];
  /** The segments of the exact fit: at such a place the moving shape touches on two opposite sides, and it does not overlap. No outline has them. */
  readonly slits: readonly Segment[];
  /** The single places of the exact fit, where the moving shape can move in no direction */
  readonly points: readonly Corner[];
}

/** One side of a convex sum as a half plane: the depth of a point is `c - a x - b y`. The normal has the length 1. */
type Plane = readonly [a: number, b: number, c: number];

/** One convex sum with its half planes and its box */
interface Sum {
  readonly ring: Ring;
  readonly planes: readonly Plane[];
  readonly box: readonly [number, number, number, number];
}

/** A range on a side, from 0 at its start to 1 at its end */
type Range = readonly [number, number];

/** This function gives a convex sum with its half planes. */
function sumOf(ring: Ring): Sum {
  const planes = ring.map(([x, y], i): Plane => {
    const [nx, ny] = ring[(i + 1) % ring.length]!;
    const length = Math.hypot(nx - x, ny - y);
    const [a, b] = [(ny - y) / length, (x - nx) / length];
    return [a, b, a * x + b * y];
  });
  const xs = ring.map((p) => p[0]);
  const ys = ring.map((p) => p[1]);
  return { ring, planes, box: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] };
}

/** This function gives the depth of a point in a convex sum. A point outside has a depth under 0. */
function depthIn(planes: readonly Plane[], x: number, y: number): number {
  let depth = Infinity;
  for (const [a, b, c] of planes) depth = Math.min(depth, c - a * x - b * y);
  return depth;
}

/** The relation of a side to a convex sum: the range inside it, or the range on one of its sides */
interface Cover {
  readonly range: Range;
  /** `inside`, or the direction of the side of the sum on the same line */
  readonly kind: "inside" | "same" | "opposite";
}

/** This function gives the part of a side that a convex sum covers. Two points nearer than `near` count as one point. */
function coverOf(p: Corner, q: Corner, sum: Sum, near: number): Cover | undefined {
  let lo = 0;
  let hi = 1;
  let kind: Cover["kind"] = "inside";
  for (const [a, b, c] of sum.planes) {
    const from = c - a * p[0] - b * p[1];
    const to = c - a * q[0] - b * q[1];
    if (Math.abs(from) <= near && Math.abs(to) <= near) {
      // The side of the sum goes in the direction -b, a
      kind = (q[0] - p[0]) * -b + (q[1] - p[1]) * a > 0 ? "same" : "opposite";
      continue;
    }
    if (from <= near && to <= near) return undefined;
    // An end on the line of a side is not a cut
    if (from < -near) lo = Math.max(lo, from / (from - to));
    if (to < -near) hi = Math.min(hi, from / (from - to));
  }
  return (hi - lo) * Math.hypot(q[0] - p[0], q[1] - p[1]) > near ? { range: [lo, hi], kind } : undefined;
}

/** This function gives the ranges between 0 and 1 that no covered range holds. A range of length 0 is a single point. */
function gaps(covered: readonly Range[]): Range[] {
  const free: Range[] = [];
  let at = 0;
  for (const [lo, hi] of [...covered].sort((a, b) => a[0] - b[0])) {
    if (lo >= at) free.push([at, lo]);
    at = Math.max(at, hi);
  }
  free.push([at, 1]);
  return free;
}

/** The pieces of the union border */
interface Pieces {
  readonly border: Segment[];
  readonly slits: Segment[];
  /** The places that can be a single place of the exact fit */
  readonly spots: Corner[];
}

/** This function gives the pieces of the sides of all sums that are outside all other sums. */
function piecesOf(sums: readonly Sum[], near: number): Pieces {
  const pieces: Pieces = { border: [], slits: [], spots: [] };
  sums.forEach((sum, i) => {
    sum.ring.forEach((p, k) => {
      const q = sum.ring[(k + 1) % sum.ring.length]!;
      const length = Math.hypot(q[0] - p[0], q[1] - p[1]);
      const at = (t: number): Corner => (t === 0 ? p : t === 1 ? q : [p[0] + t * (q[0] - p[0]), p[1] + t * (q[1] - p[1])]);
      const covered: Range[] = [];
      const facing: Range[] = [];
      const [x0, x1] = [Math.min(p[0], q[0]) - near, Math.max(p[0], q[0]) + near];
      const [y0, y1] = [Math.min(p[1], q[1]) - near, Math.max(p[1], q[1]) + near];
      sums.forEach((other, j) => {
        const [bx0, by0, bx1, by1] = other.box;
        if (i === j || bx0 > x1 || bx1 < x0 || by0 > y1 || by1 < y0) return;
        const cover = coverOf(p, q, other, near);
        if (cover === undefined) return;
        if (cover.kind === "opposite") facing.push(cover.range);
        // Of two sides on one line with one direction, the first one stays
        else if (cover.kind === "inside" || j < i) covered.push(cover.range);
      });
      for (const [lo, hi] of gaps(covered)) {
        if ((hi - lo) * length <= near) {
          pieces.spots.push(at(lo));
          continue;
        }
        const inGap = facing.map(([a, b]): Range => [Math.max(a, lo), Math.min(b, hi)]).filter(([a, b]) => (b - a) * length > near);
        for (const [a, b] of inGap) pieces.slits.push([at(a), at(b)]);
        for (const [a, b] of gaps(inGap.length === 0 ? [[-1, lo], [hi, 2]] : [[-1, lo], ...inGap, [hi, 2]])) if ((b - a) * length > near) pieces.border.push([at(a), at(b)]);
      }
    });
  });
  return pieces;
}

/** This function gives the distance between two points. */
const apart = (a: Corner, b: Corner): number => Math.hypot(a[0] - b[0], a[1] - b[1]);

/** This function gives the turn from one direction to the next, from more than -π to π. A turn to the left is above 0. */
function turnOf(from: Segment, to: Segment): number {
  const [ax, ay] = [from[1][0] - from[0][0], from[1][1] - from[0][1]];
  const [bx, by] = [to[1][0] - to[0][0], to[1][1] - to[0][1]];
  return Math.atan2(ax * by - ay * bx, ax * bx + ay * by);
}

/** This function joins the pieces of the border into rings. Where rings touch at a corner, it takes the turn that is most to the left. */
function ringsOf(border: readonly Segment[], near: number): Corner[][] {
  const open = new Set(border);
  const rings: Corner[][] = [];
  for (const first of border) {
    if (!open.delete(first)) continue;
    const ring: Corner[] = [first[0]];
    let last = first;
    while (open.size > 0) {
      const end = last[1];
      let next: Segment | undefined;
      // The start of the ring is a candidate too, so a ring closes at a corner that it shares with another ring
      for (const s of [first, ...open]) {
        const gap = apart(end, s[0]);
        if (gap <= near && (next === undefined || turnOf(last, s) > turnOf(last, next))) next = s;
      }
      if (next === undefined || next === first) break;
      open.delete(next);
      ring.push(next[0]);
      last = next;
    }
    rings.push(ring);
  }
  return rings;
}

/** This function removes each corner of a ring that is nearer than `near` to the line of its two neighbours. */
function straightened(ring: readonly Corner[], near: number): Corner[] {
  const out = [...ring];
  for (let i = 0; i < out.length && out.length > 3; ) {
    const a = out[(i + out.length - 1) % out.length]!;
    const [b, c] = [out[i]!, out[(i + 1) % out.length]!];
    const base = apart(a, c);
    const off = base === 0 ? 0 : Math.abs((c[0] - a[0]) * (b[1] - a[1]) - (c[1] - a[1]) * (b[0] - a[0])) / base;
    if (off <= near && (b[0] - a[0]) * (c[0] - b[0]) + (b[1] - a[1]) * (c[1] - b[1]) >= 0) out.splice(i, 1);
    else i++;
  }
  return out;
}

/** This function gives the signed area of a ring. */
function areaOf(ring: Ring): number {
  return ring.reduce((sum, [x, y], i) => sum + (x * ring[(i + 1) % ring.length]![1] - ring[(i + 1) % ring.length]![0] * y) / 2, 0);
}

/** This function puts each hole in the smallest outer ring around it. */
function polygonsOf(rings: readonly Corner[][], near: number): NoFit["outlines"] {
  const outer = rings
    .filter((ring) => areaOf(ring) > 0)
    .map((points) => ({ points, holes: [] as Corner[][] }))
    .sort((a, b) => areaOf(a.points) - areaOf(b.points));
  for (const hole of rings.filter((ring) => areaOf(ring) < 0)) {
    // The left side of each border piece is in the no-fit polygon, so this point is in the outer ring of the hole
    const [p, q] = [hole[0]!, hole[1]!];
    const step = (100 * near) / apart(p, q);
    const x = (p[0] + q[0]) / 2 - step * (q[1] - p[1]);
    const y = (p[1] + q[1]) / 2 + step * (q[0] - p[0]);
    outer.find((o) => pointInRings(x, y, [o.points]))?.holes.push(hole);
  }
  return outer.map(({ points, holes }) => (holes.length === 0 ? { kind: "polygon", points } : { kind: "polygon", points, holes }));
}

/** This function removes the segments that are in the list a second time, in one of the two directions. */
function oneOfEach(slits: readonly Segment[], near: number): Segment[] {
  const out: Segment[] = [];
  for (const [a, b] of slits) {
    if (!out.some(([p, q]) => (apart(a, p) <= near && apart(b, q) <= near) || (apart(a, q) <= near && apart(b, p) <= near))) out.push([a, b]);
  }
  return out;
}

/** This function tells if a point is on a segment. */
function onSegment(p: Corner, [a, b]: Segment, near: number): boolean {
  const t = ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / apart(a, b) ** 2;
  const s = Math.min(1, Math.max(0, t));
  return apart(p, [a[0] + s * (b[0] - a[0]), a[1] + s * (b[1] - a[1])]) <= near;
}

/**
 * This function gives the no-fit polygon of two shapes at the turn that they have. Move the origin of `moving` over the plane, with `fixed` in its place.
 *
 * - It cuts each shape into convex parts with `convexParts`, and it adds each part of `fixed` to each part of `moving` turned by 180 degrees.
 * - The outlines are the union of these sums, with holes. The moving shape is free at each place in a hole.
 * - An exact fit has no area, so no outline shows it. The segments are in `slits` and the single places are in `points`.
 * - A curve is the polygon around it that `convexParts` gives. Thus a place outside the no-fit polygon is free for the true curve too.
 * - Two points nearer than one part in 10⁹ of the size of the sum count as one point.
 *
 * The cost is about the square of the count of the sums. Make the result one time for each pair of outlines, and use it at each place.
 */
export function noFit(fixed: Region, moving: Region): NoFit {
  const others = convexParts(moving).map(reflected);
  const parts = convexParts(fixed).flatMap((a) => others.map((b) => minkowskiSum(a, b)));
  const sums = parts.map(sumOf);
  const size = Math.max(0, ...sums.flatMap(({ box }) => box.map(Math.abs)));
  const near = size * 1e-9;
  const { border, slits, spots } = piecesOf(sums, near);
  const rings = ringsOf(border, near * 8)
    .map((ring) => straightened(ring, near))
    .filter((ring) => ring.length >= 3 && Math.abs(areaOf(ring)) > near * size);
  const lines = oneOfEach(slits, near * 8);
  const points: Corner[] = [];
  for (const p of spots) {
    if (sums.some((s) => depthIn(s.planes, p[0], p[1]) > near)) continue;
    if ([...border, ...lines].some((s) => onSegment(p, s, near * 8)) || points.some((q) => apart(p, q) <= near * 8)) continue;
    points.push(p);
  }
  return { parts, outlines: polygonsOf(rings, near), slits: lines, points };
}

/**
 * This function tells if the moving shape overlaps the fixed shape at a place. The place is deeper in a sum than the tolerance.
 * It gives the same answer as `shapesOverlap` for two shapes with no curve.
 */
export function insideNoFit(nofit: Pick<NoFit, "parts">, x: number, y: number, tolerance: number = EPS): boolean {
  return nofit.parts.some((ring) => depthIn(sumPlanes(ring), x, y) > tolerance);
}

/**
 * This function gives the depth of a place in the no-fit polygon: the largest depth in one of the convex sums. Outside of all sums it is 0.
 * With one sum it is the penetration depth, the shortest move that parts the two shapes. With more sums the shortest move is this long or longer.
 */
export function noFitDepth(nofit: Pick<NoFit, "parts">, x: number, y: number): number {
  let depth = 0;
  for (const ring of nofit.parts) depth = Math.max(depth, depthIn(sumPlanes(ring), x, y));
  return depth;
}

/** The half planes of the sums that `insideNoFit` read before */
const planesOfRing = new WeakMap<Ring, readonly Plane[]>();

/** This function gives the half planes of a ring, and it keeps them for the next question. */
function sumPlanes(ring: Ring): readonly Plane[] {
  let planes = planesOfRing.get(ring);
  if (planes === undefined) planesOfRing.set(ring, (planes = sumOf(ring).planes));
  return planes;
}
