// The Vite plugin of the solved regions (roadmap items k109 and k216). An import of `virtual:solved-regions` gives the HTML of the
// section, made at the build from the gap snapshots and the rule. So the explorer loads no snapshot, no rule and no parser.

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { marked } from "marked";
import type { Plugin } from "vite";
import { atlasSection } from "../src/atlas-model.ts";
import { parseSnapshot, parseSolvedRule } from "../src/data.ts";
import { GAP_FILES } from "../src/stamps.ts";

/** The module of the explorer page: the HTML of the solved regions */
export const REGIONS_MODULE = "virtual:solved-regions";

const file = (path: string): string => fileURLToPath(new URL(path, import.meta.url));
const TEXT = file("../content/explorer-atlas.md");
const RULE = file("../data/solved-rule.json");
const GAPS = GAP_FILES.map((name) => file(`../data/${name}`));

/** This function makes the HTML of the section from the files of the site. A file that does not read stops the build. */
export function solvedRegionsHtml(): string {
  const text = (path: string): string => readFileSync(path, "utf8");
  return atlasSection(GAPS.map((path) => parseSnapshot(text(path), "gaps")), parseSolvedRule(text(RULE)), marked.parse(text(TEXT), { async: false }));
}

/** This function gives the plugin of the module `REGIONS_MODULE`. */
export function solvedRegions(): Plugin {
  const id = `\0${REGIONS_MODULE}`;
  return {
    name: "packing:solved-regions",
    resolveId: (source) => (source === REGIONS_MODULE ? id : null),
    load(source) {
      if (source !== id) return null;
      for (const path of [TEXT, RULE, ...GAPS]) this.addWatchFile(path);
      return { code: `export default ${JSON.stringify(solvedRegionsHtml())};`, map: null, moduleType: "js" };
    },
  };
}
