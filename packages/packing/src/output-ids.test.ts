import { describe, expect, it } from "vitest";
import { boundsOf } from "@mark1russell7/layout-contract";
import { allStrategies, checkHard, frameOfOutput, fromRects, generators, packWith, Rect, supportsCell, cellOf, toPackInput, toRects, UnsupportedCell, type PackInput, type PackOutput, type Placement } from "@mark1russell7/packing";
import { outputIds } from "./output-ids.ts";

const input: PackInput = { container: { w: 100, h: 100, fixed: "size" }, items: [{ id: "0", w: 40, h: 40 }, { id: "1", w: 40, h: 40 }] };
const out = (placements: readonly Placement[], overflow: readonly string[] = []): PackOutput => ({ placements, overflow, size: { w: 100, h: 100 }, moved: [] });
const good = [{ id: "0", x: 0, y: 0 }, { id: "1", x: 40, y: 0 }];

describe("the rule of the ids of an output", () => {
  it("has no break for an item that is one time in one list", () => {
    expect(outputIds(["0", "1"], out(good)).breaks).toEqual([]);
    expect(outputIds(["0", "1"], out(good.slice(0, 1), ["1"])).breaks).toEqual([]);
  });

  it("counts each kind of bad id one time in `complete`", () => {
    const cases: [string, PackOutput, string[]][] = [
      ["two placements", out([...good, { id: "0", x: 40, y: 0 }]), ["0"]],
      ["three placements", out([...good, { id: "0", x: 40, y: 0 }, { id: "0", x: 0, y: 50 }]), ["0"]],
      ["a placement of an unknown id", out([...good, { id: "x", x: 0, y: 50 }]), ["x"]],
      ["placed and in the overflow", out(good, ["1"]), ["1"]],
      ["an unknown id in the overflow", out(good, ["x"]), ["x"]],
      ["two times in the overflow", out(good.slice(0, 1), ["1", "1"]), ["1"]],
    ];
    for (const [name, output, breaks] of cases) {
      expect(outputIds(["0", "1"], output).breaks, name).toEqual(breaks);
      expect(checkHard(input, output), name).toEqual({ "no-overlap": 0, "in-container": 0, "locked-kept": 0, complete: 1 });
    }
  });

  it("gives each reader the same box for an id with two placements", () => {
    const output = out([...good, { id: "0", x: 40, y: 0 }]);
    const rects = [new Rect<number>(), new Rect<number>()];
    for (const r of rects) r.size.set(40, 40);
    const outer = new Rect<number>();
    outer.size.set(100, 100);
    outer.fixedSize = true;
    expect(fromRects(rects, outer).items.map((i) => i.id)).toEqual(["0", "1"]);
    toRects(output, rects, outer);
    expect(rects.map((r) => [r.position.x, r.position.y])).toEqual([[0, 0], [40, 0]]);
    expect(frameOfOutput(input, output).boxes.map((b) => [b.id, b.x])).toEqual([["0", 0], ["1", 40]]);
  });

  it("holds for the output of each strategy that supports a generated input", () => {
    let runs = 0;
    for (const g of generators) {
      const packed = toPackInput(g.generate(1, {}));
      if (packed.items.length > 60 || (packed.obstacles ?? []).some((o) => boundsOf(o.region).w === 0)) continue;
      const cell = cellOf(packed);
      for (const s of allStrategies) {
        if (s.kind === "composite" || !supportsCell(s.supports, cell)) continue;
        let output: PackOutput;
        try {
          output = packWith(s.id, packed);
        } catch (error) {
          // Some standalone strategies refuse an input for a reason that their supports do not hold
          if (error instanceof UnsupportedCell) continue;
          throw error;
        }
        expect(outputIds(packed.items.map((i) => i.id), output).breaks, `${s.id} on ${g.name}`).toEqual([]);
        runs++;
      }
    }
    expect(runs).toBeGreaterThan(20);
  }, 60_000);
});
