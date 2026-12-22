import { readFileSync } from "node:fs";
import { parseResponseRecord, type ResponseRecord } from "@mark1russell7/rigor-statistics";
import { expect, it } from "vitest";
import { entryResponsesModule } from "../scripts/entry-responses.ts";
import { barsSvg, entryResponseHtml, CARD_PAIRS, growthText, operatorOf, pairsHtml, paramsHtml, responseHtml, shareText } from "./card-response.ts";
import { parseParamResponse } from "./data.ts";
import { CARD_MEASURES, entryResponses } from "../scripts/dimension-response.ts";

const file = new URL("../data/response-coverage.json", import.meta.url);
const params = parseParamResponse(readFileSync(new URL("../data/param-response.json", import.meta.url), "utf8"));

/** A record of one entry: the fill depends only on the class, and the time is the square of the count. */
const record = ((): ResponseRecord => {
  const points = ["I", "II"].flatMap((c) => [20, 40, 60, 80, 100].map((count) => ({ id: `${c}${count}`, group: `${c}${count}`, values: { strategy: "a", class: c, count }, measures: { "pack.fill": c === "I" ? 0.5 : 0.9, "pack.overflow.excessArea": 0, ms: count ** 2 / 1000 } })));
  const skipped = { id: "s", group: "s", values: { strategy: "b", class: "I", count: 20 }, reason: "skipped" };
  return { dimensions: [{ id: "strategy", levels: ["a", "b"] }, { id: "class", levels: ["I", "II"] }, { id: "count", levels: [20, 40, 60, 80, 100] }], points: [...points, skipped] } as unknown as ResponseRecord;
})();

it("gives the exponent of the time, and the share and the mean of each dimension", () => {
  const [a, ...rest] = entryResponses(record);
  // The entry with only skipped points has no response
  expect(rest).toEqual([]);
  expect(a).toMatchObject({ entry: "a", inputs: 10, exponent: [2, 2, 2], growths: ["n^2"], curved: false, counts: [20, 100] });
  const [fill, excess, ms] = a!.measures;
  expect(fill!.dimensions).toEqual([{ dimension: "class", index: 1, levels: [["I", 0.5], ["II", 0.9]] }, { dimension: "count", index: 0, levels: [20, 40, 60, 80, 100].map((n) => [String(n), 0.7]) }]);
  expect(excess!.dimensions.map((d) => d.index)).toEqual([0, 0]);
  expect(ms!.dimensions.map((d) => d.index)).toEqual([0, 1]);
  expect(ms!.dimensions[1]!.levels[1]).toEqual(["40", 1.6]);
});

it("gives a response for each measured entry of the committed record", () => {
  const parsed = parseResponseRecord(JSON.parse(readFileSync(file, "utf8")));
  if (!parsed.ok) throw new Error("The record does not read.");
  const all = entryResponses(parsed.record);
  const measured = new Set(parsed.record.points.filter((p) => typeof p.measures?.["pack.fill"] === "number").map((p) => p.values["strategy"]));
  expect(all.map((r) => r.entry).sort()).toEqual([...measured].sort());
  for (const r of all) {
    expect(r.exponent, r.entry).not.toBeNull();
    expect(r.measures.map((m) => m.measure)).toEqual(CARD_MEASURES);
    for (const d of r.measures.flatMap((m) => m.dimensions)) expect(d.index >= 0 && d.index <= 1 && d.levels.length > 0, `${r.entry} ${d.dimension}`).toBe(true);
  }
}, 60_000);

it("gives the module only for its own name", () => {
  const plugin = entryResponsesModule(file.pathname) as unknown as { resolveId(id: string): string | null; load(this: { addWatchFile(f: string): void }, id: string): { code: string } | null };
  expect(plugin.resolveId("virtual:other")).toBeNull();
  const watched: string[] = [];
  const out = plugin.load.call({ addWatchFile: (f) => void watched.push(f) }, plugin.resolveId("virtual:entry-responses")!);
  expect(JSON.parse(out!.code.replace(/^export default /, "").replace(/;$/, "")).length).toBeGreaterThan(20);
  expect(watched).toEqual([file.pathname]);
  expect(plugin.load.call({ addWatchFile: () => {} }, "virtual:other")).toBeNull();
}, 60_000);

it("writes each number of a response with its name", () => {
  const [a] = entryResponses(record);
  const html = entryResponseHtml(a!);
  expect(html).toContain("Time grows as n<sup>2.00</sup> (95 % interval 2.00 to 2.00) from 20 to 100 boxes: reads as <code>n^2</code>.");
  expect(html).toContain('aria-label="Fill by Class: I 0.5, II 0.9"');
  expect(html.match(/<td>/g)).toHaveLength(6);
  expect(growthText({ ...a!, exponent: null })).toContain("too few box counts");
  expect(growthText({ ...a!, growths: ["n", "n log n"], curved: true })).toContain("curved, and the upper half cannot tell <code>n</code> from <code>n log n</code>");
  expect([shareText(0), shareText(0.001), shareText(0.5)]).toEqual(["0 %", "&lt; 1 %", "50 %"]);
  expect(barsSvg([["<b>", 1]], "x")).not.toContain("<b>");
});

it("writes the params with the default marked, and tells a sample from a full grid", () => {
  const full = params.operators.find((o) => o.id === "skyline")!;
  const html = paramsHtml(full, params.design);
  expect(html).toContain('<span class="sc-level on"><code>bl</code>');
  expect(html).toContain(`all ${full.grid} configs of the grid`);
  const sampled = params.operators.find((o) => o.grid > o.configs + o.leftOut)!;
  expect(paramsHtml(sampled, params.design)).toContain(`a seeded sample of ${sampled.configs + sampled.leftOut} of ${sampled.grid} configs`);
  expect(paramsHtml({ ...full, low: 0.3, high: 0.3 }, params.design)).toContain("No param changes the loss");
  expect(responseHtml([], undefined, params.design)).toContain("No measured response");
});

it("gives the operator of the stage combine for a search over orders", () => {
  expect(params.operators.filter((o) => o.id === "tabu").map((o) => o.stage)).toEqual(["local-search", "combine"]);
  expect(operatorOf(params.operators, "tabu")!.stage).toBe("combine");
  expect(operatorOf(params.operators, "skyline")!.stage).toBe("placement");
  expect(operatorOf(params.operators, "no-such-strategy")).toBeUndefined();
});

it("writes the pairs of params that act together, with the largest share first", () => {
  const one = params.operators.find((o) => o.params.length === 1)!;
  expect(pairsHtml(one)).toBe("");
  const row = (index: number, a: string): { a: string; b: string; index: number; range: number } => ({ a, b: "y", index, range: 0.02 });
  const rows = [0.6, 0.5, 0.4, 0.3, 0.2, 0.001].map((index, i) => row(index, `<${i}>`));
  const html = pairsHtml({ ...one, pairs: { read: 9, leftOut: 1, rows } });
  expect(html.match(/<tr><th scope="row">/g)).toHaveLength(CARD_PAIRS);
  expect(html).toContain("the 5 largest of 6, from 9 pairs read");
  expect(html).toContain("Pairs with no share, because a config has no output: 1.");
  expect(html).toContain("<code>&lt;0&gt;</code> and <code>y</code></th><td>60 %</td><td>0.02</td>");
  expect(pairsHtml({ ...one, pairs: { read: 3, leftOut: 0, rows: [] } })).toContain("No pair of params acts together");
  const measured = params.operators.filter((o) => o.pairs.rows.length > 0);
  expect(measured.length).toBeGreaterThan(5);
  for (const o of measured) expect(paramsHtml(o, params.design), o.id).toContain("Share together");
});

it("shows a response for the strategies whose option names an operator", () => {
  for (const id of ["walk", "compact"]) expect(responseHtml([], operatorOf(params.operators, id), params.design), id).toContain("Each param");
});
