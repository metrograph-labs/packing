---
"@mark1russell7/packing": patch
---

The overflow tells why each item has no place.

- `packWith`, `packFrames` and `packDefault` give `PackOutput.overflowReasons`: `too-large` or `no-place` for each item of `overflow`.
- `overflowReasons(input, output)` gives the same list for another output.
- The new option `tooLarge` of `pack()` is a set. With `fixedWidth`, it gets each rectangle that is wider than the width.
- The placements, the overflow and the fingerprints do not change.
