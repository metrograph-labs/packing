import { describe, expect, it } from "vitest";
import { freshInputs, heldOutSpecs, packScored, ratioOf, scoreOf } from "../bench/gp-score.ts";
import { evolvedTreeScore, packWith } from "./index.ts";

/** Strips with seeds that no search and no choice read. */
const strips = freshInputs(heldOutSpecs(), 9000, 200, 80);

describe("evolvedTreeScore", () => {
  it("gives the layouts of the tree that the genetic programming chose", () => {
    const tree = scoreOf(["min", "bw", ["+", ["+", "lw", "lw"], ["+", ["+", ["+", "lw", "lw"], "lw"], "lw"]]]);
    for (const input of strips.slice(0, 40)) expect(packScored(input, evolvedTreeScore).placements).toEqual(packScored(input, tree).placements);
  });

  it("makes strips with a lower mean height than the rule bl, the best fixed rule on these strips", () => {
    const sum = (ratios: readonly number[]): number => ratios.reduce((a, b) => a + b, 0);
    const chosen = sum(strips.map((input) => ratioOf(input, packScored(input, evolvedTreeScore))));
    expect(chosen).toBeLessThan(sum(strips.map((input) => ratioOf(input, packWith("maxrects", input, { rule: "bl" })))));
  });
});
