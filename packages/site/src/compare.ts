// The compare page: one input, packed with each entry of `ENTRIES` of the benchmark, side by side. A circle input also
// packs with the strategies for circles. The entries pack one at a time, so the page stays responsive. The hash of the URL
// keeps the input, the sort, the objective and the axes of the front.

import type { BenchEntry } from "@mark1russell7/packing/bench/entries";
import { mountChrome } from "./chrome.ts";
import {
  bestIds,
  FILL_PARTNER,
  keepsPartner,
  PARTNER_BASELINE,
  partnerReference,
  boardInput,
  COMPARE_ENTRIES,
  COMPARE_MEASURES,
  COMPARE_START,
  fromSaved,
  drawingSvg,
  frontPoints,
  frontSvg,
  entriesFor,
  measureAxis,
  presetInput,
  failedLoad,
  runEntry,
  sortResults,
  spacingOf,
  valueText,
  type CompareInput,
  type EntryResult,
  type SortKey,
} from "./compare-model.ts";
import type { MeasureId } from "@mark1russell7/packing";
import { DEFAULT_SPACING, isObjectiveId, objectiveOf, OBJECTIVE_IDS, rankResults, type ObjectiveId } from "./objective-model.ts";
import {
  controlsHtml,
  controlValue,
  dimensionControls,
  dimensionText,
  familyKey,
  familyOf,
  familyOptionsHtml,
  readDimensions,
  sliderValue,
  withDimension,
  writeDimensions,
  type DimensionValues,
} from "./corpus-input.ts";
import { CORPUS_LABELS } from "./labels.ts";
import { esc, msText } from "./format.ts";
import { onFirstAction } from "./first-action.ts";
import { PRESETS, presetOf } from "./model.ts";
import { createPackerLoads } from "./pack-engine.ts";
import { SAVED_RESULTS } from "./saved-results.ts";
import { verdictHash, verdictSnapshot } from "./verdicts.ts";
import verdictCorpora from "virtual:verdict-corpora";
import "./style.css";
import "./chrome.css";
import "./pages.css";

const $ = <T extends HTMLElement>(id: string): T => {
  const el = document.getElementById(id);
  if (!el) throw new Error(`The page has no element "${id}".`);
  return el as T;
};

mountChrome($("links"), "compare");

const resultsBase = `${import.meta.env.BASE_URL}results/`;

type Source = "board" | "demo";

interface State {
  source: Source;
  generator: string;
  params: DimensionValues;
  seed: number;
  preset: string;
  count: number;
  width: number;
  packSeed: number;
  sort: PageSort;
  objective: ObjectiveId;
  spacing: number;
  frontX: MeasureId;
  frontY: MeasureId;
}

/** A sort of the page: a key of `sortResults`, or the rank by the objective (roadmap item k216). */
type PageSort = SortKey | "objective";

const FRONT_X: MeasureId = "pack.balance.sideRange";
const FRONT_Y: MeasureId = "pack.fill";
const isFrontMeasure = (k: string | null): k is MeasureId => COMPARE_MEASURES.some((m) => m.id === k);

const clamp = (v: number, min: number, max: number): number => Math.min(max, Math.max(min, v));

const state: State = {
  source: "board",
  generator: COMPARE_START.family,
  params: COMPARE_START.params,
  seed: COMPARE_START.seed,
  preset: "cards",
  count: 24,
  width: 640,
  packSeed: COMPARE_START.packSeed,
  sort: "pack.fill",
  objective: "densest",
  spacing: DEFAULT_SPACING,
  frontX: FRONT_X,
  frontY: FRONT_Y,
};

/** This function gives the text of the fields of the state that make the input and its runs. */
const inputText = (): string => JSON.stringify([state.source, state.generator, state.params, state.seed, state.packSeed]);
/** The text of the start of the page. `SAVED_RESULTS` are the results of this state. */
const START_TEXT = inputText();

const SORT_KEYS: { key: PageSort; label: string }[] = [
  ...COMPARE_MEASURES.map((m) => ({ key: m.id as PageSort, label: m.label })),
  { key: "objective", label: "Objective rank" },
  { key: "ms", label: "Time" },
  { key: "entry", label: "Entry order" },
];
const isSortKey = (k: string | null): k is PageSort => SORT_KEYS.some((s) => s.key === k);

// ---- The hash ----

function readHash(): void {
  const p = new URLSearchParams(location.hash.slice(1));
  const int = (key: string, fallback: number, min: number, max: number): number => {
    const v = Number.parseInt(p.get(key) ?? "", 10);
    return Number.isFinite(v) ? clamp(v, min, max) : fallback;
  };
  state.source = p.get("src") === "demo" ? "demo" : "board";
  state.generator = familyKey(familyOf(p.get("g") ?? state.generator));
  state.params = readDimensions(state.generator, (k) => p.get(k));
  state.seed = int("s", 1, 0, 999999);
  state.preset = presetOf(p.get("p") ?? "cards").id;
  state.count = int("n", 24, 1, 200);
  state.width = int("w", 640, 160, 1200);
  state.packSeed = int("ps", 0, 0, 999999);
  const sort = p.get("sort");
  state.sort = isSortKey(sort) ? sort : "pack.fill";
  const objective = p.get("obj");
  state.objective = isObjectiveId(objective) ? objective : "densest";
  state.spacing = int("t", DEFAULT_SPACING, 0, 64);
  const fx = p.get("fx");
  const fy = p.get("fy");
  state.frontX = isFrontMeasure(fx) ? fx : FRONT_X;
  state.frontY = isFrontMeasure(fy) ? fy : FRONT_Y;
}

function writeHash(): void {
  const p = new URLSearchParams({ src: state.source });
  if (state.source === "board") {
    p.set("g", state.generator);
    writeDimensions(p, state.params);
    p.set("s", String(state.seed));
  } else {
    p.set("p", state.preset);
    p.set("n", String(state.count));
    p.set("w", String(state.width));
    p.set("s", String(state.seed));
  }
  if (state.packSeed !== 0) p.set("ps", String(state.packSeed));
  p.set("sort", state.sort);
  if (state.objective !== "densest") p.set("obj", state.objective);
  if (state.objective === "spacing") p.set("t", String(state.spacing));
  if (state.frontX !== FRONT_X) p.set("fx", state.frontX);
  if (state.frontY !== FRONT_Y) p.set("fy", state.frontY);
  history.replaceState(null, "", `#${p.toString()}`);
}

// ---- The input controls ----

const paramsEl = $("params");

function drawParams(): void {
  for (const b of $("source").querySelectorAll<HTMLElement>("[data-source]")) b.setAttribute("aria-checked", String(b.dataset["source"] === state.source));
  if (state.source === "board") {
    const dims = controlsHtml(dimensionControls(state.generator, state.params), "cmp");
    paramsEl.innerHTML = `<label class="opt">Family<select id="generator">${familyOptionsHtml(state.generator)}</select></label><label class="opt">Seed<input type="number" id="seed" min="0" max="999999" step="1" value="${state.seed}" /></label>${dims}`;
    $<HTMLSelectElement>("generator").value = state.generator;
  } else {
    const presets = PRESETS.map((x) => `<option value="${esc(x.id)}"${x.id === state.preset ? " selected" : ""}>${esc(x.label)}</option>`).join("");
    paramsEl.innerHTML = `<label class="opt">Preset<select id="preset">${presets}</select></label>
      <label class="opt">Items<input type="number" id="count" min="1" max="200" step="1" value="${state.count}" /></label>
      <label class="opt">Width<input type="number" id="width" min="160" max="1200" step="10" value="${state.width}" /></label>
      <label class="opt">Seed<input type="number" id="seed" min="0" max="999999" step="1" value="${state.seed}" /></label>`;
  }
}

$("source").addEventListener("click", (e) => {
  const b = (e.target as Element).closest<HTMLElement>("[data-source]");
  const s = b?.dataset["source"];
  if (s !== "board" && s !== "demo") return;
  state.source = s;
  drawParams();
  start();
});

paramsEl.addEventListener("change", (e) => {
  const el = e.target as HTMLInputElement | HTMLSelectElement;
  const int = (min: number, max: number, fallback: number): number => {
    const v = Number.parseInt(el.value, 10);
    return Number.isFinite(v) ? clamp(v, min, max) : fallback;
  };
  if (el.id === "generator") {
    state.generator = el.value;
    state.params = {};
    drawParams();
  } else if (el.id === "seed") state.seed = int(0, 999999, state.seed);
  else if (el.id === "preset") state.preset = el.value;
  else if (el.id === "count") state.count = int(1, 200, state.count);
  else if (el.id === "width") state.width = int(160, 1200, state.width);
  else if (el.dataset["dim"] !== undefined) {
    const v = controlValue(state.generator, el);
    if (v !== undefined) state.params = withDimension(state.generator, state.params, v.name, v.value);
    // A dimension can turn another dimension on or off, so the controls draw again.
    drawParams();
  }
  start();
});

// A slider shows its value while it moves. The page packs again when the slider stops.
paramsEl.addEventListener("input", (e) => {
  const el = e.target as HTMLInputElement;
  const name = el.dataset["dim"];
  if (el.type !== "range" || name === undefined) return;
  const d = familyOf(state.generator).dimensions.find((x) => x.name === name);
  const out = paramsEl.querySelector<HTMLOutputElement>(`output[data-out="${CSS.escape(name)}"]`);
  if (d !== undefined && out !== null) out.textContent = dimensionText(sliderValue(d, Number(el.value)));
});

const packSeedEl = $<HTMLInputElement>("pack-seed");
packSeedEl.addEventListener("change", () => {
  const v = Number.parseInt(packSeedEl.value, 10);
  state.packSeed = Number.isFinite(v) ? clamp(v, 0, 999999) : 0;
  start();
});

const sortEl = $<HTMLSelectElement>("sort");
sortEl.innerHTML = SORT_KEYS.map((s) => `<option value="${esc(s.key)}">${esc(s.label)}</option>`).join("");
sortEl.addEventListener("change", () => {
  if (isSortKey(sortEl.value)) state.sort = sortEl.value;
  writeHash();
  drawCards();
});

const objectiveEl = $<HTMLSelectElement>("objective");
objectiveEl.innerHTML = OBJECTIVE_IDS.map((id) => `<option value="${esc(id)}">${esc(objectiveOf(id).label.replace(/ \d+ px$/, ""))}</option>`).join("");
objectiveEl.addEventListener("change", () => {
  if (isObjectiveId(objectiveEl.value)) state.objective = objectiveEl.value;
  drawObjective();
  writeHash();
  drawCards();
});

const spacingEl = $<HTMLInputElement>("spacing");
spacingEl.addEventListener("input", () => {
  const v = Number.parseInt(spacingEl.value, 10);
  state.spacing = Number.isFinite(v) ? clamp(v, 0, 64) : DEFAULT_SPACING;
  drawObjective();
  writeHash();
  drawCards();
});

/** This function sets the controls of the objective from the state. The spacing slider shows only for the objective `spacing`. */
function drawObjective(): void {
  objectiveEl.value = state.objective;
  spacingEl.value = String(state.spacing);
  $("spacing-out").textContent = `${state.spacing} px`;
  $("spacing-opt").hidden = state.objective !== "spacing";
  $("objective-note").textContent = objectiveOf(state.objective, state.spacing).note;
}

const frontOptions = COMPARE_MEASURES.map((m) => `<option value="${esc(m.id)}">${esc(m.label)}</option>`).join("");
const frontXEl = $<HTMLSelectElement>("front-x");
const frontYEl = $<HTMLSelectElement>("front-y");
frontXEl.innerHTML = frontOptions;
frontYEl.innerHTML = frontOptions;
for (const [el, key] of [[frontXEl, "frontX"], [frontYEl, "frontY"]] as const) {
  el.addEventListener("change", () => {
    if (isFrontMeasure(el.value)) state[key] = el.value;
    writeHash();
    drawFront();
  });
}

$("measure-notes").innerHTML = [
  ...COMPARE_MEASURES.map((m) => `<li><b>${esc(m.label)}</b> <code>${esc(m.id)}</code>: ${esc(m.note)}</li>`),
  `<li><b>Spacing</b>: the mean gap of each box to its nearest box, in px. The objective <i>Spacing</i> ranks by the distance to its target.</li>`,
  `<li><b>Time</b>: the time of one call of the packer in this browser. Less is better. A saved run has no time.</li>`,
].join("");

// ---- The runs ----

let input: CompareInput | undefined;
let inputError: string | undefined;
let results: EntryResult[] = [];
/** The count of the entries that packed in this browser. The other results are saved, or they are not there yet. */
let live = 0;
/** The value `true` when the page starts from the saved results. */
let saved = false;
/** The loads of the packers. Each entry loads its packer when its run starts. */
const packers = createPackerLoads();
/** This function stops the wait for the first action. */
let stopWait: (() => void) | undefined;
/** The entries of the input: `COMPARE_ENTRIES`, and the shape entries that support it. */
let entries: readonly BenchEntry[] = COMPARE_ENTRIES;
let token = 0;

/** This function makes the input of the state. A bad parameter gives the text of the error. */
function makeInput(): void {
  try {
    input = state.source === "board" ? boardInput(state.generator, state.params, state.seed) : presetInput(state.preset, state.count, state.width, state.seed);
    inputError = undefined;
  } catch (e) {
    input = undefined;
    inputError = e instanceof Error ? e.message : String(e);
  }
}

/**
 * This function packs the input with each entry, one entry for each frame of the page. A new start stops an old one.
 *
 * The start of the page paints the saved results, and its runs begin at the first action of a person. The runs of all entries need each
 * packer, so the page does not load them before that. Each live result replaces the saved result of its entry, with the same picture.
 */
function start(): void {
  writeHash();
  packSeedEl.value = String(state.packSeed);
  sortEl.value = state.sort;
  drawObjective();
  makeInput();
  drawInputNote();
  entries = input === undefined ? COMPARE_ENTRIES : entriesFor(input.input);
  stopWait?.();
  live = 0;
  saved = input !== undefined && inputText() === START_TEXT;
  results = saved ? fromSaved(SAVED_RESULTS, entries) : [];
  const mine = ++token;
  drawCards();
  if (input === undefined) return;
  const current = input;
  const step = async (): Promise<void> => {
    const entry = entries[live];
    if (mine !== token || entry === undefined) return;
    let result: EntryResult;
    try {
      const { pack } = await packers.load({ strategy: entry.strategy });
      if (mine !== token) return;
      result = runEntry(pack, entry, current.input, state.packSeed);
    } catch (e) {
      if (mine !== token) return;
      result = failedLoad(entry, e);
    }
    results[live] = result;
    live += 1;
    drawCards();
    if (live < entries.length) setTimeout(() => void step(), 0);
  };
  if (saved) stopWait = onFirstAction(() => void step());
  else setTimeout(() => void step(), 0);
}

function drawInputNote(): void {
  const note = $("input-note");
  if (input === undefined) {
    note.innerHTML = `This input is not valid: ${esc(inputError ?? "")}`;
    return;
  }
  const c = input.input.container;
  const size = c.fixed === "none" ? "a free size" : c.fixed === "size" ? `a fixed size ${c.w} × ${c.h}` : c.fixed === "width" ? `a fixed width ${c.w}` : `a fixed height ${c.h}`;
  const shape = c.shape === undefined ? "" : `, the shape ${c.shape.kind}`;
  const obstacles = input.input.obstacles?.length ?? 0;
  const gap = input.input.gap === undefined ? "" : `, a gap of ${input.input.gap}`;
  note.innerHTML = `<code>${esc(input.id)}</code>, the family <code>${esc(input.family)}</code>: ${input.input.items.length} boxes, ${size}${shape}, ${obstacles} ${obstacles === 1 ? "obstacle" : "obstacles"}${gap}.`;
}

/** This function gives the link to the verdict of an entry on the results page, or a note when no snapshot has one. */
function verdictLink(id: string): string {
  const prefer = input?.input.container.fixed === "none" ? ["pack-free-v1"] : ["pack-screen-v1"];
  const snap = verdictSnapshot(verdictCorpora, id, prefer);
  if (snap === undefined) {
    const baseline = verdictCorpora.some((s) => s.baseline === id);
    return `<span class="hint">${baseline ? "The baseline of the results page" : "No verdict on the results page"}</span>`;
  }
  const corpus = CORPUS_LABELS[snap.corpus]?.label ?? snap.corpus;
  return `<a href="${resultsBase}${verdictHash(snap.corpus, id)}">The verdict on ${esc(corpus)}</a>`;
}

function drawCards(): void {
  const done = results.length;
  const total = entries.length;
  $("progress").textContent =
    input === undefined ? "" : saved && live === 0 ? `${total} strategies from a saved run. This browser packs them again when you use the page.` : live < total ? `Packing ${live + 1} of ${total} strategies.` : `${total} strategies packed.`;
  $("cards").dataset["runs"] = live === total ? "live" : live === 0 && saved ? "saved" : "packing";
  const unsupported = results.filter((r) => r.unsupported).length;
  const failed = results.filter((r) => r.error !== undefined && !r.unsupported).length;
  const reference = input === undefined ? undefined : partnerReference(input.input, results);
  const keeps = (r: EntryResult): boolean => keepsPartner(r, reference);
  const fillBest = bestIds(results, "pack.fill", keeps);
  const best = results.find((r) => fillBest.has(r.entry.id));
  const fillM = COMPARE_MEASURES.find((m) => m.id === "pack.fill")!;
  const rightM = COMPARE_MEASURES.find((m) => m.id === FILL_PARTNER)!;
  const bestRight = best?.measures?.[FILL_PARTNER];
  const fillName =
    reference === undefined
      ? "best fill, with no partner (the width is free)"
      : `best fill, right strip kept${bestRight === undefined ? "" : ` (${valueText(rightM, bestRight)} empty, <code>${PARTNER_BASELINE}</code> ${valueText(rightM, reference)})`}`;
  const { label, objective } = objectiveOf(state.objective, state.spacing);
  const ranked = rankResults(results, objective, reference);
  const ranks = new Map(ranked.flatMap((x) => (x.rank === undefined ? [] : [[x.result.entry.id, x.rank] as const])));
  const top = ranked[0]?.rank === undefined ? undefined : ranked[0].result.entry.id;
  $("summary").innerHTML = `
    <div class="tile"><b>${live} of ${total}</b><span>strategies packed in this browser</span></div>
    <div class="tile better"><b class="tid">${top === undefined ? "–" : esc(top)}</b><span>first by the objective ${esc(label.toLowerCase())}</span></div>
    <div class="tile unmeasured"><b>${unsupported}</b><span>not supported for this input</span></div>
    ${failed > 0 ? `<div class="tile worse"><b>${failed}</b><span>stop with an error</span></div>` : ""}
    <div class="tile better"><b>${best?.measures?.["pack.fill"] === undefined ? "–" : valueText(fillM, best.measures["pack.fill"])}</b><span>${fillName}${fillBest.size > 0 ? `: ${[...fillBest].map((x) => `<code>${esc(x)}</code>`).join(", ")}` : ""}</span></div>`;

  const bests = new Map<string, Set<string>>([...COMPARE_MEASURES.map((m) => [m.id, m.id === "pack.fill" ? fillBest : bestIds(results, m.id)] as const), ["ms", bestIds(results, "ms")]]);
  const pending = entries.slice(done).map((e) => `<li class="ccard pending"><header><code>${esc(e.id)}</code></header><p class="hint">Waiting to pack.</p></li>`);
  const order = state.sort === "objective" ? ranked.map((x) => x.result) : sortResults(results, state.sort, reference);
  const cards = order.map((r) => card(r, bests, !keeps(r), ranks.get(r.entry.id)));
  $("cards").innerHTML = [...cards, ...pending].join("");
  drawFront();
}

/**
 * This function draws the front of two measures, when two or more strategies have both values. The default is the front
 * of compact against spread of roadmap item k123: the side skew across, the fill up. Roadmap item k216 adds the choice of the axes.
 */
function drawFront(): void {
  frontXEl.value = state.frontX;
  frontYEl.value = state.frontY;
  const x = measureAxis(state.frontX);
  const y = measureAxis(state.frontY);
  const points = frontPoints(results, x, y);
  const el = $("front");
  el.hidden = points.length < 2;
  if (el.hidden) return;
  const on = points.filter((p) => p.front).toSorted((a, b) => (y.direction === "higher" ? b.y - a.y : a.y - b.y));
  $("front-chart").innerHTML = frontSvg(points.map((p) => ({ ...p, id: esc(p.id) })), x, y);
  const name = state.frontX === FRONT_X && state.frontY === FRONT_Y ? "Compact or spread." : `${esc(y.label)} against ${esc(x.label.toLowerCase())}.`;
  $("front-note").innerHTML = `<b>${name}</b> A strategy on the line has no other strategy that is better on one axis and not worse on the other. The chart names a dot only where the name has room. On the line: ${on.map((p) => `<code>${esc(p.id)}</code>`).join(", ")}.`;
}

function card(r: EntryResult, bests: Map<string, Set<string>>, givesUp: boolean, rank: number | undefined): string {
  const id = r.entry.id;
  const head = `<header><code class="cname">${esc(id)}</code><small>${esc(r.entry.strategy)}</small></header>`;
  if (r.output === undefined) {
    const text = r.unsupported ? "Not supported for this input." : "The strategy stops with an error.";
    return `<li class="ccard ${r.unsupported ? "unsupported" : "failed"}">${head}<p class="cstate">${text}</p><p class="hint">${esc(r.error ?? "")}</p>${verdictLink(id)}</li>`;
  }
  const wins = [...bests].filter(([, set]) => set.has(id)).map(([key]) => (key === "ms" ? "Time" : (COMPARE_MEASURES.find((m) => m.id === key)?.label ?? key)));
  const badges = [
    ...(rank === undefined ? [] : [`<span class="crank" title="The rank by the objective">Rank ${rank}</span>`]),
    ...wins.map((w) => `<span class="cbest">Best ${esc(w.toLowerCase())}</span>`),
    ...(givesUp ? [`<small class="gives">gives up right strip</small>`] : []),
  ].join("");
  const fillM = COMPARE_MEASURES.find((m) => m.id === "pack.fill")!;
  const fill = r.measures?.["pack.fill"];
  const rows = COMPARE_MEASURES.map((m) => {
    const v = r.measures?.[m.id];
    const isBest = bests.get(m.id)?.has(id) === true;
    return `<div class="${isBest ? "best" : ""}"><dt title="${esc(m.note)}">${esc(m.label)}</dt><dd>${v === undefined || !Number.isFinite(v) ? "–" : valueText(m, v)}${isBest ? ` <span aria-label="best">★</span>` : ""}</dd></div>`;
  }).join("");
  const gap = spacingOf(r);
  const spacing = `<div><dt title="The mean gap of each box to its nearest box">Spacing</dt><dd>${gap === undefined ? "–" : `${gap.toFixed(1)} px`}</dd></div>`;
  const label = `The layout of ${id}`;
  return `<li class="ccard">${head}
    <div class="cdraw">${input === undefined ? "" : drawingSvg(input.input, r.output, esc(label))}</div>
    <p class="cfill"><b>${fill === undefined ? "–" : valueText(fillM, fill)}</b> fill <span class="${bests.get("ms")?.has(id) ? "best" : ""}">${r.ms === undefined ? "–" : msText(r.ms)}</span></p>
    ${badges === "" ? "" : `<p class="cbadges">${badges}</p>`}
    <dl class="cmeasures">${rows}${spacing}</dl>
    ${verdictLink(id)}
  </li>`;
}

readHash();
drawParams();
start();
addEventListener("hashchange", () => {
  readHash();
  drawParams();
  start();
});
