import { readdirSync, readFileSync } from "node:fs";
import * as api from "@mark1russell7/packing";
import { describe, expect, it } from "vitest";
import { ENTRIES } from "../bench/entries.ts";
import { OUTSIDE_ENTRIES } from "../bench/outside-entries.ts";
import { composites, shapeStrategies, strategies } from "./registry.ts";
import { allStrategies, strategy } from "./strategy-list.ts";
import { sideAnchorsStrategy, standaloneStrategies } from "./standalone-strategies.ts";

const isStrategy = (value: unknown): value is { id: string } => {
  const s = value as { id?: unknown; supports?: unknown; pack?: unknown } | null;
  return typeof s === "object" && s !== null && typeof s.id === "string" && typeof s.supports === "object" && typeof s.pack === "function";
};

/** This function loads each source module and gives the id of each strategy that a module exports, alone or in a list. */
async function exportedIds(): Promise<Map<string, string>> {
  const found = new Map<string, string>();
  const dir = new URL("./", import.meta.url);
  for (const name of readdirSync(dir).filter((f) => f.endsWith(".ts") && !f.endsWith(".test.ts") && !f.endsWith(".d.ts"))) {
    const module = (await import(`./${name}`)) as Record<string, unknown>;
    for (const value of Object.values(module)) {
      for (const item of Array.isArray(value) ? value : [value]) if (isStrategy(item)) found.set(item.id, name);
    }
  }
  return found;
}

/** Each exported function that a strategy of the registry wraps, with the id of that strategy. */
const WRAPPED: Readonly<Record<string, string>> = {
  packFiveBlock: "five-block",
  packWidthReduction: "width-reduction",
  packGlobalPlace: "global-place",
  packMaxRectsEvolved: "maxrects-evolved",
  beamStrip: "beam",
  columnsLinearPartition: "masonry",
  exactStrip: "exact-strip",
  masonryLpt: "masonry",
  masonryShortest: "masonry",
  packBinaryHeight: "binary-height",
  packGuillotine: "guillotine",
  packLearnedOrder: "learned-order",
  packMaxRects: "maxrects",
  packNearRects: "near-rects",
  packPhi: "phi-nlp",
  packPortfolio: "portfolio",
  packRasterNofit: "raster-nofit",
  packRows: "rows",
  packShelf: "shelf",
  packSideAnchors: "side-anchors",
  packSkyline: "skyline",
  shelfBreaks: "shelf-breaks",
  shelfOnline: "shelf-online",
  shelfSplitFit: "shelf-split-fit",
  shelfFloorCeiling: "shelf-floor-ceiling",
  shelfKnapsack: "shelf-knapsack",
  cornerPoints: "corner-points",
  extremePoints: "extreme-points",
  skylineScore: "skyline-score",
  compactWith: "compact",
  sleatorStrip: "sleator",
  treemapPack: "treemap",
  packPolygonBlf: "polygon-blf",
  packPolygonGls: "polygon-gls",
  packFrontChain: "front-chain",
  legalizeNear: "legalize",
  flexWrap: "flex-wrap",
  flexWrapGrow: "flex-grow",
  justifiedRows: "justified-rows",
  raggedBreaks: "ragged-breaks",
  rowsStack: "rows-stack",
  shelfHarmonic: "shelf-harmonic",
  shelfLookahead: "shelf-lookahead",
  rankMaxRects: "rank-maxrects",
  reverseFit: "reverse-fit",
  steinbergStrip: "steinberg",
  insertionPack: "insertion",
  gridTemplateLayout: "grid-template",
  treemapShelf: "treemap-shelf",
  treemapVoronoiPack: "treemap-voronoi",
  wordSpiral: "word-spiral",
  masonryDifferencing: "masonry",
  columnsCssBalance: "masonry",
  cssGridLanes: "masonry",
  cssGridSparse: "masonry",
};

/** Each exported function that gives a layout and is not a strategy, with the reason. */
const NOT_STRATEGIES: Readonly<Record<string, string>> = {
  compactLeft: "It moves the boxes of an output, and it packs no input alone.",
  compactUp: "It moves the boxes of an output, and it packs no input alone.",
  cssGridDense: "It differs from cssGridSparse only with a width of the columns below the widest box. That width is a choice of the caller.",
  dynamicPack: "It needs the layout before the change, and an input alone does not have it.",
  exactNest: "It is an exact search for few polygons on a grid of dots. It is the baseline of the shape packs in the bench.",
  exactStripTwoStep: "It is the second exact search. It checks the proofs of exactStrip in the bench.",
  nofitOutput: "It is the last step of packPolygonBlf and packPolygonGls, and the package does not export it.",
  forceOutput: "It is the inner pass of the strategy force, and the package does not export it.",
  insideInset: "It moves an output inside the inset of the walls, and it packs no input alone.",
  masonryMultiSpan: "It differs from masonryShortest only with a width of the columns below the widest box. That width is a choice of the caller.",
  outputOf: "It turns the result of the strategy binary-height into an output, and the package does not export it.",
  overlapMinOutput: "It is the inner pass of the strategy overlap-min, and the package does not export it.",
  packAssigned: "It packs the parts of a split with a strategy of the caller, after an assignment gave the items to the parts.",
  packComponents: "It packs the parts of a drawn graph, and its input is not a `PackInput`.",
  packConfig: "It packs a point of packSpace, so it reads each strategy.",
  packDefault: "It packs with the default strategy of the registry.",
  packFrames: "It packs with a strategy of the registry by id, and gives the frames of the run.",
  packFree: "It searches the width around the strategy of an option.",
  packGroups: "It packs each group with a strategy, from the inside to the outside.",
  packGroupsRefusal: "It gives the reason of a refusal, and it gives no layout.",
  packMovable: "It packs with maxrects or with a function of the caller, for many sets of the obstacle moves.",
  packMovableRefusal: "It gives the reason of a refusal, and it gives no layout.",
  packParts: "It packs the parts of a split, each with a strategy of the caller.",
  packRun: "It runs the pack function of the caller with a seed and a callback of the frames.",
  packStrategy: "It packs with a strategy object of the caller.",
  packWith: "It packs with a strategy of the registry by id.",
  packWork: "It is a measure of an output, and it gives no layout.",
  readFrame: "It reads the output from the rectangles of a frame, and it packs nothing.",
  mechanicOutput: "It is one pass of the stage refine. It changes an output, and the package does not export it.",
  refineWith: "It is the stage refine of packSpace. It changes an output, and it packs no input alone.",
  relaxOutput: "It is the inner pass of the strategy relax, and the package does not export it.",
  spatialShelf: "It needs a place for each box from the caller, and an input alone does not have it.",
  sweepSearch: "It is a size search that a strategy uses.",
  viaAxes: "It turns the axes around a strategy.",
  withOverflowReasons: "It writes the reason of each overflow into an output, and it packs nothing.",
};

/** This function gives each exported function that gives a layout: a function of an input with an output, or a function with a `pack` name. */
function layoutFunctions(): string[] {
  const found = new Set(Object.entries(api).filter(([name, value]) => typeof value === "function" && /^pack[A-Z]/.test(name)).map(([name]) => name));
  const dir = new URL("./", import.meta.url);
  for (const name of readdirSync(dir).filter((f) => f.endsWith(".ts") && !f.endsWith(".test.ts") && !f.endsWith(".d.ts"))) {
    const source = readFileSync(new URL(name, dir), "utf8");
    for (const match of source.matchAll(/^export function (\w+)(?:<[^>]*>)?\(input: PackInput\b.*\): (?:PackOutput|\w+Result)\b/gm)) found.add(match[1]!);
  }
  return [...found].sort();
}

describe("allStrategies", () => {
  it("has each strategy of the lists once", () => {
    const ids = allStrategies.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect([...ids].sort()).toEqual([...strategies, ...standaloneStrategies, ...shapeStrategies, ...composites, sideAnchorsStrategy].map((s) => s.id).sort());
  });

  it("gives each list its kind", () => {
    const kinds = new Map(allStrategies.map((s) => [s.id, s.kind]));
    expect(strategies.every((s) => kinds.get(s.id) === "single")).toBe(true);
    expect(shapeStrategies.every((s) => kinds.get(s.id) === "shape")).toBe(true);
    expect(composites.every((s) => kinds.get(s.id) === "composite")).toBe(true);
  });

  it("gives the supports and the family of the strategy", () => {
    for (const listing of allStrategies) {
      const own = strategy(listing.id);
      expect(listing.supports).toBe(own.supports);
      expect(listing.family).toBe(own.family);
      expect(listing.deterministic).toBe(own.deterministic);
    }
  });

  it("lists each strategy that a source module exports", async () => {
    const listed = new Set(allStrategies.map((s) => s.id));
    const found = await exportedIds();
    expect([...found.keys()].filter((id) => !listed.has(id))).toEqual([]);
    expect(found.has("hole-degree")).toBe(true);
  });

  it("lists each function that gives a layout, or tells why the function is not a strategy", () => {
    const listed = new Set(allStrategies.map((s) => s.id));
    const unknown = layoutFunctions().filter((name) => WRAPPED[name] === undefined && NOT_STRATEGIES[name] === undefined);
    expect(unknown, "Add a strategy to the registry, or add the function to NOT_STRATEGIES with its reason.").toEqual([]);
    expect(Object.entries(WRAPPED).filter(([, id]) => !listed.has(id))).toEqual([]);
    // The scan of the sources finds functions with no `pack` name. A broken pattern finds none, and the gate then passes for each new function.
    expect(layoutFunctions()).toEqual(expect.arrayContaining(["compactUp", "masonryLpt", "sleatorStrip"]));
  });

  it("has a bench entry for each rectangle strategy", () => {
    const entered = new Set(ENTRIES.map((e) => e.strategy));
    // The corpora of the bench have no circle items in a circle container. The bench of circles packs such a strategy.
    const shapeOnly = new Set(allStrategies.filter((s) => !(strategy(s.id).supports.itemShape as readonly string[]).includes("rect")).map((s) => s.id));
    expect(allStrategies.filter((s) => !entered.has(s.id) && !shapeOnly.has(s.id)).map((s) => s.id)).toEqual([]);
  });

  it("gives each strategy with no bench entry a reason and its own benchmark", () => {
    const entered = new Set(ENTRIES.map((e) => e.strategy));
    // A new strategy with no entry needs a row here, and a strategy that gets an entry leaves the list.
    expect(OUTSIDE_ENTRIES.map((o) => o.strategy)).toEqual(
      allStrategies
        .map((s) => s.id)
        .filter((id) => !entered.has(id))
        .sort(),
    );
    const doc = readFileSync(new URL("../../../docs/BENCH.md", import.meta.url), "utf8");
    for (const o of OUTSIDE_ENTRIES) {
      const kinds = strategy(o.strategy).supports.itemShape as readonly string[];
      expect(kinds, o.strategy).toEqual(["circle"]);
      // The script names the strategy or its function, and the doc has the section of its values.
      const script = readFileSync(new URL(`../${o.script}`, import.meta.url), "utf8");
      expect(script.includes(`"${o.strategy}"`) || Object.keys(WRAPPED).some((f) => WRAPPED[f] === o.strategy && script.includes(`${f}(`)), o.strategy).toBe(true);
      expect(doc, o.strategy).toContain(`\n## ${o.section}\n`);
    }
  });

  it("lists the strategy of each bench entry", () => {
    const listed = new Set(allStrategies.map((s) => s.id));
    expect(ENTRIES.map((e) => e.strategy).filter((id) => !listed.has(id))).toEqual([]);
  });

  it("refuses an id that it does not have", () => {
    expect(() => strategy("no-such-strategy")).toThrow(RangeError);
  });
});
