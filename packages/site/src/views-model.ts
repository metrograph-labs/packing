// Each view of a response record: each measure against each dimension, for all strategies (roadmap item k216).
// The record gives the lists, so a new measure or a new dimension gets its views with no change here. The module imports no packer, and the build makes the rank (`src/record-rank.ts`).

import { mean, type ResponseDimension, type ResponseInputValue, type ResponseMeasure, type ResponsePoint, type ResponseRecord } from "@mark1russell7/rigor-statistics";
import { esc } from "./format.ts";
import { frontChart, pointsOfFront, type FrontAxis, type FrontPoint } from "./front.ts";

/** The dimension whose levels are the lines of each view. */
export const SERIES = "strategy";

/** The number of bins of a continuous dimension. */
export const BINS = 8;

/** The part of a record that the views read. */
export type ViewData = Pick<ResponseRecord, "dimensions" | "measures" | "points" | "models">;

/** The levels of a dimension: a name for each level, and the position of a value, or -1 for a value of no level. */
export interface Levels {
  readonly names: readonly string[];
  /** The value `true` when the levels have an order, so a line between two levels has a meaning. */
  readonly ordered: boolean;
  readonly at: (value: ResponseInputValue | undefined) => number;
}

/** This function gives the levels of a dimension. A continuous dimension gets `BINS` bins of one width, on the log scale with `log`. */
export function levelsOf(d: ResponseDimension): Levels {
  if (d.kind !== "continuous") {
    const place = new Map<unknown, number>(d.levels.map((l, i) => [l, i]));
    return { names: d.levels.map(String), ordered: d.kind === "ordinal", at: (v) => place.get(v) ?? -1 };
  }
  const on = (v: number): number => (d.log === true ? Math.log10(v) : v);
  const [lo, hi] = [on(d.range[0]), on(d.range[1])];
  const middle = (i: number): number => lo + ((i + 0.5) * (hi - lo)) / BINS;
  return {
    names: Array.from({ length: BINS }, (_, i) => String(Number((d.log === true ? 10 ** middle(i) : middle(i)).toPrecision(3)))),
    ordered: true,
    at: (v) => (typeof v !== "number" || v < d.range[0] || v > d.range[1] ? -1 : Math.min(BINS - 1, Math.floor(((on(v) - lo) / (hi - lo)) * BINS))),
  };
}

/** This function gives the text of a value of a measure. */
export function unitValue(m: Pick<ResponseMeasure, "unit">, v: number): string {
  if (m.unit === "share") return `${(v * 100).toFixed(1)}%`;
  const text = Math.abs(v) >= 1000 ? Math.round(v).toLocaleString("en-US") : String(Number(v.toPrecision(3)));
  return m.unit === "" ? text : `${text} ${m.unit}`;
}

/** The mean of a set of values of one measure. A measure with a log scale in its model gets the geometric mean. */
interface Averager {
  readonly log: boolean;
  readonly of: (values: readonly number[]) => number | null;
}

function averager(data: ViewData, measure: string): Averager {
  const model = data.models.find((m) => m.measure === measure);
  if (model?.scale !== "log") return { log: false, of: (v) => (v.length === 0 ? null : mean(v)) };
  const positive = data.points.flatMap((p) => {
    const v = p.measures[measure];
    return typeof v === "number" && v > 0 ? [v] : [];
  });
  // The fold keeps the stack small: a record has thousands of points.
  const floor = model.floor ?? positive.reduce((a, b) => Math.min(a, b), Number.POSITIVE_INFINITY);
  return { log: true, of: (v) => (v.length === 0 ? null : 10 ** mean(v.map((x) => Math.log10(Math.max(x, floor))))) };
}

const dimensionOf = (data: ViewData, id: string): ResponseDimension => {
  const d = data.dimensions.find((x) => x.id === id);
  if (d === undefined) throw new RangeError(`The record has no dimension ${id}.`);
  return d;
};
const measureOf = (data: ViewData, id: string): ResponseMeasure => {
  const m = data.measures.find((x) => x.id === id);
  if (m === undefined) throw new RangeError(`The record has no measure ${id}.`);
  return m;
};

/** This function tells if a mean ties with the best mean. The margin is only for the rounding of a sum. */
const near = (v: number, best: number): boolean => Math.abs(v - best) <= 1e-9 * Math.max(1, Math.abs(best));

/** This function gives the best of the values, or `undefined` for a measure with no better direction or with no value. */
function bestOf(m: ResponseMeasure, values: readonly (number | null)[]): number | undefined {
  const known = values.filter((v): v is number => v !== null);
  if (m.direction === "none" || known.length === 0) return undefined;
  return m.direction === "higher" ? Math.max(...known) : Math.min(...known);
}

/** One line of a view: a strategy and its mean at each level. The value `null` means no measured point. */
export interface ViewLine {
  readonly id: string;
  readonly means: readonly (number | null)[];
}

/** One view: a measure against a dimension. */
export interface View {
  readonly measure: ResponseMeasure;
  readonly dimension: ResponseDimension;
  readonly levels: readonly string[];
  readonly ordered: boolean;
  /** The value `true` when the axis and the mean use the logarithm. */
  readonly log: boolean;
  /** The lines. A view against the strategy has one line, with one mean for each strategy. */
  readonly lines: readonly ViewLine[];
}

/** This function gives each view of a record: each measure against each dimension. The strategy is a dimension too. */
export function everyView(data: ViewData): View[] {
  const series = levelsOf(dimensionOf(data, SERIES));
  return data.measures.flatMap((measure) => {
    const average = averager(data, measure.id);
    return data.dimensions.map((dimension): View => {
      const levels = levelsOf(dimension);
      const own = dimension.id === SERIES;
      const names = own ? ["each strategy"] : series.names;
      const cells = names.map(() => levels.names.map((): number[] => []));
      for (const p of data.points) {
        const v = p.measures[measure.id];
        const line = own ? 0 : series.at(p.values[SERIES]);
        const at = levels.at(p.values[dimension.id]);
        if (typeof v === "number" && line >= 0 && at >= 0) cells[line]![at]!.push(v);
      }
      return { measure, dimension, levels: levels.names, ordered: levels.ordered, log: average.log, lines: names.map((id, i) => ({ id, means: cells[i]!.map(average.of) })) };
    });
  });
}

/** This function gives the strategies with the best mean at a level of a view. More than one id means a tie. */
export function bestAt(view: View, level: number): string[] {
  const best = bestOf(view.measure, view.lines.map((l) => l.means[level]!));
  return best === undefined ? [] : view.lines.filter((l) => l.means[level] !== null && near(l.means[level]!, best)).map((l) => l.id);
}

/** One cell of a win map. */
export interface WinCell {
  readonly row: string;
  readonly column: string;
  /** The number of specs with a value of the measure. */
  readonly specs: number;
  /** The strategies with the best mean, from the strategies with a value on each spec. More than one id means a tie. */
  readonly best: readonly string[];
  /** The best mean, or `null` with no value. */
  readonly value: number | null;
  /**
   * The value `true` when the win holds on each spec. One strategy has the best mean, and no other strategy beats it on
   * a spec. It also beats each other strategy on one spec or more.
   */
  readonly clear: boolean;
}

/** A win map: the best strategy of a measure at each pair of levels of two dimensions. */
export interface WinMap {
  readonly measure: ResponseMeasure;
  readonly rows: ResponseDimension;
  readonly columns: ResponseDimension;
  readonly rowNames: readonly string[];
  readonly columnNames: readonly string[];
  /** The cells, row by row. */
  readonly cells: readonly WinCell[];
}

/** This function gives the key of the spec of a point: its group, or its id with no group. */
const specOf = (p: ResponsePoint): string => p.group ?? p.id;

/** This function gives the win map of a measure over two dimensions. */
export function winMap(data: ViewData, measureId: string, rowId: string, columnId: string): WinMap {
  const measure = measureOf(data, measureId);
  const [rows, columns] = [dimensionOf(data, rowId), dimensionOf(data, columnId)];
  const [series, rl, cl] = [levelsOf(dimensionOf(data, SERIES)), levelsOf(rows), levelsOf(columns)];
  const average = averager(data, measureId);
  // Each cell holds the values of each strategy at each spec.
  const cells = Array.from({ length: rl.names.length * cl.names.length }, () => new Map<number, Map<string, number[]>>());
  for (const p of data.points) {
    const v = p.measures[measureId];
    const [s, r, c] = [series.at(p.values[SERIES]), rl.at(p.values[rowId]), cl.at(p.values[columnId])];
    if (typeof v !== "number" || s < 0 || r < 0 || c < 0) continue;
    const cell = cells[r * cl.names.length + c]!;
    const specs = cell.get(s) ?? new Map<string, number[]>();
    cell.set(s, specs);
    const list = specs.get(specOf(p)) ?? [];
    specs.set(specOf(p), list);
    list.push(v);
  }
  return {
    measure,
    rows,
    columns,
    rowNames: rl.names,
    columnNames: cl.names,
    cells: cells.map((cell, i): WinCell => {
      const all = [...cell].map(([s, specs]) => ({ s, value: average.of([...specs.values()].flat()), specs: new Map([...specs].map(([id, v]) => [id, average.of(v)!])) }));
      const count = new Set(all.flatMap((x) => [...x.specs.keys()])).size;
      // A strategy that finished only some specs of the cell has a mean of other inputs, so it cannot win the cell.
      const whole = all.filter((x) => x.specs.size === count);
      const value = bestOf(measure, whole.map((x) => x.value)) ?? null;
      const winners = value === null ? [] : whole.filter((x) => near(x.value!, value));
      const sign = measure.direction === "higher" ? 1 : -1;
      const [only] = winners;
      const holds = (o: (typeof all)[number]): boolean => {
        const gaps = [...o.specs].flatMap(([id, v]) => (only!.specs.has(id) ? [sign * (only!.specs.get(id)! - v)] : []));
        return gaps.every((g) => g >= 0) && gaps.some((g) => g > 0);
      };
      return {
        row: rl.names[Math.floor(i / cl.names.length)]!,
        column: cl.names[i % cl.names.length]!,
        specs: count,
        best: winners.map((x) => series.names[x.s]!),
        value,
        clear: winners.length === 1 && all.length > 1 && all.every((o) => o === only || holds(o)),
      };
    }),
  };
}

/** This function gives each win map of a record: each measure with a direction, over each pair of the other dimensions. */
export function everyWinMap(data: ViewData): WinMap[] {
  const others = data.dimensions.filter((d) => d.id !== SERIES);
  const pairs = others.flatMap((a, i) => others.slice(i + 1).map((b) => (levelsOf(a).names.length >= levelsOf(b).names.length ? ([a.id, b.id] as const) : ([b.id, a.id] as const))));
  return data.measures.filter((m) => m.direction !== "none").flatMap((m) => pairs.map(([a, b]) => winMap(data, m.id, a, b)));
}

/** A strategy with its mean of each measure over the record. */
export interface StrategyMeans {
  readonly id: string;
  readonly means: ReadonlyMap<string, number>;
}

/** This function gives the mean of each measure for each strategy of a record. */
export function strategyMeans(data: ViewData): StrategyMeans[] {
  const views = everyView({ ...data, dimensions: [dimensionOf(data, SERIES)] });
  return (views[0]?.levels ?? []).map((id, i) => ({ id, means: new Map(views.flatMap((v) => (v.lines[0]!.means[i] === null ? [] : [[v.measure.id, v.lines[0]!.means[i]!] as const]))) }));
}

/** A front of a record: two measures and the point of each strategy. A log axis has the logarithm of its value. */
export interface RecordFront {
  readonly x: FrontAxis<StrategyMeans>;
  readonly y: FrontAxis<StrategyMeans>;
  readonly points: readonly FrontPoint[];
}

/** This function gives the front of each pair of measures with a direction, over the means of the strategies. */
export function everyFront(data: ViewData): RecordFront[] {
  const means = strategyMeans(data);
  const axes = data.measures.flatMap((m): FrontAxis<StrategyMeans>[] => {
    if (m.direction === "none") return [];
    const { log } = averager(data, m.id);
    const value = (s: StrategyMeans): number | undefined => {
      const v = s.means.get(m.id);
      return v === undefined ? undefined : log ? Math.log10(v) : v;
    };
    return [{ label: m.label, direction: m.direction, value, text: (v) => unitValue(m, log ? 10 ** v : v) }];
  });
  return axes.flatMap((y, i) => axes.slice(i + 1).map((x) => ({ x, y, points: pointsOfFront(means, x, y, (s) => s.id) })));
}

/** This function gives the means of the strategies of `ids`, in the order of `ids`. An id that the record does not have is an error. */
export function meansInOrder(data: ViewData, ids: readonly string[]): StrategyMeans[] {
  const means = new Map(strategyMeans(data).map((s) => [s.id, s]));
  return ids.map((id) => {
    const s = means.get(id);
    if (s === undefined) throw new RangeError(`The rank names the strategy "${id}", but the record does not have it.`);
    return s;
  });
}

/** The size of the drawing of one view. */
const SIZE = { w: 290, h: 150, l: 56, r: 8, t: 10, b: 24 } as const;

/**
 * This function gives the SVG of a view. A dimension with an order gets a line for each strategy. A dimension with no
 * order gets a mark for each strategy at each level. The strategy `pick` has the strong color.
 */
export function viewSvg(view: View, pick: string): string {
  const on = (v: number): number => (view.log ? Math.log10(v) : v);
  const values = view.lines.flatMap((l) => l.means.filter((v): v is number => v !== null));
  const label = `${view.measure.label} against ${view.dimension.label}`;
  if (values.length === 0) return `<p class="hint">${esc(label)}: no measured point.</p>`;
  const [low, high] = [Math.min(...values), Math.max(...values)];
  const [y0, y1] = on(high) > on(low) ? [on(low), on(high)] : [on(low) - 0.5, on(high) + 0.5];
  const own = view.dimension.id === SERIES;
  const step = (SIZE.w - SIZE.l - SIZE.r) / view.levels.length;
  const x = (i: number): number => SIZE.l + step * (i + 0.5);
  const y = (v: number): number => SIZE.t + ((y1 - on(v)) / (y1 - y0)) * (SIZE.h - SIZE.t - SIZE.b);
  const half = Math.min(9, step * 0.38);
  const mark = (id: string, i: number, v: number): string => `<line x1="${(x(i) - half).toFixed(1)}" x2="${(x(i) + half).toFixed(1)}" y1="${y(v).toFixed(1)}" y2="${y(v).toFixed(1)}"><title>${esc(own ? view.levels[i]! : `${id}, ${view.levels[i]!}`)}: ${esc(unitValue(view.measure, v))}</title></line>`;
  const lines = view.lines.filter((l) => l.means.some((v) => v !== null)).toSorted((a, b) => Number(a.id === pick) - Number(b.id === pick)).map((line) => {
    if (own) return line.means.map((v, i) => (v === null ? "" : `<g class="vmark${view.levels[i] === pick ? " on" : ""}">${mark(line.id, i, v)}</g>`)).join("");
    const cls = line.id === pick ? " on" : "";
    if (!view.ordered) return `<g class="vmark${cls}">${line.means.map((v, i) => (v === null ? "" : mark(line.id, i, v))).join("")}</g>`;
    let pen = "M";
    const d = line.means.map((v, i) => {
      if (v === null) {
        pen = "M";
        return "";
      }
      const part = `${pen}${x(i).toFixed(1)} ${y(v).toFixed(1)}`;
      pen = "L";
      return part;
    });
    return `<path class="vline${cls}" d="${d.join("")}"><title>${esc(line.id)}: ${line.means.map((v) => (v === null ? "none" : esc(unitValue(view.measure, v)))).join(", ")}</title></path>`;
  });
  // The names of 30 strategies do not fit below the axis. The title of each mark has the name.
  const names = own ? `<text class="ftick" x="${(SIZE.l + SIZE.w - SIZE.r) / 2}" y="${SIZE.h - 8}" text-anchor="middle">${view.lines[0]!.means.filter((v) => v !== null).length} strategies</text>` : view.levels.map((l, i) => `<text class="ftick" x="${x(i).toFixed(1)}" y="${SIZE.h - 8}" text-anchor="middle">${esc(l)}</text>`).join("");
  const ends = `<text class="ftick" x="${SIZE.l - 4}" y="${SIZE.t + 4}" text-anchor="end">${esc(unitValue(view.measure, high))}</text><text class="ftick" x="${SIZE.l - 4}" y="${SIZE.h - SIZE.b}" text-anchor="end">${esc(unitValue(view.measure, low))}</text>`;
  const axis = `<line class="faxis" x1="${SIZE.l}" y1="${SIZE.h - SIZE.b}" x2="${SIZE.w - SIZE.r}" y2="${SIZE.h - SIZE.b}" />`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${SIZE.w} ${SIZE.h}" role="img" aria-label="${esc(label)}, for each strategy">${axis}${ends}${names}${lines.join("")}</svg>`;
}

/** This function gives the words of a view: its better side, and the levels at which the strategy `pick` has the best mean. */
export function viewNote(view: View, pick: string): string {
  const { direction } = view.measure;
  const better = direction === "none" ? "No side is better." : direction === "higher" ? "More is better." : "Less is better.";
  if (view.dimension.id === SERIES || direction === "none") return better;
  const read = view.levels.map((_, i) => bestAt(view, i)).filter((b) => b.length > 0);
  return `${better} ${pick} has the best mean at ${read.filter((b) => b.includes(pick)).length} of ${read.length} levels.`;
}

/** This function gives all the views as small charts: one row for each measure, one chart for each dimension. */
export function viewsHtml(views: readonly View[], pick: string): string {
  const measures = [...new Set(views.map((v) => v.measure))];
  return measures
    .map((m) => {
      const figures = views.filter((v) => v.measure === m).map((v) => `<figure class="view"><figcaption><b>${esc(v.dimension.label)}</b> ${esc(viewNote(v, pick))}</figcaption>${viewSvg(v, pick)}</figure>`);
      return `<section class="views-row"><h3>${esc(m.label)}</h3><div class="views-grid">${figures.join("")}</div></section>`;
    })
    .join("");
}

/** This function gives a win map as a table. A clear win has the strong color. The table marks each win of the strategy `pick`. */
export function winMapHtml(map: WinMap, pick: string): string {
  const cell = (c: WinCell): string => {
    if (c.best.length === 0) return "<td>none</td>";
    const text = c.best.length === 1 ? c.best[0]! : `${c.best.length} tie`;
    const title = `${c.best.join(", ")}: ${unitValue(map.measure, c.value!)} on ${c.specs} ${c.specs === 1 ? "spec" : "specs"}`;
    const cls = ["win", ...(c.clear ? ["clear"] : []), ...(c.best.includes(pick) ? ["on"] : [])].join(" ");
    return `<td class="${cls}" title="${esc(title)}">${esc(text)}</td>`;
  };
  const wide = map.columnNames.length;
  const rows = map.rowNames.map((r, i) => `<tr><th scope="row">${esc(r)}</th>${map.cells.slice(i * wide, (i + 1) * wide).map(cell).join("")}</tr>`);
  const clear = map.cells.filter((c) => c.clear).length;
  return `<div class="scroll scroll-cue" tabindex="0" aria-label="The wins of ${esc(map.measure.label)}, ${esc(map.rows.label)} against ${esc(map.columns.label)}"><table class="vtable winmap"><caption>${esc(map.measure.label)}: ${esc(map.rows.label)} against ${esc(map.columns.label)}. ${clear} of ${map.cells.length} wins are clear.</caption><thead><tr><td></td>${map.columnNames.map((c) => `<th scope="col">${esc(c)}</th>`).join("")}</tr></thead><tbody>${rows.join("")}</tbody></table></div>`;
}

/** This function gives the rank of the strategies under an objective as a table, with the mean of each measure. */
export function rankHtml(data: ViewData, ranked: readonly StrategyMeans[], pick: string): string {
  const head = data.measures.map((m) => `<th scope="col">${esc(m.label)}</th>`).join("");
  const rows = ranked.map((s, i) => {
    const cells = data.measures.map((m) => `<td class="num">${s.means.has(m.id) ? esc(unitValue(m, s.means.get(m.id)!)) : "none"}</td>`);
    return `<tr${s.id === pick ? ' class="on"' : ""}><td class="num">${i + 1}</td><th scope="row"><code>${esc(s.id)}</code></th>${cells.join("")}</tr>`;
  });
  return `<div class="scroll scroll-cue" tabindex="0" aria-label="The rank of the strategies"><table class="vtable"><thead><tr><th scope="col">Rank</th><th scope="col">Strategy</th>${head}</tr></thead><tbody>${rows.join("")}</tbody></table></div>`;
}

/** The parts of the views that follow the strategy in color, as HTML. */
export interface PickedViews {
  readonly charts: string;
  /** The win maps of each measure with a direction, in the order of the record. */
  readonly wins: readonly string[];
  readonly rank: string;
}

/** All the views of a record: the frame, and the parts of a strategy. */
export interface RecordViews {
  /** The HTML of the frame. The parts of `at` go into `#views-all`, each `.winmaps` and `#views-rank`. */
  readonly frame: string;
  readonly at: (pick: string) => PickedViews;
}

/**
 * This function gives all the views of a record, from its measures, its dimensions and its points only. Thus a new measure
 * or a new dimension in the file gets its charts with no change of the code. The list `ids` is the rank of the strategies,
 * the best first, and `rule` is its text. A rank with no strategy gives no views.
 */
export function recordViews(data: ViewData, ids: readonly string[], rule: string): RecordViews | undefined {
  const ranked = meansInOrder(data, ids);
  if (ranked.length === 0) return undefined;
  const views = everyView(data);
  const maps = everyWinMap(data);
  const fronts = everyFront(data);
  const shown = [...new Set(maps.map((m) => m.measure))];
  const options = ranked.map((s, i) => `<option value="${esc(s.id)}">${i + 1}. ${esc(s.id)}</option>`).join("");
  return {
    frame: `<div class="prose"><h2 id="views-title">Each measure against each dimension</h2><p>Each chart has the ${ranked.length} strategies with a measured point, with the mean at each level. A time has a log scale and a geometric mean.</p></div>
<label class="field views-pick"><span>Strategy in color</span><select id="views-pick">${options}</select></label>
<div id="views-all"></div>
<div class="prose"><h2>Which strategy wins where</h2><p>Each cell names the strategy with the best mean. In a clear win, no other strategy is better on a spec of the cell, and the winner beats each of them on one spec or more. The fill does not count the overflow, so read it with the excess area.</p></div>
${shown.map((m, i) => `<details class="win-measure"${i === 0 ? " open" : ""}><summary>${esc(m.label)}</summary><div class="winmaps"></div></details>`).join("")}
<div class="prose"><h2>The front of each pair of measures</h2><p>A strategy on the line has no other strategy that is better on one measure and not worse on the other.</p></div>
<div class="views-grid wide">${fronts.map((f) => `<figure class="view fchart"><figcaption><b>${esc(f.y.label)}</b> against ${esc(f.x.label)}: ${f.points.filter((p) => p.front).length} of ${f.points.length} strategies on the line.</figcaption>${frontChart(f.points, f.x, f.y)}</figure>`).join("")}</div>
<div class="prose"><h2>The rank under one objective</h2><p>${esc(rule)}</p></div>
<div id="views-rank"></div>`,
    at: (pick) => ({
      charts: viewsHtml(views, pick),
      wins: shown.map((measure) => maps.filter((m) => m.measure === measure).map((m) => winMapHtml(m, pick)).join("")),
      rank: rankHtml(data, ranked, pick),
    }),
  };
}
