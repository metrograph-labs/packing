// The standalone strategies that pack in shelves and rows.

import type { PackInput, PackOutput } from "../contract.ts";
import { raggedBreaks, raggedBreaksRefusal } from "../ragged-breaks.ts";
import { reverseFit } from "../reverse-fit.ts";
import { rowsStack, rowsStackRefusal } from "../rows-stack.ts";
import { shelfBreaks, shelfBreaksRefusal } from "../shelf-breaks.ts";
import { shelfHarmonic, type ShelfHarmonicOptions, shelfHarmonicRefusal } from "../shelf-harmonic.ts";
import { shelfFloorCeiling, shelfKnapsack, shelfSplitFit } from "../shelf-levels.ts";
import { shelfLookahead, type ShelfLookaheadOptions, shelfLookaheadRefusal } from "../shelf-lookahead.ts";
import { shelfOnline, type ShelfOnlineOptions, shelfOnlineRefusal } from "../shelf-online.ts";
import { sleatorRefusal } from "../sleator.ts";
import { assertSupported, refusal, type Strategy } from "../strategy.ts";
import { levelStrategy } from "./levels.ts";
import { BREAKS_SUPPORTS, PLAIN_SUPPORTS, refusing, wrapped } from "./shared.ts";

/** The strategy `shelf-breaks`: `shelfBreaks` of roadmap item k29. Its height is the least of all rows in the reading order. */
export const shelfBreaksStrategy: Strategy<Record<string, never>> = {
  id: "shelf-breaks",
  family: "shelf",
  catalog: [],
  supports: BREAKS_SUPPORTS,
  defaults: {},
  deterministic: true,
  pack(input: PackInput): PackOutput {
    assertSupported(shelfBreaksStrategy.supports, input);
    const reason = shelfBreaksRefusal(input);
    if (reason !== null) throw refusal(reason);
    return shelfBreaks(input).output;
  },
};

/** The strategy `shelf-online`: `shelfOnline` of roadmap item k30. Each box takes a shelf when it comes, and it does not move later. */
export const shelfOnlineStrategy: Strategy<ShelfOnlineOptions> = {
  id: "shelf-online",
  family: "shelf",
  catalog: [],
  supports: BREAKS_SUPPORTS,
  defaults: {},
  deterministic: true,
  pack(input: PackInput, options: ShelfOnlineOptions): PackOutput {
    assertSupported(shelfOnlineStrategy.supports, input);
    const reason = shelfOnlineRefusal(input);
    if (reason !== null) throw refusal(reason);
    return refusing(() => shelfOnline(input, options).output);
  },
};

/** The strategy `shelf-split-fit`: `shelfSplitFit` of roadmap item k211. The narrow boxes go into a region at the side of the wide levels. */
export const shelfSplitFitStrategy: Strategy<Record<string, never>> = /* @__PURE__ */ levelStrategy("shelf-split-fit", shelfSplitFit);

/** The strategy `shelf-floor-ceiling`: `shelfFloorCeiling` of roadmap item k211. Each level takes boxes on its floor and under its ceiling. */
export const shelfFloorCeilingStrategy: Strategy<Record<string, never>> = /* @__PURE__ */ levelStrategy("shelf-floor-ceiling", shelfFloorCeiling);

/** The strategy `shelf-knapsack`: `shelfKnapsack` of roadmap item k211. A 0-1 knapsack on the area fills each level. */
export const shelfKnapsackStrategy: Strategy<Record<string, never>> = /* @__PURE__ */ levelStrategy("shelf-knapsack", shelfKnapsack);

/** The strategy `ragged-breaks`: `raggedBreaks` of roadmap item k29. Its rows have the most even right edge. */
export const raggedBreaksStrategy: Strategy<Record<string, never>> = /* @__PURE__ */ wrapped<Record<string, never>>(
  { id: "ragged-breaks", family: "shelf", catalog: ["line-break-knuth-plass"], supports: BREAKS_SUPPORTS, defaults: {} },
  raggedBreaksRefusal,
  (input) => raggedBreaks(input).output,
);

/** The strategy `rows-stack`: `rowsStack` of roadmap item k31. A low box can have the next box of the order under it. */
export const rowsStackStrategy: Strategy<Record<string, never>> = /* @__PURE__ */ wrapped<Record<string, never>>(
  { id: "rows-stack", family: "shelf", catalog: [], supports: BREAKS_SUPPORTS, defaults: {} },
  rowsStackRefusal,
  (input) => rowsStack(input).output,
);

/** The strategy `shelf-harmonic`: `shelfHarmonic` of roadmap item k30. Each class of height and width has one open shelf. */
export const shelfHarmonicStrategy: Strategy<ShelfHarmonicOptions> = /* @__PURE__ */ wrapped<ShelfHarmonicOptions>(
  { id: "shelf-harmonic", family: "shelf", catalog: ["shelf-online-harmonic"], supports: PLAIN_SUPPORTS, defaults: {} },
  shelfHarmonicRefusal,
  (input, options) => shelfHarmonic(input, options).output,
);

/** The strategy `shelf-lookahead`: `shelfLookahead` of roadmap item k31. A row can leave a few boxes for a later row. */
export const shelfLookaheadStrategy: Strategy<ShelfLookaheadOptions> = /* @__PURE__ */ wrapped<ShelfLookaheadOptions>(
  { id: "shelf-lookahead", family: "shelf", catalog: [], supports: PLAIN_SUPPORTS, defaults: {} },
  shelfLookaheadRefusal,
  (input, options) => shelfLookahead(input, options).output,
);

/** The strategy `reverse-fit`: `reverseFit` of roadmap item k52. Its proved bound is two times the optimum. */
export const reverseFitStrategy: Strategy<Record<string, never>> = /* @__PURE__ */ wrapped<Record<string, never>>(
  { id: "reverse-fit", family: "shelf", catalog: [], supports: PLAIN_SUPPORTS, defaults: {} },
  sleatorRefusal,
  (input) => reverseFit(input),
);
