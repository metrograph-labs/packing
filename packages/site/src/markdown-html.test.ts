import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it, onTestFinished } from "vitest";
import { markdownHtml } from "../scripts/markdown-html.ts";

type Load = (this: { addWatchFile(file: string): void }, id: string) => Promise<{ code: string } | null>;
const load = markdownHtml().load as Load;

it("gives the HTML of a text for the query, and leaves each other file", async () => {
  const dir = mkdtempSync(join(tmpdir(), "markdown-html-"));
  onTestFinished(() => rmSync(dir, { recursive: true }));
  const file = join(dir, "a.md");
  writeFileSync(file, "## Title\n\nA `code` word.\n");
  const watched: string[] = [];
  const context = { addWatchFile: (f: string): void => void watched.push(f) };
  const out = await load.call(context, `${file}?html`);
  expect(JSON.parse(out!.code.replace(/^export default /, "").replace(/;$/, ""))).toBe("<h2>Title</h2>\n<p>A <code>code</code> word.</p>\n");
  expect(watched).toEqual([file]);
  expect(await load.call(context, `${file}?raw`)).toBeNull();
});

it("keeps the Markdown parser out of the code of the pages", () => {
  const files = readdirSync(import.meta.dirname).filter((f) => f.endsWith(".ts") && !f.endsWith(".test.ts"));
  expect(files.length).toBeGreaterThan(20);
  expect(files.filter((f) => /from "marked"/.test(readFileSync(join(import.meta.dirname, f), "utf8")))).toEqual([]);
});
