// The bench of the front chain, on few circles.
import { describe, expect, it } from "vitest";
import { drawnCircles, FRONT_CHAIN_FAMILIES, frontChainRow } from "./front-chain.ts";

describe("the bench of the front chain", () => {
  it("gives a row for each family with no overlap, and the front chain is not denser than the search by much", () => {
    for (const family of FRONT_CHAIN_FAMILIES) {
      const row = frontChainRow(family, 10, 2, 16);
      expect(row).toMatchObject({ family, n: 10, inputs: family === "drawn" ? 2 : 1, breaks: 0 });
      expect(row.radius.radius).toBeGreaterThan(0.9);
      expect(row.density.radius).toBeLessThan(1);
    }
  });

  it("draws the same circles for the same seed", () => {
    expect(drawnCircles(5, 1)).toEqual(drawnCircles(5, 1));
    expect(drawnCircles(5, 1)).not.toEqual(drawnCircles(5, 2));
  });
});
