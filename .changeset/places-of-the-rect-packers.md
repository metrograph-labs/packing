---
"@mark1russell7/packing": minor
---

The rectangle packers give other outputs for some inputs. This release has breaking changes, so its version is a MINOR.

- `rows` and `shelf` compare a fit with the tolerance `EPS`. A box whose width fills the row exactly stays in its row.
- `rows` and `shelf` keep the open row of a fixed size when a box finds no place. A later box can go into that row, so the overflow is smaller.
- `skyline` finds the free place after an obstacle in a container with a free side. Before, the box went to the overflow.
- `select` and `portfolio` change with their members.
- Each strategy refuses an item whose width or height is not a finite number above 0, with `UnsupportedCell`. Before, `rows` placed such an item and four other strategies put it in the overflow.
