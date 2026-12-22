---
"@mark1russell7/packing": minor
---

The stage `local-search` of `packSpace` has 11 searches over orders: `anneal`, `genetic`, `tabu`, `climb`, `threshold`, `record`, `late`, `grasp`, `reactive-grasp`, `ils` and `vns`. They search the item order of `shelf-breaks`, `shelf-online`, `masonry` and `treemap`, and the strategies `anneal`, `genetic`, `tabu` and `walk` take these 4 strategies as their `member`. The strategy `walk` has the restart rule `reactive-grasp`, which learns the share of its random greedy orders. Each earlier config keeps its `configId`. New: `INPUT_ORDER_STRATEGIES` and `REACTIVE_SHARES`. `WalkRestart` has the new value `reactive-grasp`, so a switch over it needs the new case.
