import { describe, expect, it } from "vitest";
import { packGlobalPlace } from "@mark1russell7/packing";
import { largeStrip, LINK_FAMILIES, linesOf, wirePerLink } from "./global-place.ts";

describe("the bench of the global placement", () => {
  it("gives the same strip for the same seed, with links between two items of the strip", () => {
    for (const family of LINK_FAMILIES) {
      const input = largeStrip(family, 3, 60);
      expect(largeStrip(family, 3, 60)).toEqual(input);
      expect(input.items).toHaveLength(60);
      expect(input.links === undefined).toBe(family === "none");
      for (const { a, b } of input.links ?? []) {
        expect(a).not.toBe(b);
        expect(Math.max(a, b)).toBeLessThan(60);
      }
    }
    // A grid of 8 columns and 8 rows, with 60 of its 64 places.
    expect(largeStrip("grid", 3, 60).links).toHaveLength(52 + 52);
  });

  it("gives the wire length of one link as the placer measures it", () => {
    const input = largeStrip("grid", 4, 49);
    const { output, wire } = packGlobalPlace(input);
    expect(wirePerLink(input, output)).toBeCloseTo(wire / input.links!.length, 6);
    expect(wirePerLink({ ...input, links: [] }, output)).toBeNull();
  });

  it("gives one line for each method, with no hard break, and the global placement has the shortest wires", () => {
    const lines = linesOf("grid", 400, 2, 500, 8);
    expect(lines.map((l) => l.method)).toEqual(["global-place", "maxrects-bl", "maxrects-wire", "skyline"]);
    expect(lines.every((l) => l.breaks === 0 && l.cases === 2 && l.height >= 1)).toBe(true);
    const [first, ...others] = lines;
    for (const other of others) expect(first!.wire!, other.method).toBeLessThan(other.wire! / 2);
  });
});
