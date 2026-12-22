// The operators of `packSpace`, schema `strategy-operators/1` of `@mark1russell7/strategy-space` (roadmap item k215).
// An operator is one mechanism at one stage, with a test and a declaration. A param value of an option is not an operator.
// An identity option (`order.input`, `size-search.none`, `local-search.none`) and a meta option that only chooses the
// output of one member (`portfolio`, `cell-portfolio`, `select`) have no operator. Each cite is the source that the module of the
// operator names. The test paths start at the root of the repository.

import type { Operator, OperatorSet } from "@mark1russell7/strategy-space";

/** The folder of the tests of the package, from the root of the repository. */
const SRC = "packages/packing/src";

/** This function gives the path of a test file of the package. */
const test = (name: string): string => `${SRC}/${name}.test.ts`;

const order = (id: string, fields: Omit<Operator, "id" | "stage">): Operator => ({ id, stage: "order", ...fields });
const placement = (id: string, fields: Omit<Operator, "id" | "stage">): Operator => ({ id, stage: "placement", ...fields });
const search = (id: string, fields: Omit<Operator, "id" | "stage">): Operator => ({ id, stage: "local-search", ...fields });
const combine = (id: string, fields: Omit<Operator, "id" | "stage">): Operator => ({ id, stage: "combine", ...fields });
const compact = (id: string, fields: Omit<Operator, "id" | "stage">): Operator => ({ id, stage: "compact", ...fields });

const refine = (id: string, fields: Omit<Operator, "id" | "stage">): Operator => ({ id, stage: "refine", ...fields });

const OPERATORS: readonly Operator[] = [
  order("height-desc", { source: "literature", cite: "Coffman 1980", test: test("order"), summary: "The items go in the order of their heights, the tallest first." }),
  order("height-asc", { source: "mutation", parent: "height-desc", test: test("order"), summary: "The items go in the order of their heights, the shortest first." }),
  order("width-desc", { source: "mutation", parent: "height-desc", test: test("order"), summary: "The items go in the order of their widths, the widest first." }),
  order("area-desc", { source: "mutation", parent: "height-desc", test: test("order"), summary: "The items go in the order of their areas, the largest first." }),
  order("perimeter-desc", { source: "literature", cite: "Jylänki 2010", test: test("order"), summary: "The items go in the order of their perimeters, the largest first." }),
  order("long-side-desc", { source: "literature", cite: "Jylänki 2010", test: test("order"), summary: "The items go in the order of their longer sides, the longest first." }),
  order("short-side-desc", { source: "literature", cite: "Jylänki 2010", test: test("order"), summary: "The items go in the order of their shorter sides, the longest first." }),
  order("side-diff-desc", { source: "literature", cite: "Jylänki 2010", test: test("order"), summary: "The items go in the order of the difference between their two sides, the largest first." }),
  order("ratio-desc", { source: "literature", cite: "Jylänki 2010", test: test("order"), summary: "The items go in the order of the longer side over the shorter side, the largest ratio first." }),
  order("diagonal-desc", { source: "mutation", parent: "perimeter-desc", test: test("order"), summary: "The items go in the order of the lengths of their diagonals, the longest first." }),
  order("height-width-desc", { source: "mutation", parent: "height-desc", test: test("order"), summary: "The items go in the order of their heights, the tallest first. Equal heights go in the order of their widths, the widest first." }),
  order("long-short-desc", { source: "mutation", parent: "long-side-desc", test: test("order"), summary: "The items go in the order of their longer sides, the longest first. Equal longer sides go in the order of their shorter sides." }),
  order("short-long-desc", { source: "mutation", parent: "short-side-desc", test: test("order"), summary: "The items go in the order of their shorter sides, the longest first. Equal shorter sides go in the order of their longer sides." }),
  order("area-bins", { source: "ours", test: test("order"), summary: "The items go into bins by their area, each bin with areas of 4 to 1. The bin of the largest areas comes first, and the tallest item comes first in a bin." }),
  order("graph-bfs", { source: "ours", test: test("order-links"), summary: "The order starts at the item with the largest sum of link weights and goes breadth-first along the links." }),
  { id: "keyed", stage: "order-rule", source: "ours", test: [test("order-rule"), test("order")], summary: "The rule of the param turns the direction of the sort key, or puts the larger area first for equal keys, or does both." },
  { id: "log-sweep", stage: "size-search", source: "ours", test: test("adapters"), summary: "The search packs at widths on a log scale, then at the widths near the best width." },
  placement("rows", { source: "ours", test: test("all-strategies"), summary: "The items go in rows, and later items fill the space under each lower item and at the end of each row." }),
  placement("skyline", { source: "literature", cite: "Jylänki 2010", test: [test("skyline"), test("skyline-variants")], summary: "Each item goes on the skyline of the placed items, at the place of its rule." }),
  placement("shelf", { source: "literature", cite: "Coffman 1980", test: [test("shelf"), test("shelf-fit")], summary: "The items go on shelves. The fit rule chooses the shelf of each item." }),
  placement("maxrects", { source: "literature", cite: "Jylänki 2010", test: [test("maxrects"), test("maxrects-wire")], summary: "The packer keeps each maximal free rectangle, and each item goes into the free rectangle of its rule." }),
  placement("guillotine", { source: "literature", cite: "Jylänki 2010", test: test("guillotine"), summary: "Each item takes a free rectangle, and a guillotine cut splits the rest of that rectangle in two." }),
  placement("push", { source: "ours", test: [test("geometry"), test("adapters")], summary: "Each item goes to its place, and it pushes each item that it overlaps, in a cascade." }),
  placement("bottom-left", { source: "literature", cite: "Baker 1980, Liu 1999", test: test("bottom-left"), summary: "Each item moves down and left until it stops, with the move rule of its param." }),
  placement("best-fit", { source: "literature", cite: "Burke 2004", test: test("best-fit"), summary: "The packer fills the lowest gap with the item that fits it best." }),
  placement("hole-degree", { source: "literature", cite: "Huang, Li, Akeb and Li 2005", test: test("hole-degree"), summary: "The circles go into a rectangle one at a time, by the greedy rule A1.0 of the largest hole degree." }),
  placement("circle-quasi-physical", { source: "literature", cite: "Wang 2002, Huang 2011b", test: test("circle-quasi-physical"), summary: "The circles move under the forces of their overlaps until no overlap is left." }),
  placement("circle-threshold", { source: "literature", cite: "Lai 2022, Zhou 2025", test: test("circle-threshold"), summary: "The circles move as in the placement `circle-quasi-physical`, and the search also takes some worse layouts and skips a layout that it saw." }),
  placement("sleator", { source: "literature", cite: "Sleator 1980", test: test("sleator"), summary: "The wide items go in a stack, then the other items go on two halves of the strip." }),
  placement("shelf-breaks", { source: "ours", test: test("shelf-breaks"), summary: "The items go in rows in the reading order, with the breaks of the rows that give the least height." }),
  placement("shelf-online", { source: "literature", cite: "Baker 1983", test: test("shelf-online"), summary: "Each item takes a shelf of its class of height when it comes, and it does not move later." }),
  placement("shelf-split-fit", { source: "literature", cite: "Coffman 1980", test: test("shelf-levels"), summary: "The wide items go on levels by first fit, and the narrow items go into a region at the side of those levels." }),
  placement("shelf-floor-ceiling", { source: "literature", cite: "Lodi 1999", test: test("shelf-levels"), summary: "Each level takes items on its floor from the left and under its ceiling from the right, by best fit." }),
  placement("shelf-knapsack", { source: "literature", cite: "Lodi 1999", test: test("shelf-levels"), summary: "The tallest item left opens a level, and a 0-1 knapsack on the area fills the rest of its width." }),
  placement("corner-points", { source: "literature", cite: "Martello 2000", test: test("corner-places"), summary: "Each item goes to the lowest inner corner of the staircase of the placed items." }),
  placement("extreme-points", { source: "literature", cite: "Crainic 2008", test: test("corner-places"), summary: "Each item goes to the lowest point where it fits, from the corners of the placed items moved to the nearest edge." }),
  placement("skyline-score", { source: "literature", cite: "Wei 2011", test: test("corner-places"), summary: "The lowest segment of the skyline takes the item with the most sides that fit exactly." }),
  placement("five-block", { source: "literature", cite: "Birgin 2010", test: test("five-block"), summary: "Four cuts make four blocks around a block in the middle, and each block splits again until it is a grid of boxes of one size." }),
  placement("width-reduction", { source: "literature", cite: "He 2015", test: test("width-reduction"), summary: "A strip gets narrower step by step, and a swap search looks for a better layout at each width." }),
  placement("global-place", { source: "literature", cite: "Lu 2015", test: test("global-place"), summary: "Links pull the boxes together and an electric field pushes them apart, and a skyline then gives each box a place close to its target." }),
  placement("maxrects-evolved", { source: "literature", cite: "Romera-Paredes 2024", test: test("maxrects-evolved"), summary: "The packer with maximal free rectangles takes the place with the lowest value of a score that a search found." }),
  placement("beam", { source: "literature", cite: "Wen 2025", test: test("beam"), summary: "A beam search on a skyline keeps the best partial layouts at each step." }),
  placement("exact-strip", { source: "literature", cite: "Scheithauer 1997, Martello 2003", test: test("exact-strip"), summary: "A branch and bound places one item at a time on the corners of a staircase." }),
  placement("binary-height", { source: "literature", cite: "Zhang 2013", test: test("binary-height"), summary: "A binary search on the height of the strip tests each height with fast packers." }),
  placement("near-rects", { source: "ours", cite: "near Yang 2023", test: test("near-rects"), summary: "Pairs of shapes join on a raster into groups with small boxes, and the member of bbox packs the boxes." }),
  placement("learned-order", { source: "literature", cite: "Vinyals 2015, Fang 2023", test: test("learned-order"), summary: "A pointer network with trained weights gives the orders, and a bottom-left packer places the items." }),
  placement("phi-nlp", { source: "literature", cite: "Chernov 2010, Stoyan 2015", test: test("phi-nlp"), summary: "A quasi-Newton solve lowers the height while each phi-function of two shapes is 0 or more, from many starts." }),
  placement("raster-nofit", { source: "ours", test: test("raster-nofit"), summary: "Grid cells cover each shape, and each shape goes bottom-left on the free cells." }),
  placement("masonry", { source: "literature", cite: "Graham 1966", test: test("masonry"), summary: "The cards go into columns of one width, with the column rule of the method param." }),
  placement("treemap", { source: "literature", cite: "Johnson 1991, Shneiderman 1992", test: test("treemap"), summary: "The items cut the container into rectangles with areas in the ratio of their weights." }),
  placement("polygon-blf", { source: "literature", cite: "Burke 2006", test: test("polygon-blf"), summary: "Each shape goes to its lowest place on exact no-fit polygons, and a local search changes the order of the shapes." }),
  placement("polygon-gls", { source: "literature", cite: "Umetani 2009, Gardeyn 2025", test: test("polygon-gls"), summary: "The strip gets shorter step by step, and moves with a weight for each pair of shapes remove the overlaps." }),
  placement("front-chain", { source: "literature", cite: "Wang 2006", test: test("front-chain"), summary: "Each circle touches two circles of the chain around the circles before it, and the smallest circle goes around all." }),
  placement("legalize", { source: "literature", cite: "Hill 2002", test: test("legalize-near"), summary: "Each box goes to the free place nearest to its target, and a new box goes near the box before it." }),
  placement("flex-wrap", { source: "literature", cite: "W3C flexbox", test: test("flex-wrap"), summary: "The items go in rows as in a CSS flex container that wraps, with its rules for the free space." }),
  placement("flex-grow", { source: "literature", cite: "W3C flexbox", test: test("flex-grow"), summary: "The items go in rows, and the boxes that can be wider take the free width of their row." }),
  placement("justified-rows", { source: "literature", cite: "Knuth 1981", test: test("justified-rows"), summary: "Each row gets the full width of the strip, and the boxes that can change size keep their aspect." }),
  placement("ragged-breaks", { source: "literature", cite: "Knuth 1981", test: test("ragged-breaks"), summary: "The items go in rows in the reading order, with the breaks that give the most even right edge." }),
  placement("rows-stack", { source: "ours", test: test("ideas"), summary: "The items go in rows with the best breaks, and a low box can have the next box of the order under it." }),
  placement("shelf-harmonic", { source: "literature", cite: "Csirik 1997", test: test("shelf-harmonic"), summary: "Each class of width and height has one open shelf, and an item goes to the shelf of its class when it comes." }),
  placement("shelf-lookahead", { source: "ours", test: test("ideas"), summary: "Each row takes the best boxes of a small window of the order, and it can leave a few boxes for a later row." }),
  placement("rank-maxrects", { source: "ours", test: test("ideas"), summary: "The packer keeps the maximal free rectangles, and the score of a place has a cost for the wrong reading order." }),
  placement("reverse-fit", { source: "literature", cite: "Schiermeyer 1994", test: test("strip-bounds"), summary: "The wide items go in a stack, then the items go on levels from the left below and from the right above." }),
  placement("steinberg", { source: "literature", cite: "Steinberg 1997", test: test("strip-bounds"), summary: "Cuts split the strip and the items into smaller parts, and a proved condition holds for each part." }),
  placement("insertion", { source: "literature", cite: "Vernier 2018", test: test("insertion"), summary: "Each item goes next to a node of a slicing tree, at the place that adds the least height." }),
  placement("grid-template", { source: "literature", cite: "Jacobs 2003", test: test("grid-template"), summary: "The reading order splits into pages, and each page takes the template with the cells that fit its boxes best." }),
  placement("treemap-shelf", { source: "ours", test: test("ideas"), summary: "The rows of a squarified treemap give the groups, and each group goes on shelves." }),
  placement("treemap-voronoi", { source: "literature", cite: "Nocaj 2012", test: test("treemap-voronoi"), summary: "A power diagram cuts the container into cells with areas in the ratio of the boxes, and each box goes to the center of its cell." }),
  placement("word-spiral", { source: "literature", cite: "Viégas 2009", test: test("labels"), summary: "From the largest item, each one goes along a spiral from the center to the first free place." }),
  search("anneal", { source: "literature", cite: "Kirkpatrick 1983, Hopper 2001", test: test("local-search"), summary: "Simulated annealing over the orders of a placement that keeps the order of the input." }),
  search("genetic", { source: "literature", cite: "Jakobs 1996, Hopper 2001", test: test("local-search"), summary: "The genetic algorithm over the orders of a placement that keeps the order of the input." }),
  search("tabu", { source: "literature", cite: "Glover 1986, Iori 2003", test: test("local-search"), summary: "The tabu search over the orders of a placement that keeps the order of the input." }),
  search("climb", { source: "literature", cite: "Hopper 2001", test: test("local-search"), summary: "The walk that takes no worse order over the orders of a placement that keeps the order of the input." }),
  search("threshold", { source: "literature", cite: "Dueck 1990", test: test("local-search"), summary: "The walk with a band that falls to 0 over the orders of a placement that keeps the order of the input." }),
  search("record", { source: "literature", cite: "Dueck 1993", test: test("local-search"), summary: "The walk with a band around the best order over the orders of a placement that keeps the order of the input." }),
  search("late", { source: "literature", cite: "Burke 2017", test: test("local-search"), summary: "The walk that compares with an earlier order over the orders of a placement that keeps the order of the input." }),
  search("grasp", { source: "literature", cite: "Feo 1995", test: test("local-search"), summary: "The rounds from random greedy orders over the orders of a placement that keeps the order of the input." }),
  search("reactive-grasp", { source: "literature", cite: "Alvarez-Valdes 2008", test: test("local-search"), summary: "The rounds from random greedy orders with a learned randomness over the orders of a placement that keeps the order of the input." }),
  search("ils", { source: "literature", cite: "Lourenço 2003", test: test("local-search"), summary: "The rounds from the best order after random swaps over the orders of a placement that keeps the order of the input." }),
  search("vns", { source: "literature", cite: "Mladenović 1997", test: test("local-search"), summary: "The rounds from the best order after a move of the next kind over the orders of a placement that keeps the order of the input." }),
  combine("aspect-fit", { source: "ours", test: test("aspect-fit"), summary: "The member packs at some widths near the target aspect, and the best output by the aspect error stays." }),
  combine("restarts", { source: "literature", cite: "Yang 2013", test: test("restarts"), summary: "The member packs many times with random changes of the order, and the best layout stays." }),
  combine("bbox", { source: "ours", cite: "near Yang 2023", test: test("pack-space"), summary: "The member packs the bounding box of each shape, and each shape goes into its box." }),
  combine("ruin-recreate", { source: "literature", cite: "Gardeyn 2022, Wei 2013", test: test("ruin-recreate"), summary: "The search removes a part of the layout and packs that part again." }),
  combine("overlap-min", { source: "literature", cite: "Egeblad 2007, Imamichi 2009, Umetani 2009", test: test("overlap-min"), summary: "The strip gets shorter, and a local search moves one item at a time to its place of least overlap." }),
  combine("anneal", { source: "literature", cite: "Kirkpatrick 1983, Hopper 2001", test: test("order-search"), summary: "Simulated annealing searches the orders of the items, and the member decodes each order." }),
  combine("genetic", { source: "literature", cite: "Jakobs 1996, Hopper 2001", test: test("order-search"), summary: "A genetic algorithm searches the orders of the items, and the member decodes each order." }),
  combine("tabu", { source: "literature", cite: "Glover 1986, Iori 2003", test: test("order-search"), summary: "A tabu search swaps two items in the order, and the member decodes each order." }),
  combine("climb", { source: "literature", cite: "Hopper 2001", test: test("walk"), summary: "A walk over the orders of the items takes each move that is not worse, and the member decodes each order." }),
  combine("threshold", { source: "literature", cite: "Dueck 1990", test: test("walk"), summary: "A walk over the orders takes a worse move when its loss is in a band that falls to 0." }),
  combine("record", { source: "literature", cite: "Dueck 1993", test: test("walk"), summary: "A walk over the orders takes a move when its loss to the best order is in a fixed band." }),
  combine("late", { source: "literature", cite: "Burke 2017", test: test("walk"), summary: "A walk over the orders takes a move that is not worse than the order of some steps before." }),
  combine("grasp", { source: "literature", cite: "Feo 1995", test: test("walk"), summary: "Each round starts from a random greedy order, and a walk over the orders improves it." }),
  combine("reactive-grasp", { source: "literature", cite: "Alvarez-Valdes 2008", test: test("walk"), summary: "Each round starts from a random greedy order, and the search learns the amount of the randomness from its rounds." }),
  combine("ils", { source: "literature", cite: "Lourenço 2003", test: test("walk"), summary: "Each round starts from the best order after some random swaps, and a walk over the orders improves it." }),
  combine("vns", { source: "literature", cite: "Mladenović 1997", test: test("walk"), summary: "Each round starts from the best order after one move of the next kind, and a walk over the orders improves it." }),
  combine("relax", { source: "literature", cite: "Dwyer 2006", test: test("relax"), summary: "The slack of each fixed side spreads evenly, and the satisfy step of VPSC removes each overlap." }),
  combine("relax-pull", { source: "mutation", parent: "relax", test: test("relax-pull"), summary: "The relax pass, then each box moves toward the balance point of its links." }),
  combine("force", { source: "literature", cite: "Gansner 2010", test: test("force"), summary: "Forces move the items to a target gap, and a round of PRISM removes the overlaps." }),
  combine("side-anchors", { source: "ours", test: test("side-anchors"), summary: "Each anchor fixes an item to one side of the container, and a search on the free length packs the rest." }),
  refine("relax", { source: "literature", cite: "Dwyer 2006", test: test("refine"), summary: "The pass of the composite relax on the output of the other stages." }),
  refine("relax-pull", { source: "mutation", parent: "relax", test: test("refine"), summary: "The pull of the composite relax-pull on the output of the other stages, with no spread of the slack." }),
  refine("force", { source: "literature", cite: "Gansner 2010", test: test("refine"), summary: "The pass of the composite force on the output of the other stages." }),
  refine("overlap-min", { source: "literature", cite: "Egeblad 2007, Imamichi 2009, Umetani 2009", test: test("refine"), summary: "The search of the composite overlap-min on the output of the other stages, with fewer moves." }),
  refine("spring", { source: "literature", cite: "Eades 1984, Li 2005", test: test("mechanics"), summary: "A spring joins each two near boxes and each two linked boxes, with the target gap as its rest length." }),
  refine("repulsion", { source: "literature", cite: "Fruchterman 1991", test: test("mechanics"), summary: "Each box pushes each other box, and each wall pushes each box, with a push that gets less with the distance." }),
  refine("stress", { source: "literature", cite: "Gansner 2004", test: test("mechanics"), summary: "Stress majorization keeps the distances of the start, but a near pair wants the target gap and a linked pair wants to be near." }),
  refine("prism", { source: "literature", cite: "Gansner 2010", test: test("mechanics"), summary: "The boxes grow by the target gap, then rounds of PRISM remove the overlaps on the proximity graph." }),
  refine("vpsc", { source: "literature", cite: "Dwyer 2006", test: [test("mechanics"), test("vpsc")], summary: "Each box moves the least squared distance that gives the pairs the target gap, by the full solver of VPSC." }),
  refine("force-scan", { source: "literature", cite: "Misue 1995", test: test("mechanics"), summary: "The boxes grow by the target gap, then a scan along each axis moves the boxes behind each overlap." }),
  compact("up", { source: "ours", cite: "near react-grid-layout", test: [test("compact"), test("pack-space-compact")], summary: "Each free box moves up until it touches a box, a wall or the top of the container." }),
  compact("left", { source: "mutation", parent: "up", test: [test("compact"), test("pack-space-compact")], summary: "Each free box moves left along the constraint graph until it touches a box, a wall or the left side." }),
  compact("left-up", { source: "mutation", parent: "left", test: test("pack-space-compact"), summary: "Each free box moves left, then each free box moves up." }),
  compact("linked", { source: "literature", cite: "Liao 1983", parent: "left-up", test: test("compact-graph"), summary: "Each free box moves left, then up, and a linked pair does not get farther apart on an axis." }),
  compact("exact", { source: "literature", cite: "Klau 1999", test: test("compact-graph"), summary: "A branch and bound chooses the axis that keeps each pair apart, for the shortest free side." }),
];

/**
 * The operators of `packSpace`. The set has one operator for each option of the space, except the identity options and the
 * meta options that only choose a member.
 */
export const packOperators: OperatorSet = Object.freeze({ schema: "strategy-operators/1", engine: "packing", operators: OPERATORS });
