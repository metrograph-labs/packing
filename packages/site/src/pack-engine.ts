// The loads of the packers. A page opens with no packer. The first run of a strategy loads the module of its family, and a later run
// of the same family is synchronous. The modules are in `packers/`. The test `pack-engine.test.ts` holds the ids of each family.

import { packStrategy, type packFree, type PackInput, type PackOutput, type Strategy } from "@mark1russell7/packing";

/** This function packs an input with the strategy of an id, as `packWith` of the package does. */
export type Pack = (id: string, input: PackInput, options: Record<string, unknown>, seed: number) => PackOutput;

/** The search of a free width of the package. */
export type FreeSearch = typeof packFree;

/** The packers that a run uses. */
export interface PackEngine {
  pack: Pack;
  /** The search of a free width. Only the chart of the search needs it. */
  packFree?: FreeSearch;
}

/** What a run needs: the id of its strategy, and the search of a free width when the page draws the chart. */
export interface PackNeed {
  strategy: string;
  freeSearch?: boolean;
}

/** One load of packers: the ids of its strategies and its module. */
interface PackerFamily {
  ids: readonly string[];
  load: () => Promise<{ packers: readonly Strategy[] }>;
}

/** Each family of single strategies, by its name. A strategy with no family here is composite, or it runs a member. Its load is `every`. */
export const PACKER_FAMILIES: Readonly<Record<string, PackerFamily>> = {
  rows: { ids: ["rows"], load: () => import("./packers/rows.ts") },
  shelf: { ids: ["shelf"], load: () => import("./packers/shelf.ts") },
  skyline: { ids: ["skyline"], load: () => import("./packers/skyline.ts") },
  maxrects: { ids: ["maxrects"], load: () => import("./packers/maxrects.ts") },
  guillotine: { ids: ["guillotine"], load: () => import("./packers/guillotine.ts") },
  push: { ids: ["push"], load: () => import("./packers/push.ts") },
  "bottom-left": { ids: ["bottom-left", "best-fit"], load: () => import("./packers/bottom-left.ts") },
  circle: { ids: ["hole-degree", "circle-quasi-physical", "circle-threshold"], load: () => import("./packers/circle.ts") },
  shelves: {
    ids: ["shelf-breaks", "shelf-online", "shelf-split-fit", "shelf-floor-ceiling", "shelf-knapsack", "shelf-harmonic", "shelf-lookahead", "ragged-breaks", "rows-stack", "reverse-fit"],
    load: () => import("./packers/shelves.ts"),
  },
  corner: { ids: ["corner-points", "extreme-points", "skyline-score"], load: () => import("./packers/corner.ts") },
  "maxrects-more": { ids: ["maxrects-evolved", "rank-maxrects"], load: () => import("./packers/maxrects-more.ts") },
  strip: { ids: ["sleator", "five-block", "width-reduction", "beam", "exact-strip", "binary-height", "learned-order", "steinberg", "insertion"], load: () => import("./packers/strip.ts") },
  nest: { ids: ["near-rects", "raster-nofit", "polygon-blf", "polygon-gls", "front-chain"], load: () => import("./packers/nest.ts") },
  web: { ids: ["masonry", "treemap", "treemap-shelf", "treemap-voronoi", "flex-wrap", "flex-grow", "justified-rows", "grid-template", "word-spiral"], load: () => import("./packers/web.ts") },
  place: { ids: ["global-place", "legalize"], load: () => import("./packers/place.ts") },
};

/** The name of the load with each packer. */
export const EVERY_PACKER = "every";

/** This function gives the name of the load of a strategy: its family, or `every`. */
export function packerLoadOf(id: string): string {
  return Object.keys(PACKER_FAMILIES).find((name) => PACKER_FAMILIES[name]!.ids.includes(id)) ?? EVERY_PACKER;
}

/** This function imports the packers of one load. */
async function importPack(name: string): Promise<Pack> {
  const family = PACKER_FAMILIES[name];
  if (family === undefined) return (await import("./packers/every.ts")).packWith;
  const { packers } = await family.load();
  const byId = new Map(packers.map((s) => [s.id, s]));
  return (id, input, options, seed) => {
    const strategy = byId.get(id);
    if (strategy === undefined) throw new RangeError(`The packers of "${name}" have no strategy "${id}".`);
    return packStrategy(strategy, input, options, seed);
  };
}

/**
 * One load that starts at its first use. `value` is empty until the load ends. A load that fails starts again at the next use.
 * The performance timeline gets the measure `packer:<name>`, with the time from the start of the load to its end.
 */
class LazyLoad<T> {
  value: T | undefined;
  #pending: Promise<T> | undefined;
  readonly #name: string;
  readonly #load: () => Promise<T>;

  constructor(name: string, load: () => Promise<T>) {
    this.#name = name;
    this.#load = load;
  }

  get(): Promise<T> {
    this.#pending ??= this.#start();
    return this.#pending;
  }

  async #start(): Promise<T> {
    const start = performance.now();
    try {
      this.value = await this.#load();
      performance.measure(`packer:${this.#name}`, { start, end: performance.now() });
      return this.value;
    } catch (e) {
      this.#pending = undefined;
      throw e;
    }
  }
}

/** The loads of one page. */
export interface PackerLoads {
  /** This function gives the engine of a run when each of its loads ended. Else it gives nothing, and it starts no load. */
  ready(need: PackNeed): PackEngine | undefined;
  /** This function starts the loads of a run that did not start, and it gives the engine at their end. */
  load(need: PackNeed): Promise<PackEngine>;
}

/** This function makes the loads of a page. A test gives its own imports. */
export function createPackerLoads(importOf: (name: string) => Promise<Pack> = importPack, importFree: () => Promise<FreeSearch> = async () => (await import("./packers/free-width.ts")).packFree): PackerLoads {
  const loads = new Map<string, LazyLoad<Pack>>();
  const free = new LazyLoad("free-width", importFree);
  const loadOf = (id: string): LazyLoad<Pack> => {
    const name = packerLoadOf(id);
    let load = loads.get(name);
    if (load === undefined) loads.set(name, (load = new LazyLoad(name, () => importOf(name))));
    return load;
  };
  return {
    ready(need) {
      const pack = loadOf(need.strategy).value;
      if (pack === undefined) return undefined;
      if (need.freeSearch !== true) return { pack };
      return free.value === undefined ? undefined : { pack, packFree: free.value };
    },
    async load(need) {
      const [pack, packFree] = await Promise.all([loadOf(need.strategy).get(), need.freeSearch === true ? free.get() : undefined]);
      return packFree === undefined ? { pack } : { pack, packFree };
    },
  };
}
