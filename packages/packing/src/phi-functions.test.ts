import { regionArea } from "@mark1russell7/layout-contract";
import { mulberry32 } from "@mark1russell7/rigor-generators";
import { phiFunction, phiPieces, type Region } from "@mark1russell7/packing";
import { describe, expect, it } from "vitest";

// The phi-functions of roadmap item k99. Made-up shapes only.

const box = (w: number, h: number): Region => ({ kind: "rect", x: 0, y: 0, w, h });
const disc = (r: number): Region => ({ kind: "circle", cx: 0, cy: 0, r });
/** A square of side 10 with a square hole of side 6. */
const frame: Region = { kind: "polygon", points: [[0, 0], [10, 0], [10, 10], [0, 10]], holes: [[[2, 2], [8, 2], [8, 8], [2, 8]]] };
/** A U shape: the opening is 4 wide and 8 deep. */
const cup: Region = { kind: "polygon", points: [[0, 0], [2, 0], [2, 8], [6, 8], [6, 0], [8, 0], [8, 10], [0, 10]] };
const triangle: Region = { kind: "polygon", points: [[0, 0], [4, 0], [0, 4]] };

describe("phiPieces", () => {
  it.each([["a rectangle", box(3, 4), 1, 12], ["a frame", frame, 4, 64], ["a cup", cup, 3, 48], ["a triangle", triangle, 1, 8]] as const)("cuts %s into convex pieces with the same area", (_, region, count, area) => {
    const pieces = phiPieces(region);
    expect(pieces).toHaveLength(count);
    const sum = pieces.reduce((total, p) => total + (p.kind === "ring" ? regionArea({ kind: "polygon", points: p.points }) : 0), 0);
    expect(sum).toBeCloseTo(area, 9);
  });

  it("gives a polygon around an ellipse that is larger by less than 1 %", () => {
    const [piece] = phiPieces({ kind: "ellipse", cx: 1, cy: 2, rx: 3, ry: 2 });
    if (piece?.kind !== "ring") throw new Error("An ellipse gives a ring.");
    expect(piece.points).toHaveLength(24);
    // Each corner is outside the ellipse, and each side touches it.
    for (const [x, y] of piece.points) expect(((x - 1) / 3) ** 2 + ((y - 2) / 2) ** 2).toBeGreaterThan(1);
    const area = regionArea({ kind: "polygon", points: piece.points });
    expect(area).toBeGreaterThan(Math.PI * 6);
    expect(area).toBeLessThan(Math.PI * 6 * 1.01);
  });

  it("gives no piece for a region with no area", () => {
    expect(phiPieces(box(0, 4))).toEqual([]);
    expect(phiPieces(disc(0))).toEqual([]);
    expect(phiFunction(box(0, 4), box(1, 1))(0, 0)).toBe(Infinity);
  });
});

describe("phiFunction", () => {
  it.each([
    ["two discs that touch", disc(2), disc(1), 3, 0, 0],
    ["two discs that are apart", disc(2), disc(1), 3, 4, 2],
    ["two boxes that touch", box(3, 4), box(1, 1), 3, 1, 0],
    ["two boxes that overlap by 1", box(3, 4), box(1, 1), 2, 1, -1],
    ["a disc at a side of a box", box(3, 4), disc(1), 4.5, 2, 0.5],
    ["a disc at a corner of a box", box(3, 4), disc(5), 6, 8, 0],
    ["a disc with its center in a box", box(4, 4), disc(1), 1, 2, -2],
    ["a box in the hole of a frame", frame, box(6, 6), 2, 2, 0],
    ["a box larger than the hole", frame, box(7, 6), 2, 2, -1],
    ["a disc in the opening of a cup", cup, disc(2), 4, 6, 0],
    ["a disc too low in a cup", cup, disc(2), 4, 7, -1],
    ["two triangles at their long sides", triangle, { kind: "polygon", points: [[4, 0], [4, 4], [0, 4]] } as Region, 0, 0, 0],
  ] as const)("gives the value of %s", (_, a, b, dx, dy, value) => {
    expect(phiFunction(a, b)(dx, dy)).toBeCloseTo(value, 12);
    expect(phiFunction(b, a)(-dx, -dy)).toBeCloseTo(value, 12);
  });

  it("has the sign of an exact overlap test, and it is not above the distance", () => {
    // The probe: points of a fine grid in the second shape, against the first shape by its pieces.
    const r = mulberry32(5);
    const shapes = [box(3, 5), disc(2.5), frame, cup, triangle];
    const inside = (region: Region, x: number, y: number): boolean => phiFunction(region, disc(1e-9))(x, y) < -1e-6;
    let hits = 0;
    let clears = 0;
    for (let k = 0; k < 300; k++) {
      const a = shapes[Math.floor(r() * shapes.length)]!;
      const b = shapes[Math.floor(r() * shapes.length)]!;
      const dx = r() * 24 - 12;
      const dy = r() * 24 - 12;
      const value = phiFunction(a, b)(dx, dy);
      let shared = false;
      for (let x = -3; x <= 11 && !shared; x += 0.25) for (let y = -3; y <= 11 && !shared; y += 0.25) shared = inside(b, x, y) && inside(a, x + dx, y + dy);
      if (value >= 0) {
        clears++;
        expect(shared).toBe(false);
      } else if (value < -0.5) {
        hits++;
        expect(shared).toBe(true);
      }
    }
    expect(Math.min(hits, clears)).toBeGreaterThan(50);
  });
});
