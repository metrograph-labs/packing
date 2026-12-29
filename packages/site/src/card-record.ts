// The measured parts of the strategy cards: the verdicts of each entry, and the response of each strategy. The build makes the
// record of each group from the snapshots (`scripts/card-record.ts`), and `strategies.ts` fills a group when it comes near the view.

import addresses from "virtual:card-record";
import { fillCards, type CardGroup } from "./card-places.ts";
import type { CardDesign, EntryResponse } from "./card-response.ts";
import type { OperatorParams } from "./data.ts";
import type { CorpusStrip } from "./verdict-strip.ts";

/** The record of the measured parts of a group of cards. Each part has the id that its place in the HTML names. */
export interface CardRecord {
  /** The verdict strip of each named entry */
  readonly strips: Readonly<Record<string, readonly CorpusStrip[]>>;
  /** The measured response of each strategy: its entries of the record, and its operator of the sweep */
  readonly responses: Readonly<Record<string, { readonly entries: readonly EntryResponse[]; readonly operator?: OperatorParams }>>;
  readonly design: CardDesign;
}

/** This function loads the record of a group, and fills the places of its cards in `host`. */
export function fillGroup(host: HTMLElement, group: CardGroup): Promise<void> {
  const places = (name: "verdicts" | "response"): HTMLElement[] => [...host.querySelectorAll<HTMLElement>(`[data-${name}]`)];
  return fillCards({ verdicts: places("verdicts"), responses: places("response") }, () => fetch(addresses[group]));
}
