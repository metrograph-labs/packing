// The builder of two corpora of roadmap item k228. The corpus `pack-scale-v1` has each count from 1 to 10,000 with each kind of sizes.
// The corpus `pack-online-v1` has inputs whose items arrive one at a time. The files in `bench/corpora` are its output, and a test compares them.
//
//   node bench/scale.ts            writes the two files
//   node bench/scale.ts --check    exits with the code 1 when a file is not the output of the builder

import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { corpus, toPackInput, type CorpusSpec } from "@mark1russell7/packing";
import { CORPUS_MANIFEST_SCHEMA, corpusManifestText, type DeclaredClaim } from "@mark1russell7/layout-contract";
import { declaredCounts } from "./claims.ts";

/** The kinds of sizes of the two corpora: each value of the dimension `sizes`. */
export const SCALE_SIZES: readonly string[] = Object.freeze(["identical", "nearIdentical", "uniform", "heavyTail", "bimodal", "extremeAspect"]);

/** The counts of `pack-scale-v1`: each value of the dimension `count`. */
export const SCALE_COUNTS: readonly number[] = Object.freeze([1, 10, 100, 1000, 10_000]);

/** The counts of `pack-online-v1`. One item gives no order, so the count 1 is not here. */
export const ONLINE_COUNTS: readonly number[] = Object.freeze([10, 100, 1000, 10_000]);

/** The specs of each corpus, by its name. */
export const SCALE_CORPORA: Readonly<Record<string, () => CorpusSpec[]>> = Object.freeze({
  "pack-scale-v1": () => specs(["fixed", "freeHeight"], SCALE_COUNTS, [1, 2]),
  // An online strip has a fixed width and a free height, as in the literature.
  "pack-online-v1": () => specs(["freeHeight"], ONLINE_COUNTS, [1, 2, 3]).map((spec) => ({ ...spec, mode: "online" as const })),
});

/** This function gives the specs of `rect-grid` with no obstacles: each container with each kind of sizes and each count. */
function specs(containers: readonly string[], counts: readonly number[], seeds: readonly number[]): CorpusSpec[] {
  return containers.flatMap((containerSize) =>
    SCALE_SIZES.flatMap((sizes) =>
      counts.map((count) => ({ generator: "rect-grid", version: 1, params: { containerSize, containerShape: "rect", obstacles: "none", sizes, count }, seeds })),
    ),
  );
}

/** This function gives the file of a corpus. */
export const scaleFile = (name: string): string => join(import.meta.dirname, "corpora", `${name}.json`);

/** This function gives the text of a corpus file: one spec on each line, and the claim `declared`. A property with fewer inputs than 10 is in `thin`. */
export function scaleCorpusText(name: string): string {
  const list = SCALE_CORPORA[name]!();
  const counts = declaredCounts(corpus(name, list).inputs.map(toPackInput));
  const minCount = 10;
  const declared: DeclaredClaim = { minCount, thin: Object.keys(counts).filter((id) => counts[id]! < minCount), counts };
  return corpusManifestText({ schema: CORPUS_MANIFEST_SCHEMA, corpus: name, claims: { declared }, specs: list });
}

if (import.meta.main) {
  for (const name of Object.keys(SCALE_CORPORA)) {
    const text = scaleCorpusText(name);
    if (!process.argv.includes("--check")) writeFileSync(scaleFile(name), text);
    else if (readFileSync(scaleFile(name), "utf8") !== text) {
      console.error(`${scaleFile(name)} is not the output of the builder. Start node bench/scale.ts.`);
      process.exitCode = 1;
    }
  }
}
