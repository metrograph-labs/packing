// The labels of points and the spiral of a word cloud, of roadmap item k56. Each test uses made-up points.
import { describe, expect, it } from "vitest";
import {
  checkHard, FOUR_PLACE_STAGE, fourPlaceLabels, LABEL_PLACES, LABELS_STAGE, mulberry32, packDefault, placeLabels, wordCloud, wordSpiral, wordSpiralRefusal, WORD_SPIRAL_STAGE,
  type LabelledPoint, type LabelPoint, type PackInput, type PlacedLabel,
} from "@mark1russell7/packing";

/** This function gives points at whole places. With `apart`, no two points have the same `x` or the same `y`. */
function drawn(seed: number, count: number, side: number, apart = false): LabelledPoint[] {
  const r = mulberry32(seed);
  const [xs, ys] = [new Set<number>(), new Set<number>()];
  const draw = (seen: Set<number>): number => {
    let v = Math.floor(r() * side);
    while (apart && seen.has(v)) v = (v + 1) % side;
    seen.add(v);
    return v;
  };
  return Array.from({ length: count }, (_, i) => ({ id: `p${i}`, x: draw(xs), y: draw(ys), w: 10 + Math.floor(r() * 30), h: 8 }));
}

/** This function counts the overlaps from the labels alone: the pairs of labels and the covered points. */
function overlapsOf(points: readonly LabelPoint[], labels: readonly PlacedLabel[], size: (i: number) => readonly [number, number]): number {
  let sum = 0;
  labels.forEach((a, i) => {
    const [w, h] = size(i);
    points.forEach((p, j) => (sum += j !== i && p.x > a.x && p.x < a.x + w && p.y > a.y && p.y < a.y + h ? 1 : 0));
    labels.forEach((b, j) => {
      const [u, v] = size(j);
      sum += j < i && a.x < b.x + u && b.x < a.x + w && a.y < b.y + v && b.y < a.y + h ? 1 : 0;
    });
  });
  return sum;
}

/** This function gives the best side of square labels by a search over each choice and each side where a contact starts. */
function bestSide(points: readonly LabelPoint[], most: number): number {
  const sides = [most];
  for (const p of points) for (const q of points) for (const d of [Math.abs(p.x - q.x), Math.abs(p.y - q.y)]) sides.push(d, d / 2);
  const works = (side: number): boolean => {
    const at: PlacedLabel[] = [];
    const visit = (i: number): boolean => {
      if (i === points.length) return true;
      const p = points[i]!;
      return LABEL_PLACES.some((place) => {
        const label = { id: p.id, place, x: place.endsWith("e") ? p.x : p.x - side, y: place.startsWith("n") ? p.y - side : p.y };
        if (points.some((q) => q !== p && q.x > label.x && q.x < label.x + side && q.y > label.y && q.y < label.y + side)) return false;
        if (at.some((b) => Math.abs(b.x - label.x) < side && Math.abs(b.y - label.y) < side)) return false;
        at.push(label);
        const done = visit(i + 1);
        at.pop();
        return done;
      });
    };
    return visit(0);
  };
  return sides.filter((s) => s > 0 && s <= most).sort((a, b) => b - a).find(works) ?? 0;
}

describe("placeLabels", () => {
  it("counts its overlaps as the labels show them, and keeps the corner of each label on its point", () => {
    for (let seed = 0; seed < 30; seed++) {
      const points = drawn(seed, 40, 160);
      for (const by of ["greedy", "annealing"] as const) {
        const { labels, overlaps } = placeLabels(points, { by, seed, stages: 10 });
        expect(overlapsOf(points, labels, (i) => [points[i]!.w, points[i]!.h]), `${by} ${seed}`).toBe(overlaps);
        labels.forEach((l, i) => {
          const p = points[i]!;
          expect(l.x).toBe(l.place.endsWith("e") ? p.x : p.x - p.w);
          expect(l.y).toBe(l.place.startsWith("n") ? p.y - p.h : p.y);
        });
      }
    }
  });

  it("has fewer overlaps with the annealing than with the greedy choice", () => {
    let [greedy, annealing] = [0, 0];
    for (let seed = 0; seed < 20; seed++) {
      const points = drawn(seed, 60, 220);
      const a = placeLabels(points, { by: "annealing", seed });
      greedy += placeLabels(points).overlaps;
      annealing += a.overlaps;
      expect(a.overlaps).toBeLessThanOrEqual(placeLabels(points).overlaps);
    }
    expect(annealing).toBeLessThan(0.6 * greedy);
  });

  it("gives one result for one seed, and the trace has the counts", () => {
    const points = drawn(5, 50, 180);
    expect(placeLabels(points, { by: "annealing", seed: 3 })).toEqual(placeLabels(points, { by: "annealing", seed: 3 }));
    expect(placeLabels(points).trace[0]).toMatchObject({ id: LABELS_STAGE, measures: { "trial.count": 0 } });
    expect(placeLabels([])).toMatchObject({ labels: [], overlaps: 0 });
    expect(() => placeLabels([{ id: "a", x: 0, y: 0, w: 0, h: 1 }])).toThrow("the point a");
  });
});

describe("fourPlaceLabels", () => {
  it("gives labels with no overlap, on points with shared lines too", () => {
    for (let seed = 0; seed < 60; seed++) {
      const points = drawn(seed, 30, seed % 2 === 0 ? 12 : 200);
      const { size, labels, trace } = fourPlaceLabels(points, { most: 100 });
      expect(overlapsOf(points, labels, () => [size, size]), `seed ${seed}`).toBe(0);
      expect(trace[0]).toMatchObject({ id: FOUR_PLACE_STAGE, measures: { "label.side": size } });
    }
  });

  it("gives a side of at least half of the best side", () => {
    let less = 0;
    for (let seed = 0; seed < 150; seed++) {
      const points = drawn(seed, 3 + (seed % 6), 30, true);
      const { size } = fourPlaceLabels(points, { most: 60 });
      const best = bestSide(points, 60);
      expect(size, `seed ${seed}`).toBeGreaterThanOrEqual(best / 2);
      expect(size, `seed ${seed}`).toBeLessThanOrEqual(best);
      if (size < best) less++;
    }
    // The method is not exact. A test where no input shows that has no value.
    expect(less).toBeGreaterThan(0);
  });

  it("gives the largest side to one point", () => {
    expect(fourPlaceLabels([{ id: "a", x: 3, y: 4 }], { most: 7 }).size).toBe(7);
    expect(() => fourPlaceLabels([], { most: 0 })).toThrow(RangeError);
  });
});

describe("wordSpiral", () => {
  const cloud = (seed: number, count: number): PackInput => ({ container: { fixed: "none" }, gap: 2, items: wordCloud.generate(seed, { count }).boxes });

  it("keeps the hard rules, and puts the largest items nearest to the center", () => {
    for (let seed = 0; seed < 10; seed++) {
      const input = cloud(seed, 80);
      const output = wordSpiral(input);
      expect(Object.values(checkHard(input, output)).every((v) => v === 0), `seed ${seed}`).toBe(true);
      const far = input.items.map((item, i) => {
        const p = output.placements[i]!;
        return { area: item.w * item.h, d: Math.hypot(p.x + item.w / 2 - output.size.w / 2, p.y + item.h / 2 - output.size.h / 2) };
      }).sort((a, b) => b.area - a.area);
      const mean = (list: typeof far): number => list.reduce((s, v) => s + v.d, 0) / list.length;
      expect(mean(far.slice(0, 20))).toBeLessThan(0.7 * mean(far.slice(20)));
    }
  });

  it("aims at a round outline: the corners of its bounding box are empty", () => {
    const corners = (input: PackInput, output: ReturnType<typeof wordSpiral>): number => {
      const { w, h } = output.size;
      let filled = 0;
      output.placements.forEach((p, i) => {
        const item = input.items[i]!;
        for (const x of [p.x + item.w / 2]) for (const y of [p.y + item.h / 2]) if (((2 * x) / w - 1) ** 2 + ((2 * y) / h - 1) ** 2 > 1) filled += item.w * item.h;
      });
      return filled / input.items.reduce((s, i) => s + i.w * i.h, 0);
    };
    const input = cloud(1, 100);
    expect(corners(input, wordSpiral(input))).toBeLessThan(0.02);
    expect(corners(input, packDefault(input))).toBeGreaterThan(0.08);
  });

  it("reads the aspect and the step, and refuses other containers", () => {
    const input = cloud(2, 60);
    const wide = wordSpiral({ ...input, container: { fixed: "none", aspect: 3 } }).size;
    expect(wide.w / wide.h).toBeGreaterThan(2);
    expect(wordSpiral(input, { step: 3 }).trace?.[0]).toMatchObject({ id: WORD_SPIRAL_STAGE, measures: { step: 3 } });
    expect(wordSpiral({ container: { fixed: "none" }, items: [] }).size).toEqual({ w: 0, h: 0 });
    expect(wordSpiralRefusal({ container: { fixed: "width", w: 10 }, items: [] })).toBe("the container is not free on both sides");
    expect(() => wordSpiral({ container: { fixed: "none" }, items: [{ id: "a", w: 1, h: 1, locked: true }] })).toThrow("item a is locked");
  });
});
