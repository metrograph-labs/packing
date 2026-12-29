// Each packer at once, for a test. A page loads the packers with `src/pack-engine.ts`.

import { packFree, packWith } from "@mark1russell7/packing";
import type { BenchEntry } from "@mark1russell7/packing/bench/entries";
import type { PackInput } from "@mark1russell7/packing";
import * as compare from "../compare-model.ts";
import * as model from "../model.ts";

/** This constant is the engine with each packer of the package. */
export const FULL_ENGINE = { pack: packWith, packFree };

/** This function is `runPacking` with each packer. */
export const runPacking = (items: readonly model.Item[], width: number, setting: model.Setting, now?: () => number, target?: model.FreeTarget, seed?: number, scene?: model.Scene): model.Run =>
  model.runPacking(FULL_ENGINE, items, width, setting, now, target, seed, scene);

/** This function is `runEntry` with each packer. */
export const runEntry = (entry: BenchEntry, input: PackInput, seed?: number, now?: () => number): compare.EntryResult => compare.runEntry(packWith, entry, input, seed, now);

/** This function is `runAll` with each packer. */
export const runAll = (input: PackInput, seed?: number, now?: () => number): compare.EntryResult[] => compare.runAll(packWith, input, seed, now);
