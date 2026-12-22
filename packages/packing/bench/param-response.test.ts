import { readFileSync } from "node:fs";
import { packSpace } from "@mark1russell7/packing";
import { configId } from "@mark1russell7/strategy-space";
import { expect, it } from "vitest";
import { DESIGN, designOf, gridOf, meanLoss, operatorResponse, paramResponse, paramResponseText, PARAM_RESPONSE_FILE, responseInputs, sweptParams, type DesignPoint, type ParamResponseFile } from "./param-response.ts";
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
  for (const r of file.operators) expect(r.params.map((p) => p.name)).toEqual(sweptParams(operator(r.id, r.stage)).map((p) => p.name));
  expect(paramResponseText(file)).toBe(stored);
}, 60_000);

it("gives the same rows again for three fast operators", () => {
  const { corpus, probes } = responseInputs();
  for (const id of ["skyline", "shelf", "bottom-left"]) expect(operatorResponse(operator(id), corpus, probes), id).toEqual(file.operators.find((r) => r.id === id));
}, 60_000);
