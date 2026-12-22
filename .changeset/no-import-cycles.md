---
"@mark1russell7/packing": patch
---

The npm build has one file for each module, and the source has no import cycle. A bundler now drops each strategy that a consumer of the root import does not use: `maxrects` alone is 11.8 kB gzip, and it was 91.3 kB.
