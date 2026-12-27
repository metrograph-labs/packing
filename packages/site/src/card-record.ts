// The measured parts of the strategy cards: the verdicts of each entry, and the response of each strategy. The build makes the
// record from the snapshots (`scripts/card-record.ts`), and `strategies.ts` loads this file and the record after the cards.

import recordUrl from "virtual:card-record";
import { responseHtml, type CardDesign, type EntryResponse } from "./card-response.ts";
import type { OperatorParams } from "./data.ts";
import { stripHtml, type CorpusStrip } from "./verdict-strip.ts";

/** The record of the measured parts of the cards. Each part has the id that its place in the HTML names. */
export interface CardRecord {
  /** The verdict strip of each named entry */
  readonly strips: Readonly<Record<string, readonly CorpusStrip[]>>;
  /** The measured response of each strategy: its entries of the record, and its operator of the sweep */
  readonly responses: Readonly<Record<string, { readonly entries: readonly EntryResponse[]; readonly operator?: OperatorParams }>>;
  readonly design: CardDesign;
}

const response = await fetch(recordUrl);
if (!response.ok) throw new Error(`The record of the cards did not load: ${response.status}.`);
const record = (await response.json()) as CardRecord;

for (const el of document.querySelectorAll<HTMLElement>("[data-verdicts]")) {
  const entry = el.dataset["verdicts"]!;
  el.innerHTML = stripHtml(entry, record.strips[entry] ?? []);
}
for (const el of document.querySelectorAll<HTMLElement>("[data-response]")) {
  const { entries, operator } = record.responses[el.dataset["response"]!] ?? { entries: [] };
  el.innerHTML = responseHtml(entries, operator, record.design);
}
