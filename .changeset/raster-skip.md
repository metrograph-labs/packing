---
"@mark1russell7/packing": patch
---

The strategy `raster-nofit` finds the first free place of a box with fewer checks (roadmap item k223). Each output stays the same.

This release raises the PATCH version. Before 1.0.0, a fix raises PATCH.

- The search of `raster-nofit` tried each column of a row. A slow input of the bench came to the time limit of its job. The search skips each column where a span of the box is on the same blocked cell. On 120 inputs of `pack-classes-v1` with 3 trials, the checks went from 134,964,574 to 12,004,285, and each output hash stayed the same.
