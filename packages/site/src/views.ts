// The part of the explorer page with each view of the record (roadmap item k216). The page imports it after the explorer.

import { parseResponseRecord } from "@mark1russell7/rigor-statistics";
import "@mark1russell7/site-pages/scroll-cue.css";
import rank, { rule } from "virtual:record-rank";
import { recordViews } from "./views-model.ts";

/**
 * This function draws each view, each win map, each front and the rank of a record in `host`, from the text of its file.
 * The strategy with rank 1 has the strong color first. A text that is no record gives no view, because the explorer shows its faults.
 */
export function mountViews(host: HTMLElement, text: string): void {
  const parsed = parseResponseRecord(JSON.parse(text));
  if (!parsed.ok) return;
  const views = recordViews(parsed.record, rank, rule);
  if (views === undefined) return;
  host.innerHTML = views.frame;
  const part = (id: string): HTMLElement => host.querySelector<HTMLElement>(`#${id}`)!;
  const select = host.querySelector<HTMLSelectElement>("#views-pick")!;
  const wins = [...host.querySelectorAll<HTMLElement>(".winmaps")];
  const draw = (): void => {
    const picked = views.at(select.value);
    part("views-all").innerHTML = picked.charts;
    for (const [i, box] of wins.entries()) box.innerHTML = picked.wins[i]!;
    part("views-rank").innerHTML = picked.rank;
  };
  select.addEventListener("change", draw);
  draw();
}
