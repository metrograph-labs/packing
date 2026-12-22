---
"@mark1russell7/packing": patch
---

The physical family as operators of `packSpace`. This release raises the PATCH version: before 1.0.0, a feature raises PATCH.

- The stage `refine` and `refineWith` have six new passes: `spring`, `repulsion`, `stress`, `prism`, `vpsc` and `force-scan`. They go with each placement of rectangles, so a hybrid of a packer and a pass is a config and has no name of its own.
- The stage `compact`, `compactWith` and the strategy `compact` have two new directions. With `linked`, a linked pair does not get farther apart. `exact` compacts the two axes at once, up to 14 boxes.
- The new exports are `MECHANICS`, `Mechanic`, `COMPOSITE_REFINERS`, `EXACT_COMPACT_MAX_BOXES` and `EXACT_COMPACT_NODES`.
- Each old config keeps its `configId` and its layout. The counts of `spaceSize` and of the sampler grow, because a config of rectangles has more forms.
