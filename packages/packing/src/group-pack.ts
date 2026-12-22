// The packing of groups in groups of roadmap item k31 (docs/PACKER.md, "Groups in groups"): each group packs its children first, and then it is one box of its parent.
// It is an idea of this project. No default uses it.

import type { Item, PackInput, PackOutput, Placement } from "./contract.ts";
import { byRank } from "./frame.ts";
import { packWith } from "./strategy-list.ts";
import { sleatorRefusal } from "./sleator.ts";

/** The id of the stage in the trace of `packGroups`. */
export const GROUPS_STAGE = "groups";

/** A group of boxes. The field `group` of an item names it. */
export interface PackGroup {
  readonly id: string;
  /** The group that this group is in. Without it, the group is at the top level. */
  readonly parent?: string;
}

/** The options of `packGroups`. */
export interface PackGroupsOptions {
  /** The groups with a parent. A group that only an item names is at the top level. */
  readonly groups?: readonly PackGroup[];
  /** The free space inside the four sides of each group. The default is `0`. */
  readonly pad?: number;
  /** The packer of one level. It gets the input of the level and its depth: 0 for the top level. The default is `maxrects` with the rule `bl`, in `aspect-fit` for a free width. */
  readonly pack?: (input: PackInput, depth: number) => PackOutput;
}

/** The frame of a group in the layout. */
export interface GroupFrame {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  /** The count of the levels above the group: 0 for a group at the top level. */
  readonly depth: number;
}

/** The result of `packGroups`. */
export interface PackGroupsResult {
  /** The layout. Each place is absolute. */
  readonly output: PackOutput;
  /** The frame of each group with an item, from the outside to the inside. */
  readonly groups: readonly GroupFrame[];
}

/** This function gives the reason that `packGroups` refuses an input, or `null` when it accepts the input. */
export function packGroupsRefusal(input: PackInput, options: PackGroupsOptions = {}): string | null {
  const { container } = input;
  if (container.fixed !== "none" && container.fixed !== "width") return "the container has a fixed height";
  const w = container.fixed === "width" ? container.w : input.items.reduce((sum, item) => sum + (item.w > 0 ? item.w : 0), 1);
  const reason = sleatorRefusal({ ...input, container: { ...container, fixed: "width", ...(w === undefined ? {} : { w }) } });
  if (reason !== null) return reason;
  if (!((options.pad ?? 0) >= 0)) return "the padding is not 0 or more";
  const parents = new Map<string, string | undefined>();
  for (const group of options.groups ?? []) {
    if (parents.has(group.id)) return `the group ${group.id} is there two times`;
    parents.set(group.id, group.parent);
  }
  for (const id of parents.keys()) {
    const seen = new Set<string>();
    for (let at: string | undefined = id; at !== undefined; at = parents.get(at)) {
      if (seen.has(at)) return `the group ${id} is inside itself`;
      seen.add(at);
    }
  }
  return null;
}

/**
 * This function packs boxes with groups, so that the frame of a group holds only its own boxes.
 * It throws a `RangeError` for an input that `packGroupsRefusal` refuses.
 *
 * 1. The deepest groups pack their boxes first. Each group then is one box of its parent, with `pad` at each side.
 * 2. The top level packs the boxes with no group and the groups with no parent.
 * 3. The place of a box is the place in its group plus the places of the groups around it.
 *
 * In a container with a fixed width, each group has a width of at most that width. A box that is wider than its group can be throws a `RangeError`.
 */
export function packGroups(input: PackInput, options: PackGroupsOptions = {}): PackGroupsResult {
  const reason = packGroupsRefusal(input, options);
  if (reason !== null) throw new RangeError(`packGroups: ${reason}`);
  const { pad = 0 } = options;
  const limit = input.container.fixed === "width" ? input.container.w! : undefined;
  const parentOf = new Map((options.groups ?? []).map((g) => [g.id, g.parent] as const));
  const run = options.pack ?? ((level: PackInput): PackOutput => (level.container.fixed === "none" ? packWith("aspect-fit", level, { strategy: "maxrects", options: { rule: "bl" } }) : packWith("maxrects", level, { rule: "bl" })));

  // The children of each group. The empty key is the top level. A group takes the turn of its first box
  const children = new Map<string, { item?: Item; group?: string }[]>([["", []]]);
  const key = (group: string | undefined): string => (group === undefined ? "" : `g ${group}`);
  const open = (group: string): void => {
    if (children.has(key(group))) return;
    children.set(key(group), []);
    const parent = parentOf.get(group);
    if (parent !== undefined) open(parent);
    children.get(key(parent))!.push({ group });
  };
  for (const item of byRank(input.items)) {
    if (item.group !== undefined) open(item.group);
    children.get(key(item.group))!.push({ item });
  }

  let levels = 0;
  const solve = (group: string | undefined, depth: number): { w: number; h: number; output: Placement[]; frames: GroupFrame[] } => {
    const inner = limit === undefined ? undefined : limit - 2 * pad * depth;
    const parts = children.get(key(group))!.map((child, index) => ({ child, id: `${index}`, solved: child.group === undefined ? undefined : solve(child.group, depth + 1) }));
    const items = parts.map(({ child, id, solved }): Item => ({ id, w: solved?.w ?? child.item!.w, h: solved?.h ?? child.item!.h }));
    const widest = items.reduce((most, item) => Math.max(most, item.w), 0);
    if (inner !== undefined && widest > inner) throw new RangeError(`packGroups: a box of the width ${widest} does not fit the inner width ${inner}`);
    // A group in a strip packs with a free width first. A result that is too wide packs again with the width of the strip
    const free: PackInput = { container: { fixed: "none", aspect: input.container.aspect ?? 1 }, items };
    const strip = (w: number): PackInput => ({ container: { fixed: "width", w }, items });
    let packed = depth === 0 && inner !== undefined ? run(strip(inner), depth) : run(free, depth);
    if (inner !== undefined && packed.size.w > inner) packed = run(strip(inner), depth);
    levels += 1;
    const at = new Map(packed.placements.map((p) => [p.id, p] as const));
    const output: Placement[] = [];
    const frames: GroupFrame[] = [];
    let right = 0;
    let bottom = 0;
    const edge = depth === 0 ? 0 : pad;
    for (const [index, { child, id, solved }] of parts.entries()) {
      const p = at.get(id);
      if (p === undefined) throw new RangeError("packGroups: the packer of a level gave no place to a box");
      const x = p.x + edge;
      const y = p.y + edge;
      right = Math.max(right, x + items[index]!.w + edge);
      bottom = Math.max(bottom, y + items[index]!.h + edge);
      if (solved === undefined) output.push({ id: child.item!.id, x, y });
      else {
        frames.push({ id: child.group!, x, y, w: solved.w, h: solved.h, depth });
        for (const q of solved.output) output.push({ ...q, x: q.x + x, y: q.y + y });
        for (const f of solved.frames) frames.push({ ...f, x: f.x + x, y: f.y + y });
      }
    }
    return { w: right, h: bottom, output, frames };
  };
  const top = solve(undefined, 0);
  const places = new Map(top.output.map((p) => [p.id, p] as const));
  const output: PackOutput = {
    placements: input.items.map((item) => places.get(item.id)!),
    overflow: [],
    size: { w: limit ?? top.w, h: top.h },
    moved: [],
    trace: [{ id: GROUPS_STAGE, measures: { "pack.groups.count": top.frames.length, "pack.groups.levels": levels } }],
  };
  return { output, groups: top.frames };
}
