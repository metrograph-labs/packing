import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { packWith, type PackInput } from "../src/index.ts";
import { fillOf } from "../src/measures.ts";
import { parseSlopeGate, slopeLimit, slopeMarkdown, slopeVerdicts, type SlopeGate } from "./skyline-gate.ts";
import { baseLines, coarsePack, coarseUnit, entryArms, logSlope, restoreCells, scaleInput, widthLines, widthShare, type WidthRow } from "./skyline-width.ts";

/** This function makes one row of an arm with a time that grows by a power of the scale. */
function row(scale: number, seed: number, power: number): WidthRow {
  return { form: "freeArea", sizes: "uniform", count: 100, scale, seed, arm: "a", ms: 2 * seed * scale ** power, runs: 5, fill: 0.9, widths: 0 };
}

describe("the read of the time against the width", () => {
  it("scales the sizes of the items and of the container, and not the aspect", () => {
    const scaled = scaleInput({ container: { fixed: "width", w: 10, aspect: 2 }, items: [{ id: "a", w: 3, h: 4 }] }, 4);
    expect(scaled.container).toEqual({ fixed: "width", w: 40, aspect: 2 });
    expect(scaled.items).toEqual([{ id: "a", w: 12, h: 16 }]);
  });

  it("refuses an input with a part that it does not scale", () => {
    expect(() => scaleInput({ container: { fixed: "none" }, items: [], gap: 1 }, 2)).toThrow(RangeError);
    const margin = { id: "a", w: 1, h: 1, margin: 1 } as Parameters<typeof scaleInput>[0]["items"][number];
    expect(() => scaleInput({ container: { fixed: "none" }, items: [margin] }, 2)).toThrow(RangeError);
  });

  it("reads the slope of a known power, and 0 for a flat arm", () => {
    expect(logSlope(5, 5 * 64, 1, 64)).toBeCloseTo(1);
    expect(logSlope(5, 5, 1, 64)).toBeCloseTo(0);
  });

  it("gives all of the time to the width on a line through 0, and none on a flat line", () => {
    expect(widthShare(2, 128, 1, 64)).toBeCloseTo(1);
    expect(widthShare(5, 5, 1, 64)).toBe(0);
    expect(widthShare(5, 4, 1, 64)).toBe(0);
  });

  it("reads only the scales with a row for each seed", () => {
    const seeds = [1, 2, 3];
    const rows = [...seeds.flatMap((seed) => [row(1, seed, 1), row(4, seed, 1)]), row(16, 1, 1)];
    const [line] = widthLines(rows, seeds);
    expect(line!.largest).toBe(4);
    expect(line!.slope.median).toBeCloseTo(1);
    expect(line!.ms["16"]).toBe(32);
  });

  it("gives no line with fewer than 2 full scales", () => {
    expect(widthLines([row(1, 1, 1)], [1, 2])).toEqual([]);
  });

  it("gives the median of the fill and of the tried widths at each scale", () => {
    const seeds = [1, 2, 3];
    const rows = seeds.flatMap((seed) => [{ ...row(1, seed, 1), fill: 0.5 + seed / 10, widths: 40 + seed }, { ...row(4, seed, 1), widths: 70 }]);
    const [line] = widthLines(rows, seeds);
    expect(line!.fill["1"]).toBeCloseTo(0.7);
    expect(line!.widths).toEqual({ "1": 42, "4": 70 });
  });

  it("reads the time over the base per seed, at scale 1 only", () => {
    const rows = [1, 2, 3].flatMap((seed) => [
      { ...row(1, seed, 1), arm: "base", ms: 10 },
      { ...row(1, seed, 1), arm: "new", ms: 10 + seed },
      { ...row(4, seed, 1), arm: "new", ms: 1000 },
    ]);
    expect(baseLines(rows, "new", "base")).toEqual([{ form: "freeArea", sizes: "uniform", count: 100, ratio: 1.2 }]);
    expect(baseLines(rows, "new", "absent")).toEqual([]);
  });
});

describe("entryArms", () => {
  it("gives an arm for each entry, with the pack of the runner", () => {
    expect(entryArms(["anneal-skyline-k16", "bbox-skyline"])).toEqual([
      { name: "anneal-skyline-k16", entry: "anneal-skyline-k16" },
      { name: "bbox-skyline", entry: "bbox-skyline" },
    ]);
  });
});

describe("the gate on the slope", () => {
  const text = readFileSync(join(import.meta.dirname, "gates", "skyline-width.json"), "utf8");
  const gate = parseSlopeGate(text);
  /** This function gives a read of the arm `skyline` where the time grows by the power of the scale that a cell gives. */
  const readOf = (power: (cell: SlopeGate["cells"][number]) => number, scales = [1, 64]): WidthRow[] =>
    gate.cells.flatMap((cell) => scales.map((scale) => ({ ...row(scale, 1, power(cell)), form: cell.form, sizes: cell.sizes, count: cell.count, arm: "skyline" })));
  const counts = [10, 100, 1000];
  const breaks = (rows: readonly WidthRow[]): number => slopeVerdicts(gate, widthLines(rows, [1]), counts).filter((v) => !v.holds).length;

  it("has 12 cells, each with a limit from the same CI runs and under the slope of the cells", () => {
    expect(gate.cells.length).toBe(12);
    expect(gate.runs.length).toBeGreaterThanOrEqual(5);
    // In these runs, the arm `skyline-mw` read each cell. Its lowest slope over them is 0.54
    for (const cell of gate.cells) expect(cell.max, JSON.stringify(cell)).toBeLessThan(0.5);
  });

  it("holds for the slopes of each run and for a flat time, and breaks for a time that grows with the width", () => {
    for (const at of gate.runs.keys()) expect(breaks(readOf((cell) => cell.values[at]!)), gate.runs[at]).toBe(0);
    expect(breaks(readOf(() => 0))).toBe(0);
    expect(breaks(readOf(() => 0.54))).toBe(12);
    expect(breaks(readOf((cell) => (cell.count === 1000 && cell.form === "freeArea" ? 0.1 : 0)))).toBe(2);
  });

  it("breaks for a cell with no line to the largest scale", () => {
    expect(breaks(readOf(() => 0).slice(2))).toBe(1);
    expect(breaks(readOf(() => 0, [1, 16]))).toBe(12);
    const verdicts = slopeVerdicts(gate, [], [100]);
    expect(verdicts.length).toBe(4);
    expect(slopeMarkdown(gate, verdicts)).toContain("4 of 4 cells are over their limit");
    expect(() => slopeVerdicts(gate, [], [7])).toThrow("no count of the gate");
  });

  it("takes the limit only from its runs", () => {
    expect(slopeLimit([0.1, 0.02, 0.05])).toEqual({ max: 0.19, worst: 0.1, spread: 0.08 });
    expect(slopeLimit([-0.3, -0.18])).toEqual({ max: 0.13, worst: -0.18, spread: 0.12 });
    const raised = { ...gate, cells: gate.cells.map((c, i) => (i === 0 ? { ...c, max: 2 } : c)) };
    expect(() => parseSlopeGate(JSON.stringify(raised))).toThrow("worst value plus its spread");
    const few = { ...gate, runs: gate.runs.slice(0, 4), cells: gate.cells.map((c) => ({ ...c, values: c.values.slice(0, 4) })) };
    expect(() => parseSlopeGate(JSON.stringify(few))).toThrow("needs 5 CI runs");
  });

  it("has a fault that reads each cell and gives the same output", () => {
    const input: PackInput = { container: { fixed: "width", w: 900 }, items: Array.from({ length: 80 }, (_, i) => ({ id: String(i), w: 20 + (i * 37) % 120, h: 10 + (i * 23) % 90 })) };
    const place = (): unknown => [{}, { wasteMap: true }].map((options) => packWith("skyline", input, options).placements);
    const clean = place();
    const undo = restoreCells();
    try {
      expect(place()).toEqual(clean);
    } finally {
      undo();
    }
  });
});

describe("the control of the read", () => {
  const input: PackInput = {
    container: { fixed: "width", w: 2000 },
    items: Array.from({ length: 60 }, (_, i) => ({ id: String(i), w: 37 + (i * 41) % 200, h: 23 + (i * 29) % 150 })),
  };

  it("keeps the count of cells when the input scales", () => {
    const small = coarseUnit(input);
    expect(coarseUnit(scaleInput(input, 64)) / small).toBeCloseTo(64);
  });

  it("gives each item a place and a worse fill than the entry that it copies", () => {
    const output = coarsePack(input, 1);
    expect(output.placements.length).toBe(input.items.length);
    expect(fillOf(input, output)).toBeLessThan(fillOf(input, packWith("skyline", input, undefined, 1)));
  });
});
