// The Vite plugin for the texts of the pages. An import of `<file>.md?html` gives the HTML of the file, made at the build.
// So no page loads the Markdown parser, which is approximately 16 kB compressed.

import { readFile } from "node:fs/promises";
import { marked } from "marked";
import type { Plugin } from "vite";

const QUERY = ".md?html";

/** This function gives the plugin. The texts of `content/` are files of this repository, so their HTML needs no sanitizer. */
export function markdownHtml(): Plugin {
  return {
    name: "packing:markdown-html",
    enforce: "pre",
    async load(id) {
      if (!id.endsWith(QUERY)) return null;
      const file = id.slice(0, -"?html".length);
      this.addWatchFile(file);
      return { code: `export default ${JSON.stringify(marked.parse(await readFile(file, "utf8"), { async: false }))};`, map: null, moduleType: "js" };
    },
  };
}
