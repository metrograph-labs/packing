import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { cellOfSpec, checkInput, corpus, packWith, shelfOnline, toPackInput } from "@mark1russell7/packing";
import { checkHard } from "../src/check.ts";
import { corpusCover, cellOfSpec as coverCell } from "./corpus-cover.ts";
import { onlineRead } from "./online.ts";
import { parseCorpus } from "./run.ts";
import { ONLINE_COUNTS, SCALE_CORPORA, SCALE_COUNTS, SCALE_SIZES, scaleCorpusText, scaleFile } from "./scale.ts";

// The corpora pack-scale-v1 and pack-online-v1. The test reads no time.

const fileOf = (name: string) => parseCorpus(readFileSync(scaleFile(name), "utf8"), name);

describe("the corpora of each count and of the online mode", () => {
  it.each(Object.keys(SCALE_CORPORA))("%s is the output of its builder, byte for byte", (name) => {
    expect(readFileSync(scaleFile(name), "utf8")).toBe(scaleCorpusText(name));
  });

  it("has each count with each kind of sizes, and no two inputs are equal", () => {
    const file = fileOf("pack-scale-v1");
    const { inputs, manifest } = corpus(file.corpus, file.specs);
    expect(new Set(inputs.map((i) => i.hash)).size).toBe(2 * SCALE_SIZES.length * SCALE_COUNTS.length * 2);
    expect(new Set(inputs.map((i) => i.boxes.length))).toEqual(new Set(SCALE_COUNTS));
    expect(new Set(manifest.inputs.map((i) => `${i.cell.sizes} ${i.cell.count}`)).size).toBe(30);
    expect(inputs.flatMap((i) => checkInput(i))).toEqual([]);
  });

  it("fills the values of the coverage that had no input: 10k items and the mode online", () => {
    const manifests = ["pack-scale-v1", "pack-online-v1"].map((name) => ({ corpus: name, specs: SCALE_CORPORA[name]!() as never }));
    const { empty } = corpusCover(manifests, coverCell).views[0]!;
    expect(empty.filter((v) => /^(count|sizes)=|^mode=online/.test(v))).toEqual([]);
  });

  it("gives an online input the boxes of the offline input, a name of its own and the mode in its cell", () => {
    const spec = SCALE_CORPORA["pack-online-v1"]!()[0]!;
    const { mode: _mode, ...plain } = spec;
    const [online, offline] = [corpus("c", [spec]), corpus("c", [plain])];
    expect(online.inputs[0]!.boxes).toEqual(offline.inputs[0]!.boxes);
    expect(online.inputs[0]!.id).toBe("c/rect-grid.freeHeight.rect.none.identical.n10.online/s1");
    expect(online.inputs[0]!.hash).not.toBe(offline.inputs[0]!.hash);
    expect([online, offline].map((c) => c.manifest.inputs[0]!.cell.mode)).toEqual(["online", "offline"]);
    expect(online.manifest.specs[0]!.mode).toBe("online");
    expect("mode" in offline.manifest.specs[0]!).toBe(false);
    expect(cellOfSpec({ ...spec, mode: "offline" }).mode).toBe("offline");
    expect(() => corpus("c", [{ ...spec, mode: "incremental" as never }])).toThrow(RangeError);
  });

  it("packs online: the places of the first items do not change when more items arrive", () => {
    const file = fileOf("pack-online-v1");
    const small = file.specs.filter((s) => (s.params!["count"] as number) <= 100);
    for (const input of corpus(file.corpus, small).inputs.map(toPackInput)) {
      const all = shelfOnline(input).output.placements;
      const half = shelfOnline({ ...input, items: input.items.slice(0, input.items.length / 2) }).output.placements;
      expect(all.slice(0, half.length)).toEqual(half);
    }
  });

  it("gives the online shelf no refusal, and no height over its bound, up to 1000 items", () => {
    const file = fileOf("pack-online-v1");
    const inputs = corpus(file.corpus, file.specs.filter((s) => (s.params!["count"] as number) <= 1000)).inputs.map(toPackInput);
    const read = onlineRead(file.corpus, inputs);
    expect(read).toMatchObject({ inputs: SCALE_SIZES.length * (ONLINE_COUNTS.length - 1) * 3, refused: {} });
    expect([read.fits.next.over, read.fits.first.over]).toEqual([0, 0]);
  });

  it("packs 10,000 items with no break of a hard rule", () => {
    const file = fileOf("pack-scale-v1");
    const spec = file.specs.find((s) => s.params!["count"] === 10_000 && s.params!["sizes"] === "heavyTail" && s.params!["containerSize"] === "freeHeight")!;
    const input = toPackInput(corpus(file.corpus, [{ ...spec, seeds: [1] }]).inputs[0]!);
    const output = packWith("rows", input, undefined, 0);
    expect(output.placements).toHaveLength(10_000);
    expect(Object.values(checkHard(input, output))).toEqual([0, 0, 0, 0]);
  });
});
