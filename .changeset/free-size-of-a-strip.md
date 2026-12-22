---
"@mark1russell7/packing": patch
---

`aspectFit` and the strategy `aspect-fit` take a strategy that packs only a strip, so `beam`, `sleator`, `relax`, `force`, `overlap-min` and the others pack a free area and a free aspect. `packWith("aspect-fit", …)` also finds a standalone strategy. This change is PATCH (before 1.0.0, a feature), because each input that packed before keeps its output.
