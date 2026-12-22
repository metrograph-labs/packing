import { describe, expect, it } from "vitest";
import { mulberry32, packingMetrics, pushCascade, pushCascadeReport, Rect } from "@mark1russell7/packing";

/** This helper makes a rectangle at a position, with a size. */
const box = (x: number, y: number, w = 100, h = 100): Rect<string> => {
  const r = new Rect<string>();
  r.position.set(x, y);
  r.size.set(w, h);
  return r;
};

/** This helper tells if two rectangles overlap. Two rectangles with a common edge do not overlap. */
const overlaps = (a: Rect, b: Rect): boolean =>
  a.position.x < b.right() && b.position.x < a.right() && a.position.y < b.bottom() && b.position.y < a.bottom();

const noOverlap = (rects: Rect[]): void => {
  for (let i = 0; i < rects.length; i++)
    for (let j = i + 1; j < rects.length; j++) expect(overlaps(rects[i]!, rects[j]!), `${i} and ${j}`).toBe(false);
};

describe("pushCascade", () => {
  it("shoves a rectangle out of the placed one, and the shoved rectangle shoves the next one", () => {
    const placed = box(0, 0);
    const b = box(60, 0);
    const c = box(170, 0);
    const moved = pushCascade(placed, [placed, b, c]);
    expect([placed.position.x, placed.position.y]).toEqual([0, 0]);
    expect(moved).toContain(b);
    expect(moved).toContain(c);
    noOverlap([placed, b, c]);
  });

  it("leaves the rectangles that nothing overlaps, and does not push past 0", () => {
    const placed = box(0, 0);
    const left = box(0, 0, 50, 50);
    const far = box(500, 500);
    const moved = pushCascade(placed, [placed, left, far]);
    expect(moved).not.toContain(far);
    expect(left.position.x).toBeGreaterThanOrEqual(0);
    expect(left.position.y).toBeGreaterThanOrEqual(0);
  });

  it("leaves no overlap after a drop into a grid", () => {
    // A 4 by 3 grid of 90 px rectangles with 10 px gaps, and a 150 px rectangle placed in it
    const placed = box(95, 95, 150, 150);
    const grid = Array.from({ length: 12 }, (_, i) => box((i % 4) * 100, Math.floor(i / 4) * 100, 90, 90));
    pushCascade(placed, [placed, ...grid]);
    expect([placed.position.x, placed.position.y]).toEqual([95, 95]);
    noOverlap([placed, ...grid]);
  });

  it("does not move a locked rectangle", () => {
    const placed = box(0, 0);
    const pinned = box(50, 0);
    pinned.locked = true;
    const moved = pushCascade(placed, [placed, pinned]);
    expect(moved).toEqual([]);
    expect([pinned.position.x, pinned.position.y]).toEqual([50, 0]);
  });

  it("stops at maxShoves", () => {
    const placed = box(0, 0);
    const others = [box(10, 0), box(20, 0), box(30, 0)];
    const moved = pushCascade(placed, [placed, ...others], { maxShoves: 1 });
    expect(moved).toHaveLength(1);
  });
});

describe("pushCascadeReport", () => {
  it("clears a rectangle that the edge 0 stops, on the other axis when the positive sign meets the placed one", () => {
    const placed = box(30, 0, 100, 50);
    const a = box(20, 0, 20, 50);
    const b = box(0, 0, 15, 50);
    const report = pushCascadeReport(placed, [placed, a, b], { gap: 0 });
    expect([a.position.x, a.position.y]).toEqual([10, 0]);
    expect([b.position.x, b.position.y]).toEqual([0, 50]);
    noOverlap([placed, a, b]);
    expect(report).toEqual({ moved: [a, b], overlaps: [], stopped: false });
  });

  it("gives the pair of a rectangle on a locked one, and of a cascade that stops at maxShoves", () => {
    const placed = box(0, 0);
    const b = box(90, 0);
    const pinned = box(150, 0);
    pinned.locked = true;
    const under = box(50, 120);
    under.locked = true;
    // The place at the right meets `pinned`, and the place under the placed one meets `under`
    expect(pushCascadeReport(placed, [placed, b, pinned, under], { gap: 0 })).toEqual({ moved: [b], overlaps: [[b, pinned]], stopped: false });
    // With no rectangle under the placed one, the other axis clears the pair
    const free = box(90, 0);
    expect(pushCascadeReport(placed, [placed, free, pinned], { gap: 0 })).toEqual({ moved: [free], overlaps: [], stopped: false });
    expect([free.position.x, free.position.y]).toEqual([90, 100]);
    const others = [box(10, 0), box(20, 0), box(30, 0)];
    const cut = pushCascadeReport(placed, [placed, ...others], { maxShoves: 1 });
    expect(cut.stopped).toBe(true);
    expect(cut.overlaps).toContainEqual([placed, others[1]]);
    expect(pushCascadeReport(placed, [placed, box(10, 0)], { maxShoves: 0 })).toMatchObject({ moved: [], stopped: true });
  });

  it("gives each overlap that stays and the list of pushCascade, on 300 made-up drops", () => {
    let clear = 0;
    for (let seed = 1; seed <= 300; seed++) {
      const make = (): Rect<string>[] => {
        const random = mulberry32(seed);
        const whole = (n: number): number => Math.floor(random() * n);
        // A row of rectangles with no overlap, near the edge 0, and a rectangle placed on them
        let x = 0;
        const rects = Array.from({ length: 6 }, () => {
          const w = 5 + whole(30);
          const r = box(x, whole(10), w, 10 + whole(40));
          x += w + whole(6);
          return r;
        });
        return [box(whole(100), whole(20), 20 + whole(80), 20 + whole(40)), ...rects];
      };
      const rects = make();
      const report = pushCascadeReport(rects[0]!, rects, { gap: 0 });
      const again = make();
      expect(pushCascade(again[0]!, again, { gap: 0 }).map((r) => again.indexOf(r)), `seed ${seed}`).toEqual(report.moved.map((r) => rects.indexOf(r)));
      const truth = rects.flatMap((a, i) => rects.slice(i + 1).filter((b) => overlaps(a, b)));
      expect(report.overlaps.length, `seed ${seed}`).toBe(truth.length);
      for (const r of rects) expect(Math.min(r.position.x, r.position.y), `seed ${seed}`).toBeGreaterThanOrEqual(0);
      if (report.overlaps.length === 0) clear++;
      else expect(report.stopped, `seed ${seed}`).toBe(true);
    }
    expect(clear).toBe(300);
  });

  it("refuses a maxShoves that is not a finite number of 0 or more", () => {
    for (const maxShoves of [Infinity, Number.NaN, -1]) {
      expect(() => pushCascade(box(0, 0), [box(10, 0)], { maxShoves }), String(maxShoves)).toThrow(RangeError);
      expect(() => pushCascadeReport(box(0, 0), [box(10, 0)], { maxShoves }), String(maxShoves)).toThrow(/maxShoves/);
    }
  });
});

describe("packingMetrics", () => {
  it("measures the hull, the rows, the raggedness and the utilization", () => {
    // Two rows: 100 + 100 wide, then 300 wide
    const metrics = packingMetrics([box(0, 0), box(100, 0), box(0, 100, 300, 100)]);
    expect(metrics.count).toBe(3);
    expect(metrics.hull).toEqual({ width: 300, height: 200 });
    expect(metrics.hullAspect).toBe(1.5);
    expect(metrics.rows).toEqual([2, 1]);
    expect(metrics.raggedness).toBe(100);
    expect(metrics.utilization).toBeCloseTo((100 * 100 * 2 + 300 * 100) / (300 * 200));
    expect(metrics.widestOverMedian).toBe(3);
  });

  it("puts tops within the tolerance in one row", () => {
    expect(packingMetrics([box(0, 0), box(100, 30)]).rows).toEqual([2]);
    expect(packingMetrics([box(0, 0), box(100, 30)], { rowTolerance: 10 }).rows).toEqual([1, 1]);
  });

  it("gives zeros for no rectangles, and skips the rectangles without area", () => {
    expect(packingMetrics([])).toEqual({ count: 0, hull: { width: 0, height: 0 }, hullAspect: 0, rows: [], raggedness: 0, utilization: 0, widestOverMedian: 0 });
    expect(packingMetrics([box(0, 0), box(500, 500, 0, 10)]).count).toBe(1);
  });
});
