// The phi-functions of roadmap item k99 (`docs/PACKER.md`, "Phi-functions", idea S10 of the survey). A phi-function of two shapes is
// above 0 when they are apart, 0 when they touch and below 0 when they overlap (Chernov 2010, Stoyan 2015). The forms here are
// normalized: a value of `g` or more also proves a distance of `g` or more. Each form comes from the convex pieces of the shapes.

import type { Region } from "./contract.ts";
import { convexParts } from "./convex.ts";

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
 * - A concave polygon or a polygon with holes gives the parts of `convexParts`.
 * - A region with no area gives no piece.
 */
export function phiPieces(region: Region): PhiPiece[] {
  if (region.kind === "circle") return region.r > 0 ? [{ kind: "disc", x: region.cx, y: region.cy, r: region.r }] : [];
  // The ellipse of `convexParts` uses angles, so its last bits can differ between platforms.
  if (region.kind === "ellipse") return region.rx > 0 && region.ry > 0 ? [{ kind: "ring", points: aroundEllipse(region.cx, region.cy, region.rx, region.ry) }] : [];
  return convexParts(region).map((points): PhiPiece => ({ kind: "ring", points }));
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
