// The front of two axes and its chart, for the compare page and the explorer (roadmap items k123 and k216). The module imports no packer, so the
// explorer page stays small.

/** One axis of a front: its name, its direction, the value of a result and the text of a value (roadmap item k216). */
export interface FrontAxis<R> {
  label: string;
  direction: "higher" | "lower";
  value: (r: R) => number | undefined;
  text: (v: number) => string;
}

/** One point of a front: an id and its two values (roadmap items k123 and k216). */
export interface FrontPoint {
  id: string;
  x: number;
  y: number;
  /** The value `true` when no other point beats this point. To beat it, a point is not worse on each axis, and better on one axis. */
  front: boolean;
}

/** This function gives the points of the front of two axes. A result without both values has no point. */
export function pointsOfFront<R>(results: readonly R[], xAxis: FrontAxis<R>, yAxis: FrontAxis<R>, idOf: (r: R) => string): FrontPoint[] {
  const points = results.flatMap((r) => {
    const x = xAxis.value(r);
    const y = yAxis.value(r);
    return x === undefined || y === undefined || !Number.isFinite(x) || !Number.isFinite(y) ? [] : [{ id: idOf(r), x, y }];
  });
  const sx = xAxis.direction === "higher" ? -1 : 1;
  const sy = yAxis.direction === "higher" ? -1 : 1;
  const beats = (a: { x: number; y: number }, b: { x: number; y: number }): boolean => sx * a.x <= sx * b.x && sy * a.y <= sy * b.y && (sx * a.x < sx * b.x || sy * a.y < sy * b.y);
  return points.map((p) => ({ ...p, front: !points.some((q) => beats(q, p)) }));
}

/** A label of the front chart: the box of its text, and the anchor of the text. */
export interface FrontLabel {
  readonly x: number;
  readonly y: number;
  readonly anchor: "start" | "end";
  /** The box of the text: left, top, right and bottom. */
  readonly box: readonly [number, number, number, number];
}

/** The size of a name of the front chart, in the units of the drawing. `char` is the width of one character, and `height` is the height of the text. */
export const FRONT_NAME_SIZE = { char: 5.2, height: 9 } as const;

/**
 * This function puts the names of the dots of the front chart. A name goes to the first free place of four: right above,
 * right below, left above and left below its dot. A free place is inside the area and touches no other name and no dot.
 * A name with no free place gets `null`. The caption of the chart lists each name, so no name goes missing.
 * The dots take the order of `dots`, so the first dots get the names first.
 */
export function placeFrontLabels(
  dots: readonly { readonly cx: number; readonly cy: number; readonly r: number; readonly name: string }[],
  area: { readonly l: number; readonly t: number; readonly r: number; readonly b: number },
): (FrontLabel | null)[] {
  const placed: (readonly [number, number, number, number])[] = [];
  const hits = (a: readonly [number, number, number, number], b: readonly [number, number, number, number]): boolean => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];
  const hitsDot = (box: readonly [number, number, number, number], d: { cx: number; cy: number; r: number }): boolean => {
    const nx = Math.max(box[0], Math.min(d.cx, box[2]));
    const ny = Math.max(box[1], Math.min(d.cy, box[3]));
    return (nx - d.cx) ** 2 + (ny - d.cy) ** 2 < d.r * d.r;
  };
  return dots.map((d) => {
    const w = d.name.length * FRONT_NAME_SIZE.char;
    const h = FRONT_NAME_SIZE.height;
    const gap = d.r + 1.5;
    for (const [side, up] of [
      ["right", true],
      ["right", false],
      ["left", true],
      ["left", false],
    ] as const) {
      const left = side === "right" ? d.cx + gap : d.cx - gap - w;
      const top = up ? d.cy - gap - h : d.cy + gap;
      const box = [left, top, left + w, top + h] as const;
      if (box[0] < area.l || box[1] < area.t || box[2] > area.r || box[3] > area.b) continue;
      if (placed.some((p) => hits(p, box)) || dots.some((o) => hitsDot(box, o))) continue;
      placed.push(box);
      // The text sits on its base line, at the bottom of its box less a small part of the height for the letters below the line.
      return { x: side === "right" ? box[0] : box[2], y: box[3] - 2, anchor: side === "right" ? "start" : "end", box };
    }
    return null;
  });
}

/** The part of an axis that the chart reads: its name, its direction and the text of a value. */
export type FrontLook = Pick<FrontAxis<never>, "label" | "direction" | "text">;

/**
 * This function gives an SVG chart of a front. The better end of each axis is at the origin side. For `x`, it is the
 * left end of a lower-is-better axis. For `y`, it is the top end of a higher-is-better axis. The front points have a line and their names. A point
 * that is not on the front is small and gray.
 */
export function frontChart(points: readonly FrontPoint[], xAxis: FrontLook, yAxis: FrontLook): string {
  const W = 320;
  const H = 200;
  const pad = { l: 48, r: 12, t: 12, b: 32 };
  const span = (values: readonly number[]): [number, number] => {
    const lo = Math.min(...values);
    const hi = Math.max(...values);
    return hi > lo ? [lo, hi] : [lo - 0.5 * Math.max(1e-9, Math.abs(lo)), hi + 0.5 * Math.max(1e-9, Math.abs(hi))];
  };
  const [x0, x1] = span(points.map((p) => p.x));
  const [y0, y1] = span(points.map((p) => p.y));
  // The better end of the x axis is at the left, and the better end of the y axis is at the top.
  const fx = (v: number): number => pad.l + ((xAxis.direction === "lower" ? v - x0 : x1 - v) / (x1 - x0)) * (W - pad.l - pad.r);
  const fy = (v: number): number => pad.t + ((yAxis.direction === "higher" ? y1 - v : v - y0) / (y1 - y0)) * (H - pad.t - pad.b);
  const front = points.filter((p) => p.front).toSorted((a, b) => fx(a.x) - fx(b.x) || fy(a.y) - fy(b.y));
  const line = front.map((p, i) => `${i === 0 ? "M" : "L"}${fx(p.x).toFixed(1)} ${fy(p.y).toFixed(1)}`).join(" ");
  const [xl, xr] = xAxis.direction === "lower" ? [x0, x1] : [x1, x0];
  const [yt, yb] = yAxis.direction === "higher" ? [y1, y0] : [y0, y1];
  const better = (a: FrontLook): string => (a.direction === "higher" ? "more is better" : "less is better");
  const axes = [
    `<line class="faxis" x1="${pad.l}" y1="${H - pad.b}" x2="${W - pad.r}" y2="${H - pad.b}" />`,
    `<line class="faxis" x1="${pad.l}" y1="${pad.t}" x2="${pad.l}" y2="${H - pad.b}" />`,
    `<text class="ftick" x="${pad.l}" y="${H - pad.b + 14}" text-anchor="middle">${xAxis.text(xl)}</text>`,
    `<text class="ftick" x="${W - pad.r}" y="${H - pad.b + 14}" text-anchor="end">${xAxis.text(xr)}</text>`,
    `<text class="ftick" x="${pad.l - 4}" y="${pad.t + 4}" text-anchor="end">${yAxis.text(yt)}</text>`,
    `<text class="ftick" x="${pad.l - 4}" y="${H - pad.b}" text-anchor="end">${yAxis.text(yb)}</text>`,
    `<text class="flabel" x="${(pad.l + W - pad.r) / 2}" y="${H - 4}" text-anchor="middle">${xAxis.label}, ${better(xAxis)}</text>`,
    `<text class="flabel" x="10" y="${(pad.t + H - pad.b) / 2}" text-anchor="middle" transform="rotate(-90 10 ${(pad.t + H - pad.b) / 2})">${yAxis.label}</text>`,
  ];
  // The names of the front go first by the y axis, so the best strategies get a name when the dots are near each other.
  const named = front.toSorted((a, b) => fy(a.y) - fy(b.y) || fx(a.x) - fx(b.x));
  const labels = placeFrontLabels(
    named.map((p) => ({ cx: fx(p.x), cy: fy(p.y), r: 4.5, name: p.id })),
    { l: pad.l + 2, t: 0, r: W, b: H - pad.b - 1 },
  );
  const labelOf = new Map(named.map((p, i) => [p, labels[i]!]));
  const dots = points
    .toSorted((a, b) => Number(a.front) - Number(b.front))
    .map((p) => {
      const title = `<title>${p.id}: ${yAxis.label.toLowerCase()} ${yAxis.text(p.y)}, ${xAxis.label.toLowerCase()} ${xAxis.text(p.x)}</title>`;
      const label = labelOf.get(p);
      const name = label === undefined || label === null ? "" : `<text class="fname" x="${label.x.toFixed(1)}" y="${label.y.toFixed(1)}" text-anchor="${label.anchor}">${p.id}</text>`;
      return `<g class="${p.front ? "fpoint on" : "fpoint"}"><circle cx="${fx(p.x).toFixed(1)}" cy="${fy(p.y).toFixed(1)}" r="${p.front ? 4.5 : 3}">${title}</circle>${name}</g>`;
    });
  const path = front.length > 1 ? `<path class="fline" d="${line}" />` : "";
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="The ${yAxis.label.toLowerCase()} against the ${xAxis.label.toLowerCase()} of each strategy. ${front.length} strategies are on the front.">${axes.join("")}${path}${dots.join("")}</svg>`;
}
