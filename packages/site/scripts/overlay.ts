// The overlay of the branch `site-data` on the data files of the site. `src/overlay.ts` has the rule.
// Start it with `node --no-warnings packages/site/scripts/overlay.ts <files of the branch> <data folder>`.
// With `--fetch <data folder>`, the script reads the branch from `origin` first. A remote with no branch changes nothing.
// It exits with 1 and the file name for a file with no readable time, and with 1 for a branch that does not read. It then copies nothing.
import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { overlayChoices, readDataBranch, type GitResult } from "../src/overlay.ts";

/** The most bytes of one file of the branch. */
const MAX_BUFFER = 64 * 1024 * 1024;

const git = (args: readonly string[]): GitResult => {
  const done = spawnSync("git", args, { encoding: "utf8", maxBuffer: MAX_BUFFER });
  return { status: done.status, stdout: done.stdout ?? "", stderr: done.stderr ?? String(done.error) };
};

const [first, dataFolder] = process.argv.slice(2);
if (first === undefined || dataFolder === undefined) throw new Error("The overlay needs <files of the branch> <data folder>, or --fetch <data folder>.");
const branch =
  first === "--fetch"
    ? await readDataBranch({ git, wait: async (ms) => { await sleep(ms); } })
    : new Map(readdirSync(first).map((name) => [name, readFileSync(join(first, name), "utf8")] as const));
if (branch === undefined) {
  console.log("The remote has no branch site-data, so each file comes from main.");
} else {
  const main = new Map([...branch.keys()].filter((name) => existsSync(join(dataFolder, name))).map((name) => [name, readFileSync(join(dataFolder, name), "utf8")] as const));
  const choices = overlayChoices(branch, main);
  for (const line of choices.lines) console.log(line);
  for (const fault of choices.faults) console.error(fault);
  if (choices.faults.length > 0) process.exit(1);
  for (const [name, text] of choices.take) writeFileSync(join(dataFolder, name), text);
}
