---
"@mark1russell7/packing": minor
---

The size search of the free forms does not depend on the unit of the input. It rounded each width to a whole number, so an input with sizes below 1 got only a few widths and a wrong shape. `skyline` still packs in cells of one unit, so its own result depends on the unit. This release has breaking changes: before 1.0.0, a break raises MINOR.

### Breaking

- The free forms of `rows`, `skyline`, `shelf`, `maxrects`, `guillotine`, `bottom-left` and `best-fit` give another output for some inputs, and so does each strategy on them. Whole sizes keep whole positions.
- A width that places more boxes wins over each width that places fewer. Before, `skyline` could choose a width that did not hold the widest box, and that box had no place.
- Each item of `tried` has the new field `placed`, and the result of `packFree` has the new field `width`, the chosen width.
