import { checkHard, outputHash, packWith, type PackInput, type PackOutput } from "@mark1russell7/packing";
import { describe, expect, it } from "vitest";
import { predicates } from "../src/probe.ts";
import { readFileSync } from "node:fs";
import { ENTRIES, entry } from "./entries.ts";
import { collectCase, containerNear, dumpCells, dumpPredicates, edgeRangeNear, joinDumps, overlapNear, samePlacementsNear, SLOW_DUMP_SHARDS, xAtNear } from "./predicates.ts";
import { pairedInputs, parseCorpus } from "./run.ts";
import { parseShard, shardInputs, spreadInputs } from "./shard.ts";

const box = (l: number, t: number, r: number, b: number) => ({ l, t, r, b });

/** A fixed container with a triangle obstacle: a strategy with a free space reads the edges of the triangle. */
const TRIANGLE: PackInput = {
  container: { w: 100, h: 100, fixed: "size" },
  items: Array.from({ length: 6 }, (_, i) => ({ id: `b${i}`, w: 20, h: 15 })),
  obstacles: [{ id: "o", region: { kind: "polygon", points: [[40, 30], [80, 30], [60, 70]] } }],
};

describe("overlapNear", () => {
  it("gives a touch for a margin of exactly 0, and no line reason", () => {
    expect(overlapNear({ a: box(0, 0, 10, 10), b: box(10, 0, 20, 10), tolerance: 0.001 })).toEqual(["x:zero:touch"]);
  });

  it("gives x:zero for a margin near 0 that is not 0", () => {
    expect(overlapNear({ a: box(0, 0, 0.1 + 0.2, 10), b: box(0.3, 0, 20, 10), tolerance: 0.001 })).toEqual(["x:zero"]);
  });

  it("gives y:tolerance for a margin near the tolerance, and nothing for a far pair", () => {
    expect(overlapNear({ a: box(0, 0, 10, 5.001), b: box(0, 5, 10, 10), tolerance: 0.001 })).toEqual(["y:tolerance"]);
    expect(overlapNear({ a: box(0, 0, 10, 10), b: box(30, 30, 40, 40), tolerance: 0.001 })).toEqual([]);
  });
});

describe("containerNear", () => {
  const args = { x: 0, y: 0, w: 100, h: 50, inset: 0, tolerance: 0.001, fixedW: true, fixedH: false };

  it("examines only the fixed sides", () => {
    expect(containerNear({ ...args, box: box(0, 0, 100, 50) })).toEqual(["left:zero:touch", "right:zero:touch"]);
  });

  it("gives right:tolerance for an edge near the side moved out by the tolerance", () => {
    expect(containerNear({ ...args, box: box(10, 0, 100.001, 20) })).toEqual(["right:tolerance"]);
  });
});

describe("edgeRangeNear and xAtNear", () => {
  it("gives low for a segment that ends near the strip, and a touch for one that ends on it", () => {
    expect(edgeRangeNear({ ax: 0, ay: 0, bx: 10, by: 0.1 + 0.2, y0: 0.3, y1: 5 })).toEqual(["low"]);
    expect(edgeRangeNear({ ax: 0, ay: 0, bx: 10, by: 3, y0: 3, y1: 5 })).toEqual(["low:touch"]);
  });

  it("gives flat for a segment with near but different ends", () => {
    expect(edgeRangeNear({ ax: 0, ay: 0.3, bx: 10, by: 0.1 + 0.2, y0: -5, y1: 5 })).toEqual(["flat"]);
  });

  it("gives end for a y near an end, and nothing at the end", () => {
    expect(xAtNear({ ax: 0, ay: 0.3, bx: 10, by: 10, y: 0.1 + 0.2 })).toEqual(["end"]);
    expect(xAtNear({ ax: 0, ay: 0.3, bx: 10, by: 10, y: 0.3 })).toEqual([]);
  });
});

describe("samePlacementsNear", () => {
  const p = { id: "a", x: 0.3, y: 1 };

  it("gives the first pair that is different but near", () => {
    const q = { id: "a", x: 0.1 + 0.2, y: 1 };
    expect(samePlacementsNear({ a: [p], b: [q] }, false)).toEqual({ a: p, b: q });
  });

  it("gives undefined for equal lists, a far pair and other ids", () => {
    expect(samePlacementsNear({ a: [p], b: [p] }, true)).toBeUndefined();
    expect(samePlacementsNear({ a: [p], b: [{ ...p, x: 5 }] }, false)).toBeUndefined();
    expect(samePlacementsNear({ a: [p], b: [{ ...p, id: "b" }] }, false)).toBeUndefined();
  });
});

describe("collectCase", () => {
  const input: PackInput = {
    container: { w: 30, h: 10, fixed: "size" },
    items: [
      { id: "a", w: 10, h: 10 },
      { id: "b", w: 10, h: 10 },
    ],
  };
  const output: PackOutput = {
    placements: [
      { id: "a", x: 0, y: 0 },
      { id: "b", x: 10, y: 0.1 + 0.2 - 0.3 },
    ],
    overflow: [],
    size: { w: 30, h: 10 },
    moved: [],
  } as unknown as PackOutput;

  it("counts each pair and box, and writes a line only for an input that is near but not exact", () => {
    const { lines, summary } = collectCase("c", () => {
      checkHard(input, output);
    });
    expect(summary.totalPairs).toBe(1);
    expect(summary.totals.container).toBe(2);
    expect(summary.touch.overlap).toBe(1);
    expect(lines.filter((l) => l["fn"] === "container")).toHaveLength(1);
    expect(lines[0]).toMatchObject({ case: "c", fn: "container", near: ["top:zero", "bottom:zero:touch"], floatAnswer: false, times: 1 });
  });

  it("sets the probe back after an error, and the default probe is undefined", () => {
    expect(predicates.probe).toBeUndefined();
    expect(() =>
      collectCase("c", () => {
        throw new Error("x");
      }),
    ).toThrow("x");
    expect(predicates.probe).toBeUndefined();
  });

  it("sees the edges of a polygon obstacle, and the pack stays byte-equal with the probe", () => {
    const plain = outputHash(packWith("maxrects", TRIANGLE, undefined, 1));
    let probed = "";
    const { summary } = collectCase("t", () => {
      probed = outputHash(packWith("maxrects", TRIANGLE, undefined, 1));
    });
    expect(probed).toBe(plain);
    expect(summary.totals.edgeRange).toBeGreaterThan(0);
    expect(summary.totals.xAt).toBeGreaterThan(0);
  });
});

describe("shards of a dump", () => {
  it("reads <index>/<count>, and refuses a bad shard", () => {
    expect(parseShard("2/8")).toEqual({ index: 2, count: 8 });
    for (const bad of ["8/8", "0/0", "-1/2", "1", "a/2", "1/2/3"]) expect(() => parseShard(bad)).toThrow("A shard is");
  });

  it("gives contiguous blocks that join to the inputs in their order", () => {
    const all = Array.from({ length: 23 }, (_, i) => i);
    for (const count of [1, 2, 3, 8, 23, 30]) {
      const blocks = Array.from({ length: count }, (_, index) => shardInputs(all, { index, count }));
      expect(blocks.flat()).toEqual(all);
      expect(Math.max(...blocks.map((b) => b.length)) - Math.min(...blocks.map((b) => b.length))).toBeLessThanOrEqual(1);
    }
  });

  it("spreads the inputs, so that each shard gets small and large inputs", () => {
    expect(spreadInputs([0, 1, 2, 3, 4, 5, 6], { index: 1, count: 3 })).toEqual([1, 4]);
    // The cost of an input rises with its index. The slowest block has 1.9 times the mean cost, and the slowest spread shard has 1.1 times.
    const all = Array.from({ length: 80 }, (_, i) => i);
    const slowest = (of: typeof spreadInputs): number => Math.max(...Array.from({ length: 8 }, (_, index) => of(all, { index, count: 8 }).reduce((s, x) => s + x, 0))) / (all.reduce((s, x) => s + x, 0) / 8);
    expect(slowest(shardInputs)).toBeGreaterThan(1.8);
    expect(slowest(spreadInputs)).toBeLessThan(1.1);
  });

  it("gives joined shard dumps equal to the dump without shards, also for an entry that skips some inputs", async () => {
    const corpus = parseCorpus(readFileSync(new URL("corpora/smoke-v1.json", import.meta.url), "utf8"), "smoke-v1");
    const ids = pairedInputs(corpus).map((at) => at.id);
    const feed = async function* (lines: readonly string[]): AsyncGenerator<string> {
      yield* lines;
    };
    for (const entry of ["maxrects-bl", "sleator"]) {
      const dump = (shard?: { index: number; count: number }) => {
        const lines: string[] = [];
        const r = dumpPredicates(corpus, [entry], (line) => lines.push(line), shard);
        return { lines, inputs: r.inputs, cases: r.cases };
      };
      const whole = dump();
      const parts = [0, 1, 2].map((index) => dump({ index, count: 3 }));
      expect(whole.lines.length).toBeGreaterThan(0);
      const joined: string[] = [];
      expect(await joinDumps(entry, ids, parts.map((p) => feed(p.lines)), (line) => joined.push(line))).toBe(whole.cases);
      expect(joined).toEqual(whole.lines);
      expect(parts.reduce((s, p) => s + p.inputs, 0)).toBe(whole.inputs);
      // A shard at the place of another shard, and a shard that stopped in a case
      await expect(joinDumps(entry, ids, [parts[1]!, parts[0]!, parts[2]!].map((p) => feed(p.lines)), () => undefined)).rejects.toThrow(/is not at its place/);
    }
    await expect(joinDumps("a", ["x"], [feed(['{"case":"a/x","fn":"orient"}'])], () => undefined)).rejects.toThrow(/middle of a case/);
  });

  it("gives a slow entry its own count of jobs, and refuses a matrix above the limit", () => {
    expect(dumpCells(["rows", "ruin-recreate-skyline-k64"]).map((c) => c.name)).toEqual(["rows", ...[0, 1, 2, 3, 4, 5, 6, 7].map((i) => `ruin-recreate-skyline-k64.s0${i}`)]);
    expect(dumpCells(["rows"], 2)).toEqual([
      { strategy: "rows", shard: "0/2", name: "rows.s00" },
      { strategy: "rows", shard: "1/2", name: "rows.s01" },
    ]);
    for (const id of Object.keys(SLOW_DUMP_SHARDS)) expect(entry(id).id).toBe(id);
    // Each entry in one dump fits in the matrix
    expect(dumpCells(ENTRIES.map((e) => e.id)).length).toBeLessThanOrEqual(256);
    expect(() => dumpCells(ENTRIES.map((e) => e.id), 32)).toThrow(/above the matrix limit of 256/);
    for (const bad of [0, 33, 1.5, Number.NaN]) expect(() => dumpCells(["rows"], bad)).toThrow(RangeError);
  });
});
