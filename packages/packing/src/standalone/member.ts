// The standalone strategies that pack with another strategy of the registry inside. Thus this module reaches the registry.

import { itemAnchors } from "../anchors.ts";
import type { PackInput, PackOutput } from "../contract.ts";
import { packPhi, PHI_DEFAULT_STARTS, type PhiOptions } from "../phi-nlp.ts";
import { packSideAnchors, type SideAnchor, type SideAnchorOptions } from "../side-anchors.ts";
import { assertSupported, type PackContext, type Strategy } from "../strategy.ts";
import { assertCount, cells, refusing } from "./shared.ts";

/** The strategy `phi-nlp`: `packPhi` of roadmap item k99. It solves a nonlinear program on the phi-functions of the shapes. */
export const phiNlpStrategy: Strategy<PhiOptions> = {
  id: "phi-nlp",
  family: "phi-nlp",
  catalog: ["nest-phi"],
  supports: /* @__PURE__ */ cells({ containerSize: ["fixed", "freeHeight"], itemShape: ["rect", "polygon", "circle", "mixed"] }),
  defaults: { starts: PHI_DEFAULT_STARTS },
  deterministic: true,
  pack(input: PackInput, options: PhiOptions, context: PackContext): PackOutput {
    assertSupported(phiNlpStrategy.supports, input);
    assertCount(input);
    return refusing(() => packPhi(input, { seed: context.seed, ...options }));
  },
};

/** The options of the strategy `side-anchors`. */
export interface SideAnchorStrategyOptions extends Omit<SideAnchorOptions, "seed"> {
  /** The anchors of named items. The default is the `anchor` field of each item. */
  readonly anchors?: readonly SideAnchor[];
  /** One anchor for the first item of the input. An entry of the bench uses it, because an entry cannot name the items of each input. */
  readonly first?: Omit<SideAnchor, "id">;
}

/** The strategy `side-anchors`: `packSideAnchors` of roadmap item k110 around a member. With no anchor, it gives the layout of the member. */
export const sideAnchorsStrategy: Strategy<SideAnchorStrategyOptions> = {
  id: "side-anchors",
  family: "side-anchors",
  catalog: [],
  supports: /* @__PURE__ */ cells({ containerSize: ["fixed", "freeHeight", "freeWidth"] }),
  defaults: {},
  deterministic: true,
  pack(input: PackInput, options: SideAnchorStrategyOptions, context: PackContext): PackOutput {
    assertSupported(sideAnchorsStrategy.supports, input);
    const { anchors = itemAnchors(input), first, ...rest } = options;
    const head = input.items[0];
    const all = first === undefined || head === undefined ? anchors : [...anchors, { ...first, id: head.id }];
    return refusing(() => packSideAnchors(input, all, { seed: context.seed, ...rest }).output);
  },
};
