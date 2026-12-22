// The rows near the given places of roadmap item k29. Each test uses made-up inputs.
import { describe, expect, it } from "vitest";
import { checkHard, mulberry32, packWith, spatialShelf, spatialShelfRefusal, type Item, type PackInput, type PackOutput } from "@mark1russell7/packing";

/** This function gives a made-up strip and a wanted place of each item in a square of the side of the strip. */
function drawn(seed: number, count: number): { input: PackInput; places: { id: string; x: number; y: number }[] } {
  const random = mulberry32(seed);
  const items = Array.from({ length: count }, (_, i): Item => ({ id: `i${i}`, w: 5 + Math.floor(random() * 25), h: 5 + Math.floor(random() * 15) }));
  return { input: { container: { fixed: "width", w: 120 }, items }, places: items.map(({ id }) => ({ id, x: random() * 100, y: random() * 100 })) };
}

/** This function gives the mean distance of the boxes from their wanted places, with each axis as a share of its size. */
function meanDistance(output: PackOutput, places: readonly { x: number; y: number }[]): number {
  return output.placements.reduce((sum, p, i) => sum + Math.hypot(p.x / output.size.w - places[i]!.x / 120, p.y / output.size.h - places[i]!.y / 120), 0) / places.length;
}

describe("spatialShelf", () => {
  it("puts the boxes in rows by y, and in a row by x", () => {
    const items: Item[] = ["a", "b", "c", "d"].map((id) => ({ id, w: 5, h: 2 }));
    const places = [{ id: "a", x: 9, y: 9 }, { id: "b", x: 0, y: 8 }, { id: "c", x: 9, y: 0 }, { id: "d", x: 0, y: 1 }];
    const output = spatialShelf({ container: { fixed: "width", w: 10 }, items }, places);
    expect(output.placements).toEqual([{ id: "a", x: 5, y: 2 }, { id: "b", x: 0, y: 2 }, { id: "c", x: 5, y: 0 }, { id: "d", x: 0, y: 0 }]);
  });

  it("keeps the wanted order of the rows and in the rows, and breaks no hard rule", () => {
    for (let seed = 1; seed <= 100; seed++) {
      const { input, places } = drawn(seed, 40);
      const output = spatialShelf(input, places);
      expect(Object.values(checkHard(input, output)).every((v) => v === 0)).toBe(true);
      const at = output.placements.map((p, i) => ({ ...p, cx: places[i]!.x + input.items[i]!.w / 2, cy: places[i]!.y + input.items[i]!.h / 2 }));
      for (const a of at) for (const b of at) {
        if (a.y < b.y) expect(a.cy).toBeLessThanOrEqual(b.cy);
        if (a.y === b.y && a.x < b.x) expect(a.cx).toBeLessThanOrEqual(b.cx);
      }
    }
  });

  it("puts the boxes nearer to their places than the shelf in the input order, on each of 100 inputs", () => {
    for (let seed = 1; seed <= 100; seed++) {
      const { input, places } = drawn(seed, 60);
      expect(meanDistance(spatialShelf(input, places), places)).toBeLessThan(meanDistance(packWith("shelf", input, { sortOrder: "input" }), places));
    }
  });

  it("puts the boxes without a place last, in the reading order", () => {
    const items: Item[] = ["a", "b", "c"].map((id) => ({ id, w: 3, h: 1 }));
    const output = spatialShelf({ container: { fixed: "width", w: 9 }, items }, [{ id: "c", x: 50, y: 50 }, { id: "other", x: 0, y: 0 }]);
    expect(output.placements.map((p) => p.x)).toEqual([3, 6, 0]);
    expect(output.trace?.[0]?.measures).toEqual({ "pack.rows.count": 1, "pack.spatial.placed": 1 });
  });

  it("refuses an input or a place outside the method", () => {
    const input: PackInput = { container: { fixed: "width", w: 9 }, items: [{ id: "a", w: 3, h: 1 }] };
    expect(spatialShelfRefusal(input)).toBeNull();
    expect(spatialShelfRefusal({ ...input, gap: 2 })).toContain("gap");
    expect(() => spatialShelf(input, [{ id: "a", x: Number.NaN, y: 0 }])).toThrow(RangeError);
  });
});
