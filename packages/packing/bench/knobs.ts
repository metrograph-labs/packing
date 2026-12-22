// The builder of the corpus `pack-knobs-v1` of roadmap item k65: a margin axis and a gap axis over 11 kinds of inputs. The
// file `bench/corpora/pack-knobs-v1.json` is its output. A test compares the file with the builder.
//
//   node bench/knobs.ts            writes the file
//   node bench/knobs.ts --check    exits with the code 1 when the file is not the output of the builder

import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { corpus, toPackInput, type CorpusSpec } from "@mark1russell7/packing";
import { CORPUS_MANIFEST_SCHEMA, corpusManifestText, type DeclaredClaim } from "@mark1russell7/layout-contract";
import { declaredCounts } from "./claims.ts";

/** The name of the corpus. */
export const KNOBS_CORPUS = "pack-knobs-v1";

/** The file of the corpus. */
export const KNOBS_FILE: string = join(import.meta.dirname, "corpora", `${KNOBS_CORPUS}.json`);

/** The margins of the axis. The boxes are 26 to 320 wide, so 8 is a usual margin and 24 is a large one. */
export const MARGINS: readonly number[] = Object.freeze([0, 8, 24]);

/** The gaps of the axis. */
export const GAPS: readonly number[] = Object.freeze([0, 8, 24]);

/** The seeds of each spec. The specs with one seed and different knobs have the same boxes, so they are pairs. */
export const KNOBS_SEEDS: readonly number[] = Object.freeze([1, 2, 3, 4]);

/** The kinds of inputs: a generator, its version and its parameters. */
const KINDS: readonly Pick<CorpusSpec, "generator" | "version" | "params">[] = [
  ...["fixed", "freeHeight"].flatMap((containerSize) =>
    ["none", "scattered"].flatMap((obstacles) =>
      [10, 100].map((count) => ({ generator: "rect-grid", version: 1, params: { containerSize, containerShape: "rect", obstacles, sizes: "uniform", count } })),
    ),
  ),
  ...["gallery", "dashboard", "cards"].map((generator) => ({ generator, version: 1, params: { containerSize: "freeHeight", count: 30 } })),
];

/** This function gives the specs of the corpus: each kind with each margin and each gap. The spec with 0 and 0 is the base of its pairs. */
export function knobsSpecs(): CorpusSpec[] {
  return KINDS.flatMap((kind) => MARGINS.flatMap((margin) => GAPS.map((gap) => ({ ...kind, knobs: { margin, gap }, seeds: KNOBS_SEEDS }))));
}

/** This function gives the claim `declared` of the corpus. Each property with fewer inputs than `minCount` is in `thin`. */
export function knobsClaim(specs: readonly CorpusSpec[] = knobsSpecs()): DeclaredClaim {
  const counts = declaredCounts(corpus(KNOBS_CORPUS, specs).inputs.map(toPackInput));
  const minCount = 10;
  return { minCount, thin: Object.keys(counts).filter((id) => counts[id]! < minCount), counts };
}

/** This function gives the text of the corpus file: one spec on each line. */
export function knobsCorpusText(): string {
  const specs = knobsSpecs();
  return corpusManifestText({ schema: CORPUS_MANIFEST_SCHEMA, corpus: KNOBS_CORPUS, claims: { declared: knobsClaim(specs) }, specs });
}

if (import.meta.main) {
  const text = knobsCorpusText();
  if (process.argv.includes("--check")) {
    if (readFileSync(KNOBS_FILE, "utf8") !== text) {
      console.error(`${KNOBS_FILE} is not the output of the builder. Start node bench/knobs.ts.`);
      process.exitCode = 1;
    }
  } else {
    writeFileSync(KNOBS_FILE, text);
    console.log(`${KNOBS_FILE}: ${knobsSpecs().length} specs`);
  }
}
