// The cut of the free rectangles of `maxrects`, against its plain definition (roadmap item k64). Each test uses made-up lists.
import { describe, expect, it } from "vitest";
import { mulberry32 } from "@mark1russell7/packing";
import { cut } from "./maxrects.ts";

type Box = Parameters<typeof cut>[1];

const holds = (q: Box, p: Box): boolean => p.x0 >= q.x0 && p.y0 >= q.y0 && p.x1 <= q.x1 && p.y1 <= q.y1;

/** This function cuts a list as the doc of `cut` tells it, with no list for a side and with each pair of parts. */
function plainCut(free: readonly Box[], b: Box, minW: number, minH: number): { free: Box[]; hits: number } {
  const hit = (f: Box): boolean => !(b.x0 >= f.x1 || b.x1 <= f.x0 || b.y0 >= f.y1 || b.y1 <= f.y0);
  const kept = free.filter((f) => !hit(f));
  const parts = free.filter(hit).flatMap((f) => [
    ...(b.x0 > f.x0 ? [{ ...f, x1: b.x0 }] : []),
    ...(b.x1 < f.x1 ? [{ ...f, x0: b.x1 }] : []),
    ...(b.y0 > f.y0 ? [{ ...f, y1: b.y0 }] : []),
    ...(b.y1 < f.y1 ? [{ ...f, y0: b.y1 }] : []),
  ]).filter((p) => p.x1 - p.x0 >= minW && p.y1 - p.y0 >= minH);
  const stay = parts.filter((p, i) => !kept.some((q) => holds(q, p)) && !parts.some((q, j) => i !== j && holds(q, p) && (!holds(p, q) || j < i)));
  return { free: [...kept, ...stay], hits: free.length - kept.length };
}

describe("cut", () => {
  it("gives the same list in the same order as its plain definition, over chains of cuts", () => {
    let longest = 0;
    for (let seed = 0; seed < 400; seed++) {
      const r = mulberry32(seed);
      const side = seed % 3 === 0 ? 12 : 60;
      // A third of the chains has real coordinates, and the small side gives many shared edges.
      const draw = seed % 3 === 1 ? (n: number): number => r() * n : (n: number): number => Math.floor(r() * n);
      const [minW, minH] = [draw(4), draw(4)];
      let free: Box[] = [{ x0: 0, y0: 0, x1: side, y1: side }];
      // Some lists are not maximal, as in the waste map of the skyline.
      if (seed % 4 === 0) for (let k = 0; k < 6; k++) free.push({ x0: draw(side / 2), y0: draw(side / 2), x1: side / 2 + draw(side / 2), y1: side / 2 + draw(side / 2) });
      for (let step = 0; step < 25; step++) {
        const [x0, y0] = [draw(side), draw(side)];
        const b = { x0, y0, x1: x0 + 1 + draw(side / 5), y1: y0 + 1 + draw(side / 5) };
        const wanted = plainCut(free, b, minW, minH);
        const found = cut(free, b, minW, minH);
        expect(found, `seed ${seed}, step ${step}`).toEqual(wanted);
        free = found.free;
        longest = Math.max(longest, free.length);
      }
    }
    expect(longest).toBeGreaterThan(30);
  });

  it("changes the list that it gets, and gives it back when the box hits nothing", () => {
    const free = [{ x0: 0, y0: 0, x1: 10, y1: 10 }];
    expect(cut(free, { x0: 10, y0: 0, x1: 12, y1: 10 }, 1, 1)).toEqual({ free: [{ x0: 0, y0: 0, x1: 10, y1: 10 }], hits: 0 });
    expect(cut(free, { x0: 0, y0: 0, x1: 10, y1: 4 }, 1, 1).free).toBe(free);
    expect(free).toEqual([{ x0: 0, y0: 4, x1: 10, y1: 10 }]);
  });
});
