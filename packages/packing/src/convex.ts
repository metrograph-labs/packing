// The convex parts of a region, for the collision engine and for the no-fit polygons. A cut at each corner line gives
// trapezoids, and two trapezoids join while their union is convex. Each ring here has a positive area by the shoelace rule.

import { boundsOf, convexCorners, type Ring } from "@mark1russell7/layout-contract";
import { orient2dSign } from "@mark1russell7/predicates";
import type { Region } from "./contract.ts";

/** A corner of a ring */
export type Corner = readonly [number, number];

/** The count of the sides of the polygon that stands for a circle or an ellipse */
const CURVE_SIDES = 32;

/** This function gives two times the signed area of a ring. */
function doubleArea(ring: Ring): number {
  let sum = 0;
  for (const [i, [x, y]] of ring.entries()) {
    const [nx, ny] = ring[(i + 1) % ring.length]!;
    sum += x * ny - nx * y;
  }
  return sum;
}

/** This function gives a ring with no corner two times in sequence, and with a positive area. */
function cleanRing(ring: Ring): Corner[] {
  const out: Corner[] = ring.filter(([x, y], i) => {
    const [px, py] = ring[(i + ring.length - 1) % ring.length]!;
    return x !== px || y !== py;
  });
  return doubleArea(out) < 0 ? out.reverse() : out;
}

/** One side of a polygon, from its top corner to its bottom corner. A side on the x axis is not a `Slope`. */
interface Slope {
  readonly x0: number;
  readonly y0: number;
  readonly x1: number;
  readonly y1: number;
}

/** This function gives the x value of a side at a height between its two ends. The two ends are exact. */
function xAt(s: Slope, y: number): number {
  if (y === s.y0) return s.x0;
  if (y === s.y1) return s.x1;
  const x = s.x0 + ((y - s.y0) / (s.y1 - s.y0)) * (s.x1 - s.x0);
  return Math.min(Math.max(x, Math.min(s.x0, s.x1)), Math.max(s.x0, s.x1));
}

/** One convex part in work: its corners on the left and on the right, from the top to the bottom. It also has the last polygon side on the left and on the right. */
interface Chain {
  readonly left: Corner[];
  readonly right: Corner[];
  leftSlope: Slope;
  rightSlope: Slope;
}

/** This function tells if two corners are the same point. */
const same = (a: Corner, b: Corner): boolean => a[0] === b[0] && a[1] === b[1];

/** This function gives the ring of a chain. */
function ringOf(chain: Chain): Corner[] {
  return cleanRing([...chain.right, ...chain.left.toReversed()]);
}

/** This function tells if a chain stays convex with a next corner on each side. The same side of the polygon is always straight. */
function joins(chain: Chain, left: Slope, right: Slope, leftEnd: Corner, rightEnd: Corner): boolean {
  const l = chain.left;
  const r = chain.right;
  const straightLeft = chain.leftSlope === left;
  const straightRight = chain.rightSlope === right;
  const [la, lb] = [l.at(-2)!, l.at(-1)!];
  const [ra, rb] = [r.at(-2)!, r.at(-1)!];
  return (straightRight || orient2dSign(ra[0], ra[1], rb[0], rb[1], rightEnd[0], rightEnd[1]) >= 0) && (straightLeft || orient2dSign(leftEnd[0], leftEnd[1], lb[0], lb[1], la[0], la[1]) >= 0);
}

/** This function cuts a polygon with holes into convex parts, by the even-odd rule of the contract. */
function cutParts(rings: readonly Ring[]): Corner[][] {
  const slopes: Slope[] = [];
  const lines = new Set<number>();
  for (const ring of rings) {
    for (const [i, [x, y]] of ring.entries()) {
      const [nx, ny] = ring[(i + 1) % ring.length]!;
      lines.add(y);
      if (y < ny) slopes.push({ x0: x, y0: y, x1: nx, y1: ny });
      else if (ny < y) slopes.push({ x0: nx, y0: ny, x1: x, y1: y });
    }
  }
  const ys = [...lines].sort((a, b) => a - b);
  const parts: Corner[][] = [];
  let open: Chain[] = [];
  for (let k = 0; k + 1 < ys.length; k++) {
    const top = ys[k]!;
    const bottom = ys[k + 1]!;
    const across = slopes
      .filter((s) => s.y0 <= top && s.y1 >= bottom)
      .map((s) => ({ s, a: xAt(s, top), b: xAt(s, bottom) }))
      .sort((p, q) => p.a + p.b - (q.a + q.b));
    const next: Chain[] = [];
    for (let i = 0; i + 1 < across.length; i += 2) {
      const l = across[i]!;
      const r = across[i + 1]!;
      if (l.a === r.a && l.b === r.b) continue;
      const leftEnd: Corner = [l.b, bottom];
      const rightEnd: Corner = [r.b, bottom];
      const at = open.findIndex((c) => c.left.at(-1)![0] === l.a && c.right.at(-1)![0] === r.a && l.a < r.a && joins(c, l.s, r.s, leftEnd, rightEnd));
      if (at === -1) {
        next.push({ left: [[l.a, top], leftEnd], right: [[r.a, top], rightEnd], leftSlope: l.s, rightSlope: r.s });
        continue;
      }
      const chain = open.splice(at, 1)[0]!;
      // A side of the polygon that goes on through the line gets no corner on the line
      if (chain.leftSlope === l.s) chain.left.pop();
      if (chain.rightSlope === r.s) chain.right.pop();
      chain.left.push(leftEnd);
      chain.right.push(rightEnd);
      chain.leftSlope = l.s;
      chain.rightSlope = r.s;
      next.push(chain);
    }
    parts.push(...open.map(ringOf));
    open = next;
  }
  parts.push(...open.map(ringOf));
  return parts.filter((p) => p.length >= 3 && doubleArea(p) > 0);
}

/** This function gives a polygon with `CURVE_SIDES` sides around an ellipse. Each side touches the ellipse. */
function aroundEllipse(cx: number, cy: number, rx: number, ry: number): Corner[] {
  const grow = 1 / Math.cos(Math.PI / CURVE_SIDES);
  return Array.from({ length: CURVE_SIDES }, (_, i): Corner => {
    const angle = (2 * Math.PI * i) / CURVE_SIDES;
    return [cx + rx * grow * Math.cos(angle), cy + ry * grow * Math.sin(angle)];
  });
}

/**
 * This function gives the convex parts of a region. The parts have no common inside point, and their union is the region.
 *
 * - A rectangle and a convex polygon give one part. A concave polygon and a polygon with holes give trapezoids, joined while the union is convex.
 * - A circle and an ellipse give one polygon with 32 sides around the curve. It is larger than the curve by 0.5 % at most.
 * - A region with no area gives no part.
 *
 * The rings of a polygon do not cross. The function throws a `RangeError` for a number that is not finite.
 */
export function convexParts(region: Region): Corner[][] {
  if (region.kind === "polygon" && region.points.length < 3) return [];
  const b = boundsOf(region);
  if (![b.x, b.y, b.w, b.h].every(Number.isFinite)) throw new RangeError("The convex parts of a region need finite numbers.");
  if (!(b.w > 0 && b.h > 0)) return [];
  if (region.kind === "circle") return [aroundEllipse(region.cx, region.cy, region.r, region.r)];
  if (region.kind === "ellipse") return [aroundEllipse(region.cx, region.cy, region.rx, region.ry)];
  const convex = convexCorners(region);
  if (convex !== undefined) return [cleanRing(convex)];
  if (region.kind !== "polygon") return [];
  return cutParts([region.points, ...(region.holes ?? [])].map(cleanRing));
}

/** This function gives the index of the lowest corner of a ring by y, then by x. */
function firstCorner(ring: Ring): number {
  let best = 0;
  for (const [i, [x, y]] of ring.entries()) {
    const [bx, by] = ring[best]!;
    if (y < by || (y === by && x < bx)) best = i;
  }
  return best;
}

/**
 * This function gives the Minkowski sum of two convex rings with a positive area.
 * The sum holds each sum of a point of `a` and a point of `b`. The function merges the sides of the two rings by their direction. Two sides with the same direction make one side.
 */
export function minkowskiSum(a: Ring, b: Ring): Corner[] {
  const i0 = firstCorner(a);
  const j0 = firstCorner(b);
  const out: Corner[] = [];
  let i = 0;
  let j = 0;
  while (i < a.length || j < b.length) {
    const p = a[(i0 + i) % a.length]!;
    const q = b[(j0 + j) % b.length]!;
    out.push([p[0] + q[0], p[1] + q[1]]);
    const pn = a[(i0 + i + 1) % a.length]!;
    const qn = b[(j0 + j + 1) % b.length]!;
    const turn = i >= a.length ? -1 : j >= b.length ? 1 : (pn[0] - p[0]) * (qn[1] - q[1]) - (pn[1] - p[1]) * (qn[0] - q[0]);
    if (turn >= 0) i++;
    if (turn <= 0) j++;
  }
  return out.filter((c, k) => !same(c, out[(k + out.length - 1) % out.length]!));
}

/** This function gives a ring turned by 180 degrees around the origin. The area keeps its sign. */
export function reflected(ring: Ring): Corner[] {
  return ring.map(([x, y]) => [-x, -y] as const);
}
