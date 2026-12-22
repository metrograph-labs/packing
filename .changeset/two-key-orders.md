---
"@mark1russell7/packing": minor
---

The orders `height-width-desc`, `long-short-desc` and `short-long-desc` have two keys: the second key orders the items with an equal first key. The order `area-bins` puts the items into bins by their area. The union `SortOrder` has three new members and `ItemOrder` has the new part `BinOrder`, so a switch over them needs the new cases. The new functions are `orderIndexes` and `areaBins`.
