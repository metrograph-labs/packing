---
"@mark1russell7/packing": patch
---

`checkHard` counts each output id that breaks the rule of the ids in `complete`: an id with two placements, an unknown id, or an id with a placement that is also in `overflow`. `toRects` and `frameOfOutput` use the first placement of an id, as `checkHard` does.
