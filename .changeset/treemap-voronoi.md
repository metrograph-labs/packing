---
"@mark1russell7/packing": patch
---

The Voronoi treemap of Nocaj and Brandes 2012 (roadmap item k27). The functions are standalone. No strategy and no default uses them.

This release raises the PATCH version: new functions. Before 1.0.0, a feature raises PATCH.

- The function `treemapVoronoi`: Algorithms 1 and 2 of Nocaj 2012. It cuts a convex region into one convex cell for each leaf of a list or a tree. Each level of the tree moves its sites and changes their weights until the area error goes below the threshold.
- The function `treemapVoronoiPack`. It puts each box at the centroid of its cell, and scales the cells until each box fits in its cell.
- The type `TreemapVoronoiOptions` (`seed`, `maxIterations`, `threshold`), the defaults `TREEMAP_VORONOI_DEFAULTS` and the type `VoronoiCell`.
- The bench `bench/treemap-literature.ts` gives the area error in the setting of Figure 7 of the paper.
