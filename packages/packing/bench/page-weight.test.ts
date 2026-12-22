import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { derivePageWeight, measurePages, pageFiles, pageWeightMarkdown, pageWeightVerdict, parsePageWeight, type Manifest, type PageWeightGate } from "./page-weight.ts";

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
const measures = measurePages(manifest, (file) => BYTES[file]!);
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
  it("counts the static imports in the first load, and the later imports in the full load", () => {
    expect(pageFiles(manifest, "index.html", "first")).toEqual(["assets/home.css", "assets/home.js", "assets/shared.css", "assets/shared.js", "index.html"]);
    expect(measures).toEqual([
      { page: "data/index.html", first: 342, full: 342, fetched: { "assets/rows.json": 9000 } },
      { page: "index.html", first: 331, full: 6331, fetched: {} },
    ]);
  });

  it("throws on a chunk that the manifest does not have", () => {
    expect(() => pageFiles({ "index.html": { file: "a.js", imports: ["_gone.js"] } }, "index.html", "first")).toThrow('no chunk "_gone.js"');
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

  it("keeps the targets at a derivation, and refuses a weight above a target", () => {
    const next = derivePageWeight(gate, measures, "d");
    expect(next.pages[1]).toEqual({ page: "index.html", target: { first: 340, full: 7000 }, measured: { first: 331, full: 6331 }, budget: { first: 340, full: 7000 } });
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

  it("writes one row for each load, and the files that a page fetches", () => {
    const text = pageWeightMarkdown(pageWeightVerdict(gate, measures, HTML));
    expect(text).toContain("| `index.html` | first | 331 | 340 | 340 | within |");
    expect(text).toContain("`assets/rows.json` (9000 bytes gzip)");
  });
});
