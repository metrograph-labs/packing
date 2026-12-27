// The part of the explorer page with each view of the record (roadmap item k216). The page imports it after the explorer.

import { parseResponseRecord } from "@mark1russell7/rigor-statistics";
import "@mark1russell7/site-pages/scroll-cue.css";
import rank from "virtual:record-rank";
import { esc } from "./format.ts";
import { frontChart } from "./front.ts";
import { everyFront, everyView, everyWinMap, meansInOrder, rankHtml, viewsHtml, winMapHtml } from "./views-model.ts";

/**
 * This function draws each view, each win map, each front and the rank of a record in `host`, from the text of its file.
 * The strategy with rank 1 has the strong color first. A text that is no record gives no view, because the explorer shows its faults.
 */
export function mountViews(host: HTMLElement, text: string): void {
  const parsed = parseResponseRecord(JSON.parse(text));
  if (!parsed.ok) return;
  const { record } = parsed;
  const views = everyView(record);
  const maps = everyWinMap(record);
  const fronts = everyFront(record);
  const ranked = meansInOrder(record, rank);
  const first = ranked[0]?.id;
  if (first === undefined) return;
  const shown = [...new Set(maps.map((m) => m.measure))];
  const options = ranked.map((s, i) => `<option value="${esc(s.id)}">${i + 1}. ${esc(s.id)}</option>`).join("");
  host.innerHTML = `<div class="prose"><h2 id="views-title">Each measure against each dimension</h2><p>Each chart has the ${ranked.length} strategies with a measured point, with the mean at each level. A time has a log scale and a geometric mean.</p></div>
<label class="field views-pick"><span>Strategy in color</span><select id="views-pick">${options}</select></label>
<div id="views-all"></div>
<div class="prose"><h2>Which strategy wins where</h2><p>Each cell names the strategy with the best mean. In a clear win, no other strategy is better on a spec of the cell, and the winner beats each of them on one spec or more. The fill does not count the overflow, so read it with the excess area.</p></div>
${shown.map((m, i) => `<details class="win-measure"${i === 0 ? " open" : ""}><summary>${esc(m.label)}</summary><div class="winmaps"></div></details>`).join("")}
<div class="prose"><h2>The front of each pair of measures</h2><p>A strategy on the line has no other strategy that is better on one measure and not worse on the other.</p></div>
<div class="views-grid wide">${fronts.map((f) => `<figure class="view fchart"><figcaption><b>${esc(f.y.label)}</b> against ${esc(f.x.label)}: ${f.points.filter((p) => p.front).length} of ${f.points.length} strategies on the line.</figcaption>${frontChart(f.points, f.x, f.y)}</figure>`).join("")}</div>
<div class="prose"><h2>The rank under one objective</h2><p>The least excess area comes first, then the most fill, then the least time. For the first two, a step of 5 % of the range is a tie.</p></div>
<div id="views-rank"></div>`;
  const part = (id: string): HTMLElement => host.querySelector<HTMLElement>(`#${id}`)!;
  const select = host.querySelector<HTMLSelectElement>("#views-pick")!;
  const wins = [...host.querySelectorAll<HTMLElement>(".winmaps")];
  const draw = (): void => {
    part("views-all").innerHTML = viewsHtml(views, select.value);
    for (const [i, box] of wins.entries()) box.innerHTML = maps.filter((m) => m.measure === shown[i]).map((m) => winMapHtml(m, select.value)).join("");
    part("views-rank").innerHTML = rankHtml(record, ranked, select.value);
  };
  select.addEventListener("change", draw);
  draw();
}
