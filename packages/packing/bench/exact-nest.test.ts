import { describe, expect, it } from "vitest";
import { NEST_ARMS, nestFamily, nestLines, nestTables } from "./exact-nest.ts";

describe("the bench of the exact nest", () => {
  it("gives the same input for the same seed, with the count of polygons", () => {
    expect(nestFamily(3, 7)).toEqual(nestFamily(3, 7));
    expect(nestFamily(3, 7)).not.toEqual(nestFamily(4, 7));
    expect(nestFamily(3, 7).items.map((i) => i.shape?.kind)).toEqual(Array.from({ length: 7 }, () => "polygon"));
  });

  it("proves each small input, and no pack on the dots is under the optimum", () => {
    const { lines, work } = nestLines(5, 8, 12);
    expect(work).toMatchObject({ n: 5, inputs: 8, proved: 8 });
    expect(lines.map((l) => l.arm)).toEqual([...NEST_ARMS]);
    for (const l of lines) expect(l.breaks, l.arm).toBe(0);
    // The gate of the baseline: the raster uses the same dots, so a gap below 0 is a fault of the exact search.
    const raster = lines.find((l) => l.arm === "raster-nofit")!;
    expect(raster.low).toBeGreaterThanOrEqual(0);
    // The boxes of the polygons waste space, so the pack of the boxes has a gap that the bench can see.
    expect(lines.find((l) => l.arm === "bbox")!.gap).toBeGreaterThan(raster.gap);
    expect(nestTables(lines, [work]).split("\n")).toHaveLength(2 + lines.length + 1 + 2 + 1);
  });
});
