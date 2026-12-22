// The front chain of roadmap item k93: circles of a group, and nested circles of a tree.
import { describe, expect, it } from "vitest";
import { circleOverlaps, circlesOutside, mulberry32, type Item, type PackInput, type TreemapNode } from "@mark1russell7/packing";
import { circleTreemap, FRONT_CHAIN_STAGE, frontChain, frontChainRefusal, packFrontChain, type CircleNode } from "./front-chain.ts";

const disc = (id: string, r: number, extra: Partial<Item> = {}): Item => ({ id, w: 2 * r, h: 2 * r, shape: { kind: "circle", cx: r, cy: r, r }, ...extra });
const open = (items: readonly Item[], extra: Partial<PackInput> = {}): PackInput => ({ container: { fixed: "none", shape: { kind: "circle", cx: 0, cy: 0, r: 1 } }, items, ...extra });

/** This function gives the least clear distance of the pairs. */
function clearance(radii: readonly number[], centers: readonly { cx: number; cy: number }[]): number {
  let least = Infinity;
  for (let i = 0; i < radii.length; i++) for (let j = 0; j < i; j++) least = Math.min(least, Math.hypot(centers[i]!.cx - centers[j]!.cx, centers[i]!.cy - centers[j]!.cy) - radii[i]! - radii[j]!);
  return least;
}

describe("the front chain", () => {
  it("puts three circles so that each one touches the other two, and a fourth one outside", () => {
    const radii = [3, 2, 1, 1];
    const { centers, front } = frontChain(radii);
    const d = (i: number, j: number): number => Math.hypot(centers[i]!.cx - centers[j]!.cx, centers[i]!.cy - centers[j]!.cy);
    expect(d(0, 1)).toBeCloseTo(5, 12);
    expect(d(0, 2)).toBeCloseTo(4, 12);
    expect(d(1, 2)).toBeCloseTo(3, 12);
    expect(clearance(radii, centers)).toBeGreaterThan(-1e-12);
    expect(front).toBeGreaterThanOrEqual(3);
  });

  it("gives no overlap, and each circle touches two circles before it", () => {
    const rng = mulberry32(11);
    let cuts = 0;
    for (let k = 0; k < 40; k++) {
      const radii = Array.from({ length: 5 + Math.floor(rng() * 60) }, () => (k % 4 === 0 ? 1 : k % 4 === 1 ? 1 + rng() : 0.01 + 20 * rng() ** 6));
      const got = frontChain(radii);
      cuts += got.cuts;
      const most = Math.max(...radii);
      expect(clearance(radii, got.centers)).toBeGreaterThan(-1e-10 * most);
      for (let i = 2; i < radii.length; i++) {
        let touches = 0;
        for (let j = 0; j < i; j++) if (Math.abs(Math.hypot(got.centers[i]!.cx - got.centers[j]!.cx, got.centers[i]!.cy - got.centers[j]!.cy) - radii[i]! - radii[j]!) < 1e-9 * most) touches++;
        expect(touches).toBeGreaterThanOrEqual(2);
      }
    }
    // The case where a new circle hits the chain is in the sample
    expect(cuts).toBeGreaterThan(100);
  });

  it("takes 0, 1 and 2 circles, and a radius of 0", () => {
    expect(frontChain([]).centers).toEqual([]);
    expect(frontChain([4]).centers).toEqual([{ cx: 0, cy: 0 }]);
    expect(frontChain([4, 1]).centers).toEqual([{ cx: 0, cy: 0 }, { cx: 5, cy: 0 }]);
    expect(frontChain([0, 0, 0, 0]).centers).toHaveLength(4);
    expect(() => frontChain([1, -1])).toThrow(RangeError);
  });
});

describe("packFrontChain", () => {
  const rng = mulberry32(5);
  const items = Array.from({ length: 40 }, (_, i) => disc(`c${i}`, 1 + 9 * rng(), i % 5 === 0 ? { margin: 1 } : {}));

  it("keeps the gap and the margins, and the container has each circle in it", () => {
    for (const order of ["radius", "input"] as const) {
      const input = open(items, { gap: 2, container: { fixed: "none", inset: 3, shape: { kind: "circle", cx: 0, cy: 0, r: 1 } } });
      const out = packFrontChain(input, { order });
      expect(out.placements.map((p) => p.id)).toEqual(items.map((i) => i.id));
      expect(circleOverlaps(input, out, 1e-9)).toBe(0);
      expect(circlesOutside(input, out, 1e-9)).toBe(0);
      expect(out.size.w).toBe(out.size.h);
      expect(out.trace![0]).toMatchObject({ id: FRONT_CHAIN_STAGE, measures: { "pack.overflow": 0, "circles.radius": out.size.w / 2 } });
    }
  });

  it("puts the first circles of the input order in the middle", () => {
    const ranked = items.map((i, k) => ({ ...i, rank: items.length - k }));
    const out = packFrontChain(open(ranked), { order: "input" });
    const middle = out.size.w / 2;
    const far = (id: string): number => {
      const p = out.placements.find((q) => q.id === id)!;
      const r = items.find((i) => i.id === id)!.w / 2;
      return Math.hypot(p.x + r - middle, p.y + r - middle);
    };
    const mean = (ids: readonly string[]): number => ids.reduce((s, id) => s + far(id), 0) / ids.length;
    expect(mean(items.slice(-10).map((i) => i.id))).toBeLessThan(mean(items.slice(0, 10).map((i) => i.id)));
  });

  it("gives a hexagon of 7 equal circles, the best packing of 7", () => {
    expect(packFrontChain(open(Array.from({ length: 7 }, (_, i) => disc(`e${i}`, 1)))).size.w).toBeCloseTo(6, 10);
  });

  it("goes to the center of a circle of a fixed size, and the last circles that do not fit go to the overflow", () => {
    const free = packFrontChain(open(items));
    const fixed = (r: number): PackInput => open(items, { container: { fixed: "size", w: 2 * r, h: 2 * r, shape: { kind: "circle", cx: r + 5, cy: r, r } } });
    const wide = fixed(free.size.w / 2 + 4);
    const all = packFrontChain(wide);
    expect(all.overflow).toEqual([]);
    expect(all.size).toEqual({ w: free.size.w + 8, h: free.size.w + 8 });
    // The box of the free circle starts at -1, and the box of the fixed circle at 5 with 4 of free space on each side
    for (const [i, p] of all.placements.entries()) expect(p.x - free.placements[i]!.x).toBeCloseTo(10, 9);
    const small = fixed(free.size.w * 0.4);
    for (const order of ["radius", "input"] as const) {
      const out = packFrontChain(small, { order });
      expect(out.overflow.length).toBeGreaterThan(0);
      expect(out.placements.length).toBeGreaterThan(0);
      expect([...out.placements.map((p) => p.id), ...out.overflow].sort()).toEqual(items.map((i) => i.id).sort());
      expect(circleOverlaps(small, out, 1e-9)).toBe(0);
      expect(circlesOutside(small, out, 1e-9)).toBe(0);
      expect(out.trace![0]!.measures!["pack.overflow"]).toBe(out.overflow.length);
    }
    const huge = packFrontChain(open([disc("huge", 9), disc("a", 1), disc("b", 1)], { container: { fixed: "size", w: 8, h: 8, shape: { kind: "circle", cx: 4, cy: 4, r: 4 } } }));
    expect(huge.overflow).toEqual(["huge"]);
    expect(huge.placements.map((p) => p.id)).toEqual(["a", "b"]);
  });

  it("refuses an input that it cannot pack", () => {
    expect(frontChainRefusal(open(items))).toBeNull();
    expect(frontChainRefusal({ container: { fixed: "width", w: 10 }, items })).toMatch(/fixed "none"/);
    expect(frontChainRefusal({ container: { fixed: "size", w: 10, h: 10 }, items })).toMatch(/needs the shape circle/);
    expect(frontChainRefusal(open([{ id: "r", w: 1, h: 1 }]))).toMatch(/not a circle/);
    expect(frontChainRefusal(open([disc("l", 1, { locked: true, x: 0, y: 0 })]))).toMatch(/locked/);
    expect(frontChainRefusal(open(items, { pairGaps: [{ a: "c0", b: "c1", gap: 3 }] }))).toMatch(/pairGaps/);
    expect(() => packFrontChain({ container: { fixed: "width", w: 10 }, items })).toThrow(RangeError);
    expect(() => packFrontChain(open(items), { order: "none" as "input" })).toThrow(RangeError);
    expect(packFrontChain(open([])).size).toEqual({ w: 0, h: 0 });
  });
});

describe("circleTreemap", () => {
  const rng = mulberry32(9);
  const tree: TreemapNode[] = Array.from({ length: 5 }, (_, i) => ({
    id: `g${i}`,
    children: Array.from({ length: 3 + i }, (_x, j): TreemapNode => (j === 0 ? { id: `g${i}.0`, children: [{ id: `g${i}.0.a`, weight: 2 }, { id: `g${i}.0.b`, weight: 1 + rng() }] } : { id: `g${i}.${j}`, weight: 1 + 20 * rng() })),
  }));

  it("gives each leaf the area of its weight, each child in its parent, and no overlap of two children", () => {
    for (const padding of [0, 0.5]) {
      const { root, nodes } = circleTreemap(tree, { padding });
      const byId = new Map(nodes.map((n) => [n.id, n]));
      const visit = (group: readonly TreemapNode[], parent: { cx: number; cy: number; r: number }, depth: number): void => {
        const own = group.map((g) => byId.get(g.id)!);
        for (const [i, c] of own.entries()) {
          expect(c.depth).toBe(depth);
          expect(Math.hypot(c.cx - parent.cx, c.cy - parent.cy) + c.r + padding).toBeLessThanOrEqual(parent.r + 1e-9);
          for (const o of own.slice(0, i)) expect(Math.hypot(c.cx - o.cx, c.cy - o.cy)).toBeGreaterThanOrEqual(c.r + o.r + padding - 1e-9);
          const node = group[i]!;
          expect(c.leaf).toBe(node.children === undefined);
          if (node.children === undefined) expect(c.r ** 2).toBeCloseTo(node.weight, 9);
          else visit(node.children, c, depth + 1);
        }
      };
      visit(tree, root, 0);
    }
  });

  it("gives each parent before its children, and the same circles two times", () => {
    const { nodes } = circleTreemap(tree);
    const at = (id: string): number => nodes.findIndex((n: CircleNode) => n.id === id);
    expect(at("g0")).toBeLessThan(at("g0.0"));
    expect(at("g0.0")).toBeLessThan(at("g0.0.a"));
    expect(circleTreemap(tree)).toEqual(circleTreemap(tree));
    expect(circleTreemap([])).toEqual({ root: { cx: 0, cy: 0, r: 0 }, nodes: [] });
  });

  it("refuses a weight that is not positive, a branch with no children and a bad padding", () => {
    expect(() => circleTreemap([{ id: "a", weight: 0 }])).toThrow(RangeError);
    expect(() => circleTreemap([{ id: "a", children: [] }])).toThrow(RangeError);
    expect(() => circleTreemap(tree, { padding: -1 })).toThrow(RangeError);
  });
});
