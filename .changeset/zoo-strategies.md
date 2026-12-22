---
"@mark1russell7/packing": patch
---

More packers behind the strategy interface. This release raises the PATCH version: before 1.0.0, a feature raises PATCH.

- Fifteen functions of the package have a strategy, a placement of `packSpace` and an entry of the benchmark: `flex-wrap`, `flex-grow`, `justified-rows`, `ragged-breaks`, `rows-stack`, `shelf-harmonic`, `shelf-lookahead`, `rank-maxrects`, `reverse-fit`, `steinberg`, `insertion`, `grid-template`, `treemap-shelf`, `treemap-voronoi` and `word-spiral`.
- The strategy `masonry` has four new methods: `differencing`, `css-balance`, `grid-lanes` and `grid-sparse`.
- The new function `treemapJigsaw` gives a jigsaw map (Wattenberg 2005): each leaf gets a region of unit cells along a Hilbert curve.
- The option `sites` of `treemapVoronoi` and `treemapVoronoiPack` starts the cells at old places, so a small change of the weights moves the cells a small distance (Hahn 2014).
- Each old config keeps its `configId` and its layout.
- `justifiedRows` accepts a box as wide as the strip and a box of one size, also when the sums of a row round. Before, it refused such a box or threw an error.
