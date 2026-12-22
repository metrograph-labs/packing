import { checkConfig } from "@mark1russell7/layout-contract";
import { describe, expect, it } from "vitest";
import { layoutHash } from "./circle-threshold.ts";
import {
  CIRCLE_THRESHOLD_MAX_ITERATIONS,
  CIRCLE_THRESHOLD_STAGE,
  circleOverlaps,
  circlesOutside,
  circleThreshold,
  createContext,
  mulberry32,
  outputHash,
  packConfig,
  packSpace,
  packWith,
  strategies,
  strategy,
  UnsupportedCell,
  UnsupportedShape,
  type Item,
  type PackInput,
  type PackOutput,
} from "./index.ts";

// Roadmap item k100: circles in a circle by a threshold search with a memory. Made-up inputs only. The closed forms come from plain geometry.

/** This function gives a circle item of radius `r` in a box of side `2r`. */
const disc = (id: string, r: number, extra: Partial<Item> = {}): Item => ({ id, w: 2 * r, h: 2 * r, shape: { kind: "circle", cx: r, cy: r, r }, ...extra });

/** This function gives `n` circles of radius 1. */
const equal = (n: number): Item[] => Array.from({ length: n }, (_, i) => disc(`c${i}`, 1));

/** This function gives `n` circles with the radii from 1 to `n`. */
const unit = (n: number): Item[] => Array.from({ length: n }, (_, i) => disc(`c${i}`, i + 1));

/** This function gives an input with a circle container of free size. */
const free = (items: Item[], more: Partial<PackInput> = {}): PackInput => ({ container: { fixed: "none", shape: { kind: "circle", cx: 0, cy: 0, r: 1 } }, items, ...more });

/** This function gives an input with a circle container of fixed size. */
const fixed = (r: number, items: Item[]): PackInput => ({ container: { fixed: "size", shape: { kind: "circle", cx: r, cy: r, r } }, items });

/** This function gives the radius of a layout in a free container. */
const radiusOf = (out: PackOutput): number => out.size.w / 2;

/** This function gives the measures of the one stage of a layout. */
const measuresOf = (out: PackOutput): Readonly<Record<string, number>> => out.trace![0]!.measures!;

/** This function gives a set of made-up random circles with radii from 1 to 4. */
function randomCircles(seed: number, count: number): Item[] {
  const rng = mulberry32(seed);
  return Array.from({ length: count }, (_, i) => disc(`c${i}`, 1 + Math.round(rng() * 30) / 10));
}

describe("circle-threshold in a free container", () => {
  it.each([
    [1, 1],
    [2, 2],
    [3, 1 + 2 / Math.sqrt(3)],
    [4, 1 + Math.SQRT2],
    [7, 3],
  ])("finds the closed form of %i equal circles", (n, best) => {
    const input = free(equal(n));
    const out = packWith("circle-threshold", input, { iterations: 64 }, 1);
    expect(radiusOf(out)).toBeCloseTo(best, 6);
    expect(radiusOf(out)).toBeGreaterThanOrEqual(best * (1 - 1e-12));
    expect(circleOverlaps(input, out, 0)).toBe(0);
    expect(circlesOutside(input, out, 1e-9)).toBe(0);
  });

  it("keeps the pairs apart and in the wall, with the order of the input", () => {
    for (let seed = 1; seed <= 4; seed++) {
      const items = randomCircles(seed, 12);
      const input = free(items, { gap: seed / 4 });
      const out = packWith("circle-threshold", input, { iterations: 40 }, seed);
      expect(out.placements.map((p) => p.id)).toEqual(items.map((i) => i.id));
      expect(circleOverlaps(input, out, 1e-9), String(seed)).toBe(0);
      expect(circlesOutside(input, out, 1e-9), String(seed)).toBe(0);
    }
  });

  it("does not make the radius larger with more moves on the same seed", () => {
    const input = free(randomCircles(5, 10));
    const r = [0, 8, 64, 256].map((iterations) => radiusOf(packWith("circle-threshold", input, { iterations }, 2)));
    for (let k = 1; k < r.length; k++) expect(r[k]!, String(k)).toBeLessThanOrEqual(r[k - 1]! * (1 + 1e-9));
  });

  it("finds smaller circles than circle-quasi-physical at 10 circles with r = 1 to 10", () => {
    // The same count of moves for each strategy. The mean over 8 seeds is a fixed number, because each run is deterministic.
    const input = free(unit(10));
    const mean = (id: string): number => Array.from({ length: 8 }, (_, seed) => radiusOf(packWith(id, input, { iterations: 256 }, seed + 1))).reduce((a, b) => a + b, 0) / 8;
    expect(mean("circle-threshold")).toBeLessThan(mean("circle-quasi-physical") * 0.995);
  });
});

describe("circle-threshold in a fixed container", () => {
  it("fits 7 equal circles into the radius of the closed form", () => {
    const input = fixed(3 * (1 + 1e-6), equal(7));
    const out = packWith("circle-threshold", input, { iterations: 256 }, 3);
    expect(out.overflow).toEqual([]);
    expect(circleOverlaps(input, out, 0)).toBe(0);
    expect(circlesOutside(input, out, 1e-6)).toBe(0);
  });

  it("puts the circles with no room in the overflow", () => {
    const large = packWith("circle-threshold", fixed(2, [disc("big", 3), disc("a", 1), disc("b", 1)]), { iterations: 16 }, 1);
    expect(large.overflow).toEqual(["big"]);
    const many = packWith("circle-threshold", fixed(2, equal(5)), { iterations: 32 }, 1);
    expect([many.overflow.length, many.placements.length]).toEqual([3, 2]);
    expect(circlesOutside(fixed(2, equal(5)), many, 1e-6)).toBe(0);
  });
});

describe("the memory of circle-threshold", () => {
  /** This function gives the hash of circles, each one `[x, y, r]`. */
  function hashOf(circles: readonly (readonly [number, number, number])[], radius: number): string {
    const n = circles.length;
    const r = Float64Array.from(circles, (c) => c[2]);
    const sep = new Float64Array(n * n);
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) sep[i * n + j] = r[i]! + r[j]!;
    return layoutHash({ n, r, sep }, Float64Array.from(circles.flatMap((c) => [c[0], c[1]])), radius);
  }
  // A chain of three circles with the radii 1, 2 and 1.5 on the x axis. The first one touches the wall of radius 6.
  const chain = [[-5, 0, 1], [-2, 0, 2], [1.5, 0, 1.5]] as const;

  it("gives one hash to a turn, a mirror image and a swap of two equal circles", () => {
    const [c, s] = [0.6, 0.8];
    const same = hashOf(chain, 6);
    expect(hashOf(chain.map(([x, y, r]) => [c * x - s * y, s * x + c * y, r] as const), 6)).toBe(same);
    expect(hashOf(chain.map(([x, y, r]) => [-x, y, r] as const), 6)).toBe(same);
    expect(hashOf([[0, 0, 1], [9, 0, 1], [2, 0, 1]], 100)).toBe(hashOf([[9, 0, 1], [0, 0, 1], [2, 0, 1]], 100));
  });

  it("gives other hashes to a swap of two unequal circles, a lost contact and a lost wall", () => {
    const hashes = [
      hashOf(chain, 6),
      hashOf([[-5.5, 0, 0.5], [-4, 0, 1], [-1, 0, 2]], 6),
      hashOf([[-4.5, 0, 1.5], [-1, 0, 2], [2, 0, 1]], 6),
      hashOf([chain[0], chain[1], [2.5, 0, 1.5]], 6),
      hashOf(chain, 7),
    ];
    expect(new Set(hashes).size).toBe(hashes.length);
  });

  it("counts the repeats in the trace, and the sibling has no such measure", () => {
    const input = free(equal(7));
    const measures = measuresOf(packWith("circle-threshold", input, { iterations: 64 }, 1));
    expect(measures["circles.repeats"]).toBeGreaterThan(0);
    expect(measures["circles.repeats"]! + measures["circles.kept"]!).toBeLessThanOrEqual(64);
    expect(measuresOf(packWith("circle-quasi-physical", input, { iterations: 64 }, 1))).not.toHaveProperty("circles.repeats");
  });
});

describe("circle-threshold gives the same bytes", () => {
  it("for the same input, options and seed, with no clock in the trace", () => {
    for (const input of [free(randomCircles(1, 14)), free(equal(13)), fixed(8, randomCircles(2, 14))]) {
      const out = packWith("circle-threshold", input, { iterations: 64 }, 7);
      expect(JSON.stringify(packWith("circle-threshold", input, { iterations: 64 }, 7))).toBe(JSON.stringify(out));
      expect(out.trace!.map((t) => [t.id, t.ms])).toEqual([[CIRCLE_THRESHOLD_STAGE, 0]]);
    }
  });

  it("has other bytes than circle-quasi-physical, and each change of its layouts changes this hash", () => {
    // The probes of the fingerprint table give one hash to the two strategies, because their circles fit at the first solve.
    const input = free(unit(10));
    const hash = outputHash(packWith("circle-threshold", input, undefined, 1));
    expect(hash).toBe("ab32bd730bdfa37d");
    expect(hash).not.toBe(outputHash(packWith("circle-quasi-physical", input, undefined, 1)));
  });

  it("caps the moves at the limit of the steps", () => {
    const input = free(equal(6));
    const capped = circleThreshold.pack(input, { iterations: 64 }, createContext(1, { budget: { steps: 4 } }));
    expect(JSON.stringify(capped)).toBe(JSON.stringify(packWith("circle-threshold", input, { iterations: 4 }, 1)));
  });
});

describe("circle-threshold refuses", () => {
  it("a rectangle container, a rectangle item, an obstacle, a group and no items", () => {
    const inputs: PackInput[] = [
      { container: { fixed: "size", w: 20, h: 20 }, items: equal(2) },
      free([{ id: "r", w: 2, h: 2 }]),
      free(equal(2), { obstacles: [{ id: "o", region: { kind: "rect", x: 0, y: 0, w: 1, h: 1 } }] }),
      free([disc("a", 1, { group: "g" })]),
      free([]),
    ];
    for (const input of inputs) expect(() => packWith("circle-threshold", input)).toThrow(UnsupportedCell);
  });

  it.each([-1, 1.5, CIRCLE_THRESHOLD_MAX_ITERATIONS + 1])("the value %d of the option iterations", (iterations) => {
    expect(() => packWith("circle-threshold", free(equal(2)), { iterations })).toThrow(RangeError);
  });
});

describe("circle-threshold in the registry and in packSpace", () => {
  it("is a strategy of its id, and it is not in the list for rectangles", () => {
    expect(strategies.map((s) => s.id)).not.toContain("circle-threshold");
    expect(strategy("circle-threshold")).toBe(circleThreshold);
  });

  it("gives the output of packWith for its named config, and it takes only circles", () => {
    const named = packSpace.named!["circle-threshold"]!;
    const input = free(randomCircles(1, 9));
    expect(outputHash(packConfig(input, named, 3))).toBe(outputHash(packWith("circle-threshold", input, undefined, 3)));
    for (const kind of ["rect", "polygon", "free"] as const) expect(checkConfig(packSpace, named, { shapes: [kind] }).length, kind).toBeGreaterThan(0);
    expect(() => packConfig(free([{ id: "r", w: 4, h: 4 }]), named)).toThrow(UnsupportedShape);
  });
});
