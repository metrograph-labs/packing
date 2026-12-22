---
"@mark1russell7/packing": patch
---

The function `exactNest` gives the least height of a strip for few polygons on a grid of dots (roadmap item k104).

This release raises the PATCH version. Before 1.0.0, a feature raises PATCH.

- The model is the dotted-board model of Toledo 2013. No-fit polygons give the dots that conflict, and a branch and bound solves the model.
- The result has a `status`, a `proof`, a lower bound and the count of the nodes. The node limit is the only limit.
- `exactNestRefusal` gives the reason for each input that the function refuses.
- The exports `EXACT_NEST_MAX_COLUMNS`, `EXACT_NEST_MAX_ITEMS`, `EXACT_NEST_NODE_LIMIT` and `EXACT_NEST_STAGE`, and the types `ExactNestOptions` and `ExactNestResult`.
- No strategy uses the function, and no other output changes.
