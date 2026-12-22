// The grid layout of an interface of roadmap item k56. Each test uses made-up elements.
import { describe, expect, it } from "vitest";
import { mulberry32, uiGrid, uiGridGoals, uiGridProgram, UI_GRID_STAGE, type UiElement, type UiGridInput, type UiGridPlace, type UiGridProgram } from "@mark1russell7/packing";

/** This function gives made-up elements with one or two sizes each. */
function drawn(seed: number, columns: number, rows: number, count: number, keepOrder: boolean): UiGridInput {
  const r = mulberry32(seed);
  const size = (): { w: number; h: number } => ({ w: 1 + Math.floor(r() * 2), h: 1 + Math.floor(r() * 2) });
  const elements: UiElement[] = Array.from({ length: count }, (_, i) => ({ id: `e${i}`, sizes: r() < 0.5 ? [size()] : [size(), size()] }));
  return { columns, rows, elements, keepOrder, weights: { lines: 1 + Math.floor(r() * 3), empty: Math.floor(r() * 3), balance: Math.floor(r() * 2) } };
}

/** This function gives each layout of an input, with no bound and no order of the search. */
function layouts(input: UiGridInput): UiGridPlace[][] {
  const out: UiGridPlace[][] = [];
  const visit = (at: UiGridPlace[]): void => {
    const e = input.elements[at.length];
    if (e === undefined) return void out.push([...at]);
    const last = at.at(-1);
    for (const { w, h } of e.sizes) {
      for (let y = 0; y + h <= input.rows; y++) {
        for (let x = 0; x + w <= input.columns; x++) {
          if (input.keepOrder === true && last !== undefined && y * input.columns + x <= last.y * input.columns + last.x) continue;
          if (at.some((p) => x < p.x + p.w && p.x < x + w && y < p.y + p.h && p.y < y + h)) continue;
          visit([...at, { id: e.id, x, y, w, h }]);
        }
      }
    }
  };
  visit([]);
  return out;
}

/** This function reads a layout into the program: it gives the objective, or `null` when a constraint is broken. */
function objectiveOf(program: UiGridProgram, places: readonly UiGridPlace[], balance: number): number | null {
  const on = new Set(places.flatMap((p) => [`p:${p.id}:${p.x},${p.y}:${p.w}x${p.h}`, `left:${p.x}`, `right:${p.x + p.w}`, `top:${p.y}`, `bottom:${p.y + p.h}`]));
  const values = program.variables.map((v) => (v.name === "balance" ? balance : on.has(v.name) ? 1 : 0));
  for (const { terms, sense, rhs } of program.constraints) {
    const sum = terms.reduce((s, [v, c]) => s + c * values[v]!, 0);
    if (sense === "=" ? sum !== rhs : sense === "<=" ? sum > rhs : sum < rhs) return null;
  }
  return program.variables.reduce((s, v, i) => s + v.cost * values[i]!, program.constant);
}

describe("uiGrid", () => {
  it.each([false, true])("gives the least cost of all layouts, with keepOrder %s", (keepOrder) => {
    let some = 0;
    for (let seed = 0; seed < 60; seed++) {
      const input = drawn(seed, 3 + (seed % 2), 3, 2 + (seed % 3), keepOrder);
      const costs = layouts(input).map((p) => uiGridGoals(input, p).cost);
      const result = uiGrid(input);
      expect(result.status, `seed ${seed}`).toBe(costs.length === 0 ? "none" : "optimal");
      if (costs.length === 0) continue;
      some++;
      expect(result.goals!.cost, `seed ${seed}`).toBeCloseTo(costs.reduce((a, b) => Math.min(a, b)), 9);
      expect(result.goals).toEqual(uiGridGoals(input, result.places));
    }
    expect(some).toBeGreaterThan(40);
  });

  it("solves the interface of a page with a menu, a list and four cards", () => {
    const card = [{ w: 3, h: 2 }, { w: 4, h: 2 }];
    const input: UiGridInput = {
      columns: 12, rows: 6,
      elements: [
        { id: "bar", sizes: [{ w: 12, h: 1 }] },
        { id: "menu", sizes: [{ w: 2, h: 5 }, { w: 3, h: 5 }, { w: 4, h: 5 }] },
        ...["a", "b", "c", "d"].map((id) => ({ id, sizes: card })),
        { id: "list", sizes: [{ w: 8, h: 1 }, { w: 9, h: 1 }] },
      ],
    };
    const { status, places, goals, trace } = uiGrid(input);
    expect(status).toBe("optimal");
    expect(goals!.empty).toBe(0);
    expect(places[0]).toMatchObject({ w: 12, h: 1 });
    expect(trace[0]).toMatchObject({ id: UI_GRID_STAGE, measures: { "empty.count": 0 } });
  });

  it("stops at the node limit, and refuses bad inputs", () => {
    const input = drawn(1, 8, 8, 8, false);
    const short = uiGrid(input, { nodeLimit: 200 });
    expect(short.status).toBe("limit");
    expect(short.trace[0]!.measures!["node.count"]).toBe(200);
    expect(uiGrid({ columns: 2, rows: 2, elements: [{ id: "a", sizes: [{ w: 3, h: 1 }] }] }).status).toBe("none");
    expect(() => uiGrid({ columns: 31, rows: 2, elements: [] })).toThrow(RangeError);
    expect(() => uiGrid({ columns: 2, rows: 2, elements: [{ id: "a", sizes: [] }] })).toThrow("the element a");
    expect(() => uiGrid({ columns: 2, rows: 2, elements: [], weights: { lines: -1 } })).toThrow(RangeError);
  });
});

describe("uiGridProgram", () => {
  it.each([false, true])("accepts each layout with its cost, and refuses the others, with keepOrder %s", (keepOrder) => {
    for (let seed = 0; seed < 12; seed++) {
      const input = drawn(seed, 3, 3, 2, keepOrder);
      const program = uiGridProgram(input);
      const good = new Set<string>();
      for (const places of layouts(input)) {
        const { cost, balance } = uiGridGoals(input, places);
        expect(objectiveOf(program, places, balance)).toBeCloseTo(cost, 9);
        if (balance > 0) expect(objectiveOf(program, places, balance - 1)).toBeNull();
        good.add(JSON.stringify(places));
      }
      // Each pair of places that is not a layout breaks a constraint.
      const alone = input.elements.map((e) => layouts({ ...input, elements: [e] }).map((p) => p[0]!));
      for (const a of alone[0]!) for (const b of alone[1]!) if (!good.has(JSON.stringify([a, b]))) expect(objectiveOf(program, [a, b], 99)).toBeNull();
    }
  });
});
