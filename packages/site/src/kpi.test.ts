import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { changelogFaults, changelogVersions, kpiProblems, releaseReading } from "@mark1russell7/site-pages";
import { emittedCells, fullEntries, kpiInput as kpiInputWith, OPERATOR_TARGETS, SCREENED_TARGETS, segmentOf, staleText, TARGET_DATES, trendLines, trendSegments, weeklyTrend, type KpiFacts, type SegmentedPoint, type SiteKpi, type SpaceFacts } from "./kpi.ts";

/** This function gives the data of the file as the build does: with the release reader of site-pages. */
const kpiInput = (facts: KpiFacts, now: number): SiteKpi => kpiInputWith(facts, now, releaseReading);

const at = (date: string): number => Date.parse(`${date}T12:00:00Z`);

const FACTS: KpiFacts = { picker: 31, strategies: 31, operators: 38, families: 20, lawPairs: 40, pages: ["The 31 strategies."], release: "0.8.0", tags: ["0.8.0", "0.7.0"], versionAt: "2026-11-01T00:00:00Z", shownReleases: ["0.8.0", "0.7.0"], changelogReleases: ["0.8.0", "0.7.0"], trend: [], explorer: false, commitAt: "2026-11-04T16:00:00Z", lawPairsAt: "2026-11-04T15:00:00Z", coverageAt: "2026-10-29T02:50:10Z" };

describe("the stale text", () => {
  it("counts each place with another count of strategies", () => {
    expect(staleText(["The 31 strategies.", "All 31 strategies."], 31)).toBe(0);
    expect(staleText(["The 8 strategies.", "Of 22 strategies, and 31 strategies."], 31)).toBe(2);
  });

  it("reads the versions of a changelog and leaves out a heading of another package", () => {
    const changelog = "# Changelog\n\n## 0.8.0\n\ntext\n\n## 0.8.0-rc.1\n\n## 0.7.0\r\n\n## old-package 0.1.1\n\n### 0.6.0\n";
    expect(changelogVersions(changelog)).toEqual(["0.8.0", "0.8.0-rc.1", "0.7.0"]);
  });

  describe("the releases on the news", () => {
    const NOW = Date.parse("2026-11-05T12:00:00Z");
    const OLD = "2026-11-01T00:00:00Z";
    const released = { release: "0.8.0", tags: ["0.8.0", "0.7.0", "0.6.0"], versionAt: OLD, shownReleases: ["0.8.0", "0.7.0", "0.6.0"], changelogReleases: ["0.8.0", "0.7.0", "0.6.0"] };
    const bumped = { ...released, release: "0.9.0", changelogReleases: ["0.9.0", ...released.changelogReleases] };
    const releaseRead = (facts: Partial<KpiFacts>): { stale: number; inFlight?: string } => {
      const measures = kpiInput({ ...FACTS, ...facts }, NOW).measures;
      const stale = measures.find((m) => m.id === "stale-text")!.value;
      const flight = measures.find((m) => m.id === "release-in-flight")!;
      return flight.value === 0 ? { stale } : { stale, inFlight: flight.unit!.replace("version ", "") };
    };

    it("reads 0 and no version in flight when the version has a tag and the news shows each version", () => {
      expect(releaseRead(released)).toEqual({ stale: 0 });
    });

    it("names a version with no tag and a version commit under 1 day old, and does not count it", () => {
      expect(releaseRead({ ...bumped, versionAt: "2026-11-05T11:00:00Z" })).toEqual({ stale: 0, inFlight: "0.9.0" });
    });

    it("counts a version with no tag and a version commit of 1 day or more, once", () => {
      expect(releaseRead({ ...bumped, versionAt: "2026-11-04T12:00:00Z" })).toEqual({ stale: 1 });
      expect(releaseRead({ ...bumped, versionAt: OLD })).toEqual({ stale: 1 });
    });

    it("counts a version with a tag that the news does not show, at any age", () => {
      expect(releaseRead({ ...released, shownReleases: ["0.7.0", "0.6.0"], versionAt: "2026-11-05T11:00:00Z" })).toEqual({ stale: 1 });
    });

    it("counts a missing middle release, also beside a version in flight", () => {
      expect(releaseRead({ ...released, shownReleases: ["0.8.0", "0.6.0"] })).toEqual({ stale: 1 });
      expect(releaseRead({ ...bumped, shownReleases: ["0.8.0", "0.6.0"], versionAt: "2026-11-05T11:00:00Z" })).toEqual({ stale: 1, inFlight: "0.9.0" });
    });

    it("reads 0 for a release on the list that the changelog does not name", () => {
      expect(releaseRead({ ...released, shownReleases: [...released.shownReleases, "0.1.0"] })).toEqual({ stale: 0 });
    });
  });

  it("states what the measure leaves out", () => {
    expect(kpiInput(FACTS, 0).measures.find((m) => m.id === "stale-text")?.notCounted).toContain("a script draws");
  });

  it("reads the changelog of the package with no fault", () => {
    expect(changelogFaults(readFileSync(new URL("../../packing/CHANGELOG.md", import.meta.url), "utf8"))).toEqual([]);
  });

  it("marks the break of the next release in its changesets, before the version pull request", () => {
    const folder = new URL("../../../.changeset/", import.meta.url);
    const texts = readdirSync(folder).filter((name) => name.endsWith(".md") && name !== "README.md").map((name) => readFileSync(new URL(name, folder), "utf8"));
    const minor = texts.filter((text) => /^"@mark1russell7\/packing": minor$/m.test(text)).map((text) => `- ${text.replace(/^---[\s\S]*?\n---\n+/, "")}`);
    const next = minor.length === 0 ? "" : `## 0.99.0\n\n### Minor Changes\n\n${minor.join("\n")}\n`;
    expect(changelogFaults(`# Changelog\n\n${next}\n## 0.1.0\n\nThe first release.\n`)).toEqual([]);
  });

  it("adds both to the measure of the file", () => {
    const value = (facts: KpiFacts): number | undefined => kpiInput(facts, 0).measures.find((m) => m.id === "stale-text")?.value;
    expect(value(FACTS)).toBe(0);
    expect(value({ ...FACTS, shownReleases: ["0.7.0"] })).toBe(1);
    expect(value({ ...FACTS, shownReleases: ["0.7.0"], pages: ["The 8 strategies."] })).toBe(2);
  });

  it("names a version in flight in its own measure, and reads 0 for the rest", () => {
    const flight = (facts: KpiFacts) => kpiInput(facts, Date.parse("2026-11-05T12:00:00Z")).measures.find((m) => m.id === "release-in-flight");
    expect(flight(FACTS)).toMatchObject({ value: 0, unit: "versions" });
    expect(flight({ ...FACTS, release: "0.9.0", versionAt: "2026-11-05T11:00:00Z" })).toMatchObject({ value: 1, unit: "version 0.9.0" });
  });
});

describe("the weekly trend", () => {
  it("needs points in two calendar weeks", () => {
    // These two days are a Sunday and a Monday, so they are in two weeks.
    expect(weeklyTrend(["2026-11-01", "2026-11-02"], at("2026-11-04"))).toBe(true);
    // These two days are a Wednesday and a Thursday of one week.
    expect(weeklyTrend(["2026-10-28", "2026-10-29"], at("2026-10-30"))).toBe(false);
    expect(weeklyTrend([], at("2026-11-04"))).toBe(false);
  });

  it("needs a last point of the last 7 days", () => {
    expect(weeklyTrend(["2026-10-01", "2026-10-29"], at("2026-11-04"))).toBe(true);
    expect(weeklyTrend(["2026-10-01", "2026-10-29"], at("2026-11-06"))).toBe(false);
  });
});

describe("the segments of the trend", () => {
  const point = (date: string, run: number, strategies?: string[], corpus = "c") => ({ date, run, corpus, ...(strategies === undefined ? {} : { strategies }) });
  const measure = (trend: readonly SegmentedPoint[], now: string) => kpiInput({ ...FACTS, trend: trendLines(trend) }, at(now)).measures.find((m) => m.id === "coverage-shown");
  const shown = (trend: readonly SegmentedPoint[], now: string): number | undefined => measure(trend, now)?.value;
  const m = "repeats 5, warmup 2";
  const shares = { f: 0.5 };

  it("continues a line over the entries common to two points, with the count", () => {
    const first = { ...point("2026-11-02", 1, ["a"]), method: m };
    const second = { ...point("2026-11-09", 2, ["a", "b"]), method: m, over: [{ strategies: ["a"], shares }] };
    const lines = trendSegments([first, second]);
    expect(lines.map((line) => line.map((p) => p.date))).toEqual([["2026-11-02", "2026-11-09"], ["2026-11-09"]]);
    expect(lines[0]![1]).toMatchObject({ strategies: ["a"], shares, commonOf: 2 });
    expect(shown([first, second], "2026-11-10")).toBe(1);
    expect(measure([first, second], "2026-11-10")?.unit).toBe("2 points on the same 1");
  });

  it("does not join two points that differ by one entry when the later point has no shares over the earlier list", () => {
    expect(shown([{ ...point("2026-11-02", 1, ["a"]), method: m }, { ...point("2026-11-09", 2, ["a", "b"]), method: m }], "2026-11-10")).toBe(0);
  });

  it("does not join two methods, also with one list", () => {
    expect(segmentOf({ ...point("2026-11-02", 1, ["a"]), method: m })).not.toBe(segmentOf({ ...point("2026-11-09", 2, ["a"]), method: `${m}, budget` }));
    expect(shown([{ ...point("2026-11-02", 1, ["a"]), method: m }, { ...point("2026-11-09", 2, ["a"]), method: `${m}, budget` }], "2026-11-10")).toBe(0);
  });

  it("starts a new line at a new family set, and counts only the points of one set", () => {
    const at1 = { ...point("2026-11-02", 1, ["a"]), method: m };
    const one = { ...point("2026-11-09", 2, ["a"]), method: m, families: "one" };
    const two = { ...point("2026-11-16", 3, ["a"]), method: m, families: "one" };
    const other = { ...point("2026-11-23", 4, ["a"]), method: m, families: "two" };
    expect(trendSegments([at1, one, two, other]).map((line) => line.map((p) => p.run))).toEqual([[1], [2, 3], [4]]);
    expect(measure([at1, one, two], "2026-11-17")).toMatchObject({ value: 1, unit: "2 points on the same 1" });
    expect(shown([one, other], "2026-11-24")).toBe(0);
    // A later point with a new entry continues only the line of its own set
    const wider = { ...point("2026-11-23", 5, ["a", "b"]), method: m, families: "two", over: [{ strategies: ["a"], shares }] };
    expect(trendSegments([one, wider]).map((line) => line.map((p) => p.run))).toEqual([[2], [5]]);
  });

  it("starts no line from a later point alone: an earlier list with no point gives nothing", () => {
    expect(trendSegments([{ ...point("2026-11-09", 2, ["a", "b"]), method: m, over: [{ strategies: ["a"], shares }] }])).toHaveLength(1);
  });

  it("says how many points give the 1 on one list", () => {
    expect(measure([{ ...point("2026-11-02", 1, ["a", "b"]), method: m }, { ...point("2026-11-09", 2, ["a", "b"]), method: m }], "2026-11-10")?.unit).toBe("2 points on the same 2");
    expect(measure([point("2026-11-09", 2, ["a"])], "2026-11-10")).not.toHaveProperty("unit");
  });

  it("keeps a point of a dispatch and a point of the schedule in one line (k185)", () => {
    const m = "repeats 5, warmup 2, budget";
    const trend = [{ ...point("2026-11-05", 1, ["a"]), method: m, trigger: "dispatch" }, { ...point("2026-11-09", 2, ["a"]), method: m, trigger: "schedule" }];
    expect(segmentOf(trend[0]!)).toBe(segmentOf(trend[1]!));
    expect(measure(trend, "2026-11-10")).toMatchObject({ value: 1, unit: "2 points on the same 1" });
  });

  it("keeps one corpus with one list in one segment, in any order of the list", () => {
    expect(segmentOf(point("2026-10-29", 1, ["a", "b"]))).toBe(segmentOf(point("2026-11-05", 2, ["b", "a"])));
    expect(segmentOf(point("2026-10-29", 1, ["a"]))).not.toBe(segmentOf(point("2026-11-05", 2, ["a", "b"])));
    expect(segmentOf(point("2026-10-29", 1, ["a"]))).not.toBe(segmentOf(point("2026-11-05", 2, ["a"], "other")));
  });

  it("keeps a point with no list alone, because its list is not known", () => {
    expect(trendSegments([point("2026-10-28", 1), point("2026-10-29", 2)])).toHaveLength(2);
  });

  it("does not count a trend over a change of the strategies", () => {
    // One new point in a later week, on a new list: this is the case that the old test of the dates read as 1.
    expect(shown([point("2026-10-29", 1, ["a"]), point("2026-11-05", 2, ["a", "b"])], "2026-11-06")).toBe(0);
    expect(shown([point("2026-10-29", 1, ["a"], "x"), point("2026-11-05", 2, ["a"], "y")], "2026-11-06")).toBe(0);
    expect(shown([point("2026-10-29", 1), point("2026-11-05", 2)], "2026-11-06")).toBe(0);
  });

  it("counts a trend with one list in two calendar weeks, beside a new list", () => {
    expect(shown([point("2026-10-29", 1, ["a"]), point("2026-11-05", 2, ["a"]), point("2026-11-05", 2, ["a", "b"])], "2026-11-06")).toBe(1);
  });

  it("reads 0 when no list has a point in the last 7 days and in a second week", () => {
    expect(shown([point("2026-10-29", 1, ["a"]), point("2026-11-05", 2, ["a"]), point("2026-11-05", 2, ["a", "b"])], "2026-11-13")).toBe(0);
  });

  it("gives the count of the entries over the corpora, with the corpora, the early rows and the date of the last run", () => {
    const entries = { measured: 54, planned: 64, notMeasured: 10, corpora: ["pack-a-v1", "pack-b-v1"], stopEarly: 3 };
    const file = kpiInput({ ...FACTS, trend: [{ dates: ["2026-11-05"] }], entries, entriesAt: "2026-11-03T00:00:00Z" }, at("2026-11-06"));
    expect(file.measures.find((m) => m.id === "measured-entries")).toMatchObject({ id: "measured-entries", value: 54, unit: "of 64 entries, over pack-a-v1, pack-b-v1; rows that stop early: 3", at: "2026-11-03T00:00:00Z" });
    expect(file.measures.find((m) => m.id === "unmeasured-entries")).toMatchObject({ id: "unmeasured-entries", value: 10, unit: "of 64 entries with no measured record", at: "2026-11-03T00:00:00Z" });
    expect(kpiInput(FACTS, at("2026-11-06")).measures.some((m) => m.id === "measured-entries" || m.id === "unmeasured-entries")).toBe(false);
  });

  // Roadmap item k197.
  it("gives the entries under half with each left-out word and its count, and no measure with no read share", () => {
    const shares = { read: 66, underHalf: 21, leftOut: { "other algorithm": 25 } };
    const file = kpiInput({ ...FACTS, trend: [{ dates: ["2026-11-05"] }], shares, entriesAt: "2026-11-03T00:00:00Z" }, at("2026-11-06"));
    expect(file.measures.find((m) => m.id === "entries-under-half")).toMatchObject({
      id: "entries-under-half",
      value: 21,
      unit: "of 66 entries with a read share measure under half of their records; left out: other algorithm 25, no meaning 0",
      at: "2026-11-03T00:00:00Z",
    });
    expect(kpiInput({ ...FACTS, shares: { ...shares, read: 0 } }, at("2026-11-06")).measures.some((m) => m.id === "entries-under-half")).toBe(false);
    expect(kpiInput(FACTS, at("2026-11-06")).measures.some((m) => m.id === "entries-under-half")).toBe(false);
  });
});

describe("the input families", () => {
  it("counts each pair of an area law and an aspect law one time", () => {
    const cells = [
      { area: "uniform", aspect: "wide", assortment: "a" },
      { area: "uniform", aspect: "wide", assortment: "b" },
      { area: "uniform", aspect: "fixed", assortment: "a" },
      { area: "pareto", aspect: "wide", assortment: "a" },
    ];
    expect(emittedCells(cells)).toBe(3);
    expect(emittedCells([])).toBe(0);
  });

  it("does not join two laws whose names join to the same text", () => {
    expect(emittedCells([{ area: "a|b", aspect: "c" }, { area: "a", aspect: "b|c" }])).toBe(2);
  });
});

describe("the measures of the space of strategies", () => {
  const time = "2026-11-03T00:00:00Z";
  const space: SpaceFacts = {
    byStage: { order: 11, placement: 23 },
    grammar: { configs: 7641, levels: 3 },
    variants: { distinct: 115, examined: 152, probes: 91, at: time },
    screened: { count: 14, of: 31, corpus: "pack-screen-v1", at: time },
    full: { count: 49, of: 58, at: time },
    model: { records: 0.36171, space: 0.0395, tolerance: 0.02, at: time },
    views: { measures: 4, dimensions: 4, at: time },
    regions: { solved: 3, read: 8, at: time },
  };
  const measures = (facts: Partial<SpaceFacts> = {}) => kpiInput({ ...FACTS, space: { ...space, ...facts } }, 0).measures;
  const value = (id: string, facts?: Partial<SpaceFacts>): number | undefined => measures(facts).find((m) => m.id === id)?.value;

  it("gives each measure of the plan, with the operators of each stage", () => {
    const ids = ["operators-order", "operators-placement", "distinct-variants", "grammar-strategies", "screened-strategies", "fully-measured-strategies", "fitted-model-share", "fitted-model-share-space", "generated-views", "solved-share"];
    expect(ids.map((id) => value(id))).toEqual([11, 23, 115, 7641, 14, 49, 0.3617, 0.0395, 16, 0.375]);
    expect(measures().find((m) => m.id === "solved-share")?.unit).toBe("share: 3 of 8 regions with a read");
    expect(measures().find((m) => m.id === "distinct-variants")?.at).toBe(time);
  });

  it("gives each measure a target or the reason for none, and not the two", () => {
    const more: Partial<KpiFacts> = {
      space,
      entries: { measured: 4, planned: 5, notMeasured: 1, corpora: ["a"], stopEarly: 0 },
      shares: { read: 4, underHalf: 1, leftOut: {} },
      skips: { owed: 1, composition: 1, otherAlgorithm: 0, noMeaning: 0, notRead: 1 },
    };
    const all = kpiInput({ ...FACTS, ...more }, 0).measures;
    expect(all).toHaveLength(24);
    expect(all.filter((m) => (m.targets === undefined) === (m.noTarget === undefined)).map((m) => m.id)).toEqual([]);
    expect(all.filter((m) => m.targets?.length === 0 || m.noTarget?.trim() === "").map((m) => m.id)).toEqual([]);
  });

  it("puts the target of a share at its denominator, and the first power of ten above a count", () => {
    const targets = Object.fromEntries(measures().flatMap((m) => (m.targets === undefined ? [] : [[m.id, m.targets]])));
    expect(targets).toMatchObject({ operators: [...OPERATOR_TARGETS], "screened-strategies": [...SCREENED_TARGETS] });
    expect(targets["fully-measured-strategies"]).toEqual([{ value: 58, by: TARGET_DATES.rung }]);
    expect(targets["picker-strategies"]).toEqual([{ value: 31, by: TARGET_DATES.held }]);
    expect(targets["distinct-variants"]).toEqual([{ value: 1000, by: TARGET_DATES.rung }]);
    // A target only rises
    for (const list of [OPERATOR_TARGETS, SCREENED_TARGETS]) {
      expect(list.map((t) => t.value)).toEqual(list.map((t) => t.value).sort((a, b) => a - b));
      expect(list.map((t) => t.by)).toEqual(list.map((t) => t.by).sort());
    }
    expect(OPERATOR_TARGETS.at(-1)!.value).toBeGreaterThanOrEqual(250);
    expect(SCREENED_TARGETS.at(-1)!.value).toBeGreaterThanOrEqual(5000);
  });

  it("gives no share with no read, in place of a 0", () => {
    expect(value("solved-share", { regions: { solved: 0, read: 0, at: time } })).toBeUndefined();
    expect(value("fitted-model-share-space", { model: { ...space.model, space: null } })).toBeUndefined();
    expect(kpiInput(FACTS, 0).measures.some((m) => m.id === "distinct-variants")).toBe(false);
  });

  it("gives a file that the format kpi/1 accepts", () => {
    const file = kpiInput({ ...FACTS, space }, 0);
    expect(kpiProblems({ format: "kpi/1", commit: "0".repeat(40), ...file })).toEqual([]);
  });

  it("stops the build for a measure with no target and no reason", () => {
    const { requireTargets, ...file } = kpiInput({ ...FACTS, space }, 0);
    const problems = (measures: SiteKpi["measures"]): string[] => kpiProblems({ format: "kpi/1", commit: "0".repeat(40), ...file, measures }, at("2026-11-05"), { requireTargets });
    expect(problems(file.measures)).toEqual([]);
    const index = file.measures.findIndex((m) => m.targets !== undefined);
    const { targets: _targets, ...bare } = file.measures[index]!;
    expect(problems(file.measures.with(index, bare)).join(" ")).toContain("target");
  });

  it("counts an entry as fully measured only with each owed record in each row", () => {
    const row = (entry: string, measured: number, records: number, more = {}) => ({ entry, measured, records, stopped: 0, ...more });
    const rows = [
      { entries: [row("whole", 5, 5), row("half", 2, 5), row("left-out", 3, 5, { leftOut: { "no meaning": 2 } }), row("stopped", 5, 5, { stopped: 1 }), row("none", 0, 0)] },
      { entries: [row("whole", 7, 7), row("later", 7, 7)] },
      { entries: [row("later", 6, 7)] },
    ];
    expect(fullEntries(rows)).toEqual({ count: 2, of: 6 });
  });
});

describe("the file", () => {
  it("has the project and the eight measures", () => {
    const file = kpiInput(FACTS, Date.parse("2026-11-04T17:00:00.500Z"));
    expect(file.project).toBe("packing");
    expect(Object.fromEntries(file.measures.map((m) => [m.id, m.value]))).toEqual({ "picker-strategies": 31, operators: 38, "stale-text": 0, "release-in-flight": 0, "input-families": 20, "law-pairs-covered": 40, "coverage-shown": 0, "explorer-live": 0 });
  });

  it("gives each measure the time of its data and not the time of the build", () => {
    const file = kpiInput({ ...FACTS, trend: [{ dates: ["2026-10-28", "2026-10-21"] }] }, Date.parse("2026-11-04T17:00:00Z"));
    const times = Object.fromEntries(file.measures.map((m) => [m.id, m.at]));
    expect(times["picker-strategies"]).toBe(FACTS.commitAt);
    expect(times["operators"]).toBe(FACTS.commitAt);
    expect(times["stale-text"]).toBe(FACTS.commitAt);
    expect(times["law-pairs-covered"]).toBe(FACTS.lawPairsAt);
    expect(times["input-families"]).toBe(FACTS.lawPairsAt);
    expect(times["coverage-shown"]).toBe("2026-10-28T00:00:00Z");
    expect(file.at).toBe("2026-10-28T00:00:00Z");
  });

  it("takes the time of the coverage file when the trend is empty", () => {
    const file = kpiInput(FACTS, 0);
    expect(file.measures.find((m) => m.id === "coverage-shown")?.at).toBe(FACTS.coverageAt);
    expect(file.at).toBe(FACTS.coverageAt);
  });

  it("gives the same file at another build time", () => {
    const facts = { ...FACTS, trend: [{ dates: ["2026-11-02", "2026-10-28"] }] };
    expect(kpiInput(facts, at("2026-11-04"))).toEqual(kpiInput(facts, at("2026-11-05")));
  });

  it("tells the page of the explorer", () => {
    const file = kpiInput({ ...FACTS, explorer: true }, 0);
    expect(file.measures.find((m) => m.id === "explorer-live")?.value).toBe(1);
  });
});
