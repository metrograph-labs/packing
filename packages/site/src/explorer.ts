// The page of the response explorer (roadmap item k143). The build paints the first view and the facts of the record into the HTML
// (`scripts/explorer-record.ts`). The record and the code that reads it load at the first action of a person, so the start of the page has neither.

import "@mark1russell7/site-pages/explorer.css";
import { mountChrome } from "./chrome.ts";
import { browserHost, DEFERRED_ERROR, whenNear } from "./deferred.ts";
import { onFirstAction } from "./first-action.ts";
import { coverageLine } from "./coverage-line.ts";
import "./style.css";
import "./chrome.css";
import "./pages.css";
import "./explorer.css";

const $ = <T extends HTMLElement>(id: string): T => {
  const el = document.getElementById(id);
  if (!el) throw new Error(`The page has no element "${id}".`);
  return el as T;
};

mountChrome($("links"), "explorer");

/** This function shows the state of the coverage number. The file `kpi.json` comes from the build, so a dev server has no line. */
async function showCoverage(): Promise<void> {
  const response = await fetch(`${import.meta.env.BASE_URL}kpi.json`);
  if (!response.ok) return;
  const line = coverageLine(await response.text());
  if (line !== "") $("explorer-coverage").textContent = line;
}

showCoverage().catch(() => undefined);

const host = $("explorer");
/** The choices on the painted controls, by the key of the control. The live explorer starts with them. */
const choices = new Map<string, string>();
/** This function keeps a choice until the live explorer has it. The attribute `aria-busy` tells that the chart is not of this choice yet. */
const keep = (event: Event): void => {
  const control = event.target as HTMLInputElement | HTMLSelectElement;
  const key = control.dataset["key"];
  if (key === undefined) return;
  // The last choice of a group must be the last one of the map
  choices.delete(key);
  choices.set(key, control.value);
  host.setAttribute("aria-busy", "true");
};
host.addEventListener("change", keep, true);

/** This function puts the live explorer in the place of the painted one. The timeline gets the measure `explorer:live`. A failure keeps the painted view and shows a text. */
async function goLive(): Promise<void> {
  const start = performance.now();
  host.dataset["explorer"] = "loading";
  $("explorer-views").textContent = "The other views of the record load now.";
  try {
    const { mountLive } = await import("./explorer-live.ts");
    await mountLive(host, $("explorer-views"), choices);
    host.dataset["explorer"] = "live";
    browserHost.measure("explorer:live", start);
  } catch (error) {
    host.dataset["explorer"] = "failed";
    $("explorer-views").textContent = DEFERRED_ERROR;
    reportError(error);
  } finally {
    host.removeEventListener("change", keep, true);
    host.removeAttribute("aria-busy");
  }
}

let loaded: Promise<void> | undefined;
const live = (): Promise<void> => (loaded ??= goLive());
onFirstAction(() => void live());

// The regions load near the view after the first action, or at once for a link to them. The parts above them must have their height before the page scrolls.
const near = (el: HTMLElement, load: () => void): void => void onFirstAction(() => browserHost.observe(el, load));
whenNear($("atlas"), () => Promise.all([import("./atlas.ts"), live()]), { ...browserHost, observe: near });
