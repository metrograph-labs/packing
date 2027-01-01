// The acceptance rules, the moves and the restart rules of the strategy `walk` (roadmap item k212). This module imports nothing, so each module can read the lists.

/**
 * The acceptance rules of `walk`. Each rule tells when a worse candidate replaces the current genome.
 *
 * - `climb`: no worse candidate replaces it. A tie replaces it, so the walk can cross a flat part of the key.
 * - `threshold`: a worse candidate replaces it when its loss is at most the band, and the band falls to 0 over the packs.
 * - `record`: a candidate replaces it when its loss to the best genome is at most the band.
 * - `late`: a candidate replaces it when it is not worse than the genome of `history` steps before.
 */
export const WALK_ACCEPTS: readonly WalkAccept[] = Object.freeze(["climb", "threshold", "record", "late"] as WalkAccept[]);

/** One acceptance rule of `walk`. */
export type WalkAccept = "climb" | "threshold" | "record" | "late";

/**
 * The moves of `walk`. Each move but `turn` changes the order of the movable items.
 *
 * - `swap`: two items change places.
 * - `insert`: one item goes to another place, and the items between move by one place.
 * - `reverse`: the items of one block go in the reverse order.
 * - `mixed`: a swap or an insert, each with the chance one half, as in `anneal`.
 * - `turn`: one item that can turn gets the other turn. The order stays. Without such an item, the walk gives the member output.
 */
export const WALK_MOVES: readonly WalkMove[] = Object.freeze(["swap", "insert", "reverse", "mixed", "turn"] as WalkMove[]);

/** One move of `walk`. */
export type WalkMove = "swap" | "insert" | "reverse" | "mixed" | "turn";

/**
 * The restart rules of `walk`. Each rule tells the order that starts the next round, when a round finds no better order for `patience` steps.
 *
 * - `none`: the walk has one round.
 * - `grasp`: a random greedy order. Each next item comes at random from the first items that remain in the member order.
 * - `reactive-grasp`: the rule `grasp` with a share that the walk learns. A share whose rounds were better gets a larger chance.
 * - `ils`: the best order after some random swaps.
 * - `vns`: the best order after one move of the next neighborhood. A round with a better best order goes back to the first neighborhood.
 */
export const WALK_RESTARTS: readonly WalkRestart[] = Object.freeze(["none", "grasp", "reactive-grasp", "ils", "vns"] as WalkRestart[]);

/** One restart rule of `walk`. */
export type WalkRestart = "none" | "grasp" | "reactive-grasp" | "ils" | "vns";

/** The shares from which the restart rule `reactive-grasp` learns the best one. A share of 1 gives a random order. */
export const REACTIVE_SHARES: readonly number[] = Object.freeze([0.1, 0.2, 0.3, 0.5, 1]);
