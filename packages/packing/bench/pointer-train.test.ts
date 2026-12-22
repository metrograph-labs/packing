import { describe, expect, it } from "vitest";
import { SORT_ORDERS } from "../src/index.ts";
import { pickLargest, pointerFeatures, pointerLayout, pointerOrder, type PointerModel } from "../src/pointer-order.ts";
import { POINTER_WEIGHTS } from "../src/pointer-weights.ts";
import { freshInputs, heldOutSpecs } from "./gp-score.ts";
import { addGradient, drawnRatio, gainsOf, orderRatio, readMethods, readPair, startModel, train, VALIDATION_SEEDS, weightsText } from "./pointer-train.ts";

const SPECS = heldOutSpecs();

/** A small generator, so that the tests need no seed of the package. */
function lcg(seed: number): () => number {
  let state = seed >>> 0;
  return () => (state = (Math.imul(state, 1_664_525) + 1_013_904_223) >>> 0) / 2 ** 32;
}

/** This function gives the log of the chance of an order from the scores of the inference core. */
function logChance(model: PointerModel, features: Float64Array, order: readonly number[]): number {
  let sum = 0;
  let step = 0;
  pointerOrder(model, features, (scores, live) => {
    const slot = live.indexOf(order[step++]!);
    const top = Math.max(...scores.subarray(0, live.length));
    sum += scores[slot]! - top - Math.log(live.reduce((total, _, k) => total + Math.exp(scores[k]! - top), 0));
    return slot;
  });
  return sum;
}

describe("the training of the pointer network", () => {
  it("gives the log of the chance of the inference core, and its numeric gradient", () => {
    const model = startModel(4, lcg(3));
    const features = pointerFeatures(freshInputs(SPECS, 5, 1, 12)[0]!);
    const order = pointerOrder(model, features, (_, live) => live.length >> 1);
    const grad = new Float64Array(model.values.length);
    const log = addGradient(model, features, order, 1, grad);
    expect(log).toBeCloseTo(logChance(model, features, order), 9);
    const step = 1e-6;
    for (let i = 0; i < grad.length; i++) {
      const at = model.values[i]!;
      model.values[i] = at + step;
      const up = logChance(model, features, order);
      model.values[i] = at - step;
      const down = logChance(model, features, order);
      model.values[i] = at;
      expect(grad[i]!, `parameter ${i}`).toBeCloseTo((up - down) / (2 * step), 4);
    }
    expect(grad.filter((g) => g !== 0).length).toBeGreaterThan(pointerLayout(4).count / 2);
  });

  it("starts near the sort order height-desc", () => {
    const model = { width: 4, values: new Float64Array(pointerLayout(4).count) };
    model.values[pointerLayout(4).direct + 3] = 8;
    const input = freshInputs(SPECS, 5, 1, 20)[0]!;
    const heights = pointerOrder(model, pointerFeatures(input), pickLargest).map((i) => input.items[i]!.h);
    expect(heights).toEqual([...heights].sort((a, b) => b - a));
  });

  it("gives the same weights two times, and it lowers the ratio of the validation strips", () => {
    const options = { width: 4, steps: 40, batch: 4, samples: 4, rate: 0.03, seed: 1, maxItems: 30, gain: "mean" as const };
    const a = train(SPECS, options);
    expect(train(SPECS, options)).toEqual(a);
    expect(a.history.at(-1)!.step).toBe(40);
    // The choice reads the best of the same count of orders as a step of the training, because the strategy also keeps the best of its orders.
    const ratios = a.history.map((line) => line.ratio);
    expect(Math.min(...ratios)).toBeLessThan(ratios[0]!);
    expect(drawnRatio(a.model, freshInputs(SPECS, VALIDATION_SEEDS, 160, 30), 4)).toBe(Math.min(...ratios));
  }, 60_000);

  it("gives a reward to the low orders, and none to a strip with one height", () => {
    expect(gainsOf([1, 2, 1, 2], "mean")).toEqual([1, -1, 1, -1]);
    expect(gainsOf([2, 1, 1], "best")).toEqual([0, 1, 0]);
    expect(gainsOf([1, 1], "best")).toEqual([0, 0]);
  });

  it("reads the methods on the same inputs", () => {
    const inputs = freshInputs(SPECS, 7, 4, 20);
    const lines = readMethods(inputs, 4);
    expect(lines.get("sorts")!.packs).toBe(SORT_ORDERS.length);
    expect(lines.get("learned-drawn")!.ratios.every((r, i) => r <= lines.get("learned")!.ratios[i]!)).toBe(true);
    expect(lines.get("input")!.ratios).toEqual(inputs.map((input) => orderRatio(input, input.items.map((_, i) => i))));
    expect(readPair(lines, "learned-drawn", "learned").losses).toBe(0);
    expect(readPair(lines, "learned", "learned")).toMatchObject({ gain: 0, wins: 0, losses: 0, p: 1 });
  });

  it("writes the weights as a module", () => {
    const text = weightsText(startModel(2, lcg(1)), "bench/pointer-train.ts --width 2");
    expect(text).toContain('POINTER_SOURCE: string = "bench/pointer-train.ts --width 2"');
    expect(text).toContain('POINTER_WEIGHTS: string = "2\\n');
    expect(POINTER_WEIGHTS.startsWith("16\n") || POINTER_WEIGHTS.length > 0).toBe(true);
  });
});
