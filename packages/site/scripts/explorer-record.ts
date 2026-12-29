// The Vite plugin of the explorer page. The build reads the committed record one time. It writes the first picture and the facts
// of the record into the HTML of the page, and an import of `virtual:record-rank` gives the ids of the strategies in the order of their rank. So the page
// loads no objective code, and no derived file goes stale.

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { parseResponseRecord, type ResponseRecord } from "@mark1russell7/rigor-statistics";
import type { Plugin } from "vite";
import { withParts } from "../src/cards-html.ts";
import { explorerParts } from "../src/explorer-html.ts";
import { rankRecord, ruleText } from "../src/record-rank.ts";
import { explorerPicture } from "./explorer-picture.ts";

/** The page of the explorer, relative to the root of the site */
export const EXPLORER_PAGE = "/explorer/index.html";

/** The module of the explorer page: the ids of the strategies of the record, the best first, and the text of the rule */
export const RANK_MODULE = "virtual:record-rank";

/** The record of the explorer page */
export const RECORD_FILE: string = fileURLToPath(new URL("../data/response-coverage.json", import.meta.url));

/** This function reads the record. A record that does not read stops the build, and the error has each fault. */
export function coverageRecord(file: string = RECORD_FILE): ResponseRecord {
  const parsed = parseResponseRecord(JSON.parse(readFileSync(file, "utf8")));
  if (!parsed.ok) throw new Error(`${file} does not read as a record: ${parsed.faults.map((f) => `${f.path}: ${f.message}`).join(" ")}`);
  return parsed.record;
}

/** This function gives each part of the page: the first picture of the explorer, and the facts of the record. */
const partsOf = (record: ResponseRecord): Readonly<Record<string, string>> => ({ "explorer-picture": explorerPicture(record), ...explorerParts(record) });

/** This function gives the plugin of the explorer page. The development server makes the parts again at each load of the page. */
export function explorerRecord(file: string = RECORD_FILE): Plugin {
  const id = `\0${RANK_MODULE}`;
  return {
    name: "packing:explorer-record",
    resolveId: (source) => (source === RANK_MODULE ? id : null),
    load(source) {
      if (source !== id) return null;
      this.addWatchFile(file);
      const record = coverageRecord(file);
      return { code: `export default ${JSON.stringify(rankRecord(record).map((s) => s.id))};\nexport const rule = ${JSON.stringify(ruleText(record))};`, map: null, moduleType: "js" };
    },
    transformIndexHtml: {
      order: "pre",
      handler: (html, { path }) => (path === EXPLORER_PAGE ? withParts(html, partsOf(coverageRecord(file))) : html),
    },
  };
}
