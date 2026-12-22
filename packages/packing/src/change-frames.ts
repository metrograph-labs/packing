// The staged animation of a change (roadmap item k29; docs/PACKER.md, "The frames of a change"). Heer 2007 shows that a person follows a change better in stages.
// The frames are `layout-frame/1` of the contract, so any viewer of frames plays them. The function does not pack and does not change a layout.

import { frameAt, type FrameBox, type LayoutFrame } from "@mark1russell7/layout-contract";
import type { PackInput, PackOutput } from "./contract.ts";
import { frameOfOutput } from "./pack-run.ts";

/** The options of `changeFrames`. */
export interface ChangeFramesOptions {
  /** The count of the frames of each stage, 1 or more. The default is `12`. */
  readonly frames?: number;
  /** With `true`, the stages start and stop slowly. With `false`, a stage has a constant speed. The default is `true`. */
  readonly slow?: boolean;
}

/**
 * This function gives the frames of a change from one layout to the next, in three stages.
 *
 * 1. The boxes that are only in the old layout leave, and no other box moves.
 * 2. The boxes that are in the two layouts go on straight lines from the old places to the new places.
 * 3. The boxes that are only in the new layout enter at their places.
 *
 * A stage with no work has no frames. The first frame is the old layout, and the last frame is the new layout.
 * Two equal layouts give one frame. During the second stage, two boxes can go over each other.
 *
 * @throws RangeError for a count of frames that is not a whole number of 1 or more.
 */
export function changeFrames(baseInput: PackInput, baseOutput: PackOutput, changeInput: PackInput, changeOutput: PackOutput, options: ChangeFramesOptions = {}): LayoutFrame[] {
  const { frames = 12, slow = true } = options;
  if (!Number.isInteger(frames) || frames < 1) throw new RangeError(`changeFrames: the count of frames ${frames} is not a whole number of 1 or more`);
  const from = frameOfOutput(baseInput, baseOutput);
  const to = frameOfOutput(changeInput, changeOutput);
  const oldIds = new Set(from.boxes.map((b) => b.id));
  const newIds = new Set(to.boxes.map((b) => b.id));
  const only = (frame: LayoutFrame, ids: ReadonlySet<string>): LayoutFrame => ({ ...frame, boxes: frame.boxes.filter((b) => ids.has(b.id)) });
  const kept = only(from, newIds);
  const placed = only(to, oldIds);
  const target = new Map(placed.boxes.map((b) => [b.id, b] as const));
  const moves = kept.boxes.some((b) => !sameBox(b, target.get(b.id)!));

  const out: LayoutFrame[] = [from];
  const play = (a: LayoutFrame, b: LayoutFrame): void => {
    for (let i = 1; i <= frames; i++) {
      const t = i / frames;
      out.push(frameAt(a, b, slow ? t * t * (3 - 2 * t) : t));
    }
  };
  if (kept.boxes.length < from.boxes.length) play(from, kept);
  if (moves) play(kept, placed);
  if (placed.boxes.length < to.boxes.length) play(placed, to);
  return out;
}

/** This function tells if two boxes have the same place, size and turn. */
const sameBox = (a: FrameBox, b: FrameBox): boolean => a.x === b.x && a.y === b.y && a.w === b.w && a.h === b.h && (a.turn ?? 0) === (b.turn ?? 0);
