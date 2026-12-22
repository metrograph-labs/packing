import { boundsOf } from "@mark1russell7/layout-contract";
import { mulberry32 } from "@mark1russell7/rigor-generators";
import { describe, expect, it } from "vitest";
import { crossingPairs, rasterFamily } from "../bench/raster-nofit.ts";
import { CollisionEngine, collisionMeasures, collisionShape, shapesOverlap, type CollisionShape } from "./collision.ts";
import type { Item, PackInput, Placement, Region } from "./contract.ts";
import { packNearRects } from "./near-rects.ts";
import { outlineOf, packRasterNofit } from "./raster-nofit.ts";
import { settleShapes } from "./settle.ts";

const box = (w: number, h: number): CollisionShape => collisionShape({ kind: "rect", x: 0, y: 0, w, h });
const circle = (r: number): CollisionShape => collisionShape({ kind: "circle", cx: r, cy: r, r });
const L: Region = { kind: "polygon", points: [[0, 0], [4, 0], [4, 1], [1, 1], [1, 4], [0, 4]] };

/** This function gives items with a polygon outline only, so the audit of the bench reads each of them. */
function polygons(seed: number, count: number): Item[] {
  return rasterFamily(seed, count).items.flatMap((item): Item[] => {
    if (item.shape?.kind === "circle") return [];
    return [{ ...item, shape: item.shape ?? { kind: "polygon", points: [[0, 0], [item.w, 0], [item.w, item.h], [0, item.h]] } }];
  });
}

/** This function gives the outlines of a pack as points for the audit, with each circle as a polygon inside it. */
function audited(input: PackInput): PackInput {
  const items = input.items.map((item): Item => {
    const s = outlineOf(item);
    if (s.kind === "circle") return { ...item, shape: { kind: "polygon", points: Array.from({ length: 90 }, (_, i) => [s.cx + s.r * Math.cos((i * Math.PI) / 45), s.cy + s.r * Math.sin((i * Math.PI) / 45)] as const) } };
    return s.kind === "rect" ? { ...item, shape: { kind: "polygon", points: [[s.x, s.y], [s.x + s.w, s.y], [s.x + s.w, s.y + s.h], [s.x, s.y + s.h]] } } : item;
  });
  return { ...input, items };
}

describe("shapesOverlap", () => {
  it("gives the answer of the audit of the bench at random places", () => {
    const r = mulberry32(3);
    const items = polygons(4, 40);
    const shapes = items.map((i) => collisionShape(i.shape!));
    let hits = 0;
    for (let k = 0; k < 3000; k++) {
      const i = Math.floor(r() * items.length);
      const j = Math.floor(r() * items.length);
      const [x, y] = [r() * 24 - 12, r() * 24 - 12];
      const placements: Placement[] = [{ id: "a", x: 0, y: 0 }, { id: "b", x, y }];
      const pair: PackInput = { container: { w: 1, fixed: "width" }, items: [{ ...items[i]!, id: "a" }, { ...items[j]!, id: "b" }] };
      const got = shapesOverlap({ shape: shapes[i]!, x: 0, y: 0 }, { shape: shapes[j]!, x, y });
      expect(got).toBe(crossingPairs(pair, { placements, overflow: [], size: { w: 0, h: 0 }, moved: [] }) > 0);
      if (got) hits++;
    }
    expect(hits).toBeGreaterThan(500);
    expect(hits).toBeLessThan(2500);
  });

  it("reads a touch as no overlap, and a shape in the corner of an L as free", () => {
    const l = collisionShape(L);
    expect(shapesOverlap({ shape: box(2, 2), x: 0, y: 0 }, { shape: box(2, 2), x: 2, y: 0 })).toBe(false);
    expect(shapesOverlap({ shape: l, x: 0, y: 0 }, { shape: box(3, 3), x: 1, y: 1 })).toBe(false);
    expect(shapesOverlap({ shape: l, x: 0, y: 0 }, { shape: box(3, 3), x: 0.9, y: 1 })).toBe(true);
    expect(shapesOverlap({ shape: circle(1), x: 0, y: 0 }, { shape: circle(1), x: 1.5, y: 1.5 })).toBe(false);
    expect(shapesOverlap({ shape: circle(1), x: 0, y: 0 }, { shape: circle(1), x: 1.4, y: 1.4 })).toBe(true);
    // The circle is near the corner of the box, and its bounding box is in the box
    expect(shapesOverlap({ shape: circle(1), x: 1.8, y: 1.8 }, { shape: box(2, 2), x: 0, y: 0 })).toBe(false);
    expect(shapesOverlap({ shape: circle(1), x: 1.6, y: 1.6 }, { shape: box(2, 2), x: 0, y: 0 })).toBe(true);
  });
});

describe("CollisionEngine", () => {
  it("gives the hits of a compare of all pairs, for sizes from 1 to 1000", () => {
    const r = mulberry32(5);
    const engine = new CollisionEngine();
    const all: { id: string; shape: CollisionShape; x: number; y: number }[] = [];
    const next = (): Omit<(typeof all)[number], "id"> => {
      const size = 10 ** (3 * r() ** 3);
      const shape = r() < 0.3 ? circle(size / 2) : r() < 0.5 ? box(size, size * r()) : collisionShape({ kind: "polygon", points: [[0, 0], [size, 0], [size, size / 4], [size / 4, size / 4], [size / 4, size], [0, size]] });
      return { shape, x: r() * 600 - 300, y: r() * 600 - 300 };
    };
    for (let i = 0; i < 300; i++) {
      const body = { id: `b${i}`, ...next() };
      all.push(body);
      engine.add(body.id, body.shape, body.x, body.y);
    }
    for (let i = 0; i < 60; i++) expect(engine.remove(`b${i}`)).toBe(true);
    const left = all.slice(60);
    expect(engine.size).toBe(240);
    for (let i = 0; i < 400; i++) {
      const q = next();
      const brute = left.filter((b) => shapesOverlap(q, b)).map((b) => b.id);
      expect(engine.hits(q.shape, q.x, q.y)).toEqual(brute);
      expect(engine.collides(q.shape, q.x, q.y)).toBe(brute.length > 0);
    }
    const pairs = left.flatMap((a, i) => left.slice(i + 1).filter((b) => shapesOverlap(a, b)).map((b) => [a.id, b.id]));
    expect(engine.overlaps()).toEqual(pairs);
  });

  it("decides a third of the pairs or more without the exact test", () => {
    const engine = new CollisionEngine();
    const items = polygons(6, 300);
    const r = mulberry32(6);
    items.forEach((item, i) => engine.add(`${i}`, collisionShape(item.shape!), r() * 100, r() * 100));
    engine.overlaps();
    const { pairs, sureMisses, sureHits, exact } = engine.counts;
    expect(sureMisses + sureHits + exact).toBe(pairs);
    expect(exact / pairs).toBeLessThan(2 / 3);
    // A compare of all pairs reads about 20000 pairs
    expect(pairs).toBeLessThan((items.length * (items.length - 1)) / 2 / 4);
    expect(collisionMeasures(engine.counts)["collision.exact"]).toBe(exact);
  });

  it("gives the exact length to the first touch", () => {
    const engine = new CollisionEngine();
    engine.add("box", box(4, 4), 0, 0);
    expect(engine.slide(box(2, 2), 10, 1, -1, 0, 50)).toBe(6);
    expect(engine.slide(box(2, 2), 10, 1, -1, 0, 5)).toBe(5);
    expect(engine.slide(box(2, 2), 10, 1, 1, 0, 5)).toBe(5);
    expect(engine.slide(box(2, 2), 4, 0, 0, 1, 9)).toBe(9);
    expect(engine.slide(box(2, 2), 4, 0, -1, 0, 9)).toBe(0);
    expect(engine.slide(circle(1), 10, 1, -1, 0, 50)).toBeCloseTo(6, 12);
    // The circle touches the corner 4, 4 on its way: its center is 0.6 over the box, so it stops 0.8 before the corner
    expect(engine.slide(circle(1), 10, 3.6, -1, 0, 50)).toBeCloseTo(11 - 4.8, 12);
    expect(engine.remove("box")).toBe(true);
    engine.add("round", circle(2), 0, 0);
    expect(engine.slide(box(2, 2), 10, 1, -1, 0, 50)).toBeCloseTo(6, 12);
    expect(engine.slide(circle(2), 10, 0, -1, 0, 50)).toBeCloseTo(6, 12);
  });

  it("gives a slide that overlaps nothing on its way and touches at its end", () => {
    const r = mulberry32(7);
    const engine = new CollisionEngine();
    rasterFamily(8, 60).items.forEach((item, i) => engine.add(`${i}`, collisionShape(outlineOf(item)), (i % 8) * 16, Math.floor(i / 8) * 16));
    let stops = 0;
    for (const item of rasterFamily(9, 300).items) {
      const shape = collisionShape(outlineOf(item));
      const [x, y, angle] = [r() * 128, r() * 128, r() * 2 * Math.PI];
      const [ux, uy] = [Math.cos(angle), Math.sin(angle)];
      if (engine.collides(shape, x, y)) continue;
      const length = engine.slide(shape, x, y, ux, uy, 40);
      for (let k = 0; k <= 20; k++) expect(engine.collides(shape, x + (ux * length * k) / 20, y + (uy * length * k) / 20)).toBe(false);
      if (length === 40) continue;
      stops++;
      expect(engine.collides(shape, x + ux * (length + 1e-2), y + uy * (length + 1e-2))).toBe(true);
    }
    expect(stops).toBeGreaterThan(30);
  });

  it("refuses the inputs that it cannot read", () => {
    const engine = new CollisionEngine();
    engine.add("a", box(1, 1), 0, 0);
    expect(() => engine.add("a", box(1, 1), 0, 0)).toThrow(RangeError);
    expect(() => engine.add("b", box(1, 1), Number.NaN, 0)).toThrow(RangeError);
    expect(() => engine.slide(box(1, 1), 5, 0, 1, 1, 1)).toThrow(RangeError);
    expect(() => engine.slide(box(1, 1), 5, 0, 1, 0, Infinity)).toThrow(RangeError);
    expect(() => new CollisionEngine({ tolerance: -1 })).toThrow(RangeError);
    expect(engine.remove("b")).toBe(false);
    engine.add("flat", box(0, 5), 0, 0);
    expect(engine.hits(box(1, 1), 0, 0)).toEqual(["a"]);
  });
});

describe("the settle step", () => {
  it.each([["raster-nofit", packRasterNofit], ["near-rects", packNearRects]] as const)("makes the layouts of %s shorter with no overlap", (_, pack) => {
    let before = 0;
    let after = 0;
    for (let seed = 0; seed < 6; seed++) {
      const input = rasterFamily(seed, 24);
      const plain = pack(input, {});
      const settled = pack(input, { settle: true });
      expect(crossingPairs(audited(input), settled)).toBe(0);
      expect(settled.placements.map((p) => p.id)).toEqual(plain.placements.map((p) => p.id));
      expect(settled.size.h).toBeLessThanOrEqual(plain.size.h);
      expect(settled.size.w).toBe(plain.size.w);
      settled.placements.forEach((p, i) => {
        const b = boundsOf(outlineOf(input.items.find((item) => item.id === p.id)!));
        expect(p.x + b.x).toBeGreaterThanOrEqual(-1e-9);
        expect(p.y + b.y).toBeGreaterThanOrEqual(-1e-9);
        expect(p.x).toBeLessThanOrEqual(plain.placements[i]!.x);
        expect(p.y).toBeLessThanOrEqual(plain.placements[i]!.y);
      });
      expect(settled.trace![0]!.measures!["settle.moves"]).toBeGreaterThan(0);
      expect(settled.trace![0]!.measures!["collision.sureMisses"]).toBeGreaterThan(0);
      expect(plain.trace![0]!.measures!["settle.moves"]).toBeUndefined();
      before += plain.size.h;
      after += settled.size.h;
    }
    expect(after).toBeLessThan(before);
  });

  it("stops at an obstacle and at a locked item, and keeps them", () => {
    const input: PackInput = {
      container: { w: 10, fixed: "width" },
      obstacles: [{ id: "o", region: { kind: "rect", x: 0, y: 0, w: 4, h: 2 } }],
      items: [{ id: "lock", w: 2, h: 2, locked: true, x: 5, y: 5 }, { id: "a", w: 2, h: 2 }, { id: "b", w: 2, h: 2 }],
    };
    const { placements, bottom } = settleShapes(input, [{ id: "lock", x: 5, y: 5 }, { id: "a", x: 1, y: 6 }, { id: "b", x: 5.5, y: 8 }]);
    expect(placements[0]).toEqual({ id: "lock", x: 5, y: 5 });
    expect(placements[1]).toEqual({ id: "a", x: 0, y: 2 });
    // The box moves up to the locked item, left to the wall, then up to the box `a`
    expect(placements[2]).toEqual({ id: "b", x: 0, y: 4 });
    expect(bottom).toBe(7);
  });

  it("refuses a container that is not a rectangle", () => {
    const input: PackInput = { container: { shape: { kind: "circle", cx: 5, cy: 5, r: 5 }, w: 10, h: 10, fixed: "size" }, items: [{ id: "a", w: 1, h: 1 }] };
    expect(() => packRasterNofit(input, { settle: true })).toThrow(RangeError);
  });
});
