import { allStrategies, checkHard, columnsCssBalance, cssGridLanes, cssGridSparse, flexWrap, flexWrapGrow, gridTemplateLayout, insertionPack, justifiedRows, masonryDifferencing, measure, outputHash, packWith, raggedBreaks, rankMaxRects, reverseFit, rowsStack, shelfHarmonic, shelfLookahead, standaloneStrategies, sideAnchorsStrategy, STANDALONE_MAX_ITEMS, steinbergStrip, treemapShelf, treemapVoronoiPack, UnsupportedCell, wordSpiral, type PackInput, type PackOutput } from "@mark1russell7/packing";
import { describe, expect, it } from "vitest";
import { STANDALONE_ENTRIES } from "../bench/entries.ts";

// The standalone strategies of roadmap item k141. Made-up inputs only.

const SIDES = [4, 3, 2, 5, 1, 3, 2, 4];
const items = SIDES.map((w, i) => ({ id: `i${i}`, w, h: SIDES[(i + 3) % SIDES.length]! }));

const strip: PackInput = { container: { fixed: "width", w: 10 }, items };
const free: PackInput = { container: { fixed: "none" }, items };
const fixed: PackInput = { container: { fixed: "size", w: 16, h: 16 }, items };

const same: PackInput = { ...strip, items: SIDES.map((_, i) => ({ id: `i${i}`, w: 3, h: 2, turnable: true })) };
const sameFixed: PackInput = { ...same, container: { fixed: "size", w: 7, h: 8 } };

/** The ids of the strategies that take each input of a cell, and the input. */
const INPUTS: readonly (readonly [string, PackInput])[] = [
  ["sleator", strip],
  ["shelf-breaks", strip],
  ["shelf-online", strip],
  ["shelf-split-fit", strip],
  ["shelf-floor-ceiling", strip],
  ["shelf-knapsack", strip],
  ["corner-points", strip],
  ["extreme-points", strip],
  ["skyline-score", strip],
  ["five-block", same],
  ["five-block", sameFixed],
  ["width-reduction", free],
  ["global-place", strip],
  ["maxrects-evolved", strip],
  ["beam", strip],
  ["exact-strip", strip],
  ["binary-height", strip],
  ["learned-order", strip],
  ["learned-order", fixed],
  ["near-rects", strip],
  ["near-rects", fixed],
  ["phi-nlp", strip],
  ["phi-nlp", fixed],
  ["raster-nofit", strip],
  ["raster-nofit", fixed],
  ["masonry", free],
  ["treemap", free],
  ["flex-wrap", strip],
  ["flex-grow", strip],
  ["justified-rows", strip],
  ["ragged-breaks", strip],
  ["rows-stack", strip],
  ["shelf-harmonic", strip],
  ["shelf-lookahead", strip],
  ["rank-maxrects", strip],
  ["reverse-fit", strip],
  ["steinberg", strip],
  ["insertion", strip],
  ["grid-template", strip],
  ["treemap-shelf", free],
  ["treemap-voronoi", free],
  ["word-spiral", free],
  ["side-anchors", strip],
  ["side-anchors", fixed],
];

/** This function gives the sum of the breaks of the hard rules of an output. */
const breaks = (input: PackInput, output: PackOutput): number => Object.values(checkHard(input, output)).reduce((sum, value) => sum + value, 0);

describe("the standalone strategies", () => {
  it("are single strategies of allStrategies, and side-anchors is a composite", () => {
    const kinds = new Map(allStrategies.map((s) => [s.id, s.kind]));
    expect(standaloneStrategies.map((s) => kinds.get(s.id))).toEqual(standaloneStrategies.map(() => "single"));
    expect(kinds.get(sideAnchorsStrategy.id)).toBe("composite");
  });

  it.each(INPUTS)("%s places each item with no hard break", (id, input) => {
    const output = packWith(id, input);
    expect(output.overflow).toEqual([]);
    expect(output.placements).toHaveLength(input.items.length);
    expect(breaks(input, output)).toBe(0);
  });

  it.each(INPUTS)("%s gives the same bytes for the same seed", (id, input) => {
    expect(outputHash(packWith(id, input, undefined, 7))).toBe(outputHash(packWith(id, input, undefined, 7)));
  });

  it.each(STANDALONE_ENTRIES.map((e) => [e.id, e] as const))("the entry %s packs an input of its cell", (_, entry) => {
    const input = ["masonry", "treemap", "width-reduction", "treemap-shelf", "treemap-voronoi", "word-spiral"].includes(entry.strategy) ? free : entry.strategy === "five-block" ? same : strip;
    const output = packWith(entry.strategy, input, entry.options);
    expect(output.placements).toHaveLength(input.items.length);
    expect(breaks(input, output)).toBe(0);
  });

  it("anchors the first item at the side", () => {
    const output = packWith("side-anchors", strip, { first: { side: "left", at: 0.5 } });
    expect(output.placements.find((p) => p.id === "i0")!.x).toBe(0);
    expect(breaks(strip, output)).toBe(0);
  });

  it("gives the layout of the member with no anchor", () => {
    expect(outputHash(packWith("side-anchors", fixed))).toBe(outputHash(packWith("maxrects", fixed, { rule: "bl" })));
  });

  it("gives an UnsupportedCell for an input outside the cells", () => {
    for (const id of ["sleator", "shelf-breaks", "shelf-online", "shelf-split-fit", "shelf-floor-ceiling", "shelf-knapsack", "corner-points", "extreme-points", "skyline-score", "five-block", "global-place", "maxrects-evolved", "beam", "exact-strip", "binary-height", "learned-order", "flex-wrap", "flex-grow", "justified-rows", "ragged-breaks", "rows-stack", "shelf-harmonic", "shelf-lookahead", "rank-maxrects", "reverse-fit", "steinberg", "insertion", "grid-template"]) expect(() => packWith(id, free), id).toThrow(UnsupportedCell);
    for (const id of ["masonry", "treemap", "width-reduction", "treemap-shelf", "treemap-voronoi", "word-spiral"]) expect(() => packWith(id, strip), id).toThrow(UnsupportedCell);
  });

  it("gives an UnsupportedCell for an input that a function refuses", () => {
    const gapped: PackInput = { ...strip, gap: 1 };
    for (const id of ["sleator", "shelf-breaks", "shelf-online", "shelf-split-fit", "shelf-floor-ceiling", "shelf-knapsack", "corner-points", "extreme-points", "skyline-score", "five-block", "global-place", "beam", "exact-strip", "binary-height", "near-rects", "raster-nofit", "ragged-breaks", "rows-stack", "shelf-harmonic", "shelf-lookahead", "rank-maxrects", "reverse-fit", "steinberg", "insertion"]) expect(() => packWith(id, gapped), id).toThrow(UnsupportedCell);
    // The packer maxrects keeps a gap, so its evolved form packs this input.
    expect(packWith("maxrects-evolved", gapped).placements).toHaveLength(gapped.items.length);
  });

  it("refuses a count of items above the limit of a search", () => {
    const many: PackInput = { ...strip, items: Array.from({ length: STANDALONE_MAX_ITEMS + 1 }, (_, i) => ({ id: `m${i}`, w: 1, h: 1 })) };
    for (const id of ["binary-height", "learned-order", "near-rects", "phi-nlp", "raster-nofit"]) expect(() => packWith(id, many), id).toThrow(UnsupportedCell);
  });

  it("refuses a gap and too many items in a free container", () => {
    expect(() => packWith("width-reduction", { ...free, gap: 1 })).toThrow(UnsupportedCell);
    expect(() => packWith("width-reduction", { ...free, items: Array.from({ length: STANDALONE_MAX_ITEMS + 1 }, (_, i) => ({ id: `m${i}`, w: 1, h: 1 })) })).toThrow(UnsupportedCell);
  });

  it("packs shapes with near-rects, phi-nlp and raster-nofit", () => {
    const shapes: PackInput = { container: { fixed: "width", w: 12 }, items: [{ id: "c", w: 4, h: 4, shape: { kind: "circle", cx: 2, cy: 2, r: 2 } }, ...items.slice(0, 2)] };
    for (const id of ["near-rects", "phi-nlp", "raster-nofit"]) expect(packWith(id, shapes).placements, id).toHaveLength(3);
  });
});

describe("the strategies of the zoo (k9)", () => {
  const boxes = Array.from({ length: 24 }, (_, i) => ({ id: `z${i}`, w: 10 + ((i * 7) % 31), h: 8 + ((i * 11) % 23) }));
  const wide: PackInput = { container: { fixed: "width", w: 120 }, items: boxes };
  const open: PackInput = { container: { fixed: "none", aspect: 1 }, items: boxes };

  it.each([
    ["flex-wrap", wide, () => flexWrap(wide).output, "pack.rows.count"],
    ["flex-grow", wide, () => flexWrapGrow(wide).output, undefined],
    ["justified-rows", wide, () => justifiedRows(wide).output, "pack.rows.count"],
    ["ragged-breaks", wide, () => raggedBreaks(wide).output, undefined],
    ["rows-stack", wide, () => rowsStack(wide).output, undefined],
    ["shelf-harmonic", wide, () => shelfHarmonic(wide).output, undefined],
    ["shelf-lookahead", wide, () => shelfLookahead(wide).output, undefined],
    ["rank-maxrects", wide, () => rankMaxRects(wide).output, undefined],
    ["reverse-fit", wide, () => reverseFit(wide), undefined],
    ["steinberg", wide, () => steinbergStrip(wide), undefined],
    ["insertion", wide, () => insertionPack(wide).output, undefined],
    ["grid-template", wide, () => gridTemplateLayout(wide, { pageHeight: 90 }).output, "pack.pages.count"],
    ["treemap-shelf", open, () => treemapShelf(open), undefined],
    ["treemap-voronoi", open, () => treemapVoronoiPack(open, { seed: 3 }), "pack.cells.scale"],
    ["word-spiral", open, () => wordSpiral(open), undefined],
  ] as const)("%s gives the layout of its function, and its trace has a stage", (id, input, run, measured) => {
    const output = packWith(id, input, undefined, 3);
    const expected = run();
    expect(output.placements).toEqual(expected.placements);
    expect(output.size).toEqual(expected.size);
    expect(output.trace?.length).toBeGreaterThan(0);
    if (measured !== undefined) expect(output.trace!.at(-1)!.measures![measured]).toBeGreaterThan(0);
  });

  it.each([["differencing", masonryDifferencing], ["css-balance", columnsCssBalance], ["grid-lanes", cssGridLanes], ["grid-sparse", cssGridSparse]] as const)("the method %s of masonry gives the layout of its function", (method, run) => {
    expect(packWith("masonry", open, { method, columns: 3 }).placements).toEqual(run(open, { columns: 3 }).placements);
  });

  it("keeps the reading order of the ranks with each strategy that takes a hard order", () => {
    const ranked: PackInput = { ...wide, items: boxes.map((box, i) => ({ ...box, rank: (i * 5) % boxes.length })) };
    // The strategy shelf-online reads the items in the order of the ranks, and its shelves have the classes of height. Thus a place can break the reading order.
    const hard = standaloneStrategies.filter((s) => s.supports.order.includes("hard") && s.id !== "shelf-online" && s.supports.containerSize.includes("freeHeight")).map((s) => s.id);
    expect(hard).toEqual(["shelf-breaks", "flex-wrap", "flex-grow", "justified-rows", "ragged-breaks", "rows-stack", "grid-template"]);
    for (const id of hard) expect(measure(ranked, packWith(id, ranked))["pack.order.breaks"], id).toBe(0);
  });

  it("takes a shaped container only with the first three methods of masonry", () => {
    const disc: PackInput = { ...open, container: { fixed: "none", shape: { kind: "circle", cx: 0, cy: 0, r: 1 } } };
    for (const method of ["shortest", "lpt", "linear-partition"]) expect(packWith("masonry", disc, { method, columns: 3 }).placements, method).toHaveLength(boxes.length);
    for (const method of ["differencing", "css-balance", "grid-lanes", "grid-sparse"]) expect(() => packWith("masonry", disc, { method, columns: 3 }), method).toThrow(UnsupportedCell);
  });

  it("refuses an option out of range and too many items", () => {
    expect(() => packWith("grid-template", wide, { page: 0 })).toThrow(UnsupportedCell);
    expect(() => packWith("shelf-harmonic", wide, { classes: 1 })).toThrow(UnsupportedCell);
    const many: PackInput = { ...open, items: Array.from({ length: STANDALONE_MAX_ITEMS + 1 }, (_, i) => ({ id: `m${i}`, w: 1, h: 1 })) };
    for (const id of ["treemap-voronoi", "word-spiral"]) expect(() => packWith(id, many), id).toThrow(UnsupportedCell);
  });
});
