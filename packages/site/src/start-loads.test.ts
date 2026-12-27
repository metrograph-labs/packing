import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { gzipSync } from "node:zlib";
import { expect, it } from "vitest";
import type { Page } from "playwright";
import { fileOf, gzipBytes, watchFiles } from "../scripts/start-loads.ts";

const prefix = "http://127.0.0.1:4000/packing/";

it.each([
  [prefix, "index.html"],
  [`${prefix}compare/`, "compare/index.html"],
  [`${prefix}compare/?family=a#top`, "compare/index.html"],
  [`${prefix}assets/a%20b.js?v=1`, "assets/a b.js"],
  ["https://fonts.example/a.css", undefined],
  ["http://127.0.0.1:4000/other/a.js", undefined],
])("gives the file of the build for %s", (url, file) => {
  expect(fileOf(url, prefix)).toBe(file);
});

it("lists each good answer of the site one time, sorted", () => {
  const listeners: ((response: { url: () => string; ok: () => boolean }) => void)[] = [];
  const tab = { on: (_name: string, listener: (typeof listeners)[number]) => void listeners.push(listener) } as unknown as Page;
  const seen = watchFiles(tab, prefix);
  const answer = (url: string, ok = true): void => listeners.forEach((listener) => listener({ url: () => url, ok: () => ok }));
  answer(prefix);
  expect(seen()).toEqual(["index.html"]);
  answer(`${prefix}b.json`);
  answer(`${prefix}b.json`);
  answer(`${prefix}a.js`);
  answer(`${prefix}status/kpi.json`, false);
  answer("https://fonts.example/a.css");
  expect(seen()).toEqual(["a.js", "b.json", "index.html"]);
});

it("counts the gzip bytes of each file alone", () => {
  const folder = mkdtempSync(join(tmpdir(), "start-loads-"));
  try {
    writeFileSync(join(folder, "a.js"), "a".repeat(900));
    writeFileSync(join(folder, "b.js"), "b".repeat(900));
    const one = gzipSync("a".repeat(900), { level: 9 }).length;
    expect(gzipBytes(folder, ["a.js"])).toBe(one);
    expect(gzipBytes(folder, ["a.js", "b.js"])).toBe(2 * one);
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
});
