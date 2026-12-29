// The live explorer and each view of the record. `explorer.ts` loads this file and the record at the first action of a person,
// because the record has 139 KB of gzip and the build painted the first view.

import { mountExplorer } from "@mark1russell7/site-pages/explorer";
import type { ResponseRecord } from "@mark1russell7/rigor-statistics";
import recordUrl from "../data/response-coverage.json?url";
import { wantedState } from "./explorer-start.ts";
import { mountViews } from "./views.ts";

/** This function waits until no list of the painted controls is open. A new element in the place of an open list closes it. */
async function listClosed(host: HTMLElement): Promise<void> {
  const list = document.activeElement;
  if (!(list instanceof HTMLSelectElement) || !host.contains(list)) return;
  await new Promise<void>((done) => {
    for (const name of ["change", "blur"]) list.addEventListener(name, () => done(), { once: true });
  });
}

/**
 * This function loads the record and mounts each view of it in `views`. Then it puts the live explorer in the place of the painted one in `host`.
 * The live explorer starts with the choices on the painted controls. The same parts are open, and the same control keeps the focus.
 */
export async function mountLive(host: HTMLElement, views: HTMLElement, choices: ReadonlyMap<string, string>): Promise<void> {
  const response = await fetch(recordUrl);
  if (!response.ok) throw new Error(`The record did not load: ${response.status}.`);
  const text = await response.text();
  mountViews(views, text);
  await listClosed(host);
  const focused = document.activeElement;
  const key = focused instanceof HTMLElement && host.contains(focused) ? focused.dataset["key"] : undefined;
  const open = [...host.querySelectorAll("details")].map((part) => part.open);
  mountExplorer(host, text, { initial: wantedState(JSON.parse(text) as ResponseRecord, choices) });
  for (const [i, part] of [...host.querySelectorAll("details")].entries()) part.open = open[i] ?? false;
  if (key !== undefined) [...host.querySelectorAll<HTMLElement>("[data-key]")].find((el) => el.dataset["key"] === key)?.focus();
}
