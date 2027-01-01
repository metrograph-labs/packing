// The bench of the physical passes: its directions of effect, on few seeds.
import { describe, expect, it } from "vitest";
import { compactRows, refineRows } from "./physical.ts";

describe("the bench of the physical passes", () => {
  it("gives rows with no hard rule break, and each pass moves the boxes", () => {
    const rows = refineRows(4);
    expect(rows.map((r) => r.breaks)).toEqual(rows.map(() => 0));
    expect(rows[0]).toMatchObject({ pass: "start", shift: 0 });
    for (const r of rows.slice(1)) expect([r.pass, r.shift > 0]).toEqual([r.pass, true]);
    const at = (pass: string): (typeof rows)[number] => rows.find((r) => r.pass === pass)!;
    expect(at("repulsion").clearance).toBeGreaterThan(at("start").clearance);
    expect(at("vpsc").clearance).toBeGreaterThan(at("start").clearance);
  });

  it("gives the exact compaction the least height", () => {
    const rows = compactRows(4);
    expect(rows.map((r) => r.breaks)).toEqual(rows.map(() => 0));
    expect(rows.find((r) => r.direction === "exact")!.height).toBeLessThanOrEqual(rows.find((r) => r.direction === "left-up")!.height);
  });
});
