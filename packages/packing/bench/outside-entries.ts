// The strategies of the registry with no entry on the corpora of the benchmark (`docs/BENCH.md`, "The count of the measured entries").
// The corpora have only rectangles, so a strategy of circles has no row there. The coverage page gives each one with its reason and its own benchmark.
// This module imports nothing, because a page of the site loads it.

/** One strategy with no entry on the corpora. */
export interface OutsideEntry {
  readonly strategy: string;
  /** The reason that the corpora do not measure the strategy. */
  readonly because: string;
  /** The script of `packages/packing/` that measures the strategy. */
  readonly script: string;
  /** The title of the section of `docs/BENCH.md` that has the measured values. */
  readonly section: string;
}

const LITERATURE = "Circles in a circle against the literature";

/** The strategies of the registry with no entry on the corpora, each with its reason and its own benchmark. */
export const OUTSIDE_ENTRIES: readonly OutsideEntry[] = Object.freeze([
  { strategy: "circle-quasi-physical", because: "It packs only circles", script: "bench/circles.ts", section: LITERATURE },
  { strategy: "circle-threshold", because: "It packs only circles", script: "bench/circles.ts", section: LITERATURE },
  { strategy: "front-chain", because: "It packs only circles", script: "bench/front-chain.ts", section: "The front chain" },
  { strategy: "hole-degree", because: "It packs only circles", script: "bench/circles.ts", section: LITERATURE },
]);
