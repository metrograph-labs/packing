---
"@mark1russell7/packing": patch
---

New function `packLearnedOrder` and the strategy `learned-order`. A small pointer network gives the order of the boxes of a strip, and `maxrects` with the rule `bl` places them. The lowest of 16 orders wins. On strips of 60 items or fewer it is lower than the best of the 11 sort orders, and on larger strips it is higher. No default uses it, and each old output stays the same.
