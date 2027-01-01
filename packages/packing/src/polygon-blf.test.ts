import { stepRandom } from "@mark1russell7/layout-contract";
import { describe, expect, it } from "vitest";
import { auditShapes } from "../bench/nofit-audit.ts";
import { rasterFamily } from "../bench/raster-nofit.ts";
import type { Item, PackInput, PackOutput, Region } from "./contract.ts";
import { insideNoFit, noFit, noFitDepth } from "./no-fit.ts";
import { nofitBoard, nofitRefusal, NofitTable, type PlacedStamp } from "./nofit-table.ts";
import { lowestPlace, packPolygonBlf, POLYGON_BLF_STAGE, searchBlf } from "./polygon-blf.ts";
import { packRasterNofit } from "./raster-nofit.ts";

// The bottom-left fill of roadmap item k95. Made-up inputs only.

const polygon = (points: [number, number][]): Region => ({ kind: "polygon", points });
const shaped = (id: string, points: [number, number][], more: Partial<Item> = {}): Item => ({ id, w: Math.max(...points.map((p) => p[0])), h: Math.max(...points.map((p) => p[1])), shape: polygon(points), ...more });
const box = (id: string, w: number, h: number, more: Partial<Item> = {}): Item => ({ id, w, h, ...more });
const strip = (w: number, items: Item[], more: Partial<PackInput> = {}): PackInput => ({ container: { fixed: "width", w }, items, ...more });
const stage = (output: PackOutput): Readonly<Record<string, number>> => output.trace!.find((t) => t.id === POLYGON_BLF_STAGE)!.measures!;
const cup = shaped("cup", [[0, 0], [2, 0], [2, 8], [8, 8], [8, 0], [10, 0], [10, 10], [0, 10]]);

describe("noFitDepth", () => {
  it("is the shortest move that parts two boxes, and 0 at a touch and outside", () => {
    const n = noFit({ kind: "rect", x: 0, y: 0, w: 10, h: 4 }, { kind: "rect", x: 0, y: 0, w: 2, h: 2 });
    expect(noFitDepth(n, 4, 3)).toBeCloseTo(1, 12);
    expect(noFitDepth(n, 4, 0)).toBeCloseTo(2, 12);
    expect(noFitDepth(n, 4, 4)).toBeCloseTo(0, 12);
    expect(noFitDepth(n, 40, 4)).toBe(0);
  });
});

describe("lowestPlace", () => {
  it("gives a free place, and no point of a fine grid is free and before it", () => {
    const r = stepRandom(4, "blf-test");
    const whole = (a: number, b: number): number => a + Math.floor(r() * (b - a + 1));
    for (let round = 0; round < 12; round++) {
      const table = new NofitTable();
      const star = (): Region => polygon([[0, whole(0, 2)], [whole(1, 3), 0], [whole(4, 6), whole(0, 3)], [whole(2, 4), 3], [whole(4, 6), whole(4, 6)], [0, whole(3, 6)]]);
      const placed: PlacedStamp[] = Array.from({ length: 5 }, () => ({ stamp: table.stamp(star()), x: whole(0, 14), y: whole(0, 6) }));
      const stamp = table.stamp(star());
      const board = { table, walls: { x0: 0, y0: 0, x1: 20, y1: Infinity } };
      const at = lowestPlace(stamp, placed, board)!;
      const free = (x: number, y: number): boolean => placed.every((p) => !insideNoFit(table.between(p.stamp, stamp).nofit, x - p.x, y - p.y));
      expect(free(at.x, at.y)).toBe(true);
      const { extent } = stamp;
      for (let y = -extent.y0; y < at.y + 1e-9; y += 0.125) {
        for (let x = -extent.x0; x + extent.x1 <= 20; x += 0.125) {
          if (y > at.y - 1e-9 && x >= at.x - 1e-9) break;
          expect(free(x, y), `${round}: ${x}, ${y} is before ${at.x}, ${at.y}`).toBe(false);
        }
      }
    }
  });

  it("finds the slit of an exact fit and the single place of an exact fit", () => {
    const board = nofitBoard(strip(10, [cup, box("wide", 6, 3), box("full", 6, 8)]));
    const [c, wide, full] = board.pieces.map((p) => p.stamps[0]!);
    const placed = [{ stamp: c!, x: 0, y: 0 }];
    expect(lowestPlace(wide!, placed, board)).toMatchObject({ x: 2, y: 0 });
    expect(lowestPlace(full!, placed, board)).toMatchObject({ x: 2, y: 0 });
  });

  it("gives no place when the stamp is wider than the walls or the walls are full", () => {
    const board = nofitBoard({ container: { fixed: "size", w: 10, h: 10 }, items: [box("a", 11, 1), box("b", 10, 10), box("c", 1, 1)] });
    const [a, b, c] = board.pieces.map((p) => p.stamps[0]!);
    expect(lowestPlace(a!, [], board)).toBeUndefined();
    expect(lowestPlace(c!, [{ stamp: b!, x: 0, y: 0 }], board)).toBeUndefined();
  });
});

describe("packPolygonBlf", () => {
  it("gives layouts with no overlap between the walls", () => {
    for (let seed = 1; seed <= 6; seed++) {
      const input = rasterFamily(seed, 14);
      const output = packPolygonBlf(input, { seed, trials: 8 });
      const { overlaps, over } = auditShapes(input, output);
      expect(overlaps).toBe(0);
      expect(over).toBeLessThanOrEqual(1e-9);
      expect(output.overflow).toEqual([]);
      expect(output.placements.map((p) => p.id)).toEqual(input.items.map((i) => i.id));
    }
  });

  it("is shorter than the same fill on a grid in the mean", () => {
    let exact = 0;
    let grid = 0;
    for (let seed = 1; seed <= 5; seed++) {
      const input = rasterFamily(seed, 14);
      exact += packPolygonBlf(input, { trials: 4 }).size.h;
      grid += packRasterNofit(input, { trials: 4 }).size.h;
    }
    expect(exact).toBeLessThan(grid);
  });

  it("gives each piece of the best order its lowest place, so the shared start of two orders changes nothing", () => {
    const board = nofitBoard(rasterFamily(2, 12));
    const { best, kept } = searchBlf(board, 24, 2);
    expect(kept).toBeGreaterThan(1);
    const placed: PlacedStamp[] = [];
    best.order.forEach((piece, i) => {
      const at = lowestPlace(piece.stamps[0]!, placed, board)!;
      expect(best.places[i]).toEqual(at);
      placed.push(at);
    });
  });

  it("is not longer with more trials, and it gives the same output two times", () => {
    const input = rasterFamily(5, 14);
    const heights = [1, 4, 16].map((trials) => packPolygonBlf(input, { trials }).size.h);
    expect(heights).toEqual(heights.toSorted((a, b) => b - a));
    expect(packPolygonBlf(input, { trials: 8, seed: 3 })).toEqual(packPolygonBlf(input, { trials: 8, seed: 3 }));
    expect(stage(packPolygonBlf(input, { trials: 16 }))).toMatchObject({ "pack.overflow": 0, "blf.trials": 16 });
  });

  it("puts a small shape in the opening of a larger one, and it turns a turnable shape", () => {
    expect(packPolygonBlf(strip(10, [cup, box("in", 6, 8)])).size.h).toBe(10);
    const flat = packPolygonBlf(strip(10, [box("tall", 2, 10, { turnable: true })]));
    expect(flat.placements).toEqual([{ id: "tall", x: 0, y: 0, turn: 90 }]);
    expect(flat.size).toEqual({ w: 10, h: 2 });
  });

  it("joins two triangles to a box", () => {
    const half = (id: string, points: [number, number][]): Item => shaped(id, points);
    const output = packPolygonBlf(strip(6, [half("a", [[0, 0], [6, 0], [0, 4]]), half("b", [[6, 0], [6, 4], [0, 4]])]));
    expect(output.size.h).toBeCloseTo(4, 9);
  });

  it("keeps an obstacle, a locked item and the inset", () => {
    const base = rasterFamily(3, 10);
    const input: PackInput = {
      container: { ...base.container, inset: 1 },
      items: [box("lock", 5, 5, { locked: true, x: 8, y: 3 }), ...base.items],
      obstacles: [{ id: "o", region: { kind: "circle", cx: 20, cy: 6, r: 4 } }],
    };
    const output = packPolygonBlf(input, { trials: 6 });
    expect(output.placements[0]).toEqual({ id: "lock", x: 8, y: 3 });
    const { overlaps, over } = auditShapes(input, output);
    expect(overlaps).toBe(0);
    expect(over).toBeLessThanOrEqual(1e-9);
  });

  it("gives the shapes with no place as overflow in a container of fixed size", () => {
    const output = packPolygonBlf({ container: { fixed: "size", w: 10, h: 10 }, items: [box("a", 10, 6), box("b", 10, 5), box("c", 10, 4)] });
    // "b" and "c" have the lower sum of the bottoms, so "a" stays out.
    expect(output.overflow).toEqual(["a"]);
    expect(output.size).toEqual({ w: 10, h: 10 });
    expect(stage(output)["pack.overflow"]).toBe(1);
  });

  it("refuses an input that it cannot pack", () => {
    expect(nofitRefusal(strip(10, [cup]))).toBeNull();
    expect(nofitRefusal({ container: { fixed: "none" }, items: [] })).toMatch(/fixed "size" or "width"/);
    expect(() => packPolygonBlf(strip(10, [cup], { gap: 1 }))).toThrow(RangeError);
    expect(() => packPolygonBlf(strip(10, [box("m", 1, 1, { margin: 1 })]))).toThrow(/margin/);
    expect(() => packPolygonBlf({ container: { fixed: "size", w: 9, h: 9, shape: { kind: "circle", cx: 4, cy: 4, r: 4 } }, items: [] })).toThrow(/rectangle/);
    expect(() => packPolygonBlf(strip(10, [cup]), { trials: 0 })).toThrow(/trials/);
    expect(packPolygonBlf(strip(10, [])).size).toEqual({ w: 10, h: 0 });
  });
});
