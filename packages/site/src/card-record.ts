// The measured parts of the strategy cards: the verdicts of each entry, and the response of each strategy. The build makes the
// record from the snapshots (`scripts/card-record.ts`), and `strategies.ts` loads this file and the record after the cards.

import recordUrl from "virtual:card-record";
import { fillCards } from "./card-places.ts";
import type { CardDesign, EntryResponse } from "./card-response.ts";
import type { OperatorParams } from "./data.ts";
import type { CorpusStrip } from "./verdict-strip.ts";

/** The record of the measured parts of the cards. Each part has the id that its place in the HTML names. */
export interface CardRecord {
  /** The verdict strip of each named entry */
  readonly strips: Readonly<Record<string, readonly CorpusStrip[]>>;
  /** The measured response of each strategy: its entries of the record, and its operator of the sweep */
  readonly responses: Readonly<Record<string, { readonly entries: readonly EntryResponse[]; readonly operator?: OperatorParams }>>;
  readonly design: CardDesign;
}

const places = (name: "verdicts" | "response"): HTMLElement[] => [...document.querySelectorAll<HTMLElement>(`[data-${name}]`)];

await fillCards({ verdicts: places("verdicts"), responses: places("response") }, () => fetch(recordUrl));
