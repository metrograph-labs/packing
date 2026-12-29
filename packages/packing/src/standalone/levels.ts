// The strategy around a strip packer of roadmap item k211. The level packers and the corner packers share it.

import type { PackInput, PackOutput } from "../contract.ts";
import { shelfLevelsRefusal } from "../shelf-levels.ts";
import { assertSupported, refusal, type Strategy } from "../strategy.ts";
import { refusing, STRIP_SUPPORTS } from "./shared.ts";

/**
 * This function gives a strategy for a strip packer of roadmap item k211. Each one takes the cells of `sleator`.
 * The level packers have the family `shelf`, and the packers of `corner-places.ts` have their own families and catalog rows.
 */
export function levelStrategy(id: string, pack: (input: PackInput) => { readonly output: PackOutput }, family = "shelf", catalog: string[] = []): Strategy<Record<string, never>> {
  const strategy: Strategy<Record<string, never>> = {
    id,
    family,
    catalog,
    supports: STRIP_SUPPORTS,
    defaults: {},
    deterministic: true,
    pack(input: PackInput): PackOutput {
      assertSupported(strategy.supports, input);
      const reason = shelfLevelsRefusal(input);
      if (reason !== null) throw refusal(reason);
      return refusing(() => pack(input).output);
    },
  };
  return strategy;
}
