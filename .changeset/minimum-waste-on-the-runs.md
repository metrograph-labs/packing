---
"@mark1russell7/packing": minor
---

The rule `mw` of `skyline` reads the runs of the skyline, so its time does not grow with the width in units. This release has breaking changes: before 1.0.0, a break raises MINOR.

### Breaking

- Some outputs of `skyline` with `rule: "mw"` change. A sum over the cells had a rounding error, so flat windows had a waste and the boxes made towers.
- On 100 equal boxes in a wide strip, the fill goes from 0.278 to 0.962. The median fill does not go down on a corpus of the read.
