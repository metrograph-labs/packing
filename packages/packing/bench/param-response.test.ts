import { readFileSync } from "node:fs";
import { packSpace } from "@mark1russell7/packing";
import { configId, type StrategyConfig } from "@mark1russell7/strategy-space";
import { expect, it } from "vitest";
import { CHOICE_STRATEGIES, choiceResponse, DESIGN, designOf, gridOf, meanLoss, operatorResponse, pairIndex, pairsOf, paramResponse, paramResponseText, PARAM_RESPONSE_FILE, responseInputs, sweptParams, type DesignPoint, type ParamResponseFile } from "./param-response.ts";
import { operatorConfigs } from "./variants.ts";

const operators = operatorConfigs();
/** This function gives an operator. A search over orders has the same id in the stages local-search and combine. */
const operator = (id: string, stage?: string): (typeof operators)[number] => operators.find((o) => o.id === id && (stage === undefined || o.stage === stage))!;
const stored = readFileSync(PARAM_RESPONSE_FILE, "utf8");
const file = JSON.parse(stored) as ParamResponseFile;

it("gives the share and the mean of a param with a known effect", () => {
  const points = [1, 2].flatMap((a) => ["x", "y"].map((b) => ({ config: {}, values: { a, b, off: a === 1 ? null : 3 } }) as unknown as DesignPoint));
  // The loss is 0.2 at a = 1 and 0.4 at a = 2, and b has no effect
  const losses = [0.2, 0.2, 0.4, 0.4];
  expect(paramResponse({ name: "a", default: 1 }, points, losses)).toEqual({ name: "a", default: 1, levels: [{ value: 1, configs: 2, loss: 0.2 }, { value: 2, configs: 2, loss: 0.4 }], index: 1 });
  expect(paramResponse({ name: "b", default: "x" }, points, losses)).toMatchObject({ index: 0, levels: [{ value: "x", loss: 0.3 }, { value: "y", loss: 0.3 }] });
  // A param that another param switches off has the level null, and it comes last
  expect(paramResponse({ name: "off", default: 3 }, points, losses).levels.map((l) => l.value)).toEqual([3, null]);
});

it("gives the share of a pair that no param explains alone", () => {
  // Each param adds its own part: no interaction
  expect(pairIndex([[0.1, 0.2], [0.3, 0.4]])).toBeCloseTo(0, 12);
  // The two params act only together
  expect(pairIndex([[0, 1], [1, 0]])).toBeCloseTo(1, 12);
  // The first param switches the second one off. The shares are 1/3 alone, 1/3 alone and 1/3 together
  expect(pairIndex([[0, 0], [0, 1]])).toBeCloseTo(1 / 3, 12);
  expect(pairIndex([[0.5, 0.5], [0.5, 0.5]])).toBe(0);
});

it("reads each pair of an operator at the defaults of the other params", () => {
  const guillotine = operator("guillotine");
  const names = sweptParams(guillotine).map((p) => p.name);
  const seen: string[] = [];
  // The loss of this made-up packer has one interaction: the first two params
  const defaults = Object.fromEntries(sweptParams(guillotine).map((p) => [p.name, p.default]));
  const pairs = pairsOf(guillotine, (config) => {
    seen.push(configId(packSpace, config));
    const params = config.stages[guillotine.stage]!.params as Record<string, unknown>;
    const [a, b, c] = names.map((n) => (params[n] ?? defaults[n]) !== defaults[n]);
    return (a && b ? 0.5 : 0) + (c ? 0.25 : 0);
  });
  expect(pairs).toMatchObject({ read: (names.length * (names.length - 1)) / 2, leftOut: 0 });
  expect(pairs.rows.map((r) => [r.a, r.b, r.range])).toEqual([[names[0], names[1], 0.5]]);
  expect(new Set(seen).size).toBeGreaterThan(1);
  // A level that refuses each input leaves the grid, and the other levels give the index
  const split = (config: StrategyConfig): unknown => (config.stages[guillotine.stage]!.params as Record<string, unknown>)["split"];
  const first = split(guillotine.config) ?? sweptParams(guillotine).find((p) => p.name === "split")!.default;
  const lost = sweptParams(guillotine).find((p) => p.name === "split")!.values!.find((v) => v !== first);
  expect(pairsOf(guillotine, (config) => (split(config) === lost ? undefined : 0.5))).toEqual({ read: pairs.read, leftOut: 0, rows: [] });
  // One lost config in a level that has other outputs takes the index of its pairs away
  const holes = pairsOf(guillotine, (config) => (Object.keys(config.stages[guillotine.stage]!.params ?? {}).filter((n) => (config.stages[guillotine.stage]!.params as Record<string, unknown>)[n] !== defaults[n]).length === 2 ? undefined : 0.5));
  expect(holes).toEqual({ read: 0, leftOut: pairs.read, rows: [] });
  // A pair with no output has no index
  expect(pairsOf(guillotine, () => undefined)).toEqual({ read: 0, leftOut: pairs.read, rows: [] });
});

it("has the stored interactions in range, and the largest first", () => {
  for (const { id, params, pairs } of file.operators) {
    const count = (params.length * (params.length - 1)) / 2;
    expect(pairs.read + pairs.leftOut, id).toBe(count);
    expect(pairs.rows.length, id).toBeLessThanOrEqual(pairs.read);
    for (const [i, r] of pairs.rows.entries()) {
      expect(r.index > 0 && r.index <= 1 && r.range > 0, `${id} ${r.a} ${r.b}`).toBe(true);
      if (i > 0) expect(r.index).toBeLessThanOrEqual(pairs.rows[i - 1]!.index);
    }
  }
});

it("gives a strategy whose option names an operator a response to that option", () => {
  const { corpus, probes } = responseInputs();
  for (const choice of CHOICE_STRATEGIES) {
    // Each name is an operator of the stage, and the strategy has no operator of its own
    for (const id of choice.operators) expect(operators.some((o) => o.id === id && o.stage === choice.stage), id).toBe(true);
    expect(operators.some((o) => o.id === choice.id)).toBe(false);
    const row = file.operators.find((r) => r.id === choice.id)!;
    expect(row.params).toHaveLength(1);
    // The directions linked and exact take only a rectangle container, and most of the inputs have another one
    const refused = choice.id === "compact" ? ["linked", "exact"] : [];
    expect(row.params[0]!.levels.map((l) => l.value).sort()).toEqual(choice.operators.filter((id) => !refused.includes(id)).sort());
    expect(row).toMatchObject({ grid: choice.operators.length, leftOut: refused.length });
    expect(choiceResponse(choice, operators, corpus, probes)).toEqual(row);
  }
}, 60_000);

it("holds each config of a grid one time, and the defaults are in it", () => {
  for (const o of operators.filter((x) => sweptParams(x).length > 0)) {
    const grid = gridOf(o);
    const ids = grid.map((p) => configId(packSpace, p.config));
    expect(new Set(ids).size, o.id).toBe(ids.length);
    expect(ids, o.id).toContain(configId(packSpace, o.config));
    const { points } = designOf(o);
    expect(points.length, o.id).toBe(Math.min(grid.length, DESIGN.maxConfigs));
    expect(designOf(o).points.map((p) => configId(packSpace, p.config))).toEqual(points.map((p) => configId(packSpace, p.config)));
  }
});

it("leaves out each param that reads a clock", () => {
  expect(operators.flatMap(sweptParams).map((p) => p.name)).not.toContain("limitTime");
});

it("has a row for each operator with a param, or the operator packs no input", () => {
  expect(file.design).toEqual(DESIGN);
  const { corpus, probes } = responseInputs();
  const withParams = operators.filter((o) => sweptParams(o).length > 0);
  const missing = withParams.filter((o) => !file.operators.some((r) => r.id === o.id && r.stage === o.stage));
  for (const o of missing) expect([...corpus, ...probes].every((f) => meanLoss(o.config, [f]) === undefined), o.id).toBe(true);
  const choices = new Set(CHOICE_STRATEGIES.map((c) => c.id));
  for (const r of file.operators.filter((x) => !choices.has(x.id))) expect(r.params.map((p) => p.name)).toEqual(sweptParams(operator(r.id, r.stage)).map((p) => p.name));
  expect(paramResponseText(file)).toBe(stored);
}, 60_000);

it("gives the same rows again for three fast operators", () => {
  const { corpus, probes } = responseInputs();
  for (const id of ["skyline", "shelf", "bottom-left"]) expect(operatorResponse(operator(id), corpus, probes), id).toEqual(file.operators.find((r) => r.id === id));
}, 60_000);
