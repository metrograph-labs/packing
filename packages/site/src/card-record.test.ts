import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ENTRIES } from "@mark1russell7/packing/bench/entries";
import { afterAll, beforeAll, expect, it } from "vitest";
import { CARD_RECORD_MODULE, cardRecord, cardRecordModule } from "../scripts/card-record.ts";
import { strategyCardParts } from "../scripts/strategy-cards.ts";
import type { CardRecord } from "./card-record.ts";
import { stripOf } from "./cards-model.ts";
import { strategySnapshots } from "./strategy-snapshots.ts";
import { STRIP_MEASURES, stripHtml, summaryOf } from "./verdict-strip.ts";

type Hooks = { resolveId: (id: string) => string | null; load: (this: { addWatchFile(file: string): void }, id: string) => { code: string } | null };

let record: CardRecord;
let folder: string;
beforeAll(() => {
  record = cardRecord();
  folder = mkdtempSync(join(tmpdir(), "card-record-"));
}, 60_000);
afterAll(() => rmSync(folder, { recursive: true, force: true }));

it("has the verdicts of each named entry on each corpus", () => {
  expect(Object.keys(record.strips).sort()).toEqual(ENTRIES.map((e) => e.id).sort());
  for (const [entry, strip] of Object.entries(record.strips)) {
    expect(strip, entry).toEqual(stripOf(entry, strategySnapshots));
    for (const r of strip) expect(r.cells, entry).toHaveLength(STRIP_MEASURES.length);
  }
});

it("has a response for each card of the page, with the entries of its strategy", () => {
  const strategyOf = new Map(ENTRIES.map((e) => [e.id, e.strategy]));
  const shown = Object.entries(record.responses);
  const places = [...strategyCardParts()["cards"]!.matchAll(/data-response="([^"]+)"/g)].map((m) => m[1]!);
  expect(shown.map(([id]) => id).sort()).toEqual(places.sort());
  expect(shown.flatMap(([, r]) => r.entries).length).toBeGreaterThan(20);
  for (const [id, r] of shown) {
    for (const e of r.entries) expect(strategyOf.get(e.entry) ?? e.entry).toBe(id);
  }
  expect(record.responses["skyline"]!.operator?.id).toBe("skyline");
});

it("writes the record into its folder, and gives its address only for its own module", () => {
  const { resolveId, load } = cardRecordModule(folder) as unknown as Hooks;
  const watched: string[] = [];
  const context = { addWatchFile: (f: string): void => void watched.push(f) };
  expect(resolveId("virtual:other")).toBeNull();
  expect(load.call(context, "virtual:other")).toBeNull();
  const { code } = load.call(context, resolveId(CARD_RECORD_MODULE)!)!;
  const file = join(folder, "strategy-cards.json");
  expect(code).toBe(`export { default } from ${JSON.stringify(`${file}?url`)};`);
  expect(JSON.parse(readFileSync(file, "utf8"))).toEqual(JSON.parse(JSON.stringify(record)));
  expect(watched).toHaveLength(strategySnapshots.length + 2);
}, 60_000);

it("draws one row for each corpus and one cell for each measure, with the summary of each verdict", () => {
  const html = stripHtml("<a>", [
    { corpus: "pack-screen-v1", cells: STRIP_MEASURES.map(() => ({ label: "better", summary: 'more "fill"' })) },
    { corpus: "other", cells: STRIP_MEASURES.map(() => ({ label: "not measured", summary: null })) },
  ]);
  expect(html.match(/<tr>/g)).toHaveLength(3);
  expect(html.match(/<td class="sc-v better"/g)).toHaveLength(STRIP_MEASURES.length);
  expect(html).toContain("Fill: Better. more &quot;fill&quot;");
  expect(html).toContain("The snapshot of other has no verdict of this entry.");
  expect(html).toContain("The verdicts of &lt;a&gt; against rows");
  expect(summaryOf({ label: "baseline", summary: null }, "Screen")).toBe("The baseline of the verdicts of Screen.");
});
