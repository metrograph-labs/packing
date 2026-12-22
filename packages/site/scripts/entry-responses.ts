// The Vite plugin for the measured response of the strategy cards. An import of `virtual:entry-responses` gives the result of
// `entryResponses` over the committed record, so the page loads no record of 2.5 MB and no derived file goes stale.

import { readFileSync } from "node:fs";
import { parseResponseRecord } from "@mark1russell7/rigor-statistics";
import type { Plugin } from "vite";
import { entryResponses } from "./dimension-response.ts";

const NAME = "virtual:entry-responses";

/** This function gives the plugin for the record in `file`. A record that does not read stops the build. */
export function entryResponsesModule(file: string): Plugin {
  return {
    name: "packing:entry-responses",
    resolveId: (id) => (id === NAME ? `\0${NAME}` : null),
    load(id) {
      if (id !== `\0${NAME}`) return null;
      this.addWatchFile(file);
      const parsed = parseResponseRecord(JSON.parse(readFileSync(file, "utf8")));
      if (!parsed.ok) throw new Error(`${file} does not read as a record.`);
      return { code: `export default ${JSON.stringify(entryResponses(parsed.record))};`, map: null, moduleType: "js" };
    },
  };
}
