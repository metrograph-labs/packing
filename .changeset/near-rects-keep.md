---
"@mark1russell7/packing": patch
---

A new option `keep` of `packNearRects` and of the strategy `near-rects`. The value `best` packs the groups of each round with 4 rules of `maxrects` and gives the shortest layout, so it is never longer than `bbox`. The default `last` keeps each old output. The constant `NEAR_RECTS_RULES` has the 4 rules.
