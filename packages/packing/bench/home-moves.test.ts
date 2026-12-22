import { describe, expect, it } from "vitest";
import * as contract from "@mark1russell7/layout-contract";
import * as collections from "@mark1russell7/collections";
import * as generators from "@mark1russell7/rigor-generators";
import * as statistics from "@mark1russell7/rigor-statistics";
import { canonicalJson, mulberry32, quantile, round3 } from "../src/index.ts";
import { wilson, wilsonOfShare } from "./coverage.ts";
import { bootstrapMedian } from "./promote.ts";

// The functions of this package that look like functions of a shared home. docs/BENCH.md "The home functions" has the list.
// A test of the first group compares the function with the local copy that it replaced. The local copies are below.

const r4 = (x: number): number => Math.round(x * 1e4) / 1e4;

function oldCanonicalJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(oldCanonicalJson).join(",")}]`;
  if (value !== null && typeof value === "object") {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, v]) => v !== undefined)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
    return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${oldCanonicalJson(v)}`).join(",")}}`;
  }
  return JSON.stringify(typeof value === "number" ? round3(value) : value);
}

function oldQuantile(values: readonly number[], q: number): number {
  const sorted = values.toSorted((a, b) => a - b);
  const at = (sorted.length - 1) * q;
  const low = Math.floor(at);
  const part = at - low;
  const a = sorted[low]!;
  if (part === 0) return a;
  const b = sorted[low + 1]!;
  return a === b ? a : a + part * (b - a);
}

function oldWilson(k: number, n: number, z = 1.959964): { low: number; high: number } {
  if (n === 0) return { low: 0, high: 1 };
  const p = k / n;
  const z2 = z * z;
  const denominator = 1 + z2 / n;
  const center = (p + z2 / (2 * n)) / denominator;
  const half = (z / denominator) * Math.sqrt((p * (1 - p)) / n + z2 / (4 * n * n));
  return { low: r4(Math.max(0, center - half)), high: r4(Math.min(1, center + half)) };
}

/** This function gives a value of JSON from a random source, with keys that need a sort and numbers that need a round. */
function randomJson(r: () => number, depth: number): unknown {
  const kind = Math.floor(r() * (depth === 0 ? 5 : 7));
  const key = (): string => ["b", "a", "10", "9", "é", "\u{1F600}", "￿", "a\"b", "__proto__", "Z"][Math.floor(r() * 10)]!;
  if (kind === 0) return (r() - 0.5) * 10 ** Math.floor(r() * 12 - 4);
  if (kind === 1) return [NaN, Infinity, -0, -0.0004, 1e21, 1.0005, 0][Math.floor(r() * 7)];
  if (kind === 2) return key();
  if (kind === 3) return r() < 0.5;
  if (kind === 4) return null;
  if (kind === 5) return Array.from({ length: Math.floor(r() * 4) }, () => randomJson(r, depth - 1));
  return Object.fromEntries(Array.from({ length: Math.floor(r() * 5) }, () => [key(), r() < 0.1 ? undefined : randomJson(r, depth - 1)]));
}

describe("the functions that call the home give the values of the old copy", () => {
  it("canonicalJson: 5,000 random values, with the sort of the keys, the rounding and the numbers that are not finite", () => {
    const r = mulberry32(218);
    const different = Array.from({ length: 5000 }, () => randomJson(r, 4)).filter((v) => canonicalJson(v) !== oldCanonicalJson(v));
    expect(different).toEqual([]);
    expect(canonicalJson({ b: 1.00049, a: [-0.0001, undefined], c: undefined })).toBe('{"a":[0,null],"b":1}');
  });

  it("quantile: 5,000 random lists, with ties and with Infinity", () => {
    const r = mulberry32(219);
    const different = Array.from({ length: 5000 }, () => {
      const values = Array.from({ length: 1 + Math.floor(r() * 30) }, () => (r() < 0.05 ? Infinity : r() < 0.3 ? Math.floor(r() * 5) : r() * 100));
      const q = r() < 0.2 ? Math.round(r()) : r();
      return [values, q] as const;
    }).filter(([values, q]) => !Object.is(quantile(values, q), oldQuantile(values, q)));
    expect(different).toEqual([]);
    expect(() => quantile([1, NaN], 0.5)).toThrow(RangeError);
  });

  it("wilson: each count of 0 to 120 trials, and the weighted share also with a count that is not whole", () => {
    const different: string[] = [];
    for (let n = 0; n <= 120; n++) {
      for (let k = 0; k <= n; k++) {
        const old = oldWilson(k, n);
        const now = wilson(k, n);
        const share = n === 0 ? old : wilsonOfShare(k / n, n);
        if (now.low !== old.low || now.high !== old.high || share.low !== old.low || share.high !== old.high) different.push(`${k} of ${n}`);
      }
    }
    expect(different).toEqual([]);
    expect(wilsonOfShare(0.08, 41.5)).toEqual(oldWilson(0.08 * 41.5, 41.5));
    // The home reads whole counts, so the weighted share cannot use it
    expect(() => statistics.wilson(3.32, 41.5)).toThrow(RangeError);
  });
});

describe("the functions with another behavior than the function of the home", () => {
  it("bootstrapMedian keeps a run with the median Infinity, and the home leaves it out", () => {
    const ratios = [0.9, Infinity, Infinity];
    const own = bootstrapMedian(ratios, 500, 0.95, 7)!;
    const home = statistics.bootstrapMedian(ratios, { runs: 500, level: 0.95, seed: 7 });
    expect(own.high).toBe(Infinity);
    expect(home.high).toBe(0.9);
    // No ratio gives no interval here, and an error there
    expect(bootstrapMedian([])).toBeUndefined();
    expect(() => statistics.bootstrapMedian([])).toThrow(RangeError);
  });
});

describe("the functions with no function in the home", () => {
  // The words are narrow. A new version of a home that has such a function makes this test red: read the function, then move or change the row.
  const rows: readonly [name: string, home: Readonly<Record<string, unknown>>, words: RegExp][] = [
    ["coverage of bench/coverage.ts", statistics, /regressionTree|fitTree|treeModel/i],
    ["randomTree of bench/gp-score.ts", generators, /tree|expression/i],
    ["nodeAt of bench/gp-score.ts", collections, /nodeAt|preorder|subtree/i],
    ["inputOf of bench/gp-score.ts", generators, /input|generate/i],
    ["corpus of src/corpus.ts", generators, /corpus|manifest/i],
    ["anchorCorpusText of bench/anchor.ts", generators, /corpus|manifest/i],
    ["generateInput of bench/sample-space.ts and of the site", generators, /input|generate/i],
    ["strataOf of bench/sample-space.ts", generators, /strata(?!$)|strataOf|spaceStrata/i],
    ["seedsOf of bench/nightly-plan.ts", generators, /parseSeeds|readSeeds|seedsOf/i],
    ["moved of src/raster-nofit.ts", generators, /shuffle|permut|swap|neighbou?r/i],
    // toPackInput of the contract reads an input file. It does not make an input from a list of items.
    ["inputOf of the site", contract, /inputOf|packInputOf|itemsInput/i],
  ];
  it.each(rows)("%s", (_name, home, words) => {
    expect(Object.keys(home).length).toBeGreaterThan(20);
    expect(Object.keys(home).filter((k) => words.test(k))).toEqual([]);
  });

  it("the corpus functions use the contract for the parts that it has", () => {
    expect(typeof contract.corpusManifestText).toBe("function");
    expect(typeof contract.createFamilyRegistry).toBe("function");
  });
});
