// The bench of the strategies of the zoo: its rows on few inputs.
import { describe, expect, it } from "vitest";
import { ZOO_FREE, ZOO_STRIP, zooInputs, zooRow } from "./zoo.ts";

describe("the bench of the zoo", () => {
  it("gives a row with no hard rule break and no refusal for each entry", () => {
    for (const [form, list] of [["strip", ZOO_STRIP], ["free", ZOO_FREE]] as const) {
      const inputs = zooInputs(form, 20).filter((_, i) => i % 25 === 0);
      expect(inputs.length).toBeGreaterThan(1);
      for (const id of list) {
        const row = zooRow(id, inputs);
        expect([id, row.inputs, row.refused, row.breaks]).toEqual([id, inputs.length, 0, 0]);
        expect(row.area, id).toBeGreaterThanOrEqual(1 - 1e-9);
      }
    }
  });

  it("counts a refusal, and an unknown entry is an error", () => {
    expect(zooRow("word-spiral", zooInputs("strip", 20).slice(0, 2))).toMatchObject({ inputs: 0, refused: 2 });
    expect(() => zooRow("no-entry", [])).toThrow(RangeError);
  });
});
