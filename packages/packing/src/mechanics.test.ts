// The physical passes. Each test uses made-up inputs.
import { describe, expect, it } from "vitest";
import { FORCE_MAX_BOXES } from "./force.ts";
import { checkHard, MECHANICS, mulberry32, packWith, type Item, type PackInput, type PackOutput } from "./index.ts";
import { mechanicOutput } from "./mechanics.ts";

const ZERO = { "no-overlap": 0, "in-container": 0, "locked-kept": 0, complete: 0 };

/** This function gives made-up boxes in a container with free space. */
function room(seed: number, count: number, more: Partial<PackInput> = {}): PackInput {
  const random = mulberry32(seed);
  const items = Array.from({ length: count }, (_, i): Item => ({ id: `i${i}`, w: 10 + Math.floor(random() * 40), h: 10 + Math.floor(random() * 40) }));
  return { container: { fixed: "size", w: 300, h: 300 }, items, ...more } as PackInput;
}

/** This function gives the measures of the last trace stage. */
const last = (output: PackOutput): Readonly<Record<string, number>> => output.trace!.at(-1)!.measures!;

/** This function gives the distance of the centers of two items. */
function distance(input: PackInput, output: PackOutput, a: string, b: string): number {
  const at = (id: string): [number, number] => {
    const p = output.placements.find((q) => q.id === id)!;
    const item = input.items.find((q) => q.id === id)!;
    return [p.x + item.w / 2, p.y + item.h / 2];
  };
  const [p, q] = [at(a), at(b)];
  return Math.hypot(p[0] - q[0], p[1] - q[1]);
}

/** This function gives the least clearance of two placed items. */
function leastClearance(input: PackInput, output: PackOutput): number {
  const items = new Map(input.items.map((item) => [item.id, item]));
  let least = Infinity;
  for (const [i, p] of output.placements.entries()) {
    for (const q of output.placements.slice(i + 1)) {
      const [a, b] = [items.get(p.id)!, items.get(q.id)!];
      least = Math.min(least, Math.max(q.x - p.x - a.w, p.x - q.x - b.w, q.y - p.y - a.h, p.y - q.y - b.h));
    }
  }
  return least;
}

describe("mechanicOutput", () => {
  it("gives a layout with no hard rule break, the same placed set and the same size", () => {
    for (let seed = 1; seed <= 6; seed++) {
      const input = room(seed, 14, { gap: 2, obstacles: [{ id: "wall", region: { kind: "rect", x: 120, y: 200, w: 60, h: 40 } }] } as Partial<PackInput>);
      const base = packWith("maxrects", input, { rule: "bl" }, 1);
      for (const mechanic of MECHANICS) {
        const output = mechanicOutput(input, base, mechanic);
        expect([seed, mechanic, checkHard(input, output)]).toEqual([seed, mechanic, ZERO]);
        expect(output.placements.map((p) => p.id)).toEqual(base.placements.map((p) => p.id));
        expect(output.size).toEqual(base.size);
        expect(output.trace!.at(-1)!.id).toBe(mechanic);
        expect([seed, mechanic, last(output)["mechanic.fallback"]]).toEqual([seed, mechanic, 0]);
      }
    }
  });

  it("gives each mechanism its own layout, and the same layout in a second run", () => {
    const input = room(3, 12);
    const base = packWith("maxrects", input, { rule: "bl" }, 1);
    const seen = MECHANICS.map((mechanic) => JSON.stringify(mechanicOutput(input, base, mechanic).placements));
    expect(new Set([JSON.stringify(base.placements), ...seen]).size).toBe(MECHANICS.length + 1);
    expect(MECHANICS.map((mechanic) => JSON.stringify(mechanicOutput(input, base, mechanic).placements))).toEqual(seen);
  });

  it("gives vpsc and repulsion a clearance that the start does not have", () => {
    const input = room(5, 12, { container: { fixed: "size", w: 400, h: 400 } } as Partial<PackInput>);
    const base = packWith("maxrects", input, { rule: "bl" }, 1);
    expect(leastClearance(input, base)).toBeLessThan(1e-6);
    const output = mechanicOutput(input, base, "vpsc");
    expect(leastClearance(input, output)).toBeGreaterThanOrEqual(last(output)["mechanic.gap"]! - 1e-6);
    expect(last(output)["mechanic.gap"]).toBeGreaterThan(0);
    expect(leastClearance(input, mechanicOutput(input, base, "repulsion"))).toBeGreaterThan(0.5);
  });

  it("pulls a linked pair together with spring and stress", () => {
    const input = room(5, 12);
    const base = packWith("maxrects", input, { rule: "bl" }, 1);
    let far: [string, string, number] = ["", "", 0];
    for (const p of base.placements) for (const q of base.placements) if (distance(input, base, p.id, q.id) > far[2]) far = [p.id, q.id, distance(input, base, p.id, q.id)];
    const indexOf = (id: string): number => input.items.findIndex((item) => item.id === id);
    const linked = { ...input, links: [{ a: indexOf(far[0]), b: indexOf(far[1]), weight: 20 }] } as PackInput;
    for (const mechanic of ["spring", "stress"] as const) {
      const free = distance(input, mechanicOutput(input, base, mechanic), far[0], far[1]);
      expect([mechanic, distance(linked, mechanicOutput(linked, base, mechanic), far[0], far[1]) < free]).toEqual([mechanic, true]);
    }
  });

  it("does not move a locked item", () => {
    const input = room(2, 8);
    const locked = { ...input, items: input.items.map((item, i) => (i === 0 ? { ...item, locked: true, x: 130, y: 130 } : item)) } as PackInput;
    const base = packWith("maxrects", locked, { rule: "bl" }, 1);
    for (const mechanic of MECHANICS) expect(mechanicOutput(locked, base, mechanic).placements.find((p) => p.id === "i0")).toMatchObject({ x: 130, y: 130 });
  });

  it("gives the start back for an overlap and above the limit of boxes, with the cause in the trace", () => {
    const input = room(1, 4);
    const base = packWith("maxrects", input, { rule: "bl" }, 1);
    const heap = { ...base, placements: base.placements.map((p) => ({ ...p, x: 0, y: 0 })) };
    const many = room(1, FORCE_MAX_BOXES + 1);
    const line = { ...base, placements: many.items.map((item, i) => ({ id: item.id, x: i * 60, y: 0 })) } as PackOutput;
    for (const mechanic of MECHANICS) {
      const same = mechanicOutput(input, heap, mechanic);
      expect(same.placements).toBe(heap.placements);
      expect(last(same)).toMatchObject({ "mechanic.fallback": 1, "mechanic.capped": 0 });
      const capped = mechanicOutput(many, line, mechanic);
      expect(capped.placements).toBe(line.placements);
      expect(last(capped)).toMatchObject({ "mechanic.fallback": 1, "mechanic.capped": 1 });
    }
  });

  it("takes an empty layout", () => {
    const input = room(1, 0);
    const base = packWith("maxrects", input, {}, 1);
    for (const mechanic of MECHANICS) expect(mechanicOutput(input, base, mechanic).placements).toEqual([]);
  });
});
