import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { firstPartFault } from "./first-part.ts";

const SITE = new URL("../", import.meta.url);
/** The inputs of the build are the pages of the site. The config is outside the root of the type check, so the test reads its text. */
const PAGES = [...readFileSync(new URL("vite.config.ts", SITE), "utf8").matchAll(/^\s+"?[\w-]+"?: page\("\.\/((?:[\w-]+\/)*index\.html)"\),$/gm)].map((match) => match[1] ?? "");

// The site check of CI counts the bars of each built page. This test finds a second bar in the source, with no build.
// Its list comes from the build, so it also reads a page that the site check does not open.
describe("the bars of a page", () => {
  it("reads the pages of the site", () => {
    expect(PAGES).toHaveLength(7);
    expect(PAGES).toContain("index.html");
    expect(PAGES).toContain("results/studies/index.html");
  });
  it.each(PAGES)("%s has no bar of its own, because the shared site bar is the one bar", (file) => {
    const html = readFileSync(new URL(file, SITE), "utf8");
    const main = html.indexOf("<main");
    expect(main).toBeGreaterThan(0);
    expect(`${html.slice(0, main)}${html.slice(html.indexOf("</main>"))}`).not.toMatch(/<header|role="banner"/);
    expect(html.indexOf('id="links"')).toBeGreaterThan(main);
  });
});

describe("firstPartFault", () => {
  const first = { left: 116, top: 57, bottom: 200 };
  it("accepts a first part above the next part, at the same left edge", () => {
    expect(firstPartFault(first, { left: 116, top: 216, bottom: 400 })).toBeUndefined();
    expect(firstPartFault({ ...first, left: 116.6, bottom: 216.6 }, { left: 116, top: 216, bottom: 400 })).toBeUndefined();
  });
  it("names a first part in another column, and a first part below the next part", () => {
    expect(firstPartFault({ ...first, left: 700 }, { left: 116, top: 216, bottom: 400 })).toMatch(/left edge 700/);
    expect(firstPartFault({ left: 116, top: 300, bottom: 420 }, { left: 116, top: 57, bottom: 280 })).toMatch(/ends at 420/);
  });
  it("names an absent part, so the check cannot pass without a read", () => {
    expect(firstPartFault(undefined, first)).toMatch(/no first part/);
    expect(firstPartFault(first, undefined)).toMatch(/no part after/);
  });
  it("gives the area of the wide home page to that page only", () => {
    // The other pages have no area with this name. There the rule puts the part in a new column.
    const css = readFileSync(new URL("src/style.css", SITE), "utf8");
    expect([...css.matchAll(/([^{}]+)\{\s*grid-area: top;/g)].map((match) => match[1]?.trim())).toEqual([".app > .top"]);
  });
});
