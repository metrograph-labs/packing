---
"@mark1russell7/packing": minor
---

A sort order can have a rule: `area-desc:reverse`, `area-desc:tie-area` or `area-desc:reverse-tie-area`. `reverse` puts the smaller key first, and `tie-area` puts the larger area first for equal keys. `packSpace` has the optional stage `order-rule` for these rules, and each earlier config keeps its `configId`. New: `ORDER_RULES`, `orderParts` and the types `OrderRule`, `KeyedOrder`, `RuledOrder` and `OrderParts`. `ItemOrder` has the new part `RuledOrder`, so a switch over it needs the new case.
