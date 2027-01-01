---
"@mark1russell7/packing": minor
---

The size search of the free forms does not depend on the unit of the input. It rounded each width to a whole number, so an input with sizes below 1 got only a few widths and a wrong shape. This release has breaking changes: before 1.0.0, a break raises MINOR.

### Breaking

- The free forms of `rows`, `skyline`, `shelf`, `maxrects`, `guillotine`, `bottom-left` and `best-fit` give another output for some inputs, and so does each strategy on them. Whole sizes keep whole positions.
