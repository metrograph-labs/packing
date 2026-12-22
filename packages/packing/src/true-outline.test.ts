import { describe, expect, it } from "vitest";
import { checkHard } from "./check.ts";
import { generator, generators, packSideAnchors, packWith, strategy, toPackInput, type PackInput, type PackOutput } from "./index.ts";

/*
 * The strategies that check their own output with the bounding test (`exactContainer: false`), on shaped containers (k163).
 * No supported cell of them has an output that the true outline refuses and the bounding test accepts. Thus they keep
 * the bounding test, with no new version. When a support grows, a test of this file fails, and the read starts again.
 */

const grid = generator("rect-grid", 1);
/** The shapes of the generator that are not a rectangle. */
const SHAPED = (grid.values as { containerShape: readonly string[] }).containerShape.filter((shape) => shape !== "rect");

/** This function gives an input of `rect-grid` with a shaped container. */
const shaped = (containerSize: string, containerShape: string, seed: number, obstacles = "none"): PackInput =>
  toPackInput(grid.generate(seed, { containerSize, containerShape, obstacles, sizes: "uniform", count: 12 }));

/** This function gives the boxes out of the container, by the true outline and by the bounding test. */
const outside = (input: PackInput, output: PackOutput): readonly [exact: number, bounding: number] => [
  checkHard(input, output, undefined, { exactContainer: true })["in-container"],
  checkHard(input, output, undefined, { exactContainer: false })["in-container"],
];

describe("the strategies with the bounding test on shaped containers (k163)", () => {
  it("has a true outline test that sees a box in a corner of the bounding box", () => {
    const input: PackInput = { container: { w: 100, h: 100, fixed: "size", shape: { kind: "circle", cx: 50, cy: 50, r: 50 } }, items: [{ id: "a", w: 10, h: 10 }] };
    expect(outside(input, { placements: [{ id: "a", x: 0, y: 0 }], overflow: [], size: { w: 100, h: 100 }, moved: [] })).toEqual([1, 0]);
  });

  it.each(["force", "relax"])("refuses each shaped container in %s", (id) => {
    expect(strategy(id).supports.containerShape).toEqual(["rect"]);
  });

  it("refuses a shaped container in the side anchors", () => {
    for (const shape of SHAPED.filter((s) => s !== "holes")) {
      expect(() => packSideAnchors(shaped("fixed", shape, 0), [])).toThrow("rectangle container");
    }
  });

  it("supports no fixed size and no circle item in overlap-min, so the true outline adds no test", () => {
    const { supports } = strategy("overlap-min");
    expect(supports.containerSize).toEqual(["freeHeight", "freeWidth"]);
    expect(supports.itemShape).not.toContain("circle");
  });

  it("keeps each box of overlap-min in the true outline", () => {
    for (const size of ["freeHeight", "freeWidth"]) {
      for (const shape of SHAPED) {
        for (const obstacles of ["none", "scattered"]) {
          const input = shaped(size, shape, 1, obstacles);
          expect([size, shape, obstacles, ...outside(input, packWith("overlap-min", input, { iterations: 300 }, 0))]).toEqual([size, shape, obstacles, 0, 0]);
        }
      }
    }
  });

  it("has no generator with a locked item in a shaped container", () => {
    for (const g of generators) {
      const shapes = (g.values as { containerShape?: readonly string[] }).containerShape ?? ["rect"];
      for (const containerShape of shapes.filter((s) => s !== "rect")) {
        expect([g.name, containerShape, g.generate(0, { containerShape }).boxes.filter((b) => b.locked === true).length]).toEqual([g.name, containerShape, 0]);
      }
    }
  });
});
