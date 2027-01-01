// The commands of docs/BENCH.md that start a workflow. A person copies them, and a wrong input fails only on GitHub.
// This file compares each command with the inputs of its workflow, and with the predictions, the corpora and the gates of the repository.
import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { strategyIds } from "./run.ts";

const ROOT = new URL("../../../", import.meta.url);
const text = (path: string): string => readFileSync(new URL(path, ROOT), "utf8");
const predictions = text("packages/packing/bench/predictions.jsonl")
  .split("\n")
  .filter((line) => line !== "")
  .map((line) => JSON.parse(line) as { id: string; set: string });

/** One command `gh workflow run`, with its inputs in the order of the text. */
interface Dispatch {
  readonly workflow: string;
  readonly inputs: ReadonlyMap<string, string>;
}

/** An input of a workflow: a required input with no default needs a value, and a choice has its options. A boolean has the options true and false. */
interface Input {
  readonly needed: boolean;
  readonly options: readonly string[] | undefined;
}

/** This function gives each dispatch command of a document. */
function dispatchesOf(doc: string): Dispatch[] {
  return [...doc.matchAll(/^gh workflow run (\S+\.yml)(.*)$/gm)].map((m) => ({
    workflow: m[1]!,
    inputs: new Map([...m[2]!.matchAll(/ -f ([\w-]+)=(\S+)/g)].map((f) => [f[1]!, f[2]!])),
  }));
}

/** This function gives the inputs of the block `workflow_dispatch` of a workflow. */
function inputsOf(workflow: string): Map<string, Input> {
  const block = /^ {2}workflow_dispatch:\n {4}inputs:\n((?: {6}.*\n|\n)+)/m.exec(workflow)?.[1] ?? "";
  return new Map(
    [...block.matchAll(/^ {6}([\w-]+):\n((?: {8}.*\n|\n)*)/gm)].map((m) => {
      const options = /^ {8}options: \[(.+)\]$/m.exec(m[2]!)?.[1];
      return [
        m[1]!,
        {
          needed: /^ {8}required: true$/m.test(m[2]!) && !/^ {8}default:/m.test(m[2]!),
          options: /^ {8}type: boolean$/m.test(m[2]!) ? ["true", "false"] : options?.split(",").map((o) => o.trim().replaceAll('"', "")),
        },
      ];
    }),
  );
}

/** This function gives the faults of a command. A value in angle brackets is a place for the value of a person. */
function faultsOf(d: Dispatch): string[] {
  const path = `.github/workflows/${d.workflow}`;
  if (!existsSync(new URL(path, ROOT))) return [`${d.workflow} does not exist`];
  const known = inputsOf(text(path));
  const faults = [...known].filter(([name, input]) => input.needed && !d.inputs.has(name)).map(([name]) => `${d.workflow} needs the input ${name}`);
  for (const [name, value] of d.inputs) {
    const input = known.get(name);
    if (input === undefined) faults.push(`${d.workflow} has no input ${name}`);
    else if (!value.startsWith("<") && input.options !== undefined && !input.options.includes(value)) faults.push(`${name} of ${d.workflow} does not take ${value}`);
  }
  const value = (name: string): string | undefined => (d.inputs.get(name)?.startsWith("<") === true ? undefined : d.inputs.get(name));
  const corpus = value("corpus");
  const gate = value("gate");
  const prediction = value("prediction");
  if (corpus !== undefined && !existsSync(new URL(`packages/packing/bench/corpora/${corpus}.json`, ROOT))) faults.push(`the corpus ${corpus} does not exist`);
  if (gate !== undefined && !existsSync(new URL(`packages/packing/bench/gates/${gate}.json`, ROOT))) faults.push(`the gate ${gate} does not exist`);
  if (prediction !== undefined && !predictions.some((p) => p.id === prediction && p.set === corpus)) faults.push(`no prediction ${prediction} has the corpus ${String(corpus)}`);
  return faults;
}

const commands = dispatchesOf(text("docs/BENCH.md"));

describe("the dispatch commands of docs/BENCH.md", () => {
  it("have only inputs that their workflow takes, with a prediction, a corpus and a gate of the repository", () => {
    expect(commands.length).toBeGreaterThanOrEqual(10);
    for (const c of commands) expect(faultsOf(c), `${c.workflow} ${[...c.inputs].join(" ")}`).toEqual([]);
  });

  it("have the run of the ladder with each entry, 5 repeats and the memory", () => {
    const ladder = commands.find((c) => c.inputs.get("prediction") === "p-2026-12-24-ladder-heap");
    expect(ladder?.workflow).toBe("bench.yml");
    expect(Object.fromEntries(ladder!.inputs)).toMatchObject({ corpus: "pack-worst-v1", strategies: "all", repeats: "5", sample: "0", budget: "true", heap: "true" });
    // A kept run with fewer entries than the last one does not replace it
    const kept = JSON.parse(text("packages/packing/bench/fixtures/ladder-count.json")) as { cpus: Record<string, unknown> };
    expect(strategyIds("all")).toEqual(expect.arrayContaining(Object.keys(kept.cpus)));
  });

  it("have the 5 runs of the time limit of select-rows-bl", () => {
    const runs = commands.find((c) => c.inputs.get("gate") === "k66-time");
    expect(Object.fromEntries(runs!.inputs)).toMatchObject({ mode: "fresh", runs: "5", prediction: "p-2026-12-29-select-rows-mirrored" });
  });
});

describe("the check of a dispatch command", () => {
  const faults = (command: string): string[] => faultsOf(dispatchesOf(command)[0]!);

  it("names each fault", () => {
    expect(faults("gh workflow run none.yml -f a=b")).toEqual(["none.yml does not exist"]);
    expect(faults("gh workflow run bench.yml -f corpus=smoke-v1")).toEqual(["bench.yml needs the input prediction"]);
    expect(faults("gh workflow run bench.yml -f prediction=<id> -f heaps=true")).toEqual(["bench.yml has no input heaps"]);
    expect(faults("gh workflow run bench.yml -f prediction=<id> -f heap=yes")).toEqual(["heap of bench.yml does not take yes"]);
    expect(faults("gh workflow run bench.yml -f prediction=<id> -f corpus=pack-none-v1")).toEqual(["the corpus pack-none-v1 does not exist"]);
    expect(faults("gh workflow run bench.yml -f prediction=p-2026-12-24-ladder-heap -f corpus=smoke-v1")).toEqual(["no prediction p-2026-12-24-ladder-heap has the corpus smoke-v1"]);
    expect(faults("gh workflow run paired-time.yml -f arms=rows -f prediction=<id> -f mode=slow -f gate=none")).toEqual(["mode of paired-time.yml does not take slow", "the gate none does not exist"]);
  });
});
