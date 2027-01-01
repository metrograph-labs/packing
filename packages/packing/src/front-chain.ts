// The function `packFrontChain` of roadmap item k93 (`docs/PACKER.md`, "Circles on a front chain", idea S4 of the survey, catalog row
// `circle-pack-front-chain`): it packs the circles of a group outward against a front chain (Wang 2006). The smallest circle around
// them gives the parent. `circleTreemap` does this at each branch of a tree. Nothing default uses it.

import { enclosingCircle, type PlaneCircle } from "./enclosing-circle.ts";
import { marginOf, type PackInput, type PackOutput } from "./contract.ts";
import { containerBounds } from "./frame.ts";
import type { TreemapNode } from "./treemap.ts";

/** The orders of the circles: `radius` puts the largest circle first, and `input` keeps the order of the list by `rank`. */
export const FRONT_CHAIN_ORDERS = ["radius", "input"] as const;

/** One order of `FRONT_CHAIN_ORDERS`. */
export type FrontChainOrder = (typeof FRONT_CHAIN_ORDERS)[number];

/** The options of `packFrontChain`. */
export interface FrontChainOptions {
  /** The order in which the circles go against the chain. The first circles are in the middle. The default is `radius`. */
  readonly order?: FrontChainOrder;
}

/** The id of the trace stage of `packFrontChain`. */
export const FRONT_CHAIN_STAGE = "front-chain";

/** The share of the largest radius that a touch can be over or under. Circles nearer than this touch and do not overlap. */
const TOUCH = 1e-12;

/**
 * The centers of a chain. A new circle goes to the pair of neighbours that is nearest to the center.
 *
 * - `first` is the center of the first circle. Equal circles then make hexagons.
 * - `area` is the center of area of the circles in the pack.
 */
export const FRONT_CHAIN_CENTERS = ["first", "area"] as const;

/** One center of `FRONT_CHAIN_CENTERS`. */
export type FrontChainCenter = (typeof FRONT_CHAIN_CENTERS)[number];

/** The result of `frontChain`: the centers in the order of the radii, and the work of the chain. */
export interface FrontChain {
  readonly centers: readonly { readonly cx: number; readonly cy: number }[];
  /** The count of the circles on the last chain. */
  readonly front: number;
  /** The count of the circles that a new circle hit, so the chain took a shorter way behind them. */
  readonly cuts: number;
}

/**
 * This function puts circles of the given radii next to each other, in their order, so that no two overlap (Wang 2006).
 *
 * 1. The first two circles touch, and the third one touches both. These circles are the front chain, a closed ring around the pack.
 * 2. Each next circle goes outside of the pair of neighbours on the chain that is nearest to `center`. It touches both.
 * 3. When it overlaps another circle of the chain, the chain takes the shorter way to that circle. The circles between them go off the
 *    chain. Then step 2 tries the new pair.
 * 4. The circle goes on the chain between its two neighbours.
 *
 * The cost is `O(n)` for each circle at most. There is no random number, so the same radii give the same centers.
 */
export function frontChain(radii: readonly number[], center: FrontChainCenter = "first"): FrontChain {
  const n = radii.length;
  for (const r of radii) if (!(r >= 0) || !Number.isFinite(r)) throw new RangeError("frontChain: each radius needs a finite number of 0 or more.");
  const unit = Math.max(0, ...radii) || 1;
  const r = Float64Array.from(radii, (v) => v / unit);
  const x = new Float64Array(n);
  const y = new Float64Array(n);
  const next = new Int32Array(n);
  const prev = new Int32Array(n);
  let cuts = 0;
  const done = (front: number): FrontChain => ({ centers: Array.from(radii, (_, i) => ({ cx: x[i]! * unit, cy: y[i]! * unit })), front, cuts });
  if (n < 2) return done(n);

  /** This function puts circle `c` so that it touches `a` and `b`, at the right side of the way from `a` to `b`. */
  const touch = (a: number, b: number, c: number): void => {
    const dx = x[b]! - x[a]!;
    const dy = y[b]! - y[a]!;
    const d = Math.hypot(dx, dy);
    const da = r[a]! + r[c]!;
    const db = r[b]! + r[c]!;
    if (d === 0) {
      x[c] = x[a]! + da;
      y[c] = y[a]!;
      return;
    }
    const along = (d * d + da * da - db * db) / (2 * d);
    const off = Math.sqrt(Math.max(0, da * da - along * along));
    x[c] = x[a]! + (dx * along + dy * off) / d;
    y[c] = y[a]! + (dy * along - dx * off) / d;
  };
  /** This function tells if two circles overlap by more than a touch. */
  const hits = (a: number, b: number): boolean => Math.hypot(x[a]! - x[b]!, y[a]! - y[b]!) < r[a]! + r[b]! - TOUCH * (1 + Math.abs(x[a]!) + Math.abs(y[a]!));
  const link = (a: number, b: number): void => {
    next[a] = b;
    prev[b] = a;
  };

  x[1] = r[0]! + r[1]!;
  link(0, 1);
  link(1, 0);
  if (n === 2) return done(2);
  // Circle 2 is outside of the way from 1 to 0, so the ring 0, 1, 2 has the outside of each of its ways at the side of `touch`.
  touch(1, 0, 2);
  link(0, 1);
  link(1, 2);
  link(2, 0);

  // The center of area of the pack. The center of the first circle is the origin.
  let area = 0;
  let mx = 0;
  let my = 0;
  const weigh = (c: number): void => {
    if (center === "first") return;
    const w = r[c]! * r[c]!;
    area += w;
    mx += w * x[c]!;
    my += w * y[c]!;
  };
  weigh(0);
  weigh(1);
  weigh(2);
  let front = 3;
  let start = 0;
  for (let c = 3; c < n; c++) {
    // The pair whose touch point is nearest to the center
    const ox = area === 0 ? 0 : mx / area;
    const oy = area === 0 ? 0 : my / area;
    let a = start;
    let least = Infinity;
    for (let i = start, k = 0; k < front; i = next[i]!, k++) {
      const j = next[i]!;
      const sum = r[i]! + r[j]!;
      const t = sum === 0 ? 0 : r[i]! / sum;
      const dx = x[i]! + (x[j]! - x[i]!) * t - ox;
      const dy = y[i]! + (y[j]! - y[i]!) * t - oy;
      const d = dx * dx + dy * dy;
      if (d < least) {
        least = d;
        a = i;
      }
    }
    let b = next[a]!;
    search: for (;;) {
      touch(a, b, c);
      // The walk goes from the two neighbours along the chain at the same time, so it finds the nearest circle that is hit.
      let j = next[b]!;
      let k = prev[a]!;
      let sj = r[b]!;
      let sk = r[a]!;
      for (let left = front - 2; left > 0; left--) {
        if (sj <= sk) {
          if (hits(c, j)) {
            for (let g = b; g !== j; g = next[g]!) front--;
            cuts++;
            b = j;
            link(a, b);
            continue search;
          }
          sj += r[j]!;
          j = next[j]!;
        } else {
          if (hits(c, k)) {
            for (let g = a; g !== k; g = prev[g]!) front--;
            cuts++;
            a = k;
            link(a, b);
            continue search;
          }
          sk += r[k]!;
          k = prev[k]!;
        }
      }
      break;
    }
    link(a, c);
    link(c, b);
    front++;
    start = c;
    weigh(c);
  }
  return done(front);
}

/** The centers of the circles of a group, the circle of their parent, and the chain that gave them. */
interface Group {
  readonly chain: FrontChain;
  readonly center: FrontChainCenter;
  readonly parent: PlaneCircle;
}

/**
 * This function packs a group with each center of `FRONT_CHAIN_CENTERS`, and it keeps the smaller parent. The first one wins a tie.
 * `apart` is the space that each circle adds to its radius on the chain. The parent does not have it.
 */
function packGroup(radii: readonly number[], apart: number): Group {
  const groups = FRONT_CHAIN_CENTERS.map((center): Group => {
    const chain = frontChain(radii.map((r) => r + apart), center);
    return { chain, center, parent: enclosingCircle(radii.map((r, i) => ({ ...chain.centers[i]!, r }))) };
  });
  return groups.reduce((a, b) => (b.parent.r < a.parent.r ? b : a));
}

/** This function gives the reason that `packFrontChain` refuses an input, or `null` when it accepts the input. */
export function frontChainRefusal(input: PackInput): string | null {
  const { container } = input;
  if (container.fixed !== "none" && container.fixed !== "size") return 'The front chain needs a container with fixed "none" or "size".';
  if (container.fixed === "size" && container.shape === undefined) return "The front chain gives a circle, so a container of a fixed size needs the shape circle.";
  if (container.shape !== undefined && container.shape.kind !== "circle") return "The front chain gives a circle, so the container shape is a circle or nothing.";
  if ((input.obstacles?.length ?? 0) > 0) return "The front chain does not take obstacles.";
  if ((input.pairGaps?.length ?? 0) > 0) return "The front chain does not take pairGaps.";
  for (const item of input.items) {
    if (item.locked === true) return `The front chain does not take the locked item "${item.id}".`;
    if (item.shape?.kind !== "circle") return `The front chain packs only circles, and the item "${item.id}" is not a circle.`;
  }
  return null;
}

/**
 * This function packs circle items with `frontChain`, and `enclosingCircle` gives the container. The size of the output is the box of
 * that circle. The function packs with each center of `FRONT_CHAIN_CENTERS` and keeps the smaller container. It throws a `RangeError` for an input that `frontChainRefusal` refuses.
 *
 * In a circle of a fixed size, the pack goes to the center. When it is too large, the last circles of the order go to the overflow,
 * until the rest fits. A circle that is larger than the container goes to the overflow first.
 *
 * - Two circles are apart by their margins and `gap`. The margin of a circle is the largest side of its margin.
 * - The inset is between the outer circles and the container.
 */
export function packFrontChain(input: PackInput, options: FrontChainOptions = {}): PackOutput {
  const reason = frontChainRefusal(input);
  if (reason !== null) throw new RangeError(`packFrontChain: ${reason}`);
  const order = options.order ?? "radius";
  if (!FRONT_CHAIN_ORDERS.includes(order)) throw new RangeError(`packFrontChain: the order "${String(order)}" is not one of ${FRONT_CHAIN_ORDERS.join(", ")}.`);
  const bounds = containerBounds(input);
  const inset = input.container.inset ?? 0;
  const half = (input.gap ?? 0) / 2;
  const discs = input.items.map((item, index) => {
    const shape = item.shape as { cx: number; cy: number; r: number };
    const m = marginOf(item);
    return { index, rank: item.rank ?? index, r: shape.r + Math.max(m.top, m.right, m.bottom, m.left), ox: shape.cx, oy: shape.cy };
  });
  const ranked = discs.toSorted((a, b) => (order === "radius" ? b.r - a.r : a.rank - b.rank) || a.index - b.index);
  const room = input.container.fixed === "size" ? (bounds.w / 2 - inset) * (1 + TOUCH) : Infinity;
  let sorted = ranked.filter((d) => d.r <= room);
  let group = packGroup(sorted.map((d) => d.r), half);
  if (group.parent.r > room) {
    // The chain of the first circles does not know the circles after them, so a shorter list is a part of the same chain and is not larger
    let fits = 0;
    let fails = sorted.length;
    while (fails - fits > 1) {
      const count = (fits + fails) >> 1;
      const part = packGroup(sorted.slice(0, count).map((d) => d.r), half);
      if (part.parent.r > room) fails = count;
      else fits = count;
    }
    sorted = sorted.slice(0, fits);
    group = packGroup(sorted.map((d) => d.r), half);
  }
  const { chain, center, parent } = group;
  const kept = new Set(sorted.map((d) => d.index));
  const overflow = input.items.filter((_, index) => !kept.has(index)).map((item) => item.id);
  const placed = sorted.map((d, i) => ({ d, circle: chain.centers[i]! }));
  const radius = input.container.fixed === "size" ? bounds.w / 2 : parent.r + inset;
  const placements = placed
    .toSorted((a, b) => a.d.index - b.d.index)
    .map(({ d, circle }) => ({ id: input.items[d.index]!.id, x: bounds.x + radius + (circle.cx - parent.cx) - d.ox, y: bounds.y + radius + (circle.cy - parent.cy) - d.oy }));
  // The function reads no clock, so the same input gives the same bytes, the trace too. Thus the time of its stage is 0.
  const measures = { "pack.overflow": overflow.length, "circles.radius": parent.r + inset, "circles.front": chain.front, "circles.cuts": chain.cuts, "circles.area": center === "area" ? 1 : 0 };
  return { placements, overflow, size: { w: 2 * radius, h: 2 * radius }, moved: [], trace: [{ id: FRONT_CHAIN_STAGE, ms: 0, measures }] };
}

/** The circle of one node of `circleTreemap`. */
export interface CircleNode extends PlaneCircle {
  readonly id: string;
  /** The depth of the node: 0 for a node of the list. */
  readonly depth: number;
  /** The value `true` tells that the node is a leaf. */
  readonly leaf: boolean;
}

/** The options of `circleTreemap`. */
export interface CircleTreemapOptions extends FrontChainOptions {
  /** The space between two circles of a group and between a parent and its children. A leaf with the weight `w` has the radius `sqrt(w)`. The default is 0. */
  readonly padding?: number;
}

/** The result of `circleTreemap`: a circle for each node, in the depth-first order with each parent before its children, and the circle around all. */
export interface CircleTreemap {
  readonly root: PlaneCircle;
  readonly nodes: readonly CircleNode[];
}

/**
 * This function gives nested circles for a tree (Wang 2006). The area of a leaf is in the ratio of its weight. The children of a branch go
 * on a front chain, and the smallest circle around them gives the branch. The circle around all nodes of the list has its center at 0.
 */
export function circleTreemap(nodes: readonly TreemapNode[], options: CircleTreemapOptions = {}): CircleTreemap {
  const padding = options.padding ?? 0;
  if (!(padding >= 0) || !Number.isFinite(padding)) throw new RangeError("circleTreemap: the padding needs a finite number of 0 or more.");
  const byRadius = (options.order ?? "radius") === "radius";
  /** A node with its radius and its children, whose centers are relative to the center of the node. */
  interface Sized {
    readonly id: string;
    readonly r: number;
    readonly kids?: readonly { readonly node: Sized; readonly cx: number; readonly cy: number }[];
  }
  const group = (list: readonly TreemapNode[]): Pick<Sized, "r"> & { readonly kids: NonNullable<Sized["kids"]> } => {
    const sized = list.map(size);
    const order = sized.map((_, i) => i).toSorted((a, b) => (byRadius ? sized[b]!.r - sized[a]!.r : 0) || a - b);
    const { chain, parent } = packGroup(order.map((i) => sized[i]!.r), padding / 2);
    const at = new Array<{ cx: number; cy: number }>(sized.length);
    for (const [k, i] of order.entries()) at[i] = chain.centers[k]!;
    return { r: parent.r + padding, kids: sized.map((node, i) => ({ node, cx: at[i]!.cx - parent.cx, cy: at[i]!.cy - parent.cy })) };
  };
  const size = (node: TreemapNode): Sized => {
    if (node.children === undefined) {
      if (!(node.weight > 0) || !Number.isFinite(node.weight)) throw new RangeError(`The weight of "${node.id}" must be positive and finite.`);
      return { id: node.id, r: Math.sqrt(node.weight) };
    }
    if (node.children.length === 0) throw new RangeError(`The branch "${node.id}" has no children.`);
    return { id: node.id, ...group(node.children) };
  };
  if (nodes.length === 0) return { root: { cx: 0, cy: 0, r: 0 }, nodes: [] };
  const top = group(nodes);
  const out: CircleNode[] = [];
  const visit = (kids: NonNullable<Sized["kids"]>, cx: number, cy: number, depth: number): void => {
    for (const kid of kids) {
      out.push({ id: kid.node.id, cx: cx + kid.cx, cy: cy + kid.cy, r: kid.node.r, depth, leaf: kid.node.kids === undefined });
      if (kid.node.kids !== undefined) visit(kid.node.kids, cx + kid.cx, cy + kid.cy, depth + 1);
    }
  };
  visit(top.kids, 0, 0, 0);
  return { root: { cx: 0, cy: 0, r: top.r }, nodes: out };
}
