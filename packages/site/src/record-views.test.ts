// The gate of the generated views: a new measure and a new dimension in the record file get their charts with
// no change of the code. The test goes the way of the page: `fitResponse` makes the record, as the bench does. Then the plugin ranks
// the file, and the views come from the text of the file.

import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { type Objective, OBJECTIVE_SCHEMA } from "@mark1russell7/layout-contract";
import { fitResponse, parseResponseRecord, type ResponseData } from "@mark1russell7/rigor-statistics";
import { afterAll, describe, expect, it } from "vitest";
import { coverageRecord, EXPLORER_PAGE, explorerRecord, RANK_MODULE } from "../scripts/explorer-record.ts";
import { ruleText } from "./record-rank.ts";
import { recordViews, type RecordViews } from "./views-model.ts";

/** The data of a record: the bench fits the models of each measure to it. */
interface RecordFile {
  name: string;
  dimensions: { id: string; label: string; unit: string; kind: string; levels?: (string | number)[] }[];
  measures: { id: string; label: string; unit: string; direction: string }[];
  points: { id: string; group: string; values: Record<string, string | number>; measures: Record<string, number> }[];
}

type Hooks = {
  resolveId: (id: string) => string;
  load: (this: { addWatchFile(file: string): void }, id: string) => { code: string };
  transformIndexHtml: { handler: (html: string, context: { path: string }) => string };
};

const small = (): RecordFile => JSON.parse(readFileSync(new URL("./fixtures/response-small.json", import.meta.url), "utf8")) as RecordFile;
const TEMPLATE = readFileSync(new URL("../explorer/index.html", import.meta.url), "utf8");
const folder = mkdtempSync(join(tmpdir(), "record-views-"));
afterAll(() => rmSync(folder, { recursive: true, force: true }));

/** This function gives the views of the record of some data, and the page after the plugin: the same steps as the build and `views.ts`. */
async function pageOf(record: RecordFile): Promise<{ views: RecordViews; charts: string; html: string }> {
  const file = join(folder, "record.json");
  const text = JSON.stringify(fitResponse(record as unknown as ResponseData, { log: ["ms"] }));
  writeFileSync(file, text);
  const plugin = explorerRecord(file) as unknown as Hooks;
  const { code } = plugin.load.call({ addWatchFile: () => undefined }, plugin.resolveId(RANK_MODULE));
  const { default: ids, rule } = (await import(`data:text/javascript,${encodeURIComponent(code)}`)) as { default: string[]; rule: string };
  const parsed = parseResponseRecord(JSON.parse(text));
  if (!parsed.ok) throw new Error(`The record has faults: ${JSON.stringify(parsed)}`);
  const views = recordViews(parsed.record, ids, rule)!;
  return { views, charts: views.at(ids[0]!).charts, html: plugin.transformIndexHtml.handler(TEMPLATE, { path: EXPLORER_PAGE }) };
}

/** This function gives the names of the charts, from the text for a screen reader. */
const namesOf = (charts: string): string[] => [...charts.matchAll(/aria-label="([^"]+), for each strategy"/g)].map((m) => m[1]!);
const productOf = (r: RecordFile): string[] => r.measures.flatMap((m) => r.dimensions.map((d) => `${m.label} against ${d.label}`));

describe("a new measure and a new dimension in the record file", () => {
  it("each get their charts, with no change of the code", async () => {
    const before = small();
    const first = await pageOf(before);
    expect(namesOf(first.charts)).toEqual(productOf(before));
    expect(namesOf(first.charts)).toHaveLength(3 * 3);

    const after = small();
    after.measures.push({ id: "made.turns", label: "turns of the reader", unit: "", direction: "lower" });
    after.dimensions.push({ id: "madeShape", label: "shape of the container", unit: "", kind: "categorical", levels: ["square", "<round>"] });
    for (const [i, p] of after.points.entries()) {
      p.measures["made.turns"] = 1 + i;
      p.values["madeShape"] = i % 2 === 0 ? "square" : "<round>";
    }
    const second = await pageOf(after);
    const names = namesOf(second.charts);
    expect(names).toEqual(productOf(after));
    expect(names).toHaveLength(4 * 4);
    expect(names.filter((n) => !namesOf(first.charts).includes(n))).toEqual([
      "pack.fill against shape of the container",
      "pack.overflow.excessArea against shape of the container",
      "time against shape of the container",
      "turns of the reader against strategy",
      "turns of the reader against class",
      "turns of the reader against count",
      "turns of the reader against shape of the container",
    ]);
    // Each new chart has marks, and a name of the file is escaped
    const charts = second.charts.split("<figure").filter((f) => f.includes("shape of the container, for each strategy"));
    expect(charts).toHaveLength(4);
    for (const chart of charts) expect(chart.match(/<g class="vmark( on)?">/g)).toHaveLength(2);
    expect(second.charts).toContain("&lt;round&gt;");
    expect(second.charts).not.toContain("<round>");
  });

  it("each get their win maps, their fronts and their column of the rank", async () => {
    const record = small();
    record.measures.push({ id: "made.turns", label: "turns of the reader", unit: "", direction: "lower" });
    record.dimensions.push({ id: "madeShape", label: "shape of the container", unit: "", kind: "ordinal", levels: [1, 2] });
    for (const [i, p] of record.points.entries()) {
      p.measures["made.turns"] = 1 + i;
      p.values["madeShape"] = 1 + (i % 2);
    }
    const { views } = await pageOf(record);
    const { wins, rank } = views.at("rows");
    // One list for each of the 4 measures, and one map for each of the 3 pairs of the other dimensions
    expect(wins).toHaveLength(4);
    expect(views.frame.match(/class="winmaps"/g)).toHaveLength(4);
    for (const maps of wins) expect(maps.match(/<table/g)).toHaveLength(3);
    expect(wins.at(-1)).toContain("turns of the reader: ");
    expect(wins.at(-1)).toContain("shape of the container");
    expect(views.frame.match(/<figure class="view fchart">/g)).toHaveLength(6);
    expect(views.frame).toContain("<b>time</b> against turns of the reader");
    expect(rank).toContain(`<th scope="col">turns of the reader</th>`);
  });

  it("give no chart that a list of the code names: a record with other dimensions has its own charts", async () => {
    const record = small();
    for (const p of record.points) {
      p.values = { strategy: p.values["strategy"]!, density: p.values["count"]! };
    }
    record.dimensions = [record.dimensions[0]!, { id: "density", label: "density", unit: "", kind: "ordinal", levels: [10, 100] }];
    expect(namesOf((await pageOf(record)).charts)).toEqual(productOf(record));
  });
});

describe("the frame of the views", () => {
  it("has the rank of the build and no views for an empty rank", async () => {
    const { views, html } = await pageOf(small());
    expect([...views.frame.matchAll(/<option value="([^"]+)">/g)].map((m) => m[1])).toEqual(["skyline", "rows"]);
    expect(views.at("rows").rank).toContain(`<tr class="on"><td class="num">2</td>`);
    expect(html).toContain("<b>8</b><small>4 specs</small>");
    expect(recordViews(coverageRecord(join(folder, "record.json")), [], "")).toBeUndefined();
  });

  it("tells the rule of the rank from the objective, and not from a text of the page", async () => {
    const { views } = await pageOf(small());
    expect(views.frame).toContain("<p>The order is the least overflow (pack.overflow.excessArea), then the most fill (pack.fill), then the least time. For overflow and fill, a step of 5 % of the range is a tie.</p>");
    const other: Objective = { schema: OBJECTIVE_SCHEMA, id: "other", tiers: [{ terms: [{ measure: "ms", target: 3 }, { measure: "pack.fill" }], tolerance: 0.1 }] };
    const record = coverageRecord(join(folder, "record.json"));
    expect(ruleText(record, other)).toBe("The order is a time near 3 ms and the most fill (pack.fill). For time and fill, a step of 10 % of the range is a tie.");
    expect(() => ruleText(record, { ...other, tiers: [{ terms: [{ measure: "gone" }] }] })).toThrow("The record has no measure gone.");
  });
});
