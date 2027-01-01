// The page of the strategy cards (roadmap item k74, part 1): one card for each strategy of the registry. The build writes
// the cards into the HTML of the page (`scripts/strategy-cards.ts`), so this file has only the filters and the anchors.
// The verdicts and the measured response of each card load after the cards, from one record for each group.

import { passes, type Stage } from "./cards-filter.ts";
import { mountChrome } from "./chrome.ts";
import { whenNear } from "./deferred.ts";
import "@mark1russell7/site-pages/scroll-cue.css";
import "./style.css";
import "./chrome.css";
import "./pages.css";
import "./cards.css";

const $ = <T extends HTMLElement>(id: string): T => {
  const el = document.getElementById(id);
  if (!el) throw new Error(`The page has no element "${id}".`);
  return el as T;
};

mountChrome($("links"), "strategies");

const cards = [...document.querySelectorAll<HTMLElement>(".sc-card")];
let family = "all";
let stage: Stage | "all" = "all";

/** This function shows the cards that pass the filters, and updates the buttons. */
function apply(): void {
  let shown = 0;
  for (const card of cards) {
    const ok = passes({ family: card.dataset["family"] ?? "", stage: card.dataset["stage"] as Stage }, family, stage);
    card.hidden = !ok;
    if (ok) shown++;
  }
  for (const g of document.querySelectorAll<HTMLElement>(".sc-family")) g.hidden = g.querySelector(".sc-card:not([hidden])") === null;
  $("empty").hidden = shown > 0;
  for (const b of $("families").querySelectorAll<HTMLButtonElement>("button")) b.setAttribute("aria-checked", String(b.dataset["family"] === family));
  for (const b of $("stages").querySelectorAll<HTMLButtonElement>("button")) b.setAttribute("aria-pressed", String(b.dataset["stage"] === stage));
  for (const note of $("stage-note").querySelectorAll<HTMLElement>("[data-stage]")) note.hidden = note.dataset["stage"] !== stage;
}

$("stages").addEventListener("click", (ev) => {
  const b = (ev.target as HTMLElement).closest<HTMLButtonElement>("button");
  if (b === null) return;
  stage = (b.dataset["stage"] ?? "all") as Stage | "all";
  apply();
});
$("families").addEventListener("click", (ev) => {
  const b = (ev.target as HTMLElement).closest<HTMLButtonElement>("button");
  if (b === null) return;
  family = b.dataset["family"] ?? "all";
  apply();
});

/** This function shows the card or the entry of the hash of the address. A filter that hides it goes back to `all`. */
function follow(): void {
  const id = decodeURIComponent(location.hash.slice(1));
  if (id === "") return;
  const el = document.getElementById(id);
  if (el === null || el.closest("#cards") === null) return;
  if (el.closest("[hidden]") !== null) {
    family = "all";
    stage = "all";
    apply();
  }
  el.scrollIntoView({ block: "start" });
}

// The verdicts and the measured response are data of each card, so they load after the first paint of the cards. The first family is near
// the view at the start. The rest has its own record, so the start of the page does not load the data of each other family.
for (const group of ["first", "rest"] as const) {
  const host = $(`cards-${group}`);
  whenNear(host, async () => (await import("./card-record.ts")).fillGroup(host, group));
}
// The survey is below the cards, so its code and its data load when it comes near the view
whenNear($("survey"), () => import("./survey-page.ts"));
window.addEventListener("hashchange", follow);
follow();
