// The measured response in each strategy card. `strategies.ts` loads this file and its data after the cards.

import { ENTRIES } from "@mark1russell7/packing/bench/entries";
import paramsText from "../data/param-response.json?raw";
import responses from "virtual:entry-responses";
import { operatorOf, responseHtml } from "./card-response.ts";
import { parseParamResponse } from "./data.ts";

const params = parseParamResponse(paramsText);
const strategyOf = new Map(ENTRIES.map((e) => [e.id, e.strategy]));

for (const el of document.querySelectorAll<HTMLElement>("[data-response]")) {
  const id = el.dataset["response"]!;
  el.innerHTML = responseHtml(responses.filter((r) => (strategyOf.get(r.entry) ?? r.entry) === id), operatorOf(params.operators, id), params.design);
}
