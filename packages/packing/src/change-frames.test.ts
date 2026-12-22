// The frames of a change of roadmap item k29. Each test uses made-up layouts.
import { frameMove } from "@mark1russell7/layout-contract";
import { describe, expect, it } from "vitest";
import { changeFrames, frameOfOutput, type PackInput, type PackOutput } from "@mark1russell7/packing";

const inputOf = (ids: readonly string[]): PackInput => ({ container: { fixed: "width", w: 9 }, items: ids.map((id) => ({ id, w: 3, h: 1 })) });
const outputOf = (places: Readonly<Record<string, readonly [number, number]>>): PackOutput => ({ placements: Object.entries(places).map(([id, [x, y]]) => ({ id, x, y })), overflow: [], size: { w: 9, h: 1 }, moved: [] });

const before = inputOf(["a", "b", "c"]);
const old = outputOf({ a: [0, 0], b: [3, 0], c: [6, 0] });
const after = inputOf(["b", "c", "d"]);
const next = outputOf({ b: [0, 0], c: [3, 0], d: [6, 0] });

describe("changeFrames", () => {
  it("removes, then moves, then adds, from the old layout to the new layout", () => {
    const frames = changeFrames(before, old, after, next, { frames: 4 });
    expect(frames).toHaveLength(13);
    expect(frames[0]).toEqual(frameOfOutput(before, old));
    expect(frames.at(-1)).toEqual(frameOfOutput(after, next));
    const moves = frames.slice(1).map((f, i) => frameMove(frames[i]!, f) > 0);
    expect(moves).toEqual([...Array<boolean>(4).fill(false), ...Array<boolean>(4).fill(true), ...Array<boolean>(4).fill(false)]);
    expect(frames.map((f) => f.boxes.map((b) => b.id).toSorted().join(""))).toEqual(["abc", "abc", "abc", "abc", "bc", "bc", "bc", "bc", "bc", "bcd", "bcd", "bcd", "bcd"]);
  });

  it("starts and stops slowly by default, and has a constant speed with slow false", () => {
    const xs = (slow: boolean): number[] => changeFrames(before, old, before, outputOf({ a: [8, 0], b: [3, 0], c: [6, 0] }), { frames: 4, slow }).map((f) => f.boxes.find((b) => b.id === "a")!.x);
    expect(xs(false)).toEqual([0, 2, 4, 6, 8]);
    expect(xs(true)).toEqual([0, 1.25, 4, 6.75, 8]);
  });

  it("gives one frame for two equal layouts, and only the stages with work", () => {
    expect(changeFrames(before, old, before, old)).toHaveLength(1);
    expect(changeFrames(before, old, inputOf(["a", "b"]), outputOf({ a: [0, 0], b: [3, 0] }))).toHaveLength(13);
    expect(() => changeFrames(before, old, after, next, { frames: 0 })).toThrow(RangeError);
  });
});
