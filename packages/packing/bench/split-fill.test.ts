import { describe, expect, it } from "vitest";
import { cellOf, SPLITS } from "../src/index.ts";
import { readFill, readInputs } from "./split-fill.ts";

// The read of roadmap items k41 and k42.

describe("the fill read of the split", () => {
  it("gives inputs with rectangle obstacles only", () => {
    const inputs = readInputs(2, 20);
    expect(inputs.length).toBeGreaterThan(0);
    for (const input of inputs) {
      expect(cellOf(input).containerShape).toBe("rect");
      expect((input.obstacles ?? []).length).toBeGreaterThan(0);
    }
  });

  it("gives one line for each placement and each split, with no hard rule break", () => {
    const rows = readFill(readInputs(1, 20));
    const names = ["skyline", "maxrects", "rows", "shelf"].flatMap((place) => Object.keys(SPLITS).map((split) => `${place} ${split}`));
    expect(rows.map((r) => `${r.place} ${r.split}`)).toEqual(names);
    for (const r of rows) {
      expect(r.breaks, `${r.place} ${r.split}`).toBe(0);
      expect(r.fill).toBeGreaterThan(0);
    }
    const parts = new Map(rows.map((r) => [r.split, r.parts]));
    expect(parts.get("one-region")).toBe(1);
    expect(parts.get("cells")).toBeGreaterThanOrEqual(Math.max(parts.get("slabs")!, parts.get("maximal-rects")!, parts.get("obstacle-cuts")!));
  });
});
