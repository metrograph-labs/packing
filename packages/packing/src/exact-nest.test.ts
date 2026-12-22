import { checkHard, EXACT_NEST_MAX_ITEMS, EXACT_NEST_STAGE, exactNest, exactNestRefusal, mulberry32, packRasterNofit, type Item, type PackInput, type PackOutput } from "@mark1russell7/packing";
import { describe, expect, it } from "vitest";
import { nestFamily } from "../bench/exact-nest.ts";
import { collisionShape, shapesOverlap } from "./collision.ts";
import { turnItem } from "./contract.ts";
import { outlineOf } from "./raster-nofit.ts";

const polygon = (id: string, points: readonly (readonly [number, number])[], extra: Partial<Item> = {}): Item => ({
  id,
  w: Math.max(...points.map((p) => p[0])),
  h: Math.max(...points.map((p) => p[1])),
  shape: { kind: "polygon", points },
  ...extra,
});
const strip = (w: number, items: readonly Item[]): PackInput => ({ container: { fixed: "width", w }, items });

/** This function gives the least height on whole dots with no no-fit polygon and no bound: it tries each dot of each item with the overlap test of the engine. */
function bruteHeight(input: PackInput): number {
  const width = input.container.w!;
  const poses = input.items.map((item) => (item.turnable === true ? [item, turnItem(item)] : [item]).map((i) => ({ w: i.w, h: i.h, shape: collisionShape(outlineOf(i)) })));
  const placed: Parameters<typeof shapesOverlap>[0][] = [];
  let best = input.items.reduce((sum, i) => sum + Math.max(i.w, i.h), 0) + 1;
  const place = (i: number, top: number): void => {
    if (i === poses.length) {
      best = top;
      return;
    }
    for (const { w, h, shape } of poses[i]!) {
      for (let y = 0; Math.max(top, y + h) < best; y++) {
        for (let x = 0; x + w <= width; x++) {
          const body = { shape, x, y };
          if (placed.some((p) => shapesOverlap(p, body))) continue;
          placed.push(body);
          place(i + 1, Math.max(top, y + h));
          placed.pop();
          if (Math.max(top, y + h) >= best) break;
        }
      }
    }
  };
  place(0, 0);
  return best;
}

/** This function counts the pairs of shapes that overlap and the breaks of the other hard rules. `checkHard` reads a shape as its box, so its overlaps do not count. */
function breaksOf(input: PackInput, output: PackOutput): number {
  const { "no-overlap": _boxes, ...rules } = checkHard(input, output);
  const bodies = output.placements.map((p, i) => ({ shape: collisionShape(outlineOf(p.turn === 90 ? turnItem(input.items[i]!) : input.items[i]!)), x: p.x, y: p.y }));
  const pairs = bodies.flatMap((a, i) => bodies.slice(i + 1).filter((b) => shapesOverlap(a, b)));
  return pairs.length + Object.values(rules).reduce((sum, v) => sum + v, 0);
}

/** This function gives a triangle, a trapezoid, an L or a rectangle with whole corners. */
function smallPiece(id: string, r: () => number): Item {
  const w = 2 + Math.floor(r() * 3);
  const h = 2 + Math.floor(r() * 3);
  const turn = r() < 0.4 ? { turnable: true } : {};
  const kind = Math.floor(r() * 4);
  if (kind === 0) return polygon(id, [[0, 0], [w, 0], [0, h]], turn);
  if (kind === 1) return polygon(id, [[1, 0], [w, 0], [w, h], [0, h]], turn);
  if (kind === 2) return polygon(id, [[0, 0], [w, 0], [w, 1], [1, 1], [1, h], [0, h]], turn);
  return { id, w, h, ...turn };
}

describe("exactNest", () => {
  it("puts two triangles into the square that they come from", () => {
    const items = [polygon("a", [[0, 0], [4, 0], [0, 4]]), polygon("b", [[4, 0], [4, 4], [0, 4]])];
    const result = exactNest(strip(4, items), { dot: 1 });
    expect(result).toMatchObject({ status: "optimal", proof: "bound", height: 4, lowerBound: 4 });
    expect(result.output.placements).toEqual([{ id: "a", x: 0, y: 0 }, { id: "b", x: 0, y: 0 }]);
  });

  it("gives the height of a search over each dot, for made-up polygons", () => {
    const proofs = new Set<string | null>();
    for (let seed = 1; seed <= 60; seed++) {
      const r = mulberry32(seed);
      const input = strip(5 + (seed % 2), Array.from({ length: 2 + (seed % 3) }, (_, i) => smallPiece(`i${i}`, r)));
      const result = exactNest(input, { dot: 1 });
      expect(result.status, `seed ${seed}`).toBe("optimal");
      expect(result.height, `seed ${seed}`).toBe(bruteHeight(input));
      expect(breaksOf(input, result.output), `seed ${seed}`).toBe(0);
      proofs.add(result.proof);
    }
    // The two ways to a proof each occur, so the test covers the search and not only the bound.
    expect(proofs).toEqual(new Set(["bound", "exhausted"]));
  });

  it("gives no higher optimum with half the distance, and no higher layout than the raster on the same dots", () => {
    for (let seed = 1; seed <= 10; seed++) {
      const input = nestFamily(seed, 4);
      const dot = input.container.w! / 8;
      const coarse = exactNest(input, { dot });
      const fine = exactNest(input, { dot: dot / 2 });
      expect(coarse.height, `seed ${seed}`).toBeLessThanOrEqual(packRasterNofit(input, { cell: dot }).size.h!);
      expect([coarse.status, fine.status], `seed ${seed}`).toEqual(["optimal", "optimal"]);
      expect(fine.height, `seed ${seed}`).toBeLessThanOrEqual(coarse.height);
    }
  });

  it("gives a range and no claim when the node limit stops it", () => {
    const input = nestFamily(4, 6);
    const full = exactNest(input);
    expect(full.nodes).toBeGreaterThan(3);
    const cut = exactNest(input, { nodeLimit: 3 });
    expect(cut).toMatchObject({ status: "limit", proof: null, nodes: 3 });
    expect(cut.lowerBound).toBeLessThan(cut.height);
    expect(cut.lowerBound).toBeLessThanOrEqual(full.height);
    expect(cut.height).toBeGreaterThanOrEqual(full.height);
    expect(cut.output.placements).toHaveLength(6);
    expect([breaksOf(input, full.output), breaksOf(input, cut.output)]).toEqual([0, 0]);
  });

  it("writes its facts into the trace, and gives the same result for the same input", () => {
    const input = nestFamily(2, 5);
    const result = exactNest(input);
    expect(exactNest(input)).toEqual(result);
    expect(result.output.trace).toEqual([{ id: EXACT_NEST_STAGE, measures: { "pack.overflow": 0, "nest.dot": result.dot, "nest.nodes": result.nodes, "nest.optimal": 1, "nest.lowerBound": result.height } }]);
    expect(result.output.size).toEqual({ w: input.container.w, h: result.height });
  });

  it("gives the height 0 for no items", () => {
    expect(exactNest(strip(5, []))).toMatchObject({ status: "optimal", proof: "bound", height: 0, nodes: 0 });
  });

  it("tells why it refuses an input", () => {
    const box: Item = { id: "a", w: 2, h: 2 };
    const refusals: [PackInput, string][] = [
      [{ container: { fixed: "size", w: 5, h: 5 }, items: [box] }, "fixed width"],
      [{ container: { fixed: "width", w: 5, inset: 1 }, items: [box] }, "inset"],
      [{ ...strip(5, [box]), obstacles: [{ id: "o", region: { kind: "rect", x: 0, y: 0, w: 1, h: 1 } }] }, "obstacles"],
      [{ ...strip(5, [box]), gap: 1 }, "gap"],
      [strip(5, [{ ...box, shape: { kind: "circle", cx: 1, cy: 1, r: 1 } }]), "curve"],
      [strip(5, [{ ...box, locked: true, x: 0, y: 0 }]), "locked"],
      [strip(5, [{ ...box, margin: 1 }]), "margin"],
      [strip(5, [{ ...box, w: 0 }]), "no area"],
      [strip(5, Array.from({ length: EXACT_NEST_MAX_ITEMS + 1 }, (_, i) => ({ ...box, id: `i${i}` }))), "more than"],
    ];
    for (const [input, reason] of refusals) {
      expect(exactNestRefusal(input)).toContain(reason);
      expect(() => exactNest(input)).toThrow(RangeError);
    }
    expect(exactNestRefusal(strip(5, [box]))).toBeNull();
    expect(() => exactNest(strip(5, [{ ...box, w: 6 }]))).toThrow("no dot");
    expect(() => exactNest(strip(5, [box]), { nodeLimit: 0 })).toThrow("node limit");
    expect(() => exactNest(strip(5, [box]), { dot: 0.001 })).toThrow("columns");
  });
});
