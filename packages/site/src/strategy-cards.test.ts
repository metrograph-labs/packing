import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { composites, shapeStrategies, sideAnchorsStrategy, standaloneStrategies, strategies } from "@mark1russell7/packing";
import { expect, it } from "vitest";
import { ENTRIES } from "@mark1russell7/packing/bench/entries";
import { CARD_RECORD_MODULE } from "../scripts/card-record.ts";
import { CARDS_PAGE, strategyCardParts, strategyCards, VERDICT_MODULE, verdictCorpora } from "../scripts/strategy-cards.ts";
import { withParts } from "./cards-html.ts";
import { strategySnapshots } from "./strategy-snapshots.ts";
import { verdictSnapshot, type VerdictCorpus } from "./verdicts.ts";

const src = import.meta.dirname;
const template = readFileSync(join(src, "..", "strategies", "index.html"), "utf8");
const parts = strategyCardParts();
const count = (text: string, part: string): number => text.split(part).length - 1;

type Transform = { handler: (html: string, context: { path: string }) => string };
type Hooks = { resolveId: (id: string) => string | null; load: (this: { addWatchFile(file: string): void }, id: string) => { code: string } | null };

/** This function gives each local file that a file imports at once. A type import and a later import are not in the list. */
function importsOf(file: string, seen: Set<string> = new Set(), outside: Set<string> = new Set()): { files: Set<string>; outside: Set<string> } {
  seen.add(file);
  if (!file.endsWith(".ts")) return { files: seen, outside };
  for (const [, kind, from] of readFileSync(file, "utf8").matchAll(/^(?:import|export)\s+(type\s)?(?:[^;"]*?from\s+)?"([^"]+)";/gm)) {
    if (kind !== undefined) continue;
    const target = join(dirname(file), from!.replace(/\?.*$/, ""));
    if (!from!.startsWith(".")) outside.add(from!);
    else if (!seen.has(target) && existsSync(target)) importsOf(target, seen, outside);
  }
  return { files: seen, outside };
}

/** This function gives the names of the files that the page scripts import at once, and their packages. */
const loads = (...scripts: string[]): string[] => {
  const [files, outside] = [new Set<string>(), new Set<string>()];
  for (const script of scripts) importsOf(join(src, script), files, outside);
  return [...[...files].map((f) => f.slice(dirname(src).length + 1)), ...outside];
};

it("writes one card for each strategy into the page of the cards", () => {
  const { handler } = strategyCards().transformIndexHtml as unknown as Transform;
  const page = handler(template, { path: CARDS_PAGE });
  const ids = [...strategies, ...shapeStrategies, ...standaloneStrategies, ...composites, sideAnchorsStrategy].map((s) => s.id);
  expect(count(page, `<article class="sc-card"`)).toBe(new Set(ids).size);
  for (const id of ids) expect(count(page, `<article class="sc-card" id="${id}"`), id).toBe(1);
  for (const name of Object.keys(parts)) expect(page, name).not.toContain(`<!-- ${name} -->`);
  expect(handler(template, { path: "/index.html" })).toBe(template);
});

it("keeps the verdicts out of the page of the cards, with a place for the strip of each entry", () => {
  const cards = parts["cards"]!;
  expect(cards).not.toContain("sc-strip");
  for (const e of ENTRIES) expect(count(cards, `data-verdicts="${e.id}"`), e.id).toBe(1);
});

it("throws when the page does not have the comment of a part one time", () => {
  expect(withParts("<p><!-- a --></p>", { a: "$& x" })).toBe("<p>$& x</p>");
  expect(() => withParts("<p></p>", { a: "x" })).toThrow('"a" 0 times');
  expect(() => withParts("<!-- a --><!-- a -->", { a: "x" })).toThrow('"a" 2 times');
});

it("gives the compare page the same link to a verdict as the whole snapshots", () => {
  const { resolveId, load } = verdictCorpora() as unknown as Hooks;
  const watched: string[] = [];
  const context = { addWatchFile: (f: string): void => void watched.push(f) };
  const id = resolveId(VERDICT_MODULE)!;
  const { code } = load.call(context, id)!;
  const corpora = JSON.parse(code.replace(/^export default /, "").replace(/;$/, "")) as VerdictCorpus[];
  expect(watched).toHaveLength(strategySnapshots.length);
  expect(corpora.map((c) => c.corpus)).toEqual(strategySnapshots.map((s) => s.corpus));
  const entries = new Set(strategySnapshots.flatMap((s) => s.strategies.map((x) => x.strategy)));
  expect(entries.size).toBeGreaterThan(20);
  for (const entry of entries) {
    for (const prefer of [["pack-free-v1"], ["pack-screen-v1"]]) {
      expect(verdictSnapshot(corpora, entry, prefer)?.corpus, entry).toBe(verdictSnapshot(strategySnapshots, entry, prefer)?.corpus);
    }
  }
  expect(resolveId("./other.ts")).toBeNull();
  expect(load.call(context, "./other.ts")).toBeNull();
});

it("keeps the packers, the catalog and the snapshots out of the strategy page", () => {
  // The parts that load later have no packer and no data file too: their data comes from the address of a record (k187)
  const later = [...readFileSync(join(src, "strategies.ts"), "utf8").matchAll(/import\("\.\/([^"]+)"\)/g)].map((m) => m[1]!);
  expect(later).toEqual(["card-record.ts", "survey-page.ts"]);
  const list = loads("strategies.ts", ...later);
  expect(list).toContain("src/cards-filter.ts");
  expect(list).toContain(CARD_RECORD_MODULE);
  for (const file of ["card-record.ts", "survey-page.ts"]) expect(readFileSync(join(src, file), "utf8")).not.toMatch(/\?raw"/);
  expect(list.filter((f) => /@mark1russell7\/packing|CATALOG|^data\/|src\/(data|cards-model|cards-html|strategy-snapshots)\.ts/.test(f))).toEqual([]);
});

it("keeps the snapshots and their reader out of the compare page", () => {
  const list = loads("compare.ts");
  expect(list).toContain("src/verdicts.ts");
  expect(list).toContain(VERDICT_MODULE);
  expect(list.filter((f) => /^data\/|src\/(data|results-model|strategy-snapshots)\.ts/.test(f))).toEqual([]);
});
