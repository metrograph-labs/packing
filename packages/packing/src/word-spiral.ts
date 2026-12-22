// The spiral of a word cloud, of roadmap item k56 (docs/PACKER.md, "The spiral of a word cloud"). No default uses it.

import { marginOf, type PackInput, type PackOutput } from "./contract.ts";
import { pairedIds } from "./overflow.ts";

/** The id of the trace stage of `wordSpiral`. */
export const WORD_SPIRAL_STAGE = "word-spiral";

/** The options of `wordSpiral`. */
export interface WordSpiralOptions {
  /** The space between two turns of the spiral, and between two trials on it. The default is half of the shortest side of the items. */
  readonly step?: number;
}

/** This function gives the reason that `wordSpiral` refuses an input, or `null` when it accepts the input. */
export function wordSpiralRefusal(input: PackInput): string | null {
  const { container } = input;
  if (container.fixed !== "none" || container.shape !== undefined || (container.inset ?? 0) !== 0) return "the container is not free on both sides";
  if ((input.obstacles?.length ?? 0) > 0) return "the input has obstacles";
  if (pairedIds(input).size > 0) return "the input has a gap for a pair";
  for (const item of input.items) {
    if (!(item.w > 0) || !(item.h > 0) || !Number.isFinite(item.w) || !Number.isFinite(item.h)) return `item ${item.id} needs positive finite sizes`;
    if (item.shape !== undefined) return `item ${item.id} has a shape`;
    if (item.locked === true) return `item ${item.id} is locked`;
    const m = marginOf(item);
    if (m.top !== 0 || m.right !== 0 || m.bottom !== 0 || m.left !== 0) return `item ${item.id} has a margin`;
  }
  return null;
}

/**
 * This function packs items as a word cloud. From the largest item, each one goes along a spiral from the center.
 * It stops at the first place with no overlap (Viégas 2009). The spiral has the aspect of the container, so the outline is an ellipse.
 * It throws a `RangeError` for an input that `wordSpiralRefusal` refuses.
 *
 * The large items are in the center, and the order of the input has no effect on the place. An item takes the `gap` of the input to each other item.
 * The trace has one stage, `WORD_SPIRAL_STAGE`, with the step and the count of the trials.
 *
 * @example
 * ```ts
 * const { placements } = wordSpiral({ container: { fixed: "none", aspect: 1.5 }, gap: 2, items });
 * ```
 */
export function wordSpiral(input: PackInput, options: WordSpiralOptions = {}): PackOutput {
  const reason = wordSpiralRefusal(input);
  if (reason !== null) throw new RangeError(`wordSpiral: ${reason}`);
  const { items } = input;
  const gap = input.gap ?? 0;
  const root = Math.sqrt(input.container.aspect ?? 1);
  const step = options.step ?? items.reduce((least, i) => Math.min(least, i.w, i.h), Infinity) / 2;
  if (!(step > 0)) throw new RangeError("wordSpiral: the option step needs a positive number");
  const at = items.map(() => ({ x: 0, y: 0 }));
  const done: number[] = [];
  let tried = 0;
  for (const k of items.map((_, i) => i).sort((a, b) => items[b]!.w * items[b]!.h - items[a]!.w * items[a]!.h || a - b)) {
    const { w, h } = items[k]!;
    let block = -1;
    const hits = (i: number, x: number, y: number): boolean => x < at[i]!.x + items[i]!.w + gap && at[i]!.x < x + w + gap && y < at[i]!.y + items[i]!.h + gap && at[i]!.y < y + h + gap;
    for (let turn = 0; ; ) {
      tried++;
      const r = (step * turn) / (2 * Math.PI);
      const x = r * Math.cos(turn) * root - w / 2;
      const y = (r * Math.sin(turn)) / root - h / 2;
      // The item that blocked the last trial blocks the next one most of the time, so it comes first.
      if (block < 0 || !hits(block, x, y)) block = done.findLast((i) => hits(i, x, y)) ?? -1;
      if (block < 0) {
        at[k] = { x, y };
        break;
      }
      turn += step / Math.max(r, step);
    }
    done.push(k);
  }
  const left = at.reduce((least, p) => Math.min(least, p.x), Infinity);
  const top = at.reduce((least, p) => Math.min(least, p.y), Infinity);
  const placements = items.map((item, i) => ({ id: item.id, x: at[i]!.x - left, y: at[i]!.y - top }));
  return {
    placements,
    overflow: [],
    size: { w: placements.reduce((most, p, i) => Math.max(most, p.x + items[i]!.w), 0), h: placements.reduce((most, p, i) => Math.max(most, p.y + items[i]!.h), 0) },
    moved: [],
    trace: [{ id: WORD_SPIRAL_STAGE, measures: { step: items.length === 0 ? 0 : step, "trial.count": tried } }],
  };
}
