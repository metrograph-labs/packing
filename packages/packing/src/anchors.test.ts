import { describe, expect, it } from "vitest";
import { anchorCase } from "../bench/side-anchors.ts";
import { anchorPlace, withoutAnchor } from "./anchors.ts";
import { transposeInput, transposeOutput } from "./frame.ts";
import { checkHard, checkSideAnchors, packSideAnchors, packWith, type AnchoredItem, type ItemAnchor, type PackInput, type PackOutput } from "./index.ts";

const strip = (items: readonly AnchoredItem[]): PackInput => ({ container: { w: 100, fixed: "width" }, items });
const at = (output: PackOutput, id: string) => output.placements.find((p) => p.id === id)!;
const total = (hard: object): number => Object.values(hard).reduce((sum: number, value: number) => sum + value, 0);

/** This function gives a made-up input whose items hold the anchors, and the same input with a list of anchors. */
const anchored = (seed: number) => {
  const { input, anchors } = anchorCase(seed, 16, 4);
  const byId = new Map(anchors.map(({ id, ...anchor }) => [id, anchor]));
  const items = input.items.map((item): AnchoredItem => (byId.has(item.id) ? { ...item, anchor: byId.get(item.id)! } : item));
  return { plain: input, anchors, input: { ...input, items } };
};

describe("the anchor of an item", () => {
  it("gives the layout of the same list of anchors, and the rule has no break", () => {
    for (let seed = 1; seed <= 50; seed++) {
      const { plain, anchors, input } = anchored(seed);
      const result = packSideAnchors(input);
      expect(result.good, `${seed}`).toBe(true);
      expect(result.output.placements, `${seed}`).toEqual(packSideAnchors(plain, anchors).output.placements);
      expect(checkHard(input, result.output), `${seed}`).toEqual({ "no-overlap": 0, "in-container": 0, "locked-kept": 0, complete: 0, "anchor-kept": 0 });
      expect(checkSideAnchors(input, result.output), `${seed}`).toBe(0);
      expect(packWith("side-anchors", input).placements, `${seed}`).toEqual(result.output.placements);
    }
  });

  it("counts the break of a packer that does not read the anchor", () => {
    const input = strip([{ id: "end", w: 20, h: 10, anchor: { side: "bottom", at: 1 } }, { id: "a", w: 100, h: 40 }]);
    expect(checkHard(input, packWith("rows", input))["anchor-kept"]).toBe(1);
    expect(checkHard(input, packSideAnchors(input).output)["anchor-kept"]).toBe(0);
  });

  it("is not in the counts of an input with no anchor", () => {
    const input = strip([{ id: "a", w: 10, h: 10 }]);
    expect(checkHard(input, packWith("rows", input))).not.toHaveProperty("anchor-kept");
  });

  it("counts a missing placement, a wrong place and the old place after the size grows", () => {
    const input = strip([{ id: "a", w: 10, h: 10, anchor: { side: "bottom", at: 0 } }]);
    const output = (y: number, h: number): PackOutput => ({ placements: [{ id: "a", x: 0, y }], overflow: [], moved: [], size: { w: 100, h } });
    expect(checkHard(input, output(40, 50))["anchor-kept"]).toBe(0);
    expect(checkHard(input, output(40, 60))["anchor-kept"]).toBe(1);
    expect(checkHard(input, output(50, 60))["anchor-kept"]).toBe(0);
    expect(checkHard(input, { ...output(0, 50), placements: [], overflow: ["a"] })).toMatchObject({ complete: 0, "anchor-kept": 1 });
  });

  it("reads the margin, the inset, the shape and the turn", () => {
    const margin = { top: 1, right: 2, bottom: 3, left: 4 };
    const place = (side: ItemAnchor["side"], value: number) => anchorPlace({ id: "a", w: 10, h: 20, margin }, { side, at: value }, 100, 80, 5);
    expect(place("left", 0)).toEqual({ x: 9, y: 6 });
    expect(place("right", 1)).toEqual({ x: 83, y: 52 });
    expect(place("top", 1)).toEqual({ x: 83, y: 6 });
    expect(place("bottom", 0)).toEqual({ x: 9, y: 52 });
    const disc = { id: "a", w: 10, h: 10, shape: { kind: "circle", cx: 6, cy: 7, r: 5 } } as const;
    expect(anchorPlace(disc, { side: "bottom", offset: 3 }, 100, 80, 0)).toEqual({ x: 2, y: 68 });
    const input = strip([{ id: "a", w: 10, h: 20, turnable: true, anchor: { side: "right", at: 1 } }]);
    const turned: PackOutput = { placements: [{ id: "a", x: 80, y: 40, turn: 90 }], overflow: [], moved: [], size: { w: 100, h: 50 } };
    expect(checkHard(input, turned)["anchor-kept"]).toBe(0);
  });

  it("changes its side with the axes, and keeps its place", () => {
    for (const side of ["top", "right", "bottom", "left"] as const) {
      const input: PackInput = { container: { w: 100, h: 60, fixed: "size" }, items: [{ id: "a", w: 10, h: 20, anchor: { side, at: 0.25 } }] as AnchoredItem[] };
      const { output } = packSideAnchors(input);
      expect(checkHard(transposeInput(input), transposeOutput(output))["anchor-kept"], side).toBe(0);
      expect(transposeOutput(packSideAnchors(transposeInput(input)).output).placements, side).toEqual(output.placements);
    }
  });

  it("gives way to a list of anchors, and does not change the input", () => {
    const item: AnchoredItem = { id: "a", w: 10, h: 10, anchor: { side: "top", at: 0 } };
    const input: PackInput = { container: { w: 100, h: 50, fixed: "size" }, items: [item] };
    const before = structuredClone(input);
    const { output, good } = packSideAnchors(input, [{ id: "a", side: "bottom", at: 1 }]);
    expect([good, at(output, "a").x, at(output, "a").y]).toEqual([true, 90, 40]);
    expect(input).toEqual(before);
    expect(withoutAnchor(item)).toEqual({ id: "a", w: 10, h: 10 });
    expect(total(checkHard(input, output))).toBe(1);
  });

  it("refuses an anchor on a locked item", () => {
    expect(() => packSideAnchors(strip([{ id: "a", w: 10, h: 10, x: 0, y: 0, locked: true, anchor: { side: "top", at: 0 } }]))).toThrow(RangeError);
  });
});
