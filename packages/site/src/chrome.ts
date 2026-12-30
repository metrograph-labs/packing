// The parts that each page of the site has: the links to the other pages, the theme button and the line of the build.

import { parseTheme, setThemeAttribute, setupTheme } from "@mark1russell7/site-pages/chrome";
import { esc } from "./format.ts";

/** The pages of the site that each page links to */
export type PageId = "demo" | "compare" | "strategies" | "results" | "explorer" | "whats-new";

/** One link to a page of the site */
export interface NavLink {
  id: PageId;
  label: string;
  href: string;
  /** The value `true` for the link of the page that shows it */
  current: boolean;
}

/** The address of the source on GitHub */
export const SOURCE_URL = "https://github.com/metrograph-labs/packing";

/**
 * This function gives the links to the pages for a base path and the current page.
 * The shared site bar (`site-bar` in `.github/site.json`) has the links to the home, Releases, Status and GitHub.
 */
export function navLinks(base: string, current: PageId): NavLink[] {
  const root = base.endsWith("/") ? base : `${base}/`;
  const pages: [PageId, string, string][] = [
    ["compare", "Compare", `${root}compare/`],
    ["strategies", "Strategies", `${root}strategies/`],
    ["results", "Results", `${root}results/`],
    ["explorer", "Explorer", `${root}explorer/`],
    ["whats-new", "What's new", `${root}whats-new/`],
  ];
  return pages.map(([id, label, href]) => ({ id, label, href, current: id === current }));
}

/** The release, the commit and the date of the build of a page. */
export interface BuildFacts {
  readonly release: string;
  readonly commit: string;
  readonly date: string;
}

/** The facts of the build. The file `vite.config.ts` sets them. */
declare const __SITE_BUILD__: BuildFacts;

/** This function gives the HTML of the line of the build. */
export function buildLine(build: BuildFacts): string {
  const commit = `<a href="${SOURCE_URL}/commit/${esc(build.commit)}"><code>${esc(build.commit)}</code></a>`;
  return `This page comes from release ${esc(build.release)}, commit ${commit}, of ${esc(build.date)}.`;
}

/** The key of the theme in the storage of the browser. */
const THEME_KEY = "packing-theme";

/** This function connects the theme button of site-pages. The saved theme of the last visit applies first. */
export function mountTheme(button: HTMLButtonElement): void {
  try {
    setThemeAttribute(parseTheme(localStorage.getItem(THEME_KEY)));
  } catch {
    // No storage: the theme follows the system.
  }
  setupTheme(button, THEME_KEY);
}

/**
 * This function fills the links to the pages, connects the theme button and adds the line of the build to the footer.
 * The element `nav` gets the links before its first child, so a page can keep its own links after them.
 */
export function mountChrome(nav: HTMLElement, current: PageId): void {
  const links = navLinks(import.meta.env.BASE_URL, current);
  const first = nav.firstChild;
  for (const link of links) {
    const a = document.createElement("a");
    a.href = link.href;
    a.textContent = link.label;
    if (link.current) a.setAttribute("aria-current", "page");
    nav.insertBefore(a, first);
  }
  let button = nav.querySelector<HTMLButtonElement>("button.theme");
  if (button === null) {
    button = document.createElement("button");
    button.type = "button";
    button.className = "theme";
    nav.append(button);
  }
  mountTheme(button);
  const line = document.createElement("p");
  line.innerHTML = buildLine(__SITE_BUILD__);
  document.querySelector(".foot")?.append(line);
}
