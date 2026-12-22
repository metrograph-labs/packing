// The section "corpus coverage" of the results page. `results.ts` loads this file when the section comes near the view.

import corpusCoverHtml from "../content/results-corpus-cover.md?html";
import corpusCoverJson from "../data/corpus-cover.json?raw";
import lawCoverJson from "../data/law-cover.json?raw";
import { coverEmptyLine, coverGrid, coverPairTable, coverTiles, lawLine, parseCorpusCover } from "./corpus-cover-model.ts";
import { parseLawCover } from "./data.ts";
import { esc } from "./format.ts";

const $ = <T extends HTMLElement>(id: string): T => {
  const el = document.getElementById(id);
  if (!el) throw new Error(`The page has no element "${id}".`);
  return el as T;
};

const corpusCover = parseCorpusCover(corpusCoverJson);

let coverViewAt = 0;
let coverPair = 0;

function drawCorpusCover(): void {
  const view = corpusCover.views[coverViewAt]!;
  const skipped = corpusCover.skipped.map((id) => `<code>${esc(id)}</code>`).join(", ");
  $("corpus-cover-note").innerHTML = `${view.specs} specs, ${view.inputs} inputs. The count does not read ${skipped}, because it has no specs.`;
  $("corpus-cover-tiles").innerHTML = coverTiles(corpusCover, view);
  $("corpus-cover-grid").innerHTML = coverGrid(corpusCover, view, coverPair);
  $("corpus-cover-pair").innerHTML = coverPairTable(corpusCover, view, coverPair);
  $("corpus-cover-empty").innerHTML = coverEmptyLine(view);
  $("law-cover-line").textContent = lawLine(parseLawCover(lawCoverJson));
}

function mountCorpusCover(): void {
  $("corpus-cover-text").innerHTML = corpusCoverHtml;
  const select = $<HTMLSelectElement>("corpus-cover-view");
  select.innerHTML = corpusCover.views.map((v, i) => `<option value="${i}">${v.id === "all" ? "All the corpora" : esc(v.id)}</option>`).join("");
  select.addEventListener("change", () => {
    coverViewAt = Number(select.value);
    drawCorpusCover();
  });
  $("corpus-cover-grid").addEventListener("click", (event) => {
    const button = (event.target as HTMLElement).closest<HTMLButtonElement>("button[data-pair]");
    if (button === null) return;
    coverPair = Number(button.dataset["pair"]);
    drawCorpusCover();
    $("corpus-cover-grid").querySelector<HTMLButtonElement>(`button[data-pair="${coverPair}"]`)?.focus();
  });
  drawCorpusCover();
}

mountCorpusCover();
