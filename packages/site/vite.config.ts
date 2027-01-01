import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { allStrategies, packOperators, packSpace } from "@mark1russell7/packing";
import { changelogVersions, releaseReading } from "@mark1russell7/site-pages";
import { siteKpi, siteStamps } from "@mark1russell7/site-pages/vite";
import { countOperators, spaceSize } from "@mark1russell7/strategy-space";
import { defineConfig } from "vite";
import { buildValues } from "./scripts/build-values.ts";
import { cardRecordModule } from "./scripts/card-record.ts";
import { explorerRecord } from "./scripts/explorer-record.ts";
import { markdownHtml } from "./scripts/markdown-html.ts";
import { solvedRegions } from "./scripts/solved-regions.ts";
import { strategyCards, verdictCorpora } from "./scripts/strategy-cards.ts";
import { regionsOf, stateCounts } from "./src/atlas-model.ts";
import { entryShares, gapFilesOf, LEFT_OUT_WORDS, parseSnapshot, parseSolvedRule, parseVariants, stopsEarly, UNDER_HALF } from "./src/data.ts";
import { emittedCells, fullEntries, kpiInput, skipCounts, trendLines, type LawCell, type SegmentedPoint, type SkipSummary, type SpaceFacts } from "./src/kpi.ts";
import { siteDataStamps } from "./src/stamps.ts";
import { STRATEGY_FACTS } from "./src/strategy-facts.ts";

// The Pages workflow sets SITE_BASE to "/packing". A local build uses the root.
const env = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env ?? {};
const base = env["SITE_BASE"] ? `${env["SITE_BASE"].replace(/\/$/, "")}/` : "/";
const page = (path: string): string => fileURLToPath(new URL(path, import.meta.url));

/** This function gives a line of git, or "unknown" outside a repository. */
const git = (...args: string[]): string => {
  try {
    return execFileSync("git", args, { encoding: "utf8" }).trim();
  } catch {
    return "unknown";
  }
};

/** The version of the package. It is a release only when it has a tag. */
const packageVersion = (JSON.parse(readFileSync(page("../packing/package.json"), "utf8")) as { version: string }).version;

/** The versions that the news shows, the newest first. Each one has a tag. */
const shownReleases = (JSON.parse(readFileSync(page("./data/releases.json"), "utf8")) as { releases: readonly { release: string }[] }).releases.map((row) => row.release);

// The last release with a tag, the commit and the date of the build. The footer of each page shows them.
const build = {
  release: shownReleases[0]!,
  commit: git("rev-parse", "--short=7", "HEAD"),
  date: git("log", "-1", "--format=%cs"),
};

/** This function gives a commit time in UTC. A file with no commit stops the build, because the time of its data is then not known. */
const commitTime = (...path: string[]): string => {
  const time = Date.parse(git("log", "-1", "--format=%cI", "HEAD", "--", ...path));
  if (Number.isNaN(time)) throw new Error(`No commit time for ${path.join(" ") || "HEAD"}.`);
  return new Date(time).toISOString().replace(/\.\d+Z$/, "Z");
};

/** This function gives the time of the commit that set the version of the package, in UTC. */
const versionTime = (): string => {
  const time = Date.parse(git("log", "-1", "--format=%cI", "-G^\\s*\"version\":", "HEAD", "--", page("../packing/package.json")));
  if (Number.isNaN(time)) throw new Error("No commit sets the version of the package.");
  return new Date(time).toISOString().replace(/\.\d+Z$/, "Z");
};

/** The count of the levels of each number param in the count of the configs, as in `data/distinct-variants.json`. */
const GRAMMAR_LEVELS = 3;

/** This function gives the facts of the space of strategies from the package and the data files. */
const spaceFacts = (): SpaceFacts => {
  const text = (name: string): string => readFileSync(page(`./data/${name}`), "utf8");
  const timeOf = (name: string): string => commitTime(page(`./data/${name}`));
  const variants = parseVariants(text("distinct-variants.json"));
  const screen = parseSnapshot(text("strategies-pack-screen-v1.json"), "strategies");
  const measured = parseSnapshot(text("measured-entries.json"), "measured");
  const { latest } = parseSnapshot(text("coverage.json"), "coverage");
  const fill = latest.measures.find((m) => m.id === "pack.fill")!;
  const response = JSON.parse(text("response-coverage.json")) as { measures: readonly unknown[]; dimensions: readonly unknown[] };
  const rule = parseSolvedRule(text("solved-rule.json"));
  const gapFiles = gapFilesOf(readdirSync(page("./data")));
  const states = stateCounts(gapFiles.flatMap((name) => regionsOf(parseSnapshot(text(name), "gaps"), rule)));
  return {
    byStage: countOperators(packOperators).byStage,
    grammar: { configs: Number(spaceSize(packSpace, { levels: GRAMMAR_LEVELS }).base), levels: GRAMMAR_LEVELS },
    variants: { ...variants, at: timeOf("distinct-variants.json") },
    screened: { count: screen.strategies.filter((s) => s.records - s.skipped === screen.inputs).length, of: allStrategies.length, corpus: screen.corpus, at: `${screen.origin[0]!.date}T00:00:00Z` },
    full: { ...fullEntries(measured.rows), at: `${measured.rows.map((row) => row.date).sort().at(-1)!}T00:00:00Z` },
    model: { records: fill.share, space: fill.strata?.share ?? null, tolerance: fill.tolerance, at: `${latest.date}T00:00:00Z` },
    views: { measures: response.measures.length, dimensions: response.dimensions.length, at: timeOf("response-coverage.json") },
    regions: { solved: states.solved, read: states.solved + states.holds + states.open, at: commitTime(...gapFiles.map((name) => page(`./data/${name}`))) },
  };
};

/** This function gives the data of `kpi.json`. The time of the build is only the clock of the test of a weekly trend. */
const kpiData = () => {
  const text = (name: string): string => readFileSync(page(name), "utf8");
  const coverage = JSON.parse(text("./data/coverage.json")) as { latest: { corpus: string }; trend: readonly SegmentedPoint[] };
  const measured = parseSnapshot(text("./data/measured-entries.json"), "measured");
  const lawCover = JSON.parse(text("./data/law-cover.json")) as { covered: number; cells: readonly LawCell[] };
  const snapshots = readdirSync(page("./data")).filter((name) => /^strategies-.*\.json$/.test(name));
  const summaries: readonly SkipSummary[] = snapshots.flatMap((name) => parseSnapshot(text(`./data/${name}`), "strategies").strategies);
  const facts = {
    picker: STRATEGY_FACTS.strategies.length,
    strategies: allStrategies.length,
    operators: packOperators.operators.length,
    families: emittedCells(lawCover.cells),
    lawPairs: lawCover.covered,
    pages: [text("./index.html"), text("./content/about.md")],
    release: packageVersion,
    tags: git("tag", "--list", "v*").split("\n").map((tag) => tag.slice(1)),
    versionAt: versionTime(),
    shownReleases,
    changelogReleases: changelogVersions(text("../packing/CHANGELOG.md")),
    // The measure reads the line of the headline corpus. A line of a small corpus does not stand for it.
    trend: trendLines(coverage.trend.filter((p) => p.corpus === coverage.latest.corpus)),
    entries: {
      measured: measured.measured,
      planned: measured.planned,
      notMeasured: measured.notMeasured.length,
      corpora: measured.rows.map((row) => row.corpus),
      stopEarly: measured.rows.flatMap((row) => row.entries.filter((entry) => entry.measured > 0 && stopsEarly(entry, row))).length,
    },
    shares: (() => {
      const read = entryShares(measured).filter((e) => e.share !== null);
      const leftOut = Object.fromEntries(LEFT_OUT_WORDS.map((word) => [word, read.reduce((sum, e) => sum + (e.leftOut[word] ?? 0), 0)]));
      return { read: read.length, underHalf: read.filter((e) => e.share! < UNDER_HALF).length, leftOut };
    })(),
    entriesAt: `${measured.rows.map((row) => row.date).sort().at(-1)!}T00:00:00Z`,
    skips: skipCounts(summaries),
    skipsAt: commitTime(...snapshots.map((name) => page(`./data/${name}`))),
    space: spaceFacts(),
    explorer: existsSync(page("./explorer/index.html")),
    commitAt: commitTime(),
    lawPairsAt: commitTime(page("./data/law-cover.json")),
    coverageAt: commitTime(page("./data/coverage.json")),
  };
  return kpiInput(facts, Date.now(), releaseReading);
};

/** This function gives the full commit of a short commit, or "unknown" when the history of the build has no such commit. */
const fullCommit = (commit: string): string => git("rev-parse", "--verify", "--quiet", `${commit}^{commit}`);

/** The data stamps of the measured pages, from the files of `data/` at the time of the build (`src/stamps.ts`). */
const dataStamps = () => siteDataStamps(readdirSync(page("./data")), (file) => readFileSync(page(`./data/${file}`), "utf8"), fullCommit);

// The site has seven pages: the live demo, the compare page, the strategy cards, the measured results, the fixed studies, the response explorer and the news. The deploy adds `status/` and `releases/`.
export default defineConfig({
  base,
  define: { __SITE_BUILD__: JSON.stringify(build) },
  plugins: [buildValues(), markdownHtml(), cardRecordModule(), explorerRecord(), strategyCards(), verdictCorpora(), solvedRegions(), siteKpi(kpiData, env), siteStamps(dataStamps)],
  build: {
    // The gate on the weight of the pages reads which files each page loads (`packages/packing/bench/page-weight.ts`)
    manifest: true,
    target: "es2022",
    // A browser that does not know `modulepreload` only loses the early load, so no page carries the replacement of Vite
    modulePreload: { polyfill: false },
    rollupOptions: {
      output: {
        // The parts that each page needs at its start are one file. As five files they cost the home page more than 600 bytes.
        codeSplitting: { groups: [{ name: "page", test: /\/src\/(?:chrome|deferred)\.ts$|vite\/preload-helper/ }] },
      },
      input: {
        demo: page("./index.html"),
        compare: page("./compare/index.html"),
        strategies: page("./strategies/index.html"),
        results: page("./results/index.html"),
        "results-studies": page("./results/studies/index.html"),
        explorer: page("./explorer/index.html"),
        "whats-new": page("./whats-new/index.html"),
      },
    },
  },
});
