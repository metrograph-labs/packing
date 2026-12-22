// The rule of the overlay of the branch `site-data`. A file of the branch replaces the file of `main` only if its own record is later.
// A trend keeps the points of both sides, so a file that lost points gets them back.
// The data gate (`data-gate.ts`) stays necessary, because a later file of the branch can still lack a new field.

/** The time of a record: the start date of its latest run, and the run id for two runs of one day. */
export interface RecordTime {
  readonly date: string;
  readonly run: number;
}

/** The files that the overlay writes with their text, one line for each file of the branch, and the faults. */
export interface OverlayChoices {
  readonly take: ReadonlyMap<string, string>;
  readonly lines: readonly string[];
  readonly faults: readonly string[];
}

const DAY = /^\d{4}-\d{2}-\d{2}$/;

const parsed = (text: string): unknown => {
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return undefined;
  }
};

/** This function tells if `a` comes after `b`. Equal times do not. */
export function isLater(a: RecordTime, b: RecordTime): boolean {
  return a.date === b.date ? a.run > b.run : a.date > b.date;
}

/**
 * This function gives the time of the latest run in the field `origin` of a data file. A run with no id has the id 0.
 * The result is `undefined` for a file with no origin, with a date that does not read, or with text that is not JSON.
 */
export function timeOfRecord(text: string): RecordTime | undefined {
  const origin = (parsed(text) as { origin?: unknown } | null | undefined)?.origin;
  if (!Array.isArray(origin) || origin.length === 0) return undefined;
  let latest: RecordTime | undefined;
  for (const entry of origin as ({ date?: unknown; run?: unknown } | null)[]) {
    const date = entry?.date;
    const run = entry?.run;
    if (typeof date !== "string" || !DAY.test(date) || Number.isNaN(Date.parse(date))) return undefined;
    if (run !== null && typeof run !== "number") return undefined;
    const time = { date, run: run ?? 0 };
    if (latest === undefined || isLater(time, latest)) latest = time;
  }
  return latest;
}

/** One point of a trend, as the overlay reads it: its date, its run and its corpus. */
interface TrendPoint {
  readonly date: string;
  readonly run: number | null;
  readonly corpus: string;
}

const pointsOf = (text: string): readonly TrendPoint[] | undefined => {
  const trend = (parsed(text) as { trend?: unknown } | null | undefined)?.trend;
  return Array.isArray(trend) ? (trend as TrendPoint[]) : undefined;
};

/** A run gives one point. A point with no run counts by its date and its corpus. */
const pointKey = (p: TrendPoint): string => (p.run === null || p.run === undefined ? `${p.date} ${p.corpus}` : `${p.run}`);

/**
 * This function adds to the trend of `text` each point that only the trend of `other` has, in the order of the snapshot.
 * Each side can hold a point that the other side lost, so the choice of a file does not drop a point.
 * The result is `text` itself when it lacks no point, or when a file has no trend.
 */
export function withPointsOf(text: string, other: string): { readonly text: string; readonly added: number } {
  const own = pointsOf(text);
  const have = new Set(own?.map(pointKey));
  const missing = own === undefined ? [] : (pointsOf(other) ?? []).filter((p) => !have.has(pointKey(p)));
  if (own === undefined || missing.length === 0) return { text, added: 0 };
  const trend = [...own, ...missing].sort((a, b) => a.date.localeCompare(b.date) || a.corpus.localeCompare(b.corpus) || (a.run ?? 0) - (b.run ?? 0));
  return { text: `${JSON.stringify({ ...(parsed(text) as object), trend })}\n`, added: missing.length };
}

const words = (time: RecordTime): string => `run ${time.run} of ${time.date}`;
const pointWords = (added: number, side: string): string => (added === 0 ? "" : ` Points of the trend that only ${side} has: ${added}.`);

/**
 * This function applies the rule to the files of the branch and the files of `main`. A tie goes to `main`.
 * The trend of the chosen file gets the points that only the other side has.
 */
export function overlayChoices(branch: ReadonlyMap<string, string>, main: ReadonlyMap<string, string>): OverlayChoices {
  const take = new Map<string, string>();
  const lines: string[] = [];
  const faults: string[] = [];
  for (const [file, text] of [...branch].sort(([a], [b]) => a.localeCompare(b))) {
    const time = timeOfRecord(text);
    if (time === undefined) {
      faults.push(`${file}: the file of the branch has no readable time in its origin.`);
      continue;
    }
    const own = main.get(file);
    if (own === undefined) {
      take.set(file, text);
      lines.push(`${file}: from the branch, ${words(time)}. The file is not on main.`);
      continue;
    }
    const mainTime = timeOfRecord(own);
    if (mainTime === undefined) {
      faults.push(`${file}: the file of main has no readable time in its origin.`);
    } else if (isLater(time, mainTime)) {
      const joined = withPointsOf(text, own);
      take.set(file, joined.text);
      lines.push(`${file}: from the branch, ${words(time)} is later than ${words(mainTime)} on main.${pointWords(joined.added, "main")}`);
    } else {
      const joined = withPointsOf(own, text);
      if (joined.added > 0) take.set(file, joined.text);
      lines.push(`${file}: from main, ${words(mainTime)}. The branch has ${words(time)}.${pointWords(joined.added, "the branch")}`);
    }
  }
  return { take, lines, faults };
}

// The read of the branch. A fetch that fails is not a branch that does not exist. One refused fetch read as "no branch", and
// the job then wrote the coverage trend from the 4 points of `main`. The 9 points that only the branch had were gone.

/** The result of one git command: its exit code and its output. */
export interface GitResult {
  readonly status: number | null;
  readonly stdout: string;
  readonly stderr: string;
}

/** The inputs of `readDataBranch`: the git command, the wait between two tries, and the count of tries. */
export interface DataBranchOptions {
  readonly git: (args: readonly string[]) => GitResult;
  readonly wait: (ms: number) => Promise<void>;
  readonly tries?: number;
}

/** The files of the branch by name, or `undefined` when the remote has no such branch. */
export type DataBranch = ReadonlyMap<string, string> | undefined;

const BRANCH = "site-data";

/** The exit code of `git ls-remote --exit-code` when the remote answers and has no such ref. */
const NO_REF = 2;

/**
 * This function reads the files of the branch `site-data` of the remote `origin`. Only an answer of the remote gives "no branch".
 * A command that fails gets more tries, and the last failure is an error. Thus no build starts from the older files of `main`.
 */
export async function readDataBranch(options: DataBranchOptions): Promise<DataBranch> {
  const tries = options.tries ?? 4;
  const ref = `refs/heads/${BRANCH}`;
  let fault = "";
  for (let i = 0; i < tries; i++) {
    if (i > 0) await options.wait(5000 * 2 ** (i - 1));
    const heads = options.git(["ls-remote", "--exit-code", "origin", ref]);
    if (heads.status === NO_REF) return undefined;
    const done = heads.status === 0 ? options.git(["fetch", "-q", "origin", ref]) : heads;
    if (done.status === 0) return filesOf(options.git);
    fault = done.stderr.trim();
  }
  throw new Error(`The branch ${BRANCH} did not read in ${tries} tries: ${fault}`);
}

/** This function gives the text of each file at the root of the fetched branch. */
function filesOf(git: DataBranchOptions["git"]): Map<string, string> {
  const read = (args: readonly string[]): string => {
    const done = git(args);
    if (done.status !== 0) throw new Error(`git ${args.join(" ")} failed: ${done.stderr.trim()}`);
    return done.stdout;
  };
  const names = read(["ls-tree", "-z", "--name-only", "FETCH_HEAD"]).split("\0").filter((name) => name !== "");
  return new Map(names.map((name) => [name, read(["show", `FETCH_HEAD:${name}`])]));
}
