---
"@mark1russell7/packing": patch
---

`canonicalJson` and `quantile` call `@mark1russell7/rigor-generators` and `@mark1russell7/rigor-statistics`, with the same values. An `undefined` in an array gives `null`, and a `NaN` in `quantile` throws a `RangeError`.
