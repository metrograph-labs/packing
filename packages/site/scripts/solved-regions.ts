// The Vite plugin of the solved regions (roadmap items k109 and k216). An import of `virtual:solved-regions` gives the HTML of the
// section, made at the build from the gap snapshots and the rule. So the explorer loads no snapshot, no rule and no parser.

import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { marked } from "marked";
import type { Plugin } from "vite";
import { atlasSection } from "../src/atlas-model.ts";
import { gapFilesOf, parseSnapshot, parseSolvedRule } from "../src/data.ts";

/** The module of the explorer page: the HTML of the solved regions */
export const REGIONS_MODULE = "virtual:solved-regions";

const file = (path: string): string => fileURLToPath(new URL(path, import.meta.url));
const TEXT = file("../content/explorer-atlas.md");
const DATA = file("../data");

/** This function gives the paths of the rule and of each gap snapshot of a folder. */
const pathsOf = (folder: string): { rule: string; gaps: string[] } => ({
  rule: join(folder, "solved-rule.json"),
  gaps: gapFilesOf(readdirSync(folder)).map((name) => join(folder, name)),
});

/** This function makes the HTML of the section from the data files of a folder. A file that does not read stops the build. */
export function solvedRegionsHtml(folder: string = DATA): string {
  const text = (path: string): string => readFileSync(path, "utf8");
  const { rule, gaps } = pathsOf(folder);
  return atlasSection(gaps.map((path) => parseSnapshot(text(path), "gaps")), parseSolvedRule(text(rule)), marked.parse(text(TEXT), { async: false }));
}

/** This function gives the plugin of the module `REGIONS_MODULE`. */
export function solvedRegions(): Plugin {
  const id = `\0${REGIONS_MODULE}`;
  return {
    name: "packing:solved-regions",
    resolveId: (source) => (source === REGIONS_MODULE ? id : null),
    load(source) {
      if (source !== id) return null;
      const { rule, gaps } = pathsOf(DATA);
      for (const path of [TEXT, rule, ...gaps]) this.addWatchFile(path);
      return { code: `export default ${JSON.stringify(solvedRegionsHtml())};`, map: null, moduleType: "js" };
    },
  };
}
