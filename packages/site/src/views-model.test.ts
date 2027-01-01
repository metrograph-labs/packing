import { readFileSync } from "node:fs";
import { checkRegistry, type Objective, OBJECTIVE_SCHEMA, objectiveProblems } from "@mark1russell7/layout-contract";
import { parseResponseRecord, type ResponseDimension, type ResponseMeasure, type ResponsePoint } from "@mark1russell7/rigor-statistics";
import { describe, expect, it } from "vitest";
import { bestAt, BINS, everyFront, everyView, everyWinMap, levelsOf, meansInOrder, unitValue, rankHtml, strategyMeans, viewNote, viewsHtml, viewSvg, winMap, winMapHtml, type ViewData } from "./views-model.ts";
import { RECORD_OBJECTIVE, rankRecord, recordRegistry } from "./record-rank.ts";

const file = parseResponseRecord(JSON.parse(readFileSync(new URL("../data/response-coverage.json", import.meta.url), "utf8")));
if (!file.ok) throw new Error("The record has faults.");
const record = file.record;

// A made-up record: 3 strategies, 2 families, 2 counts, one spec for each pair and one measure for each direction.
const strategies = ["a", "b", "<c>"];
const dimensions: ResponseDimension[] = [
  { id: "strategy", label: "strategy", unit: "", kind: "categorical", levels: strategies },
  { id: "family", label: "family", unit: "", kind: "categorical", levels: ["x", "y"] },
  { id: "count", label: "count", unit: "", kind: "ordinal", levels: [10, 100] },
];
const measures: ResponseMeasure[] = [
  { id: "fill", label: "fill", unit: "share", direction: "higher" },
  { id: "ms", label: "time", unit: "ms", direction: "lower" },
  { id: "depth", label: "depth", unit: "", direction: "none" },
];
const point = (strategy: string, family: string, count: number, fill: number | null, ms: number | null): ResponsePoint => ({
  id: `${strategy}|${family}.${count}`,
  group: `${family}.${count}`,
  values: { strategy, family, count },
  measures: { fill, ms, depth: 1 },
});
const made = (points: readonly ResponsePoint[]): ViewData => ({
  dimensions,
  measures,
  points,
  models: [{ kind: "table", measure: "ms", scale: "log", dimensions: [], cells: [] } as unknown as ViewData["models"][number]],
});
const small = made([
  point("a", "x", 10, 0.9, 1),
  point("a", "x", 100, 0.8, 100),
  point("a", "y", 10, 0.5, 10),
  point("b", "x", 10, 0.7, 2),
  point("b", "x", 100, 0.7, 2),
  point("b", "y", 10, 0.5, 2),
  point("<c>", "x", 10, 0.95, 3),
  point("<c>", "x", 100, null, null),
]);

describe("the levels of a dimension", () => {
  it("keeps the levels of a categorical and an ordinal dimension", () => {
    expect(levelsOf(dimensions[1]!)).toMatchObject({ names: ["x", "y"], ordered: false });
    expect(levelsOf(dimensions[2]!)).toMatchObject({ names: ["10", "100"], ordered: true });
    expect(levelsOf(dimensions[2]!).at(100)).toBe(1);
    expect(levelsOf(dimensions[2]!).at(null)).toBe(-1);
  });

  it("puts a continuous dimension in bins, with the two ends inside", () => {
    const line = levelsOf({ id: "k", label: "k", unit: "", kind: "continuous", range: [0, 8] });
    expect(line.names).toHaveLength(BINS);
    expect([0, 0.99, 1, 8].map(line.at)).toEqual([0, 0, 1, BINS - 1]);
    expect([-1, 9, null].map(line.at)).toEqual([-1, -1, -1]);
    const log = levelsOf({ id: "k", label: "k", unit: "", kind: "continuous", range: [1, 10 ** BINS], log: true });
    expect([1, 10, 100].map(log.at)).toEqual([0, 1, 2]);
  });
});

describe("each view of a record", () => {
  it("has each measure against each dimension of the served record", () => {
    const views = everyView(record);
    expect(views.map((v) => `${v.measure.id}|${v.dimension.id}`)).toEqual(record.measures.flatMap((m) => record.dimensions.map((d) => `${m.id}|${d.id}`)));
    expect(views).toHaveLength(16);
    expect(views.filter((v) => v.dimension.id !== "strategy").every((v) => v.lines.length === 30)).toBe(true);
  });

  it("gives the mean of the measured points, and a geometric mean for a log measure", () => {
    const views = everyView(small);
    const of = (m: string, d: string) => views.find((v) => v.measure.id === m && v.dimension.id === d)!;
    expect(of("fill", "family").lines[0]!.means).toEqual([expect.closeTo(0.85, 12), 0.5]);
    expect(of("ms", "family").lines[0]!.means).toEqual([expect.closeTo(10, 9), expect.closeTo(10, 9)]);
    expect(of("fill", "count").lines[2]!.means).toEqual([0.95, null]);
    expect(of("fill", "strategy").lines).toHaveLength(1);
    expect(of("fill", "strategy").levels).toEqual(strategies);
  });

  it("gives the best strategies of a level, with each tie, and none for a measure with no direction", () => {
    const views = everyView(small);
    expect(bestAt(views[1]!, 1)).toEqual(["a", "b"]);
    expect(bestAt(views.find((v) => v.measure.id === "depth")!, 0)).toEqual([]);
    expect(viewNote(views[1]!, "a")).toBe("More is better. a has the best mean at 1 of 2 levels.");
  });
});

describe("the win maps", () => {
  it("gives a map for each measure with a direction and each pair of dimensions", () => {
    expect(everyWinMap(record)).toHaveLength(4 * 3);
    expect(everyWinMap(small).map((m) => m.measure.id)).toEqual(["fill", "ms"]);
  });

  it("gives the winner, the tie, the empty cell and the clear win", () => {
    const { cells } = winMap(small, "fill", "family", "count");
    expect(cells.map((c) => c.best)).toEqual([["<c>"], ["a"], ["a", "b"], []]);
    expect(cells.map((c) => c.clear)).toEqual([true, true, false, false]);
    expect(cells[3]).toMatchObject({ specs: 0, value: null });
  });

  it("does not give a cell to a strategy that finished only some of its specs", () => {
    // Over the family x, the strategy <c> has only the easy spec. Its mean 0.95 is the highest, and it does not win.
    const one = made(small.points.map((p) => ({ ...p, values: { ...p.values, family: "x", count: 10 } })));
    const [cell] = winMap(one, "fill", "family", "count").cells;
    expect(cell).toMatchObject({ specs: 3, best: ["a"] });
  });

  it("does not call a win clear when another strategy is better on one spec", () => {
    const flip = made([point("a", "x", 10, 0.9, 1), point("a", "x", 100, 0.6, 1), point("b", "x", 10, 0.7, 1), point("b", "x", 100, 0.7, 1)].map((p) => ({ ...p, values: { ...p.values, count: 10 } })));
    expect(winMap(flip, "fill", "family", "count").cells[0]).toMatchObject({ best: ["a"], clear: false, specs: 2 });
  });

  it("refuses a name that the record does not have", () => {
    expect(() => winMap(small, "gap", "family", "count")).toThrow(RangeError);
    expect(() => winMap(small, "fill", "family", "shape")).toThrow(RangeError);
  });
});

describe("the fronts and the rank of a record", () => {
  it("gives the front of each pair of measures, with the best strategy of each axis on it", () => {
    const fronts = everyFront(record);
    expect(fronts).toHaveLength(6);
    for (const f of fronts) {
      const on = f.points.filter((p) => p.front);
      const sign = f.y.direction === "higher" ? 1 : -1;
      expect(Math.max(...on.map((p) => sign * p.y))).toBe(Math.max(...f.points.map((p) => sign * p.y)));
    }
    expect(fronts.every((f) => f.points.length === 29)).toBe(true);
  });

  it("ranks by the first tier, and a tie goes to the next tier", () => {
    // The mean times are 10, 2 and 3 ms, so b and <c> are 1/8 of the range apart.
    const by = (tolerance?: number): Objective => ({ schema: OBJECTIVE_SCHEMA, id: "test", tiers: [{ terms: [{ measure: "ms" }], ...(tolerance === undefined ? {} : { tolerance }) }, { terms: [{ measure: "fill" }] }] });
    expect(rankRecord(small, by()).map((s) => s.id)).toEqual(["b", "<c>", "a"]);
    expect(rankRecord(small, by(0.2)).map((s) => s.id)).toEqual(["<c>", "b", "a"]);
  });

  it("leaves out a strategy with no value of the objective, and takes measures of the served record", () => {
    const ranked = rankRecord(record);
    expect(ranked).toHaveLength(29);
    expect(ranked.map((s) => s.id)).not.toContain("push");
    expect(objectiveProblems(RECORD_OBJECTIVE, recordRegistry(record))).toEqual([]);
    expect(strategyMeans(record)).toHaveLength(30);
  });

  it("gives the means in the order of a list of ids, and refuses an id that the record does not have", () => {
    expect(meansInOrder(small, ["b", "a"])).toEqual([strategyMeans(small)[1], strategyMeans(small)[0]]);
    expect(() => meansInOrder(small, ["b", "gone"])).toThrow('the strategy "gone"');
  });

  it("makes a registry of the measures with a direction, and refuses an objective over another measure", () => {
    expect(checkRegistry(recordRegistry(small))).toEqual([]);
    expect(recordRegistry(small).map((e) => e.id)).toEqual(["fill", "ms"]);
    const depth: Objective = { schema: OBJECTIVE_SCHEMA, id: "depth", tiers: [{ terms: [{ measure: "depth" }] }] };
    expect(() => rankRecord(small, depth)).toThrow(/"depth" is not in the registry/);
  });
});

describe("the drawings of the views", () => {
  const views = everyView(small);

  it("draws a line for an ordered dimension and marks for another dimension, and escapes each name", () => {
    const count = viewSvg(views[2]!, "a");
    expect(count.match(/<path/g)).toHaveLength(3);
    expect(count.match(/class="vline on"/g)).toHaveLength(1);
    const family = viewSvg(views[1]!, "<c>");
    expect(family).not.toContain("<path");
    expect(family).toContain("&lt;c&gt;, x: 95.0%");
    expect(family).not.toContain("<c>");
  });

  it("breaks a line at a level with no value", () => {
    const gap = viewSvg({ ...views[2]!, levels: ["1", "2", "3"], lines: [{ id: "a", means: [0.1, null, 0.3] }] }, "a");
    expect(/ d="([^"]+)"/.exec(gap)![1]!.match(/M/g)).toHaveLength(2);
    expect(gap).not.toContain("L");
  });

  it("says that a view has no measured point", () => {
    expect(viewSvg({ ...views[1]!, lines: [{ id: "a", means: [null, null] }] }, "a")).toContain("no measured point");
  });

  it("gives one chart for each view, and one cell for each pair of levels", () => {
    expect(viewsHtml(views, "a").match(/<figure/g)).toHaveLength(9);
    const html = winMapHtml(winMap(small, "fill", "family", "count"), "a");
    expect(html.match(/<td class="win/g)).toHaveLength(3);
    expect(html).toContain("2 tie");
    expect(html).toContain("2 of 4 wins are clear");
    expect(rankHtml(small, rankRecord(small, { schema: OBJECTIVE_SCHEMA, id: "fill", tiers: [{ terms: [{ measure: "fill" }] }] }), "a").match(/<tr class="on"/g)).toHaveLength(1);
  });

  // The check of the built site fails on a table that goes out of view on a phone with no cue.
  it("puts each table in a box that scrolls, with a cue, a tab stop and a name", () => {
    for (const html of [winMapHtml(winMap(small, "fill", "family", "count"), "a"), rankHtml(small, rankRecord(small, { schema: OBJECTIVE_SCHEMA, id: "fill", tiers: [{ terms: [{ measure: "fill" }] }] }), "a")]) {
      expect(html).toMatch(/^<div class="scroll scroll-cue" tabindex="0" aria-label="The [^"]+"><table/);
    }
  });

  it("gives the text of a value with its unit", () => {
    expect([unitValue(measures[0]!, 0.5), unitValue(measures[1]!, 0.01234), unitValue(measures[2]!, 12345)]).toEqual(["50.0%", "0.0123 ms", "12,345"]);
  });
});
