// The packing of the parts of a graph of roadmap item k55. Each test uses made-up drawings.
import { describe, expect, it } from "vitest";
import { COMPONENTS_STAGE, componentsOf, mulberry32, packComponents, type DrawnBox, type DrawnGraph, type ItemLink, type PackOutput } from "@mark1russell7/packing";

/** This function gives a drawing with chains that go in steps, so the bounding box of a part has large bays. */
function drawn(seed: number, parts: number, gap = 4): DrawnGraph {
  const r = mulberry32(seed);
  const boxes: DrawnBox[] = [];
  const links: ItemLink[] = [];
  for (let p = 0; p < parts; p++) {
    const count = 1 + Math.floor(r() * r() * 12);
    const down = r() < 0.5 ? 1 : -1;
    let [x, y] = [r() * 1000, r() * 1000];
    for (let i = 0; i < count; i++) {
      if (i > 0) links.push(i % 2 === 0 ? { a: boxes.length - 1, b: boxes.length } : { a: boxes.length, b: boxes.length - 1 });
      boxes.push({ id: `p${p}b${i}`, x, y, w: 10 + r() * 20, h: 6 + r() * 10 });
      x += 20 + r() * 25;
      y += down * (12 + r() * 20);
    }
  }
  return { boxes, links, gap };
}

/** This function gives the boxes at their new places. */
const placed = (graph: DrawnGraph, output: PackOutput): DrawnBox[] => graph.boxes.map((b, i) => ({ ...b, ...output.placements[i]! }));

/** This function gives the least space between two boxes: the larger of the spaces along x and y. */
const space = (a: DrawnBox, b: DrawnBox): number => Math.max(b.x - a.x - a.w, a.x - b.x - b.w, b.y - a.y - a.h, a.y - b.y - b.h);

/** This function tells if two lines between centers cross. */
function cross(a: DrawnBox, b: DrawnBox, c: DrawnBox, d: DrawnBox): boolean {
  const mid = (p: DrawnBox): [number, number] => [p.x + p.w / 2, p.y + p.h / 2];
  const side = (p: DrawnBox, q: DrawnBox, s: DrawnBox): number => {
    const [[px, py], [qx, qy], [sx, sy]] = [mid(p), mid(q), mid(s)];
    return Math.sign((qx - px) * (sy - py) - (qy - py) * (sx - px));
  };
  return side(a, b, c) !== side(a, b, d) && side(c, d, a) !== side(c, d, b);
}

describe("componentsOf", () => {
  it("gives the parts in the order of their first nodes, and reads no direction", () => {
    expect(componentsOf(6, [{ a: 4, b: 0 }, { a: 2, b: 4 }, { a: 5, b: 1 }])).toEqual([[0, 2, 4], [1, 5], [3]]);
    expect(componentsOf(0, [])).toEqual([]);
    expect(() => componentsOf(2, [{ a: 0, b: 2 }])).toThrow(RangeError);
  });
});

describe.each(["polyomino", "boxes"] as const)("packComponents by %s", (by) => {
  it("moves each part as one drawing, and keeps the gap between two parts", () => {
    for (let seed = 0; seed < 40; seed++) {
      const graph = drawn(seed, 12);
      const output = packComponents(graph, { by });
      const after = placed(graph, output);
      const part = new Map(componentsOf(graph.boxes.length, graph.links).flatMap((ids, k) => ids.map((i) => [i, k] as const)));
      for (let i = 0; i < after.length; i++) {
        for (let j = i + 1; j < after.length; j++) {
          if (part.get(i) !== part.get(j)) expect(space(after[i]!, after[j]!), `seed ${seed}`).toBeGreaterThanOrEqual(4 - 1e-9);
          else {
            expect(after[j]!.x - after[i]!.x).toBeCloseTo(graph.boxes[j]!.x - graph.boxes[i]!.x, 9);
            expect(after[j]!.y - after[i]!.y).toBeCloseTo(graph.boxes[j]!.y - graph.boxes[i]!.y, 9);
          }
        }
      }
      for (const p of graph.links) for (const q of graph.links) if (part.get(p.a) !== part.get(q.a)) expect(cross(after[p.a]!, after[p.b]!, after[q.a]!, after[q.b]!), `seed ${seed}`).toBe(false);
      expect(Math.min(...after.map((b) => b.x))).toBe(0);
      expect(Math.max(...after.map((b) => b.x + b.w))).toBe(output.size.w);
    }
  });

  it("reads the aspect", () => {
    const graph = drawn(3, 40);
    const wide = packComponents({ ...graph, aspect: 4 }, { by }).size;
    const high = packComponents({ ...graph, aspect: 0.25 }, { by }).size;
    expect(wide.w / wide.h).toBeGreaterThan(2);
    expect(high.w / high.h).toBeLessThan(0.5);
  });

  it("gives the same layout two times, and accepts an empty drawing", () => {
    expect(packComponents(drawn(1, 9), { by })).toEqual(packComponents(drawn(1, 9), { by }));
    expect(packComponents({ boxes: [], links: [] }, { by }).size).toEqual({ w: 0, h: 0 });
  });
});

describe("the polyominoes", () => {
  it("fill the bays of the large parts, so the whole is smaller than with bounding boxes", () => {
    const long = ({ size }: PackOutput): number => Math.max(size.w, size.h);
    const ratios = Array.from({ length: 30 }, (_, seed) => {
      const graph = drawn(seed, 40);
      return long(packComponents(graph)) / long(packComponents(graph, { by: "boxes" }));
    });
    expect(ratios.reduce((a, b) => a + b, 0) / ratios.length).toBeLessThan(0.97);
  });

  it("put a small part in the bay of an L", () => {
    const graph: DrawnGraph = {
      boxes: [{ id: "a", x: 0, y: 0, w: 10, h: 100 }, { id: "b", x: 0, y: 90, w: 100, h: 10 }, { id: "c", x: 500, y: 0, w: 20, h: 20 }],
      links: [{ a: 0, b: 1 }],
    };
    expect(packComponents(graph).size).toEqual({ w: 100, h: 100 });
    expect(packComponents(graph, { by: "boxes" }).size).toEqual({ w: 120, h: 100 });
  });

  it("give their cells in the trace, near the target count", () => {
    const { trace } = packComponents(drawn(2, 20), { cells: 50 });
    expect(trace?.[0]?.id).toBe(COMPONENTS_STAGE);
    expect(trace?.[0]?.measures?.["part.count"]).toBe(20);
    expect(trace?.[0]?.measures?.["cell.count"]).toBeGreaterThan(200);
    expect(trace?.[0]?.measures?.["cell.count"]).toBeLessThanOrEqual(1400);
  });
});

describe("the bad inputs", () => {
  it("throw a RangeError", () => {
    const box = { id: "a", x: 0, y: 0, w: 1, h: 1 };
    expect(() => packComponents({ boxes: [box], links: [] }, { cells: 1 })).toThrow(RangeError);
    expect(() => packComponents({ boxes: [box], links: [], aspect: 0 })).toThrow(RangeError);
    expect(() => packComponents({ boxes: [{ ...box, w: 0 }], links: [] })).toThrow("the box a");
  });
});
