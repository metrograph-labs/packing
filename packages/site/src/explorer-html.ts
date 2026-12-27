// The HTML of the facts of the response record. The build writes it into the explorer page (`scripts/explorer-record.ts`), so the
// facts show before the record loads, and the page does not load the code that makes them. No function here reads the DOM.

import type { ResponseRecord } from "@mark1russell7/rigor-statistics";
import { explorerFacts, RECORD_ORIGIN, type ExplorerFacts } from "./explorer-model.ts";
import { esc, originHtml } from "./format.ts";
import { oldGapNote } from "./gap-definition.ts";

/** This function gives the tiles of the facts. */
function tilesHtml(facts: ExplorerFacts): string {
  const tile = (label: string, value: string, note: string): string => `<div class="tile"><span>${esc(label)}</span><b>${esc(value)}</b><small>${esc(note)}</small></div>`;
  return [
    tile("Measured points", facts.points.toLocaleString("en-US"), `${facts.specs} specs`),
    tile("Strategies", String(facts.strategies), "on the same specs"),
    tile("Folds", String(facts.folds), "each holds out whole specs"),
  ].join("");
}

/** This function gives the table of the held-out errors. */
function fitsHtml(facts: ExplorerFacts): string {
  const rows = facts.fits.map((f) => `<tr><td><code>${esc(f.label)}</code></td><td>${f.mae.toPrecision(3)}</td><td>${f.baselineMae.toPrecision(3)}</td></tr>`);
  return `<table class="vtable"><thead><tr><th>Measure</th><th>Error of the fit</th><th>Error of the mean</th></tr></thead><tbody>${rows.join("")}</tbody></table>`;
}

/** This function gives the HTML of each place of `explorer/index.html`, by the name of its comment. */
export function explorerParts(record: ResponseRecord): Readonly<Record<string, string>> {
  const facts = explorerFacts(record);
  return {
    "explorer-tiles": tilesHtml(facts),
    "explorer-fits": fitsHtml(facts),
    "explorer-origin": `${originHtml([RECORD_ORIGIN])}<p class="hint">${oldGapNote([RECORD_ORIGIN.run])}</p>`,
  };
}
