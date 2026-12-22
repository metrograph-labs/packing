/**
 * The cost of a run before it starts (roadmap item k207). `runCost` of `rigor-bench` gives the minutes of each job on each CPU model.
 * This file gives it the cells that the runner measures, the calls of one pair, the budgets and the times of the records of earlier runs.
 *
 * `docs/BENCH.md` ("The cost of a run") tells how to read the result. A cost claim of a document or a pull request comes from here.
 */
import { corpus, unsupportedOf } from "@mark1russell7/packing";
import { runCost, type CostCells, type CostProbe, type RunCost } from "@mark1russell7/rigor-bench";
import { PAIR_MS, SLOW_PACK_MS, SMALL_ITEMS, SMALL_PAIR_MS } from "./budget.ts";
import { benchEntry, benchStrategy } from "./controls.ts";
import { DEFAULT_REPEATS, DEFAULT_WARMUP, isMeasured, type BenchCorpus, type BenchRecord } from "./run.ts";

/** The packs of each pair apart from the warm-up and the timed runs: 2 for determinism, and 1 with the next seed. */
export const FIXED_PACKS = 3;

/** Half of the smallest step of `ms` in a record. A record rounds a shorter time to 0, and a probe needs a time above 0. */
export const SHORT_MS = 0.0005;

/** The options of the cost of a run of a corpus. */
export interface CorpusCostOptions {
  /** The timed passes of each pair. The default is `DEFAULT_REPEATS`. */
  readonly repeats?: number;
  /** The warm-up passes of each pair. The default is `DEFAULT_WARMUP`. */
  readonly warmup?: number;
  /** The value `true` applies the rules of `--budget`: the wall budget of a pair, the single timed run of a slow pair and the stop after 2 overruns. */
  readonly budget?: boolean;
  /** The value `true` counts the passes of the arm of `--baseline`. */
  readonly baseline?: boolean;
  /** The minutes of the bench step for each minute of packs, from an earlier run. The default is 1. */
  readonly overhead?: number;
  /** The minutes of each job that do not change with its pairs, for example the installation. The default is 0. */
  readonly jobMinutes?: number;
}

/** This function gives the packs of one pair. A `slow` pair has 1 timed run and no warm-up. */
export function packsOfPair(options: Pick<CorpusCostOptions, "repeats" | "warmup" | "baseline"> = {}, slow = false): number {
  const passes = slow ? 1 : (options.warmup ?? DEFAULT_WARMUP) + (options.repeats ?? DEFAULT_REPEATS);
  // The baseline packs one time to find out if it takes the input, and then one time for each pass
  return FIXED_PACKS + passes + (options.baseline === true ? passes + 1 : 0);
}

/**
 * This function gives the pairs that a run of a corpus measures, by the entry and the size of the input.
 *
 * - An entry that does not support the cell of an input gives a skipped record at no cost, so that pair is not in the list.
 * - A pair of `refused` is not in the list. `refusedPairs` reads these pairs from the records of an earlier run of the corpus.
 * - The size is the count of the boxes and the obstacles, as `nodes` of a record.
 */
export function corpusCells(c: BenchCorpus, ids: readonly string[], refused: ReadonlySet<string> = new Set()): CostCells[] {
  const { manifest, inputs } = corpus(c.corpus, c.specs);
  const chained = new Set(inputs.flatMap((file) => (file.base === undefined ? [] : [file.id, file.base])));
  const out: CostCells[] = [];
  for (const id of ids) {
    const { supports } = benchStrategy(benchEntry(id).strategy);
    const counts = new Map<number, number>();
    for (const [index, file] of inputs.entries()) {
      const cell = manifest.inputs[index]!.cell;
      const incremental = chained.has(file.id) && supports.mode.includes("incremental");
      if (unsupportedOf(supports, incremental ? { ...cell, mode: "incremental" } : cell) !== undefined || refused.has(pairKey(id, file.id))) continue;
      const size = file.boxes.length + (file.obstacles?.length ?? 0);
      counts.set(size, (counts.get(size) ?? 0) + 1);
    }
    for (const [size, cells] of [...counts].sort((a, b) => a[0] - b[0])) out.push({ job: id, size, cells });
  }
  return out;
}

const pairKey = (strategy: string, input: string): string => `${strategy}|${input}`;

/** This function gives the pairs that a strategy refused in the records, for `corpusCells`. A pair that a budget stopped is not one of them. */
export function refusedPairs(records: readonly BenchRecord[]): Set<string> {
  return new Set(records.filter((r) => r.skipped?.startsWith("unsupported") === true || r.skipped?.startsWith("refused") === true).map((r) => pairKey(r.strategy, r.input)));
}

/** This function gives the probes of the measured records: the time of one pack at the size of its input, on the CPU model of its runner. */
export function probesOf(records: readonly BenchRecord[]): CostProbe[] {
  return records.filter(isMeasured).map((r) => ({ job: r.strategy, size: r.nodes, model: r.env.cpu, ms: Math.max(r.ms, SHORT_MS) }));
}

/** The cost of a run of a corpus, with the count of its pairs. */
export interface CorpusCost {
  readonly corpus: string;
  /** The pairs of the entries and the inputs that the run measures. */
  readonly pairs: number;
  /** All the pairs of the entries and the inputs, with the skipped ones. */
  readonly allPairs: number;
  readonly cost: RunCost;
}

/**
 * This function gives the cost of a run of a corpus from the records of earlier runs. Each entry is one job, as in `bench.yml`.
 * An entry with no measured record on a CPU model is in `missing` of that model, and its minutes are not in the sum.
 */
export function corpusRunCost(c: BenchCorpus, ids: readonly string[], records: readonly BenchRecord[], options: CorpusCostOptions = {}): CorpusCost {
  const cells = corpusCells(c, ids, refusedPairs(records));
  const wanted = new Set(ids);
  const probes = probesOf(records).filter((p) => wanted.has(p.job));
  if (probes.length === 0) throw new RangeError("The cost of a run needs a measured record of one of its entries.");
  const arms = options.baseline === true ? 2 : 1;
  const cost = runCost(cells, probes, {
    calls: packsOfPair(options),
    ...(options.budget === true
      ? {
          slow: { ms: SLOW_PACK_MS, calls: packsOfPair(options, true) },
          budgets: [
            { upTo: SMALL_ITEMS, ms: arms * SMALL_PAIR_MS },
            { upTo: Number.MAX_SAFE_INTEGER, ms: arms * PAIR_MS },
          ],
        }
      : {}),
    ...(options.overhead === undefined ? {} : { overhead: options.overhead }),
    ...(options.jobMinutes === undefined ? {} : { jobMinutes: options.jobMinutes }),
  });
  return { corpus: c.corpus, pairs: cells.reduce((sum, x) => sum + x.cells, 0), allPairs: ids.length * corpus(c.corpus, c.specs).inputs.length, cost };
}

/** This function gives minutes as text, with 1 digit after the point below 10 minutes. */
const minutesText = (minutes: number): string => (minutes < 10 ? minutes.toFixed(1) : String(Math.round(minutes)));

/** This function gives the Markdown text of a cost: a table by CPU model, the longest jobs, and each limit of the read. */
export function runCostMarkdown({ corpus: name, pairs, allPairs, cost }: CorpusCost): string {
  const lines = [
    `## The cost of a run of \`${name}\``,
    "",
    `The run measures ${pairs} of ${allPairs} pairs. The other pairs are skipped at no cost.`,
    "",
    "| CPU model | Job minutes | Longest job | Its minutes | Jobs that stop early | Jobs with no probe |",
    "|---|---:|---|---:|---:|---:|",
  ];
  for (const m of cost.models) {
    const longest = m.jobs.toSorted((a, b) => b.minutes - a.minutes)[0];
    lines.push(
      `| ${m.model} | ${minutesText(m.minutes)} | ${longest === undefined ? "none" : `\`${longest.job}\``} | ${longest === undefined ? "0.0" : minutesText(longest.minutes)} | ${m.jobs.filter((j) => j.stopsAt !== undefined).length} | ${m.missing.length} |`,
    );
  }
  lines.push("");
  if (cost.low === undefined || cost.high === undefined) lines.push("- No CPU model has a probe of each entry. Thus each sum is a lower limit of the job minutes.");
  else lines.push(`- The run takes from ${minutesText(cost.low)} to ${minutesText(cost.high)} job minutes, over the CPU models with a probe of each entry.`);
  const far = new Set(cost.models.flatMap((m) => m.jobs.filter((j) => j.extrapolated.length > 0).map((j) => j.job)));
  if (far.size > 0) lines.push(`- ${far.size} entries have a size outside the sizes of their probes: ${[...far].sort().map((id) => `\`${id}\``).join(", ")}. Their minutes are extrapolated.`);
  return `${lines.join("\n")}\n`;
}
