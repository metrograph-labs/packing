// The read of roadmap item k31: each new idea against the published method that its prediction names, on made-up strips.
// It counts and measures layouts only, so it has no time in it. It writes one JSON line for each idea.
//
//   node --no-warnings bench/ideas.ts        the read
//   node --no-warnings bench/ideas.ts 20     the read with 20 seeds for each family

import { rectCenter } from "@mark1russell7/layout-contract";
import { mean } from "@mark1russell7/rigor-statistics";
import { measure, mulberry32, packGroups, packWith, rankMaxRects, rowsStack, shelfLookahead, treemapShelf, type Item, type PackInput, type PackOutput } from "@mark1russell7/packing";

/** The families of the sizes: many sizes, a few card sizes, and wide boxes with small boxes between them. */
export const IDEA_FAMILIES = ["mixed", "cards", "wide"] as const;

/** The read of one idea: the mean of each measure for the idea and for the method that it is compared with. */
export interface IdeaRead {
  readonly idea: string;
  readonly against: string;
  readonly family: string;
  readonly inputs: number;
  readonly mean: Readonly<Record<string, { readonly idea: number; readonly against: number }>>;
}

/** This function gives the items of a made-up input. */
export function ideaItems(family: (typeof IDEA_FAMILIES)[number], seed: number, count: number): Item[] {
  const random = mulberry32(seed);
  return Array.from({ length: count }, (_, i): Item => {
    const id = `i${i}`;
    const group = `g${Math.floor(i / 8)}`;
    if (family === "cards") return { id, group, w: 60 + 30 * Math.floor(random() * 4), h: 40 + 40 * Math.floor(random() * 3) };
    if (family === "wide" && random() < 0.25) return { id, group, w: 200 + Math.floor(random() * 200), h: 40 + Math.floor(random() * 80) };
    return { id, group, w: 20 + Math.floor(random() * 140), h: 20 + Math.floor(random() * 140) };
  });
}

/** This function gives the total distance between the centers of the linked boxes of a layout. */
export function linkLength(input: PackInput, output: PackOutput): number {
  const places = new Map(output.placements.map((p) => [p.id, p] as const));
  const center = input.items.map((item) => {
    const p = places.get(item.id);
    return p === undefined ? undefined : rectCenter({ x: p.x, y: p.y, w: item.w, h: item.h });
  });
  return (input.links ?? []).reduce((sum, link) => {
    const a = center[link.a];
    const b = center[link.b];
    return a === undefined || b === undefined ? sum : sum + Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
  }, 0);
}

/** One comparison: the idea, the published method, the container and the measures. */
interface Comparison {
  readonly idea: string;
  readonly against: string;
  readonly free?: true;
  readonly ids: readonly string[];
  readonly run: (input: PackInput) => PackOutput;
  readonly other: (input: PackInput) => PackOutput;
}

const bottomLeft = (input: PackInput): PackOutput => packWith("maxrects", input, { rule: "bl" });

/** The comparisons, in the order of the catalog. */
const COMPARISONS: readonly Comparison[] = [
  { idea: "new-rank-maxrects", against: "maxrects-bl", ids: ["pack.whitespace", "pack.order.inversions"], run: (input) => rankMaxRects(input).output, other: bottomLeft },
  { idea: "new-shelf-lookahead", against: "shelf-nf", ids: ["pack.whitespace", "pack.order.inversions"], run: (input) => shelfLookahead(input).output, other: (input) => packWith("shelf", input, { sortOrder: "input", fit: "next" }) },
  { idea: "new-shelf-lookahead", against: "the same function with k = 1", ids: ["pack.whitespace", "pack.order.inversions"], run: (input) => shelfLookahead(input).output, other: (input) => shelfLookahead(input, { k: 1 }).output },
  { idea: "new-treemap-shelf", against: "shelf-nfdh", free: true, ids: ["pack.whitespace", "pack.aspect"], run: treemapShelf, other: (input) => packWith("aspect-fit", input, { strategy: "shelf", options: { fit: "next" } }) },
  { idea: "new-kp-rows-fill", against: "rows-gap-fill", ids: ["pack.whitespace", "pack.raggedness", "pack.order.breaks"], run: (input) => rowsStack(input).output, other: (input) => packWith("rows", input) },
  { idea: "new-group-recursive", against: "maxrects-bl", ids: ["pack.area", "pack.groups.area"], run: (input) => packGroups(input).output, other: bottomLeft },
  { idea: "new-port-aware", against: "maxrects-bl", ids: ["pack.whitespace", "pack.links.length"], run: (input) => packWith("maxrects", input, { rule: "wire" }), other: bottomLeft },
];

/** This function gives the sum of the areas of the hulls of the groups of an input. */
function groupArea(input: PackInput, output: PackOutput): number {
  const size = new Map(input.items.map((item) => [item.id, item] as const));
  const hulls = new Map<string, [number, number, number, number]>();
  for (const p of output.placements) {
    const item = size.get(p.id)!;
    const [x0, y0, x1, y1] = hulls.get(item.group ?? "") ?? [Infinity, Infinity, -Infinity, -Infinity];
    hulls.set(item.group ?? "", [Math.min(x0, p.x), Math.min(y0, p.y), Math.max(x1, p.x + item.w), Math.max(y1, p.y + item.h)]);
  }
  return [...hulls.values()].reduce((sum, [x0, y0, x1, y1]) => sum + (x1 - x0) * (y1 - y0), 0);
}

/** This function reads one measure of a layout. The two measures of the bench are the area of the group hulls and the length of the links. */
function valueOf(id: string, input: PackInput, output: PackOutput): number {
  if (id === "pack.groups.area") return groupArea(input, output);
  if (id === "pack.links.length") return linkLength(input, output);
  return (measure(input, output) as unknown as Record<string, number>)[id]!;
}

/** This function reads each idea on each family. */
export function ideasRead(seeds: number, count = 60): IdeaRead[] {
  const reads: IdeaRead[] = [];
  for (const { idea, against, free, ids, run, other } of COMPARISONS) {
    for (const family of IDEA_FAMILIES) {
      const values = new Map(ids.map((id) => [id, { idea: [] as number[], against: [] as number[] }] as const));
      for (let seed = 1; seed <= seeds; seed += 1) {
        const items = ideaItems(family, seed, count);
        const links = items.slice(1).map((_, i) => ({ a: (i * 7) % (i + 1), b: i + 1 }));
        const input: PackInput = { container: free ? { fixed: "none", aspect: 1 } : { fixed: "width", w: 800 }, items, ...(idea === "new-port-aware" ? { links } : {}) };
        // Only the idea of the groups reads them. A flat pack refuses an input with groups
        const flat: PackInput = { ...input, items: items.map(({ group: _group, ...item }) => item) };
        const mine = run(idea === "new-group-recursive" ? input : flat);
        const theirs = other(flat);
        for (const id of ids) {
          values.get(id)!.idea.push(valueOf(id, input, mine));
          values.get(id)!.against.push(valueOf(id, input, theirs));
        }
      }
      reads.push({ idea, against, family, inputs: seeds, mean: Object.fromEntries([...values].map(([id, v]) => [id, { idea: mean(v.idea), against: mean(v.against) }])) });
    }
  }
  return reads;
}

if (process.argv[1]?.endsWith("ideas.ts")) for (const read of ideasRead(Number(process.argv[2] ?? 40))) console.log(JSON.stringify(read));
