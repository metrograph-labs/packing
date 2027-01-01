// The parts that the standalone strategies share: the cells, the refusals and the wrapper of a function. This module imports no packer.

import type { PackInput, PackOutput } from "../contract.ts";
import { assertSupported, type PackContext, refusal, type Strategy, type Supports } from "../strategy.ts";

/** The largest count of items that `binary-height`, `width-reduction`, `learned-order`, `near-rects`, `phi-nlp`, `polygon-blf`, `polygon-gls`, `raster-nofit`, `treemap-voronoi` and `word-spiral` take. Their search time grows fast with the count. */
export const STANDALONE_MAX_ITEMS = 256;

/** The cells of a rectangle strip of a fixed width, with no obstacle and no group. */
export const STRIP_SUPPORTS: Supports = {
  containerSize: ["freeHeight"],
  containerShape: ["rect"],
  obstacleMove: [],
  itemShape: ["rect"],
  rotation: ["none", "quarter"],
  order: ["free", "soft"],
  groups: ["none"],
  mode: ["offline"],
};

/** This function gives the cells of a strip with some changes. A call has the pure mark, so a bundle of `pack` drops these strategies. */
export function cells(changes: Partial<Supports>): Supports {
  return { ...STRIP_SUPPORTS, ...changes };
}

/** The cells of a free container. The columns or the frame set its size. */
export const FREE_SUPPORTS: Supports = /* @__PURE__ */ cells({ containerSize: ["freeAspect", "freeArea"] });

/**
 * This function starts a standalone function on an input. A `RangeError` of the function becomes an `UnsupportedCell`.
 * Thus the bench records a skip for an input that the function refuses, and not a failure.
 */
export function refusing<T>(run: () => T): T {
  try {
    return run();
  } catch (error) {
    if (error instanceof RangeError) throw refusal(error.message);
    throw error;
  }
}

/** This function refuses an input with more items than the search takes. */
export function assertCount(input: PackInput): void {
  if (input.items.length > STANDALONE_MAX_ITEMS) throw refusal(`the input has more than ${STANDALONE_MAX_ITEMS} items`);
}

/** The cells of `shelf-breaks`: a strip, with each order. The rows keep the reading order, so the cell `hard` holds. */
export const BREAKS_SUPPORTS: Supports = /* @__PURE__ */ cells({ rotation: ["none"], order: ["free", "soft", "hard"] });

/** This function gives an output with one more stage in its trace. A function with no trace of its own gets the telemetry of its strategy. */
export function withStage(output: PackOutput, id: string, measures: Readonly<Record<string, number>>): PackOutput {
  return { ...output, trace: [...(output.trace ?? []), { id, measures }] };
}

/**
 * This function gives a strategy around a function with a refusal and an output (roadmap item k9). The strategy refuses an input of another cell,
 * then an input that the function refuses.
 */
export function wrapped<O extends object>(
  row: { readonly id: string; readonly family: string; readonly catalog: string[]; readonly supports: Supports; readonly defaults: O },
  refuse: (input: PackInput, options: O) => string | null,
  run: (input: PackInput, options: O, seed: number) => PackOutput,
): Strategy<O> {
  const strategy: Strategy<O> = {
    ...row,
    deterministic: true,
    pack(input: PackInput, options: O, context: PackContext): PackOutput {
      assertSupported(row.supports, input);
      const reason = refuse(input, options);
      if (reason !== null) throw refusal(reason);
      return refusing(() => run(input, options, context.seed));
    },
  };
  return strategy;
}

/** The cells of a strip with no turn, in an order that is not hard. */
export const PLAIN_SUPPORTS: Supports = /* @__PURE__ */ cells({ rotation: ["none"] });

/** The cells of a free container with no turn. */
export const PLAIN_FREE_SUPPORTS: Supports = /* @__PURE__ */ cells({ containerSize: ["freeAspect", "freeArea"], rotation: ["none"] });
