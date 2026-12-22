// The data types of the Packer contract (docs/PACKER.md). They are plain data, with no class and no method.
// Since 0.2.0, the types and the shared values come from `@mark1russell7/layout-contract`. This file adds the packer names.

import { marginSides, turnBox, type Item, type PackOutput as ContractOutput, type Side, type Sides } from "@mark1russell7/layout-contract";

export {
  DEFAULT_TOLERANCE,
  EPS,
  RECORD_EPS,
  checkInput,
  portPoint,
  turnPoint,
  turnPort,
  turnRegion,
  type Item,
  type LayoutContainer,
  type Margin,
  type Obstacle,
  type PackInput,
  type Placement,
  type Port,
  type Region,
  type Side,
  type Sides,
  type StageTrace,
  type Tolerance,
} from "@mark1russell7/layout-contract";

/**
 * The anchor of an item: the side of the container that the item touches, and its place along that side.
 * Give `at` or `offset`, not both. The start of `left` and `right` is the top end. The start of `top` and `bottom` is the left end.
 */
export interface ItemAnchor {
  /** The side that the item touches. */
  readonly side: Side;
  /** The place along the side, as a share of the free length: 0 is the start, 1 is the end. */
  readonly at?: number;
  /** The place along the side, as a distance from its start. It is 0 or more. */
  readonly offset?: number;
}

/**
 * An item with an anchor. A `PackInput` can hold it, because an `AnchoredItem` is an `Item`.
 * The field has the name and the type of the next release of the contract. Then each `Item` has it.
 */
export interface AnchoredItem extends Item {
  readonly anchor?: ItemAnchor;
}

/**
 * The reason of a fallback.
 *
 * - `cap`: the input is larger than a limit of the strategy.
 * - `start`: the strategy cannot start from the layout of its member, because that layout has an overlap or no box can move.
 * - `no-layout`: no try of the strategy gave a layout with no overlap.
 * - `hard-breaks`: the layout of the strategy has more hard breaks than the layout of its member.
 */
export type PackFallbackReason = "cap" | "start" | "no-layout" | "hard-breaks";

/** A strategy that gave the layout of another strategy, because it had no good layout of its own. */
export interface PackFallback {
  /** The id of the strategy that the caller chose. */
  readonly from: string;
  /** The id of the strategy that gave the layout. */
  readonly to: string;
  readonly reason: PackFallbackReason;
}

/** The reason that an item is in the overflow. `too-large`: it does not fit in the empty container. `no-place`: the packer found no free place. */
export type OverflowReason = "too-large" | "no-place";

/** The reason of one item of the overflow. */
export interface OverflowItem {
  readonly id: string;
  readonly reason: OverflowReason;
}

/**
 * The output of a packer: the `PackOutput` of the contract, with the fields that tell a host why the layout is as it is.
 * The fields have the names and the types of the next release of the contract. Thus an output fits both types.
 */
export interface PackOutput extends ContractOutput {
  /** The fallback of the strategy. An output without it is the layout of the chosen strategy. */
  readonly fallback?: PackFallback;
  /** The reason of each item of `overflow`, in the order of `overflow`. `packWith`, `packFrames` and `packDefault` give it for an output with an overflow. */
  readonly overflowReasons?: readonly OverflowItem[];
}

/** This function gives the margin of an item on each side. A number is the same margin on each side. */
export function marginOf(item: Pick<Item, "margin">): Sides {
  const m = marginSides(item.margin);
  return { top: m.top, right: m.right, bottom: m.bottom, left: m.left };
}

/**
 * This function gives an item after a turn of 90 degrees clockwise, with the y axis down (decision 1 of
 * `docs/PACKER.md`). The width and the height change places. The top-left corner, the id and the other fields stay.
 * The ports, the shape and the margin turn with the item. The function does not change its argument.
 * It is `turnBox` of the contract.
 */
export function turnItem(item: Item): Item {
  return turnBox(item);
}
