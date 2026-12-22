import { EPS } from "@mark1russell7/layout-contract";
import { checkHard, marginOf, type PackHard, type PackInput, type PackOutput } from "../src/index.ts";

/** The hard rules of an output, and the count of the overflow items that a free side has room for. */
export type HardRead = PackHard & { "free-overflow": number };

/** The `HardRead` of an output with no break. */
export const NO_BREAKS: HardRead = { "no-overlap": 0, "in-container": 0, "locked-kept": 0, complete: 0, "free-overflow": 0 };

/**
 * This function gives the ids of the overflow that a free side has room for. `checkHard` does not count them, because its
 * rule `complete` accepts each item of the overflow. A container with a fixed size gives no id.
 *
 * A container with a free side takes each item, with one exception. An item can be larger than the fixed side less the
 * two insets. The size of an item has its margins. A turnable item has two sizes, and the smaller side counts.
 */
export function freeOverflow(input: PackInput, output: PackOutput): string[] {
  const { fixed, w = Infinity, h = Infinity, inset = 0 } = input.container;
  if (fixed === "size") return [];
  const items = new Map(input.items.map((i) => [i.id, i]));
  return output.overflow.filter((id) => {
    const item = items.get(id);
    if (item === undefined || fixed === "none") return true;
    const m = marginOf(item);
    const iw = item.w + m.left + m.right;
    const ih = item.h + m.top + m.bottom;
    const side = item.turnable === true ? Math.min(iw, ih) : fixed === "width" ? iw : ih;
    return side <= (fixed === "width" ? w : h) - 2 * inset + EPS;
  });
}

/** This function reads the hard rules of an output, with the overflow of a free side. */
export function readHard(input: PackInput, output: PackOutput): HardRead {
  return { ...checkHard(input, output), "free-overflow": freeOverflow(input, output).length };
}
