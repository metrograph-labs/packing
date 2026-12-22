import { describe, expect, it } from "vitest";
import { assertInputNumbers } from "./input-numbers.ts";
import { allStrategies, pack, packDefault, packFrames, packFree, packWith, Rect, strategy, createContext, UnsupportedCell, type PackInput } from "./index.ts";

// An input with a number that no packer can use. Each entry point throws, and the error names the field.

const box = { id: "a", w: 10, h: 10 };
const container: PackInput["container"] = { w: 100, h: 100, fixed: "size" };
const good: PackInput = { container, items: [box, { id: "b", w: 5, h: 5 }] };

const BAD: readonly (readonly [field: string, input: PackInput])[] = [
  ["container.w", { ...good, container: { ...container, w: Number.NaN } }],
  ["container.w", { ...good, container: { ...container, w: Infinity } }],
  ["container.h", { ...good, container: { ...container, h: -1 } }],
  ["container.h", { ...good, container: { ...container, h: Infinity } }],
  ["container.inset", { ...good, container: { ...container, inset: Number.NaN } }],
  ["container.aspect", { ...good, container: { fixed: "none", aspect: 0 } }],
  ["container.aspectWeight", { ...good, container: { fixed: "none", aspectWeight: Number.NaN } }],
  ["container.shape", { ...good, container: { fixed: "size", shape: { kind: "polygon", points: [[0, 0], [100, Number.NaN], [0, 100]] } } }],
  ["container.shape", { ...good, container: { fixed: "size", shape: { kind: "circle", cx: 0, cy: 0, r: -1 } } }],
  ["gap", { ...good, gap: Number.NaN }],
  ['w of the item "a"', { ...good, items: [{ ...box, w: Number.NaN }] }],
  ['w of the item "a"', { ...good, items: [{ ...box, w: Infinity }] }],
  ['h of the item "a"', { ...good, items: [{ ...box, h: -1 }] }],
  ['x of the item "a"', { ...good, items: [{ ...box, x: Number.NaN, y: 0, locked: true }] }],
  ['y of the item "a"', { ...good, items: [{ ...box, x: 0, y: Infinity, locked: true }] }],
  ['rank of the item "a"', { ...good, items: [{ ...box, rank: Number.NaN }] }],
  ['margin of the item "a"', { ...good, items: [{ ...box, margin: { top: 0, right: Number.NaN, bottom: 0, left: 0 } }] }],
  ['shape of the item "a"', { ...good, items: [{ ...box, shape: { kind: "ellipse", cx: 5, cy: 5, rx: Number.NaN, ry: 5 } }] }],
  ['region of the obstacle "o"', { ...good, obstacles: [{ id: "o", region: { kind: "rect", x: Number.NaN, y: 0, w: 1, h: 1 } }] }],
  ['move.cost of the obstacle "o"', { ...good, obstacles: [{ id: "o", region: { kind: "rect", x: 0, y: 0, w: 1, h: 1 }, move: { cost: Number.NaN } }] }],
  ['gap of the pair "a", "b"', { ...good, pairGaps: [{ a: "a", b: "b", gap: Number.NaN }] }],
  ["weight of the link 0, 1", { ...good, links: [{ a: 0, b: 1, weight: Number.NaN }] }],
];

/** The error of a call, or `undefined`. */
function errorOf(run: () => unknown): unknown {
  try {
    run();
  } catch (error) {
    return error;
  }
  return undefined;
}

describe("the numbers of an input", () => {
  it.each(BAD)("refuses a bad %s at each entry point", (field, input) => {
    for (const run of [() => packWith("rows", input), () => packDefault(input), () => packFrames("rows", input), () => strategy("rows").pack(input, {}, createContext(0))]) {
      const error = errorOf(run);
      expect(error).toBeInstanceOf(RangeError);
      expect(String(error)).toContain(field);
    }
  });

  it("refuses a NaN width in each strategy of the registry, and no bad number gives an output", () => {
    for (const { id } of allStrategies) {
      const options = id === "aspect-fit" || id === "compact" ? { strategy: "rows" } : {};
      for (const [field, input] of BAD) {
        for (const run of [() => packWith(id, input, options), () => strategy(id).pack(input, { ...(strategy(id).defaults as object), ...options }, createContext(0))]) {
          const error = errorOf(run);
          // A strategy that does not support the cell can say so first
          expect(error instanceof RangeError ? String(error).includes(field) : error instanceof UnsupportedCell, `${id} ${field}: ${String(error)}`).toBe(true);
        }
      }
    }
  });

  it("accepts a size of 0 as a number, and a number on a free side", () => {
    // The check of the numbers accepts the size 0. Each strategy then refuses the item, because it has no area.
    expect(() => assertInputNumbers({ container, items: [{ id: "a", w: 0, h: 10 }] })).not.toThrow();
    expect(() => packWith("rows", { container, items: [{ id: "a", w: 0, h: 10 }] })).toThrow(UnsupportedCell);
    expect(packWith("rows", { container: { w: 100, h: Infinity, fixed: "width" }, items: [box] }).placements).toHaveLength(1);
  });

  it("refuses a bad rectangle in `pack` and `packFree`", () => {
    const rect = (w: number, h: number): Rect<number> => {
      const r = new Rect<number>();
      r.size.set(w, h);
      return r;
    };
    for (const run of [pack, packFree]) {
      expect(() => run([rect(1, 1), rect(Number.NaN, 1)])).toThrow(/size of the rectangle 1/);
      expect(() => run([rect(1, -1)])).toThrow(RangeError);
      expect(() => run([rect(1, 1)], rect(Number.NaN, 1))).toThrow(/outer rectangle/);
      const locked = rect(1, 1);
      locked.locked = true;
      locked.position.set(Number.NaN, 0);
      expect(() => run([locked])).toThrow(/position of the locked rectangle 0/);
    }
  });
});
