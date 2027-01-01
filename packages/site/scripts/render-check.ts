// The render check of the site (k71). This script serves the built `dist/` at the base of the build, and opens
// each built page in Playwright Chromium at the phone width and at the desktop width, in light and in dark.
// It writes a full-page screenshot of each page and view, and `report.json`, to the output folder.
//
// A page and view fails on: a console error, a page error, a failed request or a 4xx/5xx response from the
// site's own origin, a missing `main`, a `main` with no text after its first part (the name, the lead and the links), a first
// part in a wrong place (`first-part.ts`), a horizontal scroll at the phone width, and a part that does not load.
// The report has the start of each page too: its files and bytes before the first action, and the time to its first picture (`start-loads.ts`).
// A page that starts with a saved picture (`start-picture.ts`) also fails when the live run gives a different picture.
// A part that waits for a script must tell it, and each packer family must pack at its first start (`wait-check.ts`).
// The check scrolls through the page first, so each part with a later load (`src/deferred.ts`) is in the screenshot.
// A request to another origin (the fonts) is not a failure. The report shows it as a warning.
//
//   SITE_BASE=/packing pnpm --filter @packing/site build
//   SITE_BASE=/packing pnpm --filter @packing/site render-check [--out <folder>] [--list]
//
// `--list` writes the pages and their URLs, and opens no browser.
import { mkdir, rm, stat, writeFile } from "node:fs/promises";
import type { AddressInfo } from "node:net";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import type { Browser, Page as PlaywrightPage } from "playwright";
import { pictureDifference, readLivePicture, readSavedPicture, SAVED_PICTURES, watchSavedPicture } from "./start-picture.ts";
import { findPages, serve, siteBase, type Page } from "./serve.ts";
import { FIRST_PICTURES, gzipBytes, openStart, PICTURE_LOADS, readPictureTime } from "./start-loads.ts";
import { checkWaits } from "./wait-check.ts";
import { type Edges, firstPartFault } from "../src/first-part.ts";

interface View {
  readonly name: string;
  readonly width: number;
  readonly height: number;
  readonly colorScheme: "light" | "dark";
  /** The check of the horizontal scroll applies only at the phone width. */
  readonly phone: boolean;
}

interface Checks {
  mainFound: boolean;
  mainTextLength: number;
  scrollWidth: number;
  innerWidth: number;
  horizontalScroll: boolean;
  consoleErrors: number;
  pageErrors: number;
  ownRequestFailures: number;
  externalRequestWarnings: number;
}

interface Result {
  readonly page: string;
  readonly url: string;
  readonly view: View;
  readonly checks: Checks;
  readonly failures: string[];
  readonly warnings: string[];
  readonly screenshot: string | null;
  /** The files of the site that the page loads before the first action. */
  readonly startFiles: readonly string[];
}

const VIEWS: readonly View[] = [
  { name: "phone-light", width: 390, height: 844, colorScheme: "light", phone: true },
  { name: "phone-dark", width: 390, height: 844, colorScheme: "dark", phone: true },
  { name: "desktop-light", width: 1280, height: 800, colorScheme: "light", phone: false },
  { name: "desktop-dark", width: 1280, height: 800, colorScheme: "dark", phone: false },
];

/** The deploy adds these pages. A local or pull request build does not have them, so the check skips them. */
const DEPLOY_ONLY = ["status/", "releases/"];

const siteRoot = resolve(fileURLToPath(new URL("..", import.meta.url)));

function parseArgs(argv: readonly string[]): { out: string; list: boolean } {
  let out = join(siteRoot, "render-out");
  let list = false;
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--") continue;
    if (arg === "--list") list = true;
    else if (arg === "--out") {
      const value = argv[i + 1];
      if (!value) throw new Error("--out needs a folder");
      out = resolve(value);
      i += 1;
    } else throw new Error(`Unknown argument: ${arg ?? ""}`);
  }
  return { out, list };
}

/** The longest time for a part that loads near the view. */
const DEFERRED_LIMIT_MS = 15_000;

/** This function scrolls to each part that loads near the view and waits for it. It gives a failure for each part that does not load. */
async function loadDeferred(tab: PlaywrightPage): Promise<string[]> {
  const failures: string[] = [];
  const parts = await tab.locator("[data-deferred]").evaluateAll((els) => els.map((el) => el.id));
  for (const id of parts) {
    const part = tab.locator(`#${id}`);
    await part.scrollIntoViewIfNeeded();
    try {
      await tab.waitForFunction((name) => document.getElementById(name)?.dataset["deferred"] !== "waiting", id, { timeout: DEFERRED_LIMIT_MS });
    } catch {
      failures.push(`the part "${id}" did not load in ${DEFERRED_LIMIT_MS} ms`);
      continue;
    }
    const state = await part.getAttribute("data-deferred");
    if (state !== "ready") failures.push(`the part "${id}" has the state "${state ?? "none"}"`);
  }
  if (parts.length > 0) {
    await tab.waitForLoadState("networkidle");
    await tab.evaluate(() => window.scrollTo(0, 0));
  }
  return failures;
}

async function checkView(
  browser: Browser,
  origin: string,
  base: string,
  url: string,
  page: Page,
  view: View,
  out: string,
): Promise<Result> {
  const failures: string[] = [];
  const warnings: string[] = [];
  const checks: Checks = {
    mainFound: false,
    mainTextLength: 0,
    scrollWidth: 0,
    innerWidth: 0,
    horizontalScroll: false,
    consoleErrors: 0,
    pageErrors: 0,
    ownRequestFailures: 0,
    externalRequestWarnings: 0,
  };
  const own = (u: string): boolean => u.startsWith(`${origin}/`) || u === origin;
  const deployOnly = (u: string): boolean => DEPLOY_ONLY.some((p) => new URL(u).pathname.includes(`/${p}`));

  const context = await browser.newContext({
    viewport: { width: view.width, height: view.height },
    colorScheme: view.colorScheme,
    deviceScaleFactor: 1,
  });
  const tab = await context.newPage();
  tab.on("console", (msg) => {
    if (msg.type() !== "error") return;
    const where = msg.location().url;
    // Chromium writes a console error for each failed resource. The request checks below judge those.
    if (msg.text().startsWith("Failed to load resource") && where && (!own(where) || deployOnly(where))) {
      warnings.push(`console (external resource): ${msg.text()} [${where}]`);
      return;
    }
    checks.consoleErrors += 1;
    failures.push(`console error: ${msg.text()}${where ? ` [${where}]` : ""}`);
  });
  tab.on("pageerror", (error) => {
    checks.pageErrors += 1;
    failures.push(`page error: ${error.message}`);
  });
  tab.on("requestfailed", (req) => {
    const text = `request failed: ${req.method()} ${req.url()} (${req.failure()?.errorText ?? "unknown"})`;
    if (req.url().startsWith("data:")) return;
    if (own(req.url()) && !deployOnly(req.url())) {
      checks.ownRequestFailures += 1;
      failures.push(text);
    } else {
      checks.externalRequestWarnings += 1;
      warnings.push(text);
    }
  });
  tab.on("response", (res) => {
    if (res.status() < 400) return;
    const text = `HTTP ${res.status()}: ${res.request().method()} ${res.url()}`;
    if (own(res.url()) && !deployOnly(res.url())) {
      checks.ownRequestFailures += 1;
      failures.push(text);
    } else {
      checks.externalRequestWarnings += 1;
      warnings.push(text);
    }
  });

  let startFiles: readonly string[] = [];
  let screenshot: string | null = null;
  const picture = SAVED_PICTURES[page.file];
  try {
    if (picture !== undefined) await watchSavedPicture(tab, picture);
    startFiles = await openStart(tab, url, `${origin}${base}`);
    const saved = picture === undefined ? [] : await readSavedPicture(tab, picture);
    // The first action of a person: some parts wait for it
    await tab.mouse.wheel(0, 1);
    if (picture !== undefined) {
      const difference = pictureDifference(saved, await readLivePicture(tab, picture));
      if (difference !== undefined) failures.push(difference);
    }
    failures.push(...(await loadDeferred(tab)));
    const measured = await tab.evaluate(() => {
      const main = document.querySelector("main");
      // The part `.top` has the name, the lead and the links. It has a text also when the script of the page does not run.
      const top = main?.querySelector<HTMLElement>(":scope > .top");
      const edges = (element: Element): Edges => {
        const { left, top, bottom } = element.getBoundingClientRect();
        return { left, top, bottom };
      };
      const next = top?.nextElementSibling;
      return {
        mainFound: main !== null,
        mainTextLength: main ? main.innerText.trim().length - (top?.innerText.trim().length ?? 0) : 0,
        scrollWidth: document.documentElement.scrollWidth,
        innerWidth: window.innerWidth,
        first: top ? edges(top) : undefined,
        next: next ? edges(next) : undefined,
      };
    });
    const { first, next, ...counts } = measured;
    Object.assign(checks, counts);
    const fault = measured.mainFound ? firstPartFault(first, next) : undefined;
    if (fault !== undefined) failures.push(fault);
    checks.horizontalScroll = measured.scrollWidth > measured.innerWidth + 1;
    if (!measured.mainFound) failures.push("no <main> element");
    else if (measured.mainTextLength <= 0) failures.push("<main> has no text after its first part");
    if (view.phone && checks.horizontalScroll) {
      failures.push(`horizontal scroll at the phone width: scrollWidth ${measured.scrollWidth} > innerWidth ${measured.innerWidth} + 1`);
    }
    screenshot = `${page.slug}-${view.name}.png`;
    await tab.screenshot({ path: join(out, screenshot), fullPage: true });
  } catch (error) {
    failures.push(`load or check failed: ${error instanceof Error ? error.message : String(error)}`);
  } finally {
    await context.close();
  }
  // The waits do not depend on the colors, so one check for each width is sufficient
  if (view.colorScheme === "light") failures.push(...(await checkWaits(browser, page.file, url, { width: view.width, height: view.height })));
  return { page: page.file, url, view, checks, failures, warnings, screenshot, startFiles };
}

/** The start of a page: its files before the first action over each view, their gzip bytes, and the times to its first picture in milliseconds. */
interface PageStart {
  readonly page: string;
  readonly files: readonly string[];
  readonly bytes: number;
  readonly pictureMs?: number;
  readonly pictureSlowMs?: number;
}

/** This function gives the table of the page starts for the summary. */
function startTable(starts: readonly PageStart[]): string {
  const ms = (v: number | undefined): string => (v === undefined ? "–" : `${v.toFixed(0)} ms`);
  return [
    "",
    "## The start of each page",
    "",
    `The bytes count each file that the page loads before the first action. The time to the first picture is the median of ${PICTURE_LOADS} cold loads at the phone width.`,
    "",
    "| Page | Files | gzip bytes | First picture | First picture, slow line |",
    "| --- | ---: | ---: | ---: | ---: |",
    ...starts.map((s) => `| ${s.page} | ${s.files.length} | ${s.bytes.toLocaleString("en-US")} | ${ms(s.pictureMs)} | ${ms(s.pictureSlowMs)} |`),
    "",
  ].join("\n");
}

function summary(results: readonly Result[]): string {
  const failed = results.filter((r) => r.failures.length > 0);
  const lines = [
    "## Site render check",
    "",
    failed.length === 0
      ? `All ${results.length} page views pass.`
      : `${failed.length} of ${results.length} page views fail.`,
    "",
    "| Page | View | Result | main text | scrollWidth / innerWidth | Warnings |",
    "| --- | --- | --- | --- | --- | --- |",
    ...results.map(
      (r) =>
        `| ${r.page} | ${r.view.name} | ${r.failures.length === 0 ? "pass" : `FAIL (${r.failures.length})`} | ` +
        `${r.checks.mainTextLength} | ${r.checks.scrollWidth} / ${r.checks.innerWidth} | ${r.warnings.length} |`,
    ),
  ];
  for (const r of failed) {
    lines.push("", `### ${r.page} (${r.view.name})`, "", ...r.failures.map((f) => `- ${f.replaceAll("|", "\\|")}`));
  }
  return `${lines.join("\n")}\n`;
}

async function main(): Promise<number> {
  const { out, list } = parseArgs(process.argv.slice(2));
  const dist = join(siteRoot, "dist");
  const base = siteBase(process.env["SITE_BASE"]);
  try {
    await stat(join(dist, "index.html"));
  } catch {
    console.error(`No build in ${dist}. Build the site first, with the same SITE_BASE.`);
    return 1;
  }
  const pages = await findPages(dist);
  // The check fails closed: a build with no pages is a failure, not a pass
  if (pages.length === 0) {
    console.error(`The build in ${dist} has no pages. The render check needs one page or more.`);
    return 1;
  }
  if (list) {
    for (const page of pages) console.log(`${page.file}\t${base}${page.path}\t${page.slug}`);
    return 0;
  }

  await rm(out, { recursive: true, force: true });
  await mkdir(out, { recursive: true });
  const server = await serve(dist, base);
  const origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const { chromium } = await import("playwright");
  const browser = await chromium.launch();
  const results: Result[] = [];
  const starts: PageStart[] = [];
  try {
    for (const page of pages) {
      const url = `${origin}${base}${page.path}`;
      for (const view of VIEWS) {
        const result = await checkView(browser, origin, base, url, page, view, out);
        results.push(result);
        const state = result.failures.length === 0 ? "pass" : "FAIL";
        console.log(`${state} ${page.file} ${view.name}`);
        for (const f of result.failures) console.log(`  - ${f}`);
        for (const w of result.warnings) console.log(`  ~ ${w}`);
      }
      const files = [...new Set(results.filter((r) => r.page === page.file).flatMap((r) => r.startFiles))].toSorted();
      const picture = FIRST_PICTURES[page.file];
      let times: Pick<PageStart, "pictureMs" | "pictureSlowMs"> = {};
      try {
        if (picture !== undefined) times = { pictureMs: await readPictureTime(browser, url, picture, false), pictureSlowMs: await readPictureTime(browser, url, picture, true) };
      } catch (error) {
        // One page with no first picture does not stop the check of the later pages, and the report has the failure
        const failure = `the page has no first picture: ${error instanceof Error ? error.message : String(error)}`;
        results.at(-1)?.failures.push(failure);
        console.log(`FAIL ${page.file} first picture\n  - ${failure}`);
      }
      const start: PageStart = { page: page.file, files, bytes: gzipBytes(dist, files), ...times };
      starts.push(start);
      console.log(`start ${JSON.stringify({ ...start, files: files.map((file) => [file, gzipBytes(dist, [file])]) })}`);
    }
  } finally {
    await browser.close();
    await new Promise<void>((done) => server.close(() => done()));
  }

  const ok = results.every((r) => r.failures.length === 0);
  const report = { base, pages: pages.map((p) => p.file), views: VIEWS, ok, starts, results };
  await writeFile(join(out, "report.json"), `${JSON.stringify(report, null, 2)}\n`);
  const md = `${summary(results)}${startTable(starts)}`;
  await writeFile(join(out, "summary.md"), md);
  const stepSummary = process.env["GITHUB_STEP_SUMMARY"];
  if (stepSummary) await writeFile(stepSummary, md, { flag: "a" });
  console.log(ok ? `All ${results.length} page views pass.` : "The render check fails.");
  return ok ? 0 : 1;
}

if (import.meta.main) {
  process.exitCode = await main();
}
