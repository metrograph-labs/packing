---
"@mark1russell7/packing": minor
---

The strategies `bottom-left`, `best-fit` and `masonry` take a container with each shape. The layouts in a rectangle stay the same. The other column layouts, for example `masonryDifferencing`, now refuse a shape with a `RangeError`. Before, they put a box on a hole.
