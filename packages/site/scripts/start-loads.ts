// The start loads of a page: the files that a built page loads by itself before the first action of a person, and the time to its first picture.
//
// The page weight gate (`packages/packing/bench/page-weight.ts`) and the render check use this file. A browser opens the page, and nobody
// scrolls, clicks or presses a key. Thus a chunk or a record that always loads at the start is in the list, also when a dynamic import or a fetch hides it.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { gzipSync } from "node:zlib";
import type { AddressInfo } from "node:net";
import type { Browser, Page as PlaywrightPage } from "playwright";
import { median } from "@mark1russell7/rigor-statistics";
import { findPages, serve, siteBase } from "./serve.ts";

/** The first picture of each page that draws a layout or a chart with a script: the selector of its first drawn element. */
export const FIRST_PICTURES: Readonly<Record<string, string>> = {
  "index.html": "#stages svg .item",
  "compare/index.html": "#cards svg rect",
  "explorer/index.html": "#explorer svg",
};

/** The windows that a start load uses: the phone and the desktop of the render check. A part near the window differs between them. */
export const START_WINDOWS = [
  { width: 390, height: 844 },
  { width: 1280, height: 800 },
] as const;

/** The quiet time in milliseconds before the list of a page ends. A load that starts in this time is in the list, and it starts the time again. */
export const START_QUIET_MS = 3_000;

/** The longest time in milliseconds for the start of a page. */
const START_LIMIT_MS = 45_000;

/** The start loads of each page: its files, relative to the built site, sorted. */
export type StartLoads = Readonly<Record<string, readonly string[]>>;

/**
 * This function collects the files of the site that a tab loads, from this call. It gives a function with the files up to now, sorted.
 * A file that only the deploy adds is not in the build. The answer for it is not 200, so it is not in the list.
 */
export function watchFiles(tab: PlaywrightPage, prefix: string): () => string[] {
  const files = new Set<string>();
  tab.on("response", (response) => {
    const file = fileOf(response.url(), prefix);
    if (response.ok() && file !== undefined) files.add(file);
  });
  return () => [...files].toSorted();
}

/** This function gives a function with the quiet time of a tab in milliseconds: the time from the last start or end of a request of the site. It is 0 while a request is open. */
export function watchQuiet(tab: PlaywrightPage, prefix: string, now: () => number = () => performance.now()): () => number {
  const open = new Set<unknown>();
  let last = now();
  tab.on("request", (request) => {
    if (!request.url().startsWith(prefix)) return;
    open.add(request);
    last = now();
  });
  for (const end of ["requestfinished", "requestfailed"] as const) {
    tab.on(end as "requestfinished", (request) => {
      if (open.delete(request)) last = now();
    });
  }
  return () => (open.size > 0 ? 0 : now() - last);
}

/** This function gives the file of the built site for a URL. A URL of another site gives `undefined`. The address of a folder gives its `index.html`. */
export function fileOf(url: string, prefix: string): string | undefined {
  if (!url.startsWith(prefix)) return undefined;
  const path = decodeURIComponent(url.slice(prefix.length).replace(/[?#].*$/, ""));
  return path === "" || path.endsWith("/") ? `${path}index.html` : path;
}

/** This function gives the gzip bytes of some files of a built site, at level 9, as the page weight gate counts them. */
export function gzipBytes(dist: string, files: readonly string[]): number {
  return files.reduce((sum, file) => sum + gzipSync(readFileSync(join(dist, file)), { level: 9 }).length, 0);
}

/** This function makes a tab record the time of the first frame that has an element of the selector. Call it before the tab opens the page. */
export async function watchPicture(tab: PlaywrightPage, selector: string): Promise<void> {
  await tab.addInitScript((found) => {
    const look = (): void => {
      if (document.querySelector(found) !== null) (window as unknown as { firstPicture?: number }).firstPicture = performance.now();
      else requestAnimationFrame(look);
    };
    requestAnimationFrame(look);
  }, selector);
}

/** This function gives the time to the first picture in milliseconds, from the start of the page load. A page with no picture gives `undefined`. */
export async function pictureTime(tab: PlaywrightPage): Promise<number | undefined> {
  return tab.evaluate(() => (window as unknown as { firstPicture?: number }).firstPicture);
}

/** The slow line of the picture time: 1.6 Mbit/s down with a wait of 150 ms. The server of the check sends gzip, so the bytes on the line are the weight. */
export const SLOW_LINE = { offline: false, latency: 150, downloadThroughput: 200_000, uploadThroughput: 94_000 } as const;

/** The loads of one picture time. The time is their median. */
export const PICTURE_LOADS = 5;

/** This function gives the median time to the first picture of a page over some cold loads at the phone width. With `slow`, the line is `SLOW_LINE`. */
export async function readPictureTime(browser: Browser, url: string, selector: string, slow: boolean): Promise<number> {
  const times: number[] = [];
  for (let i = 0; i < PICTURE_LOADS; i += 1) {
    const context = await browser.newContext({ viewport: START_WINDOWS[0] });
    try {
      const tab = await context.newPage();
      // The fonts are on another site. A picture does not wait for them, and their time is not a fact of this site.
      await tab.route((address) => address.origin !== new URL(url).origin, (route) => route.abort());
      if (slow) await (await context.newCDPSession(tab)).send("Network.emulateNetworkConditions", SLOW_LINE);
      await watchPicture(tab, selector);
      await tab.goto(url, { waitUntil: "commit" });
      await tab.waitForFunction(() => (window as unknown as { firstPicture?: number }).firstPicture !== undefined, undefined, { timeout: 45_000 });
      times.push((await pictureTime(tab))!);
    } finally {
      await context.close();
    }
  }
  return median(times);
}

/**
 * This function opens a page in a tab with no action, waits until the site has no request for `START_QUIET_MS`, and gives the files of the start.
 * A page that never gets quiet is a failure, because its list has no end.
 */
export async function openStart(tab: PlaywrightPage, url: string, prefix: string): Promise<string[]> {
  const seen = watchFiles(tab, prefix);
  const quiet = watchQuiet(tab, prefix);
  await tab.goto(url, { waitUntil: "networkidle", timeout: START_LIMIT_MS });
  const end = performance.now() + START_LIMIT_MS;
  while (quiet() < START_QUIET_MS) {
    if (performance.now() > end) throw new Error(`The page ${url} still loads files ${START_LIMIT_MS} ms after its start.`);
    await tab.waitForTimeout(100);
  }
  return seen();
}

/** This function opens each page of a built site with no action, in each window of `START_WINDOWS`, and gives the files that each page loads. The base is the `SITE_BASE` of the build. */
export async function readStartLoads(dist: string, siteBaseOfBuild: string | undefined): Promise<StartLoads> {
  const base = siteBase(siteBaseOfBuild);
  const pages = await findPages(dist);
  const server = await serve(dist, base);
  const prefix = `http://127.0.0.1:${(server.address() as AddressInfo).port}${base}`;
  const { chromium } = await import("playwright");
  const browser = await chromium.launch();
  try {
    const loads: Record<string, string[]> = {};
    for (const page of pages) {
      const files = new Set<string>();
      for (const viewport of START_WINDOWS) {
        const context = await browser.newContext({ viewport });
        const tab = await context.newPage();
        for (const file of await openStart(tab, `${prefix}${page.path}`, prefix)) files.add(file);
        await context.close();
      }
      loads[page.file] = [...files].toSorted();
    }
    return loads;
  } finally {
    await browser.close();
    await new Promise<void>((done) => server.close(() => done()));
  }
}
