---
"@mark1russell7/packing": minor
---

A push cascade clears each pair that it can clear, and a report tells what stays. This change is MINOR (before 1.0.0, a breaking change).

- A shove that goes under 0 or onto a fixed rectangle now takes the other direction or the other axis. Thus some drops give other positions.
- The new function `pushCascadeReport` gives a `PushReport`: the rectangles that moved, the pairs that still overlap and if the cascade stopped.
- A `maxShoves` that is not a finite number throws a `RangeError`.
