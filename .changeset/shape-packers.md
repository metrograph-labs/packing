---
"@mark1russell7/packing": patch
---

New packers for circles, polygons and small changes. This release raises the PATCH version: before 1.0.0, a feature raises PATCH.

- The strategy `front-chain` packs circles into a circle with no search, free or of a fixed size (Wang 2006). `enclosingCircle` gives the smallest circle around circles, and `circleTreemap` gives nested circles for a tree.
- The strategy `polygon-blf` puts each polygon at its lowest free place, with exact no-fit polygons and a search over the order (Burke 2006).
- The strategy `polygon-gls` makes the strip shorter and removes the overlaps with guided weights (Umetani 2009, Gardeyn 2025). `noFitDepth` gives the depth of an overlap of two shapes.
- The strategy `legalize` keeps an earlier layout: `legalizeNear` puts each box at the free place nearest to its old place, around obstacles and locked items. `nearestPlace` gives that place for one box.
- `legalizeRows` accepts a gap and margins.
- Three more splits of the free space around obstacles: `maximalRects`, `slabs` and `gridCells`. `SPLITS` has the five splits in a fixed order.
- Each old config keeps its `configId` and its layout.
