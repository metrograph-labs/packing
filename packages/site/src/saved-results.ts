// The results of each entry on the start of the compare page. The page paints them before a packer loads, and the live runs give the same
// pictures. The build puts the value of this module in the place of its code (`scripts/build-values.ts`).

import { packWith } from "@mark1russell7/packing";
import { boardInput, COMPARE_START, runAll, type SavedResult } from "./compare-model.ts";

/** This function packs the start of the page with each entry. A result has the fields that a card draws, and no time. */
function savedResults(): SavedResult[] {
  const { input } = boardInput(COMPARE_START.family, COMPARE_START.params, COMPARE_START.seed);
  return runAll(packWith, input, COMPARE_START.packSeed).map(({ output, measures, error, unsupported }) => ({
    ...(output === undefined ? {} : { output: { placements: output.placements, size: output.size, moved: output.moved } }),
    ...(measures === undefined ? {} : { measures }),
    ...(error === undefined ? {} : { error }),
    ...(unsupported === undefined ? {} : { unsupported }),
  }));
}

/** This constant lists the saved result of each entry of the start, in the order of the entries. */
export const SAVED_RESULTS: readonly SavedResult[] = savedResults();
