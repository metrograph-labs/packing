import { execFileSync, spawnSync } from "node:child_process";
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { readSiteCorpora, SITE_CORPORA_FILE, siteCorporaLines, type SiteCorpus } from "./site-corpora.ts";
import { GAP_MEASURES } from "./snapshot.ts";

const script = join(import.meta.dirname, "site-corpora.ts");
const folders: string[] = [];
afterAll(() => folders.forEach((dir) => rmSync(dir, { recursive: true, force: true })));

/** This function copies the registry and the manifests to a folder, with the rows that `change` gives. It gives the file of the copy. */
function copyWith(change: (rows: readonly SiteCorpus[]) => readonly unknown[], manifests: readonly string[] = []): string {
  const dir = mkdtempSync(join(tmpdir(), "site-corpora-"));
  folders.push(dir);
  cpSync(join(import.meta.dirname, "corpora"), join(dir, "corpora"), { recursive: true });
  for (const corpus of manifests) writeFileSync(join(dir, "corpora", `${corpus}.json`), JSON.stringify({ schema: "layout-corpus/1", corpus, specs: [] }));
  const file = join(dir, "site-corpora.json");
  writeFileSync(file, JSON.stringify({ schema: "site-corpora/1", corpora: change(readSiteCorpora()) }));
  return file;
}

const added = { corpus: "pack-new-v1", steps: ["strategies", "gaps pack.gap"] };

describe("the registry of the corpora of the site", () => {
  it("gives a new corpus and its steps from one row and its manifest, with no change of the code", () => {
    const file = copyWith((rows) => [...rows, added], ["pack-new-v1"]);
    const run = (...args: string[]): string[] => execFileSync(process.execPath, ["--no-warnings", script, ...args, "--registry", file], { encoding: "utf8" }).trimEnd().split("\n");
    expect(run("list")).toEqual([...siteCorporaLines(["list"]), "pack-new-v1"]);
    expect(run("steps", "pack-new-v1")).toEqual(added.steps);
  });

  it("gives the corpora of the table of the selector", () => {
    expect(siteCorporaLines(["list", "--with", "train"])).toEqual(["pack-free-v1", "pack-screen-v1"]);
    expect(siteCorporaLines(["list", "--with", "test"])).toEqual(["pack-select-v1", "pack-select-v2"]);
    expect(() => siteCorporaLines(["list", "--with", "gaps"])).toThrow("The step gaps is not one of");
  });

  it("stops on a corpus with no row, so the workflow writes no file for it", () => {
    const run = spawnSync(process.execPath, ["--no-warnings", script, "steps", "pack-holdout-v1"], { encoding: "utf8" });
    expect(run.status).toBe(1);
    expect(run.stdout).toBe("");
    expect(run.stderr).toContain("The corpus pack-holdout-v1 has no file of the site.");
    // A corpus with no step is not an error: it has only its row in the count of the entries
    expect(siteCorporaLines(["steps", "pack-change-v1"])).toEqual([]);
  });

  it.each([
    ["no manifest", (rows: readonly SiteCorpus[]) => [...rows, added], "has no manifest corpora/pack-new-v1.json"],
    ["a second row", (rows: readonly SiteCorpus[]) => [...rows, rows[0]], "The corpus pack-free-v1 has two rows."],
    ["an unknown step", (rows: readonly SiteCorpus[]) => [...rows.slice(1), { ...rows[0], steps: ["gaps"] }], 'has the unknown step "gaps"'],
    ["a name that a shell can read as more than a name", (rows: readonly SiteCorpus[]) => [...rows, { corpus: "../x y", steps: [] }], "is not the name of a corpus"],
    ["no steps field", (rows: readonly SiteCorpus[]) => [...rows, { corpus: "pack-holdout-v1" }], "needs the list steps"],
    ["no row", () => [], "needs one row or more"],
  ])("refuses a registry with %s", (_, change, message) => {
    const file = copyWith(change);
    expect(() => readSiteCorpora(file)).toThrow(message);
  });

  it("refuses another schema and an unknown command", () => {
    const file = copyWith((rows) => rows);
    writeFileSync(file, readFileSync(SITE_CORPORA_FILE, "utf8").replace("site-corpora/1", "site-corpora/2"));
    expect(() => readSiteCorpora(file)).toThrow("needs the schema site-corpora/1");
    expect(() => siteCorporaLines([])).toThrow("needs the command list or steps");
    expect(() => siteCorporaLines(["list", "--registry"])).toThrow("needs a value");
  });

  it("has a step for each gap measure of the snapshots", () => {
    const measures = GAP_MEASURES.map((measure) => ({ corpus: "pack-holdout-v1", steps: [`gaps ${measure}`] }));
    for (const row of measures) expect(readSiteCorpora(copyWith(() => [row]))).toEqual([row]);
  });
});
