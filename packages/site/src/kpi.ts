// The numbers of the file `kpi.json` of the site (roadmap item k145). Each value comes from the registry or from a file of the site,
// so no reader copies a number from a page. The build writes the file with `siteKpi` of `@mark1russell7/site-pages`.

import type { releaseReading } from "@mark1russell7/site-pages";
import { LEFT_OUT_WORDS, type LeftOutWord } from "./data.ts";

/** The name of the project in the file. */
export const KPI_PROJECT = "packing";

/** What the measure `stale-text` leaves out. */
const STALE_TEXT_NOT_COUNTED = "The count reads index.html and content/about.md, and the versions of the news against the changelog and the package. It leaves out the other pages and the text that a script draws.";

/** The text of what the count of the operators leaves out. */
const OPERATORS_NOT_COUNTED = "The count reads the operators of packSpace. It leaves out the param values and the options that change nothing or only choose a member. A param value is a variant, not an operator.";

/** The most days from the last point of the coverage trend to the build, for a weekly trend. */
const TREND_MAX_DAYS = 7;

/** The least count of calendar weeks with a point, for a trend. */
const TREND_MIN_WEEKS = 2;

const DAY_MS = 86_400_000;

/** One planned value of a measure, with the date for it as YYYY-MM-DD. */
export interface SiteTarget {
  readonly value: number;
  readonly by: string;
}

/** The targets of the count of the operators. A target only rises, so a missed date stays in the list. */
export const OPERATOR_TARGETS: readonly SiteTarget[] = [
  { value: 120, by: "2026-11-15" },
  { value: 250, by: "2026-11-22" },
];

/** The targets of the count of the screened strategies. */
export const SCREENED_TARGETS: readonly SiteTarget[] = [
  { value: 1000, by: "2026-11-15" },
  { value: 5000, by: "2026-11-22" },
];

/** The dates of the other targets. `docs/BENCH.md` gives each target ("The measures of the space"). */
export const TARGET_DATES = Object.freeze({
  /** The measures that must read their target at each build: the live pages, the text and the owed reads. */
  held: "2026-12-31",
  /** The gaps that a run of the bench closes. */
  runs: "2027-01-31",
  /** The first power of ten above the value of 2026-12-22. */
  rung: "2027-03-31",
});

/** The cells of the 9 area laws and the 5 aspect laws of the corpora. */
export const LAW_CELLS = 45;

/** The pairs of two item laws (roadmap item k146). */
export const LAW_PAIRS = 87;

/** The reasons of the measures that have no target. */
const NO_TARGET = Object.freeze({
  stage: "The plan is on the measure operators. A stage has no plan of its own.",
  grammar: "This count follows the declared params. A larger space is not better by itself. The plan is on screened-strategies.",
  views: "This count is the product of the measures and the dimensions of the explorer. More views are not better by themselves.",
  solved: "No plan names the regions that a solver closes next. The target comes with that plan.",
  flight: "This measure is a state, not a quality. It reads 1 from a release commit to its tag.",
  composition: "A named composition lifts these records, so no entry owes them. The plan is on skips-owed.",
  measured: "This count follows the planned entries. The plan is on unmeasured-entries.",
});

/** This function gives a list with one target. */
const target = (value: number, by: string): SiteTarget[] => [{ value, by }];

/** One measure of the file. Each measure has `targets` or `noTarget`, and a test holds this rule. */
export interface SiteMeasure {
  readonly id: string;
  readonly value: number;
  readonly unit?: string;
  readonly at: string;
  /** The text that states what the count leaves out, for a count that reads only a part of the site. */
  readonly notCounted?: string;
  /** The planned values, in the order of their dates. */
  targets?: SiteTarget[];
  /** The reason that the measure has no target. */
  readonly noTarget?: string;
}

/** The facts of the space of strategies: its operators, its reads and its views. Each time `at` is in UTC. */
export interface SpaceFacts {
  /** The count of the operators of each stage, from `countOperators`. */
  readonly byStage: Readonly<Record<string, number>>;
  /** The count of the configs that the grammar gives with no composite, from `spaceSize`, and the levels of each number param. */
  readonly grammar: { readonly configs: number; readonly levels: number };
  /** The counts of `data/distinct-variants.json`. */
  readonly variants: { readonly distinct: number; readonly examined: number; readonly probes: number; readonly at: string };
  /** The strategies with a measured record on each input of the screen corpus. */
  readonly screened: { readonly count: number; readonly of: number; readonly corpus: string; readonly at: string };
  /** The entries of the bench with a measured record for each record that they owe. */
  readonly full: { readonly count: number; readonly of: number; readonly at: string };
  /** The shares of `pack.fill` that the fitted model predicts: over the measured records, and over a sample of the space. */
  readonly model: { readonly records: number; readonly space: number | null; readonly tolerance: number; readonly at: string };
  /** The counts of the measures and the dimensions of the response record. Each pair is a view of the explorer. */
  readonly views: { readonly measures: number; readonly dimensions: number; readonly at: string };
  /** The count of the solved regions and of the regions with a read. */
  readonly regions: { readonly solved: number; readonly read: number; readonly at: string };
}

/** This function gives a share with 4 decimals, as the data files hold it. */
const share4 = (value: number): number => Math.round(value * 10_000) / 10_000;

/**
 * This function gives the entries with each owed record measured, and the entries with a record. A record with a word of
 * `LEFT_OUT_WORDS` is not owed. An entry that a budget stopped is not fully measured.
 */
export function fullEntries(rows: readonly { readonly entries: readonly { readonly entry: string; readonly measured: number; readonly records: number; readonly stopped: number; readonly leftOut?: Partial<Record<LeftOutWord, number>> }[] }[]): { count: number; of: number } {
  const full = new Map<string, boolean>();
  for (const e of rows.flatMap((row) => row.entries)) {
    const leftOut = LEFT_OUT_WORDS.reduce((sum, word) => sum + (e.leftOut?.[word] ?? 0), 0);
    full.set(e.entry, (full.get(e.entry) ?? true) && e.stopped === 0 && e.measured > 0 && e.measured === e.records - leftOut);
  }
  return { count: [...full.values()].filter(Boolean).length, of: full.size };
}

/** This function gives the measures of the space of strategies. A measure with no plan gives its reason. */
export function spaceMeasures(facts: SpaceFacts, commitAt: string): SiteMeasure[] {
  const { grammar, variants, screened, full, model, views, regions } = facts;
  return [
    ...Object.entries(facts.byStage).map(([stage, value]) => ({ id: `operators-${stage}`, value, unit: "operators", at: commitAt, noTarget: NO_TARGET.stage })),
    {
      id: "distinct-variants",
      value: variants.distinct,
      unit: `of ${variants.examined} variants with one changed param, on ${variants.probes} probes`,
      at: variants.at,
      notCounted: "The count reads one param at a time, at 3 levels of each number param. It leaves out the params that read a clock.",
      targets: target(1000, TARGET_DATES.rung),
    },
    {
      id: "grammar-strategies",
      value: grammar.configs,
      unit: `configs with no composite, at ${grammar.levels} levels of each number param`,
      at: commitAt,
      notCounted: "The count leaves out each config with a composite, because their count has no useful limit.",
      noTarget: NO_TARGET.grammar,
    },
    { id: "screened-strategies", value: screened.count, unit: `of ${screened.of} strategies, with a record on each input of ${screened.corpus}`, at: screened.at, targets: [...SCREENED_TARGETS] },
    { id: "fully-measured-strategies", value: full.count, unit: `of ${full.of} entries with a record, each owed record measured`, at: full.at, targets: target(full.of, TARGET_DATES.rung) },
    { id: "fitted-model-share", value: share4(model.records), unit: `of the measured records, with pack.fill within ${model.tolerance} of the held-out prediction`, at: model.at, targets: target(0.9, TARGET_DATES.rung) },
    // The records are a small part of the space, so the share over the space has its own measure.
    ...(model.space === null ? [] : [{ id: "fitted-model-share-space", value: share4(model.space), unit: `of a stratified sample of the space, with pack.fill within ${model.tolerance}`, at: model.at, targets: target(0.1, TARGET_DATES.rung) }]),
    { id: "generated-views", value: views.measures * views.dimensions, unit: `views of ${views.measures} measures against ${views.dimensions} dimensions in the explorer`, at: views.at, noTarget: NO_TARGET.views },
    // With no region that reads, a share has no value. So the measure is not in the file.
    ...(regions.read === 0 ? [] : [{ id: "solved-share", value: share4(regions.solved / regions.read), unit: `share: ${regions.solved} of ${regions.read} regions with a read`, at: regions.at, noTarget: NO_TARGET.solved }]),
  ];
}

/** The data of the file, for the writer of the file. The time `at` is the time of the oldest measure. */
export interface SiteKpi {
  readonly project: string;
  readonly at: string;
  /** With `true`, a measure with no target and no reason stops the build of the site. */
  readonly requireTargets: true;
  measures: SiteMeasure[];
}

/** The reasons of a pair that a wall budget ended. They have no word, because the strategy did not refuse the input. */
const BUDGET_REASONS: ReadonlySet<string> = new Set(["over budget", "not run: over budget at this size", "not run: job budget"]);

/** This function tells if a skip reason comes from a wall budget. */
export const isBudgetReason = (reason: string): boolean => BUDGET_REASONS.has(reason);

/** The skipped records of a snapshot of a corpus, by the word of their reason. A wall budget stays out of this count. */
export interface SkipCounts {
  /** The records with the word `not done`. They are coverage still owed by the entry itself, apart from a measured row. */
  readonly owed: number;
  /** The records with the word `composition`. A named composition of the entry lifts them, so the entry does not owe them (roadmap item k198). */
  readonly composition: number;
  readonly otherAlgorithm: number;
  readonly noMeaning: number;
  /** The records with no read: the word `not read`, a reason with no word, and a snapshot with no reasons. */
  readonly notRead: number;
}

/** The parts of a summary of a strategy that `skipCounts` reads. */
export interface SkipSummary {
  readonly skipped: number;
  readonly reasons?: readonly { readonly reason: string; readonly count: number; readonly word?: string }[];
}

/** This function counts the skipped records of some strategies by word. Records with no word count as `notRead`, so no record gets a word by default. */
export function skipCounts(strategies: readonly SkipSummary[]): SkipCounts {
  const count = { owed: 0, composition: 0, otherAlgorithm: 0, noMeaning: 0, notRead: 0 };
  for (const s of strategies) {
    const reasons = s.reasons ?? [];
    const listed = reasons.reduce((sum, r) => sum + r.count, 0);
    count.notRead += Math.max(0, s.skipped - listed);
    for (const r of reasons) {
      if (isBudgetReason(r.reason)) continue;
      if (r.word === "not done") count.owed += r.count;
      else if (r.word === "composition") count.composition += r.count;
      else if (r.word === "other algorithm") count.otherAlgorithm += r.count;
      else if (r.word === "no meaning") count.noMeaning += r.count;
      else count.notRead += r.count;
    }
  }
  return count;
}

/** The facts that the measures read. */
export interface KpiFacts {
  /** The count of the strategies of the demo. */
  readonly picker: number;
  /** The count of the strategies of the registry. */
  readonly strategies: number;
  /** The count of the operators of `packSpace`: one for each mechanism of a stage, from `packOperators` (roadmap item k215). */
  readonly operators: number;
  /** The count of the cells of an area law and an aspect law that the corpus emits, from the cells of `data/law-cover.json`. */
  readonly families: number;
  /** The count of the pairs of two item laws that the corpus emits, from `data/law-cover.json`. */
  readonly lawPairs: number;
  /** The text of each page that states a count. */
  readonly pages: readonly string[];
  /** The version of the package at the build. */
  readonly release: string;
  /** The versions that have a tag. */
  readonly tags: readonly string[];
  /** The time of the commit that set the version of the package, in UTC. */
  readonly versionAt: string;
  /** The versions that the page of the news shows, from `data/releases.json`. */
  readonly shownReleases: readonly string[];
  /** The versions of `CHANGELOG.md`. */
  readonly changelogReleases: readonly string[];
  /** The dates of each segment of the coverage trend, as YYYY-MM-DD. */
  readonly trend: readonly TrendLine[];
  /** The entries of the bench with a measured record in any run of `data/measured-entries.json`, the corpora of these runs and the rows that stop early. */
  readonly entries?: { readonly measured: number; readonly planned: number; readonly notMeasured: number; readonly corpora: readonly string[]; readonly stopEarly: number };
  /**
   * The measured shares of the entries (roadmap item k197): the entries with a read share, the entries under `UNDER_HALF`,
   * and the left-out records by word. An entry has no read share when a row of it comes from an earlier bench.
   */
  readonly shares?: { readonly read: number; readonly underHalf: number; readonly leftOut: Partial<Record<LeftOutWord, number>> };
  /** The date of the last run of `data/measured-entries.json`, in UTC. */
  readonly entriesAt?: string;
  /** The skipped records of the stored snapshots of the corpora, by word. */
  readonly skips?: SkipCounts;
  /** The time of the last commit of a stored snapshot of a corpus, in UTC. */
  readonly skipsAt?: string;
  /** The value `true` when the site has the page of the response explorer. */
  readonly explorer: boolean;
  /** The facts of the space of strategies. */
  readonly space?: SpaceFacts;
  /** The time of the commit of the build, in UTC. */
  readonly commitAt: string;
  /** The time of the last commit of `data/law-cover.json`, in UTC. */
  readonly lawPairsAt: string;
  /** The time of the last commit of `data/coverage.json`, in UTC. */
  readonly coverageAt: string;
}

/** This function counts the places in the text of the pages that state a count of strategies that differs from the registry. */
export function staleText(pages: readonly string[], strategies: number): number {
  return pages.flatMap((text) => [...text.matchAll(/(\d+) strategies/g)]).filter((m) => Number(m[1]) !== strategies).length;
}

/** This function gives the number of the calendar week of a day, with the week from Monday to Sunday. */
const weekOf = (day: number): number => Math.floor((day + 3 * DAY_MS) / (7 * DAY_MS));

/** The parts of a point of the coverage trend that give its segment. */
export interface SegmentedPoint {
  readonly date: string;
  readonly run: number | null;
  readonly corpus: string;
  readonly strategies?: readonly string[];
  readonly method?: string;
  /** The hash of the family set of the run: the families of the sampler and the corpora of the prior. */
  readonly families?: string;
  /** The shares of this point over each earlier list that it contains, with one method. */
  readonly over?: readonly { readonly strategies: readonly string[]; readonly shares: Readonly<Record<string, number>>; readonly records?: number }[];
}

/**
 * This function gives the segment of a point: one corpus, one method, one family set and one list of strategies.
 * A point with no list is a segment alone, because its list is not known.
 */
export const segmentOf = (p: SegmentedPoint): string =>
  p.strategies === undefined ? `${p.corpus}|${p.date}|${String(p.run)}` : `${p.corpus}|${p.method ?? ""}|${p.families ?? ""}|${[...p.strategies].sort().join(",")}`;

/**
 * This function gives the points of each segment of a trend, in the order of the trend.
 * A newly measured entry does not restart a line. The later point has its shares over the earlier list.
 * A copy of the point with these shares continues the line of that list, with `commonOf` as the count of the strategies of the point.
 * The new entry starts its own line.
 * A change of the method breaks a line. A new family set breaks it too, because a new family or corpus changes the prior and the draws of a point.
 */
export function trendSegments<P extends SegmentedPoint>(trend: readonly P[]): P[][] {
  const out = new Map<string, P[]>();
  for (const p of trend) {
    out.set(segmentOf(p), [...(out.get(segmentOf(p)) ?? []), p]);
    for (const o of p.over ?? []) {
      const copy = { ...p, strategies: o.strategies, shares: o.shares, ...(o.records === undefined ? {} : { records: o.records }), commonOf: p.strategies?.length } as P;
      const points = out.get(segmentOf(copy));
      if (points !== undefined) out.set(segmentOf(copy), [...points, copy]);
    }
  }
  return [...out.values()];
}

/** The area law and the aspect law of one cell of `data/law-cover.json` */
export interface LawCell {
  readonly area: string;
  readonly aspect: string;
}

/** This function gives the count of the different pairs of an area law and an aspect law in the cells. */
export const emittedCells = (cells: readonly LawCell[]): number => new Set(cells.map((cell) => JSON.stringify([cell.area, cell.aspect]))).size;

/** One line of the coverage trend for the measures: its dates and its count of strategies, when the points have a list. */
export interface TrendLine {
  readonly dates: readonly string[];
  readonly strategies?: number;
}

/** This function gives the lines of a trend for the measures. */
export const trendLines = (trend: readonly SegmentedPoint[]): TrendLine[] =>
  trendSegments(trend).map((segment) => ({
    dates: segment.map((p) => p.date),
    ...(segment[0]!.strategies === undefined ? {} : { strategies: segment[0]!.strategies.length }),
  }));

/** This function tells if the trend is weekly. A weekly trend has points in two calendar weeks or more, and its last point is 7 days old or less. */
export function weeklyTrend(dates: readonly string[], now: number): boolean {
  const days = dates.map((date) => Date.parse(`${date}T00:00:00Z`));
  if (days.length === 0) return false;
  return new Set(days.map(weekOf)).size >= TREND_MIN_WEEKS && now - Math.max(...days) <= TREND_MAX_DAYS * DAY_MS;
}

/**
 * This function gives the data of the file from the facts. Each time is the time of the data of its measure, and not the time of the
 * build. The measures of the registry and the pages have the time of the commit. Only the test of a weekly trend and the age of a version in flight read the time `now`.
 *
 * The caller gives `releaseReading` of site-pages, because the pages use this module too and do not load that package for it.
 */
export function kpiInput(facts: KpiFacts, now: number, readReleases: typeof releaseReading): SiteKpi {
  const dates = facts.trend.flatMap((line) => line.dates);
  const weekly = facts.trend.filter((line) => weeklyTrend(line.dates, now)).sort((a, b) => (b.strategies ?? 0) - (a.strategies ?? 0))[0];
  const coverageAt = dates.length === 0 ? facts.coverageAt : `${[...dates].sort().at(-1)!}T00:00:00Z`;
  const releases = readReleases(facts.shownReleases, { changelog: facts.changelogReleases, current: facts.release, tags: facts.tags, versionAt: facts.versionAt }, now);
  const measures: SiteMeasure[] = [
    { id: "picker-strategies", value: facts.picker, unit: "strategies", at: facts.commitAt, targets: target(facts.strategies, TARGET_DATES.held) },
    { id: "operators", value: facts.operators, unit: "operators", at: facts.commitAt, notCounted: OPERATORS_NOT_COUNTED, targets: [...OPERATOR_TARGETS] },
    ...(facts.space === undefined ? [] : spaceMeasures(facts.space, facts.commitAt)),
    { id: "stale-text", value: staleText(facts.pages, facts.strategies) + releases.gaps.length, unit: "places", at: facts.commitAt, notCounted: STALE_TEXT_NOT_COUNTED, targets: target(0, TARGET_DATES.held) },
    { id: "release-in-flight", value: releases.inFlight === undefined ? 0 : 1, unit: releases.inFlight === undefined ? "versions" : `version ${releases.inFlight}`, at: facts.commitAt, noTarget: NO_TARGET.flight },
    // The measure counts the cells of the area and aspect laws, not the generators. The cells come from the law-cover file, so they have its time.
    { id: "input-families", value: facts.families, unit: "area and aspect cells", at: facts.lawPairsAt, targets: target(LAW_CELLS, TARGET_DATES.held) },
    { id: "law-pairs-covered", value: facts.lawPairs, unit: "pairs", at: facts.lawPairsAt, targets: target(LAW_PAIRS, TARGET_DATES.runs) },
    // A trend counts only inside one line. The text tells which line gives the 1, because the count of points on one list is the claim.
    {
      id: "coverage-shown",
      value: weekly === undefined ? 0 : 1,
      ...(weekly?.strategies === undefined ? {} : { unit: `${weekly.dates.length} points on the same ${weekly.strategies}` }),
      at: coverageAt,
      targets: target(1, TARGET_DATES.held),
    },
    ...(facts.entries === undefined
      ? []
      : [
          { id: "measured-entries", value: facts.entries.measured, unit: `of ${facts.entries.planned} entries, over ${facts.entries.corpora.join(", ")}; rows that stop early: ${facts.entries.stopEarly}`, at: facts.entriesAt ?? coverageAt, noTarget: NO_TARGET.measured },
          { id: "unmeasured-entries", value: facts.entries.notMeasured, unit: `of ${facts.entries.planned} entries with no measured record`, at: facts.entriesAt ?? coverageAt, targets: target(0, TARGET_DATES.runs) },
        ]),
    // An entry counts in `measured-entries` with one measured record. This measure reads how far each entry reaches on its own records.
    // The text names each left-out word with its count, because the count of the denominator is part of the claim.
    ...(facts.shares === undefined || facts.shares.read === 0
      ? []
      : [
          {
            id: "entries-under-half",
            value: facts.shares.underHalf,
            unit: `of ${facts.shares.read} entries with a read share measure under half of their records; left out: ${LEFT_OUT_WORDS.map((word) => `${word} ${facts.shares!.leftOut[word] ?? 0}`).join(", ")}`,
            at: facts.entriesAt ?? coverageAt,
            targets: target(0, TARGET_DATES.runs),
          },
        ]),
    // A skip that the code can lift is coverage still owed. It counts apart, so it does not raise `measured-entries`.
    ...(facts.skips === undefined
      ? []
      : [
          { id: "skips-owed", value: facts.skips.owed, unit: "skipped records that the entry itself can lift", at: facts.skipsAt ?? facts.commitAt, targets: target(0, TARGET_DATES.runs) },
          { id: "skips-composition", value: facts.skips.composition, unit: "skipped records that a named composition of the entry lifts", at: facts.skipsAt ?? facts.commitAt, noTarget: NO_TARGET.composition },
          { id: "skips-not-read", value: facts.skips.notRead, unit: "skipped records with no read", at: facts.skipsAt ?? facts.commitAt, targets: target(0, TARGET_DATES.runs) },
        ]),
    { id: "explorer-live", value: facts.explorer ? 1 : 0, at: facts.commitAt, targets: target(1, TARGET_DATES.held) },
  ];
  return { project: KPI_PROJECT, at: measures.map((m) => m.at).sort()[0]!, requireTargets: true, measures };
}
