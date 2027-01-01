// The Vite plugins of the strategy snapshots. The build writes the strategy cards into the HTML of their page. So that page
// loads no packer, no catalog and no snapshot. The compare page gets only the baseline and the entries of each snapshot.

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { composites, shapeStrategies, sideAnchorsStrategy, standaloneStrategies, strategies } from "@mark1russell7/packing";
import { ENTRIES } from "@mark1russell7/packing/bench/entries";
import type { Plugin } from "vite";
import { cardParts, withParts } from "../src/cards-html.ts";
import { buildCards, parseCatalog, type Catalog, type StrategyCard } from "../src/cards-model.ts";
import { parseSnapshot, STRATEGY_CORPORA, type StrategySnapshot } from "../src/data.ts";
import { verdictCorpus } from "../src/verdicts.ts";

/** The page of the cards, relative to the root of the site */
export const CARDS_PAGE = "/strategies/index.html";

const file = (path: string): string => fileURLToPath(new URL(path, import.meta.url));
const CATALOG = file("../../../docs/research/CATALOG.md");
/** The files of the strategy snapshots, in the order of `STRATEGY_CORPORA` */
export const SNAPSHOTS: readonly string[] = STRATEGY_CORPORA.map((corpus) => file(`../data/strategies-${corpus}.json`));

/** The module of the compare page: the baseline and the entries of each snapshot */
export const VERDICT_MODULE = "virtual:verdict-corpora";

/** This function reads the strategy snapshots, in the order of `STRATEGY_CORPORA`. */
export const readSnapshots = (): StrategySnapshot[] => SNAPSHOTS.map((path) => parseSnapshot(readFileSync(path, "utf8"), "strategies"));

/** This function gives one card for each strategy, from the registry, the entries and the catalog. */
export function strategyCardList(catalog: Catalog = parseCatalog(readFileSync(CATALOG, "utf8"))): StrategyCard[] {
  return buildCards({ strategies: [...strategies, ...shapeStrategies, ...standaloneStrategies], composites: [...composites, sideAnchorsStrategy], entries: ENTRIES, catalog });
}

/** This function gives the HTML of each part of the page of the cards. */
export function strategyCardParts(): Readonly<Record<string, string>> {
  const catalog = parseCatalog(readFileSync(CATALOG, "utf8"));
  return cardParts(strategyCardList(catalog), catalog.bibliography);
}

/** This function gives the plugin. The development server makes the cards again at each load of the page. */
export function strategyCards(): Plugin {
  return {
    name: "packing:strategy-cards",
    transformIndexHtml: {
      order: "pre",
      handler: (html, { path }) => (path === CARDS_PAGE ? withParts(html, strategyCardParts()) : html),
    },
  };
}

/** This function gives the plugin of the module `VERDICT_MODULE`. */
export function verdictCorpora(): Plugin {
  const id = `\0${VERDICT_MODULE}`;
  return {
    name: "packing:verdict-corpora",
    resolveId: (source) => (source === VERDICT_MODULE ? id : null),
    load(source) {
      if (source !== id) return null;
      for (const path of SNAPSHOTS) this.addWatchFile(path);
      return { code: `export default ${JSON.stringify(readSnapshots().map(verdictCorpus))};`, map: null, moduleType: "js" };
    },
  };
}
