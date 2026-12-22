// The new ideas of roadmap item k31: the look-ahead shelf, the rows with a stack, the treemap shelf, the max-rects with ranks and the groups.

import { describe, expect, test } from "vitest";
import {
  checkHard, measure, mulberry32, packGroups, packGroupsRefusal, packWith, rankMaxRects, rowsStack, shelfLookahead, treemapShelf, treemapShelfRefusal, type Item, type PackInput, type PackOutput,
} from "@mark1russell7/packing";

const strip = (w: number, sizes: readonly (readonly [number, number])[]): PackInput => ({ container: { fixed: "width", w }, items: sizes.map(([iw, h], i) => ({ id: `i${i}`, w: iw, h })) });
const right = (input: PackInput, output: PackOutput): void => expect(Object.values(checkHard(input, output)).every((v) => v === 0)).toBe(true);

function drawn(seed: number, count: number, w = 100): PackInput {
  const random = mulberry32(seed);
  return strip(w, Array.from({ length: count }, () => [4 + Math.floor(random() * 40), 4 + Math.floor(random() * 40)] as const));
}
const free = (input: PackInput): PackInput => ({ ...input, container: { fixed: "none", aspect: 1 } });
const order = (input: PackInput, output: PackOutput): number => measure(input, output)["pack.order.inversions"];

describe("shelfLookahead", () => {
  test("a row leaves a wide box and takes a later box that fits", () => {
    const input = strip(10, [[6, 4], [7, 4], [4, 4], [3, 4]]);
    expect(shelfLookahead(input, { k: 1 }).height).toBe(12);
    const { output, height, left } = shelfLookahead(input, { k: 2 });
    expect(output.placements.map((p) => [p.x, p.y])).toEqual([[0, 0], [0, 4], [6, 0], [7, 4]]);
    expect([height, left]).toEqual([8, 1]);
    // A large cost keeps the order
    expect(shelfLookahead(input, { k: 2, cost: 5 }).left).toBe(0);
  });

  test("each layout is right, k = 1 keeps the order, and k = 4 is less high", () => {
    let one = 0;
    let four = 0;
    for (let seed = 1; seed <= 30; seed += 1) {
      const input = drawn(seed, 50);
      const a = shelfLookahead(input, { k: 1 });
      const b = shelfLookahead(input);
      right(input, a.output);
      right(input, b.output);
      expect(order(input, a.output)).toBe(0);
      one += a.height;
      four += b.height;
    }
    expect(four).toBeLessThan(one * 0.95);
    expect(() => shelfLookahead(drawn(1, 3), { k: 0 })).toThrow(/the window 0/);
    expect(() => shelfLookahead(drawn(1, 3), { cost: -1 })).toThrow(/the cost -1/);
    expect(() => shelfLookahead({ ...drawn(1, 3), gap: 1 })).toThrow(/^shelfLookahead: /);
  });
});

describe("rowsStack", () => {
  test("a low box takes the next box under it", () => {
    const { output, height, stacked } = rowsStack(strip(10, [[4, 8], [6, 4], [5, 4]]));
    expect(output.placements).toEqual([{ id: "i0", x: 0, y: 0 }, { id: "i1", x: 4, y: 0 }, { id: "i2", x: 4, y: 4 }]);
    expect([height, stacked]).toEqual([8, 1]);
  });

  test("each box reads before the next one, and each layout is right", () => {
    for (let seed = 1; seed <= 60; seed += 1) {
      const input = drawn(seed, 50);
      const { output } = rowsStack(input);
      right(input, output);
      expect(measure(input, output)["pack.order.breaks"]).toBe(0);
    }
    expect(rowsStack(strip(10, [])).height).toBe(0);
    expect(() => rowsStack({ ...drawn(1, 3), gap: 1 })).toThrow(/^rowsStack: /);
  });
});

describe("treemapShelf", () => {
  test("each layout is right, and its aspect is near the target", () => {
    for (let seed = 1; seed <= 40; seed += 1) {
      const input = free(drawn(seed, 50));
      const output = treemapShelf(input);
      right(input, output);
      expect(measure(input, output)["pack.aspect"]).toBeLessThan(1.8);
    }
  });

  test("one row of equal boxes, an empty input and a refusal", () => {
    expect(treemapShelf(free(strip(1, [[2, 2], [2, 2], [2, 2], [2, 2]]))).size).toEqual({ w: 4, h: 4 });
    expect(treemapShelf(free(strip(1, []))).size).toEqual({ w: 0, h: 0 });
    expect(treemapShelfRefusal(strip(10, [[2, 2]]))).toBe("the container has a fixed side");
    expect(() => treemapShelf(strip(10, [[2, 2]]))).toThrow(/^treemapShelf: /);
  });
});

describe("rankMaxRects", () => {
  test("the weight 0 gives the bottom-left rule of maxrects", () => {
    for (let seed = 1; seed <= 20; seed += 1) {
      const input = drawn(seed, 40);
      expect(rankMaxRects(input, { weight: 0 }).output.placements).toEqual(packWith("maxrects", input, { rule: "bl" }).placements);
    }
  });

  test("a weight gives fewer inversions on average, and each layout is right", () => {
    let plain = 0;
    let ranked = 0;
    for (let seed = 1; seed <= 25; seed += 1) {
      const input = drawn(seed, 50);
      const { output } = rankMaxRects(input);
      right(input, output);
      ranked += order(input, output);
      plain += order(input, rankMaxRects(input, { weight: 0 }).output);
    }
    expect(ranked).toBeLessThan(plain * 0.95);
    expect(rankMaxRects(strip(10, [])).height).toBe(0);
    expect(() => rankMaxRects(drawn(1, 2), { weight: -1 })).toThrow(/the weight -1/);
  });
});

describe("packGroups", () => {
  const grouped = (seed: number, count: number, w?: number): PackInput => {
    const input = drawn(seed, count);
    const items = input.items.map((item, i): Item => (i % 7 === 6 ? item : { ...item, group: `g${i % 7}` }));
    return { container: w === undefined ? { fixed: "none", aspect: 1 } : { fixed: "width", w }, items };
  };
  const groups = [{ id: "g0", parent: "top" }, { id: "g1", parent: "top" }, { id: "top" }, { id: "g2", parent: "g0" }];

  test("a group frame holds its boxes and no other box, in a free width and in a strip", () => {
    for (let seed = 1; seed <= 20; seed += 1) {
      for (const w of [undefined, 160]) {
        const input = grouped(seed, 42, w);
        const { output, groups: frames } = packGroups(input, { groups, pad: 3 });
        right(input, output);
        expect(frames.length).toBe(7);
        const at = new Map(output.placements.map((p) => [p.id, p] as const));
        const above = new Map(groups.map((g) => [g.id, g.parent] as const));
        for (const frame of frames) {
          for (const item of input.items) {
            let own = false;
            for (let g: string | undefined = item.group; g !== undefined; g = above.get(g)) own ||= g === frame.id;
            const p = at.get(item.id)!;
            const inside = p.x >= frame.x + 3 && p.y >= frame.y + 3 && p.x + item.w <= frame.x + frame.w - 3 && p.y + item.h <= frame.y + frame.h - 3;
            const outside = p.x >= frame.x + frame.w || p.y >= frame.y + frame.h || p.x + item.w <= frame.x || p.y + item.h <= frame.y;
            expect(own ? inside : outside).toBe(true);
          }
        }
      }
    }
  });

  test("the packer of a level is an option, and it gets the depth", () => {
    const depths: number[] = [];
    const input = grouped(1, 14, 160);
    packGroups(input, { groups, pack: (level, depth) => (depths.push(depth), packWith("shelf", { ...level, container: { fixed: "width", w: 160 } })) });
    expect(new Set(depths)).toEqual(new Set([0, 1, 2, 3]));
  });

  test("a wrong group or a box that is too wide has a clear error", () => {
    const input = grouped(1, 7);
    expect(packGroupsRefusal(input, { groups: [{ id: "a", parent: "b" }, { id: "b", parent: "a" }] })).toBe("the group a is inside itself");
    expect(packGroupsRefusal(input, { groups: [{ id: "a" }, { id: "a" }] })).toBe("the group a is there two times");
    expect(packGroupsRefusal(input, { pad: -1 })).toBe("the padding is not 0 or more");
    expect(() => packGroups({ container: { fixed: "width", w: 10 }, items: [{ id: "a", w: 9, h: 1, group: "g" }] }, { pad: 1 })).toThrow(/does not fit the inner width/);
  });
});
