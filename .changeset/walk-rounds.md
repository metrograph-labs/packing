---
"@mark1russell7/packing": patch
---

The strategy `walk` gets restart rules: GRASP, iterated local search and variable neighborhood search over the orders (roadmap item k212).

This release raises the PATCH version. Before 1.0.0, a feature raises PATCH.

- The option `restart` of `walk`: `none` (the default), `grasp` (Feo 1995), `ils` (Lourenço 2003) and `vns` (Mladenović 1997). The options `patience`, `alpha` and `kicks` set the length of a round and the new start.
- The move `turn` of `walk` changes the turn of one item and keeps the order.
- The exports `WALK_RESTARTS` and the type `WalkRestart`.
- The options `grasp`, `ils` and `vns` of the stage `combine` of `packSpace`, each one an operator of `packOperators`. The named configs `grasp-maxrects-bl-k16`, `ils-maxrects-bl-k16` and `vns-maxrects-bl-k16`.
- Without `restart`, each output and each trace of `walk` stay the same.
