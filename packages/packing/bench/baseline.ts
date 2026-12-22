// The baseline arm of a run (roadmap item k69): the same strategy from another checkout of the repository, timed in the same process.
// The timed passes of a pair alternate between the two arms in ABBA order, so a drift of the runner cancels in the ratio.
// `docs/BENCH.md` ("The baseline arm") tells the rules.
import { execFileSync } from "node:child_process";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import type { PackInput, PackOutput } from "@mark1russell7/packing";

/** The function `packWith` of one checkout. */
export type PackFn = (id: string, input: PackInput, options?: unknown, seed?: number) => PackOutput;

/** The baseline of a run: the function of its checkout, and the first 7 characters of its commit. */
export interface BaselineArm {
  commit: string;
  pack: PackFn;
}

/** The baseline of one record. `ms` and `msRuns` are the times of the baseline, as the record has them for its own arm. */
export interface BaselineTimes {
  commit: string;
  ms: number;
  msRuns: number[];
  /** The median over the repeats of the time of this commit over the time of the baseline. A value below 1 is faster than the baseline. */
  ratio: number;
  /** The value is `true` when the two arms give the same placements. Only then does the ratio compare the same work. */
  sameOutput: boolean;
}

/** This function loads the function `packWith` of a checkout of the repository. The checkout has its dependencies. */
export async function loadArm(dir: string): Promise<PackFn> {
  const mod = (await import(pathToFileURL(join(resolve(dir), "packages", "packing", "src", "index.ts")).href)) as { packWith: PackFn };
  if (typeof mod.packWith !== "function") throw new Error(`The arm ${dir} has no function packWith.`);
  return mod.packWith;
}

/** This function loads the baseline of a checkout, with the commit that the checkout has. */
export async function loadBaseline(dir: string): Promise<BaselineArm> {
  const commit = execFileSync("git", ["-C", resolve(dir), "rev-parse", "--short=7", "HEAD"], { encoding: "utf8" }).trim().slice(0, 7);
  return { commit, pack: await loadArm(dir) };
}

/** This function gives the order of the timed passes of one input: the arm 0 or 1 for each pass, in ABBA order. */
export function abbaOrder(repeats: number): (0 | 1)[] {
  const out: (0 | 1)[] = [];
  for (let r = 0; r < repeats; r++) out.push(...(r % 2 === 0 ? ([0, 1] as const) : ([1, 0] as const)));
  return out;
}
