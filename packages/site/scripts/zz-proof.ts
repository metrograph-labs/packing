// This script is temporary. It starts the page weight gate and its flip test in CI before the render check, and it is not in the last commit.
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const site = resolve(fileURLToPath(new URL("..", import.meta.url)));
const bench = join(site, "..", "packing", "bench");
const out = join(tmpdir(), "zz-proof");
const start = (name: string, ...args: readonly string[]): number | null => {
  const from = performance.now();
  const r = spawnSync(process.execPath, ["--no-warnings", ...args], { cwd: site, encoding: "utf8", maxBuffer: 1 << 28 });
  console.log(`\n== ${name}: exit ${r.status}, ${((performance.now() - from) / 1000).toFixed(0)} s\n${r.stdout}${r.stderr}`);
  return r.status;
};
const codes = [
  start("the page weight gate", join(bench, "page-weight.ts"), "--dist", join(site, "dist"), "--out", join(out, "gate")),
  start("the flip test of the gate", join(bench, "gate-flip.ts"), "pages", "--dist", join(site, "dist"), "--out", join(out, "flip")),
  start("the render check", "scripts/render-check.ts"),
];
const ok = codes.every((code) => code === 0);
console.log(ok ? "PROOF pass" : "PROOF fail");
process.exitCode = ok ? 0 : 1;
