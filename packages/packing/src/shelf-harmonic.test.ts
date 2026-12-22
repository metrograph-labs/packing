// The harmonic shelf (roadmap item k30): the bound of the height, online behavior and the refusals.

import { expect, test } from "vitest";
import { checkHard, mulberry32, shelfHarmonic, shelfHarmonicRefusal, type Item, type PackInput } from "@mark1russell7/packing";

function drawn(seed: number, count: number, w = 100): PackInput {
  const random = mulberry32(seed);
  return { container: { fixed: "width", w }, items: Array.from({ length: count }, (_, i): Item => ({ id: `i${i}`, w: 1 + random() * (w - 1) * (seed % 2 === 0 ? 1 : 0.3), h: 1 + random() * 40 })) };
}

test("the harmonic shelf keeps its bound of the height, and each layout is right", () => {
  for (let seed = 1; seed <= 60; seed += 1) {
    const input = drawn(seed, 80);
    for (const r of [0.5, 0.7]) {
      const { output, height, shelves } = shelfHarmonic(input, { r });
      expect(Object.values(checkHard(input, output)).every((v) => v === 0)).toBe(true);
      const area = input.items.reduce((sum, i) => sum + i.w * i.h, 0);
      const tallest = Math.max(...input.items.map((i) => i.h));
      expect(height).toBeLessThan(((2 / r) * area) / 100 + (6 * tallest) / (r * (1 - r)));
      expect(output.trace?.[0]?.measures?.["pack.shelf.count"]).toBe(shelves);
    }
  }
});

test("a later item changes no place", () => {
  const input = drawn(3, 50);
  const all = shelfHarmonic(input).output.placements;
  for (const n of [1, 10, 49]) expect(shelfHarmonic({ ...input, items: input.items.slice(0, n) }).output.placements).toEqual(all.slice(0, n));
});

test("narrow and wide items go on different shelves", () => {
  const input: PackInput = { container: { fixed: "width", w: 12 }, items: [[7, 1], [4, 1], [7, 1], [4, 1], [4, 1], [5, 1]].map(([w, h], i) => ({ id: `i${i}`, w: w!, h: h! })) };
  const { output, shelves } = shelfHarmonic(input);
  // The classes: 7 -> 1 for each shelf, 4 -> 3 for each shelf, 5 -> 2 for each shelf
  expect(output.placements.map((p) => [p.x, p.y])).toEqual([[0, 0], [0, 1], [0, 2], [4, 1], [8, 1], [0, 3]]);
  expect(shelves).toBe(4);
});

test("the harmonic shelf refuses an input or an option that it cannot use", () => {
  const input = drawn(1, 3);
  expect(shelfHarmonicRefusal(input)).toBeNull();
  expect(() => shelfHarmonic({ ...input, gap: 2 })).toThrow(/^shelfHarmonic: /);
  expect(() => shelfHarmonic(input, { r: 1 })).toThrow(/r must be/);
  expect(() => shelfHarmonic(input, { classes: 1 })).toThrow(/count of classes/);
});
