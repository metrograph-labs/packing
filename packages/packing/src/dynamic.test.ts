// The packing of boxes that come and go (roadmap item k30), the online bottom-left rule, and the push with no compaction.

import { expect, test } from "vitest";
import { checkHard, dynamicPack, dynamicRefusal, dynamicStep, mulberry32, packWith, pushCascade, Rect, type DynamicEvent, type DynamicState, type Item, type PackInput } from "@mark1russell7/packing";

const strip = (w: number, sizes: readonly (readonly [number, number])[]): PackInput => ({ container: { fixed: "width", w }, items: sizes.map(([iw, h], i) => ({ id: `i${i}`, w: iw, h })) });

function events(seed: number, count: number): DynamicEvent[] {
  const random = mulberry32(seed);
  const live: string[] = [];
  const out: DynamicEvent[] = [];
  for (let i = 0; i < count; i += 1) {
    if (live.length > 5 && random() < 0.45) out.push({ remove: live.splice(Math.floor(random() * live.length), 1)[0]! });
    else {
      out.push({ add: { id: `i${i}`, w: 5 + Math.floor(random() * 30), h: 5 + Math.floor(random() * 30) } });
      live.push(`i${i}`);
    }
  }
  return out;
}

test("no box moves while it stays, and each state is right", () => {
  for (let seed = 1; seed <= 30; seed += 1) {
    let state: DynamicState = dynamicPack({ container: { fixed: "width", w: 100 }, items: [], gap: seed % 3 }, []);
    for (const event of events(seed, 80)) {
      const next = dynamicStep(state, event);
      expect(Object.values(checkHard(next.input, next.output)).every((v) => v === 0)).toBe(true);
      const at = new Map(next.output.placements.map((p) => [p.id, p] as const));
      for (const p of state.output.placements) if (!("remove" in event && event.remove === p.id)) expect(at.get(p.id)).toEqual(p);
      state = next;
    }
  }
});

test("a new box takes the lowest free place, also the place of a box that went", () => {
  const { output, peak, peakBound } = dynamicPack(strip(10, [[5, 4], [5, 4], [10, 3]]), [{ remove: "i1" }, { add: { id: "n", w: 4, h: 4 } }, { add: { id: "m", w: 2, h: 1 } }]);
  expect(output.placements).toEqual([{ id: "i0", x: 0, y: 0 }, { id: "i2", x: 0, y: 4 }, { id: "n", x: 5, y: 0 }, { id: "m", x: 0, y: 7 }]);
  expect(peak).toBe(8);
  expect(peakBound).toBe(7);
  expect(output.trace?.[0]).toEqual({ id: "dynamic", measures: { "pack.dynamic.events": 6, "pack.dynamic.peak": 8, "pack.dynamic.peakBound": 7 } });
});

test("a box goes around an obstacle, and a box with no place goes to the overflow", () => {
  const input: PackInput = { ...strip(10, [[6, 4], [6, 4]]), container: { fixed: "size", w: 10, h: 10 }, obstacles: [{ id: "o", region: { kind: "rect", x: 0, y: 0, w: 5, h: 5 } }] };
  const { output } = dynamicPack(input, []);
  expect(output.placements).toEqual([{ id: "i0", x: 0, y: 5 }]);
  expect(output.overflow).toEqual(["i1"]);
});

test("the peak is not less than its bound", () => {
  for (let seed = 1; seed <= 20; seed += 1) {
    const { peak, peakBound } = dynamicPack({ container: { fixed: "width", w: 100 }, items: [] }, events(seed, 120));
    expect(peak).toBeGreaterThanOrEqual(peakBound);
  }
});

test("a wrong event or input has a clear error", () => {
  const start = dynamicPack(strip(10, [[5, 4]]), []);
  expect(() => dynamicStep(start, { add: { id: "i0", w: 1, h: 1 } })).toThrow(/is there already/);
  expect(() => dynamicStep(start, { remove: "x" })).toThrow(/is not there/);
  expect(() => dynamicStep(start, { add: { id: "n", w: 0, h: 1 } })).toThrow(/positive finite sizes/);
  expect(dynamicRefusal({ container: { fixed: "height", h: 10 }, items: [] })).toBe("the container has no fixed width");
});

test("the bottom-left rule in the input order is online: a later item changes no place", () => {
  const random = mulberry32(5);
  const items = Array.from({ length: 40 }, (_, i): Item => ({ id: `i${i}`, w: 5 + Math.floor(random() * 30), h: 5 + Math.floor(random() * 30) }));
  const input: PackInput = { container: { fixed: "width", w: 100 }, items };
  const pack = (n: number): unknown => packWith("maxrects", { ...input, items: items.slice(0, n) }, { rule: "bl", sortOrder: "input" }).placements;
  const all = pack(40) as unknown[];
  for (const n of [1, 13, 39]) expect(pack(n)).toEqual(all.slice(0, n));
});

test("a push with no compaction moves only the boxes in the way, and a hole above stays", () => {
  const box = (y: number): Rect => {
    const rect = new Rect();
    rect.position.set(0, y);
    rect.size.set(10, 10);
    return rect;
  };
  const placed = box(0);
  const near = box(5);
  const far = box(60);
  expect(pushCascade(placed, [near, far], { gap: 0 })).toEqual([near]);
  expect([near.position.x, near.position.y]).toEqual([0, 10]);
  // The box `far` has a hole above it, and it stays
  expect([far.position.x, far.position.y]).toEqual([0, 60]);
});
