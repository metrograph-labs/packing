/**
 * The registry of the corpora of the site: `site-corpora.json`. Each row has a corpus and the steps that write its files.
 * The workflow `site-data.yml` reads the list and the steps from this script. Thus a new corpus needs a row, and the workflow stays.
 *
 *   node bench/site-corpora.ts list [--with <step>]   the corpora, one on each line. With `--with`, only the corpora that have the step.
 *   node bench/site-corpora.ts steps <corpus>         the steps of a corpus, one on each line
 *
 * Both commands take `--registry <file>`. The manifests are in the folder `corpora` next to that file.
 * The count of the entries gets a row for each corpus, so that row is not a step.
 * A corpus with no row stops the script, and so does a row with no manifest.
 */
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";

/** The schema of the registry. */
export const SITE_CORPORA_SCHEMA = "site-corpora/1";

/**
 * The steps that a corpus can have. `train` and `test` give the run to the table of the selector.
 * Each other step is a command of `bench/snapshot.ts`, and `gaps` has its measure after a space.
 */
export const SITE_STEPS = ["strategies", "gaps pack.gap", "gaps pack.gapToOpt", "coverage", "coverage-line", "train", "test"] as const;
export type SiteStep = (typeof SITE_STEPS)[number];

/** One corpus of the site. */
export interface SiteCorpus {
  readonly corpus: string;
  /** The steps, in the order of the workflow. An empty list gives only the row in the count of the entries. */
  readonly steps: readonly SiteStep[];
}

/** The committed registry. */
export const SITE_CORPORA_FILE: string = join(import.meta.dirname, "site-corpora.json");

const isStep = (step: unknown): step is SiteStep => SITE_STEPS.includes(step as SiteStep);

/** This function reads a registry. It throws on a wrong name, an unknown step, a second row of a corpus, and a corpus with no manifest. */
export function readSiteCorpora(file: string = SITE_CORPORA_FILE): readonly SiteCorpus[] {
  const registry = JSON.parse(readFileSync(file, "utf8")) as { schema?: unknown; corpora?: unknown };
  if (registry.schema !== SITE_CORPORA_SCHEMA) throw new Error(`The registry of the site corpora needs the schema ${SITE_CORPORA_SCHEMA}, not ${String(registry.schema)}.`);
  if (!Array.isArray(registry.corpora) || registry.corpora.length === 0) throw new Error("The registry of the site corpora needs one row or more.");
  const seen = new Set<string>();
  for (const { corpus, steps } of registry.corpora as readonly Partial<Record<keyof SiteCorpus, unknown>>[]) {
    // The workflow puts the name into the name of a file and of an artifact
    if (typeof corpus !== "string" || !/^[a-z0-9][a-z0-9.-]*$/.test(corpus)) throw new Error(`The name ${JSON.stringify(corpus)} is not the name of a corpus.`);
    if (seen.has(corpus)) throw new Error(`The corpus ${corpus} has two rows.`);
    seen.add(corpus);
    if (!Array.isArray(steps)) throw new Error(`The corpus ${corpus} needs the list steps.`);
    const unknown = steps.find((step) => !isStep(step));
    if (unknown !== undefined) throw new Error(`The corpus ${corpus} has the unknown step ${JSON.stringify(unknown)}. The steps are ${SITE_STEPS.join(", ")}.`);
    if (!existsSync(join(dirname(file), "corpora", `${corpus}.json`))) throw new Error(`The corpus ${corpus} has no manifest corpora/${corpus}.json.`);
  }
  return registry.corpora as readonly SiteCorpus[];
}

/** This function gives the lines of a command: the corpora of `list`, or the steps of a corpus. */
export function siteCorporaLines(argv: readonly string[]): readonly string[] {
  const option = (name: string): string | undefined => {
    const at = argv.indexOf(name);
    if (at < 0) return undefined;
    const value = argv[at + 1];
    if (value === undefined) throw new Error(`The option ${name} needs a value.`);
    return value;
  };
  const rows = readSiteCorpora(option("--registry"));
  if (argv[0] === "list") {
    const step = option("--with");
    if (step !== undefined && !isStep(step)) throw new Error(`The step ${step} is not one of ${SITE_STEPS.join(", ")}.`);
    return rows.filter((row) => step === undefined || row.steps.includes(step)).map((row) => row.corpus);
  }
  if (argv[0] === "steps") {
    const row = rows.find((r) => r.corpus === argv[1]);
    if (row === undefined) throw new Error(`The corpus ${argv[1] ?? ""} has no file of the site. A row of bench/site-corpora.json gives it one.`);
    return row.steps;
  }
  throw new Error("The script needs the command list or steps.");
}

if (process.argv[1]?.endsWith("site-corpora.ts") === true) for (const line of siteCorporaLines(process.argv.slice(2))) console.log(line);
