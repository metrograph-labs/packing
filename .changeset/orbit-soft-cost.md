---
"@mark1russell7/packing": patch
---

`maxrects` reads the field `orbit` of an item as a soft cost. A box then stays out of the ring of another box when the way out is short. The new option `orbitCost` sets the cost (default 2), and 0 ignores the orbits. An input with no orbit gets the same places as before. An orbit that is not a finite number gives a `RangeError`.

The type `RectOrbit` of the option `orbits` of `packMaxRects` is a new export.
