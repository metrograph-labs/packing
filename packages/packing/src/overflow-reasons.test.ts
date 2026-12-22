import { describe, expect, it } from "vitest";
import { allStrategies, checkHard, overflowReasons, pack, packDefault, packFrames, packWith, Rect, type Item, type PackInput, type PackLayoutOptions } from "./index.ts";
import { overflowBound } from "./overflow.ts";
import { mulberry32 } from "./strategy.ts";

/** This function gives an input with a fixed container of 40 by 30. */
const input = (items: readonly Item[], container: Partial<PackInput["container"]> = {}, more: Partial<PackInput> = {}): PackInput => ({
  container: { w: 40, h: 30, fixed: "size", ...container },
  items,
  ...more,
});

/** This function gives the reasons of an overflow of each item of an input. */
const reasons = (i: PackInput): Record<string, string> => Object.fromEntries(overflowReasons(i, { overflow: i.items.map((x) => x.id) }).map((r) => [r.id, r.reason]));

describe("overflowReasons", () => {
  it("tells an item that is too large from an item with no free place", () => {
    const i = input([{ id: "wide", w: 41, h: 5 }, { id: "a", w: 40, h: 20 }, { id: "b", w: 40, h: 20 }]);
    const out = packWith("rows", i);
    expect(out.overflow.toSorted()).toEqual(["b", "wide"]);
    expect(out.overflowReasons).toEqual(out.overflow.map((id) => ({ id, reason: id === "wide" ? "too-large" : "no-place" })));
    expect(packDefault(i).overflowReasons?.find((r) => r.id === "wide")).toEqual({ id: "wide", reason: "too-large" });
    expect(packFrames("rows", i).output.overflowReasons).toEqual(out.overflowReasons);
  });

  it("is not in an output with no overflow", () => {
    expect(packWith("rows", input([{ id: "a", w: 4, h: 4 }]))).not.toHaveProperty("overflowReasons");
  });

  it("reads the inset, the margin, the turn and the fixed sides", () => {
    expect(reasons(input([{ id: "a", w: 38, h: 5 }], { inset: 1 }))).toEqual({ a: "no-place" });
    expect(reasons(input([{ id: "a", w: 39, h: 5 }], { inset: 1 }))).toEqual({ a: "too-large" });
    expect(reasons(input([{ id: "a", w: 38, h: 5, margin: { left: 3, right: 0, top: 0, bottom: 0 } }]))).toEqual({ a: "too-large" });
    expect(reasons(input([{ id: "a", w: 5, h: 35 }, { id: "b", w: 5, h: 35, turnable: true }]))).toEqual({ a: "too-large", b: "no-place" });
    expect(reasons(input([{ id: "a", w: 5, h: 35 }, { id: "b", w: 41, h: 5 }], { fixed: "width" }))).toEqual({ a: "no-place", b: "too-large" });
  });

  it("reads the outline of a round container for a rectangle, and the smallest size of an item with a resize", () => {
    const round = { w: 40, h: 40, shape: { kind: "circle", cx: 20, cy: 20, r: 20 } } as const;
    expect(reasons(input([{ id: "a", w: 28, h: 28 }, { id: "b", w: 30, h: 30 }], round))).toEqual({ a: "no-place", b: "too-large" });
    const disc: Item = { id: "d", w: 38, h: 38, shape: { kind: "circle", cx: 19, cy: 19, r: 19 } };
    expect(reasons(input([disc], round))).toEqual({ d: "no-place" });
    expect(reasons(input([{ id: "a", w: 50, h: 5, resize: { minW: 30 } }]))).toEqual({ a: "no-place" });
  });

  it("gives no reason for an id that is not in the input", () => {
    expect(overflowReasons(input([]), { overflow: ["x"] })).toEqual([]);
  });

  it("gives one reason for each overflow item, in the same order, for each registered strategy that packs the input", () => {
    const random = mulberry32(7);
    const items = Array.from({ length: 30 }, (_, i) => ({ id: `i${i}`, w: 2 + Math.floor(random() * 44), h: 2 + Math.floor(random() * 14) }));
    const i = input(items);
    const wide = new Set(items.filter((x) => x.w > 40).map((x) => x.id));
    expect(wide.size).toBeGreaterThan(0);
    let packed = 0;
    for (const { id, supports } of allStrategies) {
      if (!supports.containerSize.includes("fixed") || !supports.containerShape.includes("rect")) continue;
      let out;
      try {
        out = packWith(id, i);
      } catch {
        continue;
      }
      if (out.overflow.length === 0) continue;
      packed += 1;
      expect(out.overflowReasons?.map((r) => r.id), id).toEqual(out.overflow);
      for (const r of out.overflowReasons!) expect(r.reason, `${id} ${r.id}`).toBe(wide.has(r.id) ? "too-large" : "no-place");
      expect(checkHard(i, out).complete, id).toBe(0);
    }
    expect(packed).toBeGreaterThan(5);
    expect(overflowBound(i).forced).toBeGreaterThanOrEqual(wide.size);
  });
});

/** This function gives a rectangle with a size. */
function rect(id: string, w: number, h: number): Rect<string> {
  const r = new Rect<string>();
  r.id = id;
  r.size.set(w, h);
  return r;
}

describe("the set tooLarge of pack", () => {
  const each: readonly PackLayoutOptions["strategy"][] = ["rows", "skyline", "shelf", "maxrects", "guillotine"];

  it("tells each rectangle that is wider than a fixed width", () => {
    for (const strategy of each) {
      const outer = rect("outer", 20, 0);
      outer.fixedWidth = true;
      const rects = [rect("a", 10, 5), rect("wide", 25, 5), rect("b", 20, 5)];
      const tooLarge = new Set<unknown>(["old"]);
      pack(rects, outer, { strategy: strategy!, tooLarge });
      expect([...tooLarge], strategy).toEqual([rects[1]]);
      expect(outer.size.x, strategy).toBe(20);
    }
  });

  it("does not tell a rectangle that fits after its turn", () => {
    const outer = rect("outer", 20, 0);
    outer.fixedWidth = true;
    const tall = rect("a", 25, 5);
    const tooLarge = new Set<unknown>();
    pack([tall], outer, { strategy: "maxrects", turnable: new Set([tall]), tooLarge });
    expect(tooLarge.size).toBe(0);
  });

  it("tells a rectangle that is too large for a fixed size from one with no free place", () => {
    const outer = rect("outer", 20, 10);
    outer.fixedSize = true;
    const rects = [rect("a", 20, 10), rect("b", 20, 10), rect("tall", 5, 11)];
    const tooLarge = new Set<unknown>();
    pack(rects, outer, { tooLarge });
    expect(Rect.unpacked(rects).map((r) => r.id).toSorted()).toEqual(["b", "tall"]);
    expect([...tooLarge]).toEqual([rects[2]]);
  });

  it("stays empty for a free size and does not tell a locked rectangle", () => {
    const tooLarge = new Set<unknown>(["old"]);
    pack([rect("a", 500, 5)], new Rect<string>(), { tooLarge });
    expect(tooLarge.size).toBe(0);
    const outer = rect("outer", 20, 0);
    outer.fixedWidth = true;
    const locked = rect("l", 30, 5);
    locked.locked = true;
    pack([locked, rect("a", 5, 5)], outer, { strategy: "skyline", tooLarge });
    expect(tooLarge.size).toBe(0);
  });
});
