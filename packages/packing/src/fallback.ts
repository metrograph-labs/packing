// The typed fallback of a composite strategy (docs/PACKER.md, "The fallback"). A composite that has no good layout of its
// own gives the layout of its member. The field `fallback` of the output tells it to the host.

import type { PackFallbackReason, PackOutput } from "./contract.ts";

/**
 * This function gives the output of a member as the fallback of a strategy. `from` is the strategy and `member` is the id of its member.
 * If the member also gave a fallback, `to` is the strategy at the end of that chain. Thus `to` always names the strategy of the layout.
 */
export function asFallback(from: string, member: string, base: PackOutput, reason: PackFallbackReason): PackOutput {
  return { ...base, fallback: { from, to: base.fallback?.to ?? member, reason } };
}

/** This function gives an output without `fallback`. A strategy uses it when it changes the layout of its member, because the new layout is its own. */
export function ownLayout(output: PackOutput): PackOutput {
  if (output.fallback === undefined) return output;
  const { fallback: _fallback, ...own } = output;
  return own;
}
