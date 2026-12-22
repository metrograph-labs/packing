---
"@mark1russell7/packing": minor
---

`checkHard` counts more breaks. This release has breaking changes, so its version is a MINOR, because an output that had 0 breaks can now have one.

- A position, a moved obstacle or a `size` that is not finite is a break. Before, a placement at `NaN` was a legal output.
- An obstacle that moved with no `move` or out of the container, a turned item with no `turnable`, and a turned locked item are breaks of `locked-kept`.
- A free side of the container goes from the origin to `output.size`, less the inset. A box out of it is a break of `in-container`. A `size` that differs from a fixed side is a break too.
- No output of a strategy of the package gets a new break.
- The knob `margin` of the family `wall-locks` with a free height gives no margin to a locked box at the top. The stored corpora do not use that knob.
