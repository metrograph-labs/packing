// The ways to give items to the parts (roadmap item k43), against an enumeration and through a placement.

import { describe, expect, test } from "vitest";
import {
  ASSIGNS, binAssignment, checkHard, createContext, measure, mulberry32, obstacleCuts, oneRegion, orderFlow, packAssigned, readingGreedy, rectGrid, strategy, toPackInput, type Item, type PackInput, type PackOutput, type Part,
} from "@mark1russell7/packing";

const box = (id: string, w: number, h: number): Item => ({ id, w, h });
const part = (id: string, w: number, h: number): Part => ({ id, x: 0, y: 0, w, h });
const ids = (lists: ReadonlyMap<string, readonly Item[]>): Record<string, string[]> => Object.fromEntries([...lists].map(([id, items]) => [id, items.map((i) => i.id)]));

const items = [box("a", 5, 5), box("b", 8, 8), box("c", 2, 2), box("d", 9, 9)];
const parts = [part("p", 10, 5), part("q", 10, 20)];

describe("the assignments", () => {
  test("the greedy one goes back to an earlier part, and the flow does not", () => {
    // `c` fits in the free area of the first part, but `b` before it is in the second part
    expect(ids(readingGreedy.assign(items, parts, { fill: 1 }))).toEqual({ p: ["a", "c"], q: ["b", "d"] });
    expect(ids(orderFlow.assign(items, parts, { fill: 1 }))).toEqual({ p: ["a"], q: ["b", "c", "d"] });
  });

  test("the bins take the largest items first, and a part with a free side comes last", () => {
    const open = [part("open", 10, Infinity), part("p", 10, 10)];
    expect(ids(binAssignment.assign(items, open, { fill: 1 }))).toEqual({ open: ["a", "b"], p: ["c", "d"] });
    // An item that fits no part is in no list
    expect(ids(binAssignment.assign([box("x", 11, 1)], open))).toEqual({ open: [], p: [] });
    expect(ids(binAssignment.assign([{ ...box("x", 11, 1), turnable: true }], open))).toEqual({ open: ["x"], p: [] });
  });

  test("the flow has the least area out of the parts and then the least area in a free part, as an enumeration finds it", () => {
    for (let seed = 1; seed <= 60; seed += 1) {
      const random = mulberry32(seed);
      const pick = (hi: number): number => 1 + Math.floor(random() * hi);
      const list = Array.from({ length: 6 }, (_, i) => box(`i${i}`, pick(8), pick(8)));
      const bins = [part("a", 8, pick(10)), part("b", 6, pick(10)), part("c", 8, seed % 2 === 0 ? Infinity : pick(8))];
      const cost = (owner: readonly number[]): [number, number] | undefined => {
        const used = [0, 0, 0];
        let out = 0;
        for (const [i, p] of owner.entries()) {
          const item = list[i]!;
          if (p === 3) out += item.w * item.h;
          else if (item.w > bins[p]!.w || item.h > bins[p]!.h) return undefined;
          else used[p]! += item.w * item.h;
        }
        if (bins.some((b, p) => used[p]! > b.w * b.h)) return undefined;
        return [out, bins.reduce((sum, b, p) => sum + (b.h === Infinity ? used[p]! : 0), 0)];
      };
      // The run of one part has no item out of it in the middle
      const contiguous = (owner: readonly number[]): boolean => owner.every((p, i) => p !== 3 || owner.lastIndexOf(owner.slice(0, i).findLast((q) => q !== 3) ?? -1) < i);
      let best: [number, number] = [Infinity, Infinity];
      const walk = (owner: number[], last: number): void => {
        if (owner.length === list.length) {
          const c = contiguous(owner) ? cost(owner) : undefined;
          if (c !== undefined && (c[0] < best[0] || (c[0] === best[0] && c[1] < best[1]))) best = c;
          return;
        }
        for (let p = last; p < 3; p += 1) walk([...owner, p], p);
        walk([...owner, 3], last);
      };
      walk([], 0);
      const got = orderFlow.assign(list, bins, { fill: 1 });
      const owner = list.map((item) => {
        const p = bins.findIndex((b) => got.get(b.id)!.includes(item));
        return p < 0 ? 3 : p;
      });
      const flow = owner.filter((p) => p !== 3);
      expect(flow).toEqual(flow.toSorted((a, b) => a - b));
      expect(cost(owner)).toEqual(best);
    }
  });

  test("a fill of 0 has a clear error", () => {
    for (const assign of Object.values(ASSIGNS)) expect(() => assign.assign(items, parts, { fill: 0 })).toThrow(/a fill of more than 0/);
  });
});

describe("packAssigned", () => {
  const place = strategy("maxrects");
  const options = { ...(place.defaults as object), rule: "bl" };
  const inputs = (size: "fixed" | "freeHeight"): PackInput[] =>
    (["center", "scattered", "edge"] as const).flatMap((obstacles) => [1, 2, 3, 4].map((seed) => toPackInput(rectGrid.generate(seed, { containerShape: "rect", containerSize: size, obstacles, sizes: "uniform", count: 60 })))).filter((input) => input.container.shape === undefined && (input.obstacles ?? []).every((o) => o.region.kind === "rect"));

  test("each layout is right, each item is in one list, and the flow has the fewest inversions", () => {
    const inversions = new Map<string, number>();
    for (const size of ["fixed", "freeHeight"] as const) {
      const list = inputs(size);
      expect(list.length).toBeGreaterThan(6);
      for (const input of list) for (const assign of Object.values(ASSIGNS)) {
        const output = packAssigned({ ...input, gap: 2 }, obstacleCuts, assign, place, options, createContext(0));
        expect(Object.values(checkHard({ ...input, gap: 2 }, output)).every((v) => v === 0)).toBe(true);
        expect([...output.placements.map((p) => p.id), ...output.overflow].toSorted()).toEqual(input.items.map((i) => i.id).toSorted());
        if (size === "freeHeight") expect(output.overflow).toEqual([]);
        inversions.set(assign.id, (inversions.get(assign.id) ?? 0) + measure(input, output)["pack.order.inversions"]);
        expect(output.trace?.[0]?.id).toBe(`assign:${assign.id}`);
      }
    }
    expect(inversions.get("order-flow")!).toBeLessThan(inversions.get("reading-greedy")!);
    expect(inversions.get("reading-greedy")!).toBeLessThan(inversions.get("bin-assignment")! * 0.8);
  });

  test("an item that an assignment leaves out gets a place when a part has room", () => {
    const none = { id: "none", assign: () => new Map([["band0.0", []], ["band1.1", []], ["band1.2", []], ["band2.3", []]]) };
    const input: PackInput = { container: { fixed: "size", w: 10, h: 10 }, items: [box("a", 10, 4), box("b", 4, 2)], obstacles: [{ id: "o", region: { kind: "rect", x: 4, y: 4, w: 2, h: 2 } }] };
    expect(obstacleCuts.split(input).map((p) => p.id)).toEqual(["band0.0", "band1.1", "band1.2", "band2.3"]);
    const output: PackOutput = packAssigned(input, obstacleCuts, none, place, options, createContext(0));
    expect(output.overflow).toEqual([]);
    expect(output.trace?.[0]?.measures?.["pack.assign.repaired"]).toBe(2);
  });

  test("one whole part gives the output of the strategy, and pair gaps have a clear error", () => {
    const input: PackInput = { container: { fixed: "width", w: 20 }, items };
    expect(packAssigned(input, oneRegion, orderFlow, place, options, createContext(0)).placements).toEqual(place.pack(input, options, createContext(0)).placements);
    expect(() => packAssigned({ ...input, obstacles: [{ id: "o", region: { kind: "rect", x: 0, y: 0, w: 2, h: 2 } }], pairGaps: [{ a: "a", b: "b", gap: 1 }] }, obstacleCuts, orderFlow, place, options, createContext(0))).toThrow(/pairGaps/);
  });
});
