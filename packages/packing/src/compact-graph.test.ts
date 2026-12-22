// The compaction by a constraint graph. Each test uses made-up inputs.
import { describe, expect, it } from "vitest";
import { compactLeft, compactUp } from "./compact.ts";
import { compactExact, compactLinked, EXACT_COMPACT_MAX_BOXES } from "./compact-graph.ts";
import { checkHard, mulberry32, packWith, type Item, type PackInput, type PackOutput } from "./index.ts";

const ZERO = { "no-overlap": 0, "in-container": 0, "locked-kept": 0, complete: 0 };

/** This function gives a made-up strip of width 100, and a layout with free space between its rows. */
function loose(seed: number, count: number): { input: PackInput; output: PackOutput } {
  const random = mulberry32(seed);
  const items = Array.from({ length: count }, (_, i): Item => ({ id: `i${i}`, w: 10 + Math.floor(random() * 40), h: 10 + Math.floor(random() * 40) }));
  const input: PackInput = { container: { fixed: "width", w: 100 }, items };
  const base = packWith("shelf", input, {}, 1);
  const placements = base.placements.map((p) => ({ ...p, y: p.y * 1.5 }));
  return { input, output: { ...base, placements, size: { ...base.size, h: base.size.h * 1.5 } } };
}

const plainOf = (input: PackInput, output: PackOutput): PackOutput => compactUp(input, compactLeft(input, output));

/** This function gives the distance of the centers of two items on each axis. */
function apart(input: PackInput, output: PackOutput, a: string, b: string): readonly [number, number] {
  const at = (id: string): [number, number] => {
    const p = output.placements.find((q) => q.id === id)!;
    const item = input.items.find((q) => q.id === id)!;
    return [p.x + item.w / 2, p.y + item.h / 2];
  };
  const [p, q] = [at(a), at(b)];
  return [Math.abs(p[0] - q[0]), Math.abs(p[1] - q[1])];
}

describe("compactLinked", () => {
  it("gives the plain compaction for an input with no links", () => {
    for (let seed = 1; seed <= 10; seed++) {
      const { input, output } = loose(seed, 12);
      expect([seed, compactLinked(input, output).output.placements]).toEqual([seed, plainOf(input, output).placements]);
    }
  });

  it("does not move a linked pair farther apart on an axis", () => {
    let farther = 0;
    for (let seed = 1; seed <= 10; seed++) {
      const { input, output } = loose(seed, 12);
      const linked: PackInput = { ...input, links: input.items.slice(6).map((_, i) => ({ a: i, b: i + 6 })) };
      const { output: held, measures } = compactLinked(linked, output);
      expect(checkHard(linked, held)).toEqual(ZERO);
      expect(measures["compact.links"]).toBe(6);
      expect(held.size.h).toBeLessThanOrEqual(output.size.h);
      for (let i = 0; i < 6; i++) {
        const start = apart(input, output, `i${i}`, `i${i + 6}`);
        const end = apart(input, held, `i${i}`, `i${i + 6}`);
        const free = apart(input, plainOf(input, output), `i${i}`, `i${i + 6}`);
        for (const axis of [0, 1] as const) {
          expect(end[axis]).toBeLessThanOrEqual(start[axis] + 1e-6);
          if (free[axis] > start[axis] + 1e-6) farther++;
        }
      }
    }
    // The plain compaction breaks the rule on these inputs, so the test sees the constraints
    expect(farther).toBeGreaterThan(0);
  });

  it("holds a box at a locked partner", () => {
    const input: PackInput = { container: { fixed: "width", w: 100 }, items: [{ id: "a", w: 10, h: 10 }, { id: "b", w: 10, h: 10, locked: true, x: 80, y: 60 }], links: [{ a: 0, b: 1 }] };
    const output = { placements: [{ id: "a", x: 60, y: 60 }, { id: "b", x: 80, y: 60 }], size: { w: 100, h: 70 } } as unknown as PackOutput;
    const base = { ...packWith("maxrects", input, {}, 1), ...output };
    expect(compactLinked(input, base).output.placements).toMatchObject([{ x: 60, y: 60 }, { x: 80, y: 60 }]);
    expect(plainOf(input, base).placements).toMatchObject([{ x: 0, y: 0 }, { x: 80, y: 60 }]);
  });
});

describe("compactExact", () => {
  it("is never longer than the plain compaction, and it is shorter on a part of the inputs", () => {
    let shorter = 0;
    for (let seed = 1; seed <= 20; seed++) {
      const { input, output } = loose(seed, 8);
      const plain = plainOf(input, output);
      const { output: best, measures } = compactExact(input, output, plain);
      expect([seed, checkHard(input, best)]).toEqual([seed, ZERO]);
      expect([seed, measures["compact.optimal"]]).toEqual([seed, 1]);
      expect(best.size.h).toBeLessThanOrEqual(plain.size.h + 1e-9);
      if (best.size.h < plain.size.h - 1e-6) shorter++;
    }
    expect(shorter).toBeGreaterThan(0);
  });

  it("finds a change of the axis that the plain compaction cannot find", () => {
    // The box b is below a and to the right of it. The plain pass moves b left first, thus b stays below a.
    const input: PackInput = { container: { fixed: "width", w: 20 }, items: [{ id: "a", w: 10, h: 10 }, { id: "b", w: 10, h: 10 }] };
    const base = { ...packWith("maxrects", input, {}, 1), placements: [{ id: "a", x: 0, y: 0 }, { id: "b", x: 5, y: 10 }], size: { w: 20, h: 20 } } as PackOutput;
    expect(plainOf(input, base).size.h).toBe(20);
    expect(compactExact(input, base, plainOf(input, base)).output).toMatchObject({ placements: [{ x: 0, y: 0 }, { x: 10, y: 0 }], size: { w: 20, h: 10 } });
  });

  it("goes around an obstacle and a locked item", () => {
    const input = {
      container: { fixed: "width", w: 60 },
      items: [{ id: "a", w: 20, h: 20 }, { id: "b", w: 30, h: 10 }, { id: "c", w: 20, h: 10, locked: true, x: 40, y: 0 }],
      obstacles: [{ id: "o", region: { kind: "rect", x: 0, y: 0, w: 10, h: 10 } }],
    } as PackInput;
    const base = { ...packWith("maxrects", input, {}, 1), placements: [{ id: "a", x: 10, y: 30 }, { id: "b", x: 0, y: 60 }, { id: "c", x: 40, y: 0 }], size: { w: 60, h: 70 } } as PackOutput;
    const { output } = compactExact(input, base, plainOf(input, base));
    expect(checkHard(input, output)).toEqual(ZERO);
    expect(output.size.h).toBeLessThanOrEqual(plainOf(input, base).size.h);
  });

  it("gives the plain compaction above its limit of boxes", () => {
    const { input, output } = loose(1, EXACT_COMPACT_MAX_BOXES + 1);
    const plain = plainOf(input, output);
    expect(compactExact(input, output, plain)).toEqual({ output: plain, measures: { "compact.nodes": 0, "compact.optimal": 0 } });
  });

  it("refuses a container that is not a rectangle, pair gaps and an item with a parent", () => {
    const { input, output } = loose(1, 4);
    const bad = [
      { ...input, container: { fixed: "size", w: 100, h: 100, shape: { kind: "circle", cx: 50, cy: 50, r: 50 } } },
      { ...input, pairGaps: [{ a: "i0", b: "i1", gap: 4 }] },
      { ...input, items: input.items.map((item, i) => (i === 1 ? { ...item, parent: "i0" } : item)) },
    ] as unknown as PackInput[];
    for (const wrong of bad) {
      expect(() => compactLinked(wrong, output)).toThrow(RangeError);
      expect(() => compactExact(wrong, output, output)).toThrow(RangeError);
    }
  });
});
