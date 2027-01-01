// The section "solved regions" of the explorer page (roadmap items k109 and k216). `explorer.ts` loads this file when the section comes near the view.

import regionsHtml from "virtual:solved-regions";
import { showState, type AtlasPart } from "./atlas-filter.ts";

const host = document.getElementById("atlas-regions");
if (host === null) throw new Error('The page has no element "atlas-regions".');
host.innerHTML = regionsHtml;
host.querySelector("#atlas-filter")!.addEventListener("click", (e) => {
  const state = (e.target as HTMLElement).closest<HTMLButtonElement>("button[data-state]")?.dataset["state"];
  if (state !== undefined) showState([...host.querySelectorAll<HTMLElement & AtlasPart>("button[data-state], tr[data-state], tr.no-region")], state);
});
