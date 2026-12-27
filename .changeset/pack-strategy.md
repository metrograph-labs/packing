---
"@mark1russell7/packing": patch
---

New `packStrategy(strategy, input, options?, seed?)` packs with one strategy object. It reads no registry, so an app that uses it loads the code of that strategy only. The strategies of one module are now in one module for each family.
