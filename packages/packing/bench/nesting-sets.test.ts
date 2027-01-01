import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it, onTestFinished } from "vitest";
import { hashInput } from "../src/index.ts";
import { importSets, NESTING_ARMS, NESTING_SETS, nestingFaults, nestingInput, nestingRow, nestingTable } from "./nesting-sets.ts";
import { PUBLISHED } from "./raster-nofit.ts";

// The files here are made up, in the form of a set file. They have no data of a published set.
type Made = { strip_height: number; items: { demand: number; orientation: { rotation: { angles: number[] } }; shape: { type: string; data: number[][] } }[] };
const piece = (demand: number, data: number[][], angles = [0]) => ({ demand, orientation: { rotation: { angles } }, shape: { type: "simple_polygon", data } });
const made = (): Made => ({
  strip_height: 6,
  items: [piece(4, [[0, 0], [3, 0], [0, 3], [0, 0]]), piece(2, [[1, 1], [4, 1], [4, 3], [1, 3], [1, 1]])],
});
const text = (change: (f: Made) => void = () => {}): string => {
  const file = made();
  change(file);
  return JSON.stringify(file);
};

describe("the reference", () => {
  it("is the table of docs/research/SURVEY.md", () => {
    const survey = readFileSync(new URL("../../../docs/research/SURVEY.md", import.meta.url), "utf8");
    const rows = [...survey.matchAll(/^\| (\w+)(?: \(blaz\))? \| ([\d.]+) \| ([^|]+) \| ([\d.]+) \| ([\d.]+) \|$/gm)];
    const table = Object.fromEntries(rows.map(([, name, before, source, best, mean]) => [name, { before: Number(before), beforeSource: source, best: Number(best), mean: Number(mean) }]));
    expect(Object.keys(table)).toHaveLength(13);
    expect(NESTING_SETS).toEqual(table);
  });

  it("has the means of the raster bench, and each mean is at most the best", () => {
    for (const [name, row] of Object.entries(PUBLISHED)) expect(NESTING_SETS[name]?.mean, name).toBe(row.sparrow);
    expect(Object.entries(NESTING_SETS).filter(([, r]) => r.mean > r.best || r.before > r.best)).toEqual([]);
  });

  it("has a row for each file that the workflow fetches", () => {
    const workflow = readFileSync(new URL("../../../.github/workflows/raster-nofit.yml", import.meta.url), "utf8");
    const names = /for name in ([^;]+); do/.exec(workflow)![1]!.split(" ");
    expect(names).toHaveLength(12);
    expect(names.filter((n) => NESTING_SETS[n] === undefined)).toEqual([]);
    expect(workflow).toContain("bench/nesting-sets.ts --in");
  });
});

describe("the import", () => {
  it("gives an input file of the contract with its source and its hash", () => {
    const { file, turns } = nestingInput("made", text());
    expect(turns).toBe("same");
    expect(file).toMatchObject({ schema: "layout-input/1", id: "esicup-made", set: "esicup-nesting-v1", source: "published:esicup-made", generator: null, container: { w: 6, fixed: "width" } });
    expect(file.boxes.map((b) => b.id)).toEqual(["t0.0", "t0.1", "t0.2", "t0.3", "t1.0", "t1.1"]);
    expect(file.hash).toBe(hashInput(file));
    expect(nestingInput("made", text((f) => (f.items[0]!.demand = 3))).file.hash).not.toBe(file.hash);
  });

  it.each<[string, (f: Made) => void]>([
    ["strip_height is not a number above 0", (f) => (f.strip_height = 0)],
    ["items is not a list with an item", (f) => (f.items = [])],
    ["items[0].demand is not a whole number above 0", (f) => (f.items[0]!.demand = 1.5)],
    ["items[1].orientation.rotation.angles is not a list of numbers", (f) => (f.items[1]!.orientation.rotation.angles = [])],
    ['items[0].shape.type is "polygon", not "simple_polygon"', (f) => (f.items[0]!.shape.type = "polygon")],
    ["items[0].shape.data is not a ring of 3 or more points with its first point again at the end", (f) => (f.items[0]!.shape.data = [[0, 0], [1, 0], [0, 0]])],
    ["items[1].shape.data does not end at its first point", (f) => void f.items[1]!.shape.data.pop()],
    ["items[0].shape.data has no area", (f) => (f.items[0]!.shape.data = [[0, 0], [1, 1], [2, 2], [0, 0]])],
  ])("refuses a file: %s", (fault, change) => {
    expect(nestingFaults(JSON.parse(text(change)))).toEqual([fault]);
    expect(() => nestingInput("bad", text(change))).toThrow(`bad: ${fault}`);
  });
});

describe("the report", () => {
  it("gives each arm a density, with no overlap, and the shape beats the box", () => {
    const set = nestingInput("made", text());
    const rows = NESTING_ARMS.map((arm) => nestingRow(set, arm));
    expect(rows.map((r) => [r.reason, r.crossings, r.reference, r.belowMean])).toEqual(rows.map(() => [null, 0, null, null]));
    expect(rows.every((r) => r.density! > 0 && r.density! <= 100)).toBe(true);
    expect(rows.find((r) => r.arm === "raster-nofit")!.density!).toBeGreaterThan(rows.find((r) => r.arm === "bbox")!.density!);
  });

  it("compares with the mean of Sparrow only when the packer has each turn of the file", () => {
    const same = nestingRow(nestingInput("fu", text()), "bbox");
    expect(same.belowMean).toBeCloseTo(92.24 - same.density!, 9);
    const fewer = nestingRow(nestingInput("fu", text((f) => (f.items[0]!.orientation.rotation.angles = [0, 180]))), "bbox");
    expect(fewer).toMatchObject({ turns: "fewer", belowMean: null, reference: NESTING_SETS["fu"] });
  });

  it("gives the reason when an arm refuses a set or leaves out a piece", () => {
    const many = nestingRow(nestingInput("made", text((f) => (f.items[0]!.demand = 300))), "raster-nofit");
    expect(many.density).toBeNull();
    expect(many.reason).toMatch(/256/);
    const wide = nestingRow(nestingInput("made", text((f) => (f.strip_height = 2.5))), "bbox");
    expect(wide).toMatchObject({ density: null, reason: expect.stringMatching(/have no place$/) });
  });

  it("writes the inputs, the manifest with the hash of each source and the report", () => {
    const dir = mkdtempSync(join(tmpdir(), "nesting-"));
    onTestFinished(() => rmSync(dir, { recursive: true, force: true }));
    const [from, to] = [join(dir, "in"), join(dir, "out")];
    mkdirSync(from);
    expect(() => importSets(from, to)).toThrow("has no .json file");
    writeFileSync(join(from, "fu.json"), text());
    const rows = importSets(from, to, ["bbox"]);
    expect(readdirSync(to).sort()).toEqual(["inputs", "manifest.json", "report.json", "report.md"]);
    const manifest = JSON.parse(readFileSync(join(to, "manifest.json"), "utf8")) as { missing: string[]; inputs: { id: string; sourceSha256: string }[] };
    expect(manifest.missing).toHaveLength(12);
    expect(manifest.inputs).toMatchObject([{ id: "esicup-fu", items: 6, sourceSha256: expect.stringMatching(/^[0-9a-f]{64}$/) }]);
    expect(readFileSync(join(to, "report.md"), "utf8")).toBe(nestingTable(rows));
  });
});
