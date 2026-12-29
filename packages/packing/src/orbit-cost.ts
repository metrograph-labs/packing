// The soft cost of the orbits for a packer that chooses a place for each box (`Item.orbit` of the contract). Only `maxrects` uses it.
// The rings and the boxes are in the coordinates of the outer rectangle.

import type { Sides } from "./contract.ts";

/** The box in a rectangle of a packer: the space on each side between the rectangle and its box, and the orbit of the box. */
export interface RectOrbit {
  /** The margin of the box on each side. */
  readonly margin: Sides;
  /** The space outside the margin, the same on each side: half of the gap, and the pad of a pair gap. */
  readonly space: number;
  /** The orbit of the box on each side. A box with no orbit has 0 on each side. */
  readonly orbit: Sides;
  /** The same values after a turn of the rectangle by 90 degrees. Without them, a turned rectangle uses the values above. */
  readonly turned?: RectOrbit;
}

/** The cost of one unit of depth in an orbit, against one unit of free length. With 2, a box moves out of a ring when the way out is shorter than two times its depth. */
export const ORBIT_COST = 2;

/** A placed box: its four edges, and the edges of its ring. */
interface Placed {
  readonly x0: number;
  readonly y0: number;
  readonly x1: number;
  readonly y1: number;
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
}

/** The values of the orbits at one place of a rectangle. */
export interface OrbitRead {
  /** The area in the orbits: the box in the other rings, and the other boxes in its ring. */
  readonly area: number;
  /** The smallest shift to the right that takes the rectangle out of the orbits on its left side. */
  readonly x: number;
  /** The smallest shift down that takes the rectangle out of the orbits above it. */
  readonly y: number;
}

/** The placed boxes of a packing with orbits. */
export interface OrbitToll {
  /** The most length that the orbits can add to a column of the rectangles. */
  readonly length: number;
  /** This function adds a placed rectangle of the size `w` by `h` with its top-left corner at `(x, y)`. */
  add(rect: unknown, turn: boolean, x: number, y: number, w: number, h: number): void;
  /** This function reads the orbits at a place. A rectangle with no orbit value gives `undefined`. */
  read(rect: unknown, turn: boolean, x: number, y: number, w: number, h: number): OrbitRead | undefined;
}

/** A depth up to this length is the rounding of a sum, not a depth in an orbit. */
const EPS = 1e-9;

const largest = (s: Sides): number => Math.max(s.top, s.right, s.bottom, s.left);

/** This function gives the length of the common part of two ranges. */
function common(a0: number, a1: number, b0: number, b1: number): number {
  const length = Math.min(a1, b1) - Math.max(a0, b0);
  return length > EPS ? length : 0;
}

/** This function gives the area of the ring of `a` that the box `b` covers. The two boxes do not overlap. */
const covered = (a: Placed, b: Placed): number => common(a.left, a.right, b.x0, b.x1) * common(a.top, a.bottom, b.y0, b.y1);

/** This function tells if an orbit has a side above 0. */
export const hasOrbit = (o: Sides): boolean => largest(o) > 0;

/**
 * This function gives the index of the orbits for some rectangles. It gives `undefined` when the margins and the gap already keep each orbit clear.
 * The packer then ignores the orbits, so the packing stays the same.
 *
 * The index has rows of one height: the mean of the long sides, each with its orbit. Thus a box covers
 * two rows in the mean, and a search reads only the boxes in the rows of a place.
 */
export function orbitToll(rects: readonly { size: { x: number; y: number } }[], orbits: ReadonlyMap<unknown, RectOrbit>): OrbitToll | undefined {
  // For each rectangle: its long side, its smallest pad and its largest orbit
  const all = rects.flatMap((r) => {
    const of = orbits.get(r);
    return of === undefined ? [] : [[Math.max(r.size.x, r.size.y), of.space + Math.min(of.margin.top, of.margin.right, of.margin.bottom, of.margin.left), largest(of.orbit)] as const];
  });
  const least = all.reduce((a, [, pad]) => Math.min(a, pad), Infinity);
  let length = 0;
  let sum = 0;
  for (const [long, pad, orbit] of all) {
    // Two boxes stand apart by their two pads at least. The orbit asks for the rest.
    length += Math.max(0, 2 * (orbit - pad - least));
    sum += long + 2 * orbit;
  }
  if (length <= EPS) return undefined;

  const height = sum / all.length || 1;
  const rows = new Map<number, Placed[]>();
  const boxAt = (rect: unknown, turn: boolean, x: number, y: number, w: number, h: number): Placed | undefined => {
    const own = orbits.get(rect);
    if (!own) return undefined;
    const { margin, space, orbit } = (turn && own.turned) || own;
    const x0 = x + space + margin.left;
    const y0 = y + space + margin.top;
    const x1 = x + w - space - margin.right;
    const y1 = y + h - space - margin.bottom;
    return { x0, y0, x1, y1, left: x0 - orbit.left, top: y0 - orbit.top, right: x1 + orbit.right, bottom: y1 + orbit.bottom };
  };
  /** This function gives the rows that a box with its ring covers. */
  const rowsOf = (box: Placed): Placed[][] => {
    const top = Math.floor(box.top / height);
    return Array.from({ length: Math.floor(box.bottom / height) - top + 1 }, (_, i) => {
      const row = rows.get(top + i) ?? [];
      rows.set(top + i, row);
      return row;
    });
  };
  return {
    length,
    add(...at) {
      const box = boxAt(...at);
      if (box !== undefined) for (const row of rowsOf(box)) row.push(box);
    },
    read(...at) {
      const box = boxAt(...at);
      if (box === undefined) return undefined;
      const out = { area: 0, x: 0, y: 0 };
      // A box is in some rows, and the set reads it one time.
      for (const p of new Set(rowsOf(box).flat())) {
        const area = covered(p, box) + covered(box, p);
        if (area === 0) continue;
        out.area += area;
        if (p.x1 <= box.x0) out.x = Math.max(out.x, p.right - box.x0, p.x1 - box.left);
        if (p.y1 <= box.y0) out.y = Math.max(out.y, p.bottom - box.y0, p.y1 - box.top);
      }
      return out;
    },
  };
}
