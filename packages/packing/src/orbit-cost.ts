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
  /** The number of the last search that read this box. A box is in some cells, and a search reads it one time. */
  seen: number;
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
  const least = pads.reduce((a, b) => Math.min(a, b), Infinity);
  let sum = 0;
  for (const [i, { orbit }] of all.entries()) {
    // Two boxes stand apart by their two pads at least. The orbit asks for the rest.
    const more = Math.max(orbit.top, orbit.right, orbit.bottom, orbit.left) - pads[i]! - least;
    if (more > EPS) sum += 2 * more;
  }
  return sum;
}

/** A box with its ring that covers more cells than this number goes to a list of its own, and each search reads that list. */
const MAX_CELLS = 64;

/** The number of rows that a cell key keeps apart. */
const ROWS = 2 ** 22;

/** This function gives a cell size for some rectangles: the mean of their long sides, each with its orbit. */
export function orbitCell(rects: Iterable<{ size: { x: number; y: number } }>, orbits: ReadonlyMap<unknown, RectOrbit>): number {
  let sum = 0;
  let count = 0;
  for (const r of rects) {
    const { top = 0, right = 0, bottom = 0, left = 0 } = orbits.get(r)?.orbit ?? {};
    sum += Math.max(r.size.x + left + right, r.size.y + top + bottom);
    count++;
  }
  return sum > 0 ? sum / count : 1;
}

/** The placed boxes of a packing with orbits, in cells of one size. Thus a search reads only the boxes near a place. */
export class OrbitToll {
  readonly #cell: number;
  readonly #cells = new Map<number, Placed[]>();
  readonly #wide: Placed[] = [];
  readonly #all: Placed[] = [];
  #search = 0;
  /** The number of boxes that the searches read. A test holds it, because the cost of a search must not grow with the list. */
  reads = 0;

  constructor(cell: number) {
    this.#cell = cell;
  }

  /** This method gives the box of a rectangle of the size `w` by `h` with its top-left corner at `(x, y)`. */
  #boxAt(of: Pick<RectOrbit, "pad" | "orbit">, x: number, y: number, w: number, h: number): Placed {
    const { pad, orbit } = of;
    return { x0: x + pad.left, y0: y + pad.top, x1: x + w - pad.right, y1: y + h - pad.bottom, orbit, seen: 0 };
  }

  /** This method gives the keys of the cells that a box with its ring covers, or `undefined` for more than `MAX_CELLS`. */
  #keysOf({ x0, y0, x1, y1, orbit }: Placed): number[] | undefined {
    const at = (v: number): number => Math.floor(v / this.#cell);
    const [left, right, top, bottom] = [at(x0 - orbit.left), at(x1 + orbit.right), at(y0 - orbit.top), at(y1 + orbit.bottom)];
    if (!((right - left + 1) * (bottom - top + 1) <= MAX_CELLS)) return undefined;
    const keys: number[] = [];
    for (let i = left; i <= right; i++) for (let j = top; j <= bottom; j++) keys.push(i * ROWS + j);
    return keys;
  }

  /** This method gives the placed boxes that share area with a box, by the ring of the one or of the other, with that area. */
  #hits(box: Placed): { p: Placed; area: number }[] {
    const hits: { p: Placed; area: number }[] = [];
    const search = ++this.#search;
    const read = (list: readonly Placed[]): void => {
      for (const p of list) {
        if (p.seen === search) continue;
        p.seen = search;
        this.reads++;
        const area = covered(p, box) + covered(box, p);
        if (area > 0) hits.push({ p, area });
      }
    };
    const keys = this.#keysOf(box);
    if (keys === undefined) read(this.#all);
    else {
      read(this.#wide);
      for (const key of keys) read(this.#cells.get(key) ?? []);
    }
    return hits;
  }

  /** This method adds a placed rectangle. */
  add(of: Pick<RectOrbit, "pad" | "orbit">, x: number, y: number, w: number, h: number): void {
    const box = this.#boxAt(of, x, y, w, h);
    this.#all.push(box);
    const keys = this.#keysOf(box);
    if (keys === undefined) this.#wide.push(box);
    for (const key of keys ?? []) {
      const cell = this.#cells.get(key);
      if (cell === undefined) this.#cells.set(key, [box]);
      else cell.push(box);
    }
  }

  /** This method gives the area in the orbits for a rectangle at a place. It adds the box in the other rings to the other boxes in its ring. */
  area(of: Pick<RectOrbit, "pad" | "orbit">, x: number, y: number, w: number, h: number): number {
    let sum = 0;
    for (const { area } of this.#hits(this.#boxAt(of, x, y, w, h))) sum += area;
    return sum;
  }

  /** This method gives the smallest shift to the right and the smallest shift down. They take a rectangle out of the orbits on its left side and above it. */
  shift(of: Pick<RectOrbit, "pad" | "orbit">, x: number, y: number, w: number, h: number): { x: number; y: number } {
    const box = this.#boxAt(of, x, y, w, h);
    const out = { x: 0, y: 0 };
    for (const { p } of this.#hits(box)) {
      if (p.x1 <= box.x0) out.x = Math.max(out.x, p.x1 + Math.max(p.orbit.right, of.orbit.left) - box.x0);
      if (p.y1 <= box.y0) out.y = Math.max(out.y, p.y1 + Math.max(p.orbit.bottom, of.orbit.top) - box.y0);
    }
    return out;
  }
}
