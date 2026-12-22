// The greedy insertion of roadmap item k30 (docs/PACKER.md, "The greedy insertion"): a layout tree that keeps its form when boxes come, go and change their size.
// The idea comes from the greedy insertion treemap of Vernier 2018. The boxes keep their sizes here. No default uses it.

import type { Item, PackInput, PackOutput, Placement } from "./contract.ts";
import { byRank } from "./frame.ts";
import { sleatorRefusal } from "./sleator.ts";

/** The id of the stage in the trace of `insertionPack`. */
export const INSERTION_STAGE = "insertion";

/** A node of a layout tree: a box, or two nodes side by side (`row`) or one under the other (`column`). Each node has its size. The tree is plain data. */
export type LayoutTree =
  | { readonly id: string; readonly w: number; readonly h: number }
  | { readonly cut: "row" | "column"; readonly a: LayoutTree; readonly b: LayoutTree; readonly w: number; readonly h: number };

/** The result of `insertionPack`. */
export interface InsertionResult {
  /** The layout. Each item has a place, with no turn. */
  readonly output: PackOutput;
  /** The height of `output`. */
  readonly height: number;
  /** The tree of the layout, for the next change. An empty input has no tree. */
  readonly tree: LayoutTree | undefined;
}

/** This function gives the reason that `insertionPack` refuses an input, or `null` when it accepts the input. It accepts the same inputs as `sleatorStrip`. */
export function insertionRefusal(input: PackInput): string | null {
  return sleatorRefusal(input);
}

/** This function joins two nodes. */
function join(cut: "row" | "column", a: LayoutTree, b: LayoutTree): LayoutTree {
  return cut === "row" ? { cut, a, b, w: a.w + b.w, h: Math.max(a.h, b.h) } : { cut, a, b, w: Math.max(a.w, b.w), h: a.h + b.h };
}

/** This function gives a tree with only the boxes of a map, with their new sizes. When a box goes, its neighbor in the tree takes the place of the two. */
function keep(tree: LayoutTree, items: ReadonlyMap<string, Item>): LayoutTree | undefined {
  if ("id" in tree) {
    const item = items.get(tree.id);
    return item === undefined ? undefined : { id: item.id, w: item.w, h: item.h };
  }
  const a = keep(tree.a, items);
  const b = keep(tree.b, items);
  if (a === undefined || b === undefined) return a ?? b;
  return join(tree.cut, a, b);
}

/** A place for a new box: next to the node at `path`, on the side `cut`. */
interface Spot {
  readonly path: string;
  readonly cut: "row" | "column";
  /** The height that the layout gains. */
  readonly growth: number;
  /** The free area of the cell of the node. */
  readonly waste: number;
}

/**
 * This function gives the best place of a new box in a tree. A node can grow into the free part of its cell with no change of the tree.
 * The least gain of height wins, then the cell with the most free area. A tie takes the first node from the top of the tree.
 */
function bestSpot(tree: LayoutTree, item: Item, width: number): Spot {
  let best: Spot | undefined;
  const visit = (node: LayoutTree, w: number, h: number, path: string): void => {
    for (const cut of ["row", "column"] as const) {
      const next = join(cut, node, item);
      if (next.w > w) continue;
      const growth = Math.max(0, next.h - h);
      const waste = w * h - node.w * node.h;
      if (best === undefined || growth < best.growth || (growth === best.growth && waste > best.waste)) best = { path, cut, growth, waste };
    }
    if ("id" in node) return;
    const [aw, ah, bw, bh] = node.cut === "row" ? [w - node.b.w, h, w - node.a.w, h] : [w, h - node.b.h, w, h - node.a.h];
    visit(node.a, aw, ah, `${path}a`);
    visit(node.b, bw, bh, `${path}b`);
  };
  visit(tree, width, tree.h, "");
  return best!;
}

/** This function puts a box next to the node at a path, and gives the new tree. */
function insert(node: LayoutTree, path: string, cut: "row" | "column", item: Item): LayoutTree {
  if (path === "") return join(cut, node, { id: item.id, w: item.w, h: item.h });
  if ("id" in node) throw new RangeError("insertionPack: the path goes past a box");
  return path.startsWith("a") ? join(node.cut, insert(node.a, path.slice(1), cut, item), node.b) : join(node.cut, node.a, insert(node.b, path.slice(1), cut, item));
}

/**
 * This function packs a strip with a layout tree, and keeps the form of the tree of an earlier layout.
 * It throws a `RangeError` for an input that `insertionRefusal` refuses.
 *
 * 1. A box that is not in the input goes out of the tree. Its neighbor in the tree takes the place of the two.
 * 2. A box with a new size keeps its position in the tree. If the tree is then wider than the strip, each box with a new size comes in again as a new box.
 * 3. Each new box goes in, in the reading order. It goes next to one node of the tree, at the right side or under it.
 * 4. Of all the nodes, the function takes one with the least gain of height, and then one with the most free area in its cell.
 *
 * Thus boxes that are near each other in the tree stay near each other. An input that does not change gives the same layout.
 * The cost is the count of the new boxes times the count of the boxes.
 *
 * @example
 * ```ts
 * const first = insertionPack({ container, items });
 * const next = insertionPack({ container, items: changed }, first.tree);
 * ```
 */
export function insertionPack(input: PackInput, previous?: LayoutTree): InsertionResult {
  const reason = insertionRefusal(input);
  if (reason !== null) throw new RangeError(`insertionPack: ${reason}`);
  const width = input.container.w!;
  const order = byRank(input.items);
  const items = new Map(order.map((item) => [item.id, item] as const));
  const old = new Map<string, LayoutTree>();
  const list = (node: LayoutTree): void => {
    if ("id" in node) old.set(node.id, node);
    else {
      list(node.a);
      list(node.b);
    }
  };
  if (previous !== undefined) list(previous);

  let tree = previous === undefined ? undefined : keep(previous, items);
  if (previous !== undefined && tree !== undefined && tree.w > width) {
    const same = order.filter((item) => old.get(item.id)?.w === item.w && old.get(item.id)?.h === item.h);
    tree = keep(previous, new Map(same.map((item) => [item.id, item] as const)));
    // A tree of an earlier strip that was wider does not fit, and the function starts again
    if (tree !== undefined && tree.w > width) tree = undefined;
  }
  const there = new Set<string>();
  const mark = (node: LayoutTree): void => {
    if ("id" in node) there.add(node.id);
    else {
      mark(node.a);
      mark(node.b);
    }
  };
  if (tree !== undefined) mark(tree);
  let inserted = 0;
  for (const item of order) {
    if (there.has(item.id)) continue;
    inserted += 1;
    if (tree === undefined) {
      tree = { id: item.id, w: item.w, h: item.h };
      continue;
    }
    const spot = bestSpot(tree, item, width);
    tree = insert(tree, spot.path, spot.cut, item);
  }

  const places = new Map<string, Placement>();
  const place = (node: LayoutTree, x: number, y: number): void => {
    if ("id" in node) {
      places.set(node.id, { id: node.id, x, y });
      return;
    }
    place(node.a, x, y);
    place(node.b, node.cut === "row" ? x + node.a.w : x, node.cut === "row" ? y : y + node.a.h);
  };
  if (tree !== undefined) place(tree, 0, 0);
  const height = tree?.h ?? 0;
  const output: PackOutput = {
    placements: input.items.map((item) => places.get(item.id)!),
    overflow: [],
    size: { w: width, h: height },
    moved: [],
    trace: [{ id: INSERTION_STAGE, measures: { "pack.insertion.kept": order.length - inserted, "pack.insertion.inserted": inserted } }],
  };
  return { output, height, tree };
}
