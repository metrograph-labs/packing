// The read of the mental map of roadmap item k29. Each test uses made-up layouts.
import { describe, expect, it } from "vitest";
import { mentalMap, mulberry32, packWith, repackPinned, type Item, type PackInput, type PackOutput } from "@mark1russell7/packing";

const input: PackInput = { container: { fixed: "width", w: 4 }, items: ["a", "b", "c", "d"].map((id) => ({ id, w: 2, h: 2 })) };
const layout = (places: readonly (readonly [number, number])[]): PackOutput => ({ placements: places.map(([x, y], i) => ({ id: "abcd"[i]!, x, y })), overflow: [], size: { w: 4, h: 4 }, moved: [] });
const square = layout([[0, 0], [2, 0], [0, 2], [2, 2]]);

describe("mentalMap", () => {
  it("gives 1 for a layout that does not change, that slides and that grows", () => {
    expect(mentalMap(input, square, input, square)).toEqual({ staying: 4, order: 1, neighbors: 1, touching: 1 });
    expect(mentalMap(input, square, input, layout([[5, 5], [7, 5], [5, 7], [7, 7]]))).toEqual({ staying: 4, order: 1, neighbors: 1, touching: 1 });
    expect(mentalMap(input, square, input, layout([[0, 0], [6, 0], [0, 6], [6, 6]]))).toMatchObject({ order: 1, touching: 0 });
  });

  it("counts the pairs that change their order, and the touching pairs that part", () => {
    // "a" and "b" change places.
    const swapped = mentalMap(input, square, input, layout([[2, 0], [0, 0], [0, 2], [2, 2]]));
    // The orders on x: a-b turns. a-c was equal. a-d was apart and is equal now. b-c was apart and is equal now. b-d was equal.
    expect(swapped.order).toBe(5 / 6);
    // The touching pairs are a-b, a-c, b-d and c-d. The pairs a-c and b-d are now at a corner.
    expect(swapped.touching).toBe(0.5);
    expect(mentalMap(input, square, input, layout([[2, 0], [0, 0], [0, 2], [2, 2]]), { near: 2 }).neighbors).toBe(0.5);
  });

  it("reads only the boxes in the two layouts", () => {
    const fewer: PackInput = { ...input, items: input.items.slice(0, 1) };
    expect(mentalMap(input, square, fewer, layout([[2, 2]]))).toEqual({ staying: 1, order: 1, neighbors: 1, touching: 1 });
    expect(() => mentalMap(input, square, input, square, { near: 0 })).toThrow(RangeError);
  });

  it("is higher for a pin than for a fresh pack on made-up changes", () => {
    const pack = (i: PackInput): PackOutput => packWith("maxrects", i, { rule: "bl" });
    let pinned = 0;
    let fresh = 0;
    for (let seed = 1; seed <= 30; seed++) {
      const random = mulberry32(seed);
      const items = Array.from({ length: 30 }, (_, i): Item => ({ id: `i${i}`, w: 5 + Math.floor(random() * 25), h: 5 + Math.floor(random() * 25) }));
      const base: PackInput = { container: { fixed: "width", w: 100 }, items };
      const change: PackInput = { ...base, items: items.map((item, i) => (i === 3 ? { ...item, w: item.w + 7 } : item)) };
      const out = pack(base);
      const sum = (o: PackOutput): number => { const m = mentalMap(base, out, change, o); return m.order + m.neighbors + m.touching; };
      pinned += sum(repackPinned(base, out, change, pack).output);
      fresh += sum(pack(change));
    }
    expect(pinned).toBeGreaterThan(fresh);
  });
});
