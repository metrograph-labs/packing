// The soft cost of the orbits for a packer that chooses a place for each box (`Item.orbit` of the contract). Only `maxrects` uses it.
// The rings and the boxes are in the coordinates of the outer rectangle.

import type { Sides } from "./contract.ts";

/** The box in a rectangle of a packer: the space on each side between the rectangle and its box, and the orbit of the box. */
export interface RectOrbit {
  /** The space between each side of the rectangle and the box: the margin, half of the gap, and the pad of a pair gap. */
  readonly pad: Sides;
  /** The orbit of the box on each side. A box with no orbit has 0 on each side. */
  readonly orbit: Sides;
  /** The same two values after a turn of the rectangle by 90 degrees. A rectangle that cannot turn has no value. */
  readonly turned?: { readonly pad: Sides; readonly orbit: Sides };
}

/** The cost of one unit of depth in an orbit, against one unit of free length. With 2, a box moves out of a ring when the way out is shorter than two times its depth. */
export const ORBIT_COST = 2;

/** A placed box: its four edges, and the edges of its ring. */
interface Placed {
  readonly x0: number;
  readonly y0: number;
  readonly x1: number;
  readonly y1: number;
  readonly orbit: Sides;
}

/** A depth up to this length is the rounding of a sum, not a depth in an orbit. */
const EPS = 1e-9;

/** This function gives the length of the common part of two ranges. */
function common(a0: number, a1: number, b0: number, b1: number): number {
  const length = Math.min(a1, b1) - Math.max(a0, b0);
  return length > EPS ? length : 0;
}

/** This function gives the area of the ring of `a` that the box `b` covers. The two boxes do not overlap. */
const covered = (a: Placed, b: Placed): number => common(a.x0 - a.orbit.left, a.x1 + a.orbit.right, b.x0, b.x1) * common(a.y0 - a.orbit.top, a.y1 + a.orbit.bottom, b.y0, b.y1);

/** This function tells if an orbit has a side above 0. */
export const hasOrbit = (o: Sides): boolean => o.top > 0 || o.right > 0 || o.bottom > 0 || o.left > 0;

/**
 * This function gives the most length that the orbits can add to a column of the rectangles. The value 0 tells that the margins and the gap
 * already keep each orbit clear. The packer then ignores the orbits, so the packing stays the same.
 */
export function orbitLength(rects: Iterable<unknown>, orbits: ReadonlyMap<unknown, RectOrbit>): number {
  const all = [...rects].flatMap((r) => orbits.get(r) ?? []);
  const pads = all.map(({ pad }) => Math.min(pad.top, pad.right, pad.bottom, pad.left));
  const least = Math.min(...pads);
  let sum = 0;
  for (const [i, { orbit }] of all.entries()) {
    // Two boxes stand apart by their two pads at least. The orbit asks for the rest.
    const more = Math.max(orbit.top, orbit.right, orbit.bottom, orbit.left) - pads[i]! - least;
    if (more > EPS) sum += 2 * more;
  }
  return sum;
}

/** The placed boxes of a packing with orbits. */
export class OrbitToll {
  readonly #all: Placed[] = [];
  readonly #ringed: Placed[] = [];

  /** This method gives the box of a rectangle of the size `w` by `h` with its top-left corner at `(x, y)`. */
  #boxAt(of: Pick<RectOrbit, "pad" | "orbit">, x: number, y: number, w: number, h: number): Placed {
    const { pad, orbit } = of;
    return { x0: x + pad.left, y0: y + pad.top, x1: x + w - pad.right, y1: y + h - pad.bottom, orbit };
  }

  /** This method gives the boxes that can have a cost with a box. Two boxes with no orbit have none. */
  #others(of: Pick<RectOrbit, "orbit">): readonly Placed[] {
    return hasOrbit(of.orbit) ? this.#all : this.#ringed;
  }

  /** This method adds a placed rectangle. */
  add(of: Pick<RectOrbit, "pad" | "orbit">, x: number, y: number, w: number, h: number): void {
    const box = this.#boxAt(of, x, y, w, h);
    this.#all.push(box);
    if (hasOrbit(box.orbit)) this.#ringed.push(box);
  }

  /** This method gives the area in the orbits for a rectangle at a place. It adds the box in the other rings to the other boxes in its ring. */
  area(of: Pick<RectOrbit, "pad" | "orbit">, x: number, y: number, w: number, h: number): number {
    const box = this.#boxAt(of, x, y, w, h);
    let sum = 0;
    for (const p of this.#others(of)) sum += covered(p, box) + covered(box, p);
    return sum;
  }

  /** This method gives the smallest shift to the right and the smallest shift down. They take a rectangle out of the orbits on its left side and above it. */
  shift(of: Pick<RectOrbit, "pad" | "orbit">, x: number, y: number, w: number, h: number): { x: number; y: number } {
    const box = this.#boxAt(of, x, y, w, h);
    const out = { x: 0, y: 0 };
    for (const p of this.#others(of)) {
      if (covered(p, box) + covered(box, p) === 0) continue;
      if (p.x1 <= box.x0) out.x = Math.max(out.x, p.x1 + Math.max(p.orbit.right, of.orbit.left) - box.x0);
      if (p.y1 <= box.y0) out.y = Math.max(out.y, p.y1 + Math.max(p.orbit.bottom, of.orbit.top) - box.y0);
    }
    return out;
  }
}
