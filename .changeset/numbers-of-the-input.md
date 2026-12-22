---
"@mark1russell7/packing": minor
---

Each strategy, `packWith`, `packDefault`, `packFrames`, `pack` and `packFree` throw a `RangeError` for a number that they cannot use. The error names the field. Examples are a NaN width, a size below 0, an infinite position and an `aspect` of 0. Before, a NaN width of the container gave an output with each item in `overflow` and no error. A size of 0 stays legal in `pack` and `packFree`. A strategy refuses an item with no area with an `UnsupportedCell`. The version is a MINOR, because an input that gave an output now throws.
