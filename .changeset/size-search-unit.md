---
"@mark1russell7/packing": minor
---

The size search of the free forms does not depend on the unit of the input. It rounded each width to a whole number, so an input with sizes below 1 got only a few widths and a wrong shape. This release has breaking changes, so its version is a MINOR, because the free forms of `rows`, `skyline`, `shelf`, `maxrects`, `guillotine`, `bottom-left` and `best-fit` give another output for some inputs. Whole sizes keep whole positions.
