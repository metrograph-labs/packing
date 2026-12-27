import { settle, viewOf } from "@mark1russell7/site-pages/explorer";
import { expect, it } from "vitest";
import { explorerHtml, explorerPicture, PICTURE_WIDTHS } from "../scripts/explorer-picture.ts";
import { coverageRecord } from "../scripts/explorer-record.ts";
import { EXPLORER_START, wantedState } from "./explorer-start.ts";
import { esc } from "./format.ts";

const record = coverageRecord();
const picture = explorerPicture(record);
const count = (text: string, part: string): number => text.split(part).length - 1;

it("paints the first view of the live explorer: its error, its points and its controls", () => {
  const view = viewOf(record, settle(record, EXPLORER_START));
  const panel = view.panels[0]!;
  expect(view.panels).toHaveLength(1);
  if (panel.kind !== "curve") throw new Error("The first view is a curve.");
  expect(picture).toContain(esc(view.errorText));
  expect(picture).toContain(esc(view.modelText));
  expect(panel.slice.points.length).toBeGreaterThan(5);
  expect(count(picture, 'class="rx-dot"')).toBe(2 * panel.slice.points.length);
  for (const m of record.measures) expect(picture).toContain(`<span>${esc(m.label)}</span>`);
  expect(count(picture, " checked")).toBeGreaterThan(0);
  // The page keeps a choice by the key of its control, so each painted control has its key
  const controls = picture.match(/<(select|input)[^>]*>/g)!;
  expect(controls.length).toBeGreaterThan(5);
  for (const control of controls) expect(control).toMatch(/ data-key="[^"]+"/);
});

it("has the chart one time for each width, and each chart is the chart of the explorer at that width", () => {
  expect(count(picture, '<svg class="rx-svg"')).toBe(2);
  for (const [name, width] of Object.entries(PICTURE_WIDTHS)) {
    const figure = picture.split(`<figure class="rx-panel first-${name}">`)[1]!.split("</figure>")[0]!;
    // The number of the mount is a part of the ids of a chart
    const plain = (html: string): string => html.replaceAll(/rx-(band|measure)-\d+/g, "rx-$1");
    expect(plain(explorerHtml(record, width))).toContain(plain(figure));
    expect(figure).toContain(`viewBox="0 0 ${width} 270"`);
  }
});

it("paints another picture for another record, so an old picture cannot stay", () => {
  const [first, ...rest] = record.points;
  const moved = { ...record, points: [{ ...first!, measures: { ...first!.measures, "pack.fill": 0.1 } }, ...rest] };
  expect(count(explorerPicture(moved), '<svg class="rx-svg"')).toBe(2);
  expect(explorerPicture(moved).replaceAll(/rx-(band|measure)-\d+/g, "")).not.toBe(picture.replaceAll(/rx-(band|measure)-\d+/g, ""));
});

it("leaves no document behind", () => {
  expect("document" in globalThis).toBe(false);
  expect("HTMLElement" in globalThis).toBe(false);
});

it("starts the live explorer with the choices on the painted controls", () => {
  expect(wantedState(record, new Map())).toEqual(EXPLORER_START);
  const strategy = record.dimensions.find((d) => d.id === "strategy")!;
  const level = "levels" in strategy ? strategy.levels[3] : undefined;
  const wanted = wantedState(record, new Map([["measure:0", "on"], ["measure:2", "on"], ["y", "class"], ["series", ""], ["hold:strategy", "3"], ["hold:containerSize:1", "on"]]));
  expect(wanted).toEqual({ x: "count", measure: "pack.overflow.excessArea", y: "class", series: null, hold: { strategy: level, containerSize: "freeHeight" } });
  expect(settle(record, wanted)).toMatchObject({ measure: "pack.overflow.excessArea", x: "count", y: "class", hold: { strategy: level, containerSize: "freeHeight" } });
  expect(wantedState(record, new Map([["measure:9", "on"], ["hold:gone", "1"], ["hold:strategy", "99"], ["other", "1"]]))).toEqual(EXPLORER_START);
});
