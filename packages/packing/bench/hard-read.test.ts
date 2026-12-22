import { describe, expect, it } from "vitest";
import { checkHard, type PackInput, type PackOutput } from "../src/index.ts";
import { freeOverflow, NO_BREAKS, readHard } from "./hard-read.ts";

const items = [
  { id: "small", w: 4, h: 3 },
  { id: "wide", w: 20, h: 3 },
  { id: "turn", w: 20, h: 3, turnable: true },
];
const dropped = (input: PackInput): PackOutput => ({ placements: [], moved: [], overflow: input.items.map((i) => i.id), size: { w: 10, h: 0 } });

describe("the read of the overflow", () => {
  it("counts an item of the overflow that a free side has room for, and `checkHard` does not", () => {
    const input: PackInput = { container: { w: 10, fixed: "width" }, items };
    expect(freeOverflow(input, dropped(input))).toEqual(["small", "turn"]);
    expect(Object.values(checkHard(input, dropped(input)))).toEqual([0, 0, 0, 0]);
    expect(readHard(input, dropped(input))).toEqual({ ...NO_BREAKS, "free-overflow": 2 });
  });

  it("reads the fixed side with the inset and the margins", () => {
    const tall: PackInput = { container: { h: 10, fixed: "height", inset: 2 }, items: [{ id: "a", w: 50, h: 6 }, { id: "b", w: 1, h: 6, margin: 1 }] };
    expect(freeOverflow(tall, dropped(tall))).toEqual(["a"]);
  });

  it("counts each item of a free size, and no item of a fixed size", () => {
    const free: PackInput = { container: { fixed: "none" }, items };
    expect(freeOverflow(free, dropped(free))).toEqual(["small", "wide", "turn"]);
    const size: PackInput = { container: { w: 10, h: 10, fixed: "size" }, items };
    expect(freeOverflow(size, dropped(size))).toEqual([]);
  });
});
