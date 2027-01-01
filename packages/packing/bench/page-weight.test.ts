import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { derivePageWeight, measurePages, pageFiles, pageWeightMain, pageWeightMarkdown, pageWeightVerdict, parsePageWeight, type Manifest, type PageStarts, type PageWeightGate } from "./page-weight.ts";

const manifest: Manifest = {
  "index.html": { file: "assets/home.js", isEntry: true, imports: ["_shared.js"], dynamicImports: ["src/demo.ts"], css: ["assets/home.css"] },
  "data/index.html": { file: "assets/data.js", isEntry: true, imports: ["_shared.js"], assets: ["assets/rows.json"] },
  "_shared.js": { file: "assets/shared.js", css: ["assets/shared.css"] },
  // The later part imports a chunk of the first load, and the chunk of the page: a cycle
  "src/demo.ts": { file: "assets/demo.js", imports: ["_lib.js", "_shared.js", "index.html"] },
  "_lib.js": { file: "assets/lib.js" },
};
const BYTES: Record<string, number> = {
  "index.html": 1,
  "data/index.html": 2,
  "assets/home.js": 10,
  "assets/home.css": 20,
  "assets/shared.js": 100,
  "assets/shared.css": 200,
  "assets/demo.js": 1000,
  "assets/lib.js": 5000,
  "assets/data.js": 40,
  "assets/rows.json": 9000,
};
const HTML = ["data/index.html", "index.html"];
const FIRST = ["assets/home.css", "assets/home.js", "assets/shared.css", "assets/shared.js", "index.html"];
const DATA_FIRST = ["assets/data.js", "assets/shared.css", "assets/shared.js", "data/index.html"];
/** The home page loads its demo by itself at the start. The data page waits for an action before it fetches its rows. */
const STARTS: PageStarts = { "index.html": [...FIRST, "assets/demo.js", "assets/lib.js"], "data/index.html": DATA_FIRST };
const bytes = (file: string): number => BYTES[file]!;
const measures = measurePages(manifest, STARTS, bytes);
const gate: PageWeightGate = {
  schema: "page-weight/1",
  rule: "r",
  build: "b",
  commit: "c",
  pages: [
    { page: "data/index.html", target: { first: 400, full: 400 }, measured: { first: 342, full: 342 }, budget: { first: 350, full: 350 } },
    { page: "index.html", target: { first: 340, full: 7000 }, measured: { first: 331, full: 6331 }, budget: { first: 340, full: 6656 } },
  ],
};

describe("page weight gate", () => {
  it("counts the static imports in the first load, and each file of the start in the full load", () => {
    expect(pageFiles(manifest, "index.html")).toEqual(FIRST);
    expect(measures).toEqual([
      { page: "data/index.html", first: 342, full: 342, later: { "assets/rows.json": 9000 }, missing: [] },
      { page: "index.html", first: 331, full: 6331, later: {}, missing: [] },
    ]);
  });

  it("counts a record that the page fetches at its start, so a split cannot hide bytes", () => {
    const hidden = measurePages(manifest, { ...STARTS, "data/index.html": [...DATA_FIRST, "assets/rows.json"] }, bytes);
    expect(hidden[0]).toEqual({ page: "data/index.html", first: 342, full: 9342, later: {}, missing: [] });
    expect(pageWeightVerdict(gate, hidden, HTML).reasons).toEqual(["The full load of data/index.html is 9342 bytes gzip, above its limit of 350."]);
  });

  it("does not count a chunk that waits for an action", () => {
    const waits = measurePages(manifest, { ...STARTS, "index.html": FIRST }, bytes);
    expect(waits[1]).toEqual({ page: "index.html", first: 331, full: 331, later: { "assets/demo.js": 1000, "assets/lib.js": 5000 }, missing: [] });
  });

  it("fails closed on a start list that is not of the build", () => {
    const old = measurePages(manifest, { "data/index.html": DATA_FIRST, "index.html": [...STARTS["index.html"]!.filter((file) => file !== "assets/home.js")] }, bytes);
    expect(pageWeightVerdict(gate, old, HTML).reasons).toEqual(["The start of index.html in the browser does not have assets/home.js. The list is not of this build, or the page did not load."]);
    expect(pageWeightVerdict(gate, measurePages(manifest, { "index.html": STARTS["index.html"]! }, bytes), HTML).verdict).toBe("fail");
  });

  it("reads the list of --start with no browser, and writes it into the output folder", async () => {
    const dist = mkdtempSync(join(tmpdir(), "page-weight-"));
    // The verdicts of this test do not go into the job summary of CI
    vi.stubEnv("GITHUB_STEP_SUMMARY", join(dist, "summary.md"));
    try {
      mkdirSync(join(dist, ".vite"));
      writeFileSync(join(dist, ".vite", "manifest.json"), JSON.stringify({ "index.html": { file: "home.js", isEntry: true, dynamicImports: ["demo.ts"] }, "demo.ts": { file: "demo.js" } }));
      for (const file of ["index.html", "home.js", "demo.js"]) writeFileSync(join(dist, file), file);
      const starts = { "index.html": ["demo.js", "home.js", "index.html"] };
      writeFileSync(join(dist, "start.json"), JSON.stringify(starts));
      const limits = (bytes: number): PageWeightGate => ({ ...gate, pages: [{ page: "index.html", target: { first: bytes, full: bytes }, measured: { first: 1, full: 1 }, budget: { first: bytes, full: bytes } }] });
      const start = async (bytes: number): Promise<number> => {
        writeFileSync(join(dist, "gate.json"), JSON.stringify(limits(bytes)));
        return pageWeightMain(["--dist", dist, "--start", join(dist, "start.json"), "--gate", join(dist, "gate.json"), "--out", join(dist, "out")]);
      };
      expect(await start(10_000)).toBe(0);
      expect(JSON.parse(readFileSync(join(dist, "out", "page-start.json"), "utf8"))).toEqual(starts);
      expect(await start(10)).toBe(1);
      expect(readFileSync(join(dist, "summary.md"), "utf8")).toContain("Page weight gate: fail");
    } finally {
      vi.unstubAllEnvs();
      rmSync(dist, { recursive: true, force: true });
    }
  });

  it("throws on a chunk that the manifest does not have", () => {
    expect(() => pageFiles({ "index.html": { file: "a.js", imports: ["_gone.js"] } }, "index.html")).toThrow('no chunk "_gone.js"');
  });

  it("passes in the limits, and fails above and far below them", () => {
    expect(pageWeightVerdict(gate, measures, HTML).verdict).toBe("pass");
    const heavy = pageWeightVerdict(gate, [measures[0]!, { ...measures[1]!, first: 341 }], HTML);
    expect(heavy.verdict).toBe("fail");
    expect(heavy.reasons).toEqual(["The first load of index.html is 341 bytes gzip, above its limit of 340."]);
    const light = pageWeightVerdict(gate, [measures[0]!, { ...measures[1]!, full: 6000 }], HTML);
    expect(light.reasons[0]).toContain("more than 5 % under its record of 6331");
  });

  it("fails closed on a page with no entry, on an entry with no page and on a page out of the manifest", () => {
    expect(pageWeightVerdict(gate, measures, [...HTML, "new.html"]).reasons).toEqual([
      "The page new.html is not an entry of the manifest.",
      "The page new.html has no entry in the page weight gate.",
    ]);
    expect(pageWeightVerdict(gate, [measures[1]!], ["index.html"]).reasons).toEqual(["The entry data/index.html is not a page of the build."]);
    expect(pageWeightVerdict(gate, [], []).verdict).toBe("fail");
  });

  it("keeps the targets at a derivation, raises no limit, and refuses a weight above a target", () => {
    const next = derivePageWeight(gate, measures, "d");
    const heavy = { ...gate, pages: gate.pages.map((e) => ({ ...e, budget: e.target })) };
    expect(derivePageWeight(heavy, measures, "d").pages[1]!.budget).toEqual({ first: 340, full: 7000 });
    expect(derivePageWeight(heavy, [measures[0]!, { ...measures[1]!, full: 3000 }], "d").pages[1]!.budget.full).toBe(4096);
    expect(next.pages[1]).toEqual({ page: "index.html", target: { first: 340, full: 7000 }, measured: { first: 331, full: 6331 }, budget: { first: 340, full: 6656 } });
    expect(() => derivePageWeight(gate, [measures[0]!, { ...measures[1]!, missing: ["a.js"] }], "d")).toThrow("The start list of index.html does not have a.js");
    expect(() => derivePageWeight(gate, [measures[0]!, { ...measures[1]!, first: 341 }], "d")).toThrow("above its target of 340");
  });

  it("reads the record of the repository, and refuses a limit above its target", () => {
    const text = readFileSync(join(import.meta.dirname, "gates", "page-weight.json"), "utf8");
    const home = parsePageWeight(text).pages.find((e) => e.page === "index.html")!;
    expect(home.target).toEqual({ first: 10369, full: 128935 });
    const loose = { ...gate, pages: [{ ...gate.pages[1]!, budget: { first: 341, full: 6656 } }] };
    expect(() => parsePageWeight(JSON.stringify(loose))).toThrow("above its target of 340");
    expect(() => parsePageWeight(JSON.stringify({ ...gate, pages: [] }))).toThrow("one page or more");
  });

  it("writes one row for each load, and the files that a page loads after an action", () => {
    const text = pageWeightMarkdown(pageWeightVerdict(gate, measures, HTML));
    expect(text).toContain("| `index.html` | first | 331 | 340 | 340 | within |");
    expect(text).toContain("`assets/rows.json` (9000 bytes gzip)");
  });
});
