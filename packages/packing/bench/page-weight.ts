/**
 * The page weight gate: the compressed bytes that each page of a built site loads, against a limit and a stated target.
 *
 * The gate has two loads for each page. The first load is the HTML, and each script and style that it imports with no wait.
 * The full load is each file that a person loads before the first action. It adds each chunk and each record that the page loads by itself.
 * The gate reads this list from the built page in a browser (`packages/site/scripts/start-loads.ts`), so a split cannot hide bytes.
 * A part that loads after an action is not in the two loads. The table has its bytes as a fact. Files of other hosts are not in the two loads.
 *
 * This module has no packing logic. A build is deterministic for one bundler version, so one build is the record.
 *
 *   node bench/page-weight.ts --dist <built site> [--start <file>] [--gate <file>] [--out <folder>] [--derive <commit>]
 *
 * The build needs the Vite manifest (`build.manifest`) and the base of `SITE_BASE`. With `--start`, the list comes from a file and no browser starts.
 * With `--out`, the folder gets the list too, as `page-start.json`. The exit code is 0 when each page holds, and 1 when one does not.
 */
import { appendFileSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { gzipSync } from "node:zlib";
import { keepGateRecord, pageCases } from "./gate-records.ts";
import { SIZE_HEADROOM, sizeBudget } from "./size-gate.ts";

/** The schema of a page weight record. */
export const PAGE_WEIGHT_SCHEMA = "page-weight/1";

/** The loads of a page, in the order of the table. */
export const PAGE_LOADS = ["first", "full"] as const;
export type PageLoad = (typeof PAGE_LOADS)[number];

/** The gzip bytes of the two loads of a page. */
export type PageBytes = Readonly<Record<PageLoad, number>>;

/** One page of the gate. */
export interface PageEntry {
  /** The HTML file of the page, relative to the built site */
  readonly page: string;
  /** The stated target. A person sets it, and `--derive` does not change it. */
  readonly target: PageBytes;
  /** The gzip bytes of the last derivation */
  readonly measured: PageBytes;
  /** The most gzip bytes that the gate permits. The target is its largest value. */
  readonly budget: PageBytes;
}

/** The record of a page weight gate. */
export interface PageWeightGate {
  readonly schema: typeof PAGE_WEIGHT_SCHEMA;
  /** The rule of the targets and the limits, as text */
  readonly rule: string;
  /** The build and its settings, as text */
  readonly build: string;
  /** The commit of the last derivation */
  readonly commit: string;
  readonly pages: readonly PageEntry[];
}

/** The fields of one chunk of a Vite manifest that this module reads. */
export interface ManifestChunk {
  readonly file: string;
  readonly isEntry?: boolean;
  readonly imports?: readonly string[];
  readonly dynamicImports?: readonly string[];
  readonly css?: readonly string[];
  /** The files that the chunk names by their address, for example a data file that it fetches */
  readonly assets?: readonly string[];
}
export type Manifest = Readonly<Record<string, ManifestChunk>>;

/** The files that each page loads before the first action, from a browser: its scripts, its styles and its records. */
export type PageStarts = Readonly<Record<string, readonly string[]>>;

/** The measure of one page. */
export interface PageMeasure extends PageBytes {
  readonly page: string;
  /** The files that the page can load after an action, with their gzip bytes. They are not in the two loads. */
  readonly later: Readonly<Record<string, number>>;
  /** The files of the first load that the list of the browser does not have. A list with such a file is not of this build. */
  readonly missing: readonly string[];
}

/** The outcome of one load of one page. */
export interface PageRow {
  readonly page: string;
  readonly load: PageLoad;
  readonly bytes: number;
  readonly budget: number;
  readonly target: number;
  /** The value `below` is a weight more than the headroom under the record. Then the limit must go down. */
  readonly outcome: "within" | "above" | "below";
}

/** The result of a page weight gate. */
export interface PageWeightResult {
  readonly schema: "page-weight-result/1";
  readonly verdict: "pass" | "fail";
  readonly rows: readonly PageRow[];
  readonly later: Readonly<Record<string, Readonly<Record<string, number>>>>;
  readonly reasons: readonly string[];
}

/** This function reads a page weight record. It throws on a field of the wrong type, and on a limit above its target. */
export function parsePageWeight(text: string): PageWeightGate {
  const g = JSON.parse(text) as PageWeightGate;
  if (g.schema !== PAGE_WEIGHT_SCHEMA) throw new Error(`A page weight gate needs the schema ${PAGE_WEIGHT_SCHEMA}, not ${String(g.schema)}.`);
  if (!Array.isArray(g.pages) || g.pages.length === 0) throw new Error("A page weight gate needs one page or more.");
  for (const e of g.pages) {
    if (typeof e.page !== "string" || e.page === "") throw new Error(`The entry ${JSON.stringify(e)} needs the text field page.`);
    for (const load of PAGE_LOADS) {
      for (const k of ["target", "measured", "budget"] as const) {
        const value = e[k]?.[load];
        if (!Number.isInteger(value) || value <= 0) throw new Error(`The page ${e.page} needs a whole number of bytes in ${k}.${load}.`);
      }
      if (e.budget[load] > e.target[load]) throw new Error(`The page ${e.page} has the limit ${e.budget[load]} for its ${load} load, above its target of ${e.target[load]}.`);
    }
  }
  return g;
}

/** This function gives the files that the manifest names for a page: its HTML, its chunks and their styles. With `later`, it follows the later imports too. */
export function pageFiles(manifest: Manifest, page: string, later = false): string[] {
  const files = new Set([page]);
  const seen = new Set([page]);
  const queue = [page];
  for (let key = queue.pop(); key !== undefined; key = queue.pop()) {
    const chunk = manifest[key];
    if (chunk === undefined) throw new Error(`The manifest has no chunk "${key}", which the page ${page} loads.`);
    files.add(chunk.file);
    for (const file of chunk.css ?? []) files.add(file);
    for (const next of [...(chunk.imports ?? []), ...(later ? (chunk.dynamicImports ?? []) : [])]) {
      if (seen.has(next)) continue;
      seen.add(next);
      queue.push(next);
    }
  }
  return [...files].sort();
}

/** This function gives the weight of each entry page of a manifest, with the files of its start. The function `bytes` gives the gzip bytes of a file. */
export function measurePages(manifest: Manifest, starts: PageStarts, bytes: (file: string) => number): PageMeasure[] {
  const sum = (files: readonly string[]): number => files.reduce((total, file) => total + bytes(file), 0);
  return Object.keys(manifest)
    .filter((key) => manifest[key]!.isEntry === true)
    .sort()
    .map((page) => {
      const first = pageFiles(manifest, page);
      const start = starts[page] ?? [];
      const full = new Set([...first, ...start]);
      const each = pageFiles(manifest, page, true);
      const assets = Object.values(manifest).filter((chunk) => each.includes(chunk.file)).flatMap((chunk) => chunk.assets ?? []);
      const later = [...new Set([...each, ...assets])].filter((file) => !full.has(file)).sort();
      return {
        page,
        first: sum(first),
        full: sum([...full]),
        later: Object.fromEntries(later.map((file) => [file, bytes(file)])),
        missing: first.filter((file) => !start.includes(file)),
      };
    });
}

/**
 * This function applies the limits. `htmlFiles` is each HTML file of the build.
 *
 * The gate fails closed on a page with no entry and on an entry with no page. It also fails on an HTML file that is not in the manifest.
 * A list of the browser that does not have a file of the first load is a failure too.
 */
export function pageWeightVerdict(gate: PageWeightGate, measures: readonly PageMeasure[], htmlFiles: readonly string[], drop: number = SIZE_HEADROOM): PageWeightResult {
  const reasons: string[] = [];
  const rows: PageRow[] = [];
  const measured = new Map(measures.map((m) => [m.page, m]));
  for (const file of htmlFiles) {
    if (!measured.has(file)) reasons.push(`The page ${file} is not an entry of the manifest.`);
    if (!gate.pages.some((e) => e.page === file)) reasons.push(`The page ${file} has no entry in the page weight gate.`);
  }
  for (const e of gate.pages) {
    const m = measured.get(e.page);
    if (m === undefined) {
      reasons.push(`The entry ${e.page} is not a page of the build.`);
      continue;
    }
    if (m.missing.length > 0) reasons.push(`The start of ${e.page} in the browser does not have ${m.missing.join(", ")}. The list is not of this build, or the page did not load.`);
    for (const load of PAGE_LOADS) {
      const bytes = m[load];
      const outcome = bytes > e.budget[load] ? "above" : bytes < e.measured[load] * (1 - drop) ? "below" : "within";
      if (outcome === "above") reasons.push(`The ${load} load of ${e.page} is ${bytes} bytes gzip, above its limit of ${e.budget[load]}.`);
      if (outcome === "below") {
        reasons.push(`The ${load} load of ${e.page} is ${bytes} bytes gzip, more than ${drop * 100} % under its record of ${e.measured[load]}. Lower its limit in this change with --derive.`);
      }
      rows.push({ page: e.page, load, bytes, budget: e.budget[load], target: e.target[load], outcome });
    }
  }
  const later = Object.fromEntries(measures.filter((m) => Object.keys(m.later).length > 0).map((m) => [m.page, m.later]));
  return { schema: "page-weight-result/1", verdict: reasons.length === 0 ? "pass" : "fail", rows, later, reasons };
}

/** This function gives the record with the new measures. A limit follows the rule of the size gate, up to the target. It throws when a weight is above its target. */
export function derivePageWeight(gate: PageWeightGate, measures: readonly PageMeasure[], commit: string): PageWeightGate {
  return {
    ...gate,
    commit,
    pages: gate.pages.map((e) => {
      const m = measures.find((x) => x.page === e.page);
      if (m === undefined) throw new Error(`The page ${e.page} has no measure.`);
      for (const load of PAGE_LOADS) if (m[load] > e.target[load]) throw new Error(`The ${load} load of ${e.page} is ${m[load]} bytes, above its target of ${e.target[load]}.`);
      if (m.missing.length > 0) throw new Error(`The start list of ${e.page} does not have ${m.missing.join(", ")}, so it is not of this build. Is SITE_BASE the base of the build?`);
      const limit = (load: PageLoad): number => Math.min(sizeBudget(m[load]), e.budget[load]);
      return { page: e.page, target: e.target, measured: { first: m.first, full: m.full }, budget: { first: limit("first"), full: limit("full") } };
    }),
  };
}

/** This function gives the result as Markdown, for the summary of a CI job. */
export function pageWeightMarkdown(r: PageWeightResult): string {
  const lines = [`## Page weight gate: ${r.verdict}`, "", "| Page | Load | Gzip bytes | Limit | Target | Outcome |", "|---|---|---:|---:|---:|---|"];
  for (const x of r.rows) lines.push(`| \`${x.page}\` | ${x.load} | ${x.bytes} | ${x.budget} | ${x.target} | ${x.outcome} |`);
  for (const [page, files] of Object.entries(r.later)) lines.push("", `The page \`${page}\` can load these files after an action: ${Object.entries(files).map(([file, bytes]) => `\`${file}\` (${bytes} bytes gzip)`).join(", ")}.`);
  if (r.reasons.length > 0) lines.push("", ...r.reasons.map((s) => `- ${s}`));
  return `${lines.join("\n")}\n`;
}

/** This function measures the built site in `dist` with the starts of its pages: its pages and its HTML files. */
export function readBuild(dist: string, starts: PageStarts): { measures: PageMeasure[]; htmlFiles: string[] } {
  const manifest = JSON.parse(readFileSync(join(dist, ".vite", "manifest.json"), "utf8")) as Manifest;
  const known = new Map<string, number>();
  const bytes = (file: string): number => {
    const found = known.get(file) ?? gzipSync(readFileSync(join(dist, file)), { level: 9 }).length;
    known.set(file, found);
    return found;
  };
  const htmlFiles = readdirSync(dist, { recursive: true, encoding: "utf8" })
    .map((file) => file.replaceAll("\\", "/"))
    .filter((file) => file.endsWith(".html"))
    .sort();
  return { measures: measurePages(manifest, starts, bytes), htmlFiles };
}

/** The module of the site that opens each page in a browser. It is out of this package, so the gate loads it only when it needs a browser. */
const START_LOADS = new URL("../../site/scripts/start-loads.ts", import.meta.url).href;

/** This function reads the starts of the pages of a built site in a browser. The base of the build comes from `SITE_BASE`. */
async function browserStarts(dist: string): Promise<PageStarts> {
  const { readStartLoads } = (await import(START_LOADS)) as { readStartLoads: (dist: string, base: string | undefined) => Promise<PageStarts> };
  return readStartLoads(resolve(dist), process.env["SITE_BASE"]);
}

/** This function starts the gate for the arguments of the command line, and gives its exit code. */
export async function pageWeightMain(argv: readonly string[]): Promise<number> {
  const option = (name: string): string | undefined => {
    const at = argv.indexOf(name);
    if (at < 0) return undefined;
    const value = argv[at + 1];
    if (value === undefined) throw new Error(`The option ${name} needs a value.`);
    return value;
  };
  const dist = option("--dist");
  if (dist === undefined) throw new Error("The page weight gate needs --dist, the folder of the built site.");
  const file = option("--gate") ?? join(import.meta.dirname, "gates", "page-weight.json");
  const list = option("--start");
  const starts = list === undefined ? await browserStarts(dist) : (JSON.parse(readFileSync(list, "utf8")) as PageStarts);
  const { measures, htmlFiles } = readBuild(dist, starts);
  const commit = option("--derive");
  let gate = parsePageWeight(readFileSync(file, "utf8"));
  if (commit !== undefined) {
    gate = derivePageWeight(gate, measures, commit);
    writeFileSync(file, `${JSON.stringify(gate, null, 2)}\n`);
  }
  const result = pageWeightVerdict(gate, measures, htmlFiles);
  keepGateRecord("page-weight", "The page weight gate", pageCases(result));
  const text = pageWeightMarkdown(result);
  process.stdout.write(text);
  const out = option("--out");
  if (out !== undefined) {
    mkdirSync(out, { recursive: true });
    writeFileSync(join(out, "page-weight.json"), `${JSON.stringify(result, null, 2)}\n`);
    writeFileSync(join(out, "page-weight.md"), text);
    writeFileSync(join(out, "page-start.json"), `${JSON.stringify(starts, null, 2)}\n`);
  }
  const summary = process.env["GITHUB_STEP_SUMMARY"];
  if (summary !== undefined) {
    mkdirSync(dirname(summary), { recursive: true });
    appendFileSync(summary, text);
  }
  return result.verdict === "pass" ? 0 : 1;
}

if (process.argv[1]?.endsWith("page-weight.ts") === true) process.exitCode = await pageWeightMain(process.argv.slice(2));
