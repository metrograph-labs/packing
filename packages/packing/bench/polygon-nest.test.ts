import { describe, expect, it } from "vitest";
import { NEST_ARMS, nestPair, nestRows, type NestRow } from "./polygon-nest.ts";

const row = (input: string, arm: NestRow["arm"], density: number): NestRow => ({ input, arm, density, overlaps: 0, overflow: 0, ms: 1 });

describe("polygon-nest bench (k95, k96)", () => {
  it("gives a row for each arm, with a density, no overlap and no overflow", () => {
    const rows = nestRows(2, 8, { trials: 4, passes: 10 });
    expect(rows.map((r) => r.arm)).toEqual([...NEST_ARMS]);
    for (const r of rows) {
      expect(r.density, r.arm).toBeGreaterThan(0);
      expect(r.density, r.arm).toBeLessThanOrEqual(100);
      expect(r.overlaps, r.arm).toBe(0);
      expect(r.overflow, r.arm).toBe(0);
    }
  });

  it("pairs the rows of two arms by their input", () => {
    const rows = [row("a", "polygon-blf", 60), row("a", "bbox", 50), row("b", "polygon-blf", 55), row("b", "bbox", 60), row("c", "bbox", 1)];
    expect(nestPair(rows, "polygon-blf", "bbox")).toMatchObject({ pairs: 2, mean: 57.5, other: 55, points: 2.5, wins: 1, losses: 1, p: 1 });
  });
});
