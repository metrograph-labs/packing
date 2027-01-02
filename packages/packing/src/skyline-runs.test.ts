import { mulberry32, sha256Hex } from "@mark1russell7/rigor-generators";
import { describe, expect, it } from "vitest";
import { clearMoves, moveCount, MOVES } from "./moves.ts";
import { Rect } from "./rect.ts";
import { lowestWindow, packSkyline, type SkylineOptions, type SkylineRule } from "./skyline.ts";
import { SkylineRuns } from "./skyline-runs.ts";

/** The cells of a skyline, for a check of its runs. */
function cellsOf(skyline: SkylineRuns): number[] {
  const cells = new Float64Array(skyline.width);
  skyline.fill(cells);
  return [...cells];
}

/** This hash is the SHA-256 of the `bl` outputs and move counts of `packs(6000, 170)`, read on the cell path of the commit before the runs. */
const CELL_PATH_HASH = "490b9ec7efe0e953421b3d452223320b05f9a1aea060ed277f5c6edef672f9b8";

/**
 * This hash is the same for the `mw` packs. The sums of the cell path had a rounding error, so 2 packs differ from that path
 * (its hash is 70ba80f07e4c0f36). Each of the 2 has a locked box, and places as many boxes as before.
 */
const MIN_WASTE_HASH = "cc71ad342fbd9343aab379324d8bcc210114dc7503211e3f3066ab26027f66c8";

const FAMILIES: readonly ((r: () => number) => [number, number])[] = [
  (r) => [1 + Math.floor(r() * 40), 1 + Math.floor(r() * 40)],
  (r) => [r() * 40 + 0.01, r() * 40 + 0.01],
  (r) => [(1 + Math.floor(r() * 3)) * 10, (1 + Math.floor(r() * 3)) * 10],
  (r) => [(1 + Math.floor(r() * 40)) * 64, (1 + Math.floor(r() * 40)) * 64],
  (r) => [r() * 0.9 + 0.05, r() * 3 + 0.1],
];

/** This function packs `count` generated inputs with each path of `packSkyline`, and it gives the hash of the results of each rule. */
function packs(count: number, seed: number): Record<SkylineRule, string> {
  const r = mulberry32(seed);
  const parts: Record<SkylineRule, string[]> = { bl: [], mw: [] };
  for (let c = 0; c < count; c++) {
    const size = FAMILIES[c % FAMILIES.length]!;
    const width = r() < 0.15 ? r() * 300 + 0.5 : 1 + Math.floor(r() * 200);
    const rects = Array.from({ length: 1 + Math.floor(r() * 40) }, () => {
      const rect = new Rect<number>();
      const [w, h] = size(r);
      rect.size.set(w, h);
      if (r() < 0.08) {
        rect.locked = true;
        rect.position.set(r() * width - 5, r() * 80);
      }
      return rect;
    });
    const outer = new Rect<number>();
    outer.size.set(width, r() * 400 + 1);
    if (r() < 0.2) outer.position.set(r() * 50, r() * 50);
    outer.fixedSize = r() < 0.3;
    const turned = new Set<unknown>();
    const rule: SkylineRule = r() < 0.5 ? "bl" : "mw";
    const options: SkylineOptions = { rule, wasteMap: r() < 0.5 };
    if (r() < 0.5) {
      options.turnable = new Set(rects.filter((_, i) => i % 2 === 0));
      options.turned = turned;
    }
    clearMoves();
    packSkyline(rects, outer, options);
    parts[rule].push(JSON.stringify([rects.map((a) => [a.position.x, a.position.y, a.size.x, a.size.y, a.wasPacked, turned.has(a)]), outer.size.y, Object.values(MOVES).map((id) => moveCount(id))]));
  }
  clearMoves();
  return { bl: sha256Hex(parts.bl.join("\n")), mw: sha256Hex(parts.mw.join("\n")) };
}

describe("SkylineRuns", () => {
  it("keeps no two neighbors of equal height", () => {
    const skyline = new SkylineRuns(10);
    skyline.raise(0, 4, 5);
    skyline.raise(4, 7, 5);
    expect(skyline.xs).toEqual([0, 7]);
    expect(skyline.ys).toEqual([5, 0]);
    skyline.raise(7, 10, 5);
    expect(skyline.xs).toEqual([0]);
    expect(cellsOf(skyline)).toEqual(new Array(10).fill(5));
  });

  it("cuts a run on each side of a raise", () => {
    const skyline = new SkylineRuns(10);
    skyline.raise(3, 6, 2);
    expect(skyline.xs).toEqual([0, 3, 6]);
    expect(skyline.ys).toEqual([0, 2, 0]);
    expect(cellsOf(skyline)).toEqual([0, 0, 0, 2, 2, 2, 0, 0, 0, 0]);
  });

  it("lifts only the cells below the height", () => {
    const skyline = new SkylineRuns(6);
    skyline.raise(2, 4, 9);
    skyline.lift(0, 6, 3);
    expect(cellsOf(skyline)).toEqual([3, 3, 9, 9, 3, 3]);
    skyline.lift(4, 4, 8);
    expect(cellsOf(skyline)).toEqual([3, 3, 9, 9, 3, 3]);
  });

  it("gives the first of equal windows, the leftmost valid window and the height Infinity when none fits", () => {
    const skyline = new SkylineRuns(10);
    skyline.raise(0, 3, 5);
    skyline.raise(3, 6, 1);
    skyline.raise(6, 8, 7);
    skyline.raise(8, 10, 1);
    expect(skyline.window(2)).toEqual({ x: 3, y: 1, first: 0 });
    expect(skyline.window(2, 5, 6.5)).toEqual({ x: 3, y: 1, first: 3 });
    expect(skyline.window(2, 100, 50).y).toBe(Infinity);
    expect(skyline.window(2, 100, 50).first).toBe(-1);
    expect(skyline.highest()).toBe(7);
  });

  it("does not grow with the width", () => {
    const skyline = new SkylineRuns(1e12);
    skyline.raise(0, 1e6, 3);
    expect(skyline.window(1e6)).toEqual({ x: 1e6, y: 0, first: 0 });
    expect(skyline.xs.length).toBe(2);
    expect(lowestWindow([3, 3, 0, 0], 4, 2)).toEqual({ x: 2, y: 0 });
  });
});

describe("the window with the least waste", () => {
  it("takes the free floor after wide and tall runs, and not the flat top of a run", () => {
    // The sum of the run areas keeps a rounding error of the tall runs. On the floor, the area of the window is 0.
    // A draw has 32 bits, so its area is exact. The division by 3 gives each height all its bits
    const r = mulberry32(608);
    const wrong: unknown[] = [];
    for (let c = 0; c < 2000; c++) {
      const skyline = new SkylineRuns(12_000);
      let x = 0;
      for (let i = 0; i < 3; i++) {
        const w = 2500 + Math.floor(r() * 600);
        skyline.raise(x, x + w, 2700 + (r() * 400) / 3);
        x += w;
      }
      const found = skyline.wasteWindow(100, 50);
      if (found.x !== x || found.y !== 0 || found.waste !== 0) wrong.push({ c, x, found });
    }
    expect(wrong).toEqual([]);
  });
});

describe("packSkyline on the runs", () => {
  it("gives each bl output and move count of the cell path, and the stored mw outputs", () => {
    expect(packs(6000, 170)).toEqual({ bl: CELL_PATH_HASH, mw: MIN_WASTE_HASH });
  });

  // A search over the cells throws for this width, so this test holds the gain of the runs for each rule.
  it.each(["bl", "mw"] as const)("packs a width that the cell path cannot hold, with the rule %s", (rule) => {
    const rects = Array.from({ length: 100 }, (_, i) => {
      const rect = new Rect<number>();
      rect.size.set(1000 + i, 500 + i);
      return rect;
    });
    const outer = new Rect<number>();
    outer.size.set(1e12, 0);
    packSkyline(rects, outer, { rule });
    expect(rects.every((r) => r.wasPacked)).toBe(true);
    expect(outer.size.y).toBe(599);
  });
});
