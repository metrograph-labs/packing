---
"@mark1russell7/packing": minor
---

The option `samples` of the size search is a whole number from 2 to 512, and another value throws a `RangeError`. This release has breaking changes, so its version is a MINOR, because a value of 1 or a fraction gave a result before. With `Infinity`, the search did not end. With `NaN`, it packed nothing and gave no error.
