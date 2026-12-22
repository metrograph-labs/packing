---
"@mark1russell7/packing": patch
---

An item can have an `anchor`, and `checkHard` counts the hard rule `anchor-kept`.

- `AnchoredItem` is an `Item` with an `anchor`: a side, and `at` or `offset`.
- `packSideAnchors(input)` and the strategy `side-anchors` read the anchors of the items. A list of anchors takes their place.
- `checkHard` gives `anchor-kept` only for an input with an anchor. The counts of each other input do not change.
