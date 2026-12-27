// The run of the first layout of the demo at its start. The page paints it before a packer loads, and the live run gives the same picture.
// The build puts the value of this module in the place of its code (`scripts/build-values.ts`).

import { packWith } from "@mark1russell7/packing";
import { DEMO_START, makeItems, runPacking, startSettings, type Run } from "./model.ts";

/** This function packs the start of the demo. The run has no time, because its time is the time of another computer. */
function savedRun(): Run {
  const { ms: _ms, ...run } = runPacking({ pack: packWith }, makeItems(DEMO_START.preset, DEMO_START.count, DEMO_START.seed), DEMO_START.width, startSettings()[0]);
  return run;
}

/** This constant is the saved run of the start of the demo. */
export const SAVED_RUN: Run = savedRun();
