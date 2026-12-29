# Changelog

## 0.22.3

### Patch Changes

- 9b65636: `maxrects` reads the field `orbit` of an item as a soft cost. A box then stays out of the ring of another box when the way out is short. The new option `orbitCost` sets the cost (default 2), and 0 ignores the orbits. An input with no orbit gets the same places as before. An orbit that is not a finite number gives a `RangeError`.
  
  The type `RectOrbit` of the option `orbits` of `packMaxRects` is a new export.

## 0.22.2

### Patch Changes

- 569fa17: New `packStrategy(strategy, input, options?, seed?)` packs with one strategy object. It reads no registry, so an app that uses it loads the code of that strategy only. The strategies of one module are now in one module for each family.

## 0.22.1

### Patch Changes

- 37d3389: The README states the bytes of the unbundled npm build, and the bytes that one import adds to an app.

## 0.22.0

### Minor Changes

- d48f500: The range of `@mark1russell7/layout-contract` is `^0.13.4`, not `^0.12.0`. This release has breaking changes: before 1.0.0, a break raises MINOR.
  
  ### Breaking
  
  - The range `^0.12.0` of `@mark1russell7/layout-contract` does not hold `0.13.4`, so it changes. The public types name types of the contract.
  - `PackOutput`, `PackHard`, `PackFallback`, `PackFallbackReason`, `OverflowItem` and `OverflowReason` are now the types of the contract. `ItemAnchor` is the type `BoxAnchor` of the contract, and `AnchoredItem` is its type `Item`. The fields stay the same.
  
  ### Changed
  
  - `anchorPlace` reads `anchorPoint` of the contract. The place of each anchored item stays the same.
  - A record of the benchmark runner states `hardRule` 3, the version of the rules of `checkHard`. The counts of `checkHard` stay the same.
  - `checkShapes` of the contract 0.13 accepts a circle beside a rectangle at the strict level of the rule `no-overlap`.

## 0.21.1

### Patch Changes

- a1ae001: The package comes from a build with newer versions of the build tools. Its API does not change.

## 0.21.0

### Minor Changes

- edcbced: The new strategy `circle-threshold` packs circles into a circle. It accepts some worse layouts, and a hash lets it skip a layout that it saw before. It is opt-in, and each old strategy keeps its output.
- edcbced: `checkHard` counts more breaks. This release has breaking changes, so its version is a MINOR, because an output that had 0 breaks can now have one.
  
  - A position, a moved obstacle or a `size` that is not finite is a break. Before, a placement at `NaN` was a legal output.
  - An obstacle that moved with no `move` or out of the container, a turned item with no `turnable`, and a turned locked item are breaks of `locked-kept`.
  - A free side of the container goes from the origin to `output.size`, less the inset. A box out of it is a break of `in-container`. A `size` that differs from a fixed side is a break too.
  - No output of a strategy of the package gets a new break.
  - The knob `margin` of the family `wall-locks` with a free height gives no margin to a locked box at the top. The stored corpora do not use that knob.
- a3238ff: The stage `local-search` of `packSpace` has 11 searches over orders: `anneal`, `genetic`, `tabu`, `climb`, `threshold`, `record`, `late`, `grasp`, `reactive-grasp`, `ils` and `vns`. They search the item order of `shelf-breaks`, `shelf-online`, `masonry` and `treemap`, and the strategies `anneal`, `genetic`, `tabu` and `walk` take these 4 strategies as their `member`. The strategy `walk` has the restart rule `reactive-grasp`, which learns the share of its random greedy orders. Each earlier config keeps its `configId`. New: `INPUT_ORDER_STRATEGIES` and `REACTIVE_SHARES`. `WalkRestart` has the new value `reactive-grasp`, so a switch over it needs the new case.
- edcbced: Three specs of `MEASURE_SPECS` get the unit words of the contract (roadmap item k221). The registry check of the contract refuses the old words.
  
  This release has breaking changes and raises the MINOR version, because a caller can read the unit text of a spec. Before 1.0.0, a break raises MINOR.
  
  - The unit of `pack.stability.mean` and `pack.stability.q95` is `W`. It was `container widths`. One `W` is the larger width of the two outputs, as before.
  - The unit of `pack.deterministic` is `share`. It was `boolean`. Its range stays 0 to 1.
  - The values of the measures do not change. The direction, the range, the minimum effect and the guard of each spec stay the same.
  
  - A caller that reads the old unit texts `container widths` or `boolean` from `MEASURE_SPECS` gets `W` or `share`.
- edcbced: Each strategy, `packWith`, `packDefault`, `packFrames`, `pack` and `packFree` throw a `RangeError` for a number that they cannot use. The error names the field. Examples are a NaN width, a size below 0, an infinite position and an `aspect` of 0. Before, a NaN width of the container gave an output with each item in `overflow` and no error. A size of 0 stays legal in `pack` and `packFree`. A strategy refuses an item with no area with an `UnsupportedCell`. The version is a MINOR, because an input that gave an output now throws.
- a3238ff: A sort order can have a rule: `area-desc:reverse`, `area-desc:tie-area` or `area-desc:reverse-tie-area`. `reverse` puts the smaller key first, and `tie-area` puts the larger area first for equal keys. `packSpace` has the optional stage `order-rule` for these rules, and each earlier config keeps its `configId`. New: `ORDER_RULES`, `orderParts` and the types `OrderRule`, `KeyedOrder`, `RuledOrder` and `OrderParts`. `ItemOrder` has the new part `RuledOrder`, so a switch over it needs the new case.
- edcbced: The rectangle packers give other outputs for some inputs. This release has breaking changes, so its version is a MINOR.
  
  - `rows` and `shelf` compare a fit with the tolerance `EPS`. A box whose width fills the row exactly stays in its row.
  - `rows` and `shelf` keep the open row of a fixed size when a box finds no place. A later box can go into that row, so the overflow is smaller.
  - `skyline` finds the free place after an obstacle in a container with a free side. Before, the box went to the overflow.
  - `select` and `portfolio` change with their members.
  - Each strategy refuses an item whose width or height is not a finite number above 0, with `UnsupportedCell`. Before, `rows` placed such an item and four other strategies put it in the overflow.
- edcbced: A push cascade clears each pair that it can clear, and a report tells what stays. This release has breaking changes, so its version is a MINOR.
  
  - A shove that goes under 0 or onto a fixed rectangle now takes the other direction or the other axis. Thus some drops give other positions.
  - The new function `pushCascadeReport` gives a `PushReport`: the rectangles that moved, the pairs that still overlap and if the cascade stopped.
  - A `maxShoves` that is not a finite number throws a `RangeError`.
- edcbced: The option `samples` of the size search is a whole number from 2 to 512, and another value throws a `RangeError`. This release has breaking changes, so its version is a MINOR, because a value of 1 or a fraction gave a result before. With `Infinity`, the search did not end. With `NaN`, it packed nothing and gave no error.
- edcbced: An empty row in a polygon container steps down to the first top edge where the item fits. Before, it stepped only from corner to corner of the polygon. In a triangle with slanted sides, `rows` and `shelf` put 4 of 20 items. Now they put all 20. The method `nextY` of `FreeSpace` gives these edges. The version is a MINOR, because the positions in a polygon change.
- edcbced: The strategies `bottom-left`, `best-fit` and `masonry` take a container with each shape. The layouts in a rectangle stay the same. The other column layouts, for example `masonryDifferencing`, now refuse a shape with a `RangeError`. Before, they put a box on a hole.
- edcbced: Four shelf fits of the literature (roadmap item k211). The option `fit` of `packShelf` and of the strategy `shelf` gets the values `best-width`, `worst-width`, `best-area` and `worst-area`.
  
  This release has breaking changes and raises the MINOR version. The exported type `ShelfFit` gets 4 values, and the draws of `packSpace` change. Before 1.0.0, a break raises MINOR.
  
  - The fit `best-width` of Berkey 1987, and the fits `worst-width`, `best-area` and `worst-area` of Jylänki 2010.
  - Each of the 4 fits compares each place on each shelf: the floor after the last box, and the strip above a shorter box. A tie goes to the first place, from the top shelf.
  - The free width of a floor place is the width from the box to the right edge. The free area is the area of the place less the area of the box.
  - The catalog rows `shelf-bfdh`, `shelf-wfdh`, `shelf-baf` and `shelf-waf` are implemented.
  
  - The type `ShelfFit` and the constant `SHELF_FITS` have 7 values, not 3. A `switch` over `ShelfFit` with no default case does not compile.
  - `packSpace` has 72 more base configs with 3 levels, and 24 more with 1 level. The meta count with 3 levels goes above `10n ** 21n`.
  - The uniform draws of `packSpace` give other configs.
  
  - The default `shelf` has no `fit`, and its output does not change. The fits `next`, `first` and `best` do not change.
- edcbced: The function `refineWith` gives one refinement pass (`relax`, `relax-pull`, `force` or `overlap-min`) to a finished layout. The new optional stage `refine` of `packSpace` gives the same passes to the standalone placements. A config without the stage keeps its id.
- edcbced: The strategy `treemap` has the methods `hilbert` and `moore`. They put the items in the input order along a curve. The type `TreemapMethod` has two new members, so an exhaustive `switch` over it needs two new cases. The old methods keep their outputs.
- edcbced: The orders `height-width-desc`, `long-short-desc` and `short-long-desc` have two keys: the second key orders the items with an equal first key. The order `area-bins` puts the items into bins by their area. The union `SortOrder` has three new members and `ItemOrder` has the new part `BinOrder`, so a switch over them needs the new cases. The new functions are `orderIndexes` and `areaBins`.

### Patch Changes

- edcbced: `packAssigned` packs the parts of a split with an assignment of the items: `readingGreedy`, `binAssignment` or `orderFlow`, which keeps the reading order between the parts.
- edcbced: `changeFrames` gives the frames of a change in three stages: boxes leave, boxes move, boxes enter. `mentalMap` tells how much of the order, the near neighbors and the touching pairs of an old layout a new layout keeps.
- e99b69e: New `CollisionEngine` with `collisionShape`, `shapesOverlap` and `convexParts`: overlap tests and slides of placed shapes on a tree of cells. New option `settle` of `packRasterNofit` and `packNearRects`: it moves each shape to the real touch after the search. The default is off, so no output changes.
- edcbced: `compactUp` and `compactLeft` take a container with a shape. A box stops at the outline, at a hole and at the outline of an obstacle.
- edcbced: The stage `compact` of `packSpace` and the strategy `compact` of the registry (roadmap item k213, slice 2). After the other stages, the stage moves each free box up, left, or left and then up.
  
  This release raises the PATCH version. Before 1.0.0, a feature raises PATCH. Each old config of `packSpace` keeps its `configId`, because the new stage is optional.
  
  - The optional stage `compact` of `packSpace`, with the options `up`, `left` and `left-up`. A config without the stage packs as before.
  - The strategy `compact`. It packs with the inner strategy of its option `strategy`, then it compacts in its option `direction`. Its option `sortOrder` gives the order of the inner strategy, so a search over orders takes a member with the stage.
  - The function `compactWith`, the type `CompactDirection`, the list `COMPACT_DIRECTIONS` and the trace stage `COMPACT_STAGE` with the measure `move.compact`: the count of the boxes that moved.
  - The type `CompactStrategyOptions`, the named configs `compact` and `compact-maxrects-bl`, and the bench entry `compact-maxrects-bl`.
  - `configOfStrategy("compact", options)` gives the point of the inner strategy with the stage `compact`.
  - The output row, the output fingerprint and the catalog entry of `compact`.
  - The strategy takes each container shape that its inner strategy takes.
  
  - A member of `portfolio`, `cell-portfolio`, `select`, `restarts` and the other composites can have the stage `compact`. Thus the counts of `spaceSize` and of the sampler grow near 4 times for each member.
- edcbced: Three strip packers that choose a place at a corner of the placed items: `cornerPoints`, `extremePoints` and `skylineScore`. The strategies `corner-points`, `extreme-points` and `skyline-score` wrap them, and `packSpace` has a placement for each one. No default changes.
- edcbced: A spec of `corpus` has the optional field `knobs`: a margin and a gap over each input. The type `CorpusKnobs` is new.
- d1cf462: A spec of `corpus` has the optional field `mode`. With `online`, the items arrive one at a time in the order of the file. The function `cellOfSpec` is new, and it gives the cell of a spec.
- edcbced: `dynamicStep` and `dynamicPack` pack boxes that come and go: a new box takes the lowest free place, and no box moves while it stays.
- edcbced: The binary search on the height ends for each `precision` above 0. The level packers refuse a strip or a ratio that a float cannot count, with a `RangeError`. Before, these calls did not end.
- edcbced: A place score for `packMaxRects` that genetic programming found: `evolvedTreeScore`. The option `score` takes it. No default changes.
- a3238ff: The function `exactNest` gives the least height of a strip for few polygons on a grid of dots (roadmap item k104).
  
  This release raises the PATCH version. Before 1.0.0, a feature raises PATCH.
  
  - The model is the dotted-board model of Toledo 2013. No-fit polygons give the dots that conflict, and a branch and bound solves the model.
  - The result has a `status`, a `proof`, a lower bound and the count of the nodes. The node limit is the only limit.
  - `exactNestRefusal` gives the reason for each input that the function refuses.
  - The exports `EXACT_NEST_MAX_COLUMNS`, `EXACT_NEST_MAX_ITEMS`, `EXACT_NEST_NODE_LIMIT` and `EXACT_NEST_STAGE`, and the types `ExactNestOptions` and `ExactNestResult`.
  - No strategy uses the function, and no other output changes.
- edcbced: A packer for boxes of one size with turns: `packFiveBlock`, with the five blocks of Birgin 2010. The strategy `five-block` wraps it, and `packSpace` has a placement for it. No default changes.
- edcbced: `flexWrapGrow` packs a strip into rows in the reading order and lets the boxes with a `resize` take the free width of their row, as `flex-grow` does in CSS.
- edcbced: The function `flexWrap` packs a strip into rows, as a flex container with `flex-wrap: wrap` and no grow (roadmap item k28). The rules of `justify` put the space that is left in each row. The rules of `align` put each box in the height of its row.
  
  This release raises the PATCH version. Before 1.0.0, a feature raises PATCH.
  
  - The function `flexWrap`, with the options `justify` (`start`, `center`, `end`, `between`, `around`, `evenly`) and `align` (`start`, `center`, `end`).
  - The function `flexWrapRefusal`, the lists `FLEX_JUSTIFY` and `FLEX_ALIGN`, and the types `FlexJustify`, `FlexAlign`, `FlexWrapOptions` and `FlexWrapResult`.
- edcbced: `aspectFit` and the strategy `aspect-fit` take a strategy that packs only a strip, so `beam`, `sleator`, `relax`, `force`, `overlap-min` and the others pack a free area and a free aspect. `packWith("aspect-fit", …)` also finds a standalone strategy. This change is PATCH (before 1.0.0, a feature), because each input that packed before keeps its output.
- edcbced: A global placement for large strips with links: `packGlobalPlace` spreads all boxes with the energy method of Lu 2015 and then removes the overlaps. The strategy `global-place` wraps it, and `packSpace` has a placement for it. No default changes.
- edcbced: `packComponents` puts the connected parts of a drawn graph together, as polyominoes on a grid or as bounding boxes. `componentsOf` gives the parts.
- edcbced: The adaptive grid layout of Jacobs 2003 (roadmap item k28). The function is standalone. No strategy and no default uses it.
  
  This release raises the PATCH version: a new function. Before 1.0.0, a feature raises PATCH.
  
  - The function `gridTemplateLayout`. It cuts a strip into pages, and gives each page a template of grid cells. A dynamic program chooses the templates, with the least sum of the costs of the pages.
  - The function `gridTemplateRefusal` gives the reason that `gridTemplateLayout` refuses an input.
  - The default style `GRID_TEMPLATES`: 10 templates on a grid of 6 by 6 tracks.
  - The types `GridCell`, `GridTemplate`, `GridTemplateOptions`, `GridPage` and `GridTemplateResult`.
- edcbced: `packGroups` packs boxes in nested groups: each group packs its boxes first, and its frame holds no other box.
- edcbced: `canonicalJson` calls `@mark1russell7/rigor-generators`, with the same values. An `undefined` in an array gives `null`.
- edcbced: `insertionPack` packs a strip with a layout tree and keeps the tree after a change, so the boxes move little.
- edcbced: The masonry layouts, the CSS grid flows, `treemapPack` and `treemapVoronoiPack` read the `inset` of the container. Before, they put the boxes on the inset. `flexWrap` and `justifiedRows` refuse an inset.
- e99b69e: An item can have an `anchor`, and `checkHard` counts the hard rule `anchor-kept`.
  
  - `AnchoredItem` is an `Item` with an `anchor`: a side, and `at` or `offset`.
  - `packSideAnchors(input)` and the strategy `side-anchors` read the anchors of the items. A list of anchors takes their place.
  - `checkHard` gives `anchor-kept` only for an input with an anchor. The counts of each other input do not change.
- edcbced: The generator `itemLaw` gives the items of one input one area law, one aspect law and one assortment. The corpus `pack-laws-v1` holds a spec for each cell of the law pairs, and it covers 81 of the 87 pairs. The version is a PATCH, because before 1.0.0 a new feature raises PATCH.
- edcbced: The justified rows of the catalog (roadmap item k28). Each row is scaled to the width of the strip, and each box keeps its ratio. A box scales only in the bounds of its `resize`.
  
  This release raises the PATCH version, because it adds exports and changes no export. Before 1.0.0, a new feature raises PATCH.
  
  - The function `justifiedRows` with the methods `greedy`, `linear-partition` and `line-break`, and the option `targetHeight`. A placement has `w` and `h` when its box has a new size.
  - The function `justifiedRowsRefusal`, the list `JUSTIFIED_METHODS`, and the types `JustifiedMethod`, `JustifiedRowsOptions` and `JustifiedRowsResult`.
  - `@mark1russell7/rigor-statistics` is now a dependency, because the target height takes its `median`. The other strategies give the same layouts.
- edcbced: `placeLabels` and `fourPlaceLabels` put the labels of points. `wordSpiral` packs a word cloud along a spiral. `uiGrid` gives the best grid layout of a small interface, and `uiGridProgram` writes its integer program.
- edcbced: New function `packLearnedOrder` and the strategy `learned-order`. A small pointer network gives the order of the boxes of a strip, and `maxrects` with the rule `bl` places them. The lowest of 16 orders wins. On strips of 60 items or fewer it is lower than the best of the 11 sort orders, and on larger strips it is higher. No default uses it, and each old output stays the same.
- edcbced: The composite strategy `walk` is one walk over the orders of the items, with a move and an acceptance rule (roadmap item k212).
  
  This release raises the PATCH version. Before 1.0.0, a feature raises PATCH.
  
  - The strategy `walk` of the family `order-search`, with the options `accept`, `move`, `band` and `history`. Its output is not worse than the member output by the key of `restarts`.
  - The acceptance rules `climb` (Hopper 2001), `threshold` (Dueck 1990), `record` (Dueck 1993) and `late` (Burke 2017). The moves `swap`, `insert`, `reverse` and `mixed`.
  - The exports `walkStrategy`, `WALK_STAGE`, `WALK_ACCEPTS`, `WALK_MOVES` and the types `WalkAccept`, `WalkMove` and `WalkStrategyOptions`.
  - The options `climb`, `threshold`, `record` and `late` of the stage `combine` of `packSpace`, each one an operator of `packOperators`. The named configs `walk` and the 4 entries `climb-maxrects-bl-k16`, `threshold-maxrects-bl-k16`, `record-maxrects-bl-k16` and `late-maxrects-bl-k16`.
  - The catalog rows `search-threshold-order`, `search-record-order` and `search-late-order`. The row `search-naive-evolution` is implemented.
  - The catalog check examines the params of each walk option against the declarations of `walk`.
- edcbced: `maxrects` cuts its free rectangles in place, with no new list for each box. The outputs are the same, and a pack takes less time.
- edcbced: A second place score for `packMaxRects`, from programs that a language model wrote: `evolvedProgramScore`. `packMaxRectsEvolved` packs a strip with this score or with `evolvedTreeScore`. The strategy `maxrects-evolved` wraps it, and `packSpace` has a placement for it. No default changes.
- edcbced: A new option `keep` of `packNearRects` and of the strategy `near-rects`. The value `best` packs the groups of each round with 4 rules of `maxrects` and gives the shortest layout, so it is never longer than `bbox`. The default `last` keeps each old output. The constant `NEAR_RECTS_RULES` has the 4 rules.
- e99b69e: New `noFit` and `insideNoFit`: the no-fit polygon of two shapes by Minkowski sums of their convex parts, with holes, and with the segments and the single places of an exact fit.
- e99b69e: The npm build has one file for each module, and the source has no import cycle. A bundler now drops each strategy that a consumer of the root import does not use: `maxrects` alone is 11.8 kB gzip, and it was 91.3 kB.
- edcbced: The function `boxesOf` is a public export. It gives the placed boxes of an output, in the order of the items. The compare page uses it for the spacing of a layout.
  
  This release raises the PATCH version. Before 1.0.0, a feature raises PATCH.
  
  - The export `boxesOf` of the measures. The function and its output do not change.
  
  - The strategies, their fingerprints and `packSpace` do not change.
- edcbced: `packMovable` packs around movable obstacles and moves an obstacle when the layout gets less high by more than the cost of the move.
- edcbced: The generator `obstacleWalk` gives chains of inputs, where each step moves one obstacle. The corpus `pack-obstacle-v1` uses it for the stability measures.
- e99b69e: `checkHard` counts each output id that breaks the rule of the ids in `complete`: an id with two placements, an unknown id, or an id with a placement that is also in `overflow`. `toRects` and `frameOfOutput` use the first placement of an id, as `checkHard` does.
- edcbced: The hash of an input and of an output uses `sha256Hex` of `@mark1russell7/rigor-generators`. The package has no second table of the constants, so the entry `/strategy-catalog` is 1.4 KB smaller. Each hash keeps its value.
- e99b69e: The overflow tells why each item has no place.
  
  - `packWith`, `packFrames` and `packDefault` give `PackOutput.overflowReasons`: `too-large` or `no-place` for each item of `overflow`.
  - `overflowReasons(input, output)` gives the same list for another output.
  - The new option `tooLarge` of `pack()` is a set. With `fixedWidth`, it gets each rectangle that is wider than the width.
  - The placements, the overflow and the fingerprints do not change.
- edcbced: The function `partMeasures` gives the measures of a layout around obstacles: `pack.part.fill`, `pack.slivers` and `pack.order.partBreaks`. It also gives the fill of each part of the free space. `MEASURE_SPECS` has the 3 new ids.
- edcbced: New functions `phiFunction` and `packPhi`, and the strategy `phi-nlp`. `phiFunction` gives the phi-function of two shapes: above 0 when they are apart, 0 when they touch and below 0 when they overlap. `packPhi` packs rectangles, polygons and circles on a strip or in a fixed size: it lowers the height as a nonlinear program from many starts. No default uses them, and each old output stays the same.
- 00f67d1: The physical family as operators of `packSpace`. This release raises the PATCH version: before 1.0.0, a feature raises PATCH.
  
  - The stage `refine` and `refineWith` have six new passes: `spring`, `repulsion`, `stress`, `prism`, `vpsc` and `force-scan`. They go with each placement of rectangles, so a hybrid of a packer and a pass is a config and has no name of its own.
  - The stage `compact`, `compactWith` and the strategy `compact` have two new directions. With `linked`, a linked pair does not get farther apart. `exact` compacts the two axes at once, up to 14 boxes.
  - The new exports are `MECHANICS`, `Mechanic`, `COMPOSITE_REFINERS`, `EXACT_COMPACT_MAX_BOXES` and `EXACT_COMPACT_NODES`.
  - Each old config keeps its `configId` and its layout. The counts of `spaceSize` and of the sampler grow, because a config of rectangles has more forms.
- edcbced: `raggedBreaks` packs a strip into rows in the reading order with the least sum of the squared free widths, the line breaking of Knuth and Plass for boxes.
- edcbced: `rankMaxRects` packs a strip with max-rects and puts the wrong pairs of the reading order into the score of a place.
- edcbced: The strategy `raster-nofit` finds the first free place of a box with fewer checks (roadmap item k223). Each output stays the same.
  
  This release raises the PATCH version. Before 1.0.0, a fix raises PATCH.
  
  - The search of `raster-nofit` tried each column of a row. A slow input of the bench came to the time limit of its job. The search skips each column where a span of the box is on the same blocked cell. On 120 inputs of `pack-classes-v1` with 3 trials, the checks went from 134,964,574 to 12,004,285, and each output hash stayed the same.
- e570be9: Each field of the main results has a doc comment. Examples are `LayoutMeasures`, `ChangeMeasures`, `Cell`, `CutPiece` and `AnchorStability`. The type files carry the comments, so an editor and a tool description show them. No type and no value changes.
- edcbced: `rowsStack` packs rows in the reading order with an even right edge, and puts a box under a low box of its row. Each box still reads before the next one.
- edcbced: A script fits the decision table of the strategy `select` from the bench records, and a test holds the committed table to its training records. The table and each layout stay the same.
- 00f67d1: New packers for circles, polygons and small changes. This release raises the PATCH version: before 1.0.0, a feature raises PATCH.
  
  - The strategy `front-chain` packs circles into a circle with no search, free or of a fixed size (Wang 2006). `enclosingCircle` gives the smallest circle around circles, and `circleTreemap` gives nested circles for a tree.
  - The strategy `polygon-blf` puts each polygon at its lowest free place, with exact no-fit polygons and a search over the order (Burke 2006).
  - The strategy `polygon-gls` makes the strip shorter and removes the overlaps with guided weights (Umetani 2009, Gardeyn 2025). `noFitDepth` gives the depth of an overlap of two shapes.
  - The strategy `legalize` keeps an earlier layout: `legalizeNear` puts each box at the free place nearest to its old place, around obstacles and locked items. `nearestPlace` gives that place for one box.
  - `legalizeRows` accepts a gap and margins.
  - Three more splits of the free space around obstacles: `maximalRects`, `slabs` and `gridCells`. `SPLITS` has the five splits in a fixed order.
  - Each old config keeps its `configId` and its layout.
- edcbced: `shelfHarmonic` packs a strip online with one open shelf for each class of height and width, the harmonic shelf of Csirik.
- edcbced: `shelfLookahead` packs rows near the reading order: a row can leave a few boxes for a later row when that gives a fuller row.
- edcbced: `packSideAnchors` puts an anchored item into the overflow when its place is out of the container. Before, a part of the item was out of the container.
- edcbced: `spatialShelf` packs a strip into rows that follow a given place of each box: from the top by `y`, and in each row by `x`.
- edcbced: `stableMoves` packs a changed input with a search over the orders of the boxes, for the best mix of the area and the movement.
- edcbced: `reverseFit` and `steinbergStrip` pack a strip with a proved bound of two times the optimum. `steinbergHeight` gives the least height that the theorem of Steinberg accepts.
- edcbced: The function `treemapNmap` of roadmap item k27 is the Nmap treemap of Duarte 2014. Each item has a weight and a given point, and near items get near cells.
  
  This release raises the PATCH version. Before 1.0.0, a feature raises PATCH.
  
  - The function `treemapNmap`, the constant `NMAP_METHODS` and the types `NmapItem`, `NmapMethod` and `NmapOptions`.
  - The method `equal-weight` cuts across the longer side, and it splits the items into two parts with the most equal weights.
  - The method `alternate-cut` changes the direction of the cut at each level, and it splits the items by count.
  - Each cut sorts the items by the axis of the cut. A scale of each part moves its points into its rectangle.
  - On 100 made-up lists of 60 items, the share of the 5 nearest items that stay near is 0.500 and 0.506. Squarified gives 0.083, and strip in the order of `x` gives 0.240.
  - The catalog row `treemap-nmap` is implemented. The rules come from the port nmap.js of the paper.
  
  - The strategies, their fingerprints and `packSpace` do not change. `treemapNmap` is not a strategy.
- edcbced: The function `treemapQuantum` of roadmap item k27 lays out groups of elements of one size, for example pictures. Each cell holds a grid of whole elements, and all the cells share one grid.
  
  This release raises the PATCH version. Before 1.0.0, a feature raises PATCH.
  
  - The function `treemapQuantum`, the quantum strip treemap of section 3.1 of Bederson, Shneiderman and Wattenberg 2002. The option `elementAspect` sets the shape of one element.
  - The test of figure 12 of the paper: the groups 3, 20, 20 and 1 in a square give the strips of the steps.
  - On 300 made-up inputs, the cells hold whole elements on one grid. They do not overlap, and they fit in the frame.
  - Wide elements in a wide box give the same grid as square elements in a square box, as section 3.2.1 tells.
  - The bench `bench/treemap-literature.ts` gets the section "Quantum strip against strip" with the trials of figures 13 and 14.
  
  Section 3.3 of the paper tells that the quantum treemaps give a better mean aspect than the treemaps with no quanta. The steps as written give a worse mean aspect. The table has 100 trials of 100 groups in a square, with the 95 % interval over the trials.
  
  | Counts | `treemapQuantum` | `treemapStrip` | Lone groups per trial | Aspect of the other groups |
  |---|---|---|---|---|
  | 1 to 10 | 6.33 [6.14, 6.54] | 2.22 [2.05, 2.45] | 9.45 | 4.49 |
  | 1 to 100 | 6.16 [5.88, 6.42] | 2.95 [2.65, 3.35] | 4.90 | 2.66 |
  | 1 to 1000 | 6.50 [5.94, 7.10] | 3.28 [2.94, 3.79] | 1.83 | 2.42 |
  
  The cause is a lone group. Step 3 rounds up the height of a strip, so a small group that starts a strip gets 1 row. Its aspect is its count, so the next group makes the mean aspect higher and the strip closes. Step 6 then gives the lone group the width of the widest strip. With counts up to 100 or more, the other groups get a better mean aspect than `treemapStrip`. The function keeps the steps of the paper.
  
  - The other treemaps, the strategies, their fingerprints and `packSpace` do not change.
- edcbced: `treemapShelf` packs a container with no fixed side from the rows of a squarified treemap, and keeps the size of each box.
- edcbced: The functions `treemapOrdered` and `treemapSpatial` of roadmap item k27 are the ordered squarified treemap and the spatial treemap of Wood and Dykes 2008. They put each cell near a place: a place in the order of the list, or a point of the node.
  
  This release raises the PATCH version. Before 1.0.0, a feature raises PATCH.
  
  - The function `treemapOrdered`. The nodes get evenly spaced places in the order of the list, from the corner of the frame. Each row of the squarified treemap takes the free node nearest to a moving position.
  - The function `treemapSpatial` and the type `SpatialNode`. An affine map with no rotation takes the points of the nodes into the free space. Then the rows of `treemapOrdered` take the nearest nodes. The point of a branch is the weighted mean of the points of its children, or the point that it gives.
  - The two functions are in the tests of each treemap method. The cells stay in the frame and do not overlap. Each area is in proportion to its weight.
  - The bench `bench/treemap-spatial.ts` compares the two functions with Tables 1 to 3 of the paper. The report of `bench/treemap-literature.ts` includes its section.
  
  With 1,000 trials in a square of side 100, the 27 published values of Tables 1 to 3 are in the bands of the report. The table gives the rows of the two new functions, as measured and published.
  
  | Table | Function | Aspect | Readability | Distance correlation | dispDIST | dispANG |
  |---|---|---|---|---|---|---|
  | 1, equal sizes | `treemapOrdered` | 1.00 and 1.00 | 0.06 and 0.02 | 0.96 and 0.97 | | |
  | 2, log-normal sizes | `treemapOrdered` | 1.29 and 1.28 | 0.06 and 0.05 | 0.87 and 0.86 | | |
  | 3, Gaussian points | `treemapSpatial` | 2.66 and 2.66 | | | 0.21 and 0.21 | 23.5 and 24.3 |
  
  The paper does not give the frame of the tables. A frame of aspect 2, as in figure 5, puts slice and dice and strip out of the bands. Thus the bench uses a square.
  
  Figure 2 of the paper gives the readability 0.125 for 16 equal nodes in a square. `treemapOrdered` gives 0.1875, because 1 of the 14 steps of the path does not turn. The figure does not give the cells, thus the cause is not known.
  
  - The other treemaps, the strategies, their fingerprints and `packSpace` do not change.
- edcbced: The function `treemapSplit` of roadmap item k27 is the split treemap. Each step cuts the ordered items into two parts with the most equal weights.
  
  This release raises the PATCH version. Before 1.0.0, a feature raises PATCH.
  
  - The function `treemapSplit`. The frame gets a cut across its longer side, and the first part goes to the left or to the top. Thus the cells keep the input order.
  - Each step finds its cut with a binary search over the sums of the weights. The cost is `O(n log n)`, and a stack replaces the recursion.
  - On 200 made-up lists of 50 items, the mean aspect is 2.192. Pivot by split size gives 2.517, strip gives 2.630, and squarified, with no order, gives 1.227.
  - The catalog row `treemap-split` is implemented. Its source stays unverified.
  
  - The strategies, their fingerprints and `packSpace` do not change. `treemapSplit` is not a method of the strategy `treemap`.
- edcbced: The Voronoi treemap of Nocaj and Brandes 2012 (roadmap item k27). The functions are standalone. No strategy and no default uses them.
  
  This release raises the PATCH version: new functions. Before 1.0.0, a feature raises PATCH.
  
  - The function `treemapVoronoi`: Algorithms 1 and 2 of Nocaj 2012. It cuts a convex region into one convex cell for each leaf of a list or a tree. Each level of the tree moves its sites and changes their weights until the area error goes below the threshold.
  - The function `treemapVoronoiPack`. It puts each box at the centroid of its cell, and scales the cells until each box fits in its cell.
  - The type `TreemapVoronoiOptions` (`seed`, `maxIterations`, `threshold`), the defaults `TREEMAP_VORONOI_DEFAULTS` and the type `VoronoiCell`.
  - The bench `bench/treemap-literature.ts` gives the area error in the setting of Figure 7 of the paper.
- edcbced: The new function `exactStripTwoStep` gives the least height of a small strip with a second exact search. It chooses the x of each item first, and then the y. It accepts the inputs of `exactStrip` and gives the same claims, and it proves more inputs of 10 items with the same node limit. The layouts and the node counts of `exactStrip` do not change.
- e99b69e: The output of `force` and `relax` tells when the layout comes from the member.
  
  - `PackOutput.fallback` is `{ from, to, reason }`: the chosen strategy, the strategy that gave the layout, and the reason.
  - The reasons are `cap`, `start`, `no-layout` and `hard-breaks`.
  - An output without `fallback` is the layout of the chosen strategy. The placements and the trace measures do not change.
- a3238ff: The strategy `walk` gets restart rules: GRASP, iterated local search and variable neighborhood search over the orders (roadmap item k212).
  
  This release raises the PATCH version. Before 1.0.0, a feature raises PATCH.
  
  - The option `restart` of `walk`: `none` (the default), `grasp` (Feo 1995), `ils` (Lourenço 2003) and `vns` (Mladenović 1997). The options `patience`, `alpha` and `kicks` set the length of a round and the new start.
  - The move `turn` of `walk` changes the turn of one item and keeps the order.
  - The exports `WALK_RESTARTS` and the type `WalkRestart`.
  - The options `grasp`, `ils` and `vns` of the stage `combine` of `packSpace`, each one an operator of `packOperators`. The named configs `grasp-maxrects-bl-k16`, `ils-maxrects-bl-k16` and `vns-maxrects-bl-k16`.
  - Without `restart`, each output and each trace of `walk` stay the same.
- edcbced: A packer for a free width and a free height: `packWidthReduction` makes a strip narrower step by step, with a seeded search at each width, after the idea of He 2015. The strategy `width-reduction` wraps it, and `packSpace` has a placement for it. No default changes.
- 00f67d1: More packers behind the strategy interface. This release raises the PATCH version: before 1.0.0, a feature raises PATCH.
  
  - Fifteen functions of the package have a strategy, a placement of `packSpace` and an entry of the benchmark: `flex-wrap`, `flex-grow`, `justified-rows`, `ragged-breaks`, `rows-stack`, `shelf-harmonic`, `shelf-lookahead`, `rank-maxrects`, `reverse-fit`, `steinberg`, `insertion`, `grid-template`, `treemap-shelf`, `treemap-voronoi` and `word-spiral`.
  - The strategy `masonry` has four new methods: `differencing`, `css-balance`, `grid-lanes` and `grid-sparse`.
  - The new function `treemapJigsaw` gives a jigsaw map (Wattenberg 2005): each leaf gets a region of unit cells along a Hilbert curve.
  - The option `sites` of `treemapVoronoi` and `treemapVoronoiPack` starts the cells at old places, so a small change of the weights moves the cells a small distance (Hahn 2014).
  - Each old config keeps its `configId` and its layout.
  - `justifiedRows` accepts a box as wide as the strip and a box of one size, also when the sums of a row round. Before, it refused such a box or threw an error.

## 0.20.0

The release train changes the range of `@mark1russell7/collections`, `@mark1russell7/layout-contract`, `@mark1russell7/rigor-generators`, `@mark1russell7/strategy-space` to a version outside the old range. The public types name @mark1russell7/collections, @mark1russell7/layout-contract, @mark1russell7/rigor-generators, @mark1russell7/strategy-space, so its new version outside the old range can change them.

### Breaking

- The range `^0.10.0` of `@mark1russell7/collections` in `dependencies` does not hold `0.12.1`, so it changes.
- The range `^0.10.1` of `@mark1russell7/layout-contract` in `dependencies` does not hold `0.12.0`, so it changes.
- The range `^0.1.6` of `@mark1russell7/rigor-generators` in `dependencies` does not hold `0.2.9`, so it changes.
- The range `^0.0.6` of `@mark1russell7/strategy-space` in `dependencies` does not hold `0.1.2`, so it changes.

## 0.19.1

PATCH: the repository moved to metrograph-labs. The fields `repository`, `homepage` and `bugs` of `package.json` and the links of the README name the new repository. The code does not change.

## 0.19.0

The release train changes the range of `@mark1russell7/strategy-space` to a version outside the old range. The public types name @mark1russell7/strategy-space, so its new version outside the old range can change them.

### Breaking

- The range `^0.0.5` of `@mark1russell7/strategy-space` in `dependencies` does not hold `0.0.6`, so it changes.

## 0.18.0

The release train changes the range of `@mark1russell7/layout-contract` to a version outside the old range. The public types name @mark1russell7/layout-contract, so its new version outside the old range can change them.

### Breaking

- The range `^0.9.2` of `@mark1russell7/layout-contract` in `dependencies` does not hold `0.10.0`, so it changes.

### Changed

- The range of `@mark1russell7/layout-contract` is `^0.10.1`, not `^0.10.0`. In a bundle of `0.10.0`, an import of one export also got the curves and the measure registry: approximately 1.3 kB gzip more. Each entry of this package then went above its size budget. The version `0.10.1` removes that code again.

### Added

- The measure `pack.balance.gapMean` of the contract 0.10.0: the mean of the gaps to the nearest box, in layout units. `measure` gives it, `LayoutMeasures` has it, and `MEASURE_SPECS` has its spec. Its role is `diagnostic`, and it has no minimum effect.

## 0.17.3

The bench writes each corpus file with the one manifest writer of `@mark1russell7/layout-contract` 0.9.2 (roadmap item k219). Each corpus file keeps the same bytes.

This release raises the PATCH version: a dependency bump with no change of the public API.

### Changed

- The dependency `@mark1russell7/layout-contract` moves to 0.9.2.
- The 8 corpus writers of the bench use `corpusManifestText` and `manifestText`. The 7 local copies of the function `inline` go.
- The paired time test of the bench uses `quantile`, `mean` and `sd` of `@mark1russell7/rigor-statistics`. Its local copies go. An empty list keeps the value NaN.

## 0.17.2

Three level packers of the literature (roadmap item k211). Each one is a strategy and a placement of `packSpace`. No default uses them.

This release raises the PATCH version: new functions and strategies. Before 1.0.0, a feature raises PATCH.

### Added

- The function `shelfSplitFit`: the split-fit algorithm of Coffman 1980. The narrow boxes go into a region at the side of the wide levels.
- The function `shelfFloorCeiling`: the floor-ceiling algorithm of Lodi 1999. Each level takes boxes on its floor and under its ceiling.
- The function `shelfKnapsack`: the knapsack algorithm of Lodi 1999. A 0-1 knapsack on the area fills each level.
- The function `shelfLevelsRefusal`, the constant `SHELF_KNAPSACK_STATES` and the type `ShelfLevelsResult`.
- The strategies `shelf-split-fit`, `shelf-floor-ceiling` and `shelf-knapsack`, and their placements in `packSpace`. `packOperators` has 41 operators.

### Changed

- `packSpace` has 3 more base configs with each count of levels. Each old config keeps its `configId`.

## 0.17.1

The method `pivot-split` of the strategy `treemap` has the param `pivot`. The pivots by middle and by size of Shneiderman 2001 are values of this param.

This release raises the PATCH version. Before 1.0.0, a feature raises PATCH.

### Added

- The param `pivot` of the strategy `treemap`, with the values `split`, `middle` and `size`. The default is `split`, so a config with no pivot gives the output of 0.12.0.
- The type `TreemapPivot` and the list `TREEMAP_PIVOT_IDS`.
- The param `pivot` of the option `treemap` of `packSpace`. It is active only with the method `pivot-split`.
- The named configs and the bench entries `treemap-pivot-middle` and `treemap-pivot-size`, with their tie-move rows and whole-position rows.

### Fixed

- `baseConfig` of a standalone strategy leaves out a param that is not active. Before, it set each param to its default.

### Changed

- 0.12.0 told that `pivot-middle` and `pivot-size` become methods with a later break. They are values of a param, because they differ from `pivot-split` only in the pivot. The type `TreemapMethod` does not change.

## 0.17.0

Each entry of the strategy catalog gets the output fingerprint of its strategy (roadmap item k201). A chooser can find 2 strategies with the same output and not start them.

This release raises the MINOR version, because the catalog goes to the schema `strategy-catalog/3`. A reader that accepts only `strategy-catalog/2` refuses the new file. Before 1.0.0, a break raises MINOR.

### Breaking

- The file `strategy-catalog.json` and the constant `strategyCatalog` use the schema `strategy-catalog/3` of `@mark1russell7/layout-contract`, not `strategy-catalog/2`.

### Added

- Each entry of the catalog has the field `fingerprint`, from the table `STRATEGY_FINGERPRINT`. All 33 entries have one.

## 0.16.1

The function `cssGridLanes` of roadmap item k28 places the boxes of a wall as the CSS grid lanes do. The code follows section 4.4 of the editor's draft of 21 October 2026.

This release raises the PATCH version. Before 1.0.0, a feature raises PATCH.

### Added

- The function `cssGridLanes` and its options `GridLanesOptions`. Each box goes to the first possible line after the cursor. A possible line has a top at most `fitTolerance` below the lowest top.
- With no possible line after the cursor, the box goes to the first possible line. With `fitTolerance` set to `Infinity`, the boxes go to the columns in strict order.

## 0.16.0

The order stage gets 6 sort keys (roadmap item k210). Five of them come from Jylänki 2010: the perimeter, the longer side, the shorter side, the side difference and the ratio of the sides. The sixth key is the diagonal.

This release raises the MINOR version, because the union `SortOrder` gets new members. Before 1.0.0, a break raises MINOR.

### Added

- The sort orders `perimeter-desc`, `long-side-desc`, `short-side-desc`, `side-diff-desc`, `ratio-desc` and `diagonal-desc`. Each one puts the box with the larger key first, and equal keys keep the input order.
- The function `sortKey`: the key of a sort order for a box of a width and a height.
- 6 operators in `packOperators`. The count of the operators goes from 38 to 44.
- The 6 orders are options of the stage `order` of `packSpace`, and values of the option `sortOrder` in the catalog.

### Changed

- `compareRects` and the member order of `restarts` read one table of keys. The orders of before give the same layouts.
- The base configs of `packSpace` go from 3,838 to 7,636 with 3 levels. The uniform draw of the bench sample changes.

### Breaking

- The union `SortOrder` has 6 new members. A `switch` or a `Record` over `SortOrder` in a caller does not compile until it has the new members.

## 0.15.2

The function `compactLeft` of roadmap item k213 moves each free box of a layout left, up to a box, a wall or the left side.

This release raises the PATCH version. Before 1.0.0, a feature raises PATCH.

### Added

- The function `compactLeft`. The sweep is the compaction of a constraint graph along `x`. A box stops at the right edge of each box before it that overlaps it across `y`.
- On 300 made-up packs with gaps and margins, `compactLeft` gives the same places as `compactUp` of the transposed layout.
- On 1,500 made-up packs of `shelf`, `maxrects` and `skyline`, no hard rule breaks, no box moves right, and a second pass moves no box.

### Not changed

- The output of `compactUp` stays the same. It uses the same sweep along `y`.
- The strategies, their fingerprints and `packSpace` do not change.

## 0.15.1

The functions `treemapHilbert` and `treemapMoore` of Tak and Cockburn 2013 lay the items of a treemap along a curve.

This release raises the PATCH version. Before 1.0.0, a feature raises PATCH.

### Added

- The function `treemapHilbert`. Each level cuts the items into four groups of near equal weight. The groups go to the four parts of the frame in the order of the Hilbert curve.
- The function `treemapMoore`. The root of each level uses the Moore curve, a loop of four Hilbert curves. The parts below the root use the Hilbert curve.
- For `4^k` equal items in a square, the cells are a grid. Each two items in a row of the input share an edge.
- The test has 200 made-up lists and trees, with 6,984 pairs of items in a row. 86 pairs (Hilbert) and 61 pairs (Moore) share no edge, and 739 pairs for `treemapStrip`.

### Not changed

- The strategy `treemap` and its methods. The fingerprints of the catalog stay the same.

## 0.15.0

A pack can start from a start frame, and a run can give its frames (roadmap item k220). The record of a frame is `layout-frame/1` of `@mark1russell7/layout-contract` 0.9.1. The strategy `force` settles from the start, so a box with a good place does not move.

This release raises the MINOR version. The output of `force` with a previous output changes, and `force` gets the mode `incremental`. Before 1.0.0, a break raises MINOR.

### Added

- The parameter `run` of `packWith`: a start frame or a previous output, and a callback of the frames. The run is not part of the options, so the config ids do not change.
- The function `packFrames`: the output and each frame of a run, from the start frame to the frame of the output.
- The functions `frameOfOutput` and `startOutputOf`, and the types `PackRun` and `FrameCallback`.
- The field `onFrame` of `PackContext`. A strategy that moves the boxes step by step gives it the output after each step.

### Changed

- The strategy `force` has the mode `incremental`. With `context.previous`, only the boxes that overlap move, and the steps stop at the first step with no overlap. A start with no overlap gives the same placements. The trace stage has `force.start` and `force.steps`.
- The dependency `@mark1russell7/layout-contract` moves to 0.9.1.
- The fingerprint of `force` changes, because its probe of the mode `incremental` packs from a previous output.

### Breaking

- The strategy `force` reads `context.previous`. A caller that gives a previous output gets another output than before.

## 0.14.0

The release train changes the range of `@mark1russell7/collections`, `@mark1russell7/strategy-space` to a version outside the old range. The public types name @mark1russell7/collections, @mark1russell7/strategy-space, so its new version outside the old range can change them.

### Breaking

- The range `^0.9.8` of `@mark1russell7/collections` in `dependencies` does not hold `0.10.0`, so it changes.
- The range `^0.0.2` of `@mark1russell7/strategy-space` in `dependencies` does not hold `0.0.3`, so it changes.

## 0.13.1

The functions `cssGridSparse` and `cssGridDense` place cards in the CSS grid flow, as `grid-auto-flow: row` and `grid-auto-flow: row dense` do.

This release raises the PATCH version. Before 1.0.0, a feature raises PATCH.

### Added

- The function `cssGridSparse`. A box covers the least count of columns and of rows that holds it. It goes to the first free place after the place of the box before it.
- The function `cssGridDense`. The search of each box starts at the first cell, so a small box can fill a hole that a wide box left.
- The type `GridFlowOptions`: the options of the masonry functions and `rowHeight`. The default row height is the tallest box with its margins.

### Not changed

- The other masonry functions and the strategies of the registry. The fingerprints of the catalog stay the same.

## 0.13.0

The constant `packOperators` declares the operators of `packSpace` in the format `strategy-operators/1` of `@mark1russell7/strategy-space`.

This release raises the MINOR version. The types of the public API come from `@mark1russell7/layout-contract` 0.9.0, and its shape kinds change from a union to `string`. Before 1.0.0, a break raises MINOR.

### Added

- The constant `packOperators`: 38 operators, each with its stage, its source, its cite, its test files and a summary. A param value is not an operator.
- The options `order.input`, `size-search.none` and `local-search.none` have `identity: true`. The meta options `portfolio`, `cell-portfolio` and `select` have `chooses: true`.
- The field `carried` of the bench record, from the contract. The runner measures each of its records, so it writes no carry.

### Changed

- The dependency `@mark1russell7/layout-contract` moves to 0.9.0. The types of the strategy space come from `@mark1russell7/strategy-space` 0.0.2 through it.
- The new dependency `@mark1russell7/strategy-space` gives `checkOperators` and `countOperators`.
- The dev dependency `@vitest/coverage-v8` 5.0.5, at the version of Vitest, so CI measures the coverage.

### Breaking

- The shape kinds of the types of the contract change from a union of names to `string`. A `switch` over the old union has no check of all its cases.

### Not changed

- The ids of the configs, the counts of the space and the fingerprints of the catalog. The fields `identity` and `chooses` are not part of a config.

## 0.12.3

The function `columnsCssBalance` fills the columns in the input order, as `column-fill: balance` of CSS does. The function `masonryMultiSpan` lays wide cards that cover more than one column.

This release raises the PATCH version. Before 1.0.0, a feature raises PATCH.

### Added

- The function `columnsCssBalance`. The height of the columns is the least height with which the fill puts each card in a column.
- Each column takes the cards of the order while they fit. Thus the first columns are full, and the last columns can be short or empty.
- The function `masonryMultiSpan`. A box covers the least count of columns that holds it, and it goes where the tallest of these columns is the lowest. Without `columnWidth`, the layout is that of `masonryShortest`.

### Not changed

- The other masonry functions and the strategies of the registry. The fingerprints of the catalog stay the same.

## 0.12.2

The function `masonryDifferencing` lays cards in `c` columns with the differencing method of Karmarkar 1982.

This release raises the PATCH version. Before 1.0.0, a feature raises PATCH.

### Added

- The function `masonryDifferencing`. Each card starts as a partial wall. The two walls with the largest spreads become one wall, with the tallest column of one wall on the shortest column of the other wall.
- Equal spreads take the older wall first, and equal sums put the column with the first card first. Thus a second pack gives the same bytes.
- The columns go from the left in the order of their first card. Each column reads from the top in the input order.

### Not changed

- The other masonry functions and the strategies of the registry. The fingerprints of the catalog stay the same.

## 0.12.1

A pack with a fixed height reads the links of its input.

This release raises the PATCH version. Before 1.0.0, a fix raises PATCH.

### Fixed

- `transposeInput` keeps `links`. Before the fix, it dropped them. So each strategy that packs a fixed height through `viaAxes` read no graph.
- A pack with a fixed height and links gives the transposed output of its fixed-width twin. A test lists each key of `PackInput`. A new key of the input fails the typecheck until the list names it.

### Not changed

- The fingerprints of the catalog stay the same. No probe input packs a fixed height with links.

## 0.12.0

The strategy `treemap` has the method `spiral`, the spiral treemap of Tu and Shen 2007. Each two boxes in a row of the input order share an edge.

This release raises the MINOR version. Before 1.0.0, a break raises MINOR. The type `TreemapMethod` has a new member, so a `switch` over all of its members does not compile until it has the case `spiral`.

### Added

- The function `treemapSpiral`. Each level lays its items in strips along the top, the right, the bottom and the left side of the free frame in turn. An item joins a strip while the mean aspect of the strip does not get higher.
- The method `spiral` of the strategy `treemap`, and the option value `spiral` of the param `method` of `packSpace`. The named config and the bench entry `treemap-spiral`, with its tie-move row.
- The arm `spiral` of `bench/treemap-literature.ts`, with a section that compares it with `strip` on the same trials.

### Breaking

- The type `TreemapMethod` has the member `"spiral"`, and `TREEMAP_METHOD_IDS` has the id `spiral`.

### Not changed

- `pivot-middle` and `pivot-size` are not methods of the strategy `treemap` yet. They become methods with a later break.

## 0.11.2

Two new pivot treemaps of Shneiderman 2001: `treemapPivotMiddle` and `treemapPivotSize`.

This release raises the PATCH version. Before 1.0.0, a new feature raises PATCH.

### Added

- `treemapPivotMiddle` uses the steps of `treemapPivotSplit`, with the item in the middle of the order as the pivot. For an even count, the pivot is the second of the two middle items.
- `treemapPivotSize` uses the same steps, with the largest item as the pivot. A tie goes to the first of the largest items.

### Not changed

- The type `TreemapMethod` and the strategy `treemap` do not change. The two pivots become methods of the strategy with the next break.
- The output of `treemapPivotSplit` stays the same.
## 0.11.1

The package has a table of the output fingerprint of each strategy, from `fingerprintOf` of `@mark1russell7/layout-contract`. A joint bench reads it and starts again only the strategies with a changed output.

This release raises the PATCH version. The package root does not export the table, so the public API does not change.

### Added

- `src/strategy-fingerprint.ts` has one fingerprint for each of the 33 strategies, over 114 probe inputs. The `version` script writes it, and the job `rows` of CI compares it.

## 0.11.0

The release train changes the range of `@mark1russell7/collections`, `@mark1russell7/layout-contract` to a version outside the old range. The public types name @mark1russell7/collections, @mark1russell7/layout-contract, so its new version outside the old range can change them.

### Breaking

- The range `^0.1.0` of `@mark1russell7/collections` in `dependencies` does not hold `0.9.8`, so it changes.
- The range `^0.5.0` of `@mark1russell7/layout-contract` in `dependencies` does not hold `0.6.0`, so it changes.

## 0.10.5

`packConfig` packs the inputs of `near-rects` and `raster-nofit` with circle and polygon items, as `packWith` does.

This release raises the PATCH version. Before 1.0.0, a fix raises PATCH.

### Fixed

- The points of `near-rects` and `raster-nofit` in `packSpace` supported only `rect` items, so `packConfig` gave `UnsupportedShape` on a circle or a polygon input. These points support `rect`, `polygon` and `circle`, as the registry entries of the 2 strategies do.
- `packConfig` checks a config of these 2 points with the hard rules at the level `safe`, as it checks a config of `hole-degree`.

### Not changed

- Each rect input gets the same check result and the same output as before.
- An ellipse, of the kind `free`, stays refused by `packWith` and by `packConfig`.

## 0.10.4

The time of `skyline` does not grow with the width of the input in units. Each output of `skyline` stays the same. The point of `side-anchors` with no anchor packs as `side-anchors`.

This release raises the PATCH version. Before 1.0.0, a fix raises PATCH.

### Fixed

- The rule `bl` of `packSkyline` keeps its skyline as runs of equal height. It does not keep a cell for each unit of the width. At 1000 items on `freeArea`, one read gave 1.1 s at scale 1 and 57.9 s at scale 64.
- A width too large for an array gave a `RangeError`. These widths pack at this time.
- The point of `side-anchors` with no anchor packed as its member, so `packConfig` packed inputs that `side-anchors` refuses. The param `side` gets the value `none`, and this point packs as `side-anchors` with no `first`.

### Not changed

- The rule `mw` and a space that is not plain keep their cells, so their time still grows with the width.
- Each output and each move count stay the same. A test pins 6,000 generated inputs on all paths.

## 0.10.3

The function `repackPinned` packs a changed input again, and moves as few boxes as it can (roadmap item k31).

This release raises the PATCH version. Before 1.0.0, a new feature raises PATCH.

### Added

- `repackPinned` pins each unchanged box. If an item overflows, it keeps only the prefix, and then it packs fresh.
- The types `Repacked` and `RepackMethod`.
- The read `bench/repack.ts` and its section in `docs/BENCH.md`.

### Not changed

- The outputs of each strategy do not change.

## 0.10.2

The strategy `shelf-online` packs a strip online. Each box takes a shelf of its class of height when it comes, and it does not move later.

This release raises the PATCH version. Before 1.0.0, a feature raises PATCH.

### Added

- The functions `shelfOnline` and `shelfOnlineRefusal`, and the types `ShelfOnlineFit`, `ShelfOnlineOptions` and `ShelfOnlineResult`. These are the shelf algorithms of Baker 1983 with the parameter `r`.
- The strategy `shelf-online` in `standaloneStrategies`, the option `shelf-online` of the stage `placement` of `packSpace` with the params `r` and `fit`, and the bench entry `shelf-online`.
- The entry `shelf-online` of `strategyCatalog`.

### Not changed

- The outputs of each other strategy do not change. Each old named config of `packSpace` keeps its `configId`.

## 0.10.1

The strategy `shelf-breaks` packs a strip into rows in the reading order, with the breaks of the least height.

This release raises the PATCH version. Before 1.0.0, a feature raises PATCH.

### Added

- The functions `shelfBreaks` and `shelfBreaksRefusal`, and the type `ShelfBreaksResult`. The height is at most the height of the greedy shelf in the same order.
- The strategy `shelf-breaks` in `standaloneStrategies`, the option `shelf-breaks` of the stage `placement` of `packSpace`, and the bench entry `shelf-breaks`.
- The entry `shelf-breaks` of `strategyCatalog`.

### Not changed

- The outputs of each other strategy do not change. Each old named config of `packSpace` keeps its `configId`.

## 0.10.0

The strategy catalog states a read of the output of each strategy: the positions and the sizes, on whole-number inputs.

This release raises the MINOR version. Before 1.0.0, a break raises MINOR, and an unclear break counts as a break.

### Breaking

- The file `strategy-catalog.json` has the schema `strategy-catalog/2`. A reader with `@mark1russell7/layout-contract` below `0.5.0` refuses this schema.

### Added

- Each entry of `strategyCatalog` has the field `output`. It has a row for `position-grid` and a row for `size-grid`, for each option set of the read.
- Each row states the class, the packed count, the option set and the input family. The contract gives the class from the counts.

### Not changed

- The outputs of each strategy do not change.
## 0.9.1

The class generators make 2 more container forms. Old params give the same bytes.

This release raises the PATCH version. Before 1.0.0, a feature raises PATCH.

### Added

- The generators `berkeyWang` and `martelloVigo` accept the values `freeAspect` and `freeArea` of `containerSize`. The type `ClassContainer` has these values.

### Not changed

- Each input of the values `fixed` and `freeHeight` has the same bytes. A test pins them.

## 0.9.0

`checkHard` takes the rules of version 2 of `@mark1russell7/layout-contract`, and the package uses the contract `^0.5.0`.

This release raises the MINOR version. Before 1.0.0, a break raises MINOR.

### Breaking

The meaning of two hard counts changes on circles and on shaped containers. A caller can read a different number for one placement. Each count on rectangles in a rectangle container stays the same.

- `no-overlap`: two circle items count by the distance of their centers. A pair whose boxes overlap and whose circles do not is not a break.
- `in-container`: a circle item in a circle container counts by distance, also with a free size.
- The default of `exactContainer` is `true`. A box of a shaped container with the size `fixed` must stay inside the shape. With `{ exactContainer: false }`, the old count stays.
- A bench record states the version of its rules in `hardRule`. A record without the field has version 1, so a page that compares across this change reads `hardRuleOf` of the contract.

### Not changed

- The strategies and the generators read `checkHard` with `{ exactContainer: false }`, so the outputs of each strategy on rectangle items stay byte-equal.
- `circleOverlaps` and `circlesOutside` keep their signatures. They call the rules of the contract.

## 0.8.0

A catalog file lists each strategy, `packSpace` has points for the standalone strategies, and `select` gives an unsupported cell to its next member.

This release raises the MINOR version. Before 1.0.0, a break raises MINOR, and an unclear break counts as a break.

### Breaking

Two changes can break a consumer:

- `packSpace` has points for the standalone strategies, so pinned values of `spaceSize` change. With 3 levels, `base` goes from 3801 to 3830. With 1 level, `base` goes from 1123 to 1138. The `meta` counts also grow.
- A `select` strategy with a member that does not support the input cell now gives the input to the next member that supports it. Before this release, that member threw its error.

The API report of 0.7.0 and of this version shows 0 removed names, 2 added names in the root and 2 new subpaths. The `bench-smoke` records of 0.7.0 and of this version have equal outputs.

### Added

- The subpath `./strategy-catalog` with `strategyCatalog` and `STRATEGY_CATALOG_ENGINE`, and the file `./strategy-catalog.json`. They declare each strategy and each option in the format of `@mark1russell7/layout-contract` (roadmap item k144).
- `MASONRY_METHOD_IDS` and `TREEMAP_METHOD_IDS`, the method ids of the two standalone strategies (roadmap item k142).
- The points of the standalone strategies in `packSpace` (roadmap item k142).

### Changed

- The breadth-first order of the hubs comes from `@mark1russell7/collections`, a new dependency.
- The dependency `@mark1russell7/layout-contract` is now `^0.3.10`, and `@mark1russell7/rigor-statistics` is now `^0.1.9`.

### Fixed

- The strategies of `select` give an unsupported cell to the next member (roadmap item k142).

## 0.7.0

`allStrategies` lists all 31 strategies, with opt-in circle packing, the Sleator strip, beam search and methods that follow a change of the input.

This release raises the MINOR version. Before 1.0.0, a break raises MINOR, and an unclear break counts as a break.

### Breaking

Two changes can break a consumer:

- `packSpace` has the new strategy `circle-quasi-physical`, so pinned values of `spaceSize` change. With 3 levels, `base` goes from 3798 to 3801. With 1 level, `base` goes from 1122 to 1123. The `meta` counts also grow. The rect counts and the old named config ids do not change.
- `allStrategies` goes from 21 to 31 ids. A consumer that pins the count or lists each id sees new ids.

The API report of 0.6.1 and of this version shows 0 removed names, 37 added names in the root and 1 new subpath. No declaration of 0.6.1 changes. The default outputs do not change.

### Added

- `allStrategies` lists each standalone layout function: `sleator`, `beam`, `exact-strip`, `binary-height`, `near-rects`, `raster-nofit`, `masonry`, `treemap` and `side-anchors` (roadmap item k141). The new names are `standaloneStrategies`, `sideAnchorsStrategy`, `STANDALONE_MAX_ITEMS`, `EXACT_STRATEGY_NODE_LIMIT` and the types `MasonryMethod`, `MasonryStrategyOptions`, `SideAnchorStrategyOptions`, `TreemapMethod` and `TreemapStrategyOptions`.
- The opt-in strategy `circle-quasi-physical` for circles, with its own subpath `./circle-quasi-physical`, and the names `circleQuasiPhysical`, `circlesOutside`, `CIRCLE_QUASI_PHYSICAL_MAX_ITERATIONS`, `CIRCLE_QUASI_PHYSICAL_STAGE` and `CircleQuasiPhysicalOptions` (roadmap item k94).
- The Sleator strip as a baseline with a proved bound: `sleatorStrip`, `sleatorRefusal` and the type `SleatorResult` (roadmap item k52).
- The beam search on a strip: `beamStrip`, `BEAM_WIDTH` and the types `BeamOptions` and `BeamResult` (roadmap item k85, first slice).
- The generator `change-walk` and the corpus `pack-change-v1`: `changeWalk`, `changeGenerators`, `CHANGE_WALK_KINDS`, `CHANGE_WALK_STEPS` and the types `ChangeWalkKind` and `ChangeWalkParams` (roadmap item k48).
- Methods that follow a change of the input: `pinUnchanged` with the type `PinnedInput` and `keepOrthogonal` (roadmap item k29), `compactUp` and `keepPrefix` (roadmap item k30), `windowOrder` and `matchPlaces` (roadmap item k31).
- The row legalizer: `legalizeRows`, `placeRow` and the type `LegalizeOptions` (roadmap item k82).

## 0.6.1

`allStrategies` gives one list of each strategy, with near-rectangle packing and side anchors as new functions.

This release raises the PATCH version: it adds exports and changes no default output. The API report of 0.6.0 and of this version shows 0 removed names and 12 added names.

### Added

- `allStrategies`, the one list of every strategy, with the types `StrategyKind` and `StrategyListing` (roadmap item k140). A listing gives the id, family, kind, supports and deterministic flag of a strategy. A test fails on an exported strategy outside the list.
- `packNearRects`, with `NEAR_RECTS_STAGE` and the type `NearRectsOptions`, which joins shapes into groups and packs one box for each group (roadmap item k97, first slice).
- `packSideAnchors` and `checkSideAnchors`, with the types `AnchorSide`, `SideAnchor`, `SideAnchorOptions` and `SideAnchorResult`, which keep an item at a side of the container (roadmap item k110, first slice).

## 0.6.0

The strategies `bottom-left` and `best-fit`, treemaps, masonry, a raster no-fit and an exact strip baseline.

This release raises the MINOR version. Before 1.0.0, a break raises MINOR, and an unclear break counts as a break.

### Breaking

Two changes can break a consumer:

- `MAXRECTS_RULES` gains `wire`, so the type `MaxRectsRule` gains a value. A consumer with an exhaustive `Record<MaxRectsRule, T>` gets a type error.
- `packSpace` has more options, so a pinned value of `spaceSize` changes.

The API report of 0.5.0 and of this version shows 0 removed names and 50 added names. `MaxRectsOptions` and `RelaxStrategyOptions` each gain one optional field.

### Added

- The strategies `bottom-left` and `best-fit`, with `bottomLeft`, `bestFit`, `BOTTOM_LEFT_RULES`, `BEST_FIT_SIDES` and their option types (roadmap item k25).
- The treemaps `treemapSliceDice`, `treemapSquarified`, `treemapStrip`, `treemapPivotSplit` and `treemapPack`, with their types (roadmap item k27).
- Masonry and ordered columns: `masonryShortest`, `masonryLpt`, `columnsLinearPartition`, `columnBalance` and `columnReading`, with their types (roadmap item k28).
- The raster no-fit for free forms: `packRasterNofit`, `rasterCell`, `rasterCover`, `RASTER_NOFIT_MAX_CELLS` and `RASTER_NOFIT_STAGE`, with their types (roadmap item k92, first slice).
- The exact strip baseline: `exactStrip`, `exactStripRefusal` and the limits `EXACT_STRIP_MAX_ITEMS`, `EXACT_STRIP_MAX_SIDE` and `EXACT_STRIP_NODE_LIMIT`, with their types (roadmap item k10, first slice).
- The binary search on the strip height: `packBinaryHeight`, `BINARY_HEIGHT_STAGE`, `BinaryHeightOptions` and `BinaryHeightResult` (roadmap item k81, first slice).
- The rule `wire` of `maxrects` places a box near its linked boxes (roadmap item k136). The named config is `maxrects-wire`.
- The option `pull` of `relax` moves boxes toward their links (roadmap item k137). The constant is `RELAX_PULL_MAX_BOXES`, and `packSpace` has the meta option `relax-pull`.
- The option `score` of `MaxRectsOptions`, with the type `MaxRectsScore` (roadmap item k83, first slice).
- `configOfStrategy`, the type `StrategyPoint` and the named config `pack` of `packSpace`, with `PACK_DEFAULT_TABLE` (roadmap item k135).
- The order `graph-bfs` in `packSpace`, which reads `input.links`.
- A subpath export for each of `default`, `guillotine`, `hole-degree`, `maxrects`, `push`, `rows`, `shelf` and `skyline` (roadmap item k132).

### Changed

- `packSpace` has more options, so `spaceSize` is larger. The ids of the 60 named configs of 0.5.0 do not change, and 9 named configs are new.
- The dependency `@mark1russell7/layout-contract` is `^0.3.3`.
- The new dependency `@mark1russell7/rigor-generators` is `^0.1.1`. `mulberry32`, `fnv1a32` and `boxesOverlap` use their homes.

## 0.5.0

The graph order `graph-bfs` and the option `links` make `pack` read the links between boxes.

This release raises the MINOR version. Before 1.0.0, a breaking change raises MINOR, and the two breaks below are breaking changes. The release train publishes it.

### Added

- The graph order `graph-bfs` (roadmap item k131). It starts at the item with the largest sum of link weights and goes breadth-first. Each next component starts at its own hub. Without links, it gives `area-desc`.
- The option `links` of `pack`, `packRows`, `packMaxRects`, `packSkyline`, `packShelf` and `packGuillotine`: a list of `ItemLink` (`a`, `b`, `weight`), as indexes into the array of the rectangles.
- `graphOrder`, `orderRects`, `isGraphOrder`, `GRAPH_ORDERS` and the types `ItemLink`, `GraphOrder` and `ItemOrder`. `ItemLink` is the `PackLink` of `@mark1russell7/layout-contract`.
- The strategies `rows`, `skyline`, `shelf`, `maxrects` and `guillotine` of the registry read `input.links` of `@mark1russell7/layout-contract` 0.3.1. With `sortOrder: "graph-bfs"`, `packWith` packs the items in the graph order of the links.

### Changed

- The option `sortOrder` of these functions and of `LayoutStrategyOptions` has the type `ItemOrder`, a sort order or a graph order. Each sort order gives the same layout as before, also for an input with links.
- The dependency `@mark1russell7/layout-contract` is `^0.3.2`. The release train sets the range.

### Breaking

- `LayoutStrategyOptions.sortOrder` is an `ItemOrder`, not a `SortOrder`. Fix: a caller that passes the option on to a `SortOrder` checks `isGraphOrder(order)` first.
- The types of `@mark1russell7/layout-contract` 0.3 replace the types of 0.2. For example, `deterministic` of a record is `boolean | null`. Fix: read the CHANGELOG of layout-contract 0.3.0, and treat `null` as "no claim".

## 0.4.1

### Added

- The composite strategy `relax` (roadmap item k124, catalog row `overlap-vpsc`). It packs with a member, then spreads the slack of each fixed side evenly. The satisfy step of VPSC keeps the order and removes each overlap. The options are `member` and `strength`. Nothing default uses it.
- `RELAX_STAGE`, `RELAX_MAX_CONSTRAINTS` and `RelaxStrategyOptions`.
- The bench entries `relax-rows`, `relax-maxrects-bl` and `relax-skyline-bl-waste`, with the move `move.relax`.
- `packSpace` has the meta option `relax` with the param `strength`.
- The composite strategy `force` (roadmap item k125, catalog rows `overlap-spring` and `overlap-prism`). It packs with a member, then pushes the boxes apart toward one target gap. The rounds of PRISM and the separation of VPSC remove each overlap. The options are `member`, `iterations` and `rounds`. Nothing default uses it.
- `FORCE_STAGE`, `FORCE_MAX_BOXES`, `FORCE_MAX_FIXED` and `ForceStrategyOptions`. `FORCE_MAX_BOXES` counts only the moving boxes. When a cap stops the pass, the trace measure `force.capped` is 1.
- The bench entries `force-rows`, `force-maxrects-bl` and `force-skyline-bl-waste`, with the move `move.force`.
- `packSpace` has the meta option `force` with the params `iterations` and `rounds`.

## 0.4.0

The balance and the stability by alignment, roadmap item k123. The contract `@mark1russell7/layout-contract` 0.2.19 computes them, so the joint records get the same values.

### Breaking changes

- `MeasureId` and `LayoutMeasures` have the 7 balance ids. A `Record<MeasureId, ...>` of a caller needs the new keys. `ChangeMeasures` has `pack.stability.procrustes`.

### Added

- Each record has `pack.balance.gapCv`, `pack.balance.centroidOffset`, the four `pack.balance.side.*` values and `pack.balance.sideRange`. The specs of these ids declare only `rect`.
- A change pair has `pack.stability.procrustes`: the aligned move of the box centers, in `W`, divided by the change share.
- Each bench record has `pack.stability.seed`: the aligned move between the outputs of the seed and the seed plus 1.
- The new functions `balanceContainerOf`, `stabilityUnitOf` and `measureSeed`, and the type `PackBalanceId`.
- The compare page of the site shows the fill against the side skew, with the front of the strategies that no other strategy beats.

### Changed

- The dependency `@mark1russell7/layout-contract` is `^0.2.19`.

## 0.3.0

The default `pack()` reads the table of `select` for a fixed size (step A of roadmap item k58), with the strategies, measures and input families since 0.2.17. This release has three breaking changes.

### Breaking changes

- `pack()` without `options.strategy`: a container of fixed size now uses the pick of `SELECT_TABLE`, `packRows` or `packMaxRects` with the rule `bl`. A free size, a fixed width and a fixed height keep `packRows`, byte for byte. A caller that needs the old output passes `strategy: "rows"`. An explicit `strategy` does not change. `select` passed the win test against `rows` on two fresh-seed corpora (roadmap item k66).
- The cell `itemShape` is `itemShapeOf` of the contract: `rect`, `polygon`, `circle`, `free` or `mixed`. The value `convex` becomes `polygon`, and an ellipse item is `free` (roadmap item k91).
- The measure `pack.gap` is a share from 0 to 1 since roadmap item k118: `1 - bound / result`. Before, it was a ratio with no upper limit. Its bounds count the margins and the gap.

### Added

- `defaultLayoutOf(rects, outer, options)` gives the choice of `pack()` without a strategy. `rectFeatures(rects, space)` gives the features of `SELECT_TABLE` for rectangles.
- New strategies: `guillotine` with each rule to choose and to split (k23), the `skyline` rules `bl` and `mw` with a waste map and rotation (k22), and `hole-degree` for circles (k90).
- New composite strategies: `restarts` (k78), `bbox` for shapes by their bounding boxes (k91), `ruin-recreate` (k79), `overlap-min` (k80), and the order searches `anneal`, `genetic` and `tabu` (k26).
- A work budget for the composite strategies (k117), and stability when an anchor moves (k111).
- `packSpace` and `packConfig`: the strategy space of packing as data, with shape kinds and each option as a parameter (k68, k75).
- Lower bounds and `pack.gap` for each cell (k51, k118), inputs with a known best value and `pack.gapToOpt` (k45).
- Input families: the classes I to X of the literature (k106), the published strip packing and nesting sets, generated by their rules (k46), and adversarial families with a scaling ladder (k107).

### Fixed

- No overlap with touching obstacles and large knobs (k114).
- The measures of a `bbox` output use the placed boxes (k113).

### Changed

- Dependencies: `@mark1russell7/layout-contract` 0.2.9 to 0.2.17, for the bbox space, the safe hard-rule check, `pack.shapeFill`, `portPoint` and the pair gaps.

## 0.2.17

A faster row packing, the end of roadmap item k67. This release has no breaking changes. Each output stays the same, byte for byte.

### Changed

- The row packing (`rows`) packs each width of the size search one time. Before, it started again each time a row went past the height limit, up to 17 times for each width.
- A gap fill reads the sorted list itself, skips the locked loop, and stops when no item that is left fits.
- A free size with 100 items now takes about 2 to 4 ms in the size search, against about 40 ms in 0.2.16. The widths that the search tries do not change.

## 0.2.16

A faster row packing, roadmap item k67. This release has no breaking changes. Each output stays the same, byte for byte.

### Changed

- The row packing (`rows`, the default of `pack()`) sorts the rectangles once for each call. Before, it sorted them again for each try of the height and for each gap fill.
- A free size with 100 items now takes about 40 ms in the size search, against about 390 ms before. The other inputs take about 0.7 of their time before.
- Bench: the merge job of `bench.yml` also reads a run with one strategy.

## 0.2.15

A default strategy for an input, roadmap item k66. This release has no breaking changes. `pack()` and every existing output do not change.

### Added

- `DEFAULT_STRATEGY` (`"select"`) and `packDefault(input, seed)`: they pack an input with `select`. `select` passed the v2 win test against `rows` on two fresh-seed corpora, `pack-select-v1` and `pack-select-v2`.
- Bench: the second test corpus `pack-select-v2` (2025 inputs, fresh seeds 31 to 35).

## 0.2.14

A new opt-in strategy, `select`, roadmap item k66. This release has no breaking changes. The default `pack()` and every existing output do not change.

### Added

- The composite strategy `select`: it reads the cheap features `count`, `fixed`, `rect` and `spread`, walks the decision table `SELECT_TABLE` (3 levels, 7 leaves) and packs with one member, `rows` or `maxrects` with the rule `bl`. Its trace stage `select` names the member and the feature values. New exports: `selectStrategy`, `selectFeatures`, `selectLeaf`, `checkSelectTable`, `SELECT_TABLE`, `SELECT_MEMBERS`, `SELECT_STAGE`, `SELECT_MAX_DEPTH` and their types.
- Bench: the entry `select-rows-bl`, the split files `bench/splits/<corpus>.<corpus hash>.json` with `cells.ts --split <name>`, and the test corpus `pack-select-v1` (2025 inputs, fresh seeds 21 to 25).

## 0.2.13

A speedup of the strategies `maxrects-*` and `portfolio`, roadmap item k64. This release has no breaking changes. Each output stays byte-equal.

### Changed

- `maxrects`: the cut of the free rectangles keeps the same parts without a sort. A new part goes when a part that stays on its side holds it, else it removes each part that it holds. The fixture `bench/fixtures/maxrects-hashes.json` does not change. In a CPU profile of the 20 slowest inputs of `pack-screen-v1` (1000 items in curved containers), the sort was 35% of the time.

## 0.2.12

A new opt-in strategy wrapper, `aspectFit`, roadmap item k62. This release has no breaking changes. The default `pack()` and every existing output do not change.

### Added

- `aspectFit(strategy, { targetAspect })` and the composite strategy `aspect-fit`: for a container of free size, a portfolio of widths around the target aspect (`ASPECT_FIT_FACTORS`), picked by `ASPECT_FIT_LEVELS` (hard, `pack.overflow.excessArea`, `pack.aspectError`, `pack.area`). A container of fixed size gives the output of the wrapped strategy. The trace stage is `aspect-fit` (`ASPECT_FIT_STAGE`) with `move.aspectPick`.
- `packPortfolio` and the strategy `portfolio`: the option `key` (the measure ids after the hard breaks). The strategy `portfolio`: the option `members`.
- The generator `rect-grid` version 2 (`rectGridV2`) with the parameter `order` (`free`, `soft`). Version 1 does not change. `generator(name, version?)`.
- Bench: the corpus `pack-free-v1`, the claim `claims.declared` of a corpus file, the 4 entries of `ASPECT_FIT_ENTRIES`, and the view `orderNotRequired` of `--compare-guards`.

## 0.2.11

A speedup of the strategies `maxrects-*` and `portfolio`, roadmap item k64. This release has no breaking changes. Each output stays byte-equal.

### Changed

- `maxrects`: the cut of the free rectangles compares a new part only with the parts and the free rectangles on the same side of the box, from the largest part to the smallest. The outputs do not change. In curved containers with 1000 items, the containment checks go down by 25 times.
- A new test fixture, `bench/fixtures/maxrects-hashes.json`, pins the output hashes of each maxrects strategy and portfolio on 1840 inputs.

## 0.2.10

A fix of a hard-rule break of the strategy `skyline`, roadmap item k63. This release has no breaking changes. The default `pack()` and the outputs of rectangle containers do not change.

### Fixed

- In a container with a free size and a circle, ellipse or polygon shape, `skyline` put identical boxes on top of each other. `checkHard` found the breaks as `no-overlap`.
- The cause: `packFree` tries the width of the widest box. When that width is not a whole number, the box needs one cell more than the skyline has.
- The skyline of a shaped space put such a box at the left edge, but it did not move the skyline up. Thus the next such box went to the same place.
- Now the box goes to the first y where each cell is free over its height, and each cell starts after it. This is the same rule as the plain skyline.

### Changed outputs

- Only `skyline` changes its output, in a shaped container with a free height, and only for a box wider than the cells of the skyline.
- In a sweep of `rect-grid`, each changed input had the size `freeArea` or `freeAspect`, and a convex, polygon, circle, ellipse or holes shape.
- `rows`, `shelf`, `push`, `maxrects`, `portfolio` and the outputs of rectangle containers do not change.

## 0.2.9

A dependency update with one behavior change of the opt-in strategy `portfolio`. The default outputs do not change.

### Changed

- `@mark1russell7/layout-contract` is `^0.2.7`. Its `compareMeasure` compares two values on the grid of the records, in whole steps of `RECORD_EPS`.
- Thus `packPortfolio` and the strategy `portfolio` find a tie at the `minEffect` limit without float noise. A pick changes only on such an input.
- `PORTFOLIO_SETS` is generated again with the new compare, from the same run 40652567756. More inputs are ties, so the win shares go up. Some cells choose a different second or third member, so the strategy `portfolio` changes its output on these cells.

### Behavior change

- The new `PORTFOLIO_SETS` changes the output of the strategy `portfolio` on some cells. These cells choose other members, or the same members in another order. For example, `maxrects-cp` replaces `maxrects-bssf`, and `skyline` replaces `maxrects-bl`.
- Before 1.0, a change of an exported output that callers rely on is a break. Thus a later change of the set table is a MINOR release. This release stays a PATCH, because it is on npm.

## 0.2.8

A fix of the opt-in portfolio. This release has no breaking changes. The default outputs do not change.

### Fixed

- The key of `packPortfolio` reads the measures after `roundMeasures`, as a record keeps them. Before, the key read the exact values.
- On screen 6, the report replay of the records and the live pick did not agree on 3 of 522 inputs for `portfolio-k2`, and 7 for `portfolio-k3`. The two values of each of these inputs were near the `minEffect` limit.
- Now a replay of the records gives the pick of the strategy `portfolio`.

## 0.2.7

The per-cell portfolio of roadmap item k20, part 2. This release has no breaking changes.

### New

- The strategy `portfolio` packs an input with the set of its cell. It is opt-in. `composites` lists it, and `strategies` does not.
- `portfolioCell(input)` gives the cell: the container shape, the band of the item count and the band of the size spread.
- `spreadOf`, `spreadBand` and `SPREAD_THRESHOLDS` (0.02 and 0.27) give the band of the size spread. `cellKey` gives the key of a cell.
- `PORTFOLIO_SETS` is the table of the sets of 1, 2 and 3 members of each cell. The run 40652567756 of `pack-screen-v1` gave it.
- `portfolioMembers(input, k)` and `portfolioSetOf` look up the cell, then the shape, then the fixed default. A cell with fewer than 12 inputs is thin.
- `portfolioDefaultMembers` and `PORTFOLIO_FRAME_MS` (50 ms) give the default member count of a cell. The count is a constant of the table.
- Without options, the strategy `portfolio` runs the default count. The option `k` runs each member of the set of `k`.
- The options `maxMembers` and `budgetMs` go to the contract. `budgetMs` has no default, so the default output does not read the clock.
- `packPortfolio` also takes a function `(input) => members`.
- The bench has the composite entries `portfolio-k2` and `portfolio-k3`. They are not in the pool of the portfolio report.
- The portfolio report gives the mean regrets against the oracle, the keep rate, and the scores at `default`, 50 ms, 200 ms and 1000 ms.
- `bench/choose-sets.ts` writes `src/portfolio-sets.ts` from the records of a run.
- The corpus `pack-holdout-v1` has the specs of `pack-screen-v1` with the new seeds 6 and 7: 522 inputs.
- A corpus file can set the held-out split in the field `heldOut`. `pack-holdout-v1` has `all`.

### The outputs

- The placements of each existing strategy and entry do not change. The fixture `bench/fixtures/rect-hashes.json` still pins them.

## 0.2.6

The portfolio report and `packPortfolio` of roadmap item k20, part 1. This release has no breaking changes.

### New

- `packPortfolio(members, options?)` packs an input with each member and keeps the best output. It is opt-in.
- The pick is `selectBest` of the contract on `PORTFOLIO_LEVELS`: the hard breaks, `pack.overflow.excessArea` and `pack.fill`.
- `hardBreaks` gives the sum of `checkHard` with `exactContainer`. It is the level `hard` of the pick.
- The output of the winner gets the trace stage `portfolio` (`PORTFOLIO_STAGE`) with the measure `move.pick` of `pickMoves`.
- `outputHash` is now in the package. Its bytes do not change: each hash of the records of 0.2.5 stays the same.
- The package exports the types `Portfolio`, `PortfolioPick`, `PortfolioTrace`, `MemberTrace` and `SelectLevel` of the contract.
- The bench has a portfolio report in `run.json` and a section `Portfolio` in `summary.md`. It reads the records only.
- The report gives the oracle, the best single entry, the greedy sets of 2 and 3 entries, the sole wins and the losers.
- The report chooses each set on the seeds other than 3. It scores each set on the held-out seed 3.

### Changed

- The dependency `@mark1russell7/layout-contract` is now `^0.2.6`.

### The outputs

- The placements of each strategy do not change. The fixture `bench/fixtures/rect-hashes.json` still pins them.
- The bench has no new entry.

## 0.2.5

The MaxRects family of roadmap item k24. This release has no breaking changes.

### New

- The strategy `maxrects` and the function `packMaxRects` pack with a list of maximal free rectangles. `pack` takes `strategy: "maxrects"`.
- The option `rule` is `bssf` (the default), `blsf`, `baf`, `bl` or `cp`. `MAXRECTS_RULES` and the type `MaxRectsRule` list them.
- Each rule has its move: `move.bssf`, `move.blsf`, `move.baf` and `move.cp` count a place that the rule `bl` does not choose.
- The move of `bl` is `move.split`: a box that cuts 2 free rectangles or more. Each rule also counts it.
- A plain rectangle gets exact free rectangles. Another container shape gets an inner approximation with bands.
- The option `bandHeight` sets the largest height of a band. The default is the height divided by `MAXRECTS_BANDS` (128).
- The locked items and the obstacles are walls. With a fixed size, a box with no place goes to the overflow.
- The option `rotate` of the strategy `maxrects` turns a box with `turnable` a quarter turn when the turn gives a better score.
- The bench has the entries `maxrects-bssf`, `maxrects-blsf`, `maxrects-baf`, `maxrects-bl` and `maxrects-cp`. Their base is `maxrects-bl`.
- The smoke check needs the coverage 1 for each of these entries.
- The ranking of the bench gives a fill tie group to the neighbour entries with a fill within 0.005. The summary marks each tie.

### The outputs

- The placements of each other strategy do not change. The fixture `bench/fixtures/rect-hashes.json` still pins them.

## 0.2.4

The shelf family of roadmap item k21, and one name for the area bound. This release has no breaking changes.

### New

- `packShelf`, `pack` and the strategy `shelf` have the optional option `fit`: `next`, `first` or `best`. `SHELF_FITS` and the type `ShelfFit` list them.
- `fit: "next"` uses only the open shelf. `fit: "first"` uses the first shelf where the box fits. `fit: "best"` uses the shelf with the least height left over.
- With a `fit`, `shelf` opens its own shelves in the free spans of each container shape. A box can also stack in the strip above a shorter box.
- The trace of `shelf` with a `fit` counts `move.stack`, `move.firstFit` and `move.bestFit`. `docs/PACKER.md` tells the rules.
- The bench has entries: each strategy of the registry, and the variants `shelf-next`, `shelf-first`, `shelf-best` and `shelf-first-input`. Each record has the options of its entry.
- The activation of a variant also counts the inputs where its output is not the output of its base, `shelf`.
- The smoke check needs the coverage 1 for each variant.
- The bench gives the two-step ranking of roadmap item k60 for each container shape. `docs/BENCH.md` tells it.
- Step 1 ranks by the median `pack.overflow.excessArea`. Step 2 ranks each tie group by the median `pack.fill` on the common clean inputs.
- The table `Overflow` gives the means of `pack.overflow.forcedArea` and `pack.overflow.excessArea`, and their medians.
- The smoke check fails when `pack.overflow.forcedArea` is above `pack.overflow.area + 1e-9` on a record.

### Deprecated

- `pack.overflow.forcedAreaMin` is now a deprecated alias of `pack.overflow.forcedArea`. It has the same value. It stays until the next minor version.
- Use `pack.overflow.forcedArea`. `pack.overflow.excessArea` is `pack.overflow.area` less `pack.overflow.forcedArea`.
- A test shows that the two values are equal on generated inputs of each container shape, fixed and free.

### The outputs

- Without `fit`, the placements of each strategy do not change. The fixture `bench/fixtures/rect-hashes.json` still pins them.

## 0.2.3

New overflow measures by area (roadmap item k60), and the move counts and screen guards of k59. This release has no breaking changes.

### New

- `measure` gives 2 new measures: `pack.overflow.forcedAreaMin` and `pack.overflow.excessArea`. `docs/MEASURES.md` defines them.
- `pack.overflow.forcedAreaMin` is the tight lower bound of the overflow area: the area of the too-long items, plus the area of the rest above `F`.
- `pack.overflow.excessArea` is `pack.overflow.area` less `pack.overflow.forcedAreaMin`. A difference from `-1e-9` to 0 becomes 0.
- The count bound `pack.overflow.forced` is weak on mixed sizes. Judge a strategy by `pack.overflow.excessArea`.
- `MeasureId` and `LayoutMeasures` have the 2 new ids. `MEASURE_SPECS` has 22 specs. The new specs are in the family `overflow`, with `minEffect` 0.005.
- `pack.overflow.forced`, `pack.overflow.forcedArea` and `pack.overflow.excess` stay. `pack.overflow.forcedArea` is a diagnostic with the value of `forcedAreaMin`.
- A property test shows `forcedAreaMin <= overflow.area + 1e-9` for each strategy on generated inputs of each container shape, fixed and free.
- The trace of each strategy counts its characteristic move: `move.gapFill` (rows), `move.stack` (shelf), `move.lowerWindow` (skyline) and `move.cascade` (push). The counts do not change a layout.
- The bench gives the screen guards of roadmap item k59: the fill without overflow, the overflow, the output groups, the cell groups, the activation and `pack.outsideExact`. `docs/BENCH.md` tells them.

### The outputs

- The placements of each strategy do not change. The fixture `bench/fixtures/rect-hashes.json` still pins them.
- Each record of the bench has the 2 new measures.

## 0.2.2

New overflow measures with a forced bound, a minimum effect for each measure and an exact container test (roadmap item k59). This release has no breaking changes.

### New

- `measure` gives 5 new measures: `pack.overflow.rate`, `pack.overflow.area`, `pack.overflow.forced`, `pack.overflow.forcedArea` and `pack.overflow.excess`.
- `pack.overflow.forced` is a lower bound of the overflow of a fixed container. `docs/MEASURES.md` defines it, with the free area of each container shape.
- `MeasureId` and `LayoutMeasures` have the 5 new ids. `MEASURE_SPECS` has 20 specs, in the family `overflow` for the new ids.
- Each spec of `MEASURE_SPECS` has `minEffect`, except `pack.search.ms`. `docs/MEASURES.md` has the table "The minimum effects".
- `checkHard` takes an optional fourth parameter `options` of the type `ContainerTest`. With `{ exactContainer: true }`, `in-container` also tests the true outline of a shaped container with the size `fixed`.
- That test uses `rectInRegion` of the contract, as `packHard` does. The default `false` keeps the counts of 0.2.1.
- New export: the type `ContainerTest` of the contract.
- The dependency `@mark1russell7/layout-contract` is `^0.2.4`, for `minEffect`, `compareMeasure`, `rectInRegion` and `ContainerTest`.

### The outputs

- The placements of each strategy do not change. The fixture `bench/fixtures/rect-hashes.json` still pins them.
- Each record of the bench has the 5 new measures.

## 0.2.1

One container layer gives the free space of each container shape (roadmap item k37). `rows`, `shelf` and `skyline` now pack a circle, an ellipse, a convex polygon, a polygon and a polygon with holes. This release has no breaking changes.

### New

- `freeSpace(input)` gives a `FreeSpace`: `band`, `column`, `fits`, `fitX`, `nextY`, `w`, `h` and `plain`. `docs/PACKER.md` describes it.
- New exports: `freeSpace`, `FreeSpace`, `FreeSpan`, `SpaceRect` and `SkylineOptions`.
- `pack`, `packRows`, `packShelf` and `packSkyline` take an optional `space`. Without it, or with a plain space, the output does not change.
- `lowestWindow` takes an optional `limit` for each cell and the height `rh` of the rectangle.
- The strategies `rows`, `shelf` and `skyline` declare each `containerShape`. `rows` also supports `obstacleMove` `fixed`: it goes around the obstacles and the locked items.
- The bench writes `coverage` in `run.json` for each strategy and each container shape. `summary.md` has a Coverage table. A prediction can use the measure `pack.coverage`.

### The outputs

- The output of each strategy on a rectangle container with rectangle obstacles does not change. The fixture `bench/fixtures/rect-hashes.json` pins the `outputHash` of 294 inputs.
- A circle and an ellipse use a closed form, made smaller by `EPS` (`1e-6`). A polygon uses its edges and the even-odd rule, so its holes stay empty.
- `checkHard` and `packHard` still test the container as its bounding box. The tests of the layer test the true outline.

## 0.2.0

`packing` imports its data types from `@mark1russell7/layout-contract` `^0.2.1`. Each gap of the type fit in `docs/PACKER.md` is closed (roadmap item k57). This release has breaking changes.

### The renames

| The old name | The new name |
|---|---|
| `Container` | `LayoutContainer` |
| `Edge` | `LayoutEdge` |
| `HardBreaks` | `PackHard` |
| `Margin` (the four sides) | `Sides` |

- `Margin` is now `number | Sides`, the type of the contract. Change each `Margin` that has four sides to `Sides`.
- `marginOf` returns `Sides`. The value does not change.

### The other breaking changes

| The change | The change that a caller makes |
|---|---|
| Each field and each array of the shared types is `readonly`. | Make a new object with a spread. Do not change an input or an output. |
| `PackOutput.trace`, `StageTrace.ms` and `StageTrace.measures` are optional. | Read them with `?? []` or `?.`. |
| `Port.side` is optional. | Read a port with no side as a port that the router puts on a side. |
| `LayoutInput` is the type of the contract. Each field is optional, except `schema`, `id` and `boxes`. | Use `GeneratedInput` for the output of a generator. |
| `change` is `add`, `remove`, `resize`, `reorder` or `packed`, not any string. | Use one of these five values. |
| The generators and `corpus().inputs` give `GeneratedInput`. | Change the type `LayoutInput` to `GeneratedInput` where the code reads a field of a generator. |
| `GeneratorStamp.params` and the fields of `MeasureSpec` are `readonly`. | Make a copy before a change. |
| `hashInput` reads a `LayoutInput` of the contract. | No change, except for a type that is not a `LayoutInput`. |
| `checkHard` reads a circle, an ellipse and a polygon with holes exactly, as `packHard` does. An item in the bounding box of a circle, but out of the circle, is not an overlap. | Expect lower `no-overlap` counts with these obstacles. Update the stored counts. |
| `checkHard` skips a locked item with no position. It gives no break for it. | Use `checkInput` to find this bad input. |
| `@mark1russell7/layout-contract` is a dependency at run time. | No change. The package manager installs it. |

### New

- New exports: `checkInput`, `Side`, `Sides`, `GeneratedInput`, `LayoutContainer`, `LayoutEdge` and `PackHard`.
- `toPackInput` reads a file with no container as `{ fixed: "none" }`.
- The test `src/contract-fit.test.ts` shows that each shared type is the type of the contract. It pins each difference that stays, with its reason.

## 0.1.7

- New: the optional fields `floor` and `tol` of `MeasureSpec`. `MEASURE_SPECS` is the source of the floor and the tolerance of each guard of the floor rule.
- New: the optional field `data` of `Item` and `Edge`, with the type of the contract. The turn and `toPackInput` keep it.
- Fix: `checkHard` counts a locked item with no placement only in `locked-kept`, not in `complete`.
- Fix: `checkHard` keeps a locked item with no placement at its input position for `no-overlap` and `in-container`.
- The test of the type fit uses `@mark1russell7/layout-contract` at commit `710ec51`. It shows that gaps 5 and 11 are closed (roadmap item k57).

## 0.1.6

- Fix: in the rule `in-container`, `checkHard` makes each fixed side smaller by `container.inset` (decision 3).
- Fix: for a shaped item, `checkHard` uses the bounding box of its turned `shape`, not `w` by `h` (decision 5).
- Change: `Supports` is a type alias, not an interface. It has the same fields, and it fits the record `Supports` of the contract.
- The test of the type fit with `@mark1russell7/layout-contract` shows that gaps 6, 9 and 10 are closed (roadmap item k57).

## 0.1.5

- New: `docs/MEASURES.md` defines each measure of the packer, with its range, unit, direction and edge cases (roadmap item k8).
- New: `measure(input, output)` gives the measures of one layout by id. `measureChange` gives the stability measures of a change pair.
- New: the measure `pack.stability.q95`: the quantile 0.95 of the moves of the items that stay, in widths of the container.
- New: `isDeterministic(first, second)` gives the measure `pack.deterministic`. The trace is not part of the rule.
- New: `MEASURE_SPECS` gives the family, the unit, the direction and the range of each measure id.
- New: `roundMeasures` rounds a record of measures as `docs/FORMAT.md` tells. The measure functions do not round.
- New: the ratio helpers `pairedRatio`, `quantile`, `medianRatio` and `tailShare` for the promotion screen.
- `packingMetrics` uses the hull and the rows of `measure`. Its output stays the same.

## 0.1.4

- New: the seeded generators of the corpus (roadmap item k19). Each generator writes `layout-input/1` files, as `docs/FORMAT.md` tells.
- New: `rectScattered` is the shared generator `rect-scattered` version 1. Its 3 pinned hashes stay the same.
- New: `rectGrid` covers each value of `containerSize`, `containerShape`, `obstacles` and `sizes`, with counts from 0 to 100000.
- New: `gallery`, `dashboard`, `cards` and `wordCloud` make the families of a user interface. `edgeCases` makes the inputs at the limits.
- New: `corpus(name, specs)` gives the manifest `layout-corpus/1` and the input files. `generators` and `generator(name)` give the generators.
- New: `fnv1a32`, `round3`, `canonicalJson`, `hashInput`, `countCell` and `toPackInput`, with the types `LayoutInput` and `CorpusCell`.
- The hash uses a SHA-256 in plain TypeScript. Thus the generators also operate in a browser.

## 0.1.3

- New: the Packer interface of `docs/PACKER.md` (roadmap item k7). The data types `PackInput`, `Item`, `Container`, `Obstacle`, `Region`, `Port`, `PackOutput`, `Placement` and `StageTrace` are plain data.
- New: `Strategy`, `Supports`, `PackContext`, `SizeSearch`, `cellOf`, `supportsCell` and `UnsupportedCell`. Each strategy declares its cells, and refuses an input outside them.
- New: the strategies `rows`, `skyline`, `shelf` and `push` put the functions of 0.1 behind the interface. The size search `logSweep` wraps `packFree`.
- New: the adapters pack each item with its margin, keep the gap and the inset, go around locked items and rectangle obstacles, and turn the axes for a fixed height.
- New: the registry `strategies`, `strategy(id)` and `packWith(id, input, options, seed)`.
- New: `checkHard` counts the breaks of the 4 hard rules of the packer. The result has no tolerance in it.
- New: the turn helper `turnItem` (with `turnPoint`, `turnPort` and `turnRegion`), `marginOf`, `EPS`, `RECORD_EPS` and `DEFAULT_TOLERANCE`.
- New: `fromRects` and `toRects` connect the interface to the `Rect` objects of 0.1. `mulberry32` and `createContext` give the seeded context.
- Fix: `packRows` put a rectangle of a gap fill in a gap fill at a double offset, out of the width. Now it stays in its region.

## 0.1.2

- New: `packFree` packs with a free width. It tries many widths with a strategy of `pack`, and keeps the width with the lowest objective: the area of the bounding box times `1 + aspectWeight * aspectError`. The target aspect is 1 by default. The result gives the size, the fill, the aspect error and each width that the search tried.
- New: `aspectError` gives the distance between an aspect and a target aspect on a log scale.

## 0.1.1

- New: `packShelf` packs into shelves, left to right in the sort order, and goes around each `locked` rectangle. With the sort order `input`, the rows read in the order of the array, also around locked rectangles. With the default `height-desc`, it is Next-Fit Decreasing Height.
- New: the strategy `shelf` of `pack`.

## 0.1.0

- The first release as `@mark1russell7/packing`. The code and its history come from `@mark1russell7/render-pack` 0.1.1, with no change of the API. The versions under this one are the versions of `render-pack`.
- New: the sort order `input` keeps the order of the array of the caller. `packRows` then fills no gaps, so its rows read in that order. The default stays `height-desc`. (`render-pack` 0.1.2 has it too.)

## render-pack 0.1.1

- New: `pushCascade` moves the rectangles that a placed rectangle overlaps, and the rectangles that those overlap in turn. The placed rectangle and each locked rectangle stay. (#8)
- New: `packingMetrics` measures a packing: the hull and its aspect, the rows, the raggedness, the utilization of the hull and the widest rectangle against the median. (#8)

## render-pack 0.1.0

- The first release: `pack`, `packRows`, `packSkyline`, the sort orders, `Rect` with `locked`, and `Vector`. (#7)
