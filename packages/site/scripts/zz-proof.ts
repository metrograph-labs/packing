// This script is temporary. It shows in CI that the page weight gate and the picture check go red on a fault, and it is not in the last commit.
import { spawnSync } from "node:child_process";
import { cpSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const site = resolve(fileURLToPath(new URL("..", import.meta.url)));
const bench = join(site, "..", "packing", "bench");
const dist = join(site, "dist");
const out = join(tmpdir(), "zz-proof");
const start = (name: string, ...args: readonly string[]): { code: number | null; text: string } => {
  const r = spawnSync(process.execPath, ["--no-warnings", ...args], { cwd: site, encoding: "utf8", maxBuffer: 1 << 28 });
  console.log(`\n== ${name}: exit ${r.status}`);
  return { code: r.status, text: `${r.stdout}${r.stderr}` };
};
const gate = start("the page weight gate", join(bench, "page-weight.ts"), "--dist", dist, "--out", join(out, "gate"));
console.log(gate.text);
const flips = start("the flip test of the gate", join(bench, "gate-flip.ts"), "pages", "--dist", dist, "--out", join(out, "flip"));
console.log(flips.text);

const kept = join(site, "dist-kept");
renameSync(dist, kept);
cpSync(kept, dist, { recursive: true });
let changed = 0;
const change = (file: string, from: RegExp, to: string): void => {
  const text = readFileSync(join(dist, file), "utf8");
  const next = text.replace(from, to);
  if (next !== text) changed += 1;
  writeFileSync(join(dist, file), next);
};
for (const file of readdirSync(join(dist, "assets"))) {
  if (/^demo-.*\.js$/.test(file)) change(`assets/${file}`, /(\{key:4,rank:\d+,x:)/, "$17+");
  if (/^compare-.*\.js$/.test(file)) change(`assets/${file}`, /(\{id:`b1`,x:)/, "$17+");
}
change("explorer/index.html", /(<circle class="rx-dot" cx=")/g, "$11");
const pictures = start(`the render check with ${changed} changed pictures`, "scripts/render-check.ts", "--out", join(out, "render"));
console.log(pictures.text.split("\n").filter((line) => !line.startsWith("start ")).join("\n").slice(0, 9000));
rmSync(dist, { recursive: true });
renameSync(kept, dist);

const last = start("the render check", "scripts/render-check.ts");
console.log(last.text);
const ok = gate.code === 0 && flips.code === 0 && changed === 3 && pictures.code === 1 && last.code === 0;
console.log(ok ? "PROOF pass" : "PROOF fail");
process.exitCode = ok ? 0 : 1;
