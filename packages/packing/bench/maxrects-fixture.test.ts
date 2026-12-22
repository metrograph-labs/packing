import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { corpus, packWith, toPackInput, type CorpusSpec } from "@mark1russell7/packing";
import { outputHash } from "./run.ts";

// The maxrects fixture of roadmap item k64. It holds the `outputHash` of each rule of `maxrects` and of `portfolio` on each
// input of `smoke-v1`, `pack-holdout-v1` and `pack-screen-v1`, from the code before the speedup (commit f496743).
// Do not write this file again: a change of a hash is a change of the results of `maxrects`.
// The test packs 1840 inputs 8 times. Thus its checks of the hashes start only in CI, where the variable `CI` is set.

/**
 * The outputs of `portfolio` that a change of its members moved on 2026-12-22: `rows` and `shelf` keep the open row of a fixed size, so
 * another member wins. Each one places the same area as before, and `circle.edge` places 5.6 % more. No output of `maxrects` moved.
 */
const TOUCHING = { "pack-holdout-v1/rect-grid.fixed.ellipse.touching.heavyTail.n10/s7": "7a409486ea2f1603" };
const ALL_MEMBERS = {
  ...TOUCHING,
  "pack-screen-v1/rect-grid.fixed.circle.edge.heavyTail.n10/s4": "d276ac27d4faa21b",
  "pack-screen-v1/rect-grid.fixed.ellipse.scattered.heavyTail.n10/s5": "a0fbf48db3c0cafa",
  "pack-screen-v1/rect-grid.fixed.ellipse.corridors.heavyTail.n10/s4": "db735c4ae77c3a00",
  "pack-screen-v1/rect-grid.fixed.ellipse.edge.heavyTail.n10/s3": "639189bd9e3e7225",
};
const MOVED: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  portfolio: ALL_MEMBERS,
  "portfolio-k3": ALL_MEMBERS,
  "portfolio-k2": { ...TOUCHING, "pack-screen-v1/rect-grid.fixed.rect.corridors.heavyTail.n10/s5": "f16f3baed2a924d2" },
};

interface MaxRectsFixture {
  commit: string;
  sets: { corpus: string; specs: CorpusSpec[] }[];
  entries: Record<string, { strategy: string; options: Record<string, unknown> }>;
  inputs: string[];
  hashes: Record<string, string[]>;
}

const fixture = JSON.parse(readFileSync(join(import.meta.dirname, "fixtures", "maxrects-hashes.json"), "utf8")) as MaxRectsFixture;
const inCi = (process.env["CI"] ?? "") !== "";

describe("the maxrects fixture", () => {
  it("has one hash for each input and each entry", () => {
    expect(Object.keys(fixture.hashes)).toEqual(Object.keys(fixture.entries));
    for (const own of Object.values(fixture.hashes)) expect(own.length).toBe(fixture.inputs.length);
  });

  describe.runIf(inCi)("in CI", () => {
    const files = fixture.sets.flatMap((set) => corpus(set.corpus, set.specs).inputs);

    it("has each input of the three corpora, in the order of the corpora", () => {
      expect(files.map((file) => file.id)).toEqual(fixture.inputs);
    });

    for (const [id, e] of Object.entries(fixture.entries)) {
      it(`keeps each output of ${id} (${fixture.inputs.length} inputs)`, { timeout: 900_000 }, () => {
        const own = fixture.hashes[id]!;
        const changed: Record<string, string> = {};
        files.forEach((file, i) => {
          let hash: string;
          try {
            hash = outputHash(packWith(e.strategy, toPackInput(file), e.options, file.seed));
          } catch (error) {
            hash = `throws ${(error as Error).name}`;
          }
          if (hash !== own[i]) changed[file.id] = hash;
        });
        expect(changed).toEqual(MOVED[id] ?? {});
      });
    }
  });
});
