// The places of the measured parts in the strategy cards: the record fills each one, and a record that does not load leaves its words there.

import type { CardRecord } from "./card-record.ts";
import { responseHtml } from "./card-response.ts";
import { stripHtml } from "./verdict-strip.ts";

/** The groups of the cards. The first family is near the view at the start of the page, and the rest is below it. */
export const CARD_GROUPS = ["first", "rest"] as const;
export type CardGroup = (typeof CARD_GROUPS)[number];

/** The part of an element that a place uses: the id in its data attribute, and its HTML. */
export interface CardPlace {
  readonly dataset: Readonly<Record<string, string | undefined>>;
  innerHTML: string;
}

/** The places of the verdicts, with the id of an entry, and the places of the responses, with the id of a strategy. */
export interface CardPlaces {
  readonly verdicts: readonly CardPlace[];
  readonly responses: readonly CardPlace[];
}

/** The words in each place when the record does not load. */
export const NO_RECORD = '<p class="hint">The measured data did not load. Load the page again to try one more time.</p>';

/**
 * This function reads the record and fills each place. When the read fails, each place says so, and the function throws the error.
 */
export async function fillCards({ verdicts, responses }: CardPlaces, read: () => Promise<Response>): Promise<void> {
  let record: CardRecord;
  try {
    const answer = await read();
    if (!answer.ok) throw new Error(`The record of the cards did not load: ${answer.status}.`);
    record = (await answer.json()) as CardRecord;
  } catch (error) {
    for (const place of [...verdicts, ...responses]) place.innerHTML = NO_RECORD;
    throw error;
  }
  for (const place of verdicts) {
    const entry = place.dataset["verdicts"]!;
    place.innerHTML = stripHtml(entry, record.strips[entry] ?? []);
  }
  for (const place of responses) {
    const { entries, operator } = record.responses[place.dataset["response"]!] ?? { entries: [] };
    place.innerHTML = responseHtml(entries, operator, record.design);
  }
}
