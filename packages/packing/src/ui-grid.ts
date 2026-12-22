// The grid layout of an interface as an integer program, of roadmap item k56 (docs/PACKER.md, "The grid of an interface").
// No default uses it.

import type { StageTrace } from "./contract.ts";

/** The id of the trace stage of `uiGrid`. */
export const UI_GRID_STAGE = "ui-grid";

/** The default limit of the nodes of the search of `uiGrid`. */
export const UI_GRID_NODE_LIMIT = 2_000_000;

/** An element of an interface, with the sizes that it can take. A size is a count of columns and a count of rows. */
export interface UiElement {
  /** The id of the element. */
  readonly id: string;
  /** The sizes that the element can take. */
  readonly sizes: readonly { readonly w: number; readonly h: number }[];
}

/** The weights of the goals of `uiGrid`. A weight of 0 turns a goal off. */
export interface UiGridWeights {
  /** The weight of each grid line that is an edge of an element: a left, a right, a top or a bottom edge. The default is 2. */
  readonly lines?: number;
  /** The weight of each empty cell. The default is 1. */
  readonly empty?: number;
  /** The weight of the difference between the filled cells of the left half and of the right half. The default is 0.5. */
  readonly balance?: number;
}

/** The input of `uiGrid`. */
export interface UiGridInput {
  /** The count of the columns, from 1 to 30. */
  readonly columns: number;
  /** The count of the rows, from 1 to 30. */
  readonly rows: number;
  /** The elements of the interface. */
  readonly elements: readonly UiElement[];
  /** With `true`, the top left corners read in the order of the input: row by row, and from left to right in a row. The default is `false`. */
  readonly keepOrder?: boolean;
  /** The weights of the goals. */
  readonly weights?: UiGridWeights;
}

/** The place of an element, in cells. */
export interface UiGridPlace {
  /** The id of the element. */
  readonly id: string;
  /** The index of the first column of the element. */
  readonly x: number;
  /** The index of the first row of the element. */
  readonly y: number;
  /** The count of the columns of the element. */
  readonly w: number;
  /** The count of the rows of the element. */
  readonly h: number;
}

/** The goals of a layout. */
export interface UiGridGoals {
  /** The count of the grid lines that are an edge of an element. */
  readonly lines: number;
  /** The count of the empty cells. */
  readonly empty: number;
  /** The difference between the filled cells of the left half and of the right half. */
  readonly balance: number;
  /** The weighted sum of the goals. */
  readonly cost: number;
}

/** The result of `uiGrid`. */
export interface UiGridResult {
  /** `optimal`: no layout has a lower cost. `limit`: the search stopped at the node limit. `none`: no layout exists. */
  readonly status: "optimal" | "limit" | "none";
  /** The best layout, in the order of the elements. It is empty when the search found none. */
  readonly places: readonly UiGridPlace[];
  /** The goals of the best layout, or `null` when the search found none. */
  readonly goals: UiGridGoals | null;
  /** The facts of the search. */
  readonly trace: readonly StageTrace[];
}

/** A variable of the program. A `binary` is 0 or 1, and a `real` is 0 or more. */
export interface UiGridVariable {
  /** The name of the variable. */
  readonly name: string;
  /** The kind of the variable: `binary` or `real`. */
  readonly kind: "binary" | "real";
  /** The coefficient in the objective, which the program makes as small as possible. */
  readonly cost: number;
}

/** A linear constraint: the sum of the coefficient times the variable, and its limit. */
export interface UiGridConstraint {
  /** The terms of the sum: the index of a variable and its coefficient. */
  readonly terms: readonly (readonly [variable: number, coefficient: number])[];
  /** The relation between the sum and the limit. */
  readonly sense: "<=" | ">=" | "=";
  /** The limit of the sum. */
  readonly rhs: number;
}

/** The integer program of an input of `uiGrid`, as data for any solver. */
export interface UiGridProgram {
  /** The variables of the program. */
  readonly variables: readonly UiGridVariable[];
  /** The constraints of the program. */
  readonly constraints: readonly UiGridConstraint[];
  /** The constant part of the objective. */
  readonly constant: number;
}

/** This function checks an input, and it gives the three weights. */
function weightsOf(input: UiGridInput): Required<UiGridWeights> {
  const whole = (v: number): boolean => Number.isInteger(v) && v >= 1;
  if (!whole(input.columns) || !whole(input.rows) || input.columns > 30 || input.rows > 30) throw new RangeError("uiGrid: the grid needs from 1 to 30 columns and rows.");
  if (new Set(input.elements.map((e) => e.id)).size !== input.elements.length) throw new RangeError("uiGrid: two elements have the same id.");
  for (const e of input.elements) if (e.sizes.length === 0 || !e.sizes.every((s) => whole(s.w) && whole(s.h))) throw new RangeError(`uiGrid: the element ${e.id} needs sizes of whole cells.`);
  const { lines = 2, empty = 1, balance = 0.5 } = input.weights ?? {};
  if (![lines, empty, balance].every((v) => v >= 0 && Number.isFinite(v))) throw new RangeError("uiGrid: a weight needs a finite number of 0 or more.");
  return { lines, empty, balance };
}

/** This function gives the sizes of an element, each one time. */
function sizesOf(e: UiElement): { readonly w: number; readonly h: number }[] {
  return e.sizes.filter((s, i) => e.sizes.findIndex((t) => t.w === s.w && t.h === s.h) === i);
}

/** This function gives -1 for a column of the left half and 1 for a column of the right half. The middle column of an odd count gives 0. */
const halfOf = (x: number, columns: number): number => Math.sign(2 * x + 1 - columns);

/** This function gives the filled cells of the right half less the filled cells of the left half, for one element. */
function leanOf(x: number, w: number, h: number, columns: number): number {
  let sum = 0;
  for (let c = x; c < x + w; c++) sum += halfOf(c, columns) * h;
  return sum;
}

/** This function gives the goals of a layout on the grid of an input. */
export function uiGridGoals(input: UiGridInput, places: readonly Omit<UiGridPlace, "id">[]): UiGridGoals {
  const weights = weightsOf(input);
  const lines = [places.map((p) => p.x), places.map((p) => p.x + p.w), places.map((p) => p.y), places.map((p) => p.y + p.h)].reduce((sum, list) => sum + new Set(list).size, 0);
  const empty = input.columns * input.rows - places.reduce((sum, p) => sum + p.w * p.h, 0);
  const balance = Math.abs(places.reduce((sum, p) => sum + leanOf(p.x, p.w, p.h, input.columns), 0));
  return { lines, empty, balance, cost: weights.lines * lines + weights.empty * empty + weights.balance * balance };
}

/**
 * This function writes an input of `uiGrid` as an integer program (the idea of Dayama 2020, with constraints of our own).
 *
 * - The variable `p:<id>:<x>,<y>:<w>x<h>` is 1 when the element has that size at that cell. Each element has one place.
 * - Each cell has one element at most.
 * - The variables `left:<x>`, `right:<x>`, `top:<y>` and `bottom:<y>` are 1 when an element has an edge on that line.
 * - The variable `balance` is not less than the difference of the two halves in each direction.
 * - With `keepOrder`, each element has a later cell than the element before it.
 */
export function uiGridProgram(input: UiGridInput): UiGridProgram {
  const { columns, rows, elements } = input;
  const weights = weightsOf(input);
  const variables: UiGridVariable[] = [];
  const constraints: UiGridConstraint[] = [];
  const add = (name: string, cost: number, kind: UiGridVariable["kind"] = "binary"): number => variables.push({ name, kind, cost }) - 1;
  const edges = {
    left: Array.from({ length: columns }, (_, x) => add(`left:${x}`, weights.lines)),
    right: Array.from({ length: columns }, (_, x) => add(`right:${x + 1}`, weights.lines)),
    top: Array.from({ length: rows }, (_, y) => add(`top:${y}`, weights.lines)),
    bottom: Array.from({ length: rows }, (_, y) => add(`bottom:${y + 1}`, weights.lines)),
  };
  const balance = add("balance", weights.balance, "real");
  const cells: [number, number][][] = Array.from({ length: columns * rows }, () => []);
  const lean: [number, number][] = [];
  let before: [number, number][] = [];
  for (const e of elements) {
    const one: [number, number][] = [];
    const cell: [number, number][] = [];
    const on = new Map<number, [number, number][]>();
    for (const { w, h } of sizesOf(e)) {
      for (let y = 0; y + h <= rows; y++) {
        for (let x = 0; x + w <= columns; x++) {
          const v = add(`p:${e.id}:${x},${y}:${w}x${h}`, -weights.empty * w * h);
          one.push([v, 1]);
          cell.push([v, y * columns + x]);
          lean.push([v, leanOf(x, w, h, columns)]);
          for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) cells[j * columns + i]!.push([v, 1]);
          for (const edge of [edges.left[x]!, edges.right[x + w - 1]!, edges.top[y]!, edges.bottom[y + h - 1]!]) on.set(edge, [...(on.get(edge) ?? []), [v, 1]]);
        }
      }
    }
    constraints.push({ terms: one, sense: "=", rhs: 1 });
    for (const [edge, terms] of on) constraints.push({ terms: [...terms, [edge, -1]], sense: "<=", rhs: 0 });
    if (input.keepOrder === true && before.length > 0) constraints.push({ terms: [...cell, ...before.map(([v, c]) => [v, -c] as const)], sense: ">=", rhs: 1 });
    before = cell;
  }
  for (const terms of cells) if (terms.length > 0) constraints.push({ terms, sense: "<=", rhs: 1 });
  for (const sign of [1, -1]) constraints.push({ terms: [...lean.map(([v, c]) => [v, sign * c] as const), [balance, -1]], sense: "<=", rhs: 0 });
  return { variables, constraints, constant: weights.empty * columns * rows };
}

/** This function gives the least bits of a row that hold `w` columns from the column `x`. */
const spanOf = (x: number, w: number): number => ((1 << w) - 1) << x;

/**
 * This function solves the program of `uiGridProgram` with a search of its own, for a small count of elements.
 *
 * The search goes over the cells row by row. At each cell with no element yet, it starts an element there, or it leaves the cell empty.
 * So each layout comes one time, and `keepOrder` only limits the next element. A branch stops when its lower bound is not below the best cost.
 * The bound has the lines so far, the least count of empty cells and the least difference of the two halves.
 *
 * The status `optimal` is a proof. With the status `limit`, the result is the best layout that the search found.
 * The trace has one stage, `UI_GRID_STAGE`, with the count of the nodes and the goals.
 *
 * @example
 * ```ts
 * const { places } = uiGrid({ columns: 12, rows: 6, elements: [{ id: "menu", sizes: [{ w: 3, h: 6 }, { w: 12, h: 1 }] }] });
 * ```
 */
export function uiGrid(input: UiGridInput, options: { readonly nodeLimit?: number } = {}): UiGridResult {
  const { columns, rows, elements } = input;
  const weights = weightsOf(input);
  const limit = options.nodeLimit ?? UI_GRID_NODE_LIMIT;
  const n = elements.length;
  const cells = columns * rows;
  // Larger sizes come first, so the first layouts have few empty cells.
  const sizes = elements.map((e) => sizesOf(e).sort((a, b) => b.w * b.h - a.w * a.h));
  const least = sizes.map((list) => Math.min(...list.map((s) => s.w * s.h)));
  const largest = sizes.map((list) => Math.max(...list.map((s) => s.w * s.h)));
  const keys = sizes.map((list) => JSON.stringify(list.map((s) => [s.w, s.h])));
  const filled = new Array<number>(rows).fill(0);
  const counts = [new Array<number>(columns).fill(0), new Array<number>(columns + 1).fill(0), new Array<number>(rows).fill(0), new Array<number>(rows + 1).fill(0)];
  const used = new Array<boolean>(n).fill(false);
  const places: (Omit<UiGridPlace, "id"> | undefined)[] = elements.map(() => undefined);
  let restLeast = least.reduce((a, b) => a + b, 0);
  let restMost = largest.reduce((a, b) => a + b, 0);
  let best = Infinity;
  let found: Omit<UiGridPlace, "id">[] | null = null;
  let nodes = 0;
  let stopped = false;

  /** The argument `free` is the count of the cells with no decision, and `skipped` is the count of the empty cells before them. */
  const visit = (cell: number, left: number, lines: number, lean: number, free: number, skipped: number): void => {
    if (stopped || restLeast > free) return;
    if (++nodes > limit) {
      stopped = true;
      return;
    }
    const cost = weights.lines * lines + weights.empty * (skipped + Math.max(0, free - restMost)) + weights.balance * Math.max(0, Math.abs(lean) - restMost);
    if (cost >= best - 1e-9) return;
    if (left === 0) {
      best = weights.lines * lines + weights.empty * (skipped + free) + weights.balance * Math.abs(lean);
      found = places.map((p) => p!);
      return;
    }
    let at = cell;
    while (at < cells && (filled[Math.floor(at / columns)]! >> (at % columns)) & 1) at++;
    if (at === cells) return;
    const [x, y] = [at % columns, Math.floor(at / columns)];
    for (let i = 0; i < n; i++) {
      if (used[i]) continue;
      // Two elements with the same sizes give the same layouts, so only the first one of them starts here.
      const twin = input.keepOrder !== true && keys.some((key, j) => j < i && !used[j] && key === keys[i]);
      if (!twin) {
        for (const { w, h } of sizes[i]!) {
          if (x + w > columns || y + h > rows) continue;
          const span = spanOf(x, w);
          let open = true;
          for (let j = y; j < y + h && open; j++) open = (filled[j]! & span) === 0;
          if (!open) continue;
          const edge = [x, x + w, y, y + h];
          let more = 0;
          for (let k = 0; k < 4; k++) if (counts[k]![edge[k]!]!++ === 0) more++;
          for (let j = y; j < y + h; j++) filled[j]! |= span;
          used[i] = true;
          places[i] = { x, y, w, h };
          restLeast -= least[i]!;
          restMost -= largest[i]!;
          visit(at + w, left - 1, lines + more, lean + leanOf(x, w, h, columns), free - w * h, skipped);
          restLeast += least[i]!;
          restMost += largest[i]!;
          used[i] = false;
          for (let j = y; j < y + h; j++) filled[j]! &= ~span;
          for (let k = 0; k < 4; k++) counts[k]![edge[k]!]!--;
        }
      }
      if (input.keepOrder === true) break;
    }
    filled[y]! |= 1 << x;
    visit(at + 1, left, lines, lean, free - 1, skipped + 1);
    filled[y]! &= ~(1 << x);
  };
  visit(0, n, 0, 0, cells, 0);

  const layout = found as Omit<UiGridPlace, "id">[] | null;
  const goals = layout === null ? null : uiGridGoals(input, layout);
  const measures: Record<string, number> = { "node.count": Math.min(nodes, limit) };
  if (goals !== null) Object.assign(measures, { "line.count": goals.lines, "empty.count": goals.empty, balance: goals.balance, cost: goals.cost });
  return {
    status: stopped ? "limit" : layout === null ? "none" : "optimal",
    places: layout === null ? [] : layout.map((p, i) => ({ id: elements[i]!.id, ...p })),
    goals,
    trace: [{ id: UI_GRID_STAGE, measures }],
  };
}
