import { describe, expect, it } from "vitest";
import { PHI_ARMS, phiPair, phiRows, type PhiRow, type PhiSet } from "./phi-nlp.ts";

const row = (input: string, arm: PhiRow["arm"], density: number): PhiRow => ({ set: "nest", input, arm, density, crossings: 0, overflow: 0, ms: 1 });

describe("phi-nlp bench (k99)", () => {
  it("gives a row for each arm of a set, with a density, no crossing and no overflow", () => {
    for (const set of Object.keys(PHI_ARMS) as PhiSet[]) {
      const rows = phiRows(set, 2, 10, { starts: 4, trials: 4 });
      expect(rows.map((r) => r.arm)).toEqual([...PHI_ARMS[set]]);
      for (const r of rows) {
        expect(r.density, r.arm).toBeGreaterThan(0);
        expect(r.density, r.arm).toBeLessThanOrEqual(100);
        expect(r.crossings, r.arm).toBe(0);
        expect(r.overflow, r.arm).toBe(0);
      }
    }
  });

  it("pairs the rows of phi-nlp with the rows of one arm by their input", () => {
    const rows = [row("a", "phi-nlp", 60), row("a", "bbox", 50), row("b", "phi-nlp", 55), row("b", "bbox", 60), row("c", "bbox", 1)];
    expect(phiPair(rows, "nest", "bbox")).toMatchObject({ pairs: 2, phi: 57.5, other: 55, points: 2.5, wins: 1, losses: 1, p: 1 });
  });
});
