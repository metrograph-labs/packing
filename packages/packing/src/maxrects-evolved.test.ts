import { readFileSync } from "node:fs";
import { join } from "node:path";
import { stepRandom } from "@mark1russell7/layout-contract";
import { mean } from "@mark1russell7/rigor-statistics";
import { describe, expect, it } from "vitest";
import { freshInputs, heldOutSpecs, packScored, ratioOf } from "../bench/gp-score.ts";
import { codeScore, parseCode, programsOf } from "../bench/llm-score.ts";
import { evolvedProgramScore, evolvedTreeScore, packMaxRectsEvolved, packWith, type MaxRectsScore } from "./index.ts";

/** The program of the seventh round that the validation strips chose. */
const { replies } = JSON.parse(readFileSync(join(import.meta.dirname, "..", "bench", "fixtures", "llm-score.json"), "utf8")) as { replies: string[] };
const PROGRAM = programsOf(replies[6]!)[4]!;

/** Strips with seeds that no search and no choice read. */
const strips = freshInputs(heldOutSpecs(), 9000, 200, 80);
const meanOf = (score: MaxRectsScore): number => mean(strips.map((input) => ratioOf(input, packScored(input, score))));

describe("the score of the program", () => {
  it("gives the values of the program that the loop chose", () => {
    const r = stepRandom(1, "maxrects-evolved.test");
    const program = codeScore(parseCode(PROGRAM));
    for (let i = 0; i < 2000; i++) {
      const at = Array.from({ length: 7 }, () => Math.floor(100 * r()) / 4 + 0.25);
      const args = [...at, 40] as unknown as Parameters<MaxRectsScore>;
      expect(evolvedProgramScore(...args)).toBe(program(...args));
    }
  });

  it("makes strips with a lower mean height than the rule bl, the best fixed rule on these strips", () => {
    const rule = strips.reduce((sum, input) => sum + ratioOf(input, packWith("maxrects", input, { rule: "bl" })), 0) / strips.length;
    expect(meanOf(evolvedProgramScore)).toBeLessThan(rule);
  });
});

describe("packMaxRectsEvolved", () => {
  it("packs with the score of its option, and `program` is the default", () => {
    const input = strips[0]!;
    expect(packMaxRectsEvolved(input).placements).toEqual(packScored(input, evolvedProgramScore).placements);
    expect(packMaxRectsEvolved(input, { score: "tree" }).placements).toEqual(packScored(input, evolvedTreeScore).placements);
  });

  it("has the count of the splits in its trace", () => {
    const { trace } = packMaxRectsEvolved(strips[0]!);
    expect(trace?.some((stage) => (stage.measures?.["move.split"] ?? 0) > 0)).toBe(true);
  });

  it("refuses another container size and an unknown score", () => {
    expect(() => packMaxRectsEvolved({ container: { fixed: "none" }, items: [] })).toThrow(RangeError);
    expect(() => packMaxRectsEvolved(strips[0]!, { score: "none" as never })).toThrow(/does not know the score/);
  });
});
