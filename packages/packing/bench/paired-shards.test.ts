import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, renameSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { armCount, joinPaired, MAX_PAIRED_SHARDS, pairedCells, pairedShardCount, SHARD_CHILDREN } from "./paired-shards.ts";
import { measureIsolated, pairedMarkdown, type PairedReport } from "./paired-time.ts";
import { spreadInputs } from "./shard.ts";

/** The inputs of a made-up run: the cost of the base and of the arm on each input. */
const INPUTS = Array.from({ length: 11 }, (_, i) => ({ id: `i${i}`, group: String(i % 3), value: { base: 1 + (i % 4), b: 2 + ((i * 7) % 5) } }));

/** This function times some made-up inputs with a clock that only the arms move. So a shard gives the same times as the whole run. */
function timed(inputs: typeof INPUTS, cpu: string): PairedReport {
  let now = 0;
  const report = measureIsolated({
    mode: "process",
    inputs,
    repeats: 3,
    clock: () => now,
    env: { cpu, cores: 4, os: "test", arch: "x64", node: "v0.0.0" },
    context: "local",
    arms: [
      { id: "base", run: (v: { base: number }) => (now += v.base) },
      { id: "b", run: (v: { b: number }) => (now += v.b) },
    ] as never,
  });
  return { ...report, wallMs: 1000 };
}

const shardsOf = (count: number, cpu = (i: number) => `CPU ${i % 2}`): PairedReport[] => Array.from({ length: count }, (_, index) => timed(spreadInputs(INPUTS, { index, count }), cpu(index)));
const IDS = INPUTS.map((i) => i.id);

describe("joinPaired", () => {
  it("gives the statistics of the run without shards, for each count of shards", () => {
    const whole = timed(INPUTS, "CPU 0");
    for (const count of [1, 2, 3, 4, 11]) {
      const { report, missing } = joinPaired(IDS, shardsOf(count));
      expect(missing).toEqual([]);
      expect(report!.inputs.map((i) => i.id)).toEqual(IDS);
      expect(report!.ratios, `${count} shards`).toEqual(whole.ratios);
      expect(report!.noiseFloor).toEqual(whole.noiseFloor);
      expect(report!.wallMs).toBe(1000 * count);
      expect(report!.shards!.reduce((n, s) => n + s.inputs, 0)).toBe(INPUTS.length);
    }
  });

  it("names each CPU model of the shards, in the environment and in the table", () => {
    const { report } = joinPaired(IDS, shardsOf(3));
    expect(report!.env.cpu).toBe("CPU 0 + CPU 1");
    expect(pairedMarkdown(report!)).toContain("over 3 shards: 4 inputs on CPU 0 in 0.0 min; 4 inputs on CPU 1");
  });

  it("names each input of a shard that did not finish, and keeps the results of the other shards", () => {
    const shards = shardsOf(3);
    const { report, missing } = joinPaired(IDS, [shards[0]!, null, shards[2]!]);
    expect(missing).toEqual(["i1", "i4", "i7", "i10"]);
    expect(report!.inputs.map((i) => i.id)).toEqual(["i0", "i2", "i3", "i5", "i6", "i8", "i9"]);
    expect(joinPaired(IDS, [null, null])).toEqual({ report: null, missing: IDS });
  });

  it("refuses shards in the wrong order, a shard with too many inputs, and shards with different settings", () => {
    const shards = shardsOf(3);
    expect(() => joinPaired(IDS, [shards[1]!, shards[0]!, shards[2]!])).toThrow("The input i0 is not at its place in the shard 0/3.");
    expect(() => joinPaired(IDS.slice(0, 9), shards)).toThrow("A shard has more inputs");
    expect(() => joinPaired(IDS, [shards[0]!, { ...shards[1]!, context: "ci" }, shards[2]!])).toThrow("different settings");
  });
});

describe("the count of the shards", () => {
  it("splits the run that stopped at the job limit, and keeps a small run in one job", () => {
    // The gate k66-time: 2025 inputs, 3 arms with the A/A arm, 5 rounds. Jobs 2 and 4 of run 41547217059 stopped at 120 minutes.
    const k66 = pairedShardCount({ inputs: 2025, arms: armCount(["rows", "select-rows-bl"], true), repeats: 5 });
    expect(k66).toBe(4);
    expect((2025 * 3 * 5) / k66).toBeLessThanOrEqual(SHARD_CHILDREN);
    expect(pairedShardCount({ inputs: 250, arms: 4, repeats: 5 })).toBe(1);
    expect(pairedShardCount({ inputs: 3, arms: 9, repeats: 9000 })).toBe(3);
    expect(pairedShardCount({ inputs: 1e6, arms: 9, repeats: 9 })).toBe(MAX_PAIRED_SHARDS);
    expect(armCount(["rows"], false)).toBe(1);
  });

  it("gives one job for each run and shard, and refuses a matrix above the limit", () => {
    expect(pairedCells(2, 1)).toEqual([{ run: 1, shard: "0/1", name: "run1" }, { run: 2, shard: "0/1", name: "run2" }]);
    expect(pairedCells(1, 2).map((c) => [c.shard, c.name])).toEqual([["0/2", "run1.s00"], ["1/2", "run1.s01"]]);
    for (const [runs, shards] of [[0, 1], [10, 1], [1, 0], [1, 33], [1, 1.5], [9, 32]] as const) expect(() => pairedCells(runs, shards), `${runs} ${shards}`).toThrow(RangeError);
  });
});

describe("the commands of the shards", () => {
  const dir = mkdtempSync(join(tmpdir(), "paired-shards-"));
  afterAll(() => rmSync(dir, { recursive: true, force: true }));
  const main = join(import.meta.dirname, "main.ts");
  const setup = ["--corpus", "smoke-v1", "--arms", "rows,shelf-first"];
  const json = (...path: string[]) => JSON.parse(readFileSync(join(dir, ...path), "utf8"));

  it("times two shards and joins them, and a lost shard fails with the names of its inputs", () => {
    const run = (...args: string[]) => execFileSync(process.execPath, ["--no-warnings", main, ...args], { encoding: "utf8" });
    const cells = JSON.parse(run("paired-cells", ...setup, "--repeats", "1", "--shards", "2")) as { shard: string; name: string }[];
    expect(cells.map((c) => c.name)).toEqual(["run1.s00", "run1.s01"]);
    for (const c of cells) run("paired", ...setup, "--prediction", "test", "--mode", "process", "--repeats", "1", "--warmup", "0", "--shard", c.shard, "--out", join(dir, "parts", `p-${c.name}`));
    const joinArgs = ["paired-join", ...setup, "--run", "1", "--shards", "2", "--parts", join(dir, "parts"), "--prefix", "p-"];
    run(...joinArgs, "--out", join(dir, "whole"));
    const whole = json("whole", "paired-time.json") as PairedReport;
    const parts = cells.map((c) => json("parts", `p-${c.name}`, "paired-time.json") as PairedReport);
    expect(whole.inputs.length).toBe(parts[0]!.inputs.length + parts[1]!.inputs.length);
    expect(whole.inputs.slice(0, 2)).toEqual([parts[0]!.inputs[0], parts[1]!.inputs[0]]);
    expect(json("whole", "run.json")).toMatchObject({ corpus: "smoke-v1", shards: 2, inputs: whole.inputs.length });
    expect(json("whole", "run.json")).not.toHaveProperty("shard");

    renameSync(join(dir, "parts", "p-run1.s01"), join(dir, "lost"));
    const lost = spawnSync(process.execPath, ["--no-warnings", main, ...joinArgs, "--out", join(dir, "partial")], { encoding: "utf8" });
    expect(lost.status).toBe(1);
    expect(lost.stdout).toContain(`::error::1 of 2 shards of the run 1 gave no report, so ${parts[1]!.inputs.length} inputs have no result.`);
    expect(json("partial", "run.json").missing).toEqual(parts[1]!.inputs.map((i) => i.id));
    expect(() => json("partial", "paired-time.json")).toThrow("ENOENT");
    expect(json("partial", "paired-time.partial.json").inputs).toHaveLength(parts[0]!.inputs.length);
  }, 60_000);
});
