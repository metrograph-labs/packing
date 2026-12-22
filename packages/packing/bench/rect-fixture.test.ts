import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { corpus, packWith, toPackInput, type CorpusSpec } from "@mark1russell7/packing";
import { outputHash } from "./run.ts";

// The rect fixture of roadmap item k37. It holds the `outputHash` of `rows`, `shelf` and `skyline` on each input with a
// rectangle container, from the code before the container layer. Do not write this file again: a change of a hash is a
// change of the rectangle results.
// The file rect-hashes-open-row.json has the outputs of `shelf` that a later change of the open row moved, with the reason. Each
// one places the same area as before or more.

interface RectFixture {
  sets: { corpus: string; specs: CorpusSpec[] }[];
  hashes: Record<string, Record<string, string>>;
}

interface MovedOutputs {
  shelf: Record<string, { hash: string; areaBefore: number }>;
}

const moved = JSON.parse(readFileSync(join(import.meta.dirname, "fixtures", "rect-hashes-open-row.json"), "utf8")) as MovedOutputs;
const fixture = JSON.parse(readFileSync(join(import.meta.dirname, "fixtures", "rect-hashes.json"), "utf8")) as RectFixture;
const files = new Map(fixture.sets.flatMap((set) => corpus(set.corpus, set.specs).inputs.map((file) => [file.id, file] as const)));

/**
 * The outputs that a declared fix changed, each with its new hash. The file of the fixture keeps the old hashes.
 * The size search no longer rounds a width to a whole number. The area of s1 is 2.5 percent smaller, and the area of s3 is 0.08 percent larger.
 */
const DECLARED: Record<string, Record<string, string>> = {
  skyline: {
    "rect-fixture-v1/rect-grid.freeAspect.rect.none.uniform.n100/s1": "9e6df85100f98e1c",
    "rect-fixture-v1/rect-grid.freeAspect.rect.none.uniform.n100/s3": "0e7b4550aa3987ec",
  },
};

describe("the rect fixture", () => {
  it("declares only changes of a hash in the fixture", () => {
    for (const [strategy, own] of Object.entries(DECLARED)) {
      for (const [id, hash] of Object.entries(own)) {
        expect(fixture.hashes[strategy]?.[id], id).toBeDefined();
        expect(fixture.hashes[strategy]![id], id).not.toBe(hash);
      }
    }
  });


  it("has each input of its hashes, and each input has a rectangle container", () => {
    for (const own of Object.values(fixture.hashes)) for (const id of Object.keys(own)) expect(files.has(id), id).toBe(true);
    for (const set of fixture.sets) for (const e of corpus(set.corpus, set.specs).manifest.inputs) expect(e.cell.containerShape, e.id).toBe("rect");
  });

  for (const [strategy, own] of Object.entries(fixture.hashes)) {
    it(`keeps each output of ${strategy} (${Object.keys(own).length} inputs)`, () => {
      const changed: string[] = [];
      for (const [id, hash] of Object.entries(own)) {
        if (strategy === "shelf" && moved.shelf[id] !== undefined) continue;
        const file = files.get(id)!;
        if (outputHash(packWith(strategy, toPackInput(file), undefined, file.seed)) !== (DECLARED[strategy]?.[id] ?? hash)) changed.push(id);
      }
      expect(changed).toEqual([]);
    });
  }

  it("gives the 25 moved outputs of shelf, and each one places the area of before or more", () => {
    const ids = Object.keys(moved.shelf);
    expect(ids).toHaveLength(25);
    for (const id of ids) {
      const { hash, areaBefore } = moved.shelf[id]!;
      const file = files.get(id)!;
      const input = toPackInput(file);
      const output = packWith("shelf", input, undefined, file.seed);
      const area = new Map(input.items.map((item) => [item.id, item.w * item.h]));
      expect(hash, id).not.toBe(fixture.hashes["shelf"]![id]);
      expect(outputHash(output), id).toBe(hash);
      expect(output.placements.reduce((sum, p) => sum + area.get(p.id)!, 0), id).toBeGreaterThanOrEqual(areaBefore);
    }
  });
});
