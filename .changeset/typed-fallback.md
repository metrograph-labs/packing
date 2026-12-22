---
"@mark1russell7/packing": patch
---

The output of `force` and `relax` tells when the layout comes from the member.

- `PackOutput.fallback` is `{ from, to, reason }`: the chosen strategy, the strategy that gave the layout, and the reason.
- The reasons are `cap`, `start`, `no-layout` and `hard-breaks`.
- An output without `fallback` is the layout of the chosen strategy. The placements and the trace measures do not change.
