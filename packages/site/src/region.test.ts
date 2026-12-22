import { boundsOf } from "@mark1russell7/layout-contract";
import { mulberry32, type Region } from "@mark1russell7/packing";
import { describe, expect, it } from "vitest";

/** The local copy that `boundsOf` of the contract replaced */
function oldBounds(r: Region): { x: number; y: number; w: number; h: number } {
  switch (r.kind) {
    case "rect":
      return { x: r.x, y: r.y, w: r.w, h: r.h };
    case "circle":
      return { x: r.cx - r.r, y: r.cy - r.r, w: 2 * r.r, h: 2 * r.r };
    case "ellipse":
      return { x: r.cx - r.rx, y: r.cy - r.ry, w: 2 * r.rx, h: 2 * r.ry };
    case "polygon": {
      const xs = r.points.map((p) => p[0]);
      const ys = r.points.map((p) => p[1]);
      const x = Math.min(...xs);
      const y = Math.min(...ys);
      return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
    }
  }
}

describe("the bounding box of a region", () => {
  it("is the box of the old copy, for 2,000 random regions of each kind", () => {
    const r = mulberry32(218);
    const n = (): number => (r() - 0.5) * 1000;
    const kinds: (() => Region)[] = [
      () => ({ kind: "rect", x: n(), y: n(), w: Math.abs(n()), h: Math.abs(n()) }),
      () => ({ kind: "circle", cx: n(), cy: n(), r: Math.abs(n()) }),
      () => ({ kind: "ellipse", cx: n(), cy: n(), rx: Math.abs(n()), ry: Math.abs(n()) }),
      () => ({ kind: "polygon", points: Array.from({ length: 3 + Math.floor(r() * 9) }, () => [n(), n()] as const), holes: [[[n(), n()], [n(), n()], [n(), n()]]] }),
    ];
    const different = kinds.flatMap((make) => Array.from({ length: 2000 }, make)).filter((region) => JSON.stringify(boundsOf(region)) !== JSON.stringify(oldBounds(region)));
    expect(different).toEqual([]);
  });
});
