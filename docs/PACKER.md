# The Packer interface (draft)

This document is the draft of the interface of each strategy of `packing` (roadmap item k7). The interface is the intermediate form of the layout compiler. A view describes itself as a packing input. A strategy packs it. The router routes the edges of the output.

- The status is **draft**, and the code of 0.1.3 builds it. The layout-stack session, `highways` and `packing` settled its open questions on 2026-10-27. The section "The decisions" gives them.
- The shared types go to the package `@mark1russell7/layout-contract` of the repository `layout-stack`. The section "The contract and packing" tells which types.
- The field names are those of `layout-input/1` in [`docs/FORMAT.md`](FORMAT.md). A packing input is a `layout-input/1` file without `edges`.
- The cell names are those of [`docs/research/TAXONOMY.md`](research/TAXONOMY.md).
- The API of 0.1 (`Rect`, `pack`, `packShelf`, `packFree` and the others) stays. An adapter puts each function behind the interface.

## The goals

1. One interface for each strategy of the catalog, so the corpus measures each strategy in the same way.
2. A general container: a region (a polygon with holes, with a rectangle as the frequent case), obstacles as regions, and a free size as an option.
3. Each strategy declares the cells that it supports. The selector and the benchmark read this declaration.
4. Stages that a strategy can swap: the size search, the split of the free space, the assignment, the placement and the compaction.
5. The same result for the same input, options and seed.

## The data

Since 0.2.0, `packing` imports the data types from `@mark1russell7/layout-contract` and exports them with the same names. Each field and each array is `readonly`.

| Type | The contract name | The content |
|---|---|---|
| `Region` | `Region` | A rectangle, a polygon with optional holes, a circle or an ellipse. `docs/FORMAT.md` gives the rules. |
| `LayoutContainer` | `LayoutContainer` | `w`, `h`, `fixed` (`size`, `width`, `height` or `none`), `aspect`, `aspectWeight`, `shape` and `inset`. |
| `Obstacle` | `Obstacle` | An `id`, a `region` and an optional `move: { cost }`. |
| `Item` | `Item`, the same type as `LayoutBox` | `id`, `w`, `h`, and the optional `x`, `y`, `locked`, `rank`, `parent`, `group`, `shape`, `ports`, `margin`, `turnable` and `data`. |
| `Port` | `Port` | An `id`, an optional `side`, and an optional `x` and `y` on the border of the item. |
| `Sides` | `Sides` | One value for each side: `top`, `right`, `bottom` and `left`. |
| `Margin` | `Margin` | A number, or `Sides`. |
| `PackInput` | `PackInput` | A `container`, the `items`, and the optional `obstacles`, `gap` and `pairGaps`. |
| `PairGap` | `PairGap` | The ids `a` and `b` of two items, their `gap`, and an optional `lanes`. Decision 3 gives the rule. |
| `Placement` | `Placement` | An `id`, `x`, `y` and an optional `turn` of 0 or 90. |
| `PackOutput` | `PackOutput` | The `placements`, the `overflow`, the `size`, the `moved` obstacles, and the optional `trace`, `fallback` and `overflowReasons`. |
| `StageTrace` | `StageTrace` | An `id`, and an optional `ms` and `measures`. Each strategy of `packing` writes both. |
| `PackHard` | `PackHard` | The count of each hard rule: `no-overlap`, `in-container`, `locked-kept` and `complete`. An input with an anchor also has `anchor-kept`. |
| `LayoutInput`, `LayoutEdge` | `LayoutInput`, `LayoutEdge` | The file `layout-input/1` and its edges. |

`GeneratedInput` is a `LayoutInput` with each field that a generator of `packing` writes. The generators and `corpus` give it.

The output does not change the input. The functions of 0.1 change the `Rect` objects that they get. The adapter of the 0.1 API copies the output into those objects.

### The fallback

`force` and `relax` start from the layout of a member. When they have no good layout of their own, they give the layout of the member. The field `fallback` tells it to the host:

```ts
packWith("force", input).fallback; // { from: "force", to: "maxrects", reason: "cap" }
```

- `from` is the strategy that the host chose. `to` is the strategy that gave the layout. An output without `fallback` is the layout of the chosen strategy.
- The reason `cap` tells that the input is above a limit of the strategy. `start` tells that no box can move, or that the layout of the member has an overlap.
- The reason `no-layout` tells that no try removed each overlap. `hard-breaks` tells that the new layout has more hard breaks than the layout of the member.
- The trace measures `force.fallback`, `force.capped` and `relax.fallback` stay.
- `packOutputForm` does not read `fallback`, so no fingerprint changes.

### The reasons of the overflow

`packWith`, `packFrames` and `packDefault` give the reason of each item of the overflow in `overflowReasons`, in the order of `overflow`. `overflowReasons(input, output)` gives the same list for another output.

- `too-large`: the item with its margin does not fit in the empty container, in each turn that it can have. No packer can place it.
- `no-place`: the item fits in the empty container, but the packer found no free place. Another strategy can perhaps place it.
- The test uses the bounding box of the container. For a rectangle item in a circle or an ellipse, it uses the exact outline.
- An item that is too large only for the outline of a polygon gets `no-place`.
- The measure `pack.overflow.forced` uses the same fit test, with the slack of the hard rules.
- An output with no overflow has no `overflowReasons`. `packOutputForm` does not read the field.

The function `pack` of the 0.1 API reads rectangles, and its set `options.tooLarge` tells the same fact:

```ts
const tooLarge = new Set();
pack(rects, outer, { tooLarge }); // with outer.fixedWidth: each rectangle that is wider than that width
```

- With `fixedWidth`, a rectangle that is wider than the width still gets its own row and goes out of the outer rectangle.
- With `fixedSize`, a rectangle that is not packed and not in the set found no free place.

## The strategy

```ts
interface Strategy<O = unknown> {
  /** A stable name, for example "shelf" or "maxrects.bssf". The records use it. */
  id: string;
  /** The family of the catalog, for example "shelf" or "guillotine". */
  family: string;
  /** The ids of the catalog rows that this strategy builds. */
  catalog: string[];
  /** The cells that the strategy supports. */
  supports: Supports;
  /** The default options. A record writes the options in full. */
  defaults: O;
  /** true when the placements depend only on the input, the options and the seed. The times in the trace are not part of this rule. */
  deterministic: boolean;
  pack(input: PackInput, options: O, context: PackContext): PackOutput;
}

/** For each dimension of the taxonomy, the values that the strategy supports. */
type Supports = {
  containerSize: ("fixed" | "freeHeight" | "freeWidth" | "freeAspect" | "freeArea")[];
  containerShape: ("rect" | "convex" | "polygon" | "circle" | "ellipse" | "holes")[];
  obstacleMove: ("fixed" | "costly" | "free")[];
  itemShape: ("rect" | "polygon" | "circle" | "free" | "mixed")[];
  rotation: ("none" | "quarter" | "any")[];
  order: ("free" | "soft" | "hard")[];
  groups: ("none" | "flat" | "nested")[];
  mode: ("offline" | "online" | "incremental")[];
};

interface PackContext {
  /** The seed. A strategy gets each random number from rng, never from Math.random. */
  seed: number;
  rng: () => number;
  /** A limit for the strategies that search. The strategy returns its best result at the limit. */
  budget?: { ms?: number; steps?: number };
  /** The previous output, for the mode "incremental". */
  previous?: PackOutput;
}
```

- A strategy refuses an input outside its cells. It throws `UnsupportedCell`, with the dimension and the value. The benchmark records this result. It is not a failure of the strategy.
- A strategy refuses a number that it cannot use. It throws a `RangeError` with the name of the field. A size is finite and 0 or more. A position, a margin, a gap, an inset, a rank and a link weight are finite. The `aspect` is above 0. Before 0.21.0, a container with a NaN width gave an output with each item in `overflow` and no error.
- `pack` and `packFree` refuse a bad size of a rectangle in the same way. `checkInput` of the contract examines more: the ids, the references and a size of 0.
- Each strategy also refuses an item with a width or a height of 0, with an `UnsupportedCell`. `assertSupported` has this rule in one place, and `checkInput` of the contract reports the same item. The functions that take `Rect` objects do not test it: they skip or place such a rectangle.
- The layout of the obstacles, the sizes and the count are not in `Supports`. Each strategy supports each of their values. The benchmark measures how well.
- An obstacle that is not a rectangle has no dimension of its own. `cellOf` reports it as the container shape `holes`.
- The input format has no field for a hard order. Thus `cellOf` gives the order `free` or `soft`, and a caller asks for `hard` through the options of the strategy.

## The stages

A strategy is one function, or a pipeline of stages. Each stage is an interface, so the corpus can measure each choice of a stage with the other stages the same.

```ts
/** The size search: it gives a strategy of a fixed size the cells freeAspect and freeArea. */
interface SizeSearch {
  id: string; // "log-sweep" (packFree of 0.1.2), "breakpoints", "golden", ...
  search(input: PackInput, inner: Strategy, context: PackContext, options?: unknown): PackOutput;
}

/** The split of the free space around the obstacles and the locked items (k41, k42). It is in src/split.ts. */
interface Split {
  id: string; // "one-region" and "obstacle-cuts" (k41); "maximal-rects", "slabs" and "cells" (k42)
  split(input: PackInput): Part[];
}
/** A rectangle of the free space, in the coordinates of the container. "whole" is the container of the input. */
interface Part { id: string; x: number; y: number; w: number; h: number; whole?: boolean; }

/** The assignment of the items to the parts (k43). It is in src/assign.ts. */
interface Assign {
  id: string; // "reading-greedy", "bin-assignment", "order-flow"
  assign(items: readonly Item[], parts: readonly Part[], options?: AssignOptions): Map<string, Item[]>;
}

/** A pass after the placement, for example a compaction (k54) or an overlap removal (k53). */
interface Pass {
  id: string;
  run(input: PackInput, output: PackOutput, context: PackContext): PackOutput;
}

/** A strategy made from stages. */
function pipeline(parts: {
  id: string;
  size?: SizeSearch;
  split?: Split;
  assign?: Assign;
  place: Strategy;
  passes?: Pass[];
}): Strategy;
```

- `pipeline` computes the `supports` of the result from its stages. A size search adds `freeAspect` and `freeArea`. A split adds the container shapes and the obstacles that it supports.
- The turn of the axes is a free stage: it gives each strategy of `freeHeight` the cell `freeWidth`.
- `packParts(input, split, place, options, context)` packs the items through a split, one part after another in reading order. The packer itself chooses the items of each part.
- `packAssigned(input, split, assign, place, options, context)` gives the items to the parts first, with one of the three assignments of k43. "The items of each part" tells the rules.
- The split `one-region` gives one part with `whole`, so `packParts` gives the output of `place` with no change.
- The split `obstacle-cuts` cuts the free space at the top edge and the bottom edge of each obstacle and each locked item. Each free span of a band is a part.
- The split `maximal-rects` takes the largest empty rectangle as a part, and does so again in the free space that is left.
- The split `slabs` cuts at the left edge and the right edge of each obstacle and each locked item. Each free y-span of a slab is a part.
- The split `cells` cuts at all these edges, in the two axes. Each free cell of the grid is a part.
- With a free height, `maximal-rects`, `slabs` and `cells` give the band below the last obstacle as one part. Without a gap, each split fills the free space.
- Each stage writes one `StageTrace`, with its id, its time and its own measures (for example `pack.search.widths`, `pack.split.parts`).

## The selector

```ts
/** The cell of an input: one value for each dimension of the taxonomy. */
function cellOf(input: PackInput): Cell;

interface Selector {
  id: string; // "rule", "features", "portfolio"
  select(input: PackInput, strategies: Strategy[]): Strategy;
}
```

The selector picks only from the strategies whose `supports` holds the cell of the input (roadmap item k20). The benchmark measures each selector against the best strategy of each input.

### The portfolio

Since 0.2.6, `packPortfolio(members, options?)` is the first selector of k20. It is opt-in. No default uses it.

```ts
const p = packPortfolio(["skyline", { id: "shelf-best", strategy: "shelf", options: { fit: "best" } }]);
const { output, winner, trace } = p.pick(input);
```

- The function packs the input with each member, in the given order. Then `selectBest` of the contract picks the winner.
- The levels are `PORTFOLIO_LEVELS`: the hard breaks with `exactContainer` (`hardBreaks`), then `pack.overflow.excessArea`, then `pack.fill`.
- The hash of each member output is `outputHash`. It is the hash of the bench records, not the grid hash of the contract.
- The output of the winner gets one more trace stage, `portfolio`. Its measure `move.pick` is 1 when the winner is not member 0.
- The options `budgetMs`, `maxMembers` and `now` are the limits of `portfolio` of the contract. The option `seed` goes to each member.
- The bench gives the portfolio report from the records (`docs/BENCH.md`, "Portfolio"). The report tells which sets to try.
- Since 0.2.7, `members` can also be a function `(input) => members`. The contract checks the list of each input.
- `packPortfolio` has no default `budgetMs`. A default that reads the clock gives two layouts for one input on two computers.
- Since roadmap item k117, the option `budgetWork` is a work limit. It cuts at the same member on each computer ("The work budget").

### The per-cell portfolio

Since 0.2.7, the strategy `portfolio` packs each input with the set of its cell. It is opt-in. No default uses it.

```ts
const output = packWith("portfolio", input); // the default member count of the cell
const three = packWith("portfolio", input, { k: 3 }); // each of the 3 members of the cell
```

The cell of an input is `portfolioCell(input)`. The function reads the input only.

| Part | Value |
|---|---|
| `shape` | The `containerShape` of `cellOf` |
| `count` | `countCell` of the item count: `1` (3 or fewer), `10` (31 or fewer), `100` (316 or fewer), `1k` (3162 or fewer) or `10k` |
| `spread` | The band of `spreadOf`: the standard deviation of the natural log of `sqrt(w * h)` of each item |

The bands of the spread are `SPREAD_THRESHOLDS`:

- `identical`: below 0.02. An input with fewer than 2 items with an area has the spread 0.
- `uniform`: from 0.02 to below 0.27.
- `heavyTail`: 0.27 or more.

On the seeds 1 to 7 of the generators of `pack-screen-v1`, the sizes `uniform` give 0.26 at most, and the sizes `heavyTail` give 0.28 at least.

- The tiles of `dashboard` (0.31 to 0.37) and the words of `word-cloud` (0.35 to 0.41) are in the band `heavyTail`.
- The cards of `cards` and the case `touchObstacles` are in the band `uniform`. The case `oversize` is in the band `heavyTail`.
- `gallery`, `empty`, `one` and `exactTiling` are in the band `identical`.

The table `PORTFOLIO_SETS` gives the sets. `bench/choose-sets.ts` writes it from the records of one run (`docs/BENCH.md`, "The per-cell portfolio").

- `portfolioMembers(input, k)` gives the set of `k` members of the cell of the input. A thin cell or an unknown cell uses the set of its shape.
- A shape with no sets uses the fixed default: the sets of all the inputs.
- `portfolioDefaultMembers(input)` gives the default member count of the cell: the largest prefix of the set of 3 with a median summed time of `PORTFOLIO_FRAME_MS` or less.
- The default count comes from the CI times of the records. The count is a constant of the table, so the default output is a function of the input only.

The options of the strategy `portfolio`:

| Option | Default | Effect |
|---|---|---|
| `k` | none | 2 or 3. With `k`, each of the `k` members of the cell runs. |
| `maxMembers` | `defaultMembers` of the cell | The largest count of the members that run. Without `k`, the members come from the set of 3. |
| `budgetMs` | none | An opt-in time limit of the contract. The first member always runs. A cut member makes the output depend on the clock. |
| `budgetWork` | none | An opt-in work limit in work units ("The work budget"). The first member always runs. A cut is the same on each computer. |
| `members` | none | A fixed list of members for each input, in place of the set of the cell. It refuses `k`. |
| `key` | `pack.overflow.excessArea`, `pack.fill` | The measure ids of the pick after the hard breaks, in order. Each id is in `MEASURE_SPECS`. |

The option `key` is also an option of `packPortfolio`. Without `key` and `members`, the output does not change.

### The aspect fit

Roadmap item k62 adds `aspectFit(strategy, { targetAspect })`. It wraps a strategy for a container of free size. It is opt-in. No default uses it.

```ts
const fit = aspectFit(strategy("maxrects"), { targetAspect: 16 / 9 });
const output = fit.pack(input, { rule: "bl" }, createContext(1));
const same = packWith("aspect-fit", input, { strategy: "maxrects", options: { rule: "bl" } });
```

- A container of fixed size gives the output of the wrapped strategy, with no change.
- The target is `targetAspect`, else `aspect` of the container, else 1.
- A free height (`fixed: "width"`) keeps its width. A free width uses the same search on the swapped axes.

For a free size, the function makes a portfolio of widths around the target. It packs with the wrapped strategy at each width.

1. Member 0 is the output of the wrapped strategy on the input. Thus its own search for the size is always a candidate.
2. The ideal width is `sqrt(A * target)`. `A` is the hull area of the member 0 output.
3. Each factor of `ASPECT_FIT_FACTORS` (0.86 to 1.16) gives a width: the factor times the ideal width, plus the inset on the 2 sides.
4. A width is never below the widest item with its margins. Equal widths become one member. Thus there are 8 members or fewer.
5. A member packs with `fixed: "width"` at its width. A shape that is not a rectangle becomes a strip at the same origin, with the same holes.
6. The output of a member gets the size of its content, as a free container has.

`portfolio` of the contract picks the best member by the levels of `ASPECT_FIT_LEVELS`:

| Level | Why |
|---|---|
| `hard` | A hard break is the worst failure. The pick uses `exactContainer`. |
| `pack.overflow.excessArea` | Overflow above its bound is the worst failure that is not hard. |
| `pack.aspectError` | The aim of the wrapper. It compares the hull with the target. Values within 0.01 are a tie. |
| `pack.area` | The least area among the ties of the aspect. Values within 1% are a tie. |

- The measures read the input with `aspect` set to the target. Thus `pack.aspectError` uses the target of the wrapper.
- The output gets the trace stage `aspect-fit` (`ASPECT_FIT_STAGE`). Its measure `move.aspectPick` is 1 when the pick is not member 0.
- The id of the result is `aspect-fit(<id>)`. It keeps the family, the defaults and `deterministic` of the wrapped strategy.
- It keeps the supports of a strategy that takes a free size. It adds each free size to the supports of a strategy that packs only a strip.
- The composite strategy `aspect-fit` takes the options `strategy`, `options` and `targetAspect`.

A strategy that packs only a strip has no output of its own on a free area or a free aspect. Then member 0 is the strip at the first width.

- The first width is `sqrt(S * target)`, where `S` is the sum of the item areas. It is not below the widest item.
- `packWith("aspect-fit", input, { strategy: "sleator" })` also finds a standalone strategy. The exported object `aspectFitStrategy` finds only the registry.
- Another limit of the wrapped strategy stays. For example, `beam` packs no circle, so the wrapper throws `UnsupportedCell` for the shape.
- A wrapped strategy packs one time for each width. Thus a slow strategy needs up to 9 times its own time.

### The feature select

Roadmap item k66 (part 2) adds the composite strategy `select`. It reads 4 cheap features of the input, walks a small decision table and packs with exactly one member. It is opt-in. No default uses it.

```ts
const output = packWith("select", input); // the members rows and maxrects-bl, with SELECT_TABLE
const leaf = selectLeaf(selectFeatures(input)); // { leaf, pick }
```

`selectFeatures(input)` gives the features in one pass over the items and the obstacles:

| Feature | Value |
|---|---|
| `count` | The count of the items. |
| `fixed` | `true` when the container has `fixed: "size"`. |
| `rect` | `true` when the container is a rectangle with no obstacle of another shape. |
| `spread` | `spreadOf`: the standard deviation of `ln(sqrt(w * h))` over the items. |

`SELECT_TABLE` is data with comments. It has 3 levels or fewer. Pick 0 is `rows`, and pick 1 is `maxrects` with the rule `bl`:

<!-- select-train:begin table -->

| Leaf | Path | Pick | Wins of `maxrects-bl` in the training records |
|---:|---|---|---:|
| 0 | fixed, count below 317, spread below 0.02 | `rows` | 0 of 15 |
| 1 | fixed, count below 317, spread 0.02 or more | `maxrects-bl` | 635 of 850 |
| 2 | fixed, count 317 or more, spread below 0.27 | `rows` | 10 of 210 |
| 3 | fixed, count 317 or more, spread 0.27 or more | `maxrects-bl` | 184 of 210 |
| 4 | free, spread below 0.27 | `rows` | 49 of 490 |
| 5 | free, spread 0.27 or more, a rectangle | `rows` | 7 of 50 |
| 6 | free, spread 0.27 or more, another shape | `maxrects-bl` | 172 of 200 |

<!-- select-train:end table -->

- The script `bench/select-train.ts` fits the table and writes these rows. The fit uses all seeds of `pack-screen-v1` and `pack-free-v1`. A win is a fill ratio of 1.05 or more with no added hard break.
- The fit tests the run-time features against the wins, not the generator labels of the inputs.
- The table has the most right picks of all tables with 3 tests on a path. Each threshold is a value that other code uses: `SPREAD_THRESHOLDS` and the ends of the bands of `countCell`.
- The option `members` replaces the members, and the option `table` replaces the table. `checkSelectTable` refuses a path of more than 3 tests, a bad pick and a threshold that is not a number.
- The output gets the trace stage `select` (`SELECT_STAGE`) as its last stage. Its measures are `move.select`, `select.member`, `select.pick.<id>`, `select.leaf` and the 4 feature values.
- The measure `move.select` is 1 when the pick is not member 0. A flag feature is 1 for `true`, and `select.spread` has 3 decimals.
- A member of the leaf that does not take the cell of the input gives its place to the next member. The trace names the member that packed. With no such member, the member of the leaf throws its error.

#### The refit on two measures

The refit of roadmap item k70 tests each leaf of `SELECT_TABLE` on joint records. The table does not change, and leaf 6 keeps `maxrects-bl`.

- The records are the run `40743187036` of `layout-contract` on `joint-v2`, with the 303 inputs of the corpus. The floor comes from all pairs of each input, at the cap 1.25.
- Each leaf groups the inputs by `selectLeaf`. The 2 pairs are `rows+portfolio` and `maxrects-bl+portfolio`.
- The first measure is the floor score: `joint.fill` when the pair reaches the floor of the input, else 0. The second measure is `pack.fill`.
- A leaf changes its pick only after 3 results. On the seeds 1 and 2, `verdict()` gives `better` for the floor score, with the level 0.05. On the held-out seed 3, the mean change is above 0. On the seeds 1 and 2, `pack.fill` is not `worse`.

| Leaf | Inputs (stress) | Pick | Floor score, pick and other | Only the pick, only the other | Floor verdict for the other | p | Fill verdict for the other | Held-out change |
|---:|---:|---|---|---|---|---:|---|---:|
| 0 | 21 (3) | `rows` | 0.587, 0.559 | 1, 2 | no verdict | 0.50 | no verdict | -0.186 |
| 1 | 39 (9) | `maxrects-bl` | 0.360, 0.352 | 1, 1 | no verdict | 0.89 | no verdict | -0.035 |
| 2 | 9 (3) | `rows` | 0, 0 | 0, 0 | no verdict | 1.00 | no verdict | 0 |
| 3 | 6 (0) | `maxrects-bl` | 0.297, 0 | 3, 0 | no verdict | 0.50 | no verdict | -0.304 |
| 4 | 138 (36) | `rows` | 0.163, 0.134 | 7, 0 | worse | 0.04 | no verdict | -0.015 |
| 5 | 48 (15) | `rows` | 0.236, 0.278 | 1, 3 | no verdict | 0.26 | better | 0.041 |
| 6 | 42 (15) | `maxrects-bl` | 0.069, 0.119 | 1, 4 | no verdict | 0.25 | worse | 0.011 |

- The column "Only the pick, only the other" counts the inputs where 1 pair reaches the floor and the other pair misses it, on all seeds.
- Leaf 6 has a higher floor score with `rows`, but the verdict does not support it, and `pack.fill` falls from 0.667 to 0.557.
- The 4 inputs of leaf 6 where only `rows` reaches the floor are all stress inputs. Without the stress inputs, leaf 6 has 1 input against 0.
- Leaf 5 is the nearest change: the fill is better and the held-out change is above 0, but 48 inputs do not support the floor score. A change needs a corpus with more inputs in this leaf.
- The family of the verdict is the cell `sizes`. The families `containerShape` and `count`, and the run without the stress inputs, also give no change of a pick.
- The records come from `packing` 0.2.16. A change of the table needs a new joint run, but this refit changes nothing.
- The analysis uses the private package `joint` of `layout-contract`, so it is not a command of this repository.

### The random restarts

Roadmap item k78 adds the composite strategy `restarts` (catalog row `search-random-restart`, Yang 2013). It packs with one member in some random orders and keeps the best output. It is opt-in. No default uses it.

```ts
const output = packWith("restarts", input); // 16 restarts of maxrects-bl, the change swap
const rows = packWith("restarts", input, { member: "rows", iterations: 32, perturb: "shuffle-blocks" }, 7);
```

| Option | Default | Value |
|---|---|---|
| `member` | `maxrects` with the rule `bl` | A strategy id, or a `PortfolioEntry` with options. The strategy has the option `sortOrder`. |
| `iterations` | 16 | The count of the restarts, restart 0 included. A whole number of 1 or more. |
| `perturb` | `swap` | The change of the order: `swap`, `shuffle-blocks` or `shuffle` (`RESTART_PERTURBS`). |
| `strength` | 0.1 | The share of the positions that move, from 0 to 1. |
| `key` | the key of `PORTFOLIO_LEVELS` | The measure ids of the key after the hard breaks, as for `packPortfolio`. |
| `limitTime`, `budgetMs` | `false`, none | With `limitTime`, the time limit `budgetMs` cuts the later restarts. Restart 0 always starts. |
| `budgetWork` | none | The work limit in work units ("The work budget"). Restart 0 always starts. A cut is the same on each computer. |

- Restart 0 is the member with its options. Thus the result is not worse than the member on the key. A tie keeps the earlier restart.
- The order of the member is the rank order of the items, then a stable sort by its `sortOrder`. The sizes have the margins and the gap.
- Each later restart changes that order, and packs a copy of the input with the items in the new order and no rank. The member gets the sort order `input`. The ids stay.
- `swap` makes `ceil(strength * n / 2)` random swaps of two adjacent items, at least 1.
- `shuffle-blocks` shuffles each block of near-equal keys. The keys of a block differ from its first key by `strength` of that key or less.
- `shuffle` gives a full random order. It does not read `strength`.
- Restart `i` gets the random numbers `stepRandom(seed, "restarts:<i>")` of the contract. The same seed gives the same output and the same trace measures.
- The output gets the trace stage `restarts` (`RESTARTS_STAGE`). Its measures are `move.restartPick`, `restarts.run` (the index of the pick) and `restarts.runs`.
- The cost of one call is `iterations` packs of the member, and the key of each output.

### The work budget

Roadmap item k117 adds a work limit to `packPortfolio`, the strategy `portfolio` and the strategy `restarts`. It is opt-in. No default uses it.

```ts
const output = packWith("restarts", input, { budgetWork: 16000 }); // the same restarts on each computer
const pick = packPortfolio(["rows", "skyline"], { budgetWork: 5000 }).pick(input);
```

The time limit `budgetMs` reads the clock. Thus a cut by it can give a different output on a different computer. The work limit counts work units, not milliseconds. Thus the output is a function of the input, the config and the seed.

The work unit is one item in one pack of a single strategy. `packWork(input, output)` gives the work of one output:

- The work is the item count of the input, at least 1, times the count of the packs.
- The count of the packs is 1, plus the measure `pack.search.widths` of each trace stage. Thus the size search `log-sweep` counts each width that it tried.
- An output with the measure `work.spent` comes from a composite with a work limit. Then `packWork` gives that value.

Why this unit:

- Each member reports it with no new code: the item count is in the input, and `pack.search.widths` is in the trace of each output.
- It follows the cost. A pack of a free container tries some 60 widths, so it costs some 60 times more than a pack of a fixed container.
- A count of the placements that each strategy tried needs a new counter in each strategy. The item count of each pack is a good enough estimate for a limit.

The stop rule:

1. Member 0 (restart 0) always runs. A member that starts always finishes.
2. Before member `i` above 0 starts, the composite compares the work of the members that ran with `budgetWork`. When the work is equal to `budgetWork` or more, member `i` and each later member get the status `cut`.
3. A member that throws costs its item count, at least 1.
4. The pick uses only the members that ran, with the same key and the same tie rules as with the time limit. A tie keeps the earlier member.

- With `budgetMs` too, the limit that ends first cuts. When the work limit cuts first, the flag `deterministic` of the trace stays `true`.
- A large `budgetWork` gives the output of the run with no limit. A small `budgetWork` gives the same partial output on each call.
- With `budgetWork`, the trace stage `portfolio` or `restarts` also has `work.spent`, `work.budget` and `work.stopped`. The value of `work.stopped` is 1 when the limit cut a member.
- The option `budgetWork` is a whole number of 0 or more. Another value causes a `RangeError`.
- A composite member with no work limit counts only the packs of its winner. Only a member with `budgetWork` reports its full work.

In `packSpace`, the options `portfolio`, `cell-portfolio` and `restarts` have the switch param `limitWork` (default `false`) and the param `budgetWork`. The param `budgetWork` is an enum of the 4 values 4000, 16000, 64000 and 256000, with the default 16000. The option `budgetWork` of a strategy takes each whole number. Thus no default config has a work limit.

The counts of `spaceSize` changed with k117. Only the meta configs changed:

| `spaceSize` | Before k117 | Since k117 |
|---|---:|---:|
| `base`, 3 levels and 1 level | 2973 and 891 | 2973 and 891 |
| `meta`, 3 levels | 37049239404514333362 | 185246197022536252434 |
| `meta`, 1 level | 13341577899037878 | 66707889492003174 |
| `meta` for `rect`, 3 levels | 36862574914409402550 | 184312874572011669750 |
| `meta` for `rect`, 1 level | 13266726236504962 | 66333631179345730 |
| `meta` for `circle` or `polygon`, 3 levels and 1 level | 5940 and 1780 | 5940 and 1780 |

- The work limit gives 5 param points at each level count: no limit, then the 4 values of `budgetWork`. The options `bbox`, `select` and `aspect-fit` do not change.
- The meta count with 3 levels is more than `10n ** 20n`. Thus `spaceSize` gives it only with a `maxMeta` of `10n ** 21n` or more.

### Shapes by their bounding boxes

Roadmap item k91 adds the composite strategy `bbox` (catalog row `bbox-shapes`, idea S2 of the survey). It packs items of each shape kind: `rect`, `polygon`, `circle` and `free`. It is opt-in. No default uses it.

```ts
const output = packWith("bbox", input); // maxrects-bl on the bounding boxes
const lower = packWith("bbox", input, { member: "skyline", turn: true });
```

| Option | Default | Value |
|---|---|---|
| `member` | `maxrects` with the rule `bl` | A strategy id, or a `PortfolioEntry` with options. |
| `turn` | `false` | With `true`, `bbox` turns each turnable item that is not locked. Then the member gets no turnable item. |

- The member packs one rectangle for each item: the bounding box of its shape (`boundsOf` of the contract). The margin and the other fields stay.
- The placement of an item is the place of its box minus the offset of the bounding box. Thus each shape is inside its box.
- Thus no two shapes overlap when no two boxes overlap. `packHard` of the contract tests the bounding boxes for each pair that is not two circles, so its count is safe.
- `PACK_HARD_RULES` of the contract declares `no-overlap` and `in-container` with a safe count on `polygon`, `circle` and `free`. `ruleLevel` gives `safe` for them.
- `packConfig` checks a `bbox` config with `checkShapes` at the level `safe`. A config of a shaped placement also gets the level `safe` (roadmap items k90, k94 and k200). Each other config gets the strict check, so it refuses a shape.
- A locked item keeps its position. Its box is at the position plus the offset.
- With `turn`, a turn wins when its box area is smaller, then when its box is lower. A tie keeps the item unturned.
- A turn of 90 degrees does not change the area of a bounding box. Thus only the lower box decides a turn.
- Without `turn`, the member decides the turns. A turn of the member turns the shape.
- An input with no shape and without `turn` gives the output of the member, byte for byte.
- The measures of the box area stay `rect` only (roadmap item k75). The measure `pack.shapeFill` gives the shape area with `boxArea` of the contract.
- On a `free` shape, `pack.shapeFill` is an upper bound (contract 0.2.17). `checkShapes` accepts it there only at the level `bound`.
- `packConfig` does not check the measures of a `bbox` config. Thus the level `safe` of the hard rules stays, and a free shape packs.
- The measures read the box that `bbox` places for a shape item: the bounding box of the shape at its place, not `w` by `h` (roadmap item k113).
- Thus the hull, `pack.fill`, `pack.whitespace`, the overflow measures and `pack.shapeFill` use the same boxes. Each share stays from 0 to 1.
- In `packSpace`, the option `combine.bbox` supports each shape kind. Its members have `view: "bounds"`, so `checkConfig` checks them with the kind `rect`.
- Thus `spaceSize` with a shape kind counts the `bbox` configs: 5940 meta configs with 3 levels, and 1780 with 1 level.
- With `free` it counts 0 base configs. With `polygon` it counts the base configs of `near-rects`, `phi-nlp`, `raster-nofit`, `polygon-blf` and `polygon-gls`. With `circle` it counts the base configs of `hole-degree` (roadmap item k90), `circle-quasi-physical` (roadmap item k94), `circle-threshold` (roadmap item k100), `front-chain` (roadmap item k93) and the packers of outlines.

### A raster no-fit

Roadmap item k92 adds the function `packRasterNofit` (idea S3 of the survey, catalog row `nest-raster-brkga`). It packs free forms on a grid of cells. This first slice is a standalone function. It is opt-in. The strategy `raster-nofit` wraps it, and no default uses it.

```ts
const output = packRasterNofit(input, { cell: 0.5, trials: 1024, seed: 7 });
```

| Option | Default | Value |
|---|---|---|
| `cell` | a quarter of the shortest box side, at most 1024 cells across the width | The side of a cell. `rasterCell` snaps it down to 20 significant bits, so each grid line is an exact double. |
| `trials` | `64` | The count of decoded orders. It is the only limit of the search: the function reads no clock. |
| `seed` | `0` | The seed of the moves. The same input and seed give the same bytes. |

- `rasterCover` gives the cells of a shape, as spans for each row. Each item also keeps its holes free, so a small item can nest in a hole.
- The function places each item in an order at its first free place: the lowest row, then the lowest column.
- The search starts from 4 orders: by area, by height, by width and in input order. Then it swaps or moves items in the best order.
- The best order has the fewest overflow items, then the shortest length, then the smallest sum of the bottoms.
- An item with `turnable: true` can take a turn of 90 degrees. It takes the orientation with the lower bottom.
- The trace measures are `pack.overflow`, `raster.cell`, `raster.trials` and `raster.coverShare`. No measure holds a time.

The rounding rule keeps each answer conservative. A placement that is valid on the grid is valid on the real shape.

- An axis edge fills a cell only when it is strictly inside the open cell, by an exact compare of doubles. Thus an edge on a grid line fills no extra cell.
- A sloped edge or a curve fills each cell that it enters, after the cell grows by a pad of `2**-20` cells.
- A cell with no border in it takes the state of its center, by `regionHitsRect` of the contract.
- The test `src/raster-nofit.test.ts` proves the claim on made-up shapes. It splits them into convex parts, and it compares the placed parts in exact `BigInt` arithmetic.
- That test does not use the exact predicates of `@mark1russell7/predicates`: its own integers prove the result apart from the code of the package.
- The walls use the real extent of the shape and an exact sum. Thus a partial cell of a shape can pass the wall of a rectangle container.
- A container with a shape keeps only the cells that are fully in it.

The cell side is the main cost of this method. A larger cell gives a faster pack and a lower density.

- Each sloped edge wastes up to one cell of width along its length. An edge on a grid line wastes nothing. A shape on a grid has no cost.
- The shape of the cost is `raster.coverShare`: the area of the shape over the area of its cells. The bench below measures the density that this cost removes.
- A shape whose box does not start on a grid line can lose up to one cell at a wall.
- A sloped edge through a grid corner fills an extra cell, because of the pad.
- A locked item off the grid is a float sum, so each of its edges fills the cells near it by the pad.

The function refuses these inputs with a `RangeError`:

- A container with a `fixed` value other than `size` or `width`.
- A container with a shape other than `rect` and no fixed height, or with an `inset`.
- A `gap`, a list `pairGaps`, and a margin on an item.
- A bad `trials` value, and a grid with more than `RASTER_NOFIT_MAX_CELLS` cells.

The bench `bench/raster-nofit.ts` compares the density with published values. `docs/BENCH.md` tells how to read it.

- The published values are from Table 2 of Gardeyn, Vanden Berghe and Wauters (2025, arXiv 2509.13329, CC BY 4.0). The density is `100 * area / (width * length)`.
- Only `shapes0` has the same turns as this function: none. It is the one comparison of the same problem.
- Each other instance has fewer turns here, so the row has the label `fewer`. A layout of the row is valid in the original. The row is not a fair comparison.
- The table has the values of ROMA (Sato 2019), so this repository copies them from the table. It did not read the paper.
- Mundim 2017 and Sato 2019 have no free full text. Thus this repository makes no claim of parity with them, and it has no value from them.

### Circles by the maximum hole degree

Roadmap item k90 adds the single strategy `hole-degree` (catalog row `circle-hole-degree`, idea S1 of the survey). It packs circle items directly, not their bounding boxes. It is opt-in. No default uses it.

```ts
const output = packWith("hole-degree", input); // 8 halving steps of the height
const strip = packWith("hole-degree", input, { steps: 0 }); // the open strip only
```

| Option | Default | Value |
|---|---|---|
| `steps` | 8 | The count of the halving steps of the height search, from 0 to 32. A container of fixed size does not read it. |

The rule is A1.0 of Huang, Li, Akeb and Li 2005 (`Huang 2005` in [`CATALOG.md`](research/CATALOG.md)):

1. A corner place of a circle touches two items: two placed circles, a placed circle and a side, or two sides. It overlaps no item.
2. The hole degree of a corner place is `1 - d / R`. `R` is the radius of the circle. `d` is the least distance to the other items and the sides.
3. The "other items" are each item but the two items of the corner. Thus a hole degree of 1 tells that a third item also touches the circle.
4. At each step, the strategy examines each corner place of each unplaced circle. The place with the largest hole degree wins.
5. The run stops when each circle has a place, or when no circle has a corner place. A circle with no place goes to the overflow.

The rest is a choice of this project:

- A tie of the hole degree goes to the larger circle, then to the lower `y`, then to the lower `x`, then to the earlier item of the input.
- The first step has only the corner places of two sides. Thus the first circle goes into a corner of the container.
- For a container of free height, the first run has an open bottom. Its height is the high bound of a search.
- The low bound is the largest diameter, or the circle area over the width when that is more. Each step halves the range.
- A step that places each circle sets the high bound, else the low bound. The output is the lowest run that placed each circle.
- `R` is the radius plus the largest side of the margin plus half the gap. Thus two circles are `mA + gap + mB` apart, as in decision 3.
- A pair of `pairGaps` has its centers apart by the two radii and its gap, or by the two `R` when that is more.
- The sides of the container are the container less the inset, grown by half the gap. Thus a circle is apart from a side by its margin and the inset.
- The placement of an item is the center of the circle minus the center of the shape in the box. The output never turns an item.
- The strategy reads no random number and no clock. The trace has the time of the run and the count of the runs, `holeDegree.runs`.

The checks:

- `circleOverlaps(input, output)` counts the pairs of circles that overlap, by the distance of their centers. It calls the rule of the contract and adds `input.gap`.
- `packHard` of the contract and `checkHard` count two circles by distance (rules of version 2). Two circles that touch on a diagonal have boxes that overlap, and they do not break the rule.
- The count `in-container` of `packHard` is exact for a circle in a rectangle. Its bounding box touches the sides at the same points.
- `packConfig` checks a `hole-degree` config with `checkShapes` at the level `safe`, as a `bbox` config.

In `packSpace`, the option `placement.hole-degree` has the param `steps` and supports only `circle`. Constraints keep the order `input` and the size search `none` with it.
The order `input` and the options `none` support `rect` and `circle`. The count changes:

| Count | Before k90 | After k90 |
|---|---|---|
| Base configs, 3 levels | 2970 | 2973 |
| Base configs, 1 level | 890 | 891 |
| Meta configs, 3 levels | 36862574914409402550 | 37049239404514333362 |
| Meta configs, 1 level | 13266726236504962 | 13341577899037878 |
| Base and meta configs for `circle`, 3 levels | 0 and 5940 | 3 and 5940 |
| Base and meta configs for `rect`, 3 levels | 2970 and 36862574914409402550 | the same |

The meta counts with 3 levels are more than the default `maxMeta` of 1e18. Thus `spaceSize` gives them only with a larger `maxMeta`, for example `10n ** 20n`. Since k117, the count needs `10n ** 21n` ("The work budget").
The size search `none` goes only with `push`, `hole-degree`, `circle-quasi-physical` (roadmap item k94) and `circle-threshold` (roadmap item k100). Each other placement, `guillotine` too, needs `log-sweep`, as before k90.

The limits:

- It supports only circle items. An item with no shape is a rectangle. A rect, a polygon or a free shape throws `UnsupportedCell`.
- It supports only a rectangle container of fixed size or of fixed width. Obstacles and locked items throw `UnsupportedCell`.
- The margin of a circle is a ring with the largest side of its margin. A margin with different sides is larger than the item asks.
- It has no look-ahead step (A1.5 of the paper) and one start only. It does not try other first circles.
- The cost of one run grows with about the cube of the count of circles. The height search makes `steps + 1` runs.
- `strategies` does not have it, because each corpus of the benchmark has only rect items. `shapeStrategies` has it, and `strategy(id)` finds it.

The circle family of `bench/shape-inputs.ts` (seeds 1 to 5, 30 circles) gives this mean `pack.shapeFill` (`bench/hole-degree.test.ts`):

| Container | `hole-degree` | `bbox-maxrects-bl` | `bbox-skyline` |
|---|---|---|---|
| Free height | 0.816 | 0.692 | 0.631 |
| Square of fixed size | 0.673 | 0.692 | 0.631 |

On a square, `hole-degree` fills the 4 corners first. Thus its hull is the full square, and the hull of a `bbox` member is smaller.

### Circles in a circle by the overlap energy

Roadmap item k94 adds the single strategy `circle-quasi-physical` (catalog rows `circle-quasi-physical`, `circle-quasi-human` and `circle-mbh`, idea S5 of the survey). It packs circle items into a circle container. It is opt-in. No default uses it, and `pack()` does not choose it.

```ts
const input = { container: { fixed: "none", shape: { kind: "circle", cx: 0, cy: 0, r: 1 } }, items };
const output = packWith("circle-quasi-physical", input, { iterations: 2000 }, seed);
const radius = output.size.w / 2;
```

The method comes from these sources:

1. The energy is the sum of the squares of the overlaps of each pair and of each circle with the wall (Wang 2002, Huang 2011b). A layout with energy 0 has no overlap.
2. A limited-memory BFGS solve lowers the energy from a start layout.
3. A move leaves a local minimum. It relocates the circle with the most overlap to the best of 24 random places (Huang 1999), swaps two circles of near radii, or shakes some near circles.
4. The search keeps a move only when the energy after the solve is lower (Addis 2008a).
5. The solve works at a target radius below the best radius. A second solve has the radius as a variable with a small penalty on it, as in the container adjustment of Lai 2022.
6. A last step scales the centers until no pair overlaps, and it reads the outermost circle. Thus each radius of the output is exact. It is not a result of an energy tolerance.

| Container | Result |
|---|---|
| `fixed: "none"` | The smallest radius of the search. `size` is the diameter, and the center is the corner of the shape plus the radius. The radius in the shape does not count. |
| `fixed: "size"` | The radius of the shape. The search stops at the first layout with no overlap. A circle larger than the container goes to the overflow. |

- At the end of the moves, a fixed container with an overlap puts the circle with the most overlap in the overflow, until the others have no overlap.
- In a fixed container, the last scale can move a circle out of the wall by a share of `1e-9` of the radius.
- The option `iterations` is the count of the moves. The default is 256, and the largest value is 65536. The limit `budget.steps` of the context caps it.
- The strategy does not read the limit `budget.ms`, because it reads no clock. The time of its trace stage is 0. Thus the same input and seed give the same bytes, the trace too.
- The random numbers come from `context.rng`. The arithmetic has only the four operations and the square root, so the bytes do not depend on a trigonometry library.
- `gap`, `margin`, `pairGaps` and `inset` have the same meaning as for `hole-degree`. An obstacle, a locked item and a group throw `UnsupportedCell`.
- The cost of one solve step is `O(n^2)`. Thus the strategy is for some hundreds of circles at most.
- The function `circlesOutside(input, output, tolerance?)` counts the circles out of a circle container by the center distance. It calls the rule of the contract, and `in-container` of `checkHard` uses the same rule.

In `packSpace`, the option `placement.circle-quasi-physical` has the param `iterations` and supports only `circle`. Constraints keep the order `input` and the size search `none` with it.
The param stops at 1024, not at 65536. Each value is one base config. Without the limit, 65537 configs are 29 % of the base configs. A draw takes them as members, and a rect input refuses them.
Each named config keeps its id, and the output of each old config does not change. The count changes:

| Count | Before k94 | After k94 |
|---|---|---|
| Base configs, 3 levels | 2973 | 2976 |
| Base configs, 1 level | 891 | 892 |
| Meta configs, 3 levels | 277869295533810375192 | 279274944857694858960 |
| Meta configs, 1 level | 100061834238419076 | 100625752757509316 |
| Base and meta configs for `circle`, 3 levels | 3 and 5940 | 6 and 5940 |
| Base and meta configs for `rect`, 3 levels | 2970 and 276469311858023490660 | the same |

The meta configs take base configs as members, so their count grows. The sampler of the whole space reads these counts. Thus some uniform draws of a seed change, and the space has one more stratum (`docs/BENCH.md`).
The site lists the strategy in its cards. Its demo and its compare page have only rectangle containers, so they do not offer it.

`docs/BENCH.md`, "Circles in a circle against the literature", compares the radii with the best-known radii.

### Circles on a front chain

Roadmap item k93 packs the circles of a group outward from the middle, with no search. `packFrontChain` is in `src/front-chain.ts`, and the strategy is `front-chain`. The method is the circle packing of Wang 2006. The full paper was not read: the rule comes from the catalog and from the known form of the method in `d3-hierarchy`.

1. The first two circles touch, and the third one touches both. They are the front chain: a closed ring around the pack.
2. Each next circle goes outside of the pair of neighbours that is nearest to the center. It touches both.
3. When it overlaps a circle of the chain, the chain takes the shorter way to that circle. Then step 2 tries the new pair.
4. The circle goes on the chain between its two neighbours.

- The center is the center of the first circle, or the center of area of the pack. The function packs with both and keeps the smaller container.
- The option `order` is `radius` or `input`. `radius` puts the largest circle first. `input` keeps the reading order, so the first circles are in the middle.
- `enclosingCircle` in `src/enclosing-circle.ts` gives the container. It adds the circles in a random order from a seed and keeps a basis of 3 circles at most (Welzl 1991, Matoušek 1996). Its expected count of tests is linear.
- `circleTreemap` packs a tree. The area of a leaf is in the ratio of its weight, and the smallest circle around the children of a branch gives the branch.
- In a circle of a fixed size, the pack goes to the center. When it is too large, the last circles of the order go to the overflow until the rest fits.
- The function takes a free container or a fixed circle, the gap, the margins and the inset. It refuses a strip, an obstacle, a lock, `pairGaps` and a shape that is not a circle.
- The trace stage `front-chain` has the radius, the circles on the last chain, the cuts of the chain and the center that won.

### Circles by a threshold search

Roadmap item k100 adds the single strategy `circle-threshold` (catalog rows `circle-threshold` and `circle-solution-hashing`, idea S11 of the survey). It is opt-in. No default uses it, and `pack()` does not choose it.

```ts
const output = packWith("circle-threshold", input, { iterations: 2000 }, seed);
```

It takes the inputs of `circle-quasi-physical`, and the two strategies share the energy, the solve, the moves and the exact last step (`src/circle-energy.ts`). Only the search differs:

1. **Threshold.** The search also accepts a worse layout, when its energy is above the current energy by less than a share (Lai 2022). The share starts at 5 %. It grows after each refused layout, to 15 % at most, and it falls after each worse layout that the search accepts.
2. **Memory.** A hash of each layout finds a layout that the walk saw before, and the walk does not accept it again (Zhou 2025). The hash comes from the graph of the contacts and from the radii. Thus a turn, a mirror image and a swap of two equal circles have one hash.
3. **Kicks.** After `3 n` moves with no lower energy, a kick moves a share of the circles. The shares are 10 %, 20 %, 40 % and 80 %, one after the other.
4. **Radius.** A new lowest energy gets a radius solve. A smaller radius gives a lower target, and the memory starts empty.

- The catalog summaries and the abstracts of the two papers gave the ideas. The full papers were not read, so this strategy is not a copy of their algorithms. It has no Voronoi diagram for the empty places.
- Two different layouts can have one hash. The cost is one skipped move, and a layout does not break.
- The trace stage `circle-threshold` has the measures of `circle-quasi-physical` and also `circles.repeats`, the count of the moves to a layout that the walk saw.
- The option `iterations`, its limits, the refused inputs and the overflow are the same as for `circle-quasi-physical`.
- For 10 to 16 circles with unequal radii, the mean radius is 0.2 % to 1.1 % smaller at the same work. For 20 circles and for equal circles there is no gain. `docs/BENCH.md` has the table.
- The memory is a part of the gain. Without it, the mean radius of 10 unequal circles over 8 seeds is larger, and a test of the strategy fails.

In `packSpace`, the option `placement.circle-threshold` has the param `iterations`, from 0 to 1024. Its constraints are the same as for `circle-quasi-physical`. Each named config of before keeps its id.

### The goal-driven ruin and recreate

Roadmap item k79 adds the composite strategy `ruin-recreate` (catalog row `search-ruin-recreate`, idea R5 of the survey). It is opt-in. No default uses it.

```ts
const output = packWith("ruin-recreate", input); // 64 iterations around maxrects-bl
const chain = packWith("ruin-recreate", input, { member: "skyline", ruin: "adjacent", strength: 0.5 }, 7);
```

| Option | Default | Value |
|---|---|---|
| `member` | `maxrects` with the rule `bl` | A strategy id, or a `PortfolioEntry` with options. The strategy has the option `sortOrder`. |
| `iterations` | 64 | The count of the ruins. A whole number of 0 or more. With 0, the output is the output of the member. |
| `ruin` | `mixed` | The ruin: `region`, `random`, `adjacent`, or `mixed` for one of the three at random (`RUIN_KINDS`). |
| `strength` | 0.3 | The largest share of the placed items that one ruin removes, from 0 to 1. One ruin removes 1 item or more. |
| `shrink` | 0.005 | The share by which a met goal makes the free side of the goal box smaller, from 0.001 to 0.5. |

The search:

1. The member packs the input. Its layout is the first layout and the first best layout.
2. A ruin removes `k` placed items. `k` is a random whole number from 1 to `ceil(strength * placed count)`.
3. `region` removes the `k` items nearest to a random point of the goal box. `random` removes `k` random items.
4. `adjacent` starts at a random item. Each next item is the item nearest to the last one, by the distance between their boxes.
5. The recreate packs the removed items and the unplaced items with the member. The kept items are locked items of that input.
6. The recreate order is the rank order and the `sortOrder` of the member, or a random order with the sort order `input`. Each one has the chance 0.5.
7. The search accepts a candidate that is not worse than the current layout. A candidate that is better than the best layout becomes the best layout.

The compare of two layouts is the pick of `restarts`:

- The key is the hard breaks, then the levels of `PORTFOLIO_LEVELS`: `pack.overflow.excessArea`, then `pack.fill`. `selectBest` of the contract compares the two layouts.
- A tie on each level keeps the current layout or the best layout. Thus a tie is accepted, but it is not a new best layout.
- The key is the same for each container. A fixed container does not rank by the count of placed items first.

The goal:

- A container of fixed size has no goal box. The search stops early when each item is placed.
- On a free side, the goal is a box of fixed size. Its first size is the size of the member output, with the free side smaller by `shrink`.
- The recreate packs into the goal box. An item outside the box is unplaced, and the next ruins try to place it.
- When each item of the member layout is in the goal box, the goal is met. The search keeps the layout when the key finds it better.
- Then the free side of the goal box gets smaller by `shrink` again. The items outside the new box become unplaced.
- With `fixed: "none"`, the goal box shrinks its long side for the target aspect. The search stops when no free side can shrink.
- A free side does not shrink below the far edges of the locked items and the obstacles.

The rules of the output:

- Locked items and obstacles stay at their places. A ruin never removes them. A movable obstacle and a group give `UnsupportedCell`.
- The supports are the union of the supports of the 5 placement strategies, with the fixed obstacles and the free or soft order.
- A cell that the member does not support gives `UnsupportedCell` from the member.
- In a free container with a polygon shape, the goal box is a rectangle. The holes of the polygon become obstacles of the recreate.
- A free container keeps the overflow of the member. In each container, the output is not worse than the output of the member by the key.
- The output is the output of the member when no candidate is better. Else it is the best layout, with the placements in rank order.
- Iteration `i` gets the random numbers `stepRandom(seed, "ruin-recreate:<i>")` of the contract. The same seed gives the same output, byte for byte.
- The budget is the count `iterations`. The strategy reads no clock.
- `iterations` is already a budget of work with no clock. Thus `ruin-recreate` has no option `budgetWork`.
- The output gets the trace stage `ruin-recreate` (`RUIN_RECREATE_STAGE`). Its measures are in the table below.
- The cost of one call is at most `iterations` packs of the member. Each pack has only the removed items and the unplaced items.

| Measure | Value |
|---|---|
| `move.ruinRecreate` | The count of the new best layouts. 0 means that the output is the output of the member. |
| `ruin-recreate.iterations` | The count of the iterations that ran. The search stops before `iterations` when it has no goal. |
| `ruin-recreate.accepted` | The count of the accepted candidates. |
| `ruin-recreate.goalSteps` | The count of the met goals. In a fixed container, the count of the accepted candidates that placed more items than the best. |
| `ruin-recreate.bestAt` | The iteration of the best layout, or 0 for the member layout. |

The choices of this project that differ from the sources:

- This strategy follows only the general method of the two sources: a goal that becomes harder after each success, and a ruin and recreate search toward it.
- Gardeyn & Wauters (EJOR 2022) pack bins of some sizes with guillotine cuts. This strategy packs one container, with no bins and no guillotine rule.
- Wei, Oon, Zhu & Lim (EJOR 2013) set a goal for bins. This strategy sets a goal box for each free side of one container.
- The recreate uses the member of the strategy. It does not use a placement rule of the sources.
- The three ruins, the shrink factor and the random recreate order are the choices of this project.
- The acceptance rule is the pick key of `restarts`, not a rule of the sources.
- The budget is a count of iterations, not a time limit. Thus the output does not depend on the clock.

A local comparison (2026-10-28) used 180 inputs of the classes corpus: the counts 20, 40 and 60, with the seeds 1 to 3.
The inputs are 90 fixed containers and 90 `freeHeight` containers. The table gives the medians of `pack.fill` and `pack.gap`, and the mean of `pack.overflow.rate`.
The CI benchmark measures the entries on the full corpus.

| Entry | Fill, all | Gap, all | Fill, fixed | Gap, fixed | Overflow rate, fixed | Fill, free | Gap, free |
|---|---|---|---|---|---|---|---|
| `maxrects-bl` | 0.9025 | 0.0800 | 0.9525 | 0.0515 | 0.6529 | 0.8750 | 0.1110 |
| `restarts-maxrects-bl-k16` | 0.9230 | 0.0685 | 0.9585 | 0.0460 | 0.6529 | 0.8900 | 0.0895 |
| `ruin-recreate-maxrects-bl-k64` | 0.9130 | 0.0670 | 0.9595 | 0.0435 | 0.6299 | 0.8775 | 0.1030 |
| `skyline` | 0.8665 | 0.1375 | 0.9460 | 0.0585 | 0.6677 | 0.7790 | 0.2110 |
| `ruin-recreate-skyline-k64` | 0.8675 | 0.1300 | 0.9495 | 0.0565 | 0.6584 | 0.7815 | 0.2045 |

- In fixed containers, `ruin-recreate-maxrects-bl-k64` has the best fill, the smallest gap and the lowest overflow rate of the five entries.
- In `freeHeight` containers, `restarts-maxrects-bl-k16` is better. The goal box of `ruin-recreate` improves the member by a small step only.
- An earlier rule ranked a fixed container by the count of placed items first. It gave the fill 0.8780 and the gap 0.1415 for fixed containers.

The CI benchmark (run 40805929127, 2026-10-29) used the 500 inputs of `pack-classes-v1`. The table gives the median `pack.gap`.

| Entry | Gap, all | Gap, fixed | Gap, free |
|---|---|---|---|
| `maxrects-bl` | 0.0610 | 0.0350 | 0.0850 |
| `restarts-maxrects-bl-k16` | 0.0540 | 0.0310 | 0.0750 |
| `ruin-recreate-maxrects-bl-k64` | 0.0550 | 0.0310 | 0.0840 |
| `skyline` | 0.1240 | 0.0490 | 0.2030 |
| `ruin-recreate-skyline-k64` | 0.1150 | 0.0470 | 0.1990 |

- The run has 0 hard breaks and 0 results that are not deterministic.
- In fixed containers, `ruin-recreate-maxrects-bl-k64` is level with `restarts-maxrects-bl-k16`.
- In `freeHeight` containers, it gains only 0.001 on its member. The `restarts` entry gains 0.010.

The counts of `packSpace`:

- `combine` gets the option `ruin-recreate` with 1 member and the params `iterations`, `ruin`, `strength` and `shrink`.
- The named configs are `ruin-recreate`, `ruin-recreate-maxrects-bl-k64` and `ruin-recreate-skyline-k64`. The benchmark has the last two as entries.
- Each base config gives 108 new meta configs with 3 levels: 3 values of `iterations`, 4 of `ruin`, 3 of `strength` and 3 of `shrink`.
- With 1 level, each base config gives 4 new meta configs, one for each value of `ruin`. The table gives the counts before k79 and since k79.

| `spaceSize` | Before k79 | Since k79 |
|---|---|---|
| 3 levels, `maxMeta: 10n ** 21n` | 185246197022536252434 | 185246197022536573518 |
| 1 level | 66707889492003174 | 66707889492006738 |
| 3 levels, `shapes: ["rect"]` | 184312874572011669750 | 184312874572011990510 |
| 1 level, `shapes: ["rect"]` | 66333631179345730 | 66333631179349290 |

- The base configs stay 2973 and 891, and 2970 and 890 for `rect`. The counts for the other shape kinds do not change.
- `ENTRIES` of the benchmark: 30 before, 32 after. `composites`: 5 before, 6 after. The meta options of `spaceCounts`: 6 before, 7 after.
- The test of `rect-scattered` in `src/corpus.test.ts` counts only the single strategies. Its count stays 6.

### The order `graph-bfs` in `packSpace`

- The stage `order` has the option `graph-bfs` since layout-stack item L34. It is the last option, so a config of an old option keeps its `configId`.
- `configOfStrategy` gives a point for `rows`, `skyline`, `shelf`, `maxrects` and `guillotine` with this order. The placement `push` does not read `input.links`, so a constraint refuses it.
- `packConfig` gives the output of `packWith`. Without links, the order is `area-desc`.
- A meta strategy with such a member starts at the graph order. `memberOrder` reads `input.links`, and `ruin-recreate` moves the links to its new item list.
- After L34 the base configs were 3564 and 1068, and 3561 and 1067 for `rect`. The table gives the meta counts. The rule `wire` of k136 raises these counts.

| `spaceSize` | Before L34 | Since L34 |
|---|---:|---:|
| `meta`, 3 levels | 277869295533810375192 | 688291902860755874904 |
| `meta`, 1 level | 100061834238419076 | 248007594904236900 |
| `meta` for `rect`, 3 levels | 276469311858023490660 | 685398465078246361680 |
| `meta` for `rect`, 1 level | 99500446769432000 | 246846729112282916 |
| `meta` for `circle` or `polygon`, 3 levels and 1 level | 5940 and 1780 | 7122 and 2134 |

- The draws of the sampler changed, because the counts changed. A sample of a seed before L34 and after L34 has other configs.

### The overlap minimization

Roadmap item k80 adds the composite strategy `overlap-min` (catalog row `nest-gls-overlap`, idea R6 of the survey). It is opt-in. No default uses it.

```ts
const output = packWith("overlap-min", input); // 8192 moves around maxrects-bl
const strip = packWith("overlap-min", input, { member: "skyline", iterations: 2048, step: 0.02 }, 7);
```

| Option | Default | Value |
|---|---|---|
| `member` | `maxrects` with the rule `bl` | A strategy id, or a `PortfolioEntry` with options. The member packs the first layout. |
| `iterations` | 8192 | The largest count of the box moves. A whole number of 0 or more. With 0, the output is the output of the member. |
| `step` | 0.01 | The share by which each cut makes the strip shorter, from 0.001 to 0.5. |

The search:

1. The member packs the input. Its layout is the first layout. The length of the strip is the size of its free side.
2. A cut makes the strip shorter by `step` of its length. The boxes that stick out move back into the strip.
3. Each pass takes the boxes that overlap in a random order. Each one moves along the fixed axis, then along the free axis.
4. A move puts the box at the place of the least weighted overlap on that axis. The weight of a pair is `1 + penalty`.
5. An exact sweep over the breakpoints of the overlap finds that place, as in Egeblad 2007. A tie keeps the box at its place, then takes the lowest place.
6. A pass with no move is a local minimum. Then the pair with the largest `overlap / (1 + penalty)` gets a penalty 1 higher.
7. When no box overlaps, the cut is accepted, and the next cut starts. `checkHard` checks each accepted layout.
8. The search stops when a cut fails, when the moves reach `iterations`, or when the box area does not fit in a shorter strip.
9. The output is the last accepted layout, or the output of the member when no cut is accepted.

The rules of the output:

- Only a container with a free height or a free width is supported. A fixed size, `fixed: "none"` and a free area give `UnsupportedCell`.
- Locked items and obstacles stay at their places. They count in the overlap. A movable obstacle and a group give `UnsupportedCell`.
- Each box is the box of the frame: the margin, half the gap and the pad of `pairGaps` on each side. Thus the output keeps each gap.
- A box keeps the turn of the member. A box that does not move keeps the place of the member, byte for byte.
- A container shape with a free side uses its bounding box. The holes of a polygon become obstacles. Other obstacles use their bounding boxes.
- The supports are the union of the supports of the 5 placement strategies, with the fixed obstacles and the free or soft order.
- A free container keeps the overflow of the member. The output is never longer than the output of the member.
- Cut `t` gets the random numbers `stepRandom(seed, "overlap-min:<t>")` of the contract. The same seed gives the same output, byte for byte.
- The budget is the count `iterations`. The strategy reads no clock. Thus `overlap-min` has no option `budgetWork`.
- The output gets the trace stage `overlap-min` (`OVERLAP_MIN_STAGE`). Its measures are in the table below.

| Measure | Value |
|---|---|
| `move.overlapMin` | The count of the accepted cuts. 0 means that the output is the output of the member. |
| `overlap-min.iterations` | The count of the box moves. |
| `overlap-min.tries` | The count of the cuts that the search tried. |
| `overlap-min.cuts` | The count of the accepted cuts. |
| `overlap-min.raises` | The count of the penalty raises at the local minima. |
| `overlap-min.length` | The length of the output strip divided by the length of the member strip. |

The sources are Egeblad, Nielsen & Odgaard (EJOR 2007), Umetani et al. (EJOR 2009) and Imamichi, Yagiura & Nagamochi (Discrete Optimization 2009).
The choices of this project that differ from the sources:

- This strategy packs rectangles only. The overlap of two boxes is the product of the overlaps of their spans. The sources pack polygons.
- The objective is the sum of `(1 + penalty) * overlap` over the pairs, as the weights of Umetani 2009. Egeblad 2007 adds a separate penalty term.
- The penalties go back to 0 at each cut. Each local minimum raises one pair only.
- Only the boxes that overlap move. The order of a pass is random. The search has no swap moves and no turn moves.
- The search stops at the first failed cut. It does not make the strip longer, as the iterated local search of Imamichi 2009 does.
- The budget is a global count of moves, not a time limit. Thus the output does not depend on the clock.
- The area bound and the check by `checkHard` of each accepted layout are the choices of this project.

A local comparison (2026-10-28) used 180 inputs of the classes corpus: the counts 20, 40 and 60, with the seeds 1 to 3.
The inputs are 90 fixed containers and 90 `freeHeight` containers. `overlap-min` refuses the fixed containers.
The table gives the medians of `pack.fill` and `pack.gap`, and the median time of one pack of a free container. The run had 0 hard breaks.

| Entry | Fill, fixed | Gap, fixed | Fill, free | Gap, free | Time, free (ms) |
|---|---|---|---|---|---|
| `maxrects-bl` | 0.9526 | 0.0516 | 0.8751 | 0.1110 | 0.1 |
| `skyline` | 0.9460 | 0.0588 | 0.7791 | 0.2108 | 0.1 |
| `restarts-maxrects-bl-k16` | 0.9612 | 0.0443 | 0.8894 | 0.0897 | 2.4 |
| `ruin-recreate-maxrects-bl-k64` | 0.9580 | 0.0471 | 0.8805 | 0.1075 | 6.2 |
| `overlap-min-maxrects-bl-k8192` | refused | refused | 0.9038 | 0.0739 | 65 |
| `overlap-min-skyline-k8192` | refused | refused | 0.8923 | 0.0826 | 68 |

- In `freeHeight` containers, `overlap-min-maxrects-bl-k8192` has the best fill and the smallest gap of the six entries.
- `overlap-min-skyline-k8192` lifts the fill of `skyline` from 0.779 to 0.892, past `restarts-maxrects-bl-k16`.
- More moves give more fill: 2048 moves gave 0.8868, 4096 gave 0.8938, and 16384 gave 0.9117, for the member `maxrects-bl`.
- A `step` of 0.005 or 0.02 gave about the same fill as 0.01.
- The cost is about 30 times the cost of `restarts-maxrects-bl-k16`.

The CI record (2026-10-29, run 40810164430) used the 500 inputs of `pack-classes-v1`: 250 fixed and 250 `freeHeight` containers.
The table gives the medians. The run had 0 hard breaks, and each record was deterministic. Both entries of `overlap-min` refused the 250 fixed containers.

| Entry | Fill, fixed | Gap, fixed | Fill, free | Gap, free | Time, free (ms) |
|---|---|---|---|---|---|
| `maxrects-bl` | 0.9680 | 0.0350 | 0.8870 | 0.0850 | 0.1 |
| `skyline` | 0.9600 | 0.0490 | 0.7810 | 0.2030 | 0.1 |
| `restarts-maxrects-bl-k16` | 0.9730 | 0.0310 | 0.8960 | 0.0750 | 2.9 |
| `overlap-min-maxrects-bl-k8192` | refused | refused | 0.9070 | 0.0660 | 177 |
| `overlap-min-skyline-k8192` | refused | refused | 0.8920 | 0.0830 | 187 |

- In `freeHeight` containers, `overlap-min-maxrects-bl-k8192` has the smallest gap: 0.066, against 0.075 for `restarts-maxrects-bl-k16` and 0.085 for its member.
- `overlap-min-skyline-k8192` cuts the gap of `skyline` from 0.203 to 0.083.
- The cost in CI is about 60 times the cost of `restarts-maxrects-bl-k16`.

The counts of `packSpace`:

- `combine` gets the option `overlap-min` with 1 member and the params `iterations` (64 to 65536) and `step` (0.001 to 0.5).
- The named configs are `overlap-min`, `overlap-min-maxrects-bl-k8192` and `overlap-min-skyline-k8192`. The benchmark has the last two as entries.
- Each base config gives 9 new meta configs with 3 levels: 3 values of `iterations` and 3 of `step`.
- With 1 level, each base config gives 1 new meta config. The table gives the counts before k80 and since k80.

| `spaceSize` | Before k80 | Since k80 |
|---|---|---|
| 3 levels, `maxMeta: 10n ** 21n` | 185246197022536573518 | 185246197022536600275 |
| 1 level | 66707889492006738 | 66707889492007629 |
| 3 levels, `shapes: ["rect"]` | 184312874572011990510 | 184312874572012017240 |
| 1 level, `shapes: ["rect"]` | 66333631179349290 | 66333631179350180 |

- The base configs stay 2973 and 891, and 2970 and 890 for `rect`. The counts for the other shape kinds do not change.
- `ENTRIES` of the benchmark: 32 before, 34 after. `composites`: 6 before, 7 after. The meta options of `spaceCounts`: 7 before, 8 after.
- The test of `rect-scattered` in `src/corpus.test.ts` counts only the single strategies. Its count stays 6.
- The strata of k115 (`strataOf`): 19 before, 20 after. The new stratum is `overlap-min:1`.
- The tests that pack each entry on a fixed container now expect `UnsupportedCell` from the entries of `overlap-min`.

### The relax pass

Roadmap item k124 adds the composite strategy `relax` (catalog row `overlap-vpsc`, Dwyer 2006). It is opt-in. No default uses it. The code is `src/relax.ts`.

A packer of the bottom-left family puts the boxes in the top-left corner of a fixed container. The bottom strip stays empty (k123: the median `pack.balance.sideRange` on fixed containers is 0.66 to 0.91). The pass moves the boxes so that the slack is even, with no overlap and no change of the placed set.

```ts
const output = packWith("relax", input); // relax over maxrects-bl
const spread = packWith("relax", input, { member: "rows", strength: 0.5 });
```

| Option | Default | Value |
|---|---|---|
| `member` | `maxrects` with the rule `bl` | A strategy id, or a `PortfolioEntry` with options. The member packs the first layout. |
| `strength` | 1 | The share of the move to the target, from 0 to 1. With 0, the output is the output of the member. |

The pass:

1. The member packs the input. Its layout is the first layout.
2. The pass does one axis at a time: x, then y. A free side has no slack, so the pass does not move the boxes on that axis.
3. **The target.** A linear map takes the extent of the boxes onto the container less the margins. Each box keeps its share of the free play: the near box goes to the near wall, and the far box to the far wall. The target is blended with the first position by `strength`.
4. **The constraints.** For each pair of boxes that overlap on the other axis, the pass keeps their order: "a is before b by at least the sum of the half sizes and the gap". The walls of the container are bounds.
5. **The solve.** The satisfy step of VPSC visits the boxes in their order. It joins the boxes of a broken constraint into one block at the mean of their targets. An obstacle, a locked box and the walls are fixed.
6. **The guard.** `checkHard` examines the result. On a hard break, the output is the output of the member.

The rules:

- The first layout has no overlap, so the constraints have a solution: the first positions.
- The x pass keeps the y positions. A pair with no constraint on x stays apart on y. So the x pass makes no overlap. The y pass is the same.
- The pass does not add or remove a box. So the placed set, the unplaced count and the output size do not change.
- `pack.fill` reads the hull of the boxes. The spread hull is larger, so `pack.fill` falls on a fixed container.
- The pass reads no seed. So `pack.stability.seed` is 0.
- The scan for the constraints is O(n^2). Above `RELAX_MAX_CONSTRAINTS` (200000) on one axis, the output is the output of the member.
- The satisfy step does not split a block again. So the result keeps all the constraints, but it is not always the least-squares optimum.
- The trace stage `relax` has `move.relax` (the moved boxes), `relax.constraints` and `relax.fallback`.

The counts of `packSpace`:

- `combine` gets the option `relax` with 1 member, `RECT_ONLY` and the param `strength`. The named configs are `relax` and the 3 entries `RELAX_ENTRIES`.
- With 3 levels, each base config gives 3 new meta configs. With 1 level, it gives 1.

| `spaceSize` | Before k124 | Since k124 |
|---|---|---|
| 3 levels, `maxMeta: 10n ** 21n` | 185246197022537804340 | 185246197022537813259 |
| 1 level | 66707889492020994 | 66707889492021885 |
| 3 levels, `shapes: ["rect"]` | 184312874572013220090 | 184312874572013229000 |
| 1 level, `shapes: ["rect"]` | 66333631179363530 | 66333631179364420 |

The bench (prediction `packing-k124-relax`): rows, maxrects-bl and skyline-bl-waste, each alone and in `relax`, on `pack-screen-v1`. The measures are the balance measures, fill, the order inversions, the time and the hard breaks.

### The link pull

Roadmap item k137 adds the option `pull` to `relax`. After a pack, the pull moves the boxes along their free space toward the boxes that they link to. It is opt-in. The default is 0, and no default uses it.

```ts
const output = packWith("relax", input, { member: "rows", strength: 0, pull: 1 });
```

The steps of one round:

1. **The block step.** Each linked box gets a target toward its balance point: the weighted mean of the centers of its links. The satisfy step of VPSC moves the boxes on each axis, so a box can push a row of boxes. A block step that does not make the wire length shorter goes back.
2. **The slide step.** Each linked box in turn moves on each axis along its free interval. A move goes ahead only when it makes the wires of the box shorter.

The rounds stop when the wire length stops falling, and at most 16 rounds occur.

The rules:

- The wire length is the sum over the links of the weight times the Manhattan distance between the centers.
- With no links, the output is the member output. A link of an item to itself, a link to an item with no box and a link with no positive weight have no effect.
- The pull reads no seed. Obstacles and locked boxes stay fixed.
- The pull keeps the output size of the member, also on a free side. So the height does not grow.
- The pull reads the same containers as `relax`: `fixed`, `freeHeight` and `freeWidth`. It does not read `freeAspect` or `freeArea`.
- The guard of `relax` also examines the pull.
- Above `RELAX_PULL_MAX_BOXES` (1000) boxes, the pull does not start. The slide step is O(n^2) in one round.
- The trace stage `relax` also has `relax.pull.rounds`, `relax.pull.before` and `relax.pull.after`.

The counts of `packSpace`:

- A new param of `relax` changes the id of each `relax` config. So `combine` gets a new option `relax-pull` with 1 member, `RECT_ONLY` and the param `pull`. It is `relax` with the strength 0.
- The named configs are `relax-pull-rows` and `relax-pull-maxrects-bl`.
- `configOfStrategy` gives a point only for the strength 0 or the pull 0.
- With 3 levels, each base config gives 3 new meta configs. With 1 level, it gives 1.

| `spaceSize` | Before k137 | Since k137 |
|---|---|---|
| 3 levels, `maxMeta: 10n ** 21n` | 839122620777889294392 | 839122620777889305516 |
| 1 level | 277205931006817716 | 277205931006818808 |
| 3 levels, `shapes: ["rect"]` | 835731956558436797040 | 835731956558436808155 |
| 1 level, `shapes: ["rect"]` | 275936906614690676 | 275936906614691767 |

The trial chose the structure of a round on the seeds 1 to 20: 40 items, `freeHeight`, the order `graph-bfs`, and a seeded tree of links. Each value is the sum of the pull over the sum of the same pack without it. The block share is the share of the pull in the block step. The slide step alone gave a longer wire in each row, so a round has both steps. The share 1 gave the shortest wire on `rows` and needs no second constant.

| Member | Sizes | Slide only: wire, height | Share 0.25: wire, height | Share 0.5: wire, height | Share 1: wire, height |
|---|---|---|---|---|---|
| `rows` | `uniform` | 0.933, 0.965 | 0.919, 0.930 | 0.910, 0.915 | 0.888, 0.946 |
| `rows` | `heavyTail` | 0.912, 0.991 | 0.879, 0.979 | 0.878, 0.981 | 0.877, 0.989 |
| `rows` | `bimodal` | 0.930, 0.983 | 0.910, 0.960 | 0.898, 0.956 | 0.881, 0.978 |
| `maxrects` `bl` | `uniform` | 0.984, 0.997 | 0.977, 0.997 | 0.979, 0.997 | 0.979, 0.997 |
| `maxrects` `bl` | `heavyTail` | 0.971, 1.000 | 0.958, 1.000 | 0.959, 1.000 | 0.961, 1.000 |
| `maxrects` `bl` | `bimodal` | 0.978, 1.000 | 0.973, 1.000 | 0.974, 1.000 | 0.975, 1.000 |

Each variant won on 20 of 20 seeds in each row, with 0 hard breaks. The gain is small, because a packed layout has little free space. On `maxrects` `bl`, the share 1 is not the best share, but the differences are at most 0.003.

The held-out measure uses the seeds 101 to 120, with the same inputs, block share 1 and each frame. Each cell gives the wire length, the height and the fill as a share of the same pack. The pull won on 240 of 240 inputs, with 0 hard breaks.

| Member | Sizes | `freeHeight`: wire, height, fill | `fixed`: wire, height, fill |
|---|---|---|---|
| `rows` | `uniform` | 0.919, 0.971, 1.021 | 0.916, 0.984, 1.004 |
| `rows` | `heavyTail` | 0.880, 0.990, 1.011 | 0.883, 1.001, 0.993 |
| `rows` | `bimodal` | 0.907, 0.985, 1.008 | 0.899, 1.001, 0.988 |
| `maxrects` `bl` | `uniform` | 0.973, 1.000, 0.998 | 0.973, 1.003, 0.995 |
| `maxrects` `bl` | `heavyTail` | 0.953, 1.000, 0.998 | 0.965, 1.006, 0.993 |
| `maxrects` `bl` | `bimodal` | 0.978, 0.998, 1.001 | 0.974, 1.002, 0.997 |

A free height does not grow in these rows at 3 decimals. In a fixed frame, the height grows by at most 0.6 percent, and the fill falls by at most 1.2 percent. The rule `wire` of k136 gives a larger gain. Its wire shares are 0.49 to 0.64, and its height shares are 1.01 to 1.06. The pull keeps the pack, and the rule changes it.

### The force packer

Roadmap item k125 adds the composite strategy `force` (catalog rows `overlap-spring`, Li 2005, and `overlap-prism`, Gansner 2010). It is opt-in. No default uses it. The code is `src/force.ts`.

The relax pass of k124 keeps the order of the boxes and maps their extent onto the container. The bench of k124 shows two limits. The gaps are not even (`pack.balance.gapCv` rises from 0 to 0.9 to 1.8), and an obstacle stops the spread of each box behind it. A force layout lets the boxes find their own places. Each box pushes its neighbours and the walls away, until each gap is near one target gap.

```ts
const output = packWith("force", input); // force over maxrects-bl
const output2 = packWith("force", input, { member: "rows", iterations: 100 });
```

| Option | Default | Value |
|---|---|---|
| `member` | `maxrects` with the rule `bl` | A strategy id, or a `PortfolioEntry` with options. The member packs the first layout and gives the placed set. |
| `iterations` | 60 | The count of the force steps. With 0, the output is the output of the member. |
| `rounds` | 10 | The most rounds of the overlap removal of PRISM. |

The container is a rectangle with at most one free side. A free side gets the size of the member output, so the output size does not change.

The origin is not part of the contract of `force`. A lone box stops at `g / 2` from a wall, so it does not stay at the origin and it is not centered. With `iterations` 0, the output is the member layout.

1. **The start.** The member packs the input. Its placed boxes and their places are the start. The unplaced items stay unplaced.
2. **The target gap.** `g = max(0, sqrt(usable area / n) - sqrt(mean box area))`: the gap of a square grid of mean boxes that fills the frame. The usable area is the frame less the obstacles and the locked boxes. Each box has its margins, its pads and half the gap of the input.
3. **The forces.** At each step, each pair of boxes with a clearance below `g` pushes apart along the line of their centers by half of `g` less the clearance. The clearance is the larger of the x gap and the y gap of the two boxes, and it is less than 0 for an overlap. An obstacle and a locked box push the same way and do not move, so the moving box gets the full push. A wall pushes a box with a clearance below `g / 2`. The step of a box is the sum of its pushes, at most `g` long, times a cooling factor `1 - k / iterations`. All boxes move at the same time. Then each box goes back into the frame.
4. **The overlap removal (PRISM).** The proximity graph has an edge for each pair with a clearance below `g`. An edge of two boxes that overlap gets the length `t` times their distance, with `t` the least factor that removes the overlap, at most 1.5. The other edges keep their length. Sweeps of stress majorization (weights `1 / d^2`) move the boxes toward these lengths. A round ends with each box back in the frame. The rounds stop when no edge has an overlap, or after `rounds`.
5. **The last pass.** When an overlap is left, the satisfy step of VPSC (k124) separates the boxes on x, then on y, in the order of their centers. The walls, the obstacles and the locked boxes are fixed.
6. **The tries.** When the VPSC step fails, the pass starts again from the member layout with `g / 2`. When that fails too, it starts again with `g` and blocked steps: a box whose move makes an overlap goes back to its place before the step. A blocked step makes no overlap, so the third try is always clean.
7. **The guard.** `checkHard` examines the result. On a hard break, the output is the output of the member.

The rules:

- The pass does not add or remove a box. So the placed set, the unplaced count and the output size do not change.
- The start, the forces and the sweeps read no seed, and each loop visits the boxes in the order of the member output. So the output is the same for each seed, and `pack.stability.seed` is 0.
- The force step and the graph are O(n^2) for each step. The cost is `iterations` x n^2 plus `rounds` x n^2 for the sweeps, for each try. With n moving boxes and f fixed boxes (the obstacles and the locked items), a step costs n x (n + f). So two caps bound the two counts: above `FORCE_MAX_BOXES` (1000) moving boxes or `FORCE_MAX_FIXED` (1000) fixed boxes, the output is the output of the member, and its trace has `force.capped` 1. Before the fix of k125, the cap counted the fixed boxes too, so the inputs of 1000 boxes with obstacles kept the member output with no mark.
- Dense inputs are the reason for the tries. On 120 made-up inputs of 10 to 50 boxes in a container of 120 x 120 (3 members), the forces with `g` leave overlaps that PRISM and VPSC cannot remove on 13 inputs. With the tries, 107 inputs end on the first try, 6 on the second and 7 on the third, with no fallback. The median `pack.balance.sideRange` is 0.32 (member 0.73, `relax` 0.26), and the median `pack.balance.gapCv` is 0.29 (`relax` 0.50).
- On the same inputs, the rounds of PRISM change little: the median `pack.balance.sideRange` is 0.335 with no round and 0.321 with 10.
- PRISM uses the edges of a Delaunay triangulation and then a scan for the overlaps that the graph does not hold. This pass uses the pairs with a clearance below `g` in place of both, because the pairs are already O(n^2).
- The step of VPSC is the code of `relax`. It moves into `src/separation.ts`, with no change of the output of `relax`.
- The trace stage `force` has `move.force` (the moved boxes), `force.gap`, `force.tries` (1 to 3), `force.overlaps` (the overlaps after the forces of the last try), `force.rounds`, `force.capped` (1 when a cap stopped the pass), `force.vpsc` (1 when the last pass ran) and `force.fallback`.

#### A start frame (k220)

Roadmap item k220 gives `force` the mode `incremental`. The run of `packWith` gives the start, and `packFrames` gives the frames of a run. The record of a frame is `layout-frame/1` of `@mark1russell7/layout-contract`.

```ts
const before = packWith("force", input);
const after = packWith("force", changed, undefined, 0, { start: before });
const { output, frames } = packFrames("force", changed, undefined, 0, { start: frameOfOutput(input, before) });
```

1. **The start.** Each box of the start keeps its place and its turn. A new box takes its place in the member output. A free side gets the larger size of the start and the member output.
2. **The steps.** Only the pairs that overlap push apart, with the target gap 0. The steps stop at the first step with no overlap, or after `iterations` steps. Then PRISM and VPSC remove the overlaps that are left.
3. **The frames.** The run gives the start frame first. Then it gives the frame after each step and after each round of PRISM, and last the frame of the output. With `"stop"` from the callback, the steps end, and the output is legal.
4. **The guard.** When the start cannot settle, or the result has more hard breaks than the member output, `force` starts from the member output.

The rules of the start:

- A start with no overlap is a fixed point: the placements do not change, and `force.steps` is 0. Thus `fixedPointMove` of the contract gives 0.
- The run is not part of the options. The config ids and the records of the bench do not change. The bench gives a step of a chain its own output at the base as the start.
- The gate is in `bench/change.test.ts`. On `pack-change-v1`, a start does not make `pack.stability.moved` or `pack.stability.mean` worse, for `push` and `force`.
- The composites get the mode `incremental` from the union of the modes of their members. The gate of the member covers them.

The counts of `packSpace`:

- `combine` gets the option `force` with 1 member, `RECT_ONLY` and the params `iterations` (1 to 256, log) and `rounds` (0 to 32). The named configs are `force` and the 3 entries `FORCE_ENTRIES`.
- With 3 levels, each base config gives 9 new meta configs. With 1 level, it gives 1.

| `spaceSize` | Before k125 | Since k125 |
|---|---|---|
| 3 levels, `maxMeta: 10n ** 21n` | 185246197022537813259 | 185246197022537840016 |
| 1 level | 66707889492021885 | 66707889492022776 |
| 3 levels, `shapes: ["rect"]` | 184312874572013229000 | 184312874572013255730 |
| 1 level, `shapes: ["rect"]` | 66333631179364420 | 66333631179365310 |

The bench (prediction `packing-k125-force`): rows, maxrects-bl and skyline-bl-waste, each alone, in `relax` and in `force`, on `pack-screen-v1`. The measures are the same as for k124.

### The fill key of the portfolio

Roadmap item k127 makes a fill oracle cheap. A portfolio with the key `["pack.fill"]` computes the fill alone with `fillOf`, not each measure of `measure`.

```ts
const output = packWith("portfolio", input, { members: ["rows", { id: "maxrects-bl", strategy: "maxrects", options: { rule: "bl" } }], key: ["pack.fill"] });
```

The rules:

- `fillOf` reads the box view, as `measure` does, and gives the same value. Thus the pick and the output do not change.
- A key with each level `pack.fill` uses `fillOf`. Each other key uses `measure`, as before.
- The hard breaks and the output hash of each member stay. The cost of the fill is linear in the count of the boxes. The cost of `measure` is quadratic.
- The bench entry `portfolio-fill-rows-bl` is the fill oracle of the members of `select`. Its base is `rows`, and its move is `move.pick`.

The counts of `packSpace`:

- The param `key` of `portfolio` gets the value `fill`, after `levels` and `area`. The named config is `portfolio-fill-rows-bl`.
- Each meta config with the param `key` gets a third value. Thus each meta count is 1.5 times the count before k127.

| `spaceSize` | Before k127 | Since k127 |
|---|---|---|
| 3 levels, `maxMeta: 10n ** 21n` | 185246197022537840016 | 277869295533801539436 |
| 1 level | 66707889492022776 | 100061834237626086 |
| 3 levels, `shapes: ["rect"]` | 184312874572013255730 | 276469311858014672730 |
| 1 level, `shapes: ["rect"]` | 66333631179365310 | 99500446768640790 |

The bench (prediction `packing-k127-lean-oracle`): `rows`, `maxrects-bl`, `select-rows-bl`, `portfolio-area-rows-bl` and `portfolio-fill-rows-bl` on the 250 fixed-size inputs of `pack-classes-v1`.

### The searches over orders

Roadmap item k26 adds three composite strategies that search the order of the items: `anneal`, `genetic` and `tabu`. They are opt-in. No default uses them.

```ts
const output = packWith("anneal", input); // 64 packs of maxrects-bl
const sky = packWith("genetic", input, { member: "skyline", iterations: 32, population: 4 }, 7);
const turns = packWith("tabu", input, { member: { id: "maxrects-rot", strategy: "maxrects", options: { rotate: true } } });
```

The three strategies have the same frame:

- A genome is the order of the movable items. When the member turns items, the genome also has a turn flag for each turnable item.
- The member decodes each genome: it packs the items in that order with the sort order `input`. A turned item is the turned box of `turnItem`.
- The first genome is the order of the member: the rank order, then a stable sort by its `sortOrder`. Its output is the output of the member.
- The compare of two outputs is the pick of `restarts`. The key is the hard breaks, then `pack.overflow.excessArea`, then `pack.fill`, with `selectBest`.
- The output is the best output of the search when the key finds it better than the member output. Else it is the member output.
- Thus the key does not find a search worse than its member at any time. The placements of the output are in the rank order of the input.
- Locked items with a place stay out of the genome. They go first in each decoded input, so they keep their places.

| Option | Default | Value |
|---|---|---|
| `member` | `maxrects` with the rule `bl` | A strategy id, or a `PortfolioEntry` with options. The strategy has the option `sortOrder`. |
| `iterations` | 64 | The count of the packs of the member, the pack of the member order included. A whole number of 1 or more. |
| `budgetWork` | none | The work limit in work units of `packWork`, as for `restarts`. The first pack always starts. |
| `temperature` | 0.01 | `anneal` only. The start temperature, in the units of the key levels. A number above 0 and to 1. |
| `cooling` | 0.01 | `anneal` only. The temperature of the last step as a share of the start temperature. A number above 0 and to 1. |
| `population` | 8 | `genetic` only. The count of the genomes in one generation. A whole number from 2 to 256. |
| `mutation` | 0.5 | `genetic` only. The chance that a child gets one more random change, from 0 to 1. |
| `tenure` | 7 | `tabu` only. The count of the steps in which a move stays tabu. A whole number from 0 to 1024. |
| `neighbors` | 8 | `tabu` only. The count of the random moves that one step tries. A whole number from 1 to 1024. |

The search `anneal` (catalog row `search-sa-order`):

1. Each step changes the current genome. The change is a swap of two items or a move of one item to another place, with the chance 0.5 each.
2. When the member turns items, a step turns one random turnable item with the chance 0.2.
3. A candidate that is better or equal by the key replaces the current genome. A better candidate than the best genome becomes the best genome.
4. A worse candidate replaces the current genome with the chance `exp(-delta / T)`. `delta` is its loss on its first worse level of the key.
5. A candidate with more hard breaks does not replace the current genome at any time.
6. The temperature `T` falls geometrically from `temperature` to `temperature * cooling`, over the packs of the budget.

The search `genetic` (catalog row `search-ga-order`):

1. The first generation is the member genome, then `population - 1` changes of it. Child `i` of that generation has `i` random changes.
2. Each next generation keeps the best genome of the last generation (elitism with 1 genome).
3. Each other child has two parents. Each parent is the better genome of a tournament of 2 random genomes.
4. The child is the order crossover (OX) of its parents. It keeps a random slice of the first parent, and the other items come in the order of the second parent.
5. Each item of the child keeps the turn flag of the parent that gave its place.
6. With the chance `mutation`, the child gets one random change: a swap of two items. When the member turns items, the change is a turn with the chance 0.2.

The search `tabu` (catalog row `search-tabu`):

1. Each step tries `neighbors` random swaps of two items of the current genome. When the member turns items, a move turns one item with the chance 0.2.
2. A move is tabu when its attribute is in the tabu list. The attribute is the pair of the swapped items, or the turned item.
3. The aspiration rule: the search can take a tabu move when its output is better than the best genome.
4. The step goes to the best permitted move, also when that move is worse than the current genome. Then the move stays tabu for `tenure` steps.
5. A step with no permitted move does not move. The search continues with the next step.

The rules of the output:

- The budget is `iterations` packs of the member. A genome that the search already packed costs no pack, because a cache keeps its output.
- A search also stops after `4 * iterations` tries, cache answers included. Thus a search on a few items stops.
- With `budgetWork`, the search stops when the work of its packs reaches the limit. The work counts as in `restarts`.
- Step `t` gets the random numbers `stepRandom(seed, "<strategy>:<t>")` of the contract. The same seed gives the same output, byte for byte.
- The strategies read no clock. A cut by `budgetWork` is the same on each computer.
- The supports are the union of the supports of the 6 placement strategies, with the free or soft order. A movable obstacle and a group give `UnsupportedCell`.
- A cell that the member does not support gives `UnsupportedCell` from the member.
- The genome has turn flags only when the member has `rotate: true` and the input has turnable items. Else the genome is only the order.
- The output gets the trace stage of its strategy (`ANNEAL_STAGE`, `GENETIC_STAGE` or `TABU_STAGE`). Its measures are in the table below.

| Measure | Value |
|---|---|
| `move.anneal`, `move.genetic`, `move.tabu` | 1 when the output is not the member output, else 0. |
| `<strategy>.packs` | The count of the packs of the member, the member order included. |
| `<strategy>.bestAt` | The index of the pack that gave the output, or 0 for the member output. |
| `anneal.accepted`, `anneal.uphill` | The count of the accepted candidates, and of the accepted candidates that were worse. |
| `genetic.generations` | The count of the generations, the first generation included. |
| `tabu.steps`, `tabu.aspirations` | The count of the steps that moved, and of the tabu moves that the aspiration rule permitted. |
| `work.spent`, `work.budget`, `work.stopped` | With `budgetWork` only, as for `restarts`. |

The choices of this project that differ from the sources:

- The decoder is a member of the registry, `maxrects-bl` by default. Jakobs (1996) and Hopper & Turton (2001) decode with bottom-left or bottom-left fill.
- The objective is the key of `restarts`, not the height of the strip. The compare uses `selectBest`, so a difference below the `minEffect` of a level is a tie.
- The budget is a count of packs, not a time limit or a count of generations. The sources run many more evaluations than the default 64.
- A cache answers a genome that the search already packed. The sources pack each genome again.
- Each search starts from the order of its member, not from a random order. The sources start from random orders or from one sorted order.
- The output is not worse than the member, because a last compare keeps the member output. The sources do not have this guard.
- `anneal`: Kirkpatrick, Gelatt and Vecchi (1983) cool in steps, with many moves at each temperature. Here the temperature falls a little after each pack.
- `anneal`: the temperature is in the units of the key levels. `delta` is the loss on the first worse level only. The search does not accept a loss of hard breaks at any time.
- `genetic`: the population is small (8), because each child costs one pack. Hopper & Turton (2001) use larger populations.
- `genetic`: the crossover is OX of Davis (1985). The first generation is the member order with 0 to `population - 1` random swaps.
- `tabu`: Lodi, Martello & Vigo (1999) move items between bins. Iori, Martello & Monaci (2003) work on strip layouts. Here the move is a swap in the order.
- `tabu`: a step tries a random sample of `neighbors` swaps, not each swap. The tenure is fixed. The search has no long-term memory and no diversification.
- Turn flags are moves of the search only when the member has `rotate: true`. Else the member decides no turn, and the genome has no turn flags.

A local comparison (2026-10-29) used 180 inputs of `pack-classes-v1`: the counts 20, 40 and 60, with the seeds 1 to 3.
The inputs are 90 fixed containers and 90 `freeHeight` containers. The table gives the medians of `pack.fill`, `pack.gap` and the time of one call, and the mean of `pack.overflow.rate`.
The rows with `k64` are not entries. The time is from a shared computer, so it gives only an order of size. The CI benchmark measures the entries on the full corpus.

| Config | Fill, all | Gap, all | Fill, fixed | Gap, fixed | Overflow rate, fixed | Fill, free | Gap, free | ms |
|---|---|---|---|---|---|---|---|---|
| `maxrects-bl` | 0.9022 | 0.0799 | 0.9526 | 0.0516 | 0.6529 | 0.8751 | 0.1110 | 0.08 |
| `restarts-maxrects-bl-k16` | 0.9228 | 0.0687 | 0.9585 | 0.0461 | 0.6529 | 0.8899 | 0.0896 | 1.52 |
| `ruin-recreate-maxrects-bl-k64` | 0.9126 | 0.0674 | 0.9595 | 0.0438 | 0.6299 | 0.8774 | 0.1029 | 4.32 |
| `anneal-maxrects-bl-k16` | 0.9310 | 0.0620 | 0.9635 | 0.0442 | 0.6425 | 0.8945 | 0.0846 | 0.60 |
| `genetic-maxrects-bl-k16` | 0.9262 | 0.0661 | 0.9718 | 0.0350 | 0.6482 | 0.8972 | 0.0848 | 0.89 |
| `tabu-maxrects-bl-k16` | 0.9252 | 0.0654 | 0.9670 | 0.0425 | 0.6520 | 0.8937 | 0.0844 | 0.66 |
| `anneal-maxrects-bl-k64` | 0.9365 | 0.0560 | 0.9679 | 0.0396 | 0.6419 | 0.8984 | 0.0751 | 2.42 |
| `genetic-maxrects-bl-k64` | 0.9378 | 0.0597 | 0.9784 | 0.0383 | 0.6464 | 0.9010 | 0.0803 | 2.58 |
| `tabu-maxrects-bl-k64` | 0.9365 | 0.0498 | 0.9729 | 0.0359 | 0.6489 | 0.9126 | 0.0741 | 2.32 |
| `skyline` | 0.8662 | 0.1375 | 0.9460 | 0.0588 | 0.6677 | 0.7791 | 0.2108 | 0.13 |
| `anneal-skyline-k16` | 0.8939 | 0.1007 | 0.9599 | 0.0476 | 0.6543 | 0.8195 | 0.1605 | 0.98 |

- `restarts-maxrects-bl-k16` also has 16 packs. With that budget, each of the three searches has a smaller median gap than `restarts`, on fixed and on free containers.
- `anneal-maxrects-bl-k16` has the smallest gap of the three over all inputs. Thus the skyline entry is `anneal-skyline-k16`.
- `genetic-maxrects-bl-k16` has the best fill and the smallest gap in fixed containers.
- With 64 packs, `tabu` has the smallest gap. The k64 rows show that each search improves with more packs.
- No config had a hard break on the 180 inputs.

The CI record (2026-10-29, run 40813526076) used the 500 inputs of `pack-classes-v1`: 250 fixed and 250 `freeHeight` containers.
The table gives the medians of `pack.gap`, `pack.fill` and the time of one pack. The run had 0 hard breaks, and each record was deterministic.

| Entry | Gap, all | Gap, fixed | Fill, fixed | Time, fixed (ms) | Gap, free | Fill, free | Time, free (ms) |
|---|---|---|---|---|---|---|---|
| `maxrects-bl` | 0.061 | 0.035 | 0.968 | 0.1 | 0.085 | 0.887 | 0.1 |
| `restarts-maxrects-bl-k16` | 0.054 | 0.031 | 0.973 | 0.7 | 0.075 | 0.896 | 2.0 |
| `anneal-maxrects-bl-k16` | 0.051 | 0.033 | 0.973 | 1.2 | 0.075 | 0.900 | 2.6 |
| `genetic-maxrects-bl-k16` | 0.046 | 0.025 | 0.982 | 0.7 | 0.069 | 0.903 | 1.5 |
| `tabu-maxrects-bl-k16` | 0.048 | 0.030 | 0.976 | 1.2 | 0.070 | 0.903 | 2.7 |
| `skyline` | 0.124 | 0.049 | 0.960 | 0.1 | 0.203 | 0.781 | 0.1 |
| `anneal-skyline-k16` | 0.097 | 0.039 | 0.968 | 1.5 | 0.165 | 0.816 | 2.3 |

- Each of the three searches with 16 packs has a smaller gap over all inputs than `restarts-maxrects-bl-k16`: 0.051, 0.046 and 0.048, against 0.054.
- `genetic-maxrects-bl-k16` has the smallest gap in fixed containers (0.025) and in free containers (0.069).
- In CI, `anneal-maxrects-bl-k16` is not faster than `restarts-maxrects-bl-k16`. The local comparison gave the opposite result.
- `anneal-skyline-k16` cuts the gap of `skyline` from 0.124 to 0.097.

The counts of `packSpace`:

- `combine` gets the options `anneal`, `genetic` and `tabu`, each with 1 member and `RECT_ONLY`. Each one has `iterations`, its two params, and the work limit of k117.
- The named configs are `anneal`, `genetic`, `tabu` and the 4 entries. The benchmark has the 4 entries `ORDER_SEARCH_ENTRIES`.
- With 3 levels, each base config gives 135 new meta configs for each search. They are 3 values of each number param, then 5 values of the work limit.
- With 1 level, each base config gives 5 new meta configs for each search: the 5 values of the work limit.

| `spaceSize` | Before k26 | Since k26 |
|---|---|---|
| 3 levels, `maxMeta: 10n ** 21n` | 185246197022536600275 | 185246197022537804340 |
| 1 level | 66707889492007629 | 66707889492020994 |
| 3 levels, `shapes: ["rect"]` | 184312874572012017240 | 184312874572013220090 |
| 1 level, `shapes: ["rect"]` | 66333631179350180 | 66333631179363530 |

- The base configs stay 2973 and 891, and 2970 and 890 for `rect`.
- `ENTRIES` of the benchmark: 34 before, 38 after. `composites`: 7 before, 10 after. The meta options of `spaceCounts`: 8 before, 11 after.
- The strata of `strataOf`: 20 before, 23 after. The new strata are `anneal:1`, `genetic:1` and `tabu:1`.

### The walks over orders

Roadmap item k212 adds the composite strategy `walk`. It is one walk over the orders of the items, with a move, an acceptance rule and a restart rule. It is opt-in. No default uses it.

```ts
const out = packWith("walk", input, { member: "maxrects", accept: "late", move: "insert", history: 8, iterations: 64 }, 1);
```

| Option | Default | Value |
|---|---|---|
| `member`, `iterations`, `budgetWork` | `maxrects-bl`, 64, none | The same as the options of `anneal`, `genetic` and `tabu`. |
| `accept` | `climb` | The acceptance rule: `climb`, `threshold`, `record` or `late`. |
| `move` | `mixed` | The change at each step: `swap`, `insert`, `reverse`, `mixed` or `turn`. `mixed` is a swap or an insert, each with the chance one half. `turn` changes the turn of one item and keeps the order. |
| `band` | 0.01 | `threshold` and `record` only. The largest loss that the rule takes, in the units of the key levels. A number above 0 and to 1. |
| `history` | 8 | `late` only. The count of the steps back that the rule compares with. A whole number from 1 to 1024. |
| `restart` | `none` | The restart rule: `none`, `grasp`, `reactive-grasp`, `ils` or `vns`. |
| `patience` | 8 | The count of the steps with no better order that end a round. A whole number from 1 to 1024. |
| `alpha` | 0.3 | `grasp` only. The share of the items that remain from which the rule picks the next item. A number above 0 and to 1. |
| `kicks` | 3 | `ils` only. The count of the random swaps. A whole number from 1 to 1024. |

The acceptance rules (the catalog rows are in `docs/research/CATALOG.md`):

| Rule | Catalog row | Source | The worse orders that replace the current order |
|---|---|---|---|
| `climb` | `search-naive-evolution` | Hopper 2001 | None. A tie replaces it, so the walk can cross a flat part of the key. |
| `threshold` | `search-threshold-order` | Dueck 1990 | Each order with a loss of at most the band. The band falls linearly from `band` to 0 over the packs. |
| `record` | `search-record-order` | Dueck 1993 | Each order with a loss to the best order of at most `band`. |
| `late` | `search-late-order` | Burke 2017 | Each order that is not worse than the current order of `history` steps before. |

The restart rules. A round ends after `patience` steps with no better order. Then the rule gives the order that starts the next round:

| Rule | Catalog row | Source | The start of the next round |
|---|---|---|---|
| `none` | — | — | The walk has one round. |
| `grasp` | `search-grasp-order` | Feo 1995 | A random greedy order. Each next item comes at random from the first `alpha` share of the items that remain in the member order. |
| `reactive-grasp` | `search-grasp` | Alvarez-Valdes 2008 | A random greedy order, as with `grasp`. The walk learns the share from its rounds. |
| `ils` | `search-ils-order` | Lourenço 2003 | The best order after `kicks` random swaps. |
| `vns` | `search-vns-order` | Mladenović 1997 | The best order after one move of the next neighborhood: `swap`, `insert`, `reverse`, then `turn` when the member turns items. A round with a better best order goes back to `swap`. |

- Round `k` starts with the random numbers `stepRandom(seed, "walk:restart:<k>")`. The pack of the new start counts in `iterations`.
- The first round starts from the member output, also with `grasp`. Thus each rule is not worse than the member by the key.
- With a restart rule, the trace also has `walk.restarts`. Without one, the output and the trace are the same as before the restart rules.
- With a `patience` that no round reaches, each rule gives the walk with one round. A test holds this identity.

How `reactive-grasp` learns its share:

- The shares are `REACTIVE_SHARES`: 0.1, 0.2, 0.3, 0.5 and 1. The rule does not read `alpha`.
- The published rule weighs a share by the mean value of its solutions. The key of a walk has some levels, so it has no mean value.
- Thus the walk compares the best order of each round with the best order of each other round. A better round gets 1, and a tie gets one half.
- The weight of a share is 1 plus the mean of these counts over its rounds. No share gets the weight 0.
- A share with no round gets the weight of a round that beats each other round. Thus the walk tries each share.
- The trace has `walk.share.<i>`: the count of the rounds from the share `REACTIVE_SHARES[i]`.

This table compares the output of each rule with the output of `grasp`. It has 30 made-up inputs: the seeds 1 to 10 of `rect-grid` with 20 boxes and 3 kinds of container. The member is `maxrects-bl`.

| `iterations` | `patience` | Better than `grasp` | Worse than `grasp` | Rounds of the 5 shares |
|---|---|---|---|---|
| 48 | 4 | 9 | 9 | 42, 42, 44, 32, 43 |
| 48 | 8 | 6 | 6 | 21, 20, 24, 18, 12 |
| 192 | 4 | 9 | 7 | 255, 168, 197, 128, 107 |
| 192 | 8 | 11 | 5 | 100, 98, 97, 61, 61 |

- With few rounds, the two rules are equal. With more rounds, the walk moves to the small shares.
- The sample is small, so the table is no proof that `reactive-grasp` is better.

- The start is the member output. Each step changes the current order with the move, or turns an item when the member turns items.
- The compare is the key of `restarts`, with `selectBest`. The loss is the difference on the first level that is worse.
- No rule takes an order with more breaks of the hard rules.
- The output is the best order of the walk. Thus the output is not worse than the member output by the key.
- Step `t` gets the random numbers `stepRandom(seed, "walk:<t>")`. The strategy reads no clock.
- The trace stage `walk` has `move.walk`, `walk.packs`, `walk.bestAt`, `walk.accepted` and `walk.uphill`. `walk.uphill` counts the worse orders that the rule took.
- `late` with a history of 1 gives the walk of `climb`. A test holds this identity.

The choices of this project:

- Each rule is its own option of the stage `combine`, with 1 member, as `anneal`, `genetic` and `tabu`. Thus each rule is one operator of `packOperators`.
- Each restart rule is an option of `combine` too, with the acceptance rule `climb`. `packSpace` holds no restart rule with another acceptance rule. The strategy takes each pair.
- `grasp` does not learn `alpha` from the results. `reactive-grasp` learns it.
- The space has a smaller range than the engine for `history`: 1 to 64.

The counts of `packSpace`:

- `combine` gets the options `climb`, `threshold`, `record` and `late`, each with 1 member and `RECT_ONLY`. The names of the strata are the same: `climb:1`, `threshold:1`, `record:1` and `late:1`.
- With 3 levels, each base config gives 600 new meta configs: 60 for `climb` and 180 for each other rule. With 1 level, each base config gives 80.
- The named configs are `walk` and the 4 entries `climb-maxrects-bl-k16`, `threshold-maxrects-bl-k16`, `record-maxrects-bl-k16` and `late-maxrects-bl-k16`. The benchmark has the 4 entries in `ORDER_SEARCH_ENTRIES`.

| `spaceSize` | Before k212 | Since k212 |
|---|---|---|
| 3 levels, `maxMeta: 10n ** 21n` | 996982144242458314300 | 996982144242460617100 |
| 1 level | 346878105010926668 | 346878105011018028 |
| 3 levels, `shapes: ["rect"]` | 989209855826161117216 | 989209855826163416416 |
| 1 level, `shapes: ["rect"]` | 343846500125987340 | 343846500126078540 |

- The base configs stay 3838 and 3832 for `rect`.
- The strata of `strataOf`: 40 before, 44 after.

The counts of the move `turn` and of the options `grasp`, `ils` and `vns`:

- With 3 levels, each base config gives 1725 more meta configs: 675 for `grasp`, 675 for `ils`, 225 for `vns` and 150 for the move `turn` of the 4 other walks. With 1 level, each base config gives 95 more.
- The named configs are `grasp-maxrects-bl-k16`, `ils-maxrects-bl-k16` and `vns-maxrects-bl-k16`, with `iterations` 16 and `patience` 4. They are entries of `ORDER_SEARCH_ENTRIES` too.

| `spaceSize` | Before the restart rules | Since the restart rules |
|---|---|---|
| 3 levels, `maxMeta: 10n ** 27n` | 173217095349315825028579680 | 173217095349315825102487305 |
| 1 level, `maxMeta: 10n ** 23n` | 73156539219843741434982 | 73156539219843742692687 |
| 3 levels, `shapes: ["rect"]` | 173035234631298948927468456 | 173035234631298949001360556 |
| 1 level, `shapes: ["rect"]` | 73073677979235836761932 | 73073677979235838019352 |

- The base configs stay 42845 and 42836 for `rect`.
- The strata of `strataOf`: 57 before, 60 after.

### The stage local-search

The stage `local-search` of `packSpace` has the option `none` and the 11 searches over orders:

`anneal`, `genetic`, `tabu`, `climb`, `threshold`, `record`, `late`, `grasp`, `reactive-grasp`, `ils` and `vns`.

- Each search has the params of the option of `combine` with the same id. One function of the engine runs both.
- A search goes with a placement of `INPUT_ORDER_STRATEGIES`: `shelf-breaks`, `shelf-online`, `masonry` and `treemap`. These 4 placements keep the order of the input.
- A constraint holds each other placement at `none`. A placement of the registry has its search in `combine`, so each layout has one config.
- The other standalone placements sort the boxes, so a new order changes only their ties. `global-place` reads `links`, which name the boxes by their index.
- The strategies `anneal`, `genetic`, `tabu` and `walk` take these 4 strategies as their `member` too. `configOfStrategy` gives the config with the stage.
- The stages `refine` and `compact` get the output of the search.
- `none` is the default of the stage, so each earlier config keeps its `configId`.
- The default method `squarified` of `treemap` sorts the boxes by area. A search changes only its ties. Each other method reads the order.

Ruin and recreate stays an option of `combine` only. It needs fixed boxes, and these 4 placements refuse them. `beam` is a placement, because it makes the layout itself.

```ts
const point = configOfStrategy("tabu", { member: "shelf-online", iterations: 64 });
if (point.ok) packConfig(input, point.config, 1);
```

The weights of the sampler:

- The searches of the stage have approximately 2200 times the configs of the base. In one list, nearly each base draw is a search.
- Thus `spaceCounts` holds the searches apart from the base, in `searches`. The base and the member lists have no config with a search.
- The draw `option` gives each search the weight of one composite. In a search, each of the 4 placements has the same chance.
- The draw `uniform` keeps its rule: each config has the same chance.
- `strataOf` gives one stratum for each search, for example `local-search.tabu:1`. They are the last strata.

| `spaceSize` | Before the stage | Since the stage |
|---|---|---|
| 3 levels, base | 135725 | 1613225 |
| 1 level, base | 40743 | 105243 |
| 3 levels, `maxMeta: 10n ** 36n` | 55265194031211176011974461625 | 13111535078868680343506482843959750 |
| 1 level, `maxMeta: 10n ** 30n` | 20204196689351861915361183 | 2323814526250566236772373758 |

- The table has the counts before the zoo and the physical passes. With them, the base count is 8634713 with 3 levels and 693143 with 1 level.
- The stage adds 11 strata to `strataOf`, and `reactive-grasp` of `combine` adds 1. All stages together have 91 strata.
- The stage adds 11 operators to `packOperators`, and `reactive-grasp` adds 1. All stages together have 115 operators.
- A physical pass of the stage `refine` takes the layout of a search as it takes the layout of a placement.

## The registry

```ts
const strategies: Strategy[]; // each single strategy of the package
const shapeStrategies: Strategy[]; // each single strategy of a shape kind that is not rect: "hole-degree" since k90, then "circle-quasi-physical", then "circle-threshold"
const composites: Strategy[]; // each composite strategy: "portfolio" since 0.2.7, then "aspect-fit", "select", "restarts", "bbox", "ruin-recreate", "overlap-min", "anneal", "genetic", "tabu" and "walk"
const standaloneStrategies: readonly Strategy[]; // each single strategy that wraps a standalone function: since k141
const sideAnchorsStrategy: Strategy; // the composite strategy of packSideAnchors: since k141
const allStrategies: readonly StrategyListing[]; // each strategy of these lists, with its kind, family, supports and deterministic flag: since k140
function strategy(id: string): Strategy;
function packWith(id: string, input: PackInput, options?: unknown, seed?: number): PackOutput;
```

The benchmark starts each strategy of the registry on each input of the corpus. A new strategy goes in the registry, so it gets the same benchmark as the others. No result is removed.

A composite strategy packs an input with other strategies. It is not in `strategies`, but `strategy(id)` and `packWith` find it.

A consumer that needs each strategy reads `allStrategies`, not one of the other lists. Each listing has a `kind`: `single`, `shape` or `composite`. A test loads each source module and fails on a strategy that the list does not have.

## The adapters of 0.1

The code of 0.1.3 builds these adapters. This document gives the contract, and the TSDoc of each strategy gives its details.

| Function of 0.1 | Strategy id | Its `supports` |
|---|---|---|
| `packRows` | `rows` | `fixed`, `freeHeight`. Obstacles: `fixed` since 0.2.1. Each container shape since 0.2.1. |
| `packSkyline` | `skyline` | `fixed`, `freeHeight`. Obstacles: `fixed`. Each container shape since 0.2.1. |
| `packShelf` | `shelf` | `fixed`, `freeHeight`. Obstacles: `fixed`. Order: `free`, `hard`. Each container shape since 0.2.1. The option `fit` since 0.2.4. |
| `pushCascade` | `push` | `fixed`, `freeHeight`. Obstacles: `free`. Mode: `incremental`. |
| `packMaxRects` | `maxrects` | Each container size and shape. Obstacles: `fixed`. Order: `free`, `soft`. Rotation: `none`, `quarter`. New in 0.2.5. |
| `packGuillotine` | `guillotine` | Each container size and shape. Obstacles: `fixed`. Order: `free`, `soft`. Rotation: `none`, `quarter`. New with roadmap item k23. |
| `packFree` | the size search `log-sweep` | It wraps `rows`, `skyline`, `shelf`, `maxrects` and `guillotine`. `push` moves the items from their start positions, so a size search does not fit it. |

The option `samples` of the size search `log-sweep` is the count of the widths of the first pass. It is a whole number from 2 to 512, and the default is 48. Each strategy with this search throws a `RangeError` for another value. The second pass adds up to half of that count.

The search does not round a width of an input with sizes that are not whole. Thus the input times a factor gives the same widths times that factor. When each size is a whole number, a pack uses the floor of the width, so the positions stay whole. A box that can turn counts as whole only when its two sides are whole.

A width that places more boxes is better than each width that places fewer. Then the objective decides. `skyline` packs in cells of one unit, so its result still depends on the unit. When one row of all boxes is narrower than one unit, `skyline` places no box.

`fromRects(rects, outer)` makes a `PackInput` from the `Rect` objects of 0.1, and `toRects(output, rects, outer)` writes the output back.

## The container layer

Since 0.2.1 (roadmap item k37), one layer gives the free space of each container shape. The module is `src/space.ts`. `rows`, `shelf` and `skyline` use it, so they pack a circle, an ellipse, a polygon and a polygon with holes.

`freeSpace(input)` gives a `FreeSpace` in the coordinates of the frame. A rectangle of the frame is an item with its margin and half the gap on each side.

| Member | Gives |
|---|---|
| `w`, `h` | The size of the frame. Without a fixed size, a free side is `Infinity`. |
| `plain` | `true` for a rectangle container with only rectangle obstacles. The strategies then use the code of 0.1. |
| `band(y0, y1)` | The free spans of x for a rectangle from `y0` to `y1`, sorted, with no overlap. |
| `column(x0, x1, from?)` | The first free span of y from `from` for a rectangle from `x0` to `x1`, or `undefined`. |
| `fits(rect)` | `true` when a `SpaceRect` is in the outline and crosses no hole, obstacle or locked item. |
| `fitX(x, w, y0, y1)` | The first x from `x` where a rectangle of width `w` fits in the band, or `Infinity`. |
| `nextY(y0, y1, w)` | The next top edge after `y0` where the free spans of a band of that height can change, or `Infinity`. |

The rules of the layer:

- A circle and an ellipse use a closed form. A band gets the shortest chord of the outline, made smaller by `EPS` (`1e-6`). `nextY` solves the first band with a chord of width `w`.
- A polygon clips its edges to the band, and merges the x ranges. A gap between two ranges is free when `regionHitsRect` of the polygon is true. This test uses the even-odd rule, so the holes of the polygon stay out.
- In a polygon, `nextY` gives the first top edge where a span gets the width `w`. Between two corners, each side of a span is a line, so the edge has a closed form. The corners and the sides of the rectangle holes divide the search. Before 0.21.0, `nextY` gave only the corners, so a triangle kept most of its rows empty.
- `nextY` does not examine a circle, an ellipse or a polygon obstacle between its top and its bottom edge.
- The inset makes the outline smaller. The query box is the frame rectangle, grown by the inset minus half the gap.
- A rectangle obstacle and a locked item are exact holes, with the floats of the frame. Another obstacle blocks the x range of its region in the band, grown by half the gap and by `EPS`.
- With a free side, the layer uses the bounding box of the shape, and it keeps the holes of the polygon.

The strategies with a space that is not plain:

- `shelf` and `rows` use `packRowsInSpace`. A rectangle goes to the first x from the cursor where `fitX` and the locked rectangles agree. An empty row steps down to `nextY`. When no step finds a place, the rectangle stays in the overflow, and the open row keeps its top edge and its cursor.
- `shelf` with a `fit` uses its own path in each shape. The section "The shelf family" tells it.
- In this path, `rows` does not fill the gaps of a row again.
- With a fixed size, a rectangle that finds no place does not close the open row. Thus a later, smaller rectangle can go beside the row. This rule also holds in a plain space, for `shelf` and for `rows` with the order `input`. With another order, `rows` fills the gaps of the row before it closes it.
- `skyline` gets the start and the limit of each cell from `column`. `lowestWindow` with a limit finds the lowest window where the rectangle fits under the limit of each cell. With no such window, a second try moves the cells to later free ranges. Thus a rectangle has no place only when no window of free ranges takes it.
- `push` supports only the rectangle container.

### The fit tests of the rows and the shelves

The strategies `rows` and `shelf` compare the sum of the placed widths with the width of the container, with the tolerance `EPS`. Thus the widths 0.9 and 0.1 fill one row of the width 1. The height of a fixed size has the same tolerance. A free height has no tolerance, and it grows to the content.

## The shelf family

Since 0.2.4 (roadmap item k21), `shelf` has the optional option `fit`. Without `fit`, `shelf` packs as in 0.2.3, and its output does not change.

| `fit` | The shelf of a box | Move | Catalog |
|---|---|---|---|
| `next` | Only the open shelf: the last shelf that the packing opened. | `move.stack` | `shelf-nfdh` with strips |
| `first` | The first shelf from the top where the box fits. | `move.firstFit` | `shelf-ffdh` |
| `best` | The place with the least height left over above the box, over all the shelves. | `move.bestFit` | `shelf-bhf` |

With a `fit`, `packShelf` uses `packShelvesInSpace` in each container shape, also in a rectangle. It does not call `packRowsInSpace`.

1. A new shelf opens at the bottom edge of the last shelf. The first box goes to the first x where `band`, `fitX` and the locked rectangles agree.
2. When no x fits, the shelf steps down to `nextY` of the space, or to the next edge of a locked rectangle. Thus a shelf opens only in a free span of the shape.
3. The first box of a shelf sets its height. A later box goes on the floor at the cursor, or into the strip above a shorter box of the shelf.
4. A strip is the free space from the top edge of a box to the top edge of the shelf, as wide as the box. A box in a strip is the move `move.stack`.
5. In a shelf, the box takes the place with the least height left over. A tie goes to a strip, from left to right.
6. When no shelf has a place, the last shelf grows for a taller box on its floor, if it fits. Else a new shelf opens.
7. A box that goes on a shelf that is not the open shelf is the move `move.firstFit`. The fit `best` also counts `move.bestFit` when its shelf is not the first shelf where the box fits.

- Each place is in the free space of the band, and crosses no hole, obstacle or locked rectangle. The test `checkHard` with `exactContainer` is clean on generated inputs of each shape.
- A box wider than a fixed width overflows. Without a fixed size, it goes on a closed shelf of its own at the left edge.
- The sort order stays an option. The default is `height-desc`. With `input`, the boxes keep the order of the array.
- The trace of `shelf` with a `fit` also has `move.firstFit` and `move.bestFit`. The trace of the default has only `move.stack`.

The hard rules and the outline:

- By default, `checkHard` of `packing` and `packHard` of the contract test the container as its bounding box. They test the obstacles exactly with `regionHitsRect`.
- Since `packing` 0.2.2 and the contract 0.2.4, both take the option `{ exactContainer: true }` (the type `ContainerTest`). Then a shaped container with the size `fixed` also uses its true outline and its holes.
- With this option, a box counts in `in-container` when `rectInRegion` of the contract tells that it is not in the shape. The box grows by the inset and becomes smaller by the tolerance.
- The default is `false`, so the counts of 0.2.1 stay. The contract changes the default to `true` at its next breaking version.
- The tests of the layer (`src/space.test.ts`) test each box with `rectInRegion`, and with `checkHard` and the option.

## The skyline family

Roadmap item k22 adds the skyline rules of Jylänki 2010 to the strategy `skyline`. The module is `src/skyline.ts`.

1. The boxes go in the order `sortOrder`. The default is `height-desc`.
2. The skyline has a height for each whole unit of the width. A window is a run of cells as wide as the box.
3. The rule examines each window where the box fits. The box goes on the highest cell of the window with the best score.
4. The cells of the window get the bottom edge of the box.

The option `rule` chooses the window. The default is `bl`, the rule of `skyline` before k22.

| `rule` | The score | Move | Catalog |
|---|---|---|---|
| `bl` | The top edge of the box, then its left edge | `move.lowerWindow` | `skyline-bl` |
| `mw` | The area below the box and above the skyline, then the top edge, then the left edge | `move.minWaste` | `skyline-min-waste` |

The rule `mw` can build towers, and thus it gives a lower `pack.fill` than `bl` on the made-up inputs.

- A box takes a window with no waste over a lower window with waste. Thus a box goes on the top of a high stack when the stack is as wide as the box.
- The test "least waste" of `src/skyline-variants.test.ts` shows it. Box `d` goes on the top 5 with the waste 0, not on the top 3 with the waste 3. The height becomes 9, not 7.
- The score counts only the area below the box. It does not count the height that the box adds to the layout. Jylänki 2010 counts bins of a fixed size, so this height has less effect there.
- On the 720 inputs of `pack-free-v1`, the median `pack.fill` of `mw` is 0.861. The median of `bl` is 0.901. The read is from 2027-01-01.

The option `wasteMap` keeps the free areas below the skyline. The default is `false`.

- A free area comes from the cells of a window that are lower than the window. For each level, the widest run of cells at or below it gives a free rectangle.
- Without a space that is not plain, the area above each locked item is also a free area.
- Each box tries the free rectangles first, with the best short side fit. A box in a free rectangle cuts the list as `maxrects` does.
- The move `move.wasteFill` counts each box that goes in a free rectangle.

The option `rotate` lets each turnable item that is not locked turn by 90 degrees, as in `maxrects`. The default is `false`.

- The rule compares the places of the two turns. A tie keeps the box without a turn.
- An item that is too wide for the container fits when its turn fits.

The default options give the outputs of `skyline` before k22. The hash tests `bench/rect-fixture.test.ts` and `bench/maxrects-fixture.test.ts` did not change.

- The locked items, the obstacles and the holes of each container shape stay as in `skyline`. The pair gaps of the frame stay too.
- The bench entries are `skyline-mw`, `skyline-bl-waste` and `skyline-mw-waste`. Their base is `skyline`.
- The cost for one box is `O(R)` for `R` runs of equal height, and `R` is at most 2 for each box. In a space that is not plain, it is `O(W)` for a width of `W` cells. The waste map adds `O(F)` for each box, with `F` free rectangles.

## The MaxRects family

Since 0.2.5 (roadmap item k24), the strategy `maxrects` packs with a list of maximal free rectangles (Jylänki 2010). The module is `src/maxrects.ts`.

1. The boxes go in the order `sortOrder`. The default is `height-desc`.
2. The rule examines each free rectangle where the box fits. The box goes to the top-left corner of the rectangle with the best score.
3. The box cuts each free rectangle that it hits into at most four parts. The parts are the free space on the four sides of the box.
4. The list loses each part that is in another free rectangle. Thus each free rectangle stays maximal.
5. The list also loses each part that is too small for the smallest box.

Since roadmap item k64, step 4 compares a part only with the parts and the free rectangles on the same side of the box. The outputs did not change: the test `bench/maxrects-fixture.test.ts` compares them with the hashes of the code before k64.

- A part stays when no other part of its side holds more than it, and no equal part comes before it.
- This set does not depend on an order. Thus step 4 does not sort the parts.
- Each new part goes at once when a part that stays holds it. Else it removes each part that it holds.
- Only a part that stays gets an object. The new list has the parts that stay in the order of their creation.
- The cut changes the list in place, and its work lists stay between two calls. Thus a box makes no list.
- A free rectangle that the box does not hit takes one to four compares. One more compare tells if it touches that side of the box.
- With the rule `bl`, a free rectangle with a lower bottom edge than the best place gets no more work.

The test `src/maxrects-cut.test.ts` compares the cut with its plain definition on 10,000 cuts: the same list in the same order. A paired read on one shared computer gave 0.55 to 0.66 of the time before the change. It had 100 to 2000 boxes, a free height or a circle, and the rules `bl` and `bssf`. Such a read gives only an order of size. The CI benchmark gives the time that counts.

The option `rule` chooses the free rectangle. The default is `bssf`. A lower score is better. A tie goes to the higher place, then to the left place.

| `rule` | The score | Move | Catalog |
|---|---|---|---|
| `bssf` | The smaller leftover side, then the larger leftover side | `move.bssf` | `maxrects-bssf` |
| `blsf` | The larger leftover side, then the smaller leftover side | `move.blsf` | `maxrects-blsf` |
| `baf` | The leftover area, then the smaller leftover side | `move.baf` | `maxrects-baf` |
| `bl` | The bottom edge of the box, then its left edge | `move.split` | `maxrects-bl` |
| `cp` | The most contact length with the frame, the boxes and the obstacles | `move.cp` | `maxrects-cp` |
| `wire` | The smallest wire length to the placed linked boxes, then the bottom edge of the box | `move.wire` | `maxrects-wire` |

The moves:

- The rule `bl` gives the base place. The move of each other rule counts a box when the rule chooses a place that is not the place of `bl`.
- The rule `wire` reads the option `links` of `pack`. The wire length is the sum over the placed linked boxes of the link weight times the Manhattan distance between the centers.
- For a box with a placed link, the rule `wire` tries the 4 corners of each free rectangle. Each other rule tries only the top-left corner.
- A box with no placed link follows `bl`. Thus an input without links has the layout of `bl`.
- With a free height, each unit of height under the lowest box costs `WIRE_DEPTH` (8) for each unit of link weight.
- The rule `wire` gives 6 values of the param `rule`, not 5. The counts of `spaceSize` are then 3708 and 1092 base configs, and 3705 and 1091 for `rect`. The meta counts with 3 levels and 1 level are 839122620777889294392 and 277205931006817716, and 7410 and 2182 for `circle` or `polygon`. The configs of the 5 old rules keep their ids.

The trial of `WIRE_DEPTH` used the seeds 1 to 20, 40 items, a tree of links and the order `graph-bfs`. Each cell gives the wire length and the height of `wire` as a share of `bl`:

| `WIRE_DEPTH` | `uniform` | `heavyTail` | `bimodal` |
|---:|---:|---:|---:|
| 0 | 0.424, 1.661 | 0.553, 1.154 | 0.468, 1.699 |
| 2 | 0.452, 1.456 | 0.550, 1.036 | 0.457, 1.355 |
| 4 | 0.474, 1.258 | 0.583, 1.013 | 0.468, 1.151 |
| 8 | 0.562, 1.056 | 0.621, 1.028 | 0.511, 1.054 |

The test `maxrects-wire.test.ts` uses the seeds 101 to 120, because the trial chose the value on the seeds 1 to 20.
- Thus the move of a rule counts only the choices of that rule. The other steps are the same for each rule, so they do not count.
- The rule `bl` has no base. Its move `move.split` counts a box that cuts 2 free rectangles or more. This cut is the step that `rows`, `skyline` and `shelf` do not have.
- The trace of `maxrects` has `move.split` for each rule. The trace of a rule other than `bl` also has the move of the rule.

The free space of each container shape:

- A plain space (a rectangle container with only rectangle obstacles) gets exact free rectangles: the frame less the locked rectangles.
- Another space gets an inner approximation. The rectangle holes of the layer stay exact. The rest of the shape gets bands.
- The bands cut the height into equal bands. In each band, the space between the free spans of the shape is a wall.
- Equal walls of neighbour bands merge into one wall. Thus a straight edge of a polygon gives few walls.
- The option `bandHeight` sets the largest height of a band. The default is the height to cut divided by `MAXRECTS_BANDS` (128).
- A fixed height cuts the full height. A free height cuts to the lowest edge of the outline and the obstacles.
- In a space that is not plain, each place also gets the test `fits` of the space. A place that fails the test is not used again.
- The locked items and the obstacles are walls, so no box crosses them.

The orbit of a box (`orbit` of the input):

- The orbit is a ring around a box. It is a soft cost and not a gap. Only `maxrects` reads it, and the other packers ignore it.
- A place costs `orbitCost` (default 2) for each unit of its mean depth in an orbit. The mean depth is the area in the rings, divided by the short side of the box.
- The area counts the box in the rings of the placed boxes, and the placed boxes in the ring of the box.
- Near a ring, a box also tries three places out of it: to the right, down, and the two. The way out also has a cost, but not for the rules `bl` and `wire`.
- When the margins and the gap already keep each orbit clear, the packing is the same as with no orbit.
- An orbit does not push a box out of a container with a fixed size. When a box finds no place, the packer starts again without the orbits. It keeps that packing only when more boxes have a place.
- A search for the cost reads only the boxes in the rows of the place. Thus the cost of one place does not grow with the length of a strip.
- An obstacle in an orbit has no cost. The value 0 of `orbitCost` ignores the orbits.

`node bench/orbit-cost.ts` in `packages/packing` prints this table. It has 20 inputs of 24 boxes with a free side, and the orbit is 2 times the gap. The cover is `structure.orbit.boxes` of the contract. The area is the change of the hull of the boxes. The last column is a hard gap of the size of the orbit.

| Rule | Cover, no cost | Cover, cost 2 | Area, cost 2 | Area, wide gap |
|---|---:|---:|---:|---:|
| `bssf` | 27.0% | 2.3% | +14.8% | +16.1% |
| `blsf` | 25.4% | 2.5% | +20.6% | +17.3% |
| `baf` | 26.8% | 3.8% | +13.6% | +14.8% |
| `bl` | 26.8% | 2.3% | +14.9% | +18.5% |
| `cp` | 21.3% | 0.0% | +31.7% | +30.0% |
| `wire` | 26.8% | 2.3% | +14.9% | +18.5% |

- The cost cuts the cover by 86% or more.
- `node bench/orbit-cost.ts` gives the area of the packer only. The result of claim O1, with the edges, is in `docs/OBJECTIVE-FAMILIES.md` of the contract.
- The area is a little smaller than with the wide gap for `bssf`, `baf`, `bl` and `wire`. For `blsf` and `cp`, the wide gap needs less area.

The tests (`src/maxrects-orbit.test.ts`) hold the cut of the cover for each rule, and the old places of a list with no orbit.

The size of the frame:

- With a fixed size, a box that fits in no free rectangle goes to the overflow.
- With a free height, the frame is as high as the sum of the box heights. A box with no place goes below all the others.
- The output height is the lowest bottom edge of a box, as in `skyline`.
- A free width uses the size search `log-sweep`, as for `rows`, `skyline` and `shelf`.

The option `rotate` (default `false`) lets the packer turn a box with `turnable` a quarter turn. The packer examines the two orientations of the box, and the unturned orientation wins a tie.

The tests (`src/maxrects.test.ts`) examine each rule on each container shape, with a fixed size and a free size:

- `checkHard` with `exactContainer` gives 0 breaks, and each output is deterministic.
- Each free rectangle at the end is in the outline, and it crosses no box.
- On a plain rectangle, no box in the overflow fits in a free rectangle at the end.
- A hand case of each rule shows a place that is not the place of `bl`.

The fill of the rules, from the smoke run of 0.2.5:

- `pack.fill` is the area of the boxes divided by the area of their hull. It measures how compact a layout is, not how full a bin is.
- On the 10 clean `rect` inputs of `smoke-v1`, the median fill is 0.816 for `bl`, 0.669 for `blsf` and 0.48 for `cp`.
- Of these 10 inputs, 7 have a fixed size, 2 have a free height and 1 has a free aspect. No input has overflow.
- The rule `cp` counts the contact with the frame. A box on the left edge gets its full height of contact.
- Thus `cp` puts 4 of 10 boxes on the left edge, and `bl` puts 1 of 10. The hull becomes an L shape.
- On `rect-grid.fixed.rect.none.uniform.n10/s1`, the hull is 902 by 617 for `cp` and 943 by 326 for `bl`.
- The rule `blsf` takes the free rectangle with the smallest larger leftover side. This rectangle is frequently in the middle of the frame.
- With a free height, the bottom of the frame is far below the boxes. The larger leftover side of `blsf` is then always the height.
- Thus `blsf` puts each box under the last box. The result is one column with the fill 1 and a large aspect error.
- On `gallery.freeHeight.n10/s1`, the column of `blsf` is 212 by 1413. The hull of `bl` is 1272 by 283.
- The literature measures a rule by the boxes that fit in one bin. Only `rect-grid.fixed.rect.none.heavyTail.n100/s1` has overflow.
- On it, the overflow is 45 boxes for `bl`, 51 for `cp`, 55 for `bssf`, 57 for `blsf` and 60 for `baf`.
- Thus `cp` is second on the measure of the literature. The low fill of `cp` and `blsf` is not a defect of the code.

## The guillotine family

Roadmap item k23 adds the strategy `guillotine`. It packs with the guillotine rules of Jylänki (2010), "A thousand ways to pack the bin: a practical approach to two-dimensional rectangle bin packing". The module is `src/guillotine.ts`.

1. The boxes go in the order `sortOrder`. The default is `height-desc`.
2. The packer keeps a list of free rectangles. No two free rectangles overlap.
3. The rule `choice` examines each free rectangle where the box fits. The box goes to the top-left corner of the free rectangle with the best score.
4. The free rectangle leaves the list. One straight cut of the rule `split` divides the rest of it into two parts.
5. The two parts go to the end of the list: first the part below the box, then the part on the right.

A free rectangle is `W` by `H`, and the box is `w` by `h`. The leftovers are `W - w` and `H - h`.

The option `choice` chooses the free rectangle. The default is `baf`. A lower score is better.

| `choice` | The score | Catalog |
|---|---|---|
| `baf` | The leftover area: `W * H - w * h` | `guillotine-<choice>-<split>` |
| `bssf` | The smaller leftover side | `guillotine-<choice>-<split>` |
| `blsf` | The larger leftover side | `guillotine-<choice>-<split>` |
| `waf` | The score of `baf` times -1 | `guillotine-<choice>-<split>` |
| `wssf` | The score of `bssf` times -1 | `guillotine-<choice>-<split>` |
| `wlsf` | The score of `blsf` times -1 | `guillotine-<choice>-<split>` |

- A free rectangle of the exact size of the box wins at once, also with a worst rule. The reference code of the source does the same.
- A tie goes to the first free rectangle of the list. For one free rectangle, the box without a turn wins a tie.

The option `split` chooses the cut. The default is `sas`.

- A horizontal cut continues the bottom edge of the box. The part below gets the full width `W`, and the part on the right is as high as the box.
- A vertical cut continues the right edge of the box. The part on the right gets the full height `H`, and the part below is as wide as the box.

| `split` | The name in the source | The cut is horizontal when |
|---|---|---|
| `sas` | shorter leftover axis | `W - w <= H - h` |
| `las` | longer leftover axis | `W - w > H - h` |
| `sa` | shorter axis | `W <= H` |
| `la` | longer axis | `W > H` |
| `minas` | min area | `w * (H - h) > (W - w) * h` |
| `maxas` | max area | `w * (H - h) <= (W - w) * h` |

The option `merge` (default `false`) gives the rectangle merge of the source.

- After each box, one pass compares each pair of free rectangles. Two rectangles with the same left and right edges join when one is on the top of the other.
- Two rectangles with the same top and bottom edges join when one is next to the other. The first rectangle grows, and the second rectangle leaves the list.
- The pass compares the edges exactly. Thus it joins only a common full edge. It does not join three rectangles that only together have a full edge.
- Without `merge`, a part with less room than the smallest box leaves the list, because a free rectangle never grows. With `merge`, each part stays.

The option `rotate` (default `false`) lets each turnable item that is not locked turn by 90 degrees, as in `maxrects`.

The moves:

- `move.freeChoice` counts a box that goes in a free rectangle that is not the first free rectangle where the box fits.
- `move.merge` counts each join of the option `merge`. The trace has it only with `merge`.

The containers, the obstacles and the locked items are as in `maxrects`. The function `wallsOf` of `src/maxrects.ts` gives the walls for the two packers.

- The locked items, the obstacles and the bands of a space that is not plain are walls. Each wall cuts the start rectangle into parts that do not overlap.
- The parts are the full-height parts on the left and on the right of the wall, then the parts above and below it. With `merge`, a merge pass follows.
- In a space that is not plain, each place also gets the test `fits` of the space. A place that fails the test is not used again for that box.
- With a fixed size, a box that fits in no free rectangle goes to the overflow.
- With a free height, the frame is as high as the sum of the box heights. A box with no place goes below all the others, at the left edge.
- A free width uses the size search `log-sweep`. The margin is part of the item, and the frame gives the gap (decision 3).
- The packer reads no clock and no random number. Thus the output depends only on the input and the options.

The default `pack()` and `SELECT_TABLE` do not use `guillotine`. The hash tests did not change.

The tests (`src/guillotine.test.ts`):

- A hand case of each rule of `choice` and `split` gives a known place or a known list of free rectangles. Each rule gives another result.
- A hand case of `merge` makes room for a full-width box. Without `merge`, the box goes to the overflow.
- `checkHard` with `exactContainer` gives 0 breaks on random sets, on `rect-grid` in 4 shapes and on an input of each generator. Each output is deterministic.

A local small run (not a CI run) packed 80 inputs of `pack-classes-v1`: the counts 20 and 60 of each class, with the seeds 1 and 2.

| Entry | Median `pack.fill` | Median `pack.gap` |
|---|---|---|
| `guillotine-baf-sas` | 0.895 | 0.086 |
| `guillotine-bssf-sas-merge` | 0.907 | 0.081 |
| `maxrects-bl` | 0.898 | 0.077 |
| `maxrects-baf` | 0.905 | 0.080 |
| `skyline` | 0.864 | 0.140 |
| `shelf-best` | 0.879 | 0.109 |

The CI run [40801208821](https://github.com/metrograph-labs/packing/actions/runs/40801208821) of 2026-10-29 packed all 500 inputs of `pack-classes-v1`. It is the record.

| Entry | Median `pack.fill` | Median `pack.gap` |
|---|---|---|
| `guillotine-baf-sas` | 0.9250 | 0.0650 |
| `guillotine-bssf-sas-merge` | 0.9245 | 0.0640 |
| `maxrects-bl` | 0.9270 | 0.0610 |
| `maxrects-baf` | 0.9220 | 0.0645 |
| `skyline` | 0.8680 | 0.1240 |
| `shelf-best` | 0.9040 | 0.0820 |

- The 3000 records have 0 hard breaks, and each one is deterministic.
- The guillotine entries are level with maxrects. `maxrects-bl` keeps the smallest gap.
- `merge` gives no gain at the median.

## The slide and best-fit families

Roadmap item k25 adds the strategies `bottom-left` and `best-fit`. They ship off: they are not in `pack`, in a default or in `SELECT_TABLE`.

| Method | Source | The choice | Package |
|---|---|---|---|
| Bottom-left slide | Baker 1980 | Each box slides from the top right: down until it stops, then left until it stops, again and again. | `bottom-left`, rule `baker` |
| Improved bottom-left | Liu 1999 | Each box moves left only until it can move down. | `bottom-left`, rule `liu-teng` |
| Bottom-left, fast form | Chazelle 1983 | The lowest, then leftmost place, holes included, with lists of the holes. | the output of `maxrects-bl` |
| Bottom-left fill | Hopper 2001 | The lowest, then leftmost place, holes included. | the output of `maxrects-bl` |
| Best fit | Burke 2004 | The lowest gap chooses its box, and not the box its gap. | `best-fit`, side `left`, `tall` or `short` |

- A slide does not jump, so a closed hole stays empty. `maxrects-bl` fills that hole.
- The lowest and leftmost place is a corner of a maximal free rectangle. Thus `maxrects` with the rule `bl` gives the rule of Chazelle 1983 and Hopper 2001. A brute-force test shows it on seeded inputs.
- `bottom-left` costs `O(n L)`, with `L` the legs of all slides. The worst case is `O(n^3)`, and a test on a stair of pegs shows growth over `O(n^2)`.
- `best-fit` costs `O(n^2)`: at most `2n + 1` rounds, and each round examines at most `2n + 1` segments and boxes. A test pins the count.
- `bottom-left` accepts fixed obstacles and locked items. `best-fit` does not, and it does not accept a rank. Each strategy throws `UnsupportedCell` for such an input.
- Each strategy takes each container shape. The next section tells the rules.
- Neither strategy turns a box. `best-fit` has no tower step. The corpora have no turnable items.

`packSpace` gets 2 placement options. The space version stays 1, because each old named config keeps its `configId`.

| `spaceSize` | Before k25 | Since k25 |
|---|---:|---:|
| `base`, 3 levels and 1 level | 3708 and 1092 | 3798 and 1122 |
| `base` for `rect`, 3 levels and 1 level | 3705 and 1091 | 3795 and 1121 |
| `meta`, 3 levels | 839122620777889305516 | 946077247154414479086 |
| `meta`, 1 level | 277205931006818808 | 317504231368154898 |

- `ENTRIES` of the benchmark: 45 before, 50 after. The strata of `strataOf`: 26 before, 28 after.
- The uniform draws of the sampler change, because the space has more configs.

### The slide and the best fit in a shape

Roadmap item k169 lifts the refusal of a container that is not a rectangle. The packers read `FreeSpace` only when it is not plain, so each layout in a rectangle stays the same.

- **The start of a slide.** A shape has no strip above it. A box starts at the highest level that no placed box closes, as far right as the outline permits. A hole with a closed top stays empty.
- **The stop of a slide.** The outline, a hole and an obstacle stop a slide as a wall does. The rule `liu-teng` moves a box on a slope as `baker` does, because each step on a slope opens a move down.
- **The gap of `best-fit`.** A box fits when the outline has room for it at the height of the gap. Without such a box, the gap rises to its lower neighbor or to the first height with a place.
- **The split.** The outline can leave a free part at each side of the box, so a gap can become 3 segments.

The prediction, before the first run:

| Prediction | Result |
|---|---|
| No entry refuses a shape in a size that it takes in a rectangle. `best-fit` keeps its refusal of obstacles, locks and ranks. | Correct |
| The methods of `masonry` keep the refusal of each fixed side, also in a shape. | Correct |
| No layout breaks a hard rule. | Correct on 6 shapes, 4 sizes and 6 seeds |
| The slides fill a circle the worst, because a wide first box closes the cap below it. | False: the worst shape is the square with a hole |

The next table gives the mean share of the shape that the boxes fill, for 60 seeded inputs. Each input has 80 boxes with sides of 25 or less, and they have more area than the shape.

| Shape | `maxrects-bl` | `skyline` | `bottom-left` | `liu-teng` | `best-fit` |
|---|---:|---:|---:|---:|---:|
| rectangle, 90 by 90 | 0.895 | 0.836 | 0.756 | 0.785 | 0.937 |
| circle, radius 50 | 0.778 | 0.730 | 0.706 | 0.710 | 0.821 |
| ellipse, 60 and 40 | 0.781 | 0.746 | 0.711 | 0.715 | 0.803 |
| triangle, 100 by 100 | 0.748 | 0.716 | 0.736 | 0.736 | 0.820 |
| a cup with a slot | 0.862 | 0.801 | 0.764 | 0.765 | 0.874 |
| a square with a hole | 0.839 | 0.745 | 0.568 | 0.568 | 0.895 |

`best-fit` has a free choice of the box, so the count of the packed boxes is not equal between the packers. These are made-up inputs, not a benchmark run.

## The exact strip

The function `exactStrip` gives the least height of a small strip (roadmap item k10). The bench uses this height as a baseline, so each heuristic has a gap to the optimum, not only to the other heuristics. The function is not a strategy. `pack()`, `packWith()` and the registry do not know it, and no default uses it.

The problem is strip packing with a fixed width and the least height, the problem of Martello, Monaci and Vigo 2003. The function accepts whole sizes, and an item with `turnable` can turn by 90 degrees. `exactStripRefusal` gives the reason for each input that it refuses: a shape, an inset, an obstacle, a gap, a margin, a lock, more than `EXACT_STRIP_MAX_ITEMS` items or a side above `EXACT_STRIP_MAX_SIDE`.

### The search

1. The range of the height starts at the k51 bound with no tolerance. It ends at the height of a first layout.
2. Each pass looks for a layout of a height up to a target in the range. The first target is the bound itself, because an input with no free space ends there. The next targets halve the range.
3. A node puts one item on a corner of the staircase of the placed items. This is the staircase placement of Scheithauer 1997. The doc comment of `exactStrip` has the proof that the corners are enough.
4. Four tests cut a branch: the lowest top of each item that is left, `mmvBound` above the last step, and the free rows and columns with the rasters of Herz 1972.
5. Equal items are one kind, so they make no extra branches. A state that failed at a target also fails at each lower target, so a memo keeps it.

### What a result claims

| `status` | `proof` | The claim |
|---|---|---|
| `optimal` | `bound` | The height meets the k51 bound. |
| `optimal` | `exhausted` | The search looked at each lower height and found no layout. |
| `limit` | `null` | The node limit stopped the search. The optimum is in the range from `lowerBound` to `height`. This is not a claim of an optimum. |

The search has a node limit and no clock, so the same input and limit give the same bytes and the same `nodes` on each machine. The default limit is `EXACT_STRIP_NODE_LIMIT`. The memo and the raster cache have caps. A full cache makes the search slower, and the result stays exact.

### The limit of the size

The size limit comes from counts of nodes, because a count of nodes does not change with the load of a computer. A test with 1,000,000 nodes used 9 made-up families and 4 seeds of each family:

| Items | Proved inputs | Inputs that the limit stopped |
|---|---|---|
| 8 | 36 of 36, each in 232,268 nodes or fewer | none |
| 10 | 28 of 36 | 4 inputs of the Beasley family with the side 250, 3 of the Martello and Vigo class X, and 1 of the Berkey and Wang class III |

Thus `exactStrip` is a baseline for 8 items, and for 10 items in most families. At 12 items, the limit stopped 8 of 18 inputs in a test with 2 seeds of each family. `EXACT_STRIP_MAX_ITEMS` is 16 only to keep the arrays small, and it is not a promise of a proof. The workflow `Exact` measures this with the default limit: see "The gap to a proved optimum" in `docs/BENCH.md`.

The function is the branch and bound half of k10. The next section has the constraint search half. Bins with a fixed container have no exact search yet.

### The two-step search

The function `exactStripTwoStep` solves the same problem with a constraint search (roadmap item k10). It is the method of Clautiaux 2007: choose each x first, then examine the y axis. It accepts the same inputs, it has the same node limit, and its result makes the same claims.

1. The first step goes from left to right. At each x, it chooses the items that start there. The next x is the nearest right side of an open item, because each item goes left until it stops.
2. The sum of the heights over a column stays in the longest sum of heights up to the target, which is a raster of Herz 1972.
3. The free area has a limit: the area of the target less the area of the items. A choice that wastes more ends the branch.
4. The items that are left must fit right of the next x. Items wider than half of that length all cross its middle, so their heights add up.
5. The second step puts the items in the order of their y, with each x fixed. A column whose top plus the heights that are left is above the target ends the branch.

Column sums in the target do not prove a layout. A test has 7 items with column sums of 4 or less, and no y puts them in the height 4. Thus the second step is necessary.

The two searches share the range of the target, the first layout and the k51 bound. They share no branch and no cut, so each one is a check of the other. In the test with 1,000,000 nodes and 4 seeds of each family, no pair of claims disagrees:

| Items | Proved by the two-step search | Proved by the staircase |
|---|---|---|
| 8 | 36 of 36 | 36 of 36 |
| 10 | 36 of 36 | 28 of 36 |
| 12 | 28 of 36 | not measured |

The two-step search needs fewer nodes on most inputs with free space. On a perfect cut of 6 pieces, the staircase needs fewer nodes. The bench keeps the claim of each search, and it takes the proof that exists.

The strategy `exact-strip` still uses `exactStrip`, so its layouts do not change. The search has no outside solver. A model for a general solver, for example `cp-sat-no-overlap-2d` of the catalog, needs a program that this repository does not have.

## The Sleator strip

The function `sleatorStrip` packs a strip with the algorithm of Sleator 1980 (roadmap item k52). It is a baseline with a proved bound, and the strategy `sleator` wraps it. No default uses it.

1. The items wider than half the strip go in one stack at the left side.
2. The other items take the order of height, tallest first.
3. One level above the stack takes items until the next item does not fit the width.
4. A line at half the width divides the strip above that level.
5. The half with the lower top takes the next level, until the next item does not fit that half.

The proved bound is `2 * optimum + tallest / 2`, so at most `2.5` times the optimum. The bound names the optimum, not the area. One item of width 1 and height 100 on a strip of 200 has a height of 100, and twice the area over the width is only 1.

The tests compare the bound with a known optimum: 1000 perfect cuts and 100 strips of 6 items, which `exactStrip` proves. The function does not turn an item, so each item keeps its sizes. A level ends at the first item that does not fit, and a later smaller item does not fill the gap.

The source of these steps is the statement in the strip packing article of Wikipedia and the catalog row. The paper is behind a paywall, so this repository has no reading of the proof itself.

## Reverse-Fit and Steinberg

`reverseFit` and `steinbergStrip` (`src/reverse-fit.ts` and `src/steinberg.ts`, k52) pack a strip with a proved bound of two times the optimum. Both take the same inputs as `sleatorStrip`. They have no turns and no search. They are baselines: no default uses them.

- **Reverse-Fit** (Schiermeyer 1994). The wide items go in one stack. The first level fills from the left, and the reverse level fills from the right edge with its tops on one line. The reverse level then falls onto the first level. When its last contact ends in the left half, the last item moves to the left, and the other items fall more. The other items go on levels by first fit.
- **Steinberg** (Steinberg 1997). `steinbergHeight` gives the least height that the theorem accepts for the width, the area, the widest item and the tallest item. Each step puts some items or cuts the region in two, and each smaller region meets the theorem again.

Reverse-Fit follows the public short descriptions of the method, which leave one case open: an item that does not fit beside the items above its line. The code raises the line to the next top there. The tests check the bound, and they are not a proof for that case.

The table gives the height over the optimum, or over the lower bound for the last row. The inputs are 12,000 perfect cuts, 2,949 small inputs with a proved optimum and 20,000 inputs with real sizes.

| Inputs | `sleatorStrip` mean | `reverseFit` mean | `steinbergStrip` mean | Worst of the three |
| --- | --- | --- | --- | --- |
| Perfect cuts | 1.361 | 1.300 | 1.821 | 2.000 |
| Small, proved optimum | 1.181 | 1.176 | 1.269 | 2.000 |
| Real sizes, over the bound | 1.252 | 1.234 | 1.414 | 2.000 |

Steinberg has the best theorem and the worst layouts: it fills its region, and the region is near two times the area. Use it to know that a fixed rectangle holds the items, not to get a low strip.

## The shelf with the best breaks

The function `shelfBreaks` packs a strip into rows that keep the reading order (roadmap item k29). The strategy `shelf-breaks` wraps it. No default uses it.

1. The items take the order of `byRank`: by `rank`, then by the index in the input.
2. A row is a run of that order that fits the width. Its height is the height of its tallest item.
3. A dynamic program finds the least height for each start of the order.
4. On a tie of height, the function takes fewer rows. On a tie of both, it takes the longest last row.

The greedy shelf in the same order fills each row until the next item does not fit. The program examines those breaks too, so the height of `shelfBreaks` is at most the greedy height. The cost is the count of items times the length of the longest row. The function accepts the same inputs as `sleatorStrip`.

The method is the line breaking of Knuth 1981 with a different cost: the cost of a row is its height, not its free width. The read `bench/breaks.ts` compares the two heights on a corpus. Refer to "The shelf with the best breaks" in `docs/BENCH.md`.

## The breaks with the least raggedness

The function `raggedBreaks` packs a strip into rows that keep the reading order, with the most even right edge (roadmap item k29). It is the line breaking of Knuth 1981 for boxes of one fixed size. No default uses it.

1. A row is a run of the order of `byRank` that fits the width.
2. The cost of a row is the square of its free width. The last row has no cost.
3. A dynamic program examines each run that fits, so no other way to break the order has a smaller sum of the costs.

The cost does not read the heights, so the height can be more than the height of the greedy shelf. `shelfBreaks` gives the least height, and `raggedBreaks` gives the least raggedness. The test compares each result with an enumeration of all the breaks.

## Rows near the given places

The function `spatialShelf(input, places)` packs a strip into rows that follow a given place of each item (roadmap item k29). The idea comes from the spatially ordered treemaps of Wood 2008 and from Nmap of Duarte 2014. Here, the boxes keep their sizes. No default uses it.

1. The items with a place take the order of the `y` of their wanted centers. The items without a place come after them.
2. A row takes the next item while the item fits the width.
3. In a row, the items take the order of the `x` of their wanted centers.

Thus the wanted order of `y` stays between the rows, and the wanted order of `x` stays in each row. Give the old placements as `places` to get a layout near an old one. On each of 100 made-up inputs, the mean distance to the wanted places is less than the one of the shelf in the input order.

## The online shelf

The function `shelfOnline` packs a strip online, with the shelf algorithms of Baker 1983 (roadmap item k30). The strategy `shelf-online` wraps it. No default uses it.

1. The items come in the order of `byRank`. Only the items before an item change its place, and no item moves later.
2. An item of height `h` has the class `k` with `r^(k+1) < h <= r^k`. A shelf of class `k` has the height `r^k`.
3. With `fit: "next"`, an item goes on the last shelf of its class. With `fit: "first"`, it goes on the first shelf of its class where it fits.
4. If no shelf of its class fits, the item opens a new shelf on top of all the shelves.

Two shelves of one class that follow each other hold items of more than the width together. Each item is taller than `r` times its shelf. Thus the height is less than `2 / r` times the area over the width, plus `hmax / (r (1 - r))`. The test of `src/shelf-online.test.ts` examines this bound, and each prefix of an input gives the same places to its items.

A value of `r` near 0 or 1 can give no class to a height. Then the class index is not a safe whole number, or the shelf height is not finite. The function throws a `RangeError` that names `r` and the height.

The defaults are `r: 0.5` and `fit: "first"`. The read `bench/online.ts` compares the height with the bound and with the greedy shelf. Refer to "The online shelf" in `docs/BENCH.md`.

## The harmonic shelf

The function `shelfHarmonic` is the online shelf with classes of width too (roadmap item k30), after Csirik 1997. No default uses it.

1. The height of an item gives its height class, as in `shelfOnline`.
2. The width gives its width class. The class `j` has the widths of more than `W / (j + 1)` and not more than `W / j`. Each narrower item has the last class.
3. Each pair of classes has one open shelf. An item that does not fit opens a new shelf on top.

A closed shelf is always more than half full. Thus the height is less than `2 / r` times the area over the width, plus `classes * hmax / (r (1 - r))`. The memory does not grow with the count of items, because the function reads only the open shelves.

## Boxes that come and go

The function `dynamicStep(state, event)` adds one box or takes one box out (roadmap item k30). The model is the dynamic bin packing of Coffman 1983. A new box takes the lowest free place, and then the leftmost one. No box that is there moves, so the layout can keep holes. The function `dynamicPack(input, events)` applies a list of events. It gives the largest height, and a lower bound of that height for each packer.

## The greedy insertion

The function `insertionPack(input, previous)` keeps a layout tree from one change to the next (roadmap item k30). The idea is the greedy insertion treemap of Vernier 2018. Here, the boxes keep their sizes. No default uses it.

1. When a box goes, its neighbor in the tree takes the place of the two.
2. A box with a new size keeps its position in the tree. If the tree is then wider than the strip, the boxes with a new size come in again.
3. A new box goes next to the node that gives the least gain of height, and then the most free area.

The tree is plain data, so it can go into JSON. In 150 changes of made-up inputs, the boxes move less than half as far as in a fresh pack. The cost is the density: the height is about 1.42 times the area over the width, and the skyline has about 1.24 on the same inputs.

## The level packers

The functions `shelfSplitFit`, `shelfFloorCeiling` and `shelfKnapsack` pack a strip on levels (roadmap item k211). The strategies `shelf-split-fit`, `shelf-floor-ceiling` and `shelf-knapsack` wrap them. No default uses them. Each function accepts the same inputs as `sleatorStrip`, with one more limit. The count of the widest items in one row of the strip must be a safe whole number (below 2^53), or the function refuses the strip. The items come in the order of decreasing height, and a tie keeps the order of `byRank`.

- `shelfSplitFit` is the split-fit algorithm of Coffman 1980. The value `m` is the largest integer with `m` times the largest width at most the width of the strip.
  - An item is wide when `m + 1` copies of its width are more than the width of the strip. The wide items go on levels by first fit.
  - The levels with more than `(m + 1) / (m + 2)` of the width go first. The other wide levels go above them.
  - The narrow items fill a region at the right side of the other wide levels, by first fit. The narrow items that do not fit go on new levels above.
- `shelfFloorCeiling` is the floor-ceiling algorithm of Lodi 1999. Each level has a floor, filled from the left, and a ceiling, filled from the right under the top of the level.
  - An item goes under a ceiling first, at the least `x`. A ceiling opens only for an item that does not fit on the floor of its level.
  - Else the item goes on the floor with the least free width after it. Else it opens a new level. A tie goes to the lowest level.
  - An item under a ceiling does not overlap an item on the floor.
- `shelfKnapsack` is the knapsack algorithm of Lodi 1999. The tallest item left opens a level, and a 0-1 knapsack on the area fills the rest of its width.
  - The program keeps each state that no other state beats on both the width and the area.
  - Above 1,024 states (`SHELF_KNAPSACK_STATES`), it keeps the last state of each of 1,024 buckets of the width. Thus the cost is `O(n^2 S)` for at most `S` states.

The test `src/shelf-levels.test.ts` has hand cases for each function and three oracles. On equal heights, `shelfFloorCeiling` gives the height of the best fit by decreasing height. The first level of `shelfKnapsack` holds the area of the best subset that a search of all subsets finds. The wide levels of `shelfSplitFit` are the levels of a first-fit oracle. Each output also has the height bounds of the area and of the tallest item.

## The corner places

The functions `cornerPoints`, `extremePoints` and `skylineScore` choose a place at a corner of the placed items (roadmap item k211). The strategies `corner-points`, `extreme-points` and `skyline-score` wrap them. No default uses them. Each function accepts the same inputs as `sleatorStrip`.

- `cornerPoints` uses the corner points of Martello 2000, in two dimensions.
  - The placed items have a staircase around them. Each inner corner of the staircase is a corner point.
  - The items go in the order of decreasing height. Each item goes to the lowest corner point where it fits.
  - The space behind the staircase stays empty.
- `extremePoints` uses the extreme points of Crainic 2008, in two dimensions.
  - A placed item gives two points. Its top right corner moves up to the nearest item, and its bottom left corner moves left to the nearest item.
  - The items go in the order of decreasing height. Each item goes to the lowest point where it fits, and a tie goes to the left.
  - A point can be behind the staircase, so an item can fill a hole that is open at one side.
- `skylineScore` uses a fit score from 0 to 4, after Wei 2011.
  - The lowest segment of the skyline takes the item with the best score. A tie goes to the largest area.
  - An item as wide as the segment scores 2, and 1 more for each neighbor that ends at the height of the item.
  - A narrower item scores 1 when one neighbor ends at its height, and it goes next to that neighbor.
  - The score follows the text of the catalog. The score table of the paper is not read, so the output can differ from the output of the paper.

The other rules of the survey are values of options that existed before:

| Rule of the survey | Point in `packSpace` |
| --- | --- |
| Skyline minimum waste | `skyline` with `rule: "mw"` |
| Best fit on the lowest gap | `best-fit` |
| Touching perimeter | `maxrects` with `rule: "cp"` and the order `area-desc` |
| Bottom-left fill | `maxrects` with `rule: "bl"` |
| Rectangle merge | `guillotine` with `merge: true` |

The test `src/corner-places.test.ts` has hand cases for each function. It compares each height with the exact height of small inputs, and it examines the hard rules on 60 made-up inputs.

## The five blocks

The function `packFiveBlock` packs boxes of one size, as on a pallet. It uses the five blocks of Birgin 2010. The strategy `five-block` wraps it, and no default uses it.

1. Two cuts of the width and two cuts of the height make a block in the middle and four blocks around it. One cut makes two blocks.
2. The cuts come from the raster points: the sums of whole counts of the two sides, seen from the two ends of the container.
3. Each block splits again. The last blocks have the better of two grids: straight boxes, or boxes with a turn.
4. The search adds one level of splits at a time. It ends at the bound of the area, at a level with no gain, or at `nodeLimit`.

- The container has a fixed size or a fixed width. In a fixed size, the items with no place go to `overflow`. In a strip, a binary search finds a low height.
- The boxes turn only when each item is `turnable`. Without turns, a grid is the best layout, and the function gives that grid.
- The function refuses two sizes of items, a gap, a margin, a lock, a shape and an obstacle. `fiveBlockRefusal` tells the reason.
- The result has the count of the boxes that the container holds, the bound of the area and the count of the splits. The trace stage `five-block` has the same three measures.
- The L shapes of Birgin 2010 are not in this function. For the pallet of 43 by 26 and boxes of 7 by 3, it finds 52 boxes, and the bound of the area is 53.

The test `src/five-block.test.ts` compares the counts with the bound of the area on pallets of the literature. It compares the heights of 30 small strips with `exactStrip`. On 300 made-up pallets, no count is below the better grid.

## The reduction of the width

The function `packWidthReduction` packs a container with a free width and a free height. It takes the idea of the paper He 2015: a series of fixed containers, where each container comes from the last result. The strategy `width-reduction` wraps it, and no default uses it.

1. The first strip is wide. Its width is 1.6 times the side of a full container with the target aspect.
2. Each step calculates the height at which a layout of this width is better than the best layout.
3. A seeded swap search looks for an order that places each item under that height. The best order so far is one of its starts.
4. A better layout keeps the width and gives a lower height. A search with no better layout makes the strip narrower.

- A width with too little area under its height gets no search. This removes most of the narrow widths when the objective is good.
- The decoder is the skyline decoder of `packBinaryHeight`, not the rule "least injury first" of the paper. This function is thus not a copy of the method, and this repository has no comparison with its published values.
- The objective is the area times `1 + aspectWeight * aspectError`, as in `packFree`. The trace stage `width-reduction` has the count of the steps, the count of the decoded orders and the gain on the first layout.
- The strategy refuses more than 256 items. With 256 items it took approximately 5 seconds on one computer, and with 60 items 0.2 to 0.4 seconds.

The table has the mean objective divided by the area of the items, on 12 made-up inputs for each row with no turns. The two other columns are the width search of `packFree`. Lower is better.

| Items | `aspectWeight` | `width-reduction` | `skyline` | `maxrects` with the rule `bl` |
| --- | --- | --- | --- | --- |
| 8 | 0 | 1.081 | 1.157 | 1.131 |
| 20 | 0 | 1.069 | 1.093 | 1.090 |
| 60 | 0 | 1.071 | 1.073 | 1.057 |
| 20 | 1 | 1.151 | 1.231 | 1.194 |
| 60 | 1 | 1.120 | 1.143 | 1.095 |

The search helps for few items. With 60 items, `maxrects` is better and faster. With turns and a weight above 0, `maxrects` is equal or better from 20 items on.

## The global placement

The function `packGlobalPlace` packs a strip with many linked boxes, as a program that places the cells of a chip. It takes the energy method of Lu 2015. The strategy `global-place` wraps it, and no default uses it.

1. Each box starts close to the middle of a region of the strip width. The boxes fill 90 % of the region.
2. The spread moves all boxes in each round. The links pull boxes together. Each box is also a charge, and the field of the charges pushes boxes out of the full bins.
3. The weight of the field grows in each round. The spread stops when 10 % of the box area or less is above a full bin, or after `rounds` rounds. Boxes can overlap at this time.
4. The legalization removes the overlaps. It takes the boxes in the order of the top of their targets, and it compares the next `window` boxes at each end of each piece of a skyline.
5. A place costs its distance to the target on x and `depth` times its height. A higher `depth` gives a lower strip and longer wires.

- The field comes from cosine series on a grid of 8 to 64 bins on each side. The angles come from square roots and products, so each JavaScript engine gives the same bytes.
- The boxes do not turn. The function refuses a gap, a margin, a lock, a shape, an inset and an obstacle, and `globalPlaceRefusal` tells the reason.
- The trace stage `global-place` has the rounds, the overflow, the wire length of the targets, the wire length of the layout and the mean distance between a box and its target.
- Use it only for an input with links. Without links, `maxrects` gives a lower strip in less time.

With 10,000 linked boxes, a link is 13 times shorter than with `maxrects` and the rule `wire`, and the strip is 11 to 12 % higher. `docs/BENCH.md`, "The global placement", has the table.

## The evolved scores

The option `score` of `packMaxRects` replaces the rule at each place. Two searches found a score for strips. Each one is plain code, and no search and no model starts at run time.

- `evolvedTreeScore` comes from genetic programming. It is `min(bw, 6 * lw)`: the free width next to the box, up to one sixth of the width of the box. All places above that width have the same score, and the tie goes to the lowest bottom edge.
- `evolvedProgramScore` comes from programs that a language model wrote. A place that keeps the height of the layout comes first, and there the smallest free width wins. The other places go by their top edge plus a cost for a lost gap next to the box.

The function `packMaxRectsEvolved` packs a strip with one of them, and the option `score` is `program` or `tree`. The strategy `maxrects-evolved` wraps it, and no default uses it.

The gain is small. On 1,000 made-up strips that no search read, the mean height is 0.29 % lower with `program` and 0.21 % lower with `tree` than with `bl`, the best fixed rule. `docs/BENCH.md`, "The evolved place score" and "The score that a language model writes", have the method and the numbers.

## Side anchors

An anchor fixes an item to one side of the container, at a fraction of the side or at an offset from its start. It is the field `anchor` of an item:

```ts
const items: AnchoredItem[] = [{ id: "legend", w: 20, h: 10, anchor: { side: "bottom", at: 1 } }];
const { output, good } = packSideAnchors({ container: { w: 100, fixed: "width" }, items });
```

A list of anchors in the second argument takes the place of the fields. The strategy `side-anchors` reads the fields too.

On a free height, the place of a bottom anchor needs the final height, and the final height needs the place of the anchor. Thus the function searches on the free length:

- Each try locks each anchored item at the place that the size gives, then packs the other items at a fixed size.
- A try is good when each item has a place and the 4 hard rules have no break.
- The search grows the length to the first good try, then halves the range. It keeps the shortest good try.

A pack is not monotone in the length. Thus the result is a good layout, not a proved least length.

The hard rule is `anchor-kept`. `checkHard` gives its count for an input with an anchor, and `checkSideAnchors` gives it for a list of anchors. The rule reads the final size of the output, so a larger layout has the same rule. An item with no placement breaks it.

No other strategy reads the anchors. For such a strategy, `anchor-kept` counts each anchored item that is not at its place. The field and the rule come from `@mark1russell7/layout-contract` 0.13, and its `anchorPoint` gives the place.

The function has no use in a default. It refuses a shaped container, a container with no fixed side, and an anchor on a locked item, a shaped item or an item with a margin.

Two anchors can have one place at each length. Then no length is good, and the result has `good: false`. Two anchors on one side can also force a tall layout. The input sets that height, not the search.

## A collision engine

`CollisionEngine` holds placed shapes. It tells which of them a shape overlaps at a place, and how far a shape can move before it touches one. The source of the idea is Gardeyn 2026.

```ts
const engine = new CollisionEngine();
const shape = collisionShape({ kind: "polygon", points });
engine.add("a", shape, 0, 0);
engine.collides(shape, 3, 4);
engine.slide(shape, 20, 4, -1, 0, 20);
```

| Layer | Rule | Decides |
|---|---|---|
| Tree of cells | The side of a cell doubles from level to level. A shape is in one cell of the level of its size. | the shapes that are near |
| Polygon with 8 sides at most | It is around the shape. Two shapes with separate polygons do not overlap. | most of the near pairs that are apart |
| Circles inside the shape | A shape has 4 circles at most. Two shapes with crossing circles overlap. | the pairs that are deep in each other |
| Convex parts | `convexParts` cuts a shape at its corner lines and joins the trapezoids. A side of one of two parts separates them, or they overlap. | each other pair |

- Two shapes overlap when they are deeper in each other than the tolerance, `1e-6` by default. Shapes that touch do not overlap.
- The two simple layers do not change an answer. The test `src/collision.test.ts` compares the engine with an audit that uses no convex part.
- A circle is exact. An ellipse is a polygon with 32 sides around it, so other shapes stay 0.5 % farther away at most.
- `slide` calculates the length from the outlines. It does no search and has no step size.
- `counts` holds the work: the questions, the near pairs, and the pairs that each layer decided. `collisionMeasures` gives them as trace measures.

The option `settle` of `packRasterNofit` and `packNearRects` uses the engine. A pack on a grid leaves up to one cell between two shapes. With `settle: true`, each shape moves up and left to the real touch after the search. A free height does not grow.

| Pack | Shapes | Density | Density with `settle` |
|---|---|---|---|
| `raster-nofit` | 24 | 71.5 % | 72.7 % |
| `raster-nofit` | 60 | 73.1 % | 74.4 % |
| `near-rects` | 24 | 66.2 % | 66.9 % |
| `near-rects` | 60 | 70.2 % | 71.7 % |

Each row is the mean of the seeds 0 to 5 of `rasterFamily` in `bench/raster-nofit.ts`, with the default options. The default of `settle` is `false`, so no other output changes.

## No-fit polygons

`noFit(fixed, moving)` gives the places where a moving shape overlaps a fixed shape. A place is the place of the moving shape less the place of the fixed shape. The rule comes from Agarwal 2002.

```ts
const nofit = noFit(fixed, moving);
insideNoFit(nofit, 3, 4);
```

1. `convexParts` cuts each shape into convex parts.
2. Each part of the fixed shape and each part of the moving shape, turned by 180 degrees, give one convex sum. The merge of the sides by direction makes the sum.
3. The union of the sums is the no-fit polygon. Each side keeps the pieces that are outside all other sums, and the pieces join into rings.

| Field | Value |
|---|---|
| `parts` | The convex sums. `insideNoFit` reads them, so its answer does not depend on the union. |
| `outlines` | The union as polygons with holes. The moving shape is free at each place in a hole. |
| `slits` | The segments of an exact fit, for example a box in a slot of its own width. |
| `points` | The single places of an exact fit, for example a box that fills a hole. |

- An exact fit has no area, so a union alone loses it. The fields `slits` and `points` keep it.
- The tests compare the outlines and `insideNoFit` with the overlap test of the collision engine. They read 90000 places on stars, on stars with whole corners and on blocks.
- A circle and an ellipse are polygons with 32 sides around the curve. Thus a place outside the no-fit polygon is free for the true curve too.
- `noFitDepth` gives the depth of a place in the sums. With one sum it is the penetration depth.
- The cost is about the square of the count of the sums. Make the result one time for each pair of outlines.
- `packPolygonBlf`, `packPolygonGls` and the exact search of the next section use it.

## The exact nest

The function `exactNest` gives the least height of a strip for few polygons, on a grid of dots (roadmap item k104, idea S15 of the survey). The bench uses this height as a baseline for the shape packs. The function is not a strategy, and no default uses it.

```ts
const result = exactNest({ container: { fixed: "width", w: 10 }, items }, { dot: 0.5 });
if (result.status === "optimal") result.height; // no layout of these items on the dots is lower
```

The model is the dotted-board model of Toledo 2013. The origin of each item goes to a dot, a whole multiple of `dot` on each axis. There is one binary for each kind of item, turn and dot. Two dots conflict when the second one is inside the no-fit polygon of the two shapes.

1. The first layout comes from `packRasterNofit` on the same dots. The first bound is the larger of two values: the area over the width, and the tallest item.
2. A height of a layout is the bottom of an item on a row of dots. Thus the search has a finite list of heights. Each pass looks for a layout up to a target of the list, and the targets halve the range.
3. A node takes the kind with the fewest free dots, and it tries each of these dots. It then closes the dots of the other kinds that conflict.
4. A kind with fewer free dots than items ends the branch. Equal items are one kind, and a dot that failed stays closed for them.

| `status` | `proof` | The claim |
|---|---|---|
| `optimal` | `bound` | The height meets the first bound. |
| `optimal` | `exhausted` | The search looked at each lower height on the dots and found no layout. |
| `limit` | `null` | The node limit stopped the search. The optimum on the dots is in the range from `lowerBound` to `height`. |

- **The claim is for the dots only.** A layout off the dots can be lower. Half the distance keeps each dot, so its optimum is not higher.
- The default `dot` is the width of the strip over 16. A strip has at most `EXACT_NEST_MAX_COLUMNS` columns of dots.
- The default node limit is `EXACT_NEST_NODE_LIMIT`. The search has no clock, so `nodes` is the same on each machine.
- A turnable item also turns by 90 degrees. Other angles are not in the model.
- `exactNestRefusal` gives the reason for each input that the function refuses: a curve, an inset, an obstacle, a gap, a margin, a lock or more than `EXACT_NEST_MAX_ITEMS` items.
- The trace stage `exact-nest` has the measures `nest.dot`, `nest.nodes`, `nest.optimal` and `nest.lowerBound`.
- A test compares 60 made-up inputs with a search that tries each dot, with the overlap test of the collision engine and no bound.

Rodrigues 2017 makes the integer model tighter with cliques for a general solver. This search has no solver, and it uses no cliques.

## Groups as near rectangles

`packNearRects` is the first slice of roadmap item `k97` (idea S8 of the survey). Yang 2023 learns groups of pieces that are almost rectangles. This slice has no model. A greedy search on a raster joins the groups.

- Each shape gets its cover on one grid, with the rule of `rasterCover`. A turnable item chooses one turn before the joins.
- Each round finds, for each pair of groups, the offset with disjoint covers and the smallest box. A pair joins if it saves box cells.
- The largest saving joins first, and a group joins once in a round. The default is 2 rounds, so a group has at most 4 shapes.
- The member of `bbox` packs one box for each group: `maxrects` with the rule `bl`.

The box of a group is the true extent of its shapes, not its cells. Thus the grid costs nothing for a shape that joins no group, and an input with no join gives the layout of `bbox`. A test pins this.

The cost of a round is about `n ** 2` pair searches. Two groups with the same cells get one search. Thus an input with many equal shapes is fast.

The option `keep` picks the layout that the function gives:

- `last` packs the groups after the last round. It is the default.
- `best` packs the groups after each round, and the plain boxes too, with the rules `bl`, `bssf`, `baf` and `cp`. The fewest overflow shapes win, then the lowest bottom.
- Thus `best` is not longer than `last` or than `bbox`. A join can make a layout longer, because a large box is harder to place.
- The trace of `best` has the measures `near.packs`, `near.round` and `near.rule`: the count of the packs, and the round and the rule of the result.

The function has no use in a default. It refuses a locked item, a margin, a gap, an inset and a container shape with a `RangeError`.

## Phi-functions

Roadmap item `k99` (idea S10 of the survey, catalog row `nest-phi`) adds `phiFunction` and `packPhi`. The strategy is `phi-nlp`. No default uses them.

A phi-function of two shapes reads the move of the second shape. It is above 0 when the shapes are apart, 0 when they touch, and below 0 when they overlap (Chernov 2010, Stoyan 2015). Each function here is normalized: a value of `g` or more also proves a distance of `g` or more.

| Pair of pieces | Function |
| --- | --- |
| Disc and disc | The distance of the centers minus the two radii. |
| Ring and disc | The signed distance from the center to the ring, minus the radius. |
| Ring and ring | The largest separation over the normals of the two rings. |

- `phiPieces` cuts a shape into convex pieces. A circle stays a disc, and a rectangle or a convex polygon stays one ring.
- A concave polygon or a polygon with holes gives the parts of `convexParts`, the cut that the collision engine also uses.
- An ellipse becomes a polygon of 24 sides around it. The points are rational, so the code has no trigonometry.
- The phi-function of two shapes is the least value over their pairs of pieces. It also gives the gradient.

`packPhi` solves this program: lower the height, with each phi-function and each wall at 0 or more.

1. The first start is the layout of `bbox`. Thus the output is not higher than the output of `bbox`.
2. One start in 4 begins from random places. Each other start swaps two items of the best layout, or moves one.
3. A solve lowers the height plus the squares of the overlaps, with the height as a variable. The weight of the height falls from 0.1 to 0.0001.
4. A repair adds up to 1.6 % of the height until each phi-function is 0 or more. A start with no such layout gives nothing.
5. The shortest layout wins. The count `starts` is the only limit, so the output does not depend on the clock.

- `src/lbfgs.ts` has the local solver, L-BFGS with a line search. The strategy `circle-quasi-physical` now uses the same code, and its outputs stay the same.
- A turnable item takes 0 or 90 degrees. The papers turn a piece to each angle, and this slice does not.
- In a container of fixed size, the solve drops the item with the most overlap until the rest fits.
- `packPhi` refuses `pairGaps`, margins, obstacles and locked items. It reads the gap and the inset.
- The trace stage `phi-nlp` has the measures `phi.starts`, `phi.solved`, `phi.kept`, `phi.evals` and `pack.overflow`.

`docs/BENCH.md`, "Phi-functions", has the measures.

## Bottom-left fill for polygons

Roadmap item `k95` (idea S6 of the survey, catalog row `nest-blf`) adds `packPolygonBlf` in `src/polygon-blf.ts`. It puts each shape at its lowest, then leftmost place with no overlap, and it searches the order (Burke 2006). The strategy is `polygon-blf`. No default uses it.

- "Lowest" is the smallest `y`, because the strip grows down the page.
- The places are exact. `noFit` gives the no-fit polygon of each pair of outlines one time, and `NofitTable` in `src/nofit-table.ts` keeps it.
- The free places have a border of no-fit sides and walls. Thus the first free place is one of these points:
  1. the corner of the walls
  2. a corner of a no-fit polygon
  3. a point where a side meets a wall
  4. a point where two sides cross
  5. an end of a slit or a single place of an exact fit
- `lowestPlace` tests these points and keeps the first free one. A test compares it with a fine grid of places.
- Burke 2006 finds a place in a different way: it moves a shape up past each overlap, line by line. The summary of the catalog gave the rule, and the full paper was not read.
- The search decodes `trials` orders. It starts from 4 sorted orders: by area, by height, by width and the input order. Then it swaps two shapes of the best order, or it puts one shape at a new position.
- Two orders with the same start share the places of that start. An order stops when it is longer than the best one.
- A curve is the polygon with 32 sides around it. A turnable item tries the two orientations.
- The function reads the inset, an obstacle and a locked item. It refuses a gap, `pairGaps`, a margin and a container that is not a rectangle.
- The trace stage `polygon-blf` has the measures `blf.trials`, `blf.kept`, `blf.cut`, `blf.tested`, `blf.nofits` and `pack.overflow`.

`docs/BENCH.md`, "Packers on no-fit polygons", has the measures.

## Overlap minimization for polygons

Roadmap item `k96` (idea S7 of the survey, catalog rows `nest-sparrow` and `nest-gls-depth`) adds `packPolygonGls` in `src/polygon-gls.ts`. It shrinks the strip, then it removes the overlaps one shape at a time with guided weights. The strategy is `polygon-gls`. No default uses it.

1. The first layout is the best one of `packPolygonBlf`.
2. The strip loses 4 % of its length. The shapes outside of it move in, so some shapes overlap.
3. Each pass visits the shapes with an overlap in a random order. A shape goes to the place with the lowest sum of its weighted depths. The place comes from 36 random samples, and the best 3 of them go down to a local best place.
4. After each pass the weight of a pair with an overlap grows by 1.2 to 2 times, the deepest pair most. Each other weight goes back to 1 by 5 %.
5. With no overlap left, `settleShapes` moves the shapes up and left. Then step 2 starts again.
6. After 25 passes with no lower sum of the depths, the try fails. The share of the shrink halves, down to 0.5 %, and the next try first swaps two random shapes of the best layout.

- The depth of a pair is `noFitDepth`. A depth of `EPS` or less is a touch.
- The limit is the count of the passes. The function reads no clock, and the result is not longer than the first layout.
- In a container of fixed size, the search puts in the shapes that the first layout left out, the smallest one first. A shape stays only when no overlap is left.
- The function reads the inset, an obstacle and a locked item. It refuses a gap, `pairGaps`, a margin and a container that is not a rectangle.
- The summaries of the catalog gave the rules, and the full papers were not read. `nest-sparrow` measures an overlap by a proxy of its area, and it keeps a pool of failed layouts. This function has the depth and no pool.
- The trace stage `polygon-gls` has the measures `gls.passes`, `gls.moves`, `gls.tries`, `gls.kept`, `gls.firstLength`, `gls.nofits` and `pack.overflow`.

`docs/BENCH.md`, "Packers on no-fit polygons", has the measures.

## The learned order

Roadmap item `k89` (idea R20 of the survey, catalog row `learn-order-pointer`) adds `packLearnedOrder`. The strategy is `learned-order`. No default uses it.

A pointer network gives the order of the items, and `maxrects` with the rule `bl` places them in that order (Vinyals 2015, Bello 2016, Hu 2017).

1. Each item gives 6 numbers. They are its sides over the strip width, its sides and its area over the largest one, and its short side over its long side.
2. The encoder has two layers. The second layer also reads the mean of all items.
3. At each step, a query reads the last item, the mean of the items that wait, and the width that is free in the row.
4. The score of each item that waits comes from the query and from the item. The first order takes the item with the largest score.
5. Each next order draws the items by their scores. The lowest layout of the 16 orders wins.

- `src/pointer-weights.ts` has the weights of width 16: 1,222 numbers, with one character for each. The file names the training.
- The code uses the four operations and comparisons only. A draw gets its chances from repeated products, not from `Math.exp`. Thus the output has the same bytes on each computer.
- `samples` is the count of the orders, and `seed` is the seed of the draws. No clock changes the output.
- The network costs `O(n^2)` multiplications for each order. The trace stage `learned-order` has the counts `order.parameters`, `order.operations`, `order.packs`, `order.kept` and `pack.overflow`.
- The training had strips of 200 items or fewer and no turns. The strategy refuses more than 256 items.
- Use it for strips of 60 items or fewer. On larger strips, `restarts` and the best of the sort orders are lower.
- In a container of fixed size, the network is a weak choice. It takes a high item first, and that item can leave no space for the others.

`docs/BENCH.md`, "The learned order", has the training and the measures.

## Masonry and columns

A card wall has columns of one width, and each box goes to one column (roadmap item k28). The functions of `src/masonry.ts` are standalone. The strategy `masonry` wraps them. `pack()`, the registry and the defaults do not use them.

| Function | Catalog row | Rule | The tallest column | Reading order |
|---|---|---|---|---|
| `masonryShortest` | `masonry-shortest` | Each box, in the input order, goes to the shortest column. | At most `2 - 1/c` of the optimum (Graham 1966) | Keeps the order from the top |
| `masonryLpt` | `masonry-lpt` | The boxes go by height, decreasing, to the shortest column. | At most `4/3 - 1/(3c)` of the optimum (Graham 1969) | Loses the input order |
| `columnsLinearPartition` | `columns-linear-partition` | Cuts of the input order make the columns. | The least of all cuts (Skiena 2008) | Keeps the order in each column |

Each function takes a `PackInput` and `{ columns, columnWidth? }`, and gives a `PackOutput`.

- The default column width is the widest box with its margins. A wider box is a `RangeError`.
- The container must have `fixed: "none"`, because the columns set the size. An obstacle, a locked item and `pairGaps` are a `RangeError`.
- The three functions of the table take a container with a shape (roadmap item k169). Its sides are free, so only its holes count. Each other layout of the file refuses it.
- In a shape, a box goes to the first free top of its column. `masonryShortest` and `masonryLpt` take the column with the lowest such top.
- **The two bounds of Graham do not hold in a shape.** A hole can close a column at the height of the best layout, so one box more goes under the hole. A test gives 105 for a best layout of 5.
- `columnsLinearPartition` keeps its rule in a shape: no other cut has a shorter tallest column. It reads the bottom of each column, because a column with a hole has no sum.
- The input order is the `rank` of an item and then its position in the list. A box does not turn.
- The heights of a column add the top margin, the bottom margin and the gap of each box.
- Many cuts can have the same tallest column. `columnsLinearPartition` takes the cut with the least sum of squared heights, so a column does not stay empty next to a tall card.
- `masonryShortest` uses a scan, not a heap, so its cost is `O(n c)`. The heap of the catalog needs a dependency, and a wall has few columns.

Two functions measure a layout:

- `columnBalance` gives the height of each column and `balance`, the catalog measure `pack.columnBalance`: the tallest height minus the shortest height, divided by the tallest height. It reads a column at the left edge of a box, so give it the options of the layout.
- `columnReading` compares the input order with the visual order, which sorts by the top and then by the left. It gives the inversions of Kendall, the footrule of Spearman, each as a share of its largest value, and the largest move of one box.

The function `measure` has a family `pack.balance.*` of other values, so a value with the name `pack.columnBalance` needs a decision. Thus `balance` is not in `measure` yet.

These values are for the inputs of the last test of `src/masonry.test.ts`: 200 made-up inputs of 60 boxes in 4 columns, with whole heights from 1 to 100.

| Function | Mean `footruleShare` | Mean `inversionShare` | Mean `balance` | Mean `pack.order.inversions` |
|---|---|---|---|---|
| `masonryShortest` | 0 | 0 | 0.070 | 0.046 |
| `masonryLpt` | 0.668 | 0.498 | 0.004 | 0.498 |
| `columnsLinearPartition` | 0.576 | 0.375 | 0.066 | 0.328 |

A random order has the footrule share `2/3`, so `masonryLpt` reads as a random order on this family. `masonryShortest` gives 0 when the top margins are equal, because the top of the shortest column does not go down. The tops thus follow the input order. The other reading of a wall, down each column, is the order that `columnsLinearPartition` keeps.

## Rows that grow

The function `flexWrapGrow` packs a strip into rows in the reading order, and the boxes take the free width of their row (roadmap item k28). It is `flex-wrap: wrap` of CSS with a `flex-grow`. No default uses it.

1. A row takes the next box of `byRank` while the box fits the width with its gap and its margins.
2. The free width goes to each box with a `resize` that lets it be wider. With `share: "equal"`, each such box gets one share. With `share: "width"`, each box gets a share in the ratio of its width.
3. A box stops at its `maxW`, and the other boxes of the row share its unused part. This is the rule of the flexible lengths in CSS.
4. A box with the aspect `keep` gets a new height in the same ratio, and it stops at its `maxH` too.
5. With `growLast: false`, the last row keeps its widths.

A placement has `w` and `h` only when its box has a new size. `packHard` of the contract counts a size out of bounds as `size-kept`. `checkHard` of this package reads the size of the input, so use `packHard` for this function.

At the end, a row has no free width, or each box of the row is at its largest width. The breaks of the rows do not change when the boxes grow. The trace has the stage `flex-wrap-grow` with the count of the rows, the count of the boxes that grew, and the width that they took.

## The binary search on the height

The function `packBinaryHeight` (roadmap item k81) gives a low layout of a strip. It follows the idea of Zhang 2013: a binary search on the height, with a local search at each height. The strategy `binary-height` wraps it, and no default uses it.

- The range goes from the area bound to the height of the best of 3 first layouts.
- Each step takes the middle of the range as a limit. A seeded swap search looks for an order that places each item under the limit.
- A skyline decoder gives the layout of an order. Each box goes to the lowest place, against the left or the right end of a skyline piece.
- A layout lowers the top of the range. A failed search raises the bottom of the range, and this gives no proof.

The options are `trials` for each height, `seed` and `precision`. Each step makes the range of the height at most half as long, so the search ends for each `precision` above 0. The same input and options give the same bytes. The function reads no shape, obstacle, gap, margin or locked item. The result carries no proof: `exactStrip` gives proved heights for small inputs.

This function does not copy the method of Zhang 2013 step by step, and this repository has no comparison with its published values.

## The beam search

The function `beamStrip` packs a strip with a beam search (roadmap item k85, first slice). The strategy `beam` wraps it. No default uses it.

1. A state is a partial layout with a skyline. Each level adds one item to each state.
2. The valley of the skyline closest to the origin takes the next item. A valley that no item fits rises to its lower neighbor.
3. A state has `width` children: the largest items that fit the valley.
4. A greedy completion gives the height of each child. The level keeps the `width` lowest children.
5. The result is the lowest completion of the search.

The expansion and the ranking come from Wen 2025, with three changes:

- The state is a skyline, not a list of overlapping free spaces, because a strip has a free height. The rule closest to the origin applies only to the valleys of the skyline. On each other segment, a lift of the skyline can move it down, and items then overlap.
- The order of the children is the area of the item. This is the first term of the score of the paper.
- The paper does not give its greedy completion, so this one is my choice: the largest item that fits each valley.

This slice has no blocks of paired boxes, no turns and no time limit. Thus this function is not a copy of the method of the paper.

## The window order

The function `windowOrder` is the first slice of roadmap item k31, the idea `new-rank-window`. Each step takes the tallest of the next `window` items. A `window` of 1 keeps the input order, and a `window` of the item count gives the sort `height-desc`.

No item comes more than `window - 1` places before its input place. Give the result to a strategy with the option `sortOrder: "input"`. It is a function, so the space of the bench does not change.

## Less movement for some density

A change of one item can move half of the items of a fresh pack. This section gives the price of each method that keeps more items in place (roadmap item k12). The numbers come from the sections of `docs/BENCH.md`, on made-up strips with the member `maxrects-bl`.

| Method | Moved | Price | Use it when |
| --- | --- | --- | --- |
| A fresh pack | 0.757 | none | The movement has no value |
| `matchPlaces` | 0.591 on 12 sizes, 0.756 on free sizes | none | The height cannot rise, and many items have the same size |
| `keepPrefix` | 0.571 | 4 % of height | The changes are near the end of the list |
| `repackPinned` | 0.352 | none: the container has a fixed size, with 10 % of free space | The container has a fixed size |
| `pinUnchanged` and `compactUp` | 0.146 | 19 % of height after 10 changes | Some items can move |
| `pinUnchanged` | 0.010 | 22 % of height after 10 changes | No unchanged item can move |

The strategy `push` and the function `legalizeRows` were measured on other chains, with one edit for each step.

| Method | Moved | Moved by its fresh pack | Price |
| --- | --- | --- | --- |
| `push` with the output of the base | 0.013 | 0.366 (`maxrects-bl`) | 0.089 of fill: 0.765 against 0.854 |
| `legalizeRows` | 0.095 | 0.362 (`rows`) | 14 % of height |

- The measures are `pack.stability.moved`, `mean`, `q95` and `procrustes` of `measureChange`. The [stability measures](MEASURES.md#stability) give their rules.
- The price grows with each change, because the pinned items keep old holes. Pack from nothing when the price is too large.
- `keepOrthogonal` is not in the list. It loses to `pinUnchanged` with `compactUp` on the movement and on the height.
- No default uses one of these methods. A caller must have the layout of the base to use them.

## The pin of unchanged boxes

The function `pinUnchanged` is the first slice of roadmap item k29. It changes an input and does not pack. A strategy packs the result and goes around the locked boxes. No default uses it, and the space of the bench does not change.

- An item stays at its old place when its id, width and height are the same in the two inputs, and the base output places it.
- A turned box stays free, because a locked box does not turn. An item with a parent also stays free.
- A box stays free when a fixed side of the container cuts its old place, or an obstacle or a locked item overlaps that place.
- A strip with a fixed size can overflow, because the new boxes get only the free space. The function does not release a pin.

The hole of a removed box stays, so a chain of changes adds height. `docs/BENCH.md`, "The pin of unchanged boxes", gives that cost.

## The orthogonal order

The function `keepOrthogonal` keeps the relation "left of" and the relation "above" of each pair of staying boxes (roadmap item k29, second slice). The idea comes from Misue 1995. It changes an input and does not pack, as `pinUnchanged` does. No default uses it.

```ts
const { input, pinned } = keepOrthogonal(baseInput, baseOutput, changeInput);
const output = packWith("maxrects", input, { rule: "bl" });
```

1. Each staying box keeps its `x` until a box on its left pushes it. A pair with a common part of its old `y` spans keeps its order with no overlap.
2. Each staying box rises to the highest place that keeps the order. A pair with a common part of its new `x` spans keeps its order with no overlap.
3. Each other pair keeps a weak order: two boxes can share an edge value.
4. The function locks each box at its new place. The strategy then packs the new boxes around them.

The difference from `pinUnchanged` is the resized box. `pinUnchanged` leaves a resized box free, and the strategy can put it far from its old place. `keepOrthogonal` keeps it in the order, and the other boxes make room.

- A new box, a turned box and an item with a parent stay free.
- A locked item does not change, and the order does not apply to it.
- A box stays free when its new place is outside a fixed side, or overlaps an obstacle or a locked item. Thus the order applies only to the ids in `pinned`.
- The function refuses a container with a shape and pair gaps.
- The time is the square of the count of the boxes.

Use this function only when the order is a hard need. On the dense strips of `bench/orthogonal.ts`, `pinUnchanged` with `compactUp` moves fewer boxes and gives a lower height. `docs/BENCH.md`, "The orthogonal order", has the numbers.

## The local moves

The function `stableMoves(baseInput, baseOutput, changeInput, pack, options)` searches the orders of a changed input for the best mix of the area and the movement (roadmap item k29). The idea comes from the stable treemaps of Sondag 2018. The argument `pack` is a packer that keeps the order of the ranks. No default uses it.

1. The score is the area over the area of the fresh pack, plus `weight` times `pack.stability.mean`.
2. The search starts at the better one of two orders: the order of the changed input, and the reading order of the old layout.
3. Each step moves one box to another position of the order and packs. The search keeps the order when the score is not higher.

A layout with fewer boxes in the overflow wins before the score. Thus the result is not worse than the two starts. Each step costs one pack, and the default has 200 steps. The trace has the stage `stable-moves`.

## The frames of a change

The function `changeFrames(baseInput, baseOutput, changeInput, changeOutput, options)` gives the frames of a change, for a viewer that plays them (roadmap item k29). Heer 2007 shows that a person follows a change better in stages.

1. The boxes that are only in the old layout leave.
2. The boxes of the two layouts go on straight lines to their new places.
3. The boxes that are only in the new layout enter.

A stage with no work has no frames. The first frame is the old layout, and the last frame is the new layout. The frames are `layout-frame/1` of the contract, and `frameAt` of the contract gives each one. The function changes no layout and no measure.

## The mental map

The function `mentalMap(baseInput, baseOutput, changeInput, changeOutput)` tells how much of the picture of an old layout a new layout keeps (roadmap item k29). The three parts come from Misue 1995 and Eades 1991. Each value goes from 0 to 1, and 1 is best.

| Value | What it counts |
|---|---|
| `order` | The share of the pairs of boxes that keep their order on the two axes |
| `neighbors` | The mean share of the 4 nearest boxes of a box that stay its nearest boxes |
| `touching` | The share of the touching pairs of the old layout that still touch |

Only the boxes in the two layouts count. The function is a read, and it is not a measure id of `measureChange`. A measure id needs its noise and its smallest effect from a corpus first.

## The vertical compaction

The function `compactUp` is the first slice of roadmap item k30. It takes a layout and moves each free box up until the box touches a box, a wall or the top of the container. No default uses it.

- The order is the top of each box, then its left edge, then the order of the input. The steps come from the classic compactor of react-grid-layout.
- A locked item and an obstacle stay at their places. A box keeps its `x`, and it does not jump past another box.
- In a container with a shape, a box stops at the outline and at each hole. The free space of `freeSpace` gives the ends.
- An obstacle that is not a rectangle stops a box at its outline, not at its bounding box.
- The function refuses pair gaps and an item with a parent.

After `pinUnchanged`, give `compactUp` the input without the locks. Then the pinned boxes can move up too.

The function `compactLeft` is the first slice of roadmap item k213. It is the same sweep along `x`. Each free box moves left until it touches a box, a wall or the left side of the container. No default uses it.

- The order is the left edge of each box, then its top, then the order of the input.
- The sweep is the one-dimensional compaction of a constraint graph. A box stops at the right edge of each box before it that overlaps it across `y`.
- On made-up packs, `compactLeft` gives the same places as `compactUp` of the transposed layout. A second pass moves no box.
- The optional stage `compact` of `packSpace` has the options `up`, `left`, `left-up`, `linked` and `exact`. It comes after the stage `refine`. The strategy `compact` gives the same pass around one strategy of the registry.

## The compaction by a constraint graph

The options `linked` and `exact` of the stage `compact` come from roadmap item k217. The code is `src/compact-graph.ts`. No default uses them.

- `linked` (`compactLinked`) moves the boxes left, then up. Each linked pair has a largest distance on each axis: its distance before the pass (Liao 1983). Thus a box stays near to a partner that cannot move. Without links, the places are those of `left-up`.
- `exact` (`compactExact`) compacts the two axes at once (Klau 1999). Each pair keeps its order on an axis. A branch and bound chooses the axis that keeps the pair apart, for the shortest free side.
- `exact` takes at most `EXACT_COMPACT_MAX_BOXES` (14) boxes and `EXACT_COMPACT_NODES` (20,000) nodes. On a larger layout, it gives the places of `left-up`.
- The trace stage `compact` has the measures `compact.links` and `compact.passes`, or `compact.nodes` and `compact.optimal`. The value 1 of `compact.optimal` tells that the search came to its end.
- The two options take only a container that is a rectangle. They refuse pair gaps and an item with a parent. The other options take each container shape.

## The stage refine

The function `refineWith` is a slice of roadmap item k213. It takes a finished layout and gives it one refinement pass. The layout can come from each packer. No default uses it.

| Refiner | The pass | The same pass as a composite |
| --- | --- | --- |
| `relax` | The slack of each fixed side spreads evenly. | `relax` |
| `relax-pull` | Each box moves toward the balance point of its links. | `relax` with `strength` 0 and `pull` 1 |
| `force` | Forces move the boxes to a target gap. | `force` |
| `overlap-min` | The strip gets shorter, with at most 1024 moves. | `overlap-min` |
| `spring`, `repulsion`, `stress`, `prism`, `vpsc`, `force-scan` | One physical mechanism, see the next section. | none |

- A composite takes only a member of the registry. The optional stage `refine` of `packSpace` gives the same passes to the standalone placements, for example `corner-points` and `beam`.
- For each other placement, use the composite. Thus one layout has one config, and the space does not count it two times. This rule does not apply to the physical passes, because no composite has them.
- A meta option replaces the other stages of its config. To refine the output of a composite, call `refineWith` on it.
- A pass takes the inputs of its composite: a rectangle container, and a free side for `overlap-min`. Each other input gives `UnsupportedCell` before the placement packs.
- A config without the stage keeps its `configId`.

## The physical passes

Roadmap item k217 adds one pass for each physical mechanism to `REFINERS`. The code is `src/mechanics.ts`, and the list is `MECHANICS`. No default uses them.

A hybrid of a packer and a physical pass has no name of its own. The stage `refine` of `packSpace` makes it from a placement and a pass, for each placement of rectangles.

| Pass | The mechanism | Source |
| --- | --- | --- |
| `spring` | A spring joins each two near boxes and each linked pair. Its rest length is the target gap. | Eades 1984, Li 2005 |
| `repulsion` | Each box pushes each other box, and each wall pushes each box. The push gets less with the distance. | Fruchterman 1991 |
| `stress` | The boxes keep their distances. A near pair wants the target gap, and a linked pair wants to be near. | Gansner 2004 |
| `prism` | The boxes grow by the target gap. Then rounds of PRISM remove the overlaps on the proximity graph. | Gansner 2010 |
| `vpsc` | Each box moves the least squared distance that gives each pair its gap. | Dwyer 2006 |
| `force-scan` | The boxes grow by the target gap. Then a scan along each axis moves the boxes behind each overlap. | Misue 1995 |

- The first step gives a target for each box. The targets can overlap.
- The second step is the full solver of VPSC (`src/vpsc.ts`). It moves the boxes to the places nearest to their targets, and it keeps the order of each pair. Thus each result has no overlap.
- `satisfy` of `relax` joins blocks and never splits them. The full solver also splits a block, so its places have the least sum of the squared movement.
- In a full row, `vpsc` divides the slack of the row between its gaps. Thus one full row does not take the gap from the other rows.
- The size of the layout does not change, and a locked item keeps its place.
- The trace stage has the id of the pass. Its measures are `move.mechanic`, `mechanic.gap`, `mechanic.overlaps`, `mechanic.steps`, `mechanic.shift`, `mechanic.fallback` and `mechanic.capped`.
- The limits are those of `force`. Above them, and for a start with an overlap, the pass gives the start back with `mechanic.fallback` 1.

The values of each pass are in `docs/BENCH.md`, "The physical passes".

## Repack and match

The function `matchPlaces` is a slice of roadmap item k31, the idea `new-move-matching`. It takes a fresh layout and gives each box of one size the place of that size that is nearest to its old place. No default uses it.

```ts
const fresh = packWith("maxrects", changeInput, { rule: "bl" });
const output = matchPlaces(baseOutput, changeInput, fresh);
```

- Two boxes change places only when they have the same size, margin, shape, ports, group, rank and turn.
- A locked item and an item with a parent keep their places.
- Thus the height, the width and the hard rules of the fresh layout do not change.
- The match is greedy, so it is not always the least total distance.
- The function refuses pair gaps, because a pair gap names two ids.

The function needs sizes that repeat, such as cards on a dashboard. With free sizes, each class has one box and nothing changes. `docs/BENCH.md`, "Repack and match", has the numbers.

## The pin and repack

The function `repackPinned` is a slice of roadmap item k31, the idea `new-pin-repack`. It packs a changed input with a packer that it gets, and moves as few boxes as it can. No default uses it.

```ts
const pack = (input: PackInput) => packWith("maxrects", input, { rule: "bl" });
const { output, input, method, pinned } = repackPinned(baseInput, baseOutput, changeInput, pack);
```

1. The function pins each unchanged box with `pinUnchanged`, and packs the free boxes into the holes.
2. If an item overflows, it pins only the boxes before the first change with `keepPrefix`, and packs again.
3. If an item still overflows, it packs the changed input fresh, with no pin.

The function keeps the first pack with no overflow, and `method` names it. Thus it places each item when a fresh pack places each item. A strip has no overflow, so step 1 is the result there. Check the hard rules of `output` against the `input` of the result, because it has the locks. `docs/BENCH.md`, "The pin and repack", has the numbers.

## The shelf with a look-ahead

The function `shelfLookahead` packs rows near the reading order (roadmap item k31). A row starts with the first box that has no place. It can leave at most `k - 1` boxes for a later row, when that gives a fuller row. The score of a row is its used share of the width plus its fill, less `cost` for each box that it leaves. With `k = 1`, the order stays. No default uses it.

## The breaks with a fill in the row

The function `rowsStack` gives the breaks of `raggedBreaks` to rows with columns (roadmap item k31). A box goes under the box before it when the two fit the height of the row. A box that then reads before the box on its left takes that box out of its column. Thus each box reads before the next box of the order, and `pack.order.breaks` is 0. No default uses it.

## The rows of a treemap

The function `treemapShelf` takes the groups of a squarified treemap, and packs the boxes of each group into shelves (roadmap item k31). The groups go together from the last one to the first one. Each group goes above the block or at its left side, so the aspect stays near the target. No default uses it.

## The max-rects with a cost of the order

The function `rankMaxRects` adds the share of the wrong pairs to the score of a place in max-rects (roadmap item k31). The weight 0 gives the same places as `maxrects` with the rule `bl`. No default uses it.

## Groups in groups

The function `packGroups` packs the boxes of each group first, and then each group as one box of its parent (roadmap item k31). The field `group` of an item names its group, and the option `groups` gives the parents. The result has the frame of each group, and a frame holds only its own boxes. The option `pack` gives the packer of each level. No default uses it.

## Obstacles that move at a cost

The function `packMovable` packs an input and moves its movable obstacles when a move pays for itself (roadmap item k38). The field `move.cost` of an obstacle is the cost of one unit of distance. No default uses it.

The score is a length, and less is better. It has three parts:

- the lowest edge of the items and the obstacles
- the area of the items with no place, over the width
- for each obstacle, its cost times the distance from its start.

Thus at a cost of 1, a move of 10 units must make the layout more than 10 units less high. The search takes the movable obstacles in turn, until no move of one of them makes the score less. It tries the places at the sides of the container and of the other obstacles, from the nearest one. The option `maxPacks` limits the packs, and the option `pack` gives the packer.

The strategy `push` also moves an obstacle, but it does not read the cost. The trace has the stage `obstacle-moves` with the count of the moved obstacles, the cost, the gain and the count of the packs.

## The items of each part

A split gives the parts of the free space around the obstacles. An `Assign` gives each item a part before the first pack (roadmap item k43). It reads the sides and the areas only. The option `fill` is the share of a part that the items can fill, and its default is `0.85`. No default uses it.

| `id` | Rule | What it keeps |
|---|---|---|
| `reading-greedy` | Each item in the reading order goes to the first part with room for it. | full first parts |
| `bin-assignment` | From the largest item, each item goes to the part with the least room left. | large holes for large items |
| `order-flow` | Each part gets one run of the reading order. A dynamic program finds the runs with the least area out of them, and then with the least area in a part with a free height. | the order between the parts |

The function `packAssigned` packs each part with a placement strategy. An item that did not fit goes to the next part, and then it tries each part again. A part takes it only when each item of the part keeps a place.

These are the means of 60 made-up inputs of 60 items with obstacles, with `maxrects` and the rule `bl` in each part. `packParts` gives each part all the items that are left.

| Way | Items with no place, fixed size | Inversions, fixed size | Height, free height | Inversions, free height |
|---|---|---|---|---|
| `packParts` | 1.87 | 0.49 | 532 | 0.49 |
| `reading-greedy` | 2.17 | 0.35 | 544 | 0.35 |
| `bin-assignment` | 2.33 | 0.49 | 569 | 0.49 |
| `order-flow` | 2.93 | 0.33 | 582 | 0.35 |

Thus an assignment by area costs density, because it does not see the shape of the free space. `reading-greedy` is the best trade of the three: it removes 28 % of the inversions for 2 % of height.

## The parts of a graph

A layout engine draws each connected part of a graph alone. `packComponents(graph, options)` (`src/components.ts`, k55) then puts the parts together. Each part moves as one rigid drawing. `componentsOf(count, links)` gives the parts. No default uses it.

- **`by: "polyomino"`** (the default, Freivalds 2002) covers the boxes and the links of each part with the cells of a grid. From the largest part, each one goes on the free cells nearest to the center. A small part can go in a bay of a large part. No link of one part crosses another part. The option `cells` is the target count of the cells of each part, and its default is 100.
- **`by: "boxes"`** puts the bounding box of each part, from the largest, at the corner that keeps the whole smallest for the aspect. The source of the catalog (Goehlsdorf 2007) has a rule that we did not read, so this rule is our own.

The table gives the longer side of the whole over the root of the area of the boxes: the mean of 20 seeds, with 1 to 12 boxes in a part.

| Drawings | Parts | `polyomino`, 25 cells | `polyomino`, 100 cells | `polyomino`, 400 cells | `boxes` |
|---|---|---|---|---|---|
| Chains in steps | 5 | 3.64 | 3.52 | 3.53 | 4.06 |
| Chains in steps | 20 | 3.54 | 3.31 | 3.21 | 4.25 |
| Chains in steps | 80 | 3.13 | 2.59 | 2.45 | 4.16 |
| Full rows | 5 | 2.35 | 2.29 | 2.30 | 2.08 |
| Full rows | 20 | 2.51 | 2.36 | 2.34 | 2.01 |
| Full rows | 80 | 2.21 | 2.12 | 2.08 | 1.91 |

Use `polyomino` when the drawings have bays, as trees and chains have. Use `boxes` when each drawing fills its bounding box.

## The labels of points

`src/labels.ts` (k56) puts a label at each point of a map or a chart. The corner of the label touches the point, so a label has four places. No default uses it.

- **`placeLabels(points, options)`** keeps the size of each label, and it gives few overlaps. `greedy` takes the place with the fewest overlaps for each point in turn. `annealing` (Christensen 1995) starts there and changes one label at a time. Its result has no more overlaps than `greedy`.
- **`fourPlaceLabels(points, { most })`** gives square labels of one side with no overlap (Formann 1991). The choice of the places is a 2-SAT problem. The side is at least half of the best side when no two points have the same `x` or the same `y`. With shared lines, the labels have no overlap, and the half is not proved. The tests compare the side with a full search on 150 small inputs.

The table gives the overlaps, the mean of 10 seeds. The points are in a square of 400, with labels of 8 by 10 to 39.

| Points | `greedy` | `annealing` |
|---|---|---|
| 50 | 0 | 0 |
| 100 | 0.8 | 0 |
| 200 | 17.8 | 3.3 |
| 400 | 145.9 | 72.8 |

## The spiral of a word cloud

`wordSpiral(input, options)` (`src/word-spiral.ts`, k56) puts each item, from the largest, at the first place with no overlap along a spiral from the center. The container is free on both sides, and its `aspect` gives the ellipse. We did not read the rule of the source (Viégas 2009), so the step of the spiral is our own: half of the shortest side. No default uses it.

The spiral is for the look and not for the density. On `word-cloud` inputs, the bounding box is 1.70 to 1.71 times the area of the items, and it is 1.15 to 1.20 times the area with `packDefault`. An ellipse fills 79 % of its bounding box, so a part of that space is the empty corners.

## The grid of an interface

`uiGrid(input)` (`src/ui-grid.ts`, k56) puts the elements of an interface on a grid of columns and rows. Each element has a list of sizes in cells. The goals are few edge lines (alignment), few empty cells and two halves of equal weight (balance). With `keepOrder`, the top left corners read in the order of the input. No default uses it.

- `uiGridProgram(input)` writes the integer program as data: the variables, the constraints and the objective. An external solver can read it.
- `uiGrid(input, { nodeLimit })` solves the same program with a search over the cells. The status `optimal` is a proof. The tests compare it with a full list of the layouts on 120 small inputs, and they check that the program accepts these layouts only.
- `uiGridGoals(input, places)` gives the goals of any layout.

A page of 12 by 6 cells with a bar, a menu, four cards and a list takes 45,176 nodes, and 1,111 nodes with `keepOrder`. The time grows fast with the count of the elements. Use a node limit above 8 elements. The source (Dayama 2020) has the idea of the program and the goals. The variables and the constraints here are our own.

## The kept prefix

The function `keepPrefix` locks each box before the first change of the item list (roadmap item k30). It changes an input and does not pack, as `pinUnchanged` does. No default uses it.

```ts
const { input, pinned } = keepPrefix(baseInput, baseOutput, changeInput);
const output = packWith("maxrects", input, { rule: "bl" });
```

- The first change is the first index where the two inputs have different ids, or where `pinUnchanged` leaves the box free.
- No box before that index moves. Each box after that index is free, also an unchanged box.
- A locked item before that index does not change.

The function gives a baseline for a change in an ordered list. The box count of the prefix depends on the place of the first change, and not on the count of the changes.

The result depends on the strategy. `skyline` starts at the bottom edge of each locked box, across its width. Thus a low box in the prefix pushes the suffix below it. Use `maxrects` with this function. `docs/BENCH.md`, "The kept prefix", has the numbers.

## The legalization of rows

`legalizeRows(baseInput, baseOutput, changeInput, options)` gives a layout of rows for a changed input, with the boxes near their places in the base layout. No entry uses it (roadmap item k82). The steps come from the abstract and the slides of Abacus (Spindler 2008), not from the full paper.

1. A row of the base layout is a band of boxes that overlap in `y`.
2. A box of a row, with the boxes that the gap fill of `rows` puts under it, is one rigid cell. When a box of the cell changes size, each box of the cell becomes one cell.
3. The cells come in order of target `x`. Each cell tries each row, and it takes the row with the least distance.
4. `placeRow` gives the cells of the row the least sum of squared moves. Clusters of cells merge from left to right, so the work is linear. With `placeRow: false`, a placed cell stays, as in Tetris (Hill 2002).
5. A cell that fits no row opens a new row at the bottom.
6. A row keeps its top when the row above it leaves the space. Otherwise the row moves down.

These parts are not in the paper:

- The rows of the paper have one height. Here a taller cell raises its row and moves each row under it. The trial cost of a row does not count that move.
- The cells of the gap fill are new. They keep the layout of `rows` on a chain.
- A row that keeps its top can leave a gap above it.

`legalizeRows` takes a strip of a fixed width, with no shape. With a gap or a margin, each box takes its margins and one gap in its size, and the strip is one gap wider. It refuses obstacles, pair gaps, locks, parents, turns and a base layout with overflow. `docs/BENCH.md`, "The row legalizer", has the measures.

### The nearest free place

`legalizeNear(input, previous, options)` takes each input with a rectangle container (roadmap item k82). It needs no rows. It is the greedy legalizer: each box goes to the free place nearest to its target. The strategy is `legalize`.

1. The target of a box is its place in `previous`. Without that place, the target is the `x` and the `y` of the item.
2. The obstacles and the locked items block their places. An obstacle counts as its bounding box.
3. The boxes with a target go first. The option `order` sorts them by `x` (Hill 2002), by `y`, by `area` or by `rank`.
4. Then each new box goes near the box before it in the rank order: at its right, or at the start of the next row.

`nearestPlace` finds the nearest free place exactly. The left edge of that place is the target, a wall or an edge of a blocked rectangle. The function reads these edges from near to far. For each edge it finds the nearest free top. It stops when the distance in `x` alone is too large.

- A box whose target is free does not move, so an unchanged input keeps each place to the last bit.
- It keeps the gap, the margins, the pair gaps, the inset and the turn of a turnable box.
- A free side always has room. In a container with two fixed sides, a box with no free place goes to the overflow. The legalizer does not close the gaps, so a full container can lose a box that a fresh packing places.
- The trace stage `legalize` has `legalize.moved`, `legalize.distance` and `legalize.new`. The first two do not count a new box.

## The standalone strategies

Roadmap item k141 gives each standalone layout function a strategy, so `packWith`, the bench and the sites reach it. The functions keep their API. The strategies are in `allStrategies`. No default uses them.

The registry does not hold these strategies. `strategy`, `packWith` and `allStrategies` read the registry and `src/strategy-list.ts`. Thus an import of `pack` or `maxrects` does not grow, and a composite finds only a member of the registry.

| Id | Function | Family | Kind | Container | Item shape |
| --- | --- | --- | --- | --- | --- |
| `sleator` | `sleatorStrip` | `sleator` | `single` | `freeHeight` | `rect` |
| `shelf-breaks` | `shelfBreaks` | `shelf` | `single` | `freeHeight` | `rect` |
| `shelf-online` | `shelfOnline` | `shelf` | `single` | `freeHeight` | `rect` |
| `shelf-split-fit` | `shelfSplitFit` | `shelf` | `single` | `freeHeight` | `rect` |
| `shelf-floor-ceiling` | `shelfFloorCeiling` | `shelf` | `single` | `freeHeight` | `rect` |
| `shelf-knapsack` | `shelfKnapsack` | `shelf` | `single` | `freeHeight` | `rect` |
| `corner-points` | `cornerPoints` | `corner` | `single` | `freeHeight` | `rect` |
| `extreme-points` | `extremePoints` | `corner` | `single` | `freeHeight` | `rect` |
| `skyline-score` | `skylineScore` | `skyline` | `single` | `freeHeight` | `rect` |
| `exact-strip` | `exactStrip` | `exact` | `single` | `freeHeight` | `rect` |
| `binary-height` | `packBinaryHeight` | `binary-height` | `single` | `freeHeight` | `rect` |
| `five-block` | `packFiveBlock` | `five-block` | `single` | `fixed`, `freeHeight` | `rect`, boxes of one size |
| `width-reduction` | `packWidthReduction` | `width-reduction` | `single` | `freeAspect`, `freeArea` | `rect` |
| `global-place` | `packGlobalPlace` | `global-place` | `single` | `freeHeight` | `rect` |
| `maxrects-evolved` | `packMaxRectsEvolved` | `maxrects` | `single` | `freeHeight` | `rect` |
| `beam` | `beamStrip` | `beam` | `single` | `freeHeight` | `rect` |
| `near-rects` | `packNearRects` | `near-rects` | `single` | `fixed`, `freeHeight` | `rect`, `polygon`, `circle`, `mixed` |
| `phi-nlp` | `packPhi` | `phi-nlp` | `single` | `fixed`, `freeHeight` | `rect`, `polygon`, `circle`, `mixed` |
| `raster-nofit` | `packRasterNofit` | `raster-nofit` | `single` | `fixed`, `freeHeight` | `rect`, `polygon`, `circle`, `mixed` |
| `learned-order` | `packLearnedOrder` | `learned-order` | `single` | `fixed`, `freeHeight` | `rect` |
| `masonry` | `masonryShortest`, `masonryLpt`, `columnsLinearPartition`, `masonryDifferencing`, `columnsCssBalance`, `cssGridLanes`, `cssGridSparse` | `masonry` | `single` | `freeAspect`, `freeArea` | `rect` |
| `treemap` | `treemapPack` | `treemap` | `single` | `freeAspect`, `freeArea` | `rect` |
| `flex-wrap` | `flexWrap` | `flex` | `single` | `freeHeight` | `rect` |
| `flex-grow` | `flexWrapGrow` | `flex` | `single` | `freeHeight` | `rect` |
| `justified-rows` | `justifiedRows` | `justified` | `single` | `freeHeight` | `rect` |
| `ragged-breaks` | `raggedBreaks` | `shelf` | `single` | `freeHeight` | `rect` |
| `rows-stack` | `rowsStack` | `shelf` | `single` | `freeHeight` | `rect` |
| `shelf-harmonic` | `shelfHarmonic` | `shelf` | `single` | `freeHeight` | `rect` |
| `shelf-lookahead` | `shelfLookahead` | `shelf` | `single` | `freeHeight` | `rect` |
| `rank-maxrects` | `rankMaxRects` | `maxrects` | `single` | `freeHeight` | `rect` |
| `reverse-fit` | `reverseFit` | `shelf` | `single` | `freeHeight` | `rect` |
| `steinberg` | `steinbergStrip` | `steinberg` | `single` | `freeHeight` | `rect` |
| `insertion` | `insertionPack` | `insertion` | `single` | `freeHeight` | `rect` |
| `grid-template` | `gridTemplateLayout` | `grid-template` | `single` | `freeHeight` | `rect` |
| `treemap-shelf` | `treemapShelf` | `treemap` | `single` | `freeAspect`, `freeArea` | `rect` |
| `treemap-voronoi` | `treemapVoronoiPack` | `treemap` | `single` | `freeAspect`, `freeArea` | `rect` |
| `word-spiral` | `wordSpiral` | `word-spiral` | `single` | `freeAspect`, `freeArea` | `rect` |
| `polygon-blf` | `packPolygonBlf` | `polygon-blf` | `single` | `fixed`, `freeHeight` | `rect`, `polygon`, `circle`, `mixed` |
| `polygon-gls` | `packPolygonGls` | `polygon-gls` | `single` | `fixed`, `freeHeight` | `rect`, `polygon`, `circle`, `mixed` |
| `front-chain` | `packFrontChain` | `circles` | `single` | `fixed`, `freeAspect`, `freeArea` | `circle` |
| `legalize` | `legalizeNear` | `legalize` | `single` | `fixed`, `freeHeight`, `freeWidth` | `rect` |
| `side-anchors` | `packSideAnchors` | `side-anchors` | `composite` | `fixed`, `freeHeight`, `freeWidth` | `rect` |

- The option `method` of `masonry` picks one of its seven functions. The option `method` of `treemap` picks one of its seven layouts. The methods `hilbert` and `moore` put the items in the input order along a curve (Tak 2013).
- Roadmap item k9 adds the strategies from `flex-wrap` to `word-spiral` and four methods of `masonry`. They wrap functions of the items k27 to k31, k52 and k56, and each one gives the layout of its function.
- The methods `differencing`, `css-balance`, `grid-lanes` and `grid-sparse` of `masonry` take only a rectangle container. The other three methods take a container with a shape too.
- `legalize` packs a change of a layout: `context.previous` gives the old places. Without it, the target of a box is its `x` and `y`. A box with no target goes at the right of the box before it.
- `front-chain` takes a container with the shape `circle`, free or of a fixed size, as `circle-quasi-physical` does. The function `packFrontChain` also takes a free container with no shape.
- `polygon-gls` has 100 passes, and the function `packPolygonGls` has 400. On 60 items the strategy takes near a third of the time of the function.
- `grid-template` has pages with the height of 0.75 times the width of the strip. A taller box makes each page as tall as the box.
- `cssGridDense`, `masonryMultiSpan`, `spatialShelf`, `dynamicPack` and `packGroups` need data that an input alone does not have, for example a width of the columns or an old layout. Thus they stay functions. `treemapJigsaw` gives regions of unit cells, so it is not a strategy.
- `beam` has no catalog row. The first slice is neither the filtered search of Chen 2025 nor the parallel search of Wen 2025.
- `exact-strip` has a limit of 100,000 nodes, and `binary-height` has 32 trials. The functions have higher defaults. These strategies take less time in a bench or on a page.
- `binary-height`, `width-reduction`, `near-rects`, `phi-nlp`, `polygon-blf`, `polygon-gls`, `raster-nofit`, `learned-order`, `treemap-voronoi` and `word-spiral` refuse more than 256 items, because the time of their search grows fast with the count.
- A refusal of a function becomes an `UnsupportedCell` with the dimension `containerSize` and the value `refused`. The taxonomy has no dimension for the reason. The message tells it.
- The option `first` of `side-anchors` anchors the first item. An entry of the bench uses it, because an entry cannot name the items of each input. With no anchor, the strategy gives the layout of its member.

These functions take an input, but they are not strategies:

| Function | Reason |
| --- | --- |
| `packConfig` | It packs a point of `packSpace`, so it reads each strategy. |
| `packDefault` | It packs with the default strategy of the registry. |
| `packFree` | It searches the width around the strategy of an option. |
| `packWith` | It reads the registry, so it starts each strategy by id. |
| `packWork` | It is a measure of an output, and it gives no layout. |
| `sweepSearch` | It is a size search that a strategy uses. |
| `viaAxes` | It turns the axes around a strategy. |

The test `src/all-strategies.test.ts` fails on a new layout function that is in neither of these lists.

### The points in `packSpace`

Roadmap item k142 gives each strategy of this section a point in `packSpace`. The space version stays 1, because each old named config keeps its `configId`. No default uses a new point.

| Option | Stage | Param | Values | Default |
| --- | --- | --- | --- | --- |
| `sleator` | `placement` | none | | |
| `shelf-breaks` | `placement` | none | | |
| `shelf-online` | `placement` | `r`, `fit` | 0.1 to 0.9, and `next` or `first` | 0.5 and `first` |
| `shelf-split-fit` | `placement` | none | | |
| `shelf-floor-ceiling` | `placement` | none | | |
| `shelf-knapsack` | `placement` | none | | |
| `corner-points` | `placement` | none | | |
| `extreme-points` | `placement` | none | | |
| `skyline-score` | `placement` | none | | |
| `five-block` | `placement` | `nodeLimit` | 2,000, 20,000, 200,000 | 200,000 |
| `width-reduction` | `placement` | `widths` | 24, 48, 96 | 96 |
| `width-reduction` | `placement` | `trials` | 1 to 256, log scale | 32 |
| `global-place` | `placement` | `rounds` | 125, 500 | 500 |
| `global-place` | `placement` | `window` | 8, 32 | 32 |
| `global-place` | `placement` | `depth` | 2, 8, 32 | 8 |
| `maxrects-evolved` | `placement` | `score` | `program`, `tree` | `program` |
| `beam` | `placement` | `width` | 1 to 64, log scale | 16 |
| `exact-strip` | `placement` | `nodeLimit` | 1,000, 10,000, 100,000 | 100,000 |
| `binary-height` | `placement` | `trials` | 1 to 1,024, log scale | 32 |
| `near-rects` | `placement` | `rounds` | 0 to 4 | 2 |
| `phi-nlp` | `placement` | `starts` | 1 to 256, log scale | 32 |
| `raster-nofit` | `placement` | `trials` | 1 to 256, log scale | 64 |
| `learned-order` | `placement` | `samples` | 1 to 256, log scale | 16 |
| `masonry` | `placement` | `method`, `columns` | 7 methods, 1 to 16 | `shortest`, 4 |
| `treemap` | `placement` | `method` | 7 methods | `squarified` |
| `flex-wrap` | `placement` | `justify`, `align` | 6 rules, 3 rules | `start`, `start` |
| `flex-grow` | `placement` | `share` | `equal`, `width` | `equal` |
| `justified-rows` | `placement` | `method` | 3 methods | `greedy` |
| `ragged-breaks` | `placement` | none | |  |
| `rows-stack` | `placement` | none | |  |
| `shelf-harmonic` | `placement` | `r`, `classes` | 0.1 to 0.9, and 2 to 16 | 0.5 and 6 |
| `shelf-lookahead` | `placement` | `k`, `cost` | 1 to 16, and 0 to 0.5 | 4 and 0.02 |
| `rank-maxrects` | `placement` | `weight` | 0 to 100 | 20 |
| `reverse-fit` | `placement` | none | |  |
| `steinberg` | `placement` | none | |  |
| `insertion` | `placement` | none | |  |
| `grid-template` | `placement` | `page` | 0.25 to 2 | 0.75 |
| `treemap-shelf` | `placement` | none | |  |
| `treemap-voronoi` | `placement` | `maxIterations` | 30, 100, 300 | 300 |
| `word-spiral` | `placement` | none | |  |
| `polygon-blf` | `placement` | `trials` | 1, 8, 32 | 32 |
| `polygon-gls` | `placement` | `passes` | 25, 100 | 100 |
| `front-chain` | `placement` | `order` | `radius`, `input` | `radius` |
| `legalize` | `placement` | none | | |
| `side-anchors` | `combine` | `side`, `at` | 4 sides and `none`, 0 to 1 | `left`, 0.5 |

- Constraints keep the order `input` and the size search `none` with each placement option.
- The `combine` option `side-anchors` has 1 member. The params tell the anchor of the first item.
- The side `none` is `side-anchors` with no anchor, and `at` is not a param of it. `configOfStrategy("side-anchors", {})` gives this config, not the config of the member. Thus `packConfig` refuses the inputs that `packWith("side-anchors")` refuses (roadmap item k193).
- `configOfStrategy` and the named configs reach each id. The named config `side-anchors-first-left` is the bench entry of that name.
- `packConfig` refuses a composite with a standalone member. A composite finds only a member of the registry. The refusal is an `UnsupportedCell`, so the sampler draws again.
- The contract has no rule that keeps a placement out of the members. Thus 10 of the 18 placements in a member draw give a refusal, and the sampler misses more strata.
- The points of `near-rects`, `phi-nlp`, `polygon-blf`, `polygon-gls` and `raster-nofit` support `rect`, `polygon` and `circle`, as their entries of the registry do (roadmap item k200). Before k200 they supported only `rect`, and `packConfig` refused a circle that `packWith` packed.
- `packConfig` checks these points with the hard rules at the level `safe`, and not with the measures. The measures read only `rect` items. Thus `packConfig` gives the output of `packWith` on each of these kinds.
- The order `input` and the options `none` of the size search and the local search support the same 3 kinds. Each other option keeps its kinds. Thus a polygon input gets only the points of these five placements, and the `bbox` configs.
- `PACK_SPACE_LEFT_OUT` lists each option with no param: `seed`, `cell`, `precision`, `columnWidth` and `anchors`.

| `spaceSize` | Before k142 | Since k142 |
| --- | --- | --- |
| 3 levels, `maxMeta: 10n ** 21n` | 949821414192258872763 | 986629892909639107990 |
| 1 level | 318923941470455703 | 340836128598216010 |
| 3 levels, `shapes: ["rect"]`, `maxMeta: 10n ** 21n` | 942344896950158904645 | 978922285586167319104 |
| 1 level, `shapes: ["rect"]` | 316089581715756337 | 337846878693009516 |

## The strategy catalog

Roadmap item k144 declares each strategy and each option as data, in the schema `strategy-catalog/1` of `@mark1russell7/layout-contract`. A chooser renders them with no code for each strategy.

```ts
import { strategyCatalog } from "@mark1russell7/packing/strategy-catalog";
import { checkCatalog, writeStrategyCatalog } from "@mark1russell7/layout-contract";
```

- The subpath `./strategy-catalog` exports the constant. The package root does not export it, because the constant imports each strategy.
- The file `strategy-catalog.json` holds the same data with the version of the package. The export `./strategy-catalog.json` gives this file to a reader with no engine code.
- The ids, the families, the kinds, the supports and the defaults come from the live strategies. The catalog module holds only the text and the ranges.
- The range of a number option is the range of a control. A strategy can take a value outside this range.
- A strategy of `standaloneStrategies` has the flag `optIn`, because the registry of `pack` does not hold it.

A test compares the file with the writer output, for the version that the file holds. The script `prepack` writes the file again before each pack. Thus the file on npm holds the version of its package. The file in git can hold the version before a version pull request.

The script `version` of `packages/packing` writes the output rows, the fingerprints and the catalog:

```sh
pnpm run version    # bench/whole-positions.ts --write, bench/fingerprints.ts --write, then bench/write-catalog.ts
```

The commands `npm version` and `pnpm version` start this script after they set the version. A tool that changes the version of the package also starts it.

The test `src/strategy-catalog.test.ts` packs each strategy, each probe of the supports and each choice of a strategy option. It pins the findings of `checkCatalog`, each with its reason.

## The decisions

The layout-stack session, `highways` and `packing` settled these questions on 2026-10-27. The placement and the routing read each of them in the same way.

### 1. The rotation

- `Item.turnable` (default `false`) lets a strategy turn the item. `Placement.turn` is `0` or `90`.
- A turn of 90 is clockwise, with the y axis down. The turned item has `w` and `h` changed. Its top-left corner is at `x`, `y`.
- A port at `px`, `py` goes to `h - py`, `px`. Its side turns from `top` to `right`, `right` to `bottom`, `bottom` to `left` and `left` to `top`.
- The output and the record for the router have the turned items and ports. Thus the router does not read `turn`.
- The rotation is in the first version. A later addition changes the `supports` of each strategy.

### 2. The tolerances

| Name | Value | Use |
|---|---|---|
| `EPS` | `1e-6` | The comparison of two numbers in an engine. |
| `RECORD_EPS` | `1e-3` | The comparison of two numbers of a file. The files round to 3 decimals, so two values can differ by `0.0005` each. |
| `tolerance.overlap` | `0.001` | The rule `no-overlap`. The packer is exact, so a small tolerance finds each real overlap. |
| `tolerance.through` | `0.5` | The router rule that a route does not go through a box. A route is a curve on the line of the margin. |

- The boxes are closed. Two boxes overlap only when their insides overlap. A common edge is not an overlap.
- Each record writes the tolerances of its rules in the field `tolerance`, next to `hard`. The table gives the defaults. `hard` holds only the count of each rule.
- A route in the margin of an item, outside the item, is a soft measure, not a break of a hard rule.

### 3. The margins and the gap

- `Item.margin` is a ring around the item. It is a part of the item. The packer packs the item with its margin. The router keeps each route out of the ring.
- A port stub crosses the ring at a right angle. This crossing is not a break.
- `gap` is the free space between two items with their margins. Routes use it.
- `LayoutContainer.inset` is the space between the border and the items with their margins.
- Thus two items are `mA + gap + mB` apart.
- A gap with `k` routes at a spacing `s` needs `gap >= (k - 1) * s` when the margins give the clearance.
- The joint corpus keeps the inputs with a gap of 0 and no margin as a labelled stress cell. On these inputs, the router rule `through` is expected to fail. Each other joint input has a margin and a gap larger than 0.

#### The pair gaps (roadmap item k77)

`PackInput.pairGaps` sets one distance for some pairs of items. It comes from `layout-contract` 0.2.14.

- An entry `{ a, b, gap, lanes? }` names two items. The order of `a` and `b` has no meaning. `lanes` is information only.
- For a listed pair, the pair gap replaces the two margins and the global `gap`. The other pairs do not change.
- The rule `no-overlap` of `packHard` grows one item of the pair by the pair gap. The pair breaks the rule only when it is nearer than the pair gap. `checkHard` uses the same rule.
- `hashInput` puts the file through `canonicalInput` of the contract. That function puts `a` before `b`, and sorts the list by `a` and then by `b`. Thus the hash is equal to `documentHash` of the contract. The order of the list does not change the hash.
- A file without `pairGaps` keeps its hash. An input without `pairGaps`, or with an empty list, keeps its output.

Each strategy keeps the pair gaps through the frame of the adapters of 0.1 (`buildFrame`):

- Two rectangles of the frame do not overlap. Thus two items are apart by their smallest margins, the global gap and their two pads.
- Each item of a listed pair gets a pad on each side. The pad is half of the part of the pair gap that is more than that distance.
- An item of more than one pair gets the largest pad. A pair gap that is not more than that distance gives no pad.
- `rows`, `skyline`, `shelf`, `maxrects` and `push` use this frame. Thus each strategy keeps each pair gap. The composite strategies give the input with its `pairGaps` to their members.

The rule is safe, but it is not tight:

- A pair gap that is smaller than the margins does not let the two items come nearer. The packer keeps the margins.
- A pad also keeps the other neighbours of the item farther away, and it can make an item too large for a fixed container. Then the item goes to the overflow.

#### The bounds with the margins and the gap (roadmap item k118)

The bounds of `src/bounds.ts` and `src/overflow.ts` count the margins and the gap. This section gives the proof that each bound stays sound.

- `M_j` is the box of item `j` grown by its margins. `I` is the container less the inset. `g` is the global `gap`.
- The hard rules keep each `M_j` in `I`, out of each other `M_k`, out of each fixed obstacle and out of the boxes of the locked items.
- Decision 3 keeps two items `mA + g + mB` apart. Thus the boxes `R_j`, each `M_j` grown by `g / 2` on each side, do not overlap.
- Each `R_j` stays in `I` grown by `g / 2` on each side. An `R_j` can go over an obstacle by `g / 2`, so a bound with the gap does not subtract the obstacles.

Only a rectangle item that is not in `pairGaps` grows. The other items count as their bare boxes:

- A pair gap replaces the margins and the gap of its pair. Thus the two items of a pair can be nearer than their margins and the gap.
- The hard rules test a shape as its bounding box, and `hole-degree` keeps the discs apart, not their boxes. Thus a shape stays bare.
- A bare box is in its `M_j`. Thus each bound stays sound with the bare items, but it is weaker.

The bounds:

1. `placed.free` with the margins: the placed items need the area of their `M_j` in the free area `F`. `F` loses the margined box of each locked item that grows.
2. `placed.free` with the gap: the placed items need the area of their `R_j` in the area of `I` grown by `g`.
3. The forced count drops the candidates with the largest need first, until the rest fits. No packer places more items, so the count is a lower bound of the overflow.
4. The forced area is the fractional knapsack: the candidates with the least item area for each unit of need go first. No set of items with that need has less item area.
5. `strip.margin`: the pieces `R_j` do not overlap in a strip of the width of `I` plus `g`. Their hull is at most `H + top + bottom + g` high. `top` and `bottom` are the largest margins.
6. `hull.margin`: the pieces `R_j` do not overlap in the hull grown by the largest margins and by `g`. `areaFloor` gives the least hull for that.
7. Each bound with the gap is the larger value of the bound with `g` and the bound with `0`. Each of the two values is sound, so the larger value is sound too.

- The tolerance makes each piece smaller by `t / 2` on each side, as before. The slack of the free area is `2 * t` along each edge.
- With no margin and no gap, the bounds and the measures are the same as before k118. A test of `src/bounds.test.ts` checks each bound against an exhaustive optimum with a margin, a gap and both.
- A strategy that does not keep the gap can get a result better than a bound with the gap. Then `pack.gap` is below 0, and the smoke check fails.
- The test of `bench/sample-space.test.ts` checks `0 <= pack.gap <= 1` on sampled pairs of `packSpace`. Thus it also finds a strategy of the space that ignores the gap.
- `overlap-min` of k80 grows each item by its margin and by half the gap, as the frame does. Thus it keeps the gap too.

The CI record of k118: the run 40815224148 of `bench.yml` on `pack-classes-v1`, with `maxrects-bl`, `restarts-maxrects-bl-k16` and `skyline`.
The sample has 400 stratified pairs with the relative knobs.

The corpus has 1500 records of 500 inputs. Its `pack.gap` is from 0 to 0.304. The table gives the medians.

| Container | Strategy | `pack.gap` | `pack.fill` | Time (ms) |
|---|---|---|---|---|
| fixed | `maxrects-bl` | 0.034 | 0.968 | 0.1 |
| fixed | `restarts-maxrects-bl-k16` | 0.031 | 0.973 | 1.5 |
| fixed | `skyline` | 0.046 | 0.960 | 0.1 |
| free height | `maxrects-bl` | 0.079 | 0.887 | 0.1 |
| free height | `restarts-maxrects-bl-k16` | 0.069 | 0.896 | 4.4 |
| free height | `skyline` | 0.168 | 0.781 | 0.1 |

The sample:

- The sampler measured 380 of the 400 pairs. 372 pairs have a `pack.gap`.
- `pack.gap` is from 0 to 0.966, with the median 0.178. No pair is above 1.
- No pair has a hard break. 1 pair is not deterministic.
- The share of the coverage of `pack.gapToBound` is 0.090 with the uniform weights: 33 of 366, Wilson interval 0.065 to 0.124.
- With the family prior, the share is 0.147 (`nEff` 30.6).

The results:

- The bounds are sound on each record. No `pack.gap` is below 0 or above 1.
- The order of the corpus is `restarts-maxrects-bl-k16`, then `maxrects-bl`, then `skyline`. It is the same on the 2 kinds of container.
- The stratum `hole-degree:1` (33 configs) got 0 of its 20 pairs. A later item examines it.

A later item: the bound of a fixed size with the gap is loose. It counts only the area.

- Four squares of 4 with the margin 1 and the gap 2 in a box of 12: each square needs 8 by 8 of a box of 14 by 14.
- The area 196 holds 3 squares of 64, so the bound is 0.766. Only 1 square fits, so the optimum is 0.25.
- A bound of the count of the wide pieces on each axis, as `strip.mmv` does for a strip, is a candidate for that item.

### 4. The ports

- The ports are a part of the item, with the form of `boxes[].ports` of `layout-input/1`. A port has an `id`, an optional `side`, and an optional `x` and `y` on the border of the item.
- A port without a side is a port of the routing cell `ports` set to `free`. The router picks its side.
- The packer keeps the ports, and turns them with the item (decision 1).
- The strategies of the first version ignore the ports. A port-aware strategy (`new-port-aware` of the catalog) reads them.

### 5. The items and the boxes

- The file format keeps the name `boxes`. The packer API uses `Item`, because an item can be a circle or a polygon.
- One pair of converters in the contract (`toPackInput` and `toLayoutRecord`) maps the two names. Neither engine has its own mapping.
- A router that knows only rectangles routes around the bounding box of an item. It declares this in its own `supports`.
- The obstacles of the packer go to the router as obstacles, not as boxes. A shaped item goes to the router as its shape, or as its bounding box when the router does not support the shape.

## The contract and packing

The package `@mark1russell7/layout-contract` holds what the packer, the router and the consumer share. Neither engine depends on the other.

| In the contract | In `packing` |
|---|---|
| `Region`, `Item` with `Port` and `margin`, `LayoutContainer`, `Obstacle` | The packer part of `Strategy`: `pack` and `PackContext` |
| `PackInput`, `PackOutput`, `Placement` | The stages: `SizeSearch`, `Split`, `Assign`, `Pass`, `pipeline` |
| The turn helper, `EPS`, `RECORD_EPS` | The selector and `cellOf` |
| The converters and the validators | The registry and the adapters of 0.1 |
| The common fields of a strategy, with `supports` as a record of each dimension and its values | The dimensions of the packer, with their names in `docs/FORMAT.md` |
| The registry of the measure names | |

- Since 0.2.0, `packing` has the contract from npm as a dependency, and it imports the types. Since 0.2.2, the range is `^0.2.4`.
- A test of `packing` makes sure that its types are the types of the contract.
- The adapters of 0.1 stay until the contract is final.

## The type fit with `@mark1russell7/layout-contract`

The test `src/contract-fit.test.ts` compares the types and the functions of `packing` with the contract from npm (roadmap item k57). Since `packing` 0.2.2, the contract is 0.2.4.

- Since 0.2.0, the contract is a dependency of `packing` at run time: `"@mark1russell7/layout-contract": "^0.2.4"` since 0.2.2. The minimum effects of 0.2.2 need `minEffect` and `compareMeasure` of the contract 0.2.3. The option `exactContainer` needs `rectInRegion` and `ContainerTest` of 0.2.4.
- `packing` imports each shared type from the contract. Thus each shared type is the same type in both packages.
- `EPS`, `RECORD_EPS`, `DEFAULT_TOLERANCE`, `checkInput`, `turnPoint`, `turnPort` and `turnRegion` are the values of the contract. `turnItem` is `turnBox` of the contract.
- `toPackInput` gives the same packer input. `packHard` and `checkHard` give the same counts on the packed outputs of the generators, with and without an inset.
- `packHard` and `checkHard` give the same counts for each form of obstacle, also after a move in `output.moved`.
- `packHard` and `checkHard` give the same counts with `{ exactContainer: true }` on the packed outputs of each container shape.
- `Strategy` fits `StrategyInfo`, and `MeasureSpec` of `packing` is `MeasureSpec` of the contract with a family.
- A record of the benchmark runner fits `LayoutRecord`, with and without `skipped`. The two types have the same fields. `BenchEnv` and `RunEnv` fit in both directions.

The gaps are below. Each gap from 0 to 14 is closed. A closed gap keeps its line and its number, and the test has a check that shows the fit.

The test pins each difference that stays, with its reason:

- The class `Rect` of 0.1 is not the plain `Rect` of the contract. The adapters of 0.1 use the class. A rename needs a decision of the owner.
- `GeneratedInput`, `GeneratorStamp` and `CorpusCell` are narrower than `LayoutInput`, `LayoutGenerator` and `LayoutCell`. A generator writes each of these fields. Each one fits the contract type.
- `MeasureSpec` of `packing` has a necessary `family`. Each measure of the packer has a family of `docs/MEASURES.md`.
- `checkHard` reads a packer input, and `packHard` reads a file (gap 12).
- `checkHard` counts a circle beside a shape of another kind by the bounding boxes. `packHard` of the contract 0.13 reads the true border, so its count is lower or the same.
- Thus a record of the runner states `hardRule` 3, the version of the rules of `checkHard`. It does not state the version of the contract.

The types `PackOutput`, `PackHard`, `ItemAnchor` and `AnchoredItem` are the types of the contract 0.13. Before that version, `packing` had its own form of each.

0. The install. `packing`: the specifier `github:metrograph-labs/layout-contract#d15b240` installs the root of the repository. The contract: the package is in `packages/layout-contract`. Thus `packing` adds `&path:packages/layout-contract`. No decision applies. The npm release closes this gap.
   - **Closed in `packing` 0.2.0:** the dependency is `^0.2.1` from npm, at run time.
1. The arrays. `packing`: mutable arrays, for example `Item[]`, `Port[]` and the rings of a polygon. The contract: readonly arrays and fields. The decisions favor the contract, because a packer does not change its input.
   - **Closed in `packing` 0.2.0:** each array and each field of the shared types is `readonly`.
2. The trace. `packing`: `PackOutput.trace`, `StageTrace.ms` and `StageTrace.measures` are necessary. The contract: they are optional. No decision applies. The output of `packing` fits the contract.
   - **Closed in `packing` 0.2.0:** the three fields are optional. Each strategy of `packing` still writes them.
3. The names. `packing`: `Margin` (the four sides), `Container`, `Edge`, `HardBreaks` and the class `Rect` of 0.1. The contract: `Sides`, `Margin` (a number or `Sides`), `LayoutContainer`, `LayoutEdge`, `PackHard` and a plain `Rect`. Decision 5 favors the contract. The class `Rect` of 0.1 needs a decision. `packing` closes gaps 1 and 3 in its 0.2.0, when it imports the contract.
   - **Closed in `packing` 0.2.0:** `packing` exports `Sides`, `Margin`, `LayoutContainer`, `LayoutEdge` and `PackHard` of the contract. `Container`, `Edge` and `HardBreaks` are not in the API.
   - Pinned: the class `Rect` of 0.1 stays. A rename needs a decision of the owner.
4. The file. `packing`: `LayoutInput.change` is a string, and the file has `generator` and `step`. The contract: `change` is `add`, `remove`, `resize` or `reorder`, with no `generator` and no `step`. `docs/FORMAT.md` favors `packing`: it has `"change": "packed"`, `generator` and `step`.
   - **Closed in `layout-contract` 0.2.0:** `change` has `packed`. The file has `generator`, `step` and `cell`, and `GeneratorStamp` and `CorpusCell` fit them.
   - Open: `change` of `packing` is any string, thus `LayoutInput` of `packing` does not fit.
   - **Closed in `packing` 0.2.0:** `LayoutInput` is the type of the contract. `change` is `add`, `remove`, `resize`, `reorder` or `packed`. A generator gives a `GeneratedInput`.
5. The edge data. `packing`: `Edge` has no `data`. The contract: `LayoutEdge.data` is an optional record. No decision applies. The router reads the edges, thus its twin document in `highways` decides.
   - In 0.2.0, `LayoutBox.data` is also an optional record. `Item` of `packing` has no `data`. Each contract box fits `Item` without `readonly`, when each port has a side.
   - **Closed in `packing` 0.1.7:** `Item` and `Edge` have the optional `data` of the contract, with the same type. The turn and `toPackInput` keep it.
6. The supports. `packing`: `Supports` is an interface with one field for each dimension. The contract: `Supports` is a record. An interface has no index signature, thus it does not fit. The table above favors the contract. **Closed in `packing` 0.1.6:** `Supports` is a type alias with the same fields, and it fits the record.
7. The turn of a port with only `x` or only `y`. `packing`: the value turns, thus `x` becomes the new `y`, and `h - y` becomes the new `x`. The contract: the side turns, but the value stays on the old axis. Decision 1 favors `packing`.
   - **Closed in `layout-contract` 0.2.0:** `turnPort` turns the value as `packing` does.
8. The obstacles in `no-overlap`. `packing`: `checkHard` counts each item that overlaps an obstacle. The contract: `packHard` counts only the pairs of boxes. The decisions favor `packing`: in both packages, no item enters an obstacle.
   - **Closed in `layout-contract` 0.2.0:** `packHard` counts each placed box with its margin over an obstacle, at the place of `output.moved`.
   - Open: `checkHard` reads an obstacle as its bounding box. `packHard` reads a circle, an ellipse and a polygon with holes exactly. `packing` adopts the exact test in its 0.2.0.
   - **Closed in `packing` 0.2.0:** `checkHard` uses `regionHitsRect` of the contract. An item in the bounding box of a circle, but out of the circle, is not an overlap.
9. The inset in `in-container`. `packing`: `checkHard` does not read `container.inset`. The contract: `packHard` makes the container smaller by the inset. Decision 3 favors the contract. **Closed in `packing` 0.1.6:** `checkHard` also makes each fixed side smaller by the inset.
10. A shaped item. `packing`: `checkHard` reads an item as `w` by `h`. The contract: `packHard` reads the bounding box of `shape`. Decision 5 favors the contract, because an item can be a circle or a polygon. **Closed in `packing` 0.1.6:** `checkHard` also reads the bounding box of `shape`, after the turn.
11. An item with no placement. `packing`: a locked item with no placement breaks `locked-kept`, and an item that is not in the overflow breaks `complete`. The contract: `applyPack` keeps the position of the input, thus neither rule counts the item. `docs/FORMAT.md` favors `packing` for `complete`. No decision covers `locked-kept`.
    - **Closed in `layout-contract` 0.2.0:** a locked box with no placement breaks `locked-kept`. Another box with no placement that is not in the overflow breaks `complete`.
    - Open, and new in 0.2.0 at commit `69933a6`: the items below.
    - A locked item with no placement, not in the overflow: `checkHard` also counts it in `complete`. `packHard` does not.
    - A locked item with no placement: `packHard` keeps it at its input position for `no-overlap` and `in-container`. `checkHard` ignores it.
    - A locked item that moved: `checkHard` compares the move with `RECORD_EPS`. `packHard` compares it with its tolerance argument. The default values are the same.
    - A locked item with no `x` or no `y` in the input: `checkHard` does not count it. `packHard` reads the missing value as 0.
    - **Closed in `packing` 0.1.7:** a locked item with no placement breaks only `locked-kept`. It stays at its input position for `no-overlap` and `in-container`.
    - **Closed in `layout-contract` 0.2.0:** `packHard` compares the move of a locked box with `RECORD_EPS`. The tolerance argument does not change it.
    - **Closed in `layout-contract` 0.2.0:** `packHard` does not count a locked box with no position. `checkInput` gives the problem "a locked box has no position".
    - Open, on a bad input only: a locked item with no position and no placement. `checkHard` reads it as not locked and counts it in `complete`. `packHard` skips it.
    - **Closed in `packing` 0.2.0:** `checkHard` skips a locked item with no position, as `packHard` does. `checkInput` of the contract finds it, and `packing` exports `checkInput`.
    - **Closed after `packing` 0.20.0:** `checkHard` counts in `complete` each id with two placements, each unknown id and each id in the two lists. Each reader uses the first placement of an id. `packHard` gets the same rule in the contract.
12. The arguments of the hard rules. `packing`: `checkHard(input, output, { overlap })` reads the packer input and the output. The contract: `packHard(before, after, overflow, overlap)` reads two files, with `after` from `applyPack`. No decision applies.
    - **Closed in `layout-contract` 0.2.0:** `packHard(input, output, tolerance)` applies the output itself. The contract removed the old form. The input of `packHard` is a file, and its tolerance is a number.
13. The parts that are not in the contract. The table above puts these parts in the contract: the converters `toPackInput` and `toLayoutRecord`, the common fields of a strategy and the measure names. The contract 0.1.0 has `toPackInput` and `applyPack`, but not the other parts. Decision 5 and the table favor the plan.
    - **Closed in `layout-contract` 0.2.0:** the contract has `toLayoutRecord`, `StrategyInfo`, `MeasureSpec`, `Direction` and `JOINT_MEASURES`. `applyPack` goes from an output back to a file. The `pack.*` specs stay in `packing` as the source, with the type `MeasureSpec`.
14. The side of a port, new in 0.2.0. `packing`: `Port.side` is necessary. The contract: `Port.side` is optional, and the router picks the side. Thus a contract port without a side does not fit `packing`. `packing` closes this gap in its 0.2.0, when it imports the contract.
    - A port without a side is a port of the routing cell `ports` set to `free`. The router picks its side. Thus `packing` makes `side` optional in its 0.2.0.
    - **Closed in `packing` 0.2.0:** `Port` is the type of the contract, with an optional `side`.
