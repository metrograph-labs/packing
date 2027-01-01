// The greedy legalizer of roadmap item k82. Each test uses made-up rows and made-up chains.
import { describe, expect, it } from "vitest";
import { CHANGE_WALK_KINDS, CHANGE_WALK_STEPS, changeWalk, checkHard, measureChange, mulberry32, packWith, toPackInput, type PackInput, type PackOutput } from "@mark1russell7/packing";
import { LEGALIZE_ORDERS, LEGALIZE_STAGE, legalizeNear, nearestPlace } from "./legalize-near.ts";
import type { SpaceRect } from "./space.ts";

/** This function counts the hard rule breaks of a layout, with the unplaced items. */
const breaks = (input: PackInput, output: PackOutput): number =>
  Object.values(checkHard(input, output)).reduce<number>((sum, v) => sum + (typeof v === "number" ? v : 0), 0) + output.overflow.length;

/** This function gives the measures of the trace stage. */
const measuresOf = (output: PackOutput): Record<string, number> => output.trace!.find((s) => s.id === LEGALIZE_STAGE)!.measures as Record<string, number>;

/** This function gives one step of a chain with a gap, margins, an inset, two obstacles and one locked item. */
function crowded(seed: number, kind: (typeof CHANGE_WALK_KINDS)[number], step: number, count = 20): PackInput {
  const input = toPackInput(changeWalk.generate(seed, { kind, step, count }));
  const w = input.container.w! + 60;
  return {
    ...input,
    container: { ...input.container, w, inset: 3 },
    gap: 2,
    items: [
      ...input.items.map((item, i) => (i % 4 === 0 ? { ...item, margin: { left: 1, top: 2, right: 3, bottom: 0 } } : item)),
      { id: "lock", w: 12, h: 9, x: w - 40, y: 30, locked: true },
    ],
    obstacles: [
      { id: "o1", region: { kind: "rect", x: 20, y: 10, w: 25, h: 14 } },
      { id: "o2", region: { kind: "rect", x: w / 2, y: 45, w: 10, h: 30 } },
    ],
  };
}

describe("nearestPlace", () => {
  it("is at the least distance of a whole-number grid on 300 made-up areas", () => {
    let blockedTargets = 0;
    for (let seed = 1; seed <= 300; seed++) {
      const r = mulberry32(seed);
      const int = (n: number): number => Math.floor(r() * n);
      const area = { w: 16, h: seed % 3 === 0 ? Infinity : 14 };
      const blocked: SpaceRect[] = Array.from({ length: 1 + int(6) }, () => ({ x: int(14), y: int(12), w: 1 + int(7), h: 1 + int(6) }));
      const [w, h, target] = [1 + int(5), 1 + int(5), { x: int(18) - 1, y: int(16) - 1 }];
      const free = (x: number, y: number): boolean => blocked.every((b) => b.x >= x + w || b.x + b.w <= x || b.y >= y + h || b.y + b.h <= y);
      let least = Infinity;
      for (let x = 0; x + w <= area.w; x++) for (let y = 0; y + h <= Math.min(area.h, 40); y++) if (free(x, y)) least = Math.min(least, Math.hypot(x - target.x, y - target.y));
      const place = nearestPlace(blocked, area, w, h, target);
      if (least > 0) blockedTargets++;
      if (place === undefined) expect(least, `seed ${seed}`).toBe(Infinity);
      else {
        expect(free(place.x, place.y), `seed ${seed}`).toBe(true);
        expect(Math.hypot(place.x - target.x, place.y - target.y), `seed ${seed}`).toBeCloseTo(least, 9);
      }
    }
    expect(blockedTargets).toBeGreaterThan(100);
  });

  it("gives no place to a box that is larger than the area, or to a box in a full area", () => {
    expect(nearestPlace([], { w: 5, h: 5 }, 6, 1, { x: 0, y: 0 })).toBeUndefined();
    expect(nearestPlace([{ x: 0, y: 0, w: 5, h: 5 }], { w: 5, h: 5 }, 1, 1, { x: 0, y: 0 })).toBeUndefined();
  });
});

describe("legalizeNear", () => {
  it("has 0 hard breaks on each chain with obstacles, a lock, a gap, margins and an inset", () => {
    let steps = 0;
    for (const order of LEGALIZE_ORDERS) for (const kind of CHANGE_WALK_KINDS) for (let seed = 1; seed <= 3; seed++) {
      let output = legalizeNear(crowded(seed, kind, 0), undefined, { order });
      for (let step = 1; step <= CHANGE_WALK_STEPS; step++) {
        const input = crowded(seed, kind, step);
        output = legalizeNear(input, output, { order });
        expect(breaks(input, output), `${order} ${kind} seed ${seed} step ${step}`).toBe(0);
        steps++;
      }
    }
    expect(steps).toBe(240);
  });

  it("keeps each box of an unchanged input at its exact place, in each order", () => {
    for (const order of LEGALIZE_ORDERS) {
      const input = crowded(4, "add", 0);
      const base = packWith("maxrects", input, {}, 1);
      const after = legalizeNear(input, base, { order });
      expect(new Map(after.placements.map((p) => [p.id, [p.x, p.y]]))).toEqual(new Map(base.placements.map((p) => [p.id, [p.x, p.y]])));
      expect(measuresOf(after)).toEqual({ "legalize.moved": 0, "legalize.distance": 0, "legalize.new": 0 });
    }
  });

  it("moves a box out of a new obstacle by the least distance, and moves no other box", () => {
    const base: PackInput = { container: { fixed: "size", w: 100, h: 100 }, items: [{ id: "a", w: 10, h: 10 }, { id: "b", w: 10, h: 10 }] };
    const previous = { placements: [{ id: "a", x: 40, y: 40 }, { id: "b", x: 70, y: 70 }] };
    const after = legalizeNear({ ...base, obstacles: [{ id: "o", region: { kind: "rect", x: 47, y: 30, w: 20, h: 40 } }] }, previous);
    expect(after.placements).toEqual([{ id: "a", x: 37, y: 40 }, { id: "b", x: 70, y: 70 }]);
    expect(measuresOf(after)).toEqual({ "legalize.moved": 1, "legalize.distance": 3, "legalize.new": 0 });
  });

  it("puts a new box after the box before it, and in the next row when the right has no room", () => {
    const input: PackInput = { container: { fixed: "width", w: 25 }, items: [{ id: "a", w: 10, h: 5 }, { id: "b", w: 10, h: 5 }, { id: "c", w: 10, h: 5 }] };
    expect(legalizeNear(input).placements).toEqual([{ id: "a", x: 0, y: 0 }, { id: "b", x: 10, y: 0 }, { id: "c", x: 0, y: 5 }]);
  });

  it("reads the place of an item when the input has no base layout", () => {
    const input: PackInput = { container: { fixed: "size", w: 50, h: 50 }, items: [{ id: "a", w: 10, h: 10, x: 5, y: 5 }, { id: "b", w: 10, h: 10, x: 12, y: 5 }] };
    expect(legalizeNear(input).placements).toEqual([{ id: "a", x: 5, y: 5 }, { id: "b", x: 15, y: 5 }]);
  });

  it("keeps the turn of a turnable box, with its margins", () => {
    const input: PackInput = { container: { fixed: "size", w: 40, h: 40 }, items: [{ id: "a", w: 20, h: 6, turnable: true, margin: { left: 1, top: 2, right: 3, bottom: 4 } }] };
    const previous = { placements: [{ id: "a", x: 10, y: 12, turn: 90 as const }] };
    const after = legalizeNear(input, previous);
    expect(after.placements).toEqual(previous.placements);
    expect(breaks(input, after)).toBe(0);
    const near = legalizeNear({ ...input, items: [...input.items, { id: "lock", w: 8, h: 8, x: 10, y: 12, locked: true }] }, previous);
    expect(near.placements.find((p) => p.id === "a")!.turn).toBe(90);
    expect(breaks({ ...input, items: [...input.items, { id: "lock", w: 8, h: 8, x: 10, y: 12, locked: true }] }, near)).toBe(0);
  });

  it("gives a box with no free place to the overflow", () => {
    const input: PackInput = { container: { fixed: "size", w: 10, h: 10 }, items: [{ id: "a", w: 10, h: 6 }, { id: "b", w: 10, h: 6 }, { id: "c", w: 11, h: 1 }] };
    expect([...legalizeNear(input).overflow].sort()).toEqual(["b", "c"]);
  });

  it("moves less than a fresh packing over 60 steps", () => {
    let near = 0;
    let fresh = 0;
    for (const kind of ["add", "remove", "resize"] as const) for (let seed = 1; seed <= 4; seed++) {
      let input = crowded(seed, kind, 0);
      let output = packWith("maxrects", input, {}, seed);
      for (let step = 1; step <= CHANGE_WALK_STEPS; step++) {
        const next = crowded(seed, kind, step);
        fresh += measureChange(input, packWith("maxrects", input, {}, seed), next, packWith("maxrects", next, {}, seed))["pack.stability.mean"];
        const after = legalizeNear(next, output);
        near += measureChange(input, output, next, after)["pack.stability.mean"];
        input = next;
        output = after;
      }
    }
    expect(near).toBeLessThan(fresh / 4);
  });

  it("refuses a round container and an unknown order", () => {
    const items = [{ id: "a", w: 1, h: 1 }];
    expect(() => legalizeNear({ container: { fixed: "size", w: 10, h: 10, shape: { kind: "circle", cx: 5, cy: 5, r: 5 } }, items })).toThrow(/containerShape/);
    expect(() => legalizeNear({ container: { fixed: "width", w: 10 }, items }, undefined, { order: "z" as never })).toThrow(RangeError);
  });
});
