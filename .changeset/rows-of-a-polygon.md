---
"@mark1russell7/packing": minor
---

An empty row in a polygon container steps down to the first top edge where the item fits. Before, it stepped only from corner to corner of the polygon. In a triangle with slanted sides, `rows` and `shelf` put 4 of 20 items. Now they put all 20. The method `nextY` of `FreeSpace` gives these edges. The version is a MINOR, because the positions in a polygon change.
