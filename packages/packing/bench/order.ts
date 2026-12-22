// The builder of the corpus `pack-order-v1` of roadmap item k181: inputs with a rank on each item, at the counts where a
// strategy can move the order. The file `bench/corpora/pack-order-v1.json` is its output. A test compares the file with
// the builder. `bench/order-power.ts` reads how many inputs the order measure needs.
//
//   node bench/order.ts            writes the file
//   node bench/order.ts --check    exits with the code 1 when the file is not the output of the builder

import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { corpus, toPackInput, type CorpusSpec } from "@mark1russell7/packing";
import { CORPUS_MANIFEST_SCHEMA, corpusManifestText, type DeclaredClaim } from "@mark1russell7/layout-contract";
import { declaredCounts } from "./claims.ts";

/** The name of the corpus. */
export const ORDER_CORPUS = "pack-order-v1";

/** The file of the corpus. */
export const ORDER_FILE: string = join(import.meta.dirname, "corpora", `${ORDER_CORPUS}.json`);

/** The count of the seeds of each spec. With 16 specs, the corpus has 1200 inputs. */
export const ORDER_SEEDS = 75;

/** The containers with a fixed width. The results page counts a fill win on them, and `pack-free-v1` has the free containers. */
const CONTAINERS = ["fixed", "freeHeight"];

/** The size distributions. `identical` is not here: its items have one size, so no change of the order moves the measure. */
const SIZES = ["uniform", "heavyTail", "bimodal", "extremeAspect"];

/** The counts. At 100 items, the 16 tries of the shuffle control find no better layout, so each difference is 0. */
const COUNTS = [10, 30];

/** This function gives the specs of the corpus: `rect-grid` version 2 with the order `soft`, for each container, distribution and count. */
export function orderSpecs(): CorpusSpec[] {
  const seeds = Array.from({ length: ORDER_SEEDS }, (_, i) => i + 1);
  return CONTAINERS.flatMap((containerSize) =>
    SIZES.flatMap((sizes) => COUNTS.map((count) => ({ generator: "rect-grid", version: 2, params: { containerSize, containerShape: "rect", sizes, order: "soft", count }, seeds }))),
  );
}

/** This function gives the claim `declared` of the corpus. Each property with fewer inputs than `minCount` is in `thin`. */
export function orderClaim(specs: readonly CorpusSpec[] = orderSpecs()): DeclaredClaim {
  const counts = declaredCounts(corpus(ORDER_CORPUS, specs).inputs.map(toPackInput));
  const minCount = 10;
  return { minCount, thin: Object.keys(counts).filter((id) => counts[id]! < minCount), counts };
}

/** This function gives the text of the corpus file: one spec on each line. */
export function orderCorpusText(): string {
  const specs = orderSpecs();
  return corpusManifestText({ schema: CORPUS_MANIFEST_SCHEMA, corpus: ORDER_CORPUS, claims: { declared: orderClaim(specs) }, specs });
}

if (import.meta.main) {
  const text = orderCorpusText();
  if (process.argv.includes("--check")) {
    if (readFileSync(ORDER_FILE, "utf8") !== text) {
      console.error(`${ORDER_FILE} is not the output of the builder. Start node bench/order.ts.`);
      process.exitCode = 1;
    }
  } else {
    writeFileSync(ORDER_FILE, text);
    console.log(`${ORDER_FILE}: ${orderSpecs().length} specs`);
  }
}
