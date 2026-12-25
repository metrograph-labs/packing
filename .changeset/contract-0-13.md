---
"@mark1russell7/packing": minor
---

The range of `@mark1russell7/layout-contract` is `^0.13.4`, not `^0.12.0`. This release has breaking changes: before 1.0.0, a break raises MINOR.

### Breaking

- The range `^0.12.0` of `@mark1russell7/layout-contract` does not hold `0.13.4`, so it changes. The public types name types of the contract.
- `PackOutput`, `PackHard`, `PackFallback`, `PackFallbackReason`, `OverflowItem` and `OverflowReason` are now the types of the contract. `ItemAnchor` is the type `BoxAnchor` of the contract, and `AnchoredItem` is its type `Item`. The fields stay the same.

### Changed

- `anchorPlace` reads `anchorPoint` of the contract. The place of each anchored item stays the same.
- A record of the benchmark runner states `hardRule` 3, the version of the rules of `checkHard`. The counts of `checkHard` stay the same.
- `checkShapes` of the contract 0.13 accepts a circle beside a rectangle at the strict level of the rule `no-overlap`.
