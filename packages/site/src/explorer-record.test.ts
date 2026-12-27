import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";
import { EXPLORER_PAGE, explorerRecord, RANK_MODULE, coverageRecord, RECORD_FILE } from "../scripts/explorer-record.ts";
import { explorerFacts } from "./explorer-model.ts";
import { rankRecord } from "./record-rank.ts";

type Hooks = {
  resolveId: (id: string) => string | null;
  load: (this: { addWatchFile(file: string): void }, id: string) => { code: string } | null;
  transformIndexHtml: { handler: (html: string, context: { path: string }) => string };
};

const src = import.meta.dirname;
const { resolveId, load, transformIndexHtml } = explorerRecord() as unknown as Hooks;

it("gives the page the ids of the strategies in the order of their rank", () => {
  const watched: string[] = [];
  const context = { addWatchFile: (f: string): void => void watched.push(f) };
  const { code } = load.call(context, resolveId(RANK_MODULE)!)!;
  const ids = JSON.parse(code.replace(/^export default /, "").replace(/;$/, "")) as string[];
  expect(ids).toEqual(rankRecord(coverageRecord()).map((s) => s.id));
  expect(ids).toHaveLength(29);
  expect(watched).toEqual([RECORD_FILE]);
  expect(resolveId("./other.ts")).toBeNull();
  expect(load.call(context, "./other.ts")).toBeNull();
});

it("writes the facts of the record into the page of the explorer only", () => {
  const template = readFileSync(join(src, "..", "explorer", "index.html"), "utf8");
  const page = transformIndexHtml.handler(template, { path: EXPLORER_PAGE });
  const facts = explorerFacts(coverageRecord());
  expect(page).toContain(`<b>${facts.points.toLocaleString("en-US")}</b><small>${facts.specs} specs</small>`);
  for (const f of facts.fits) expect(page).toContain(`<td><code>${f.label}</code></td><td>${f.mae.toPrecision(3)}</td>`);
  expect(page).toContain(`/actions/runs/${facts.run!}`);
  expect(page).toContain(`<div id="explorer" data-explorer="first"><div class="response-explorer">`);
  expect(page).not.toMatch(/<!-- explorer-/);
  expect(transformIndexHtml.handler(template, { path: "/index.html" })).toBe(template);
});

// The record has 139 KB of gzip. The build paints the first view, so the start of the page needs no record and no code that reads it.
it("loads the record and its reader only with the live explorer", () => {
  const start = readFileSync(join(src, "explorer.ts"), "utf8");
  expect(start).not.toMatch(/^import (?!type ).*(rigor-statistics|site-pages\/explorer"|response-coverage|explorer-live|views\.ts)/m);
  expect(start).toContain('import("./explorer-live.ts")');
  expect(readFileSync(join(src, "explorer-live.ts"), "utf8")).toMatch(/^import recordUrl from "\.\.\/data\/response-coverage\.json\?url";/m);
});

// The rank needs the objective code of layout-contract, which has 20 KB of gzip. The page has a limit on its weight (k187).
it("keeps the objective code out of the scripts of the page", () => {
  const files = ["explorer.ts", "explorer-live.ts", "explorer-start.ts", "views.ts", "views-model.ts", "front.ts", "atlas.ts", "coverage-line.ts"].map((name) => readFileSync(join(src, name), "utf8"));
  for (const text of files) expect(text).not.toMatch(/^import (?!type ).*(layout-contract|\/record-rank\.ts|explorer-model|explorer-html)/m);
});
