import { describe, expect, it } from "vitest";
import { checkHard, type PackInput, type PackOutput, type Region } from "@mark1russell7/packing";

const out = (placements: PackOutput["placements"], overflow: readonly string[] = [], moved: PackOutput["moved"] = []): PackOutput => ({
  placements,
  overflow,
  size: { w: 100, h: 100 },
  moved,
  trace: [],
});

describe("checkHard", () => {
  const input: PackInput = {
    container: { w: 100, h: 100, fixed: "size" },
    items: [
      { id: "a", w: 10, h: 10, margin: 2 },
      { id: "b", w: 10, h: 10 },
      { id: "pin", w: 10, h: 10, locked: true, x: 50, y: 50 },
      { id: "c", w: 10, h: 10 },
    ],
    obstacles: [{ id: "o", region: { kind: "rect", x: 80, y: 0, w: 20, h: 20 } }],
  };

  it("gives 0 for each rule of a good output, and has no tolerance in its result", () => {
    const result = checkHard(input, out([{ id: "a", x: 2, y: 2 }, { id: "b", x: 14, y: 0 }, { id: "pin", x: 50, y: 50 }], ["c"]));
    expect(result).toEqual({ "no-overlap": 0, "in-container": 0, "locked-kept": 0, complete: 0 });
  });

  it("counts an overlap through a margin, an item in an obstacle, and keeps a common edge", () => {
    const result = checkHard(input, out([{ id: "a", x: 2, y: 2 }, { id: "b", x: 13, y: 0 }, { id: "pin", x: 50, y: 50 }, { id: "c", x: 75, y: 5 }]));
    expect(result["no-overlap"]).toBe(2);
  });

  it("allows an overlap up to the tolerance", () => {
    const placements = [{ id: "a", x: 2, y: 2 }, { id: "b", x: 13.9995, y: 0 }, { id: "pin", x: 50, y: 50 }];
    expect(checkHard(input, out(placements, ["c"]))["no-overlap"]).toBe(0);
    expect(checkHard(input, out(placements, ["c"]), { overlap: 0 })["no-overlap"]).toBe(1);
  });

  it("counts an item out of a fixed container, with its margin", () => {
    const result = checkHard(input, out([{ id: "a", x: 1, y: 2 }, { id: "b", x: 95, y: 0 }, { id: "pin", x: 50, y: 50 }], ["c"]));
    expect(result["in-container"]).toBe(2);
    const free: PackInput = { ...input, container: { w: 100, fixed: "width" } };
    const tall = { ...out([{ id: "a", x: 2, y: 200 }, { id: "b", x: 20, y: 0 }, { id: "pin", x: 50, y: 50 }], ["c"]), size: { w: 100, h: 212 } };
    expect(checkHard(free, tall)["in-container"]).toBe(0);
  });

  it("makes each fixed side of the container smaller by the inset", () => {
    const inset: PackInput = { container: { w: 100, h: 100, fixed: "size", inset: 5 }, items: [{ id: "a", w: 10, h: 10, margin: 2 }] };
    // The item is in the container, but its margin is in the inset.
    expect(checkHard(inset, out([{ id: "a", x: 6, y: 50 }]))["in-container"]).toBe(1);
    expect(checkHard(inset, out([{ id: "a", x: 50, y: 84 }]))["in-container"]).toBe(1);
    // The margin is exactly at the edge of the inset, or in it by no more than the tolerance.
    expect(checkHard(inset, out([{ id: "a", x: 7, y: 7 }]))["in-container"]).toBe(0);
    expect(checkHard(inset, out([{ id: "a", x: 83, y: 83 }]))["in-container"]).toBe(0);
    expect(checkHard(inset, out([{ id: "a", x: 6.9995, y: 83.0005 }]))["in-container"]).toBe(0);
    expect(checkHard(inset, out([{ id: "a", x: 6.9995, y: 50 }]), { overlap: 0 })["in-container"]).toBe(1);
    // The inset counts on a free side too.
    const free: PackInput = { ...inset, container: { w: 100, fixed: "width", inset: 5 } };
    expect(checkHard(free, out([{ id: "a", x: 50, y: 7 }]))["in-container"]).toBe(0);
    expect(checkHard(free, out([{ id: "a", x: 50, y: 0 }]))["in-container"]).toBe(1);
    expect(checkHard(free, out([{ id: "a", x: 0, y: 50 }]))["in-container"]).toBe(1);
  });

  it("reads the inset in a shaped container from the origin of its bounding box", () => {
    const shaped: PackInput = {
      container: { fixed: "size", shape: { kind: "rect", x: 20, y: 10, w: 50, h: 50 }, inset: 4 },
      items: [{ id: "a", w: 10, h: 10 }],
    };
    const inShape = (x: number, y: number): PackOutput => ({ ...out([{ id: "a", x, y }]), size: { w: 50, h: 50 } });
    expect(checkHard(shaped, inShape(24, 14))["in-container"]).toBe(0);
    expect(checkHard(shaped, inShape(56, 46))["in-container"]).toBe(0);
    expect(checkHard(shaped, inShape(23, 14))["in-container"]).toBe(1);
    expect(checkHard(shaped, inShape(56, 47))["in-container"]).toBe(1);
  });

  it("reads a shaped item as the bounding box of its shape, at the position of the item", () => {
    const shaped: PackInput = {
      container: { w: 100, h: 100, fixed: "size" },
      items: [
        { id: "c", w: 20, h: 20, shape: { kind: "circle", cx: 5, cy: 5, r: 5 } },
        { id: "e", w: 20, h: 20, shape: { kind: "ellipse", cx: 10, cy: 10, rx: 10, ry: 4 }, margin: 1 },
        { id: "p", w: 20, h: 20, shape: { kind: "polygon", points: [[5, 0], [15, 10], [5, 20]] } },
        { id: "b", w: 10, h: 10 },
      ],
    };
    const ZERO = { "no-overlap": 0, "in-container": 0, "locked-kept": 0, complete: 0 };
    // As w by h, the shaped items break a rule 3 times. As bounding boxes, they break no rule.
    const apart = [{ id: "c", x: 0, y: 0 }, { id: "b", x: 12, y: 12 }, { id: "e", x: 30, y: -5 }, { id: "p", x: 85, y: 50 }];
    expect(checkHard(shaped, out(apart))).toEqual(ZERO);
    // The circle at 0, 0 is 10 by 10. The item b at 9, 9 overlaps it by 1 on each axis.
    expect(checkHard(shaped, out([{ id: "c", x: 0, y: 0 }, { id: "b", x: 9, y: 9 }, { id: "e", x: 30, y: 30 }, { id: "p", x: 60, y: 60 }]))["no-overlap"]).toBe(1);
    // The ellipse with its margin goes from y + 5 to y + 15. At y = -6, it goes 1 above the container.
    expect(checkHard(shaped, out([{ id: "c", x: 0, y: 0 }, { id: "b", x: 12, y: 12 }, { id: "e", x: 30, y: -6 }, { id: "p", x: 60, y: 60 }]))["in-container"]).toBe(1);
    // The polygon goes from x + 5 to x + 15. At x = 86, it goes 1 out of the right side.
    expect(checkHard(shaped, out([{ id: "c", x: 0, y: 0 }, { id: "b", x: 12, y: 12 }, { id: "e", x: 30, y: 30 }, { id: "p", x: 86, y: 50 }]))["in-container"]).toBe(1);
  });

  it("turns the shape of a turned item before it reads the bounding box", () => {
    const turnable: PackInput = {
      container: { w: 100, h: 100, fixed: "size" },
      items: [
        { id: "e", w: 40, h: 10, turnable: true, shape: { kind: "ellipse", cx: 20, cy: 5, rx: 20, ry: 2 } },
        { id: "b", w: 10, h: 10 },
      ],
    };
    // Turned, the ellipse is 4 wide and 40 high, from x + 3 to x + 7.
    expect(checkHard(turnable, out([{ id: "e", x: 0, y: 0, turn: 90 }, { id: "b", x: 7, y: 0 }]))["no-overlap"]).toBe(0);
    expect(checkHard(turnable, out([{ id: "e", x: 0, y: 0, turn: 90 }, { id: "b", x: 6, y: 0 }]))["no-overlap"]).toBe(1);
    // Not turned, the ellipse is 40 wide and 4 high, from y + 3 to y + 7.
    expect(checkHard(turnable, out([{ id: "e", x: 0, y: 0 }, { id: "b", x: 0, y: 7 }]))["no-overlap"]).toBe(0);
    expect(checkHard(turnable, out([{ id: "e", x: 0, y: 0 }, { id: "b", x: 0, y: 6 }]))["no-overlap"]).toBe(1);
  });

  it("counts a locked item that moved or has no position, and an item with no position that is not in the overflow", () => {
    expect(checkHard(input, out([{ id: "a", x: 2, y: 2 }, { id: "pin", x: 51, y: 50 }]))).toMatchObject({ "locked-kept": 1, complete: 2 });
    expect(checkHard(input, out([{ id: "a", x: 2, y: 2 }], ["b", "c", "pin"]))).toMatchObject({ "locked-kept": 1, complete: 0 });
  });

  it("counts a locked item with no placement only in locked-kept, also when it is not in the overflow", () => {
    const result = checkHard(input, out([{ id: "a", x: 2, y: 2 }, { id: "b", x: 14, y: 0 }], ["c"]));
    expect(result).toEqual({ "no-overlap": 0, "in-container": 0, "locked-kept": 1, complete: 0 });
    // A locked item with no x or no y is a bad input. The rules skip it, also with no placement.
    const noPosition: PackInput = { ...input, items: input.items.map((i) => (i.id === "pin" ? { id: "pin", w: 10, h: 10, locked: true } : i)) };
    const missing = checkHard(noPosition, out([{ id: "a", x: 2, y: 2 }, { id: "b", x: 14, y: 0 }], ["c"]));
    expect(missing).toEqual({ "no-overlap": 0, "in-container": 0, "locked-kept": 0, complete: 0 });
    // With a placement on the item b, the item gives no overlap.
    const onB = checkHard(noPosition, out([{ id: "a", x: 2, y: 2 }, { id: "b", x: 14, y: 0 }, { id: "pin", x: 14, y: 0 }], ["c"]));
    expect(onB).toEqual({ "no-overlap": 0, "in-container": 0, "locked-kept": 0, complete: 0 });
  });

  it("keeps a locked item with no placement at its input position for no-overlap and in-container", () => {
    // The item b goes on the locked item at 50, 50. The locked item has no placement.
    const onPin = checkHard(input, out([{ id: "a", x: 2, y: 2 }, { id: "b", x: 55, y: 55 }], ["c"]));
    expect(onPin).toEqual({ "no-overlap": 1, "in-container": 0, "locked-kept": 1, complete: 0 });
    // The input position of the locked item, with its margin, goes out of the container.
    const outside: PackInput = {
      container: { w: 100, h: 100, fixed: "size" },
      items: [{ id: "pin", w: 10, h: 10, locked: true, x: 92, y: 0, margin: 1 }],
    };
    expect(checkHard(outside, out([]))).toEqual({ "no-overlap": 0, "in-container": 1, "locked-kept": 1, complete: 0 });
    // The input position of the locked item overlaps the obstacle o, also when the item is in the overflow.
    const onObstacle: PackInput = { ...input, items: [{ id: "pin", w: 10, h: 10, locked: true, x: 85, y: 5 }] };
    expect(checkHard(onObstacle, out([], ["pin"]))).toEqual({ "no-overlap": 1, "in-container": 0, "locked-kept": 1, complete: 0 });
  });

  describe("refuses a number that is not finite", () => {
    const good = { a: { id: "a", x: 2, y: 2 }, b: { id: "b", x: 14, y: 0 }, pin: { id: "pin", x: 50, y: 50 } };

    for (const bad of [NaN, Infinity, -Infinity]) {
      it(`counts ${bad} in a placement, in the size and in a moved obstacle`, () => {
        // Each item at the bad number is a break of in-container. The locked item is also a break of locked-kept.
        const all = checkHard(input, out([{ id: "a", x: bad, y: bad }, { id: "b", x: bad, y: 0 }, { id: "pin", x: bad, y: 50 }], ["c"]));
        expect(all).toEqual({ "no-overlap": 0, "in-container": 3, "locked-kept": 1, complete: 0 });
        const free: PackInput = { ...input, container: { fixed: "none" } };
        expect(checkHard(free, out([good.a, { id: "b", x: 14, y: bad }, good.pin], ["c"]))["in-container"]).toBe(1);
        for (const size of [{ w: bad, h: 100 }, { w: 100, h: bad }]) {
          expect(checkHard(input, { ...out([good.a, good.b, good.pin], ["c"]), size })["in-container"]).toBe(1);
          expect(checkHard(free, { ...out([good.a, good.b, good.pin], ["c"]), size })["in-container"]).toBe(1);
        }
        const movable: PackInput = { ...input, obstacles: input.obstacles!.map((o) => ({ ...o, move: { cost: 0 } })) };
        const result = checkHard(movable, out([good.a, { id: "b", x: 85, y: 5 }, good.pin], ["c"], [{ id: "o", x: bad, y: 0 }]));
        // The obstacle stays at its input position, thus the item b overlaps it.
        expect(result).toEqual({ "no-overlap": 1, "in-container": 0, "locked-kept": 1, complete: 0 });
      });
    }
  });

  describe("reads the permission of a move and of a turn", () => {
    const region: Region = { kind: "rect", x: 0, y: 0, w: 50, h: 50 };

    it("counts an obstacle that moved with no move", () => {
      const fixed: PackInput = { container: { w: 100, h: 100, fixed: "size" }, items: [{ id: "a", w: 100, h: 100 }], obstacles: [{ id: "o", region }] };
      const place = [{ id: "a", x: 0, y: 0 }];
      expect(checkHard(fixed, out(place, [], [{ id: "o", x: 1000, y: 1000 }]))["locked-kept"]).toBe(1);
      expect(checkHard(fixed, out([], ["a"], [{ id: "o", x: 50, y: 50 }]))["locked-kept"]).toBe(1);
      // An entry that keeps the obstacle at its place is no move.
      expect(checkHard(fixed, out([], ["a"], [{ id: "o", x: 0, y: 0 }]))["locked-kept"]).toBe(0);
    });

    it("counts an obstacle with move that goes out of the container, and not an obstacle that starts outside", () => {
      const movable: PackInput = { container: { w: 100, h: 100, fixed: "size" }, items: [], obstacles: [{ id: "o", region, move: { cost: 0 } }] };
      const at = (x: number, y: number, given = movable): number => checkHard(given, out([], [], [{ id: "o", x, y }]))["locked-kept"];
      expect(at(50, 50)).toBe(0);
      expect(at(51, 0)).toBe(1);
      expect(at(0, -1)).toBe(1);
      expect(at(1000, 1000)).toBe(1);
      const outside: PackInput = { ...movable, obstacles: [{ id: "o", region: { ...region, x: -20 }, move: { cost: 0 } }] };
      expect(at(-20, 40, outside)).toBe(0);
      expect(at(-10, 0, outside)).toBe(0);
      expect(at(-30, 0, outside)).toBe(1);
    });

    it("counts a turned item with no turnable, and a turned locked item", () => {
      const tall = { w: 10, h: 30 };
      const box: PackInput = { container: { ...tall, fixed: "size" }, items: [{ id: "a", w: 30, h: 10 }] };
      const turned: PackOutput = { ...out([{ id: "a", x: 0, y: 0, turn: 90 }]), size: tall };
      expect(checkHard(box, turned)).toEqual({ "no-overlap": 0, "in-container": 0, "locked-kept": 1, complete: 0 });
      expect(checkHard({ ...box, items: [{ id: "a", w: 30, h: 10, turnable: true }] }, turned)["locked-kept"]).toBe(0);
      const locked: PackInput = { ...box, items: [{ id: "a", w: 30, h: 10, turnable: true, locked: true, x: 0, y: 0 }] };
      expect(checkHard(locked, turned)["locked-kept"]).toBe(1);
    });
  });

  describe("reads a free side from the stated size", () => {
    const items = [{ id: "a", w: 10, h: 10 }, { id: "b", w: 10, h: 10 }];
    const strip: PackInput = { container: { w: 100, fixed: "width", inset: 8 }, items };
    const outside = (input: PackInput, size: PackOutput["size"], ...at: [number, number][]): number =>
      checkHard(input, { ...out(at.map(([x, y], i) => ({ id: items[i]!.id, x, y }))), size })["in-container"];

    it("counts a box above the origin, a box below the stated height, and a box in the inset", () => {
      expect(outside(strip, { w: 100, h: 20 }, [8, -500], [8, 900])).toBe(2);
      expect(outside(strip, { w: 100, h: 36 }, [8, 8], [8, 18])).toBe(0);
      expect(outside(strip, { w: 100, h: 35 }, [8, 8], [8, 18])).toBe(1);
      expect(outside(strip, { w: 100, h: 36 }, [8, 7], [8, 18])).toBe(1);
      const column: PackInput = { container: { h: 100, fixed: "height" }, items };
      expect(outside(column, { w: 20, h: 100 }, [0, 0], [10, 0])).toBe(0);
      expect(outside(column, { w: 20, h: 100 }, [-1, 0], [11, 0])).toBe(2);
      expect(outside({ container: { fixed: "none" }, items }, { w: 20, h: 9 }, [0, 0], [10, 0])).toBe(2);
    });

    it("counts a stated size that differs from a fixed side", () => {
      expect(outside(strip, { w: 90, h: 36 }, [8, 8], [8, 18])).toBe(1);
      const both: PackInput = { container: { w: 100, h: 50, fixed: "size" }, items };
      expect(outside(both, { w: 100, h: 50 }, [0, 0], [10, 0])).toBe(0);
      expect(outside(both, { w: 99, h: 51 }, [0, 0], [10, 0])).toBe(2);
    });
  });

  describe("reads the exact shape of an obstacle", () => {
    /** The count of no-overlap for an item of 10 by 10 at x, y, with a margin, and one obstacle. */
    const hits = (region: Region, x: number, y: number, margin = 0): number =>
      checkHard(
        { container: { w: 200, h: 200, fixed: "size" }, items: [{ id: "s", w: 10, h: 10, margin }], obstacles: [{ id: "o", region }] },
        out([{ id: "s", x, y }]),
      )["no-overlap"];

    it("a circle: an item in the bounding box of the circle, but out of the circle, is not an overlap", () => {
      const circle: Region = { kind: "circle", cx: 100, cy: 100, r: 30 };
      // The corner of the bounding box is at 70, 70. The item from 68, 68 to 78, 78 is in the box, but out of the circle.
      expect(hits(circle, 68, 68)).toBe(0);
      expect(hits(circle, 95, 95)).toBe(1);
      // The item touches the top of the circle at 100, 70. A touch is not an overlap.
      expect(hits(circle, 95, 60)).toBe(0);
      expect(hits(circle, 95, 61)).toBe(1);
      // A margin of 10 takes the corner item into the circle.
      expect(hits(circle, 68, 68, 10)).toBe(1);
    });

    it("an ellipse: an item in the bounding box of the ellipse, but out of the ellipse, is not an overlap", () => {
      const ellipse: Region = { kind: "ellipse", cx: 100, cy: 100, rx: 60, ry: 40 };
      expect(hits(ellipse, 40, 60)).toBe(0);
      expect(hits(ellipse, 150, 130)).toBe(0);
      expect(hits(ellipse, 95, 95)).toBe(1);
      expect(hits(ellipse, 45, 95)).toBe(1);
    });

    it("a polygon: an item in the bounding box of a concave polygon, but out of the polygon, is not an overlap", () => {
      // An L shape: the corner from 120, 120 to 160, 160 is out of the polygon.
      const ell: Region = { kind: "polygon", points: [[80, 80], [160, 80], [160, 120], [120, 120], [120, 160], [80, 160]] };
      expect(hits(ell, 140, 140)).toBe(0);
      expect(hits(ell, 90, 90)).toBe(1);
      expect(hits(ell, 115, 140)).toBe(1);
      // A triangle: the corner of its bounding box is out of the triangle.
      const triangle: Region = { kind: "polygon", points: [[100, 100], [160, 100], [100, 160]] };
      expect(hits(triangle, 145, 145)).toBe(0);
      expect(hits(triangle, 105, 105)).toBe(1);
    });

    it("a polygon with a hole: an item in the hole is not an overlap, an item on the ring is", () => {
      const ring: Region = {
        kind: "polygon",
        points: [[60, 60], [140, 60], [140, 140], [60, 140]],
        holes: [[[80, 80], [120, 80], [120, 120], [80, 120]]],
      };
      expect(hits(ring, 90, 90)).toBe(0);
      expect(hits(ring, 65, 65)).toBe(1);
      // An item over the edge of the hole goes into the ring.
      expect(hits(ring, 75, 90)).toBe(1);
      // A margin of 6 takes the item in the hole to the ring.
      expect(hits(ring, 85, 85, 6)).toBe(1);
      expect(hits(ring, 90, 90, 6)).toBe(0);
    });

    it("a moved circle: the test uses the new place of the circle", () => {
      const input: PackInput = {
        container: { w: 200, h: 200, fixed: "size" },
        items: [{ id: "s", w: 10, h: 10 }],
        obstacles: [{ id: "o", region: { kind: "circle", cx: 100, cy: 100, r: 40 }, move: { cost: 1 } }],
      };
      // The bounding box of the circle moves to 0, 0, thus the center goes to 40, 40.
      expect(checkHard(input, out([{ id: "s", x: 25, y: 25 }], [], [{ id: "o", x: 0, y: 0 }]))["no-overlap"]).toBe(1);
      expect(checkHard(input, out([{ id: "s", x: 0, y: 0 }], [], [{ id: "o", x: 0, y: 0 }]))["no-overlap"]).toBe(0);
      expect(checkHard(input, out([{ id: "s", x: 95, y: 95 }], [], [{ id: "o", x: 0, y: 0 }]))["no-overlap"]).toBe(0);
    });
  });

  it("reads a turned item and a moved obstacle", () => {
    const turnable: PackInput = {
      container: { w: 100, h: 100, fixed: "size" },
      items: [{ id: "a", w: 30, h: 10, turnable: true }],
      obstacles: [{ id: "o", region: { kind: "rect", x: 0, y: 0, w: 20, h: 20 }, move: { cost: 0 } }],
    };
    expect(checkHard(turnable, out([{ id: "a", x: 0, y: 25, turn: 90 }], [], [{ id: "o", x: 40, y: 0 }]))["no-overlap"]).toBe(0);
    expect(checkHard(turnable, out([{ id: "a", x: 0, y: 25, turn: 90 }]))["no-overlap"]).toBe(0);
    expect(checkHard(turnable, out([{ id: "a", x: 0, y: 15, turn: 90 }]))["no-overlap"]).toBe(1);
    expect(checkHard(turnable, out([{ id: "a", x: 95, y: 0, turn: 90 }]))["in-container"]).toBe(1);
  });
});
