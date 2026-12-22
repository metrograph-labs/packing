import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { checkInput, corpus, packWith, toPackInput } from "@mark1russell7/packing";
import { checkHard } from "../src/check.ts";
import { GAPS, KNOBS_CORPUS, KNOBS_FILE, KNOBS_SEEDS, knobsCorpusText, MARGINS } from "./knobs.ts";
import { checkDeclared, parseCorpus, runBench, type BenchEnv } from "./run.ts";

// The corpus pack-knobs-v1 of roadmap item k65: a margin axis and a gap axis. The test reads no time.

const ENV: BenchEnv = { node: "v0.0.0", os: "test", arch: "test", runner: "test", cpu: "test", cpus: 1 };
const file = parseCorpus(readFileSync(KNOBS_FILE, "utf8"), KNOBS_CORPUS);

describe("the corpus pack-knobs-v1", () => {
  it("is the output of its builder, byte for byte", () => {
    expect(readFileSync(KNOBS_FILE, "utf8")).toBe(knobsCorpusText());
  });

  it("has 396 different inputs, 264 with a margin and 264 with a gap", () => {
    const { inputs } = corpus(file.corpus, file.specs);
    expect(new Set(inputs.map((i) => i.hash)).size).toBe(396);
    expect(checkDeclared(file)).toEqual({ order: 0, aspect: 0, "free-size": 252, shaped: 0, margin: 264, gap: 264 });
    expect(inputs.flatMap((i) => checkInput(i))).toEqual([]);
  });

  it("has the same boxes at each point of the two axes, so the points are pairs", () => {
    const { inputs } = corpus(file.corpus, file.specs);
    const points = MARGINS.length * GAPS.length;
    const sizes = (i: (typeof inputs)[number]): string => JSON.stringify([i.container, i.obstacles, i.boxes.map((b) => [b.w, b.h])]);
    for (let at = 0; at < inputs.length; at += points * KNOBS_SEEDS.length) {
      const kind = inputs.slice(at, at + points * KNOBS_SEEDS.length);
      expect(new Set(kind.map(sizes)).size, kind[0]!.family).toBe(KNOBS_SEEDS.length);
    }
  });

  it("packs with no break of a hard rule, and a distance does not raise the fill", () => {
    const { inputs } = corpus(file.corpus, file.specs);
    const fills = new Map<number, number[]>();
    for (const i of inputs) {
      const input = toPackInput(i);
      const output = packWith("skyline", input, undefined, 0);
      expect(Object.values(checkHard(input, output)), i.id).toEqual([0, 0, 0, 0]);
      if (i.family.startsWith("cards.")) {
        const distance = (i.gap ?? 0) + ((i.boxes[0]!.margin as number | undefined) ?? 0);
        fills.set(distance, [...(fills.get(distance) ?? []), output.size.h]);
      }
    }
    const heights = [0, 48].map((d) => fills.get(d)!.reduce((a, b) => a + b, 0) / fills.get(d)!.length);
    expect(heights[1]).toBeGreaterThan(heights[0]!);
  });

  it("gives a run with the counts of the margin and the gap", () => {
    const small = { schema: "layout-corpus/1" as const, corpus: "knobs-smoke", specs: [{ generator: "cards", params: { count: 5 }, knobs: { margin: 4, gap: 2 }, seeds: [1] }] };
    const { run, records, manifest } = runBench({ corpus: small, strategies: ["rows"], repeats: 1, warmup: 0, prediction: "test", env: ENV, clock: () => 0 });
    expect(records.map((r) => r.input)).toEqual(["knobs-smoke/cards.freeHeight.n5.m4.g2/s1"]);
    expect(run.declared).toMatchObject({ margin: 1, gap: 1 });
    expect(manifest.specs[0]!.knobs).toEqual({ margin: 4, gap: 2 });
  });
});
