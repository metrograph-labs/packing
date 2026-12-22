---
"@mark1russell7/packing": patch
---

The stage `compact` of `packSpace` and the strategy `compact` of the registry (roadmap item k213, slice 2). After the other stages, the stage moves each free box up, left, or left and then up.

This release raises the PATCH version. Before 1.0.0, a feature raises PATCH. Each old config of `packSpace` keeps its `configId`, because the new stage is optional.

- The optional stage `compact` of `packSpace`, with the options `up`, `left` and `left-up`. A config without the stage packs as before.
- The strategy `compact`. It packs with the inner strategy of its option `strategy`, then it compacts in its option `direction`. Its option `sortOrder` gives the order of the inner strategy, so a search over orders takes a member with the stage.
- The function `compactWith`, the type `CompactDirection`, the list `COMPACT_DIRECTIONS` and the trace stage `COMPACT_STAGE` with the measure `move.compact`: the count of the boxes that moved.
- The type `CompactStrategyOptions`, the named configs `compact` and `compact-maxrects-bl`, and the bench entry `compact-maxrects-bl`.
- `configOfStrategy("compact", options)` gives the point of the inner strategy with the stage `compact`.
- The output row, the output fingerprint and the catalog entry of `compact`.
- The strategy takes each container shape that its inner strategy takes.

- A member of `portfolio`, `cell-portfolio`, `select`, `restarts` and the other composites can have the stage `compact`. Thus the counts of `spaceSize` and of the sampler grow near 4 times for each member.
