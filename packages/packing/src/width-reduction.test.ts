// The dynamic reduction of the width. Each input is made up.
import { describe, expect, it } from "vitest";
import { aspectError, checkHard, mulberry32, packWidthReduction, packWith, WIDTH_REDUCTION_STAGE, widthReductionRefusal, type PackInput, type PackOutput } from "@mark1russell7/packing";
import { heightLimit } from "./width-reduction.ts";

/** This function gives a made-up input with a free width and a free height. */
function drawn(seed: number, count: number, aspectWeight: number, turnable = false, aspect = 1): PackInput {
  const r = mulberry32(seed);
  const items = Array.from({ length: count }, (_, i) => ({ id: `b${i}`, w: 1 + Math.floor(r() * 60), h: 1 + Math.floor(r() * 60), ...(turnable ? { turnable } : {}) }));
  return { container: { fixed: "none", aspect, aspectWeight }, items };
}

const hardBreaks = (input: PackInput, output: PackOutput): number => Object.values(checkHard(input, output)).reduce((sum, v) => sum + v, 0);
const areaOf = (input: PackInput): number => input.items.reduce((sum, b) => sum + b.w * b.h, 0);
const mean = (values: readonly number[]): number => values.reduce((a, b) => a + b, 0) / values.length;

describe("heightLimit", () => {
  it("gives the last height with a better objective, against a scan of the heights", () => {
    for (const weight of [0, 0.5, 1, 1.5, 3]) {
      for (const aspect of [0.5, 1, 2]) {
        for (const w of [20, 60, 100, 180]) {
          const objective = (h: number): number => w * h * (1 + weight * aspectError(w, h, aspect));
          const best = 12000;
          let last = 0;
          for (let k = 1; k <= 80000; k++) if (objective(k / 100) < best) last = k / 100;
          expect(Math.abs(heightLimit(w, best, { aspect, weight }) - last), `${weight} ${aspect} ${w}`).toBeLessThan(0.02);
        }
      }
    }
  });
});

describe("packWidthReduction", () => {
  it("packs four squares into a square, and two boxes into their full box", () => {
    const squares: PackInput = { container: { fixed: "none" }, items: [1, 2, 3, 4].map((i) => ({ id: `s${i}`, w: 5, h: 5 })) };
    expect(packWidthReduction(squares).output.size).toEqual({ w: 10, h: 10 });
    const pair: PackInput = { container: { fixed: "none", aspectWeight: 0 }, items: [{ id: "a", w: 6, h: 4 }, { id: "b", w: 4, h: 6, turnable: true }] };
    expect(packWidthReduction(pair).objective).toBe(48);
  });

  it("places each item with no hard break, and its objective is the objective of the size", () => {
    for (const [k, weight] of [0, 1, 3].entries()) {
      for (let seed = 1; seed <= 6; seed++) {
        const input = drawn(seed * 31 + k, 14, weight, seed % 2 === 0, seed > 3 ? 1.6 : 1);
        const { output, objective, firstObjective } = packWidthReduction(input);
        expect(output.placements).toHaveLength(14);
        expect(hardBreaks(input, output)).toBe(0);
        expect(objective).toBeLessThanOrEqual(firstObjective);
        expect(objective).toBeCloseTo(output.size.w * output.size.h! * (1 + weight * aspectError(output.size.w, output.size.h!, input.container.aspect)), 6);
        expect(objective).toBeGreaterThanOrEqual(areaOf(input));
      }
    }
  });

  it("has a lower mean area than the width search of skyline and of maxrects, on 20 inputs of 12 items", () => {
    const ratios = Array.from({ length: 20 }, (_, i) => {
      const input = drawn(500 + i, 12, 0);
      const area = (output: PackOutput): number => (output.size.w * output.size.h!) / areaOf(input);
      return [area(packWidthReduction(input).output), area(packWith("skyline", input)), area(packWith("maxrects", input, { rule: "bl" }))];
    });
    const [ours, skyline, maxrects] = [0, 1, 2].map((k) => mean(ratios.map((row) => row[k]!)));
    expect(ours).toBeLessThan(skyline! - 0.02);
    expect(ours).toBeLessThan(maxrects! - 0.01);
  });

  it("reads the target aspect", () => {
    const wide = packWidthReduction(drawn(9, 16, 2, false, 4)).output.size;
    const tall = packWidthReduction(drawn(9, 16, 2, false, 0.25)).output.size;
    expect(wide.w / wide.h!).toBeGreaterThan(2.5);
    expect(tall.w / tall.h!).toBeLessThan(0.4);
  });

  it("gives equal bytes for one seed, and more trials keep the hard rules", () => {
    const input = drawn(77, 12, 1);
    expect(packWidthReduction(input, { seed: 3 })).toEqual(packWidthReduction(input, { seed: 3 }));
    expect(hardBreaks(input, packWidthReduction(input, { trials: 100, widths: 5 }).output)).toBe(0);
  });

  it("puts its measures in the trace", () => {
    const { output, steps, decoded, objective, firstObjective } = packWidthReduction(drawn(5, 10, 1));
    expect(output.trace).toEqual([{ id: WIDTH_REDUCTION_STAGE, measures: { "width-reduction.steps": steps, "width-reduction.decoded": decoded, "width-reduction.gain": 1 - objective / firstObjective } }]);
    expect(steps).toBeGreaterThan(0);
  });

  it("packs an empty input", () => {
    expect(packWidthReduction({ container: { fixed: "none" }, items: [] }).output.size).toEqual({ w: 0, h: 0 });
  });

  it("refuses an input and an option that it does not read", () => {
    const input = drawn(1, 3, 1);
    expect(widthReductionRefusal(input)).toBeNull();
    const refused: readonly (readonly [string, PackInput])[] = [
      ["fixed side", { ...input, container: { fixed: "width", w: 100 } }],
      ["gap", { ...input, gap: 1 }],
      ["aspect", { ...input, container: { fixed: "none", aspect: 0 } }],
      ["margin", { ...input, items: input.items.map((item) => ({ ...item, margin: 1 })) }],
      ["lock", { ...input, items: input.items.map((item) => ({ ...item, locked: true })) }],
    ];
    for (const [word, bad] of refused) {
      expect(widthReductionRefusal(bad), word).toContain(word);
      expect(() => packWidthReduction(bad), word).toThrow(RangeError);
    }
    expect(() => packWidthReduction(input, { widths: 0 })).toThrow(RangeError);
    expect(() => packWidthReduction(input, { trials: 1.5 })).toThrow(RangeError);
  });
});
