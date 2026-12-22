import { describe, expect, it } from "vitest";
import {
  decodeModel,
  drawBy,
  encodeModel,
  pickLargest,
  POINTER_FEATURES,
  pointerCost,
  pointerFeatures,
  pointerHidden,
  pointerLayout,
  pointerOrder,
  rowLeft,
  softWeight,
  type PointerModel,
} from "./pointer-order.ts";
import type { PackInput } from "./contract.ts";

/** A small generator with a fixed start, so the test needs no seed of the package. */
function lcg(seed: number): () => number {
  let state = seed >>> 0;
  return () => (state = (Math.imul(state, 1_664_525) + 1_013_904_223) >>> 0) / 2 ** 32;
}

const randomModel = (width: number, seed: number): PointerModel => {
  const rng = lcg(seed);
  return { width, values: Float64Array.from({ length: pointerLayout(width).count }, () => 2 * rng() - 1) };
};

const input: PackInput = {
  container: { fixed: "width", w: 10 },
  items: [
    { id: "a", w: 5, h: 2 },
    { id: "b", w: 2, h: 8 },
    { id: "c", w: 4, h: 4 },
    { id: "d", w: 1, h: 1 },
  ],
};

describe("the pointer network", () => {
  it("reads six features of each item", () => {
    const features = pointerFeatures(input);
    expect(features).toHaveLength(4 * POINTER_FEATURES);
    expect([...features.slice(0, 6)]).toEqual([0.5, 0.2, 1, 0.25, 0.625, 0.4]);
    expect([...features.slice(6, 12)]).toEqual([0.2, 0.8, 0.4, 1, 1, 0.25]);
  });

  it("does not change with the scale of the input", () => {
    const large = { container: { ...input.container, w: 40 }, items: input.items.map((i) => ({ ...i, w: i.w * 4, h: i.h * 4 })) };
    expect(pointerFeatures(large)).toEqual(pointerFeatures(input));
  });

  it("gives 0 for the features of an item with no size, and refuses a strip with no width", () => {
    expect([...pointerFeatures({ ...input, items: [{ id: "z", w: 0, h: 0 }] })]).toEqual([0, 0, 0, 0, 0, 0]);
    expect(() => pointerFeatures({ container: { fixed: "none" }, items: [] })).toThrow(RangeError);
  });

  it("gives each item one time, also with random weights", () => {
    for (let seed = 1; seed <= 20; seed++) {
      for (const choose of [pickLargest, drawBy(lcg(seed))]) {
        const order = pointerOrder(randomModel(5, seed), pointerFeatures(input), choose);
        expect([...order].sort()).toEqual([0, 1, 2, 3]);
      }
    }
    expect(pointerOrder(randomModel(5, 1), new Float64Array(0), pickLargest)).toEqual([]);
  });

  it("gives the same hidden layer to an item at each place of the input", () => {
    const model = randomModel(4, 9);
    const turned = { ...input, items: [...input.items].reverse() };
    const a = pointerHidden(model, pointerFeatures(input));
    const b = pointerHidden(model, pointerFeatures(turned));
    for (let i = 0; i < 4; i++) for (let k = 0; k < 4; k++) expect(a[i * 4 + k]!).toBeCloseTo(b[(3 - i) * 4 + k]!, 12);
  });

  it("follows the free width of a row", () => {
    expect(rowLeft(1, 0.25)).toBe(0.75);
    expect(rowLeft(0.25, 0.25)).toBe(0);
    expect(rowLeft(0.25, 0.5)).toBe(0.5);
    expect(rowLeft(0.5, 2)).toBe(0);
  });

  it("draws an item in proportion to its weight", () => {
    for (const x of [0, -0.5, -1, -3]) expect(softWeight(x)).toBeCloseTo(Math.exp(x), 2);
    expect(softWeight(-5000)).toBe(0);
    const draw = drawBy(lcg(4));
    const counts = [0, 0];
    for (let i = 0; i < 4000; i++) counts[draw(Float64Array.of(0, Math.log(3)), [0, 1])]!++;
    expect(counts[1]! / 4000).toBeCloseTo(0.75, 1);
    expect(drawBy(() => 1)(Float64Array.of(0, 0, 0), [0, 1, 2])).toBe(2);
  });

  it("counts the parameters and the multiplications", () => {
    expect(pointerCost(16, 0)).toEqual({ parameters: 1222, operations: 0 });
    // The encoder has 2 x (96 + 256) + 256, the queries have 2 x 528 and the pointers have 3 x 22.
    expect(pointerCost(16, 2).operations).toBe(960 + 1056 + 66);
  });

  it("writes and reads a model, with an error of half a level", () => {
    const model = randomModel(6, 3);
    const text = encodeModel(model);
    const back = decodeModel(text);
    expect(back.width).toBe(6);
    for (const [i, v] of model.values.entries()) expect(Math.abs(back.values[i]! - v)).toBeLessThanOrEqual(0.5 / 45 + 1e-6);
    expect(encodeModel(back)).toBe(text);
    expect(decodeModel(encodeModel({ width: 2, values: new Float64Array(pointerLayout(2).count) })).values.every((v) => v === 0)).toBe(true);
  });

  it("refuses a text with a wrong length", () => {
    const text = encodeModel(randomModel(2, 1));
    expect(() => decodeModel(text.slice(0, -1))).toThrow(RangeError);
    expect(() => decodeModel(text.split("\n").slice(0, -1).join("\n"))).toThrow(RangeError);
  });
});
