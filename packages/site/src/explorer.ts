// The page of the response explorer (roadmap item k143). The record is a file of its own, so only this page loads it.
// The build writes the facts of the record into the HTML of the page (`scripts/explorer-record.ts`).

import { mountExplorer } from "@mark1russell7/site-pages/explorer";
import "@mark1russell7/site-pages/explorer.css";
import recordUrl from "../data/response-coverage.json?url";
import { mountChrome } from "./chrome.ts";
import { whenNear } from "./deferred.ts";
import { coverageLine } from "./coverage-line.ts";
import "./style.css";
import "./chrome.css";
import "./pages.css";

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

/** This function loads the record, mounts the explorer, and then shows each view of the record. */
async function main(): Promise<void> {
  const response = await fetch(recordUrl);
  if (!response.ok) throw new Error(`The record did not load: ${response.status}.`);
  const text = await response.text();
  mountExplorer($("explorer"), text, { initial: { x: "count" } });
  const { mountViews } = await import("./views.ts");
  mountViews($("explorer-views"), text);
}

showCoverage().catch(() => undefined);

const record = main().catch((error: unknown) => {
  $("explorer").textContent = String(error);
});

// The regions show with no wait for the record. A link to `#atlas` scrolls after the parts above it have their height.
whenNear($("atlas"), () => Promise.all([import("./atlas.ts"), record]));
