// The phi-functions of roadmap item k99 (`docs/PACKER.md`, "Phi-functions", idea S10 of the survey). A phi-function of two shapes is
// above 0 when they are apart, 0 when they touch and below 0 when they overlap (Chernov 2010, Stoyan 2015). The forms here are
// normalized: a value of `g` or more also proves a distance of `g` or more. Each form comes from the convex pieces of the shapes.

import { boundsOf, convexCorners } from "@mark1russell7/layout-contract";
import type { Region } from "./contract.ts";

/** A point of a ring. */
type Spot = readonly [number, number];

/** A convex piece of a shape: a disc, or a ring with a positive area by the shoelace rule. */
export type PhiPiece = { readonly kind: "disc"; readonly x: number; readonly y: number; readonly r: number } | { readonly kind: "ring"; readonly points: readonly Spot[] };

/** The value of a phi-function, and its gradient by the move of the second shape. */
export interface PhiValue {
  value: number;
  gx: number;
  gy: number;
}

/** The phi-function of a pair of pieces for a move `dx`, `dy` of the second piece. It writes the value and the gradient to `out`. */
export type PiecePhi = (dx: number, dy: number, out: PhiValue) => void;

/** The half counts of the rational points on a quarter of a circle. Each point is exact to the rounding on each platform. */
const QUARTER = 6;

/** The share of the area of two pieces that their join can add. It is only for the rounding. */
const JOIN = 1e-12;

/** This function gives two times the signed area of a ring. */
function doubleArea(ring: readonly Spot[]): number {
  let sum = 0;
  for (let i = 0; i < ring.length; i++) {
    const [x, y] = ring[i]!;
    const [nx, ny] = ring[(i + 1) % ring.length]!;
    sum += x * ny - nx * y;
  }
  return sum;
}

/** This function gives the convex hull of some points, with no point inside a side. Its area is positive by the shoelace rule. */
function hullOf(points: readonly Spot[]): Spot[] {
  const sorted = points.toSorted((a, b) => a[0] - b[0] || a[1] - b[1]);
  const half = (list: readonly Spot[]): Spot[] => {
    const out: Spot[] = [];
    for (const p of list) {
      while (out.length > 1) {
        const [ax, ay] = out.at(-2)!;
        const [bx, by] = out.at(-1)!;
        if ((bx - ax) * (p[1] - ay) - (by - ay) * (p[0] - ax) > 0) break;
        out.pop();
      }
      out.push(p);
    }
    return out.slice(0, -1);
  };
  return [...half(sorted), ...half(sorted.toReversed())];
}

/** This function cuts a polygon with holes into trapezoids at the height of each corner, by the even-odd rule of the contract. */
function trapezoids(rings: readonly (readonly Spot[])[]): Spot[][] {
  const sides = rings.flatMap((ring) =>
    ring.map((a, i) => {
      const b = ring[(i + 1) % ring.length]!;
      return a[1] <= b[1] ? { a, b } : { a: b, b: a };
    }),
  );
  const xAt = ({ a, b }: { a: Spot; b: Spot }, y: number): number => (y === a[1] ? a[0] : y === b[1] ? b[0] : a[0] + ((y - a[1]) / (b[1] - a[1])) * (b[0] - a[0]));
  const lines = [...new Set(rings.flatMap((ring) => ring.map((p) => p[1])))].sort((p, q) => p - q);
  const out: Spot[][] = [];
  for (let k = 0; k + 1 < lines.length; k++) {
    const top = lines[k]!;
    const bottom = lines[k + 1]!;
    const across = sides
      .filter(({ a, b }) => a[1] <= top && b[1] >= bottom)
      .map((s) => [xAt(s, top), xAt(s, bottom)] as const)
      .sort((p, q) => p[0] + p[1] - (q[0] + q[1]));
    for (let i = 0; i + 1 < across.length; i += 2) {
      const [l, r] = [across[i]!, across[i + 1]!];
      const ring = hullOf([[l[0], top], [r[0], top], [r[1], bottom], [l[1], bottom]]);
      if (ring.length > 2 && doubleArea(ring) > 0) out.push(ring);
    }
  }
  return out;
}

/** This function joins rings while their hull has no more area than the two rings. Thus each joined ring is convex, and the union stays. */
function joined(rings: readonly Spot[][]): Spot[][] {
  const out = rings.slice();
  for (let i = 0; i < out.length; i++) {
    for (let j = i + 1; j < out.length; j++) {
      const hull = hullOf([...out[i]!, ...out[j]!]);
      const area = doubleArea(out[i]!) + doubleArea(out[j]!);
      if (doubleArea(hull) > area * (1 + JOIN)) continue;
      out[i] = hull;
      out.splice(j, 1);
      j = i;
    }
  }
  return out;
}

/** This function gives a polygon around an ellipse. Each side touches the ellipse, and no step uses an angle, so each platform gives the same bytes. */
function aroundEllipse(cx: number, cy: number, rx: number, ry: number): Spot[] {
  const touch: Spot[] = [];
  for (let k = 0; k < QUARTER; k++) {
    const t = k / QUARTER;
    touch.push([(1 - t * t) / (1 + t * t), (2 * t) / (1 + t * t)]);
  }
  const circle = [...touch, ...touch.map(([x, y]): Spot => [-y, x]), ...touch.map(([x, y]): Spot => [-x, -y]), ...touch.map(([x, y]): Spot => [y, -x])];
  // Two touch lines `p . q = 1` of the unit circle meet at `(p + q) / (1 + p . q)`.
  return circle.map((p, i): Spot => {
    const q = circle[(i + 1) % circle.length]!;
    const scale = 1 / (1 + p[0] * q[0] + p[1] * q[1]);
    return [cx + rx * (p[0] + q[0]) * scale, cy + ry * (p[1] + q[1]) * scale];
  });
}

/**
 * This function gives the convex pieces of a region. Their union is the region, and an ellipse gets a polygon of 24 sides around it.
 *
 * - A circle gives a disc. A rectangle, an ellipse and a convex polygon give one ring.
 * - A concave polygon or a polygon with holes gives trapezoids, joined while the join is convex.
 * - A region with no area gives no piece.
 */
export function phiPieces(region: Region): PhiPiece[] {
  if (region.kind === "circle") return region.r > 0 ? [{ kind: "disc", x: region.cx, y: region.cy, r: region.r }] : [];
  const b = boundsOf(region);
  if (!(b.w > 0 && b.h > 0)) return [];
  if (region.kind === "ellipse") return [{ kind: "ring", points: aroundEllipse(region.cx, region.cy, region.rx, region.ry) }];
  const convex = convexCorners(region);
  const rings = convex !== undefined ? [hullOf(convex)] : region.kind === "polygon" ? joined(trapezoids([region.points, ...(region.holes ?? [])])) : [];
  return rings.map((points): PhiPiece => ({ kind: "ring", points }));
}

/** This function gives the unit normals of a ring that go out, as `nx`, `ny` and the largest product of the ring with the normal. */
function sidesOf(points: readonly Spot[]): [number, number, number][] {
  return points.map(([x, y], i) => {
    const [ex, ey] = points[(i + 1) % points.length]!;
    const length = Math.sqrt((ex - x) ** 2 + (ey - y) ** 2);
    const nx = (ey - y) / length;
    const ny = (x - ex) / length;
    return [nx, ny, points.reduce((most, p) => Math.max(most, nx * p[0] + ny * p[1]), -Infinity)];
  });
}

/**
 * This function gives the phi-function of two rings: the largest separation over the normals of the sides of both rings.
 * The separation on a normal is linear in the move. Thus the phi-function is the largest of some planes, and the planes are ready before the solve.
 */
function ringRing(a: readonly Spot[], b: readonly Spot[]): PiecePhi {
  const planes: number[] = [];
  for (const [nx, ny, most] of sidesOf(a)) planes.push(nx, ny, b.reduce((least, p) => Math.min(least, nx * p[0] + ny * p[1]), Infinity) - most);
  for (const [nx, ny, most] of sidesOf(b)) planes.push(-nx, -ny, a.reduce((least, p) => Math.min(least, nx * p[0] + ny * p[1]), Infinity) - most);
  const table = Float64Array.from(planes);
  return (dx, dy, out) => {
    let best = -Infinity;
    let at = 0;
    for (let k = 0; k < table.length; k += 3) {
      const v = table[k]! * dx + table[k + 1]! * dy + table[k + 2]!;
      if (v > best) {
        best = v;
        at = k;
      }
    }
    out.value = best;
    out.gx = table[at]!;
    out.gy = table[at + 1]!;
  };
}

/** This function gives the phi-function of two discs: the distance of the centers less the two radii. */
function discDisc(x: number, y: number, r: number): PiecePhi {
  return (dx, dy, out) => {
    const px = x + dx;
    const py = y + dy;
    const d = Math.sqrt(px * px + py * py);
    out.value = d - r;
    // Two centers at one point push apart along x.
    out.gx = d > 0 ? px / d : 1;
    out.gy = d > 0 ? py / d : 0;
  };
}

/**
 * This function gives the phi-function of a ring and a disc: the signed distance of the center from the ring, less the radius.
 * The value `sign` is -1 when the ring is the second shape. The move of the disc then has the opposite sign.
 */
function ringDisc(points: readonly Spot[], x: number, y: number, r: number, sign: 1 | -1): PiecePhi {
  const sides = sidesOf(points);
  return (dx, dy, out) => {
    const cx = x + sign * dx;
    const cy = y + sign * dy;
    let inside = -Infinity;
    let near = Infinity;
    let gx = 0;
    let gy = 0;
    for (let k = 0; k < sides.length; k++) {
      const [nx, ny, most] = sides[k]!;
      const off = nx * cx + ny * cy - most;
      if (off <= 0) {
        if (near === Infinity && off > inside) {
          inside = off;
          gx = nx;
          gy = ny;
        }
        continue;
      }
      const [ax, ay] = points[k]!;
      const [bx, by] = points[(k + 1) % points.length]!;
      const ex = bx - ax;
      const ey = by - ay;
      const t = Math.min(1, Math.max(0, ((cx - ax) * ex + (cy - ay) * ey) / (ex * ex + ey * ey)));
      const px = cx - (ax + t * ex);
      const py = cy - (ay + t * ey);
      const d = Math.sqrt(px * px + py * py);
      if (d >= near) continue;
      near = d;
      gx = d > 0 ? px / d : nx;
      gy = d > 0 ? py / d : ny;
    }
    out.value = (near === Infinity ? inside : near) - r;
    out.gx = sign * gx;
    out.gy = sign * gy;
  };
}

/** This function gives the phi-function of two pieces. The first piece stays, and the second piece moves. */
export function piecePhi(a: PhiPiece, b: PhiPiece): PiecePhi {
  if (a.kind === "disc") return b.kind === "disc" ? discDisc(b.x - a.x, b.y - a.y, a.r + b.r) : ringDisc(b.points, a.x, a.y, a.r, -1);
  return b.kind === "disc" ? ringDisc(a.points, b.x, b.y, b.r, 1) : ringRing(a.points, b.points);
}

/**
 * This function gives the phi-function of two regions: the smallest phi-function over the pairs of their convex pieces.
 * The first region stays, and the second region moves by `dx` and `dy`.
 *
 * - A value above 0 tells that the regions are apart, 0 tells a touch, and a value below 0 tells an overlap.
 * - The value is at most the distance of the regions. Thus `phi(dx, dy) >= g` proves a gap of `g`.
 * - A region with no area does not overlap, so its value is `Infinity`.
 */
export function phiFunction(a: Region, b: Region): (dx: number, dy: number) => number {
  const pairs = phiPieces(a).flatMap((p) => phiPieces(b).map((q) => piecePhi(p, q)));
  const out: PhiValue = { value: 0, gx: 0, gy: 0 };
  return (dx, dy) => {
    let least = Infinity;
    for (const phi of pairs) {
      phi(dx, dy, out);
      if (out.value < least) least = out.value;
    }
    return least;
  };
}
