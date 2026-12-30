import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const SITE = new URL("../", import.meta.url);
const PAGES = readdirSync(SITE, { recursive: true, encoding: "utf8" })
  .map((file) => file.replaceAll("\\", "/"))
  .filter((file) => file.endsWith("index.html") && !/(?:^|\/)(?:dist|node_modules)\//.test(file))
  .toSorted();

// The site check of CI counts the bars of some pages only. This test reads each page.
describe("the bars of a page", () => {
  it("reads the pages of the site", () => {
    expect(PAGES).toContain("index.html");
    expect(PAGES).toContain("strategies/index.html");
  });
  it.each(PAGES)("%s has no bar of its own, because the shared site bar is the one bar", (file) => {
    const html = readFileSync(new URL(file, SITE), "utf8");
    const main = html.indexOf("<main");
    expect(main).toBeGreaterThan(0);
    expect(`${html.slice(0, main)}${html.slice(html.indexOf("</main>"))}`).not.toMatch(/<header|role="banner"/);
    expect(html.indexOf('id="links"')).toBeGreaterThan(main);
  });
});
