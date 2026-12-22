// The two-step search of roadmap item k10. Each test uses made-up inputs. The oracles are the staircase of `exactStrip`
// and the tiny exhaustive packer of `bench/grid-fits.ts`. The three searches share no cut.
import { describe, expect, it } from "vitest";
import { checkHard, exactStrip, exactStripTwoStep, mulberry32, perfectCutOf, type ExactStripResult, type PackInput } from "@mark1russell7/packing";
import { EXACT_FAMILIES } from "../bench/exact.ts";
import { fits, type Shape } from "../bench/grid-fits.ts";
import { heightsOf } from "./exact-two-step.ts";

/** This function gives a strip with items of the sizes `[w, h]`. */
const strip = (W: number, sizes: readonly (readonly [number, number])[], turnable = false): PackInput => ({
  container: { fixed: "width", w: W },
  items: sizes.map(([w, h], i) => (turnable ? { id: `i${i}`, w, h, turnable: true } : { id: `i${i}`, w, h })),
});

/** This function gives the least height of the grid packer. */
function gridOptimum(input: PackInput): number {
  const shapes = input.items.map((i): Shape => (i.turnable === true && i.w !== i.h ? [[i.w, i.h], [i.h, i.w]] : [[i.w, i.h]]));
  for (let H = 1; ; H++) if (fits(shapes, input.container.w!, H)) return H;
}

/** This function tells that a result is a legal layout of its height, with each item in the order of the input. */
function expectLegal(input: PackInput, result: ExactStripResult): void {
  expect(checkHard(input, result.output, { overlap: 0 })).toEqual({ "no-overlap": 0, "in-container": 0, "locked-kept": 0, complete: 0 });
  expect(result.output.placements.map((p) => p.id)).toEqual(input.items.map((i) => i.id));
  expect(result.output.size).toEqual({ w: input.container.w, h: result.height });
  if (result.status === "optimal") expect(result.lowerBound).toBe(result.height);
  else expect(result.lowerBound).toBeLessThan(result.height);
}

describe("exactStripTwoStep", () => {
  it("gives the height 0 for no items, and it proves one item by the bound", () => {
    expect(exactStripTwoStep(strip(5, []))).toMatchObject({ status: "optimal", proof: "bound", height: 0, nodes: 0 });
    expect(exactStripTwoStep(strip(5, [[3, 4]]))).toMatchObject({ status: "optimal", proof: "bound", height: 4, nodes: 0 });
  });

  it("equals the grid packer on 200 random inputs, with and without turns, and each proof kind occurs", { timeout: 60000 }, () => {
    const r = mulberry32(1);
    const side = (most: number): number => 1 + Math.floor(r() * most);
    const proofs = { bound: 0, exhausted: 0 };
    for (let round = 0; round < 200; round++) {
      const W = 3 + Math.floor(r() * 6);
      const sizes = Array.from({ length: 2 + Math.floor(r() * 5) }, (): [number, number] => [side(W), side(W)]);
      const input = strip(W, sizes, round % 2 === 1);
      const result = exactStripTwoStep(input);
      expect(result.status).toBe("optimal");
      expect(result.height).toBe(gridOptimum(input));
      expectLegal(input, result);
      proofs[result.proof!] += 1;
    }
    expect(proofs.bound).toBeGreaterThan(0);
    expect(proofs.exhausted).toBeGreaterThan(0);
  });

  it.each(EXACT_FAMILIES.map((f) => [f.name, f] as const))("agrees with exactStrip on the family %s", (_, family) => {
    for (const n of [5, 7, 8]) {
      for (let seed = 11; seed <= 13; seed++) {
        const input = family.make(seed, n);
        const result = exactStripTwoStep(input, { nodeLimit: 200_000 });
        const other = exactStrip(input, { nodeLimit: 50_000 });
        expect(result.status).toBe("optimal");
        expect(result.height).toBeLessThanOrEqual(other.height);
        expect(result.height).toBeGreaterThanOrEqual(other.lowerBound);
        expectLegal(input, result);
      }
    }
  });

  it("finds the height of each perfect cut of 12 pieces", () => {
    for (const cut of ["guillotine", "free"] as const) {
      for (let seed = 1; seed <= 4; seed++) {
        const { w, h, pieces } = perfectCutOf(seed, { cut, count: 12, containerSize: "freeHeight" });
        expect(exactStripTwoStep(strip(w, pieces.map((p) => [p.w, p.h])))).toMatchObject({ status: "optimal", height: h });
      }
    }
  });

  it("proves an input of 10 items that the staircase does not prove with the same limit", () => {
    const input = EXACT_FAMILIES.find((f) => f.name === "martello-vigo.VII")!.make(3, 10);
    expect(exactStripTwoStep(input, { nodeLimit: 50_000 }).status).toBe("optimal");
    expect(exactStrip(input, { nodeLimit: 50_000 }).status).toBe("limit");
  });

  it("keeps a sound range at each node limit, and it stops at the limit", () => {
    const input = EXACT_FAMILIES.find((f) => f.name === "berkey-wang.III")!.make(1, 8);
    const full = exactStripTwoStep(input);
    let stops = 0;
    for (const nodeLimit of [1, 10, 100, 1000, 5000]) {
      const result = exactStripTwoStep(input, { nodeLimit });
      expect(result.nodes).toBeLessThanOrEqual(nodeLimit);
      expect(result.lowerBound).toBeLessThanOrEqual(full.height);
      expect(result.height).toBeGreaterThanOrEqual(full.height);
      expectLegal(input, result);
      if (result.status === "limit") {
        expect(result).toMatchObject({ proof: null, nodes: nodeLimit });
        stops += 1;
      }
    }
    expect(stops).toBeGreaterThan(2);
    expect(JSON.stringify(exactStripTwoStep(input))).toBe(JSON.stringify(full));
  });

  it("refuses what exactStrip refuses, with its own name", () => {
    expect(() => exactStripTwoStep({ container: { fixed: "width", w: 5, inset: 1 }, items: [] })).toThrow("exactStripTwoStep refuses the input: the strip has an inset.");
    expect(() => exactStripTwoStep(strip(5, [[1, 1]]), { nodeLimit: 0 })).toThrow(RangeError);
  });
});

describe("heightsOf", () => {
  const column = (x: number, w: number, h: number, kind: number): Parameters<typeof heightsOf>[0][number] => ({ x, variant: { kind, swapped: false, w, h } });

  it("refuses places on the x axis that no y repairs, although each column has space", () => {
    const T = 4;
    const places = [[2, 2, 2], [4, 3, 1], [6, 1, 3], [0, 2, 3], [1, 4, 1], [3, 3, 1], [5, 1, 2]] as const;
    for (let c = 0; c < 7; c++) expect(places.reduce((sum, [x, w, h]) => (x <= c && c < x + w ? sum + h : sum), 0)).toBeLessThanOrEqual(T);
    // The oracle tries each y of each item
    const legal = (ys: readonly number[]): boolean => {
      const i = ys.length;
      if (i === places.length) return true;
      const [x, w, h] = places[i]!;
      for (let y = 0; y + h <= T; y++) if (ys.every((o, j) => o + places[j]![2] <= y || y + h <= o || places[j]![0] + places[j]![1] <= x || x + w <= places[j]![0]) && legal([...ys, y])) return true;
      return false;
    };
    const columns = places.map(([x, w, h], i) => column(x, w, h, i));
    expect(legal([])).toBe(false);
    expect(heightsOf(columns, T, () => true)).toBe("none");
    expect(heightsOf(columns, T, () => false)).toBe("stopped");
    expect(Array.isArray(heightsOf(columns, T + 1, () => true))).toBe(true);
  });

  it("gives no overlap", () => {
    const placed = heightsOf([column(0, 2, 1, 0), column(1, 2, 1, 1), column(0, 1, 1, 2)], 2, () => true);
    expect(placed).toEqual([
      { kind: 0, x: 0, y: expect.any(Number), swapped: false },
      { kind: 1, x: 1, y: expect.any(Number), swapped: false },
      { kind: 2, x: 0, y: expect.any(Number), swapped: false },
    ]);
    if (typeof placed === "string") throw new Error(placed);
    expect(placed[0]!.y).not.toBe(placed[1]!.y);
    expect(placed[0]!.y).not.toBe(placed[2]!.y);
  });
});
