import { describe, expect, it } from "vitest";
import type { PackInput, PackOutput } from "./contract.ts";
import { asFallback, ownLayout } from "./fallback.ts";
import { FORCE_MAX_BOXES, FORCE_STAGE } from "./force.ts";
import { transposeOutput } from "./frame.ts";
import { packWith } from "./registry.ts";
import { RELAX_STAGE } from "./relax.ts";

/** This function gives an input of `n` boxes of 4 by 4 in a fixed container of 40 by `h`. */
const boxes = (n: number, h: number, more: Partial<PackInput["items"][number]> = {}): PackInput => ({
  container: { w: 40, h, fixed: "size" },
  items: Array.from({ length: n }, (_, i) => ({ id: `b${i}`, w: 4, h: 4, ...more })),
});

describe("the fallback of an output", () => {
  it("is not there when force and relax give their own layout", () => {
    for (const id of ["force", "relax"]) expect(packWith(id, boxes(20, 60)), id).not.toHaveProperty("fallback");
  });

  it("is not there when the options ask for no change", () => {
    expect(packWith("force", boxes(20, 60), { iterations: 0 })).not.toHaveProperty("fallback");
    expect(packWith("relax", boxes(20, 60), { strength: 0 })).not.toHaveProperty("fallback");
  });

  it("names the member and the cap of force", () => {
    const input = boxes(FORCE_MAX_BOXES + 1, 2000);
    const out = packWith("force", input, { member: "rows" });
    expect(out.fallback).toEqual({ from: "force", to: "rows", reason: "cap" });
    expect(out.placements).toEqual(packWith("rows", input).placements);
    expect(out.trace?.find((t) => t.id === FORCE_STAGE)?.measures).toMatchObject({ "force.fallback": 1, "force.capped": 1 });
  });

  it("names the default member and the cap of relax", () => {
    // Each box is as wide as the container, so each pair needs one constraint on the height
    const input: PackInput = { container: { w: 4, h: 4000, fixed: "size" }, items: boxes(650, 1).items };
    const out = packWith("relax", input);
    expect(out.fallback).toEqual({ from: "relax", to: "maxrects", reason: "cap" });
    expect(out.trace?.find((t) => t.id === RELAX_STAGE)?.measures).toMatchObject({ "relax.fallback": 1 });
  });

  it("tells a start with no box that can move", () => {
    const input: PackInput = { container: { w: 40, h: 40, fixed: "size" }, items: [{ id: "a", w: 4, h: 4, x: 3, y: 3, locked: true }] };
    for (const id of ["force", "relax"]) expect(packWith(id, input).fallback, id).toEqual({ from: id, to: "maxrects", reason: "start" });
  });
});

describe("asFallback and ownLayout", () => {
  const base: PackOutput = { placements: [], overflow: [], size: { w: 1, h: 2 }, moved: [] };

  it("names the strategy at the end of a chain of fallbacks", () => {
    const inner = asFallback("relax", "rows", base, "no-layout");
    expect(asFallback("force", "relax", inner, "hard-breaks").fallback).toEqual({ from: "force", to: "rows", reason: "hard-breaks" });
  });

  it("drops the fallback of the member from a new layout, and keeps an output without one", () => {
    expect(ownLayout(asFallback("relax", "rows", base, "cap"))).toEqual(base);
    expect(ownLayout(base)).toBe(base);
  });

  it("keeps the fallback when the axes change", () => {
    expect(transposeOutput(asFallback("relax", "rows", base, "cap")).fallback).toEqual({ from: "relax", to: "rows", reason: "cap" });
  });
});
