// The standalone strategies that nest shapes: polygons, circles and boxes of almost one size.

import type { PackInput, PackOutput } from "../contract.ts";
import { type FrontChainOptions, frontChainRefusal, packFrontChain } from "../front-chain.ts";
import { type NearRectsOptions, packNearRects } from "../near-rects.ts";
import { packPolygonBlf, type PolygonBlfOptions } from "../polygon-blf.ts";
import { packPolygonGls, type PolygonGlsOptions } from "../polygon-gls.ts";
import { packRasterNofit, type RasterNofitOptions } from "../raster-nofit.ts";
import { assertSupported, type PackContext, refusal, type Strategy, type Supports } from "../strategy.ts";
import { assertCount, cells, refusing } from "./shared.ts";

/** The trials of the strategy `polygon-blf`: the count of the orders that it packs. */
export const POLYGON_BLF_TRIALS = 32;

/** The passes of the strategy `polygon-gls`. The function `packPolygonGls` has a higher default. */
export const POLYGON_GLS_PASSES = 100;

/** The strategy `near-rects`: `packNearRects` of roadmap item k97. It reads shapes on a grid. */
export const nearRectsStrategy: Strategy<NearRectsOptions> = {
  id: "near-rects",
  family: "near-rects",
  catalog: ["learn-super-patch"],
  supports: /* @__PURE__ */ cells({ containerSize: ["fixed", "freeHeight"], itemShape: ["rect", "polygon", "circle", "mixed"] }),
  defaults: {},
  deterministic: true,
  pack(input: PackInput, options: NearRectsOptions, context: PackContext): PackOutput {
    assertSupported(nearRectsStrategy.supports, input);
    assertCount(input);
    return refusing(() => packNearRects(input, { seed: context.seed, ...options }));
  },
};

/** The strategy `raster-nofit`: `packRasterNofit` of roadmap item k92. A fixed obstacle stays, and a locked item keeps its place. */
export const rasterNofitStrategy: Strategy<RasterNofitOptions> = {
  id: "raster-nofit",
  family: "raster-nofit",
  catalog: ["nest-raster-brkga"],
  supports: /* @__PURE__ */ cells({ containerSize: ["fixed", "freeHeight"], obstacleMove: ["fixed"], itemShape: ["rect", "polygon", "circle", "mixed"] }),
  defaults: {},
  deterministic: true,
  pack(input: PackInput, options: RasterNofitOptions, context: PackContext): PackOutput {
    assertSupported(rasterNofitStrategy.supports, input);
    assertCount(input);
    return refusing(() => packRasterNofit(input, { seed: context.seed, ...options }));
  },
};

/** The cells of the packers on no-fit polygons. A fixed obstacle stays, and a locked item keeps its place. */
const NOFIT_SUPPORTS: Supports = /* @__PURE__ */ cells({ containerSize: ["fixed", "freeHeight"], obstacleMove: ["fixed"], itemShape: ["rect", "polygon", "circle", "mixed"] });

/** The strategy `polygon-blf`: `packPolygonBlf` of roadmap item k95. Each shape goes to its lowest place, and a search changes the order. */
export const polygonBlfStrategy: Strategy<PolygonBlfOptions> = {
  id: "polygon-blf",
  family: "polygon-blf",
  catalog: ["nest-blf"],
  supports: NOFIT_SUPPORTS,
  defaults: { trials: POLYGON_BLF_TRIALS },
  deterministic: true,
  pack(input: PackInput, options: PolygonBlfOptions, context: PackContext): PackOutput {
    assertSupported(polygonBlfStrategy.supports, input);
    assertCount(input);
    return refusing(() => packPolygonBlf(input, { seed: context.seed, ...options }));
  },
};

/** The strategy `polygon-gls`: `packPolygonGls` of roadmap item k96. The strip gets shorter, and the moves with weights remove each overlap. */
export const polygonGlsStrategy: Strategy<PolygonGlsOptions> = {
  id: "polygon-gls",
  family: "polygon-gls",
  catalog: ["nest-sparrow", "nest-gls-depth"],
  supports: NOFIT_SUPPORTS,
  defaults: { passes: POLYGON_GLS_PASSES },
  deterministic: true,
  pack(input: PackInput, options: PolygonGlsOptions, context: PackContext): PackOutput {
    assertSupported(polygonGlsStrategy.supports, input);
    assertCount(input);
    return refusing(() => packPolygonGls(input, { seed: context.seed, ...options }));
  },
};

/** The strategy `front-chain`: `packFrontChain` of roadmap item k93. It packs circles into a circle, with no search. */
export const frontChainStrategy: Strategy<FrontChainOptions> = {
  id: "front-chain",
  family: "circles",
  catalog: ["circle-pack-front-chain"],
  supports: /* @__PURE__ */ cells({ containerSize: ["fixed", "freeAspect", "freeArea"], containerShape: ["circle"], itemShape: ["circle"], rotation: ["none"] }),
  defaults: { order: "radius" },
  deterministic: true,
  pack(input: PackInput, options: FrontChainOptions): PackOutput {
    assertSupported(frontChainStrategy.supports, input);
    const reason = frontChainRefusal(input);
    if (reason !== null) throw refusal(reason);
    return packFrontChain(input, options);
  },
};
