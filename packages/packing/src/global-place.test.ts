// The global placement of a large strip. Each input is made up.
import { describe, expect, it } from "vitest";
import { checkHard, GLOBAL_PLACE_STAGE, globalPlaceRefusal, mulberry32, packGlobalPlace, packWith, type PackInput, type PackOutput } from "@mark1russell7/packing";
import { angleTables, Field } from "./global-place.ts";

/** This function gives a strip with links between the neighbors of a hidden grid. The items have a random order, so the input order does not tell the grid. */
function hiddenGrid(seed: number, side: number, linked = true): PackInput {
  const r = mulberry32(seed);
  const n = side * side;
  const items = Array.from({ length: n }, (_, i) => ({ id: `b${i}`, w: 4 + Math.floor(r() * 28), h: 4 + Math.floor(r() * 28) }));
  const at = items.map((_, i) => i);
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [at[i], at[j]] = [at[j]!, at[i]!];
  }
  const links = at.flatMap((a, i) => [...((i + 1) % side === 0 ? [] : [{ a, b: at[i + 1]! }]), ...(i + side < n ? [{ a, b: at[i + side]! }] : [])]);
  const w = Math.round(Math.sqrt(items.reduce((sum, b) => sum + b.w * b.h, 0)));
  return { container: { fixed: "width", w }, items, ...(linked ? { links } : {}) };
}

const hardBreaks = (input: PackInput, output: PackOutput): number => Object.values(checkHard(input, output)).reduce((sum, v) => sum + v, 0);
const areaOf = (input: PackInput): number => input.items.reduce((sum, b) => sum + b.w * b.h, 0);

/** This function gives the wire length of an output, calculated apart from the code of the placer. */
function wireLength(input: PackInput, output: PackOutput): number {
  const at = new Map(output.placements.map((p) => [p.id, p]));
  const center = (i: number): [number, number] => {
    const item = input.items[i]!;
    const p = at.get(item.id)!;
    return [p.x + item.w / 2, p.y + item.h / 2];
  };
  return (input.links ?? []).reduce((sum, { a, b, weight = 1 }) => {
    const [p, q] = [center(a), center(b)];
    return sum + weight * (Math.abs(p[0] - q[0]) + Math.abs(p[1] - q[1]));
  }, 0);
}

describe("angleTables", () => {
  it("gives the cosines and the sines of the math library", () => {
    for (const m of [8, 64]) {
      const { cos, sin } = angleTables(m);
      for (let j = 0; j < 4 * m; j++) {
        expect(cos[j]).toBeCloseTo(Math.cos((Math.PI * j) / (2 * m)), 12);
        expect(sin[j]).toBeCloseTo(Math.sin((Math.PI * j) / (2 * m)), 12);
      }
    }
  });
});

describe("Field", () => {
  it("has the divergence of the charge less its mean, against differences on a fine wave", () => {
    // The charge is one cosine wave on each axis, so the field has a closed form.
    const field = new Field(16, 32, 48);
    const [W, H] = [32, 48];
    const wave = (i: number, j: number): [number, number] => [(Math.PI * 2 * (i + 0.5)) / 16, (Math.PI * 3 * (j + 0.5)) / 16];
    for (let j = 0; j < 16; j++) for (let i = 0; i < 16; i++) field.charge[j * 16 + i] = field.binW * field.binH * (1 + Math.cos(wave(i, j)[0]) * Math.cos(wave(i, j)[1]));
    field.solve();
    const [u, v] = [(Math.PI * 2) / W, (Math.PI * 3) / H];
    for (let j = 0; j < 16; j++) {
      for (let i = 0; i < 16; i++) {
        const [x, y] = wave(i, j);
        expect(field.ex[j * 16 + i]).toBeCloseTo((u * Math.sin(x) * Math.cos(y)) / (u * u + v * v), 9);
        expect(field.ey[j * 16 + i]).toBeCloseTo((v * Math.cos(x) * Math.sin(y)) / (u * u + v * v), 9);
      }
    }
  });

  it("pushes away from a full bin", () => {
    const field = new Field(8, 80, 80);
    field.charge[3 * 8 + 3] = 100;
    field.solve();
    expect(field.ex[3 * 8 + 5]).toBeGreaterThan(0);
    expect(field.ex[3 * 8 + 1]).toBeLessThan(0);
    expect(field.ey[5 * 8 + 3]).toBeGreaterThan(0);
    expect(field.ey[1 * 8 + 3]).toBeLessThan(0);
  });
});

describe("packGlobalPlace", () => {
  it("places each box with no overlap, and its wire length is the wire length of the output", () => {
    for (const [seed, side] of [[1, 3], [2, 8], [3, 20]] as const) {
      for (const linked of [true, false]) {
        const input = hiddenGrid(seed, side, linked);
        const { output, wire } = packGlobalPlace(input);
        expect(output.placements).toHaveLength(side * side);
        expect(hardBreaks(input, output)).toBe(0);
        expect(wire).toBeCloseTo(wireLength(input, output), 6);
        expect(output.size.h! * output.size.w).toBeGreaterThanOrEqual(areaOf(input));
      }
    }
  });

  it("spreads the boxes to a small overflow, before the limit of the rounds", () => {
    const { rounds, overflow } = packGlobalPlace(hiddenGrid(5, 30));
    expect(overflow).toBeLessThanOrEqual(0.1);
    expect(rounds).toBeLessThan(500);
    expect(packGlobalPlace(hiddenGrid(5, 30), { rounds: 0 }).overflow).toBeGreaterThan(0.9);
  });

  it("finds the hidden grid of the links: its wires are less than a third of the wires of maxrects with the rule wire", () => {
    const input = hiddenGrid(7, 30);
    const { output, wire } = packGlobalPlace(input);
    expect(wire).toBeLessThan(wireLength(input, packWith("maxrects", input, { rule: "wire" })) / 3);
    expect((output.size.h! * output.size.w) / areaOf(input)).toBeLessThan(1.25);
    // The spread does the work: without it, the wires are long.
    expect(wire).toBeLessThan(packGlobalPlace(input, { rounds: 0 }).wire / 3);
  });

  it("gives a lower strip and longer wires for a higher depth", () => {
    const input = hiddenGrid(11, 30);
    const [near, low] = [packGlobalPlace(input, { depth: 2 }), packGlobalPlace(input, { depth: 64 })];
    expect(low.output.size.h!).toBeLessThan(near.output.size.h!);
    expect(low.wire).toBeGreaterThan(near.wire);
  });

  it("gives the trace stage with its measures", () => {
    const { output, rounds, overflow, spreadWire, wire, displacement } = packGlobalPlace(hiddenGrid(4, 6));
    expect(output.trace).toEqual([{ id: GLOBAL_PLACE_STAGE, measures: { "global-place.rounds": rounds, "global-place.overflow": overflow, "global-place.spread-wire": spreadWire, "global-place.wire": wire, "global-place.displacement": displacement } }]);
    expect(rounds).toBeGreaterThan(0);
  });

  it("gives the same bytes for the same seed, and other bytes for another seed", () => {
    const input = hiddenGrid(9, 8);
    expect(JSON.stringify(packGlobalPlace(input, { seed: 3 }))).toBe(JSON.stringify(packGlobalPlace(input, { seed: 3 })));
    expect(JSON.stringify(packGlobalPlace(input, { seed: 4 }))).not.toBe(JSON.stringify(packGlobalPlace(input, { seed: 3 })));
  });

  it("reads no link with a bad index, no link of a box to itself and no link with a weight of 0", () => {
    const input = hiddenGrid(2, 5, false);
    const plain = packGlobalPlace(input);
    const odd = packGlobalPlace({ ...input, links: [{ a: 1, b: 1 }, { a: 0, b: 99 }, { a: 0, b: 1, weight: 0 }] });
    expect(odd.output.placements).toEqual(plain.output.placements);
    expect(odd.wire).toBe(0);
  });

  it("takes no box, one box and boxes that are as wide as the strip", () => {
    const strip = { fixed: "width", w: 10 } as const;
    expect(packGlobalPlace({ container: strip, items: [] }).output.size).toEqual({ w: 10, h: 0 });
    expect(packGlobalPlace({ container: strip, items: [{ id: "a", w: 10, h: 3 }] }).output.placements).toEqual([{ id: "a", x: 0, y: 0 }]);
    const wide: PackInput = { container: strip, items: ["a", "b", "c"].map((id) => ({ id, w: 10, h: 4 })), links: [{ a: 0, b: 2 }] };
    expect(packGlobalPlace(wide).output.size).toEqual({ w: 10, h: 12 });
    expect(hardBreaks(wide, packGlobalPlace(wide).output)).toBe(0);
  });

  it("refuses the inputs that it does not read, and bad options", () => {
    const input = hiddenGrid(1, 3);
    expect(globalPlaceRefusal(input)).toBeNull();
    const bad: readonly [string, PackInput][] = [
      ["fixed width", { ...input, container: { fixed: "none" } }],
      ["finite width", { ...input, container: { fixed: "width", w: 0 } }],
      ["inset", { ...input, container: { ...input.container, inset: 1 } }],
      ["obstacles", { ...input, obstacles: [{ id: "o", region: { kind: "rect", x: 0, y: 0, w: 1, h: 1 } }] }],
      ["gap", { ...input, gap: 1 }],
      ["sizes", { ...input, items: [{ id: "a", w: 0, h: 1 }] }],
      ["lock", { ...input, items: [{ id: "a", w: 1, h: 1, x: 0, y: 0, locked: true }] }],
      ["wider", { ...input, items: [{ id: "a", w: 1e6, h: 1 }] }],
      ["margin", { ...input, items: [{ id: "a", w: 1, h: 1, margin: 1 }] }],
    ];
    for (const [word, wrong] of bad) {
      expect(globalPlaceRefusal(wrong), word).toContain(word);
      expect(() => packGlobalPlace(wrong), word).toThrow(RangeError);
    }
    for (const options of [{ rounds: -1 }, { rounds: 1.5 }, { window: 0 }, { depth: 0 }, { depth: Number.NaN }]) expect(() => packGlobalPlace(input, options)).toThrow(RangeError);
  });
});
