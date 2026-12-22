import { describe, expect, it } from "vitest";
import { checkHard, LEARNED_ORDER_STAGE, packLearnedOrder, packWith, type PackInput } from "./index.ts";
import { LEARNED_MODEL, packModelOrder } from "./learned-order.ts";
import { pointerCost, pointerLayout } from "./pointer-order.ts";
import { POINTER_WEIGHTS } from "./pointer-weights.ts";
import { freshInputs, heldOutSpecs, ratioOf } from "../bench/gp-score.ts";

const inputs = freshInputs(heldOutSpecs(), 700_000_000, 44, 40);
const measuresOf = (output: ReturnType<typeof packLearnedOrder>): Record<string, number> => output.trace![0]!.measures as Record<string, number>;
const mean = (list: readonly number[]): number => list.reduce((a, b) => a + b, 0) / list.length;

describe("packLearnedOrder", () => {
  it("places each item with no hard break, in the rank order of the input", () => {
    for (const input of inputs.slice(0, 12)) {
      const output = packLearnedOrder(input, { samples: 4 });
      expect(output.overflow).toEqual([]);
      expect(output.placements.map((p) => p.id)).toEqual(input.items.map((i) => i.id));
      expect(Object.values(checkHard(input, output)).every((n) => n === 0)).toBe(true);
    }
  });

  it("gives the same output for the same seed, and no higher layout with more orders", () => {
    for (const input of inputs.slice(0, 8)) {
      expect(packLearnedOrder(input, { samples: 6, seed: 5 })).toEqual(packLearnedOrder(input, { samples: 6, seed: 5 }));
      const heights = [1, 2, 4, 8].map((samples) => packLearnedOrder(input, { samples }).size.h);
      expect(heights).toEqual([...heights].sort((a, b) => b - a));
    }
  });

  it("is lower than each of 3 single sort orders on strips of 40 items or fewer that the training did not read", () => {
    const learned = mean(inputs.map((input) => ratioOf(input, packLearnedOrder(input, { samples: 1 }))));
    for (const sortOrder of ["height-desc", "diagonal-desc", "perimeter-desc"] as const) {
      expect(learned, sortOrder).toBeLessThan(mean(inputs.map((input) => ratioOf(input, packWith("maxrects", input, { rule: "bl", sortOrder })))));
    }
  });

  it("reports the cost of the network", () => {
    const input = inputs[0]!;
    const measures = measuresOf(packLearnedOrder(input, { samples: 4 }));
    const cost = pointerCost(LEARNED_MODEL.width, input.items.length);
    expect(measures["order.parameters"]).toBe(cost.parameters);
    expect(measures["order.operations"]).toBe(4 * cost.operations);
    expect(measures["order.packs"]).toBeGreaterThan(0);
    expect(measures["order.packs"]).toBeLessThanOrEqual(4);
    expect(packLearnedOrder(input, { samples: 1 }).trace![0]!.id).toBe(LEARNED_ORDER_STAGE);
    expect(POINTER_WEIGHTS.length).toBeLessThan(2_000);
  });

  it("keeps the order that leaves out the fewest items, and it reads the gap", () => {
    const small: PackInput = { container: { fixed: "size", w: 10, h: 10 }, items: [{ id: "d", w: 9, h: 9 }, { id: "a", w: 10, h: 6 }, { id: "b", w: 6, h: 4 }, { id: "c", w: 4, h: 4 }] };
    // A model of zeros takes d first, because it is the first item, and that order leaves out 3 items. An order that starts with another item leaves out only d.
    const flat = { width: 4, values: new Float64Array(pointerLayout(4).count) };
    expect(packModelOrder(flat, small, { samples: 1 }).overflow).toEqual(["a", "b", "c"]);
    expect(packModelOrder(flat, small, { samples: 32 }).overflow).toEqual(["d"]);
    // The trained model puts the high item d first in each draw, so it leaves out 3 items. The training had only strips.
    expect(packLearnedOrder(small, { samples: 32 }).overflow).toEqual(["a", "b", "c"]);
    const spaced: PackInput = { container: { fixed: "width", w: 11 }, gap: 1, items: [{ id: "a", w: 5, h: 5 }, { id: "b", w: 5, h: 5 }] };
    expect(packLearnedOrder(spaced).placements.map((p) => p.x).sort()).toEqual([0, 6]);
  });

  it("takes no items, and refuses a wrong count of orders", () => {
    expect(packLearnedOrder({ container: { fixed: "width", w: 10 }, items: [] }).placements).toEqual([]);
    for (const samples of [0, 1.5, Number.NaN]) expect(() => packLearnedOrder(inputs[0]!, { samples })).toThrow(RangeError);
  });
});
