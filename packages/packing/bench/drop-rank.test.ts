import { checkHard, measure, outputHash, packWith, UnsupportedCell, type PackInput } from "@mark1russell7/packing";
import { describe, expect, it } from "vitest";
import { benchEntry, benchPack, benchStrategy, isControl } from "./controls.ts";
import { DROP_RANK_ENTRIES, dropRank, withoutRanks } from "./drop-rank.ts";
import { screenInputs } from "./halving.ts";

const SIZES = [[40, 30], [40, 30], [25, 60], [70, 20], [40, 10], [15, 15]] as const;
/** This function gives an input with a rank on each box, against the order of the list. */
const ranked = (container: PackInput["container"]): PackInput => ({
  container,
  gap: 4,
  items: SIZES.map(([w, h], i) => ({ id: `b${i}`, w, h, rank: SIZES.length - i })),
});
const strip = ranked({ fixed: "width", w: 120 });

describe("drop-rank", () => {
  it("packs each input that its base refuses only for the ranks", () => {
    expect(DROP_RANK_ENTRIES.map((e) => e.id)).toEqual(["drop-rank-best-fit", "drop-rank-best-fit-tall", "drop-rank-best-fit-short"]);
    for (const { id, base, strategy, options } of DROP_RANK_ENTRIES) {
      const inner = benchEntry(base!);
      for (const input of [strip, ranked({ fixed: "size", w: 120, h: 200 }), ranked({ fixed: "none", aspect: 1 })]) {
        expect(() => packWith(inner.strategy, input, inner.options), base).toThrow(UnsupportedCell);
        const output = benchPack(strategy, input, options);
        expect(Object.values(checkHard(input, output)).every((v) => v === 0), id).toBe(true);
        expect(output.overflow).toEqual([]);
        expect(output.trace?.at(-1)).toEqual({ id: "drop-rank", measures: { "move.dropRank": SIZES.length } });
        // The output is the output of the base on the same boxes with no rank
        expect(outputHash(output)).toBe(outputHash(packWith(inner.strategy, withoutRanks(input), inner.options)));
      }
    }
  });

  it("breaks a tie of two equal boxes by the rank, and the record still reads the ranks", () => {
    const equal = strip.items.slice(0, 2);
    const two: PackInput = { ...strip, items: equal };
    const first = benchPack("drop-rank", two).placements.toSorted((a, b) => a.x - b.x || a.y - b.y)[0]!;
    expect(first.id).toBe("b1");
    expect(measure(two, benchPack("drop-rank", two))["pack.order.inversions"]).toBe(0);
    expect(measure(strip, benchPack("drop-rank", strip))["pack.order.inversions"]).toBeGreaterThan(0);
  });

  it("changes nothing on an input with no rank, and refuses the links", () => {
    const { items, ...rest } = strip;
    const plain: PackInput = { ...rest, items: items.map(({ rank: _rank, ...item }) => item) };
    expect(outputHash(benchPack("drop-rank", plain))).toBe(outputHash(packWith("best-fit", plain)));
    expect(() => benchPack("drop-rank", { ...strip, links: [{ a: 0, b: 1 }] })).toThrow(RangeError);
  });

  it("is a strategy of the bench only, and it is not a control", () => {
    expect(benchStrategy("drop-rank")).toBe(dropRank);
    expect(isControl("drop-rank")).toBe(false);
    expect(() => packWith("drop-rank", strip)).toThrow(RangeError);
  });

  it("packs each ranked input of pack-free-v1 with 10 boxes, with 0 hard breaks", () => {
    const inputs = screenInputs("pack-free-v1", Number.POSITIVE_INFINITY, 1).filter((f) => f.nodes === 10 && f.input.items.some((item) => item.rank !== undefined));
    expect(inputs.length).toBe(180);
    for (const { id, input, seed } of inputs) {
      const output = benchPack("drop-rank", input, undefined, seed);
      expect(Object.values(checkHard(input, output)).every((v) => v === 0), id).toBe(true);
    }
  });
});
