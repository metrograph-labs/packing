import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { REFUSED_PROBE } from "@mark1russell7/layout-contract";
import { checkConfig, configId, distinctCount, type OutputHashes } from "@mark1russell7/strategy-space";
import { packOperators, packSpace } from "../src/index.ts";
import { baseConfig, gateRows, operatorConfigs, outputsOf, VARIANT_LEVELS, VARIANT_MAX_ITEMS, variantProbes, VARIANTS_FILE, variantsFile, variantsOf, variantsText, type VariantsFile } from "./variants.ts";

// The distinct variants of packSpace. The job rows of output-rows.yml compares the whole file with a new read.

const operators = operatorConfigs();
const operator = (id: string) => operators.find((o) => o.id === id)!;
const stored = readFileSync(VARIANTS_FILE, "utf8");
const file = JSON.parse(stored) as VariantsFile;

describe("the variants of an operator", () => {
  it("has a base config for each operator with a param", () => {
    const withParams = packOperators.operators.filter((o) => (packSpace.stages.find((s) => s.name === o.stage)!.options.find((x) => x.id === o.id)!.params ?? []).length > 0);
    expect(withParams.length).toBeGreaterThan(20);
    expect(withParams.filter((o) => baseConfig(o.stage, o.id) === undefined).map((o) => o.id)).toEqual([]);
    expect(baseConfig("placement", "no-such-option")).toBeUndefined();
    // No named config has an order rule or a search of the stage local-search. The base config is then the first named config that takes the option.
    expect(baseConfig("order-rule", "keyed")).toMatchObject({ stages: { "order-rule": { option: "keyed" }, placement: { option: "rows" } } });
    expect(baseConfig("local-search", "tabu")).toMatchObject({ stages: { "local-search": { option: "tabu" }, placement: { option: "shelf-breaks" }, combine: null } });
  });

  it("changes one param of the base config, and each result is a different config of the space", () => {
    const all = operators.flatMap(variantsOf);
    expect(all.filter((v) => checkConfig(packSpace, v.config).length > 0)).toEqual([]);
    const ids = [...operators, ...all].filter((v) => v.stage === "placement").map((v) => configId(packSpace, v.config));
    expect(new Set(ids).size).toBe(ids.length);
    expect(variantsOf(operator("skyline")).map((v) => v.id)).toEqual(["skyline.rule=mw", "skyline.wasteMap=true", "skyline.rotate=true"]);
  });

  it("makes the param active that a param needs, and leaves out the params that read a clock", () => {
    const pivot = variantsOf(operator("treemap")).find((v) => v.id === "treemap.pivot=size")!;
    expect(pivot.config.stages["placement"]?.params).toMatchObject({ method: "pivot-split", pivot: "size" });
    expect(operators.flatMap(variantsOf).filter((v) => /limitTime|budgetMs/.test(v.id))).toEqual([]);
  });

  it("reads only small probes", () => {
    expect(variantProbes().length).toBe(file.probes);
    expect(Math.max(...variantProbes().map((p) => p.input.items.length))).toBeLessThanOrEqual(VARIANT_MAX_ITEMS);
  });
});

describe("the rows of the gate", () => {
  const hashes = (id: string, ...outputs: string[]): OutputHashes => ({ id, stage: "placement", outputs: Object.fromEntries(outputs.map((h, i) => [`p${i}`, h])) });
  const inputs = ["p0", "p1", "p2"];
  const R = REFUSED_PROBE;

  it("leaves out an operator that packs no probe of the variant, because it has no output to compare", () => {
    const circles = hashes("circles", R, R, "c");
    const rows = gateRows([hashes("a", "1", "2", R), circles], [hashes("a.x=1", "1", "3", R)], inputs);
    expect(rows).toMatchObject([{ id: "a.x=1", verdict: "distinct" }]);
  });

  it("keeps the verdicts same and no-read of the gate, and counts a duplicate one time", () => {
    const rows = gateRows([hashes("a", "1", "2", R), hashes("b", R, "3", "4")], [hashes("a.x=1", "1", "2", R), hashes("a.y=1", "9", "3", R), hashes("a.z=1", "9", "8", R), hashes("a.z=2", "9", "8", R)], inputs);
    expect(rows.map((r) => [r.id, r.verdict, r.canonical])).toEqual([
      ["a.x=1", "same", "a.x=1"],
      // On the one probe that a.y=1 shares with b, the two outputs are equal
      ["a.y=1", "no-read", "a.y=1"],
      ["a.z=1", "distinct", "a.z=1"],
      ["a.z=2", "distinct", "a.z=1"],
    ]);
    expect(distinctCount(rows)).toBe(1);
  });

  it("does not compare the operators of another stage", () => {
    const other = { ...hashes("a", "1", "2", "3"), stage: "combine" };
    expect(gateRows([other], [hashes("b.x=1", "1", "2", "3")], inputs)).toMatchObject([{ verdict: "distinct", sameAs: [] }]);
  });
});

describe("the file distinct-variants.json", () => {
  it("has a row for each variant, and the count is distinctCount of a new read of three operators", () => {
    expect(file.levels).toBe(VARIANT_LEVELS);
    expect(file.operators).toBe(operators.length);
    expect(file.rows.map((r) => r.id).sort()).toEqual(operators.flatMap(variantsOf).map((v) => v.id).sort());
    expect(file.examined).toBe(file.rows.length);
    expect(file.distinct).toBe(file.rows.filter((r) => r.verdict === "distinct" && r.canonical === r.id).length);
    expect(variantsText(file)).toBe(stored);
  });

  it("gives the same verdict again for the variants of a fast operator, and a fault changes it", () => {
    const list = variantProbes();
    const some = operators.filter((o) => ["skyline", "shelf", "rows"].includes(o.id));
    const read = variantsFile(some, variantsOf(operator("shelf")), list);
    expect(read.rows.map((r) => [r.id, r.verdict])).toEqual(["best", "best-area", "best-width", "first", "next", "worst-area", "worst-width"].map((fit) => [`shelf.fit=${fit}`, "distinct"]));
    // A variant that packs as its operator does not count
    expect(variantsFile(some, [{ ...operator("shelf"), id: "shelf.copy" }], list)).toMatchObject({ distinct: 0, rows: [{ verdict: "same", sameAs: ["shelf"] }] });
    expect(Object.values(outputsOf(operator("hole-degree"), list).outputs).filter((h) => h !== REFUSED_PROBE).length).toBeLessThan(10);
  }, 60_000);
});
