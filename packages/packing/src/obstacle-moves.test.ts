// The obstacles that move at a cost (roadmap item k38): the balance of a move and its gain, and the hard rules.

import { expect, test } from "vitest";
import { checkHard, mulberry32, packMovable, packMovableRefusal, packWith, type Obstacle, type PackInput } from "@mark1russell7/packing";

const wall = (id: string, x: number, y: number, w: number, h: number, cost?: number): Obstacle => ({ id, region: { kind: "rect", x, y, w, h }, ...(cost === undefined ? {} : { move: { cost } }) });
const strip = (w: number, sizes: readonly (readonly [number, number])[], obstacles: readonly Obstacle[]): PackInput => ({
  container: { fixed: "width", w }, items: sizes.map(([iw, h], i) => ({ id: `i${i}`, w: iw, h })), obstacles,
});

test("an obstacle moves when the layout gets less high by more than the cost, and it stays when it does not", () => {
  // The wall in the middle keeps the wide box out of the first row. At the left side, the box of the width 8 fits beside it
  const input = (cost?: number): PackInput => strip(10, [[8, 4]], [wall("o", 4, 0, 2, 4, cost)]);
  const cheap = packMovable(input(0.5));
  expect(cheap.startScore).toBe(8);
  expect(cheap.output.moved).toEqual([{ id: "o", x: 0, y: 0 }]);
  expect(cheap.output.placements).toEqual([{ id: "i0", x: 2, y: 0 }]);
  expect([cheap.score, cheap.moveCost]).toEqual([6, 2]);
  expect(cheap.output.trace?.at(-1)?.measures).toMatchObject({ "pack.obstacle.moved": 1, "pack.obstacle.cost": 2, "pack.obstacle.gain": 2 });
  // A move of 4 units at the cost 1 gives a gain of 4, so it does not pay
  for (const cost of [1, 3]) expect(packMovable(input(cost))).toMatchObject({ score: 8, moveCost: 0, output: { moved: [] } });
  // With no `move`, the obstacle is fixed
  expect(packMovable(input())).toMatchObject({ score: 8, packs: 1, output: { moved: [] } });
});

test("a move makes room for an item that has no place in a fixed size", () => {
  const input: PackInput = { container: { fixed: "size", w: 10, h: 4 }, items: [{ id: "a", w: 8, h: 4 }], obstacles: [wall("o", 4, 0, 2, 4, 0.1)] };
  const { output } = packMovable(input);
  expect(output.overflow).toEqual([]);
  expect(output.moved.length).toBe(1);
  expect(Object.values(checkHard(input, output)).every((v) => v === 0)).toBe(true);
});

test("each layout is right, the score is not more than the start, and a larger cost moves less", () => {
  const distance = new Map<number, number>();
  for (let seed = 1; seed <= 25; seed += 1) {
    for (const cost of [0, 0.2, 2]) {
      const random = mulberry32(seed);
      const pick = (lo: number, hi: number): number => lo + Math.floor(random() * (hi - lo + 1));
      const sizes = Array.from({ length: 20 }, () => [pick(5, 40), pick(5, 40)] as const);
      const walls = [wall("a", 10, 5, 20, 10, cost), wall("b", 50, 30, 15, 15, cost), wall("c", 70, 0, 10, 10)];
      const input = { ...strip(100, sizes, walls), gap: seed % 3 };
      const result = packMovable(input, { maxPacks: 60 });
      expect(Object.values(checkHard(input, result.output)).every((v) => v === 0)).toBe(true);
      expect(result.score).toBeLessThanOrEqual(result.startScore);
      expect(result.packs).toBeLessThanOrEqual(60);
      expect(result.output.moved.some((m) => m.id === "c")).toBe(false);
      let sum = 0;
      for (const m of result.output.moved) sum += Math.hypot(m.x - (m.id === "a" ? 10 : 50), m.y - (m.id === "a" ? 5 : 30));
      expect(result.moveCost).toBeCloseTo(cost * sum, 9);
      distance.set(cost, (distance.get(cost) ?? 0) + sum);
    }
  }
  expect(distance.get(0)!).toBeGreaterThan(distance.get(0.2)!);
  expect(distance.get(0.2)!).toBeGreaterThan(distance.get(2)!);
});

test("the packer is an option, an obstacle can have a shape, and a wrong input has a clear error", () => {
  const round: Obstacle = { id: "o", region: { kind: "circle", cx: 5, cy: 2, r: 2 }, move: { cost: 0.1 } };
  const { output } = packMovable(strip(10, [[6, 4]], [round]), { pack: (input) => packWith("skyline", input) });
  expect(output.moved).toEqual([{ id: "o", x: 0, y: 0 }]);
  expect(packMovableRefusal(strip(10, [], [wall("o", 0, 0, 1, 1, -1)]))).toBe("obstacle o needs a move cost of 0 or more");
  expect(packMovableRefusal({ container: { fixed: "none" }, items: [] })).toBe("the container has no fixed width");
  expect(() => packMovable(strip(10, [], []), { maxPacks: 0 })).toThrow(/the count of packs 0/);
});
