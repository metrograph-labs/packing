// The Vite plugin of the modules that the build reads as values. Such a module is normal code in Node: it packs an input or it reads
// the strategies. The build starts the code one time, and the page gets a module with the same exports as data. So the page loads no
// packer for them, and no derived file goes stale.

import { fileURLToPath } from "node:url";
import type { Plugin } from "vite";
import { SAVED_RESULTS } from "../src/saved-results.ts";
import { SAVED_RUN } from "../src/saved-run.ts";
import { STRATEGY_FACTS } from "../src/strategy-facts.ts";

/** Each module that the build reads as values, by its path in the site, with its exports */
export const BUILD_VALUES: Readonly<Record<string, Readonly<Record<string, unknown>>>> = {
  "src/saved-results.ts": { SAVED_RESULTS },
  "src/saved-run.ts": { SAVED_RUN },
  "src/strategy-facts.ts": { STRATEGY_FACTS },
};

/** This function gives the code of a module with the values as data. The values are JSON. */
export function valuesCode(values: Readonly<Record<string, unknown>>): string {
  return Object.entries(values)
    .map(([name, value]) => `export const ${name} = ${JSON.stringify(value)};\n`)
    .join("");
}

/** This function gives the plugin that puts the values of each module of `BUILD_VALUES` in the place of its code. */
export function buildValues(): Plugin {
  const byPath = new Map(Object.entries(BUILD_VALUES).map(([path, values]) => [fileURLToPath(new URL(`../${path}`, import.meta.url)), values]));
  return {
    name: "packing:build-values",
    enforce: "pre",
    load(id) {
      const values = byPath.get(id.split("?")[0]!);
      return values === undefined ? null : { code: valuesCode(values), map: null, moduleType: "js" };
    },
  };
}
