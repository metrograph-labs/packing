// The smallest circle around circles, of roadmap item k93 (`docs/PACKER.md`, "Circles on a front chain", idea S4 of the survey, catalog
// row `circle-enclose`). It adds the circles in a random order and keeps a basis of 3 circles at most (Welzl 1991, Matoušek 1996).

import { stepRandom } from "@mark1russell7/layout-contract";

/** A circle in the plane. */
export interface PlaneCircle {
  readonly cx: number;
  readonly cy: number;
  readonly r: number;
}

/** The share of a radius that rounding can put outside. The last step of `enclosingCircle` adds it to the radius, so no circle is outside. */
const SLACK = 1e-12;

/** This function gives the reach of a circle from the center of another circle, less the radius of the other circle. It is 0 or less inside. */
const outside = (big: PlaneCircle, c: PlaneCircle): number => Math.hypot(c.cx - big.cx, c.cy - big.cy) + c.r - big.r;

/** This function gives the smallest circle around two circles. One of them can be the answer. */
function around2(a: PlaneCircle, b: PlaneCircle): PlaneCircle {
  const dx = b.cx - a.cx;
  const dy = b.cy - a.cy;
  const d = Math.hypot(dx, dy);
  if (d + b.r <= a.r) return a;
  if (d + a.r <= b.r) return b;
  const r = (d + a.r + b.r) / 2;
  const t = (r - a.r) / d;
  return { cx: a.cx + dx * t, cy: a.cy + dy * t, r };
}

/**
 * This function gives the circles that touch three circles from outside, with the three inside: the problem of Apollonius. The equations of
 * the circles less the first one are linear, so the center is a line in the radius. The first equation is then a quadratic in the radius.
 */
function around3(a: PlaneCircle, b: PlaneCircle, c: PlaneCircle): PlaneCircle[] {
  // The origin is the center of `a`, which keeps the squares small.
  const bx = b.cx - a.cx;
  const by = b.cy - a.cy;
  const qx = c.cx - a.cx;
  const qy = c.cy - a.cy;
  const det = 2 * (bx * qy - qx * by);
  if (det === 0) return [];
  const kb = bx * bx + by * by - b.r * b.r + a.r * a.r;
  const kc = qx * qx + qy * qy - c.r * c.r + a.r * a.r;
  const lb = 2 * (b.r - a.r);
  const lc = 2 * (c.r - a.r);
  // The center is (x0 + x1 r, y0 + y1 r).
  const x0 = (kb * qy - kc * by) / det;
  const x1 = (lb * qy - lc * by) / det;
  const y0 = (kc * bx - kb * qx) / det;
  const y1 = (lc * bx - lb * qx) / det;
  const A = x1 * x1 + y1 * y1 - 1;
  const B = 2 * (x0 * x1 + y0 * y1 + a.r);
  const C = x0 * x0 + y0 * y0 - a.r * a.r;
  const roots: number[] = [];
  if (Math.abs(A) < 1e-14) roots.push(-C / B);
  else {
    const D = B * B - 4 * A * C;
    if (D < 0) return [];
    // The two roots with no difference of near numbers
    const q = -(B + (B < 0 ? -1 : 1) * Math.sqrt(D)) / 2;
    roots.push(q / A);
    if (q !== 0) roots.push(C / q);
  }
  const least = Math.max(a.r, b.r, c.r);
  return roots.filter((r) => Number.isFinite(r) && r >= least * (1 - SLACK)).map((r) => ({ cx: a.cx + x0 + x1 * r, cy: a.cy + y0 + y1 * r, r }));
}

/** A basis: the circles that set the smallest circle, and that circle. */
interface Basis {
  readonly by: readonly PlaneCircle[];
  readonly circle: PlaneCircle;
}

/** This function gives the basis of an old basis and a circle that is outside of it. The new circle is always in the new basis. */
function extend(basis: Basis, c: PlaneCircle): Basis {
  const old = basis.by;
  const all = [...old, c];
  const candidates: Basis[] = [{ by: [c], circle: c }];
  for (const [i, a] of old.entries()) {
    candidates.push({ by: [a, c], circle: around2(a, c) });
    for (const b of old.slice(i + 1)) for (const circle of around3(a, b, c)) candidates.push({ by: [a, b, c], circle });
  }
  // The smallest candidate that has each circle of the two in it. Rounding can put a circle outside by a little, so the test has a slack.
  let best: Basis | undefined;
  for (const x of candidates) {
    if (all.some((o) => outside(x.circle, o) > SLACK * 8 * x.circle.r)) continue;
    if (best === undefined || x.circle.r < best.circle.r) best = x;
  }
  if (best !== undefined) return best;
  // Three centers near one line: no exact candidate has each circle in it. The nearest one grows until it has.
  const grown = candidates.map((x) => ({ by: x.by, circle: { ...x.circle, r: x.circle.r + Math.max(0, ...all.map((o) => outside(x.circle, o))) } }));
  return grown.reduce((a, b) => (b.circle.r < a.circle.r ? b : a));
}

/**
 * This function gives the smallest circle that has each circle of a list in it.
 *
 * - The function adds the circles in a random order from the seed. When a circle is outside the current circle, it makes a new basis of
 *   3 circles at most. Then it examines the list again from the start. The expected count of the tests is linear in the count of the circles.
 * - Each new basis has a larger circle, so the search ends.
 * - The radius has the rounding of the last test in it, so no circle is outside by the arithmetic of the machine.
 * - An empty list gives a circle of radius 0 at the origin. A radius that is not finite or is below 0 is a `RangeError`.
 */
export function enclosingCircle(circles: readonly PlaneCircle[], seed = 0): PlaneCircle {
  for (const c of circles) if (!Number.isFinite(c.cx) || !Number.isFinite(c.cy) || !Number.isFinite(c.r) || c.r < 0) throw new RangeError("enclosingCircle: each circle needs a finite center and a finite radius of 0 or more.");
  if (circles.length === 0) return { cx: 0, cy: 0, r: 0 };
  const list = [...circles];
  const rng = stepRandom(seed, "enclosing-circle");
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [list[i], list[j]] = [list[j]!, list[i]!];
  }
  let basis: Basis = { by: [list[0]!], circle: list[0]! };
  for (let i = 1; i < list.length; ) {
    const c = list[i]!;
    if (outside(basis.circle, c) <= SLACK * 8 * basis.circle.r || basis.by.includes(c)) {
      i++;
      continue;
    }
    const next = extend(basis, c);
    // A basis with no larger circle comes only from rounding. The last step then grows the radius.
    if (!(next.circle.r > basis.circle.r)) {
      i++;
      continue;
    }
    basis = next;
    // The circle that was outside goes first, so the next pass finds the large circles early.
    list.splice(i, 1);
    list.unshift(c);
    i = 0;
  }
  const { cx, cy, r } = basis.circle;
  return { cx, cy, r: r + Math.max(0, ...list.map((c) => outside(basis.circle, c))) };
}
