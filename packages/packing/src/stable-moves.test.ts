// The local moves of roadmap item k29. Each test uses made-up inputs.
import { describe, expect, it } from "vitest";
import { checkHard, measureChange, mulberry32, packWith, stableMoves, type Item, type PackInput, type PackOutput } from "@mark1russell7/packing";

const pack = (input: PackInput): PackOutput => packWith("skyline", input, { sortOrder: "input" });

/** This function gives a made-up strip and a change of it: one box out, one box in, and one box with a new size. */
function change(seed: number): { base: PackInput; next: PackInput } {
  const random = mulberry32(seed);
  const box = (id: string): Item => ({ id, w: 5 + Math.floor(random() * 25), h: 5 + Math.floor(random() * 25) });
  const items = Array.from({ length: 20 }, (_, i) => box(`i${i}`));
  const next = items.filter((_, i) => i !== 4).map((item) => (item.id === "i9" ? box("i9") : item));
  next.splice(12, 0, box("new"));
  return { base: { container: { fixed: "width", w: 100 }, items }, next: { container: { fixed: "width", w: 100 }, items: next } };
}

describe("stableMoves", () => {
  it("is never worse than the fresh pack and the old order, and breaks no hard rule", () => {
    let better = 0;
    for (let seed = 1; seed <= 20; seed++) {
      const { base, next } = change(seed);
      const old = pack(base);
      const { output, score, freshScore, oldScore } = stableMoves(base, old, next, pack, { steps: 60 });
      expect(score).toBeLessThanOrEqual(Math.min(freshScore, oldScore));
      const area = (o: PackOutput): number => o.size.w * o.size.h;
      expect(score).toBeCloseTo(area(output) / area(pack(next)) + measureChange(base, old, next, output)["pack.stability.mean"], 9);
      expect(Object.values(checkHard(next, output)).every((v) => v === 0)).toBe(true);
      if (score < Math.min(freshScore, oldScore)) better++;
    }
    expect(better).toBeGreaterThan(15);
  });

  it("moves the boxes less with a larger weight", () => {
    let light = 0;
    let heavy = 0;
    for (let seed = 1; seed <= 15; seed++) {
      const { base, next } = change(seed);
      const old = pack(base);
      const mean = (weight: number): number => measureChange(base, old, next, stableMoves(base, old, next, pack, { steps: 60, weight }).output)["pack.stability.mean"];
      light += mean(0);
      heavy += mean(10);
    }
    expect(heavy).toBeLessThan(light);
  });

  it("gives equal layouts for one seed, and places each box that the old order places", () => {
    const { base, next } = change(3);
    const old = pack(base);
    const placesOf = (seed: number): PackOutput["placements"] => stableMoves(base, old, next, pack, { steps: 30, seed }).output.placements;
    expect(placesOf(5)).toEqual(placesOf(5));
    // The fresh order leaves a box out. The old order places it first.
    const small: PackInput = { container: { fixed: "size", w: 4, h: 4 }, items: [{ id: "s", w: 1, h: 1 }, { id: "l", w: 4, h: 3 }, { id: "t", w: 3, h: 1 }] };
    const placed: PackOutput = { placements: [{ id: "l", x: 0, y: 0 }, { id: "s", x: 0, y: 3 }, { id: "t", x: 1, y: 3 }], overflow: [], size: { w: 4, h: 4 }, moved: [] };
    const shelf = (i: PackInput): PackOutput => packWith("shelf", i, { sortOrder: "input", fit: "next" });
    expect(shelf(small).overflow).toEqual(["t"]);
    expect(stableMoves(small, placed, small, shelf, { steps: 0 }).output.overflow).toEqual([]);
  });

  it("writes its trace, takes one box, and refuses bad options", () => {
    const { base, next } = change(1);
    const old = pack(base);
    expect(stableMoves(base, old, next, pack, { steps: 5 }).output.trace?.at(-1)).toMatchObject({ id: "stable-moves", measures: { "pack.search.steps": 5 } });
    const one: PackInput = { container: { fixed: "width", w: 9 }, items: [{ id: "a", w: 1, h: 1 }] };
    expect(stableMoves(one, pack(one), one, pack).score).toBe(1);
    expect(() => stableMoves(base, old, next, pack, { weight: -1 })).toThrow(RangeError);
    expect(() => stableMoves(base, old, next, pack, { steps: 1.5 })).toThrow(RangeError);
  });
});
