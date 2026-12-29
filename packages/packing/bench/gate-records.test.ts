import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { gateRecordMargin, gateRecordOutcome, readGateRecord } from "@mark1russell7/rigor-bench";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { runCase } from "./gate-flip.ts";
import { ENTRIES_CASE, keepGateRecord, pageCases, RECORD_DIR, sizeCases, slopeCases, timeGateCases } from "./gate-records.ts";
import { PAGE_WEIGHT_SCHEMA, pageWeightMain, pageWeightVerdict, type PageWeightGate } from "./page-weight.ts";
import { sizeCoverage, sizeVerdict, type SizeEntry } from "./size-gate.ts";
import type { SlopeCell } from "./skyline-gate.ts";
import type { GateLine } from "./time-gate.ts";

let dir = "";
beforeEach(() => void (dir = mkdtempSync(join(tmpdir(), "gate-records-"))));
afterEach(() => {
  vi.unstubAllEnvs();
  rmSync(dir, { recursive: true, force: true });
});

const line = (over: Partial<GateLine>): GateLine => ({ measure: "sum-median", value: 1.3, max: 1.45, pass: true, ...over });
const noise = (value: number): GateLine => line({ measure: "aa.noise", value, max: 0.09, pass: value <= 0.09 });

describe("timeGateCases", () => {
  it("gives each measure with a limit, and no report", () => {
    const cases = timeGateCases({ verdict: "pass", refused: [], lines: [noise(0.02), line({}), line({ steady: true, max: null })] });
    expect(cases).toEqual([
      { case: "aa.noise", outcome: "within", value: 0.02, limit: 0.09, unit: "ratio" },
      { case: "sum-median", outcome: "within", value: 1.3, limit: 1.45, unit: "ratio" },
    ]);
  });

  it("gives no value for a measure that the report does not have", () => {
    const cases = timeGateCases({ verdict: "fail", refused: [], lines: [line({ value: Number.NaN, pass: false })] });
    expect(cases).toEqual([{ case: "sum-median", outcome: "beyond", limit: 1.45, unit: "ratio" }]);
  });

  it("gives the outcome of the gate for each verdict", () => {
    const outcome = (...args: Parameters<typeof timeGateCases>): string => gateRecordOutcome(timeGateCases(...args));
    expect(outcome({ verdict: "pass", refused: [], lines: [noise(0.02), line({})] })).toBe("pass");
    expect(outcome({ verdict: "fail", refused: [], lines: [noise(0.02), line({ value: 1.5, pass: false })] })).toBe("block");
    // A noisy first run decides nothing. A noisy second run fails the gate
    expect(outcome({ verdict: "cannot-decide", refused: [], lines: [noise(0.2), line({})] })).toBe("no read");
    expect(outcome({ verdict: "fail", refused: [], lines: [noise(0.2), line({})] })).toBe("block");
    expect(outcome({ verdict: "fail", refused: ["the report has no A/A arm"], lines: [] })).toBe("block");
  });
});

const entry = (specifier: string): SizeEntry => ({ specifier, file: `build/${specifier}.js`, import: "f", measured: 1000, budget: 2048 });

describe("the cases of the gates on bytes", () => {
  const read = (bytes: number, exports: Record<string, string> = { a: "build/a.js" }) =>
    sizeCases(sizeVerdict([entry("a")], [{ specifier: "a", raw: 1, gzip: bytes }], sizeCoverage([entry("a")], exports)));

  it("gives the bytes and the budget of each entry", () => {
    expect(read(1000)).toEqual([{ case: "a", outcome: "within", value: 1000, limit: 2048, unit: "bytes" }]);
    expect(read(3000)).toEqual([{ case: "a", outcome: "beyond", value: 3000, limit: 2048, unit: "bytes" }]);
  });

  it("blocks on an entry under its record, and does not say that it is above its budget", () => {
    expect(read(500)).toEqual([{ case: "a", outcome: "within", value: 500, limit: 2048, unit: "bytes" }, { case: "a: under its record", outcome: "beyond" }]);
  });

  it("blocks on an export with no entry, also when an entry is above its budget", () => {
    const exports = { a: "build/a.js", b: "build/b.js" };
    expect(gateRecordOutcome(read(1000, exports))).toBe("block");
    expect(read(3000, exports).map((c) => c.case)).toEqual(["a", ENTRIES_CASE]);
  });

  it("gives the two loads of each page", () => {
    const gate = { pages: [{ page: "index.html", target: { first: 90, full: 900 }, measured: { first: 40, full: 400 }, budget: { first: 50, full: 500 } }] } as unknown as PageWeightGate;
    const cases = pageCases(pageWeightVerdict(gate, [{ page: "index.html", first: 45, full: 600, later: {}, missing: [] }], ["index.html"]));
    expect(cases.map((c) => [c.case, c.outcome, c.value, c.limit])).toEqual([["index.html (first)", "within", 45, 50], ["index.html (full)", "beyond", 600, 500]]);
  });
});

describe("slopeCases", () => {
  const cell: SlopeCell = { form: "freeArea", sizes: "uniform", count: 100, max: 0.2, worst: 0.1, spread: 0.09, values: [] };
  it("gives the slope of each cell, and no value for a cell with no full line", () => {
    expect(slopeCases([{ cell, slope: 0.1, holds: true }, { cell, slope: 0.5, holds: false }, { cell, holds: false }])).toEqual([
      { case: "freeArea, uniform, 100 items", outcome: "within", value: 0.1, limit: 0.2, unit: "slope" },
      { case: "freeArea, uniform, 100 items", outcome: "beyond", value: 0.5, limit: 0.2, unit: "slope" },
      { case: "freeArea, uniform, 100 items", outcome: "beyond", limit: 0.2, unit: "slope" },
    ]);
  });
});

describe("keepGateRecord", () => {
  const job = { GITHUB_REPOSITORY: "o/r", GITHUB_SHA: "a".repeat(40), GITHUB_SERVER_URL: "https://github.com", GITHUB_RUN_ID: "7" };

  it("writes a record that the reader of the home takes, with the place of the run", () => {
    const file = keepGateRecord("k-time", "The time gate", timeGateCases({ verdict: "pass", refused: [], lines: [line({ value: 1.16, max: 1.45 })] }), { ...job, [RECORD_DIR]: dir })!;
    const record = readGateRecord(JSON.parse(readFileSync(file, "utf8")));
    expect(record).toMatchObject({ schema: "gate-run/1", gate: "k-time", enforced: true, outcome: "pass", repo: "o/r", commit: job.GITHUB_SHA });
    expect(record.run).toContain("/o/r/actions/runs/7");
    expect(gateRecordMargin(record)).toBeCloseTo(0.2, 6);
  });

  it("writes nothing with no folder", () => {
    expect(keepGateRecord("g", "G", [], job)).toBeUndefined();
    expect(keepGateRecord("g", "G", [], { ...job, [RECORD_DIR]: "" })).toBeUndefined();
  });
});

describe("the commands", () => {
  /** This function writes a small built site with one page. */
  function site(): { dist: string; gate: string; start: string } {
    const dist = join(dir, "dist");
    mkdirSync(join(dist, ".vite"), { recursive: true });
    writeFileSync(join(dist, "index.html"), "<html></html>");
    writeFileSync(join(dist, "a.js"), "export {}");
    writeFileSync(join(dist, ".vite", "manifest.json"), JSON.stringify({ "index.html": { file: "a.js", isEntry: true, src: "index.html" } }));
    const gate = join(dir, "gate.json");
    const loads = (n: number): { first: number; full: number } => ({ first: n, full: n });
    writeFileSync(gate, JSON.stringify({ schema: PAGE_WEIGHT_SCHEMA, rule: "test", commit: "c", pages: [{ page: "index.html", measured: loads(1), budget: loads(1), target: loads(1) }] }));
    const start = join(dir, "start.json");
    writeFileSync(start, JSON.stringify({ "index.html": ["a.js", "index.html"] }));
    return { dist, gate, start };
  }

  it("write the record of a page weight run, with the outcome of its exit code", async () => {
    const { dist, gate, start } = site();
    vi.stubEnv(RECORD_DIR, join(dir, "records"));
    vi.stubEnv("GITHUB_STEP_SUMMARY", join(dir, "summary.md"));
    const out = vi.spyOn(process.stdout, "write").mockReturnValue(true);
    try {
      expect(await pageWeightMain(["--dist", dist, "--gate", gate, "--start", start])).toBe(1);
    } finally {
      out.mockRestore();
    }
    expect(readGateRecord(JSON.parse(readFileSync(join(dir, "records", "page-weight.json"), "utf8"))).outcome).toBe("block");
  });

  it("write the record of a time gate run in a child, and a refused run is a block", () => {
    const paired = join(dir, "paired");
    mkdirSync(paired);
    writeFileSync(join(paired, "run.json"), JSON.stringify({ corpus: "another-corpus" }));
    writeFileSync(join(paired, "paired-time.json"), JSON.stringify({ schema: "paired-time/4", mode: "fresh", env: { cpu: "c" }, base: "rows", arms: ["rows"], inputs: [], ratios: {} }));
    const child = spawnSync(process.execPath, ["--no-warnings", join(import.meta.dirname, "main.ts"), "paired-gate", "--gate", join(import.meta.dirname, "gates", "k130-time.json"), "--dir", paired], {
      encoding: "utf8",
      env: { ...process.env, [RECORD_DIR]: join(dir, "records") },
    });
    expect(child.status, child.stderr).toBe(1);
    const record = readGateRecord(JSON.parse(readFileSync(join(dir, "records", "k130-time.json"), "utf8")));
    expect([record.gate, record.outcome]).toEqual(["k130-time", "block"]);
    expect(record.cases.some((c) => c.case.startsWith("refused: the corpus is another-corpus"))).toBe(true);
  });

  it("write the record of a slope read, and a cell with no full line is a block", () => {
    const small = ["--scales", "1,2", "--counts", "10", "--seeds", "1", "--repeats", "1", "--budget-ms", "1"];
    const args = [join(import.meta.dirname, "skyline-width.ts"), "--out", join(dir, "width.json"), "--gate", join(import.meta.dirname, "gates", "skyline-width.json"), ...small];
    const child = spawnSync(process.execPath, ["--no-warnings", ...args], { encoding: "utf8", env: { ...process.env, [RECORD_DIR]: join(dir, "records") } });
    expect(child.status, child.stderr).toBe(1);
    const record = readGateRecord(JSON.parse(readFileSync(join(dir, "records", "skyline-width.json"), "utf8")));
    expect(record.outcome).toBe("block");
    expect(record.cases.map((c) => c.case)).toContain("freeArea, uniform, 10 items");
  });

  it("of a flip test write no record, so an injected fault cannot read as a run of the gate", () => {
    const records = join(dir, "records");
    vi.stubEnv(RECORD_DIR, records);
    const module = JSON.stringify(new URL("gate-records.ts", import.meta.url).href);
    const code = `const { keepGateRecord } = await import(${module}); keepGateRecord("k130-time", "A fault", [{ case: "x", outcome: "beyond" }]); process.exitCode = 1;`;
    const row = runCase("a fault", 1, [process.execPath, "--no-warnings", "--input-type=module", "-e", code], dir);
    expect(row.got).toBe(1);
    expect(existsSync(records) ? readdirSync(records) : []).toEqual([]);
  });
});
