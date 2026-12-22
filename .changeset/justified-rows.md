---
"@mark1russell7/packing": patch
---

The justified rows of the catalog (roadmap item k28). Each row is scaled to the width of the strip, and each box keeps its ratio. A box scales only in the bounds of its `resize`.

This release raises the PATCH version, because it adds exports and changes no export. Before 1.0.0, a new feature raises PATCH.

- The function `justifiedRows` with the methods `greedy`, `linear-partition` and `line-break`, and the option `targetHeight`. A placement has `w` and `h` when its box has a new size.
- The function `justifiedRowsRefusal`, the list `JUSTIFIED_METHODS`, and the types `JustifiedMethod`, `JustifiedRowsOptions` and `JustifiedRowsResult`.
- `@mark1russell7/rigor-statistics` is now a dependency, because the target height takes its `median`. The other strategies give the same layouts.
