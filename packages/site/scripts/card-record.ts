// The Vite plugin of the measured parts of the strategy cards. The build makes one record for each group of cards, with the verdicts of each
// entry and the response of each strategy. An import of `virtual:card-record` gives the addresses, and the page loads a record when its group comes near the view.
// So the HTML has no verdict, the page loads no snapshot and no reader, and no derived file goes stale.

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { allStrategies } from "@mark1russell7/packing";
import { ENTRIES } from "@mark1russell7/packing/bench/entries";
import type { Plugin } from "vite";
import type { CardGroup } from "../src/card-places.ts";
import type { CardRecord } from "../src/card-record.ts";
import { operatorOf } from "../src/card-response.ts";
import { cardGroups } from "../src/cards-html.ts";
import { stripOf, type StrategyCard } from "../src/cards-model.ts";
import { parseParamResponse } from "../src/data.ts";
import { entryResponses } from "./dimension-response.ts";
import { coverageRecord, RECORD_FILE } from "./explorer-record.ts";
import { readSnapshots, SNAPSHOTS, strategyCardList } from "./strategy-cards.ts";

/** The module of the strategy page: the address of the record of each group of cards */
export const CARD_RECORD_MODULE = "virtual:card-record";

const PARAMS = fileURLToPath(new URL("../data/param-response.json", import.meta.url));
/** The folder of the record. Vite takes the file from it as an asset, with a hash in its name. Git ignores the folder. */
const CACHE = fileURLToPath(new URL("../node_modules/.cache/packing-site/", import.meta.url));

/** This function makes the record from the committed snapshots, the record of the coverage run and the sweep of the params. */
export function cardRecord(): CardRecord {
  const snapshots = readSnapshots();
  const params = parseParamResponse(readFileSync(PARAMS, "utf8"));
  const strategyOf = new Map(ENTRIES.map((e) => [e.id, e.strategy]));
  const measured = Map.groupBy(entryResponses(coverageRecord()), (r) => strategyOf.get(r.entry) ?? r.entry);
  return {
    strips: Object.fromEntries(ENTRIES.map((e) => [e.id, stripOf(e.id, snapshots)])),
    responses: Object.fromEntries(
      allStrategies.map(({ id }) => {
        const operator = operatorOf(params.operators, id);
        return [id, { entries: measured.get(id) ?? [], ...(operator === undefined ? {} : { operator }) }];
      }),
    ),
    design: { maxItems: params.design.maxItems },
  };
}

/** This function divides the record over the groups of the page. Each group has only the parts of its cards. */
export function groupRecords(record: CardRecord = cardRecord()): Readonly<Record<CardGroup, CardRecord>> {
  const part = (cards: readonly StrategyCard[]): CardRecord => ({
    strips: Object.fromEntries(cards.flatMap((c) => c.entries.map((e) => [e.id, record.strips[e.id] ?? []]))),
    responses: Object.fromEntries(cards.map((c) => [c.id, record.responses[c.id] ?? { entries: [] }])),
    design: record.design,
  });
  const { first, rest } = cardGroups(strategyCardList());
  return { first: part(first), rest: part(rest) };
}

/** This function gives the plugin of the module `CARD_RECORD_MODULE`. It writes the record of each group into `folder` at each build. */
export function cardRecordModule(folder: string = CACHE): Plugin {
  const id = `\0${CARD_RECORD_MODULE}`;
  return {
    name: "packing:card-record",
    resolveId: (source) => (source === CARD_RECORD_MODULE ? id : null),
    load(source) {
      if (source !== id) return null;
      for (const path of [...SNAPSHOTS, RECORD_FILE, PARAMS]) this.addWatchFile(path);
      mkdirSync(folder, { recursive: true });
      const imports = Object.entries(groupRecords()).map(([group, record]) => {
        const path = join(folder, `strategy-cards-${group}.json`);
        writeFileSync(path, JSON.stringify(record));
        return `import ${group} from ${JSON.stringify(`${path}?url`)};\n`;
      });
      return { code: `${imports.join("")}export default { first, rest };`, map: null, moduleType: "js" };
    },
  };
}
