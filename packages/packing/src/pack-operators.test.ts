import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { checkOperators, countOperators, needsOperator } from "@mark1russell7/strategy-space";
import { describe, expect, it } from "vitest";
import { packOperators, packSpace } from "./index.ts";

/** The root of the repository: the test paths of the operators start there. */
const ROOT = fileURLToPath(new URL("../../../", import.meta.url));

describe("packOperators (k215)", () => {
  it("has one operator for each option of packSpace that is its own mechanism, and no other operator", () => {
    expect(checkOperators(packSpace, packOperators)).toEqual([]);
  });

  it("leaves out only the identity options and the meta options that only choose a member", () => {
    const left = packSpace.stages.flatMap((stage) => stage.options.filter((option) => !needsOperator(option)).map((option) => `${stage.name}.${option.id}`));
    expect(left).toEqual(["order.input", "size-search.none", "local-search.none", "combine.portfolio", "combine.cell-portfolio", "combine.select"]);
  });

  // Roadmap item k211 adds 3 placements from the literature. Before k211 the counts were 44, 20 and 29.
  // Roadmap item k210 adds 3 orders with two keys and the order area-bins. Before them the counts were 47, 11, 10 and 5.
  // The second slice of k211 adds 3 placements from the literature. Before it the counts were 51, 23 and 32.
  // Roadmap item k213 adds the stage refine with 4 passes. Before it the counts were 54, 35 and 8.
  // Roadmap item k88 adds the placement five-block. Before k88 the counts were 47, 23 and 32.
  // Roadmap item k87 adds the placement width-reduction. Before k87 the counts were 48, 24 and 33.
  // Roadmap item k86 adds the placement global-place. Before k86 the counts were 49, 25 and 34.
  // Roadmap item k212 adds the 4 walks. Before k212 the counts were 61, 12 and 41.
  // Roadmap item k213 adds the stage compact with 3 operators. Before it the counts were 65, 11 and 9.
  // Roadmap item k100 adds the placement circle-threshold. Before it the counts were 68, 29 and 45.
  // Roadmap item k99 adds the placement phi-nlp from the literature. Before k99 the counts were 69, 30 and 46.
  // Roadmap item k84 adds the placement maxrects-evolved. Before k84 the counts were 70, 31 and 47.
  // Roadmap item k89 adds the placement learned-order from the literature. Before k89 the counts were 71, 32 and 48.
  // The 6 physical passes of the stage refine and 2 passes of the stage compact (k217) add forms to each config of rectangles. Before it the total was 72.
  // Roadmap item k9 adds 15 placements of the zoo. Before it the total was 80.
  // Roadmap items k82, k93, k95 and k96 add 4 placements. Before it the total was 95.
  // Roadmap item k210 adds the stage order-rule with 1 operator. Its 3 rules are values of a param. Before it the counts were 75 and 12.
  // Roadmap item k212 adds the 11 searches of the stage local-search and the restart rule reactive-grasp. Before them the counts were 76, 19 and 52.
  it("counts 115 operators by stage and by source", () => {
    expect(countOperators(packOperators)).toEqual({
      total: 115,
      byStage: { order: 15, "order-rule": 1, "size-search": 1, placement: 52, "local-search": 11, combine: 20, refine: 10, compact: 5 },
      bySource: { literature: 87, ours: 17, mutation: 11 },
    });
  });

  it("names a test file that exists for each operator", () => {
    const missing = packOperators.operators.flatMap((operator) => (Array.isArray(operator.test) ? operator.test : [operator.test]).filter((path) => !existsSync(`${ROOT}${path}`)));
    expect(missing).toEqual([]);
  });
});
