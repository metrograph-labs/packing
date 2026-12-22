import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// The condition of the job snapshot of site-data.yml (k185). A filter on the event of the weekly run lost the point of
// dispatch 41993720877: it measured for 8 hours, and site-data run 42065611011 skipped it. A point is a measure, whatever started it.

const workflow = (name: string): string => readFileSync(new URL(`../../../.github/workflows/${name}`, import.meta.url), "utf8");
const siteData = workflow("site-data.yml");

/** This function gives the condition of the job snapshot, as one line. */
function snapshotCondition(text: string): string {
  const job = text.slice(text.indexOf("\n  snapshot:\n"));
  const m = /\n {4}if: >-\n((?: {6}.*\n)+)/.exec(job);
  if (m === null) throw new Error("The job snapshot of site-data.yml has no condition `if: >-`.");
  return m[1]!.split("\n").map((line) => line.trim()).filter((line) => line !== "").join(" ");
}

/** This function gives the condition of the job publish. */
function publishCondition(text: string): string {
  const job = text.slice(text.indexOf("\n  publish:\n"));
  const m = /\n {4}if: (?!>)(.*)\n/.exec(job);
  if (m === null) throw new Error("The job publish of site-data.yml has no condition `if:`.");
  return m[1]!;
}

/** One start of the workflow: the ref, the event, and the output of the job snapshot. */
interface Start {
  readonly ref: string;
  readonly event: "workflow_dispatch" | "workflow_run";
  readonly head?: string;
  readonly written?: "true" | "";
}

/**
 * This function tells if a condition of the workflow holds for a start. It knows only the form of the two conditions: comparisons
 * with a text, `&&`, `||` and brackets. Another name or sign throws, so a new form of a condition cannot pass without a read.
 */
function holds(condition: string, start: Start): boolean {
  const values: Readonly<Record<string, string>> = {
    "github.ref": start.ref,
    "github.event_name": start.event,
    "github.event.workflow_run.head_branch": start.head ?? "",
    "github.event.workflow_run.conclusion": "success",
    "github.event.workflow_run.name": "Coverage nightly",
    "needs.snapshot.outputs.written": start.written ?? "",
  };
  let text = condition.replace(/([a-z_.]+) (==|!=) '([^']*)'/g, (_, name: string, op: string, value: string) => {
    const own = values[name];
    if (own === undefined) throw new Error(`The condition reads the unknown name ${name}.`);
    return (own === value) === (op === "==") ? "T" : "F";
  });
  // The brackets and `&&` come before `||`, as in the expressions of GitHub
  for (let last = ""; last !== text; ) {
    last = text;
    text = text.replace(/\(([TF])\)/g, "$1").replace(/([TF]) && ([TF])/g, (_, a: string, b: string) => (a === "T" && b === "T" ? "T" : "F"));
    if (last === text) text = text.replace(/([TF]) \|\| ([TF])/, (_, a: string, b: string) => (a === "T" || b === "T" ? "T" : "F"));
  }
  if (text !== "T" && text !== "F") throw new Error(`The condition has a form that this test does not know: ${text}`);
  return text === "T";
}

/** This function gives the names of the triggers of a workflow: the keys under `on:`. */
function triggersOf(text: string): string[] {
  const block = /\non:\n((?: {2}.*\n|\n)+)/.exec(text)?.[1] ?? "";
  return [...block.matchAll(/^ {2}([a-z_]+):/gm)].map((m) => m[1]!);
}

describe("the condition of the site data job", () => {
  const condition = snapshotCondition(siteData);

  it("takes a manual start, each weekly run on main that was not cancelled, and a cancelled run of the weekly coverage", () => {
    expect(condition).toBe(
      "github.ref == 'refs/heads/main' && (github.event_name == 'workflow_dispatch' || " +
        "(github.event.workflow_run.head_branch == 'main' && " +
        "(github.event.workflow_run.conclusion != 'cancelled' || github.event.workflow_run.name == 'Coverage nightly')))",
    );
  });

  it("takes a cancelled run only when the merge of its grid passed", () => {
    // An arm at its time limit gives the run the end `cancelled`, and the grid of that run is whole. The point of run 42553495678 needed a manual start.
    expect(siteData).toMatch(/if \[ "\$WEEKLY_END" = cancelled \]; then\n.*select\(\.conclusion == "success"\) \| \.name'\)"\n\s+if ! grep -qxF "grid \/ merge" <<<"\$jobs"; then/);
    expect(workflow("coverage-nightly.yml")).toMatch(/\n {2}grid:\n(?: {4}.*\n)*? {4}uses: \.\/\.github\/workflows\/bench\.yml\n/);
    expect(workflow("bench.yml")).toMatch(/\n {2}merge:\n(?! {4}name:)/);
  });

  it("does not filter on the event of the weekly run, so a dispatch gives its point", () => {
    expect(condition).not.toMatch(/workflow_run\.event/);
  });

  it("reads the start of each run and gives it to the coverage point", () => {
    expect(siteData).toMatch(/gh run view "\$run" .*--json status,headBranch,createdAt,event /);
    expect(siteData).toMatch(/node bench\/snapshot\.ts coverage "\$folder" "\$\{origin\[@\]\}" --event "\$event" /);
  });

  it("gives the held-out sample of a coverage run to the coverage point", () => {
    // The point of dispatch 41993720877 lost its read of the whole space, because the step read only the grid artifact (k188).
    // A here-string, not a pipe: with pipefail, an early exit of grep -q can fail the pipe and hide the artifact.
    expect(siteData).toMatch(/artifacts="\$\(gh api --paginate "repos\/\$GITHUB_REPOSITORY\/actions\/runs\/\$run\/artifacts" -q '\.artifacts\[\]\.name'\)"\n/);
    expect(siteData).toMatch(/grep -qxF nightly-held-out <<<"\$artifacts"; then\n {18}gh run download "\$run" -R "\$GITHUB_REPOSITORY" -n nightly-held-out -D "\$RUNNER_TEMP\/held-out\/\$corpus"\n {18}sample_args=\(--sample "\$RUNNER_TEMP\/held-out\/\$corpus"\)\n/);
    expect(siteData).toMatch(/node bench\/snapshot\.ts coverage .* "\$\{sample_args\[@\]\}"\n/);
  });

  it("starts from the two weekly workflows, which start only from the schedule or a dispatch", () => {
    expect(/workflows: \["Coverage nightly", "Site rerun"\]/.test(siteData)).toBe(true);
    for (const name of ["coverage-nightly.yml", "site-rerun.yml"]) expect(triggersOf(workflow(name)).sort(), name).toEqual(["schedule", "workflow_dispatch"]);
  });
});

describe("the refs that can write the served branch", () => {
  const main: Start = { ref: "refs/heads/main", event: "workflow_dispatch", written: "true" };
  const other: Start = { ...main, ref: "refs/heads/some-branch" };

  it("lets main measure and write, from a manual start and from a weekly run", () => {
    for (const start of [main, { ...main, event: "workflow_run", head: "main" } as const]) {
      expect(holds(snapshotCondition(siteData), start)).toBe(true);
      expect(holds(publishCondition(siteData), start)).toBe(true);
    }
  });

  it("stops each of the two jobs on another ref", () => {
    expect(holds(snapshotCondition(siteData), other)).toBe(false);
    expect(holds(publishCondition(siteData), other)).toBe(false);
    expect(holds(snapshotCondition(siteData), { ...main, event: "workflow_run", head: "some-branch" })).toBe(false);
  });

  it("does not write when the run gives no change", () => {
    expect(holds(publishCondition(siteData), { ...main, written: "" })).toBe(false);
  });

  it("finds a job with no limit on the ref", () => {
    const open = "needs.snapshot.outputs.written == 'true'";
    expect(holds(open, other)).toBe(true);
    expect(() => holds("github.actor == 'x'", main)).toThrow(/unknown name/);
    expect(() => holds("always()", main)).toThrow(/does not know/);
    expect(() => publishCondition("jobs:\n  publish:\n    runs-on: ubuntu-latest\n")).toThrow(/no condition/);
  });

  it("is the only workflow that pushes to the branch", () => {
    const folder = new URL("../../../.github/workflows/", import.meta.url);
    const writers = readdirSync(folder).filter((name) => workflow(name).includes("refs/heads/site-data"));
    expect(writers).toEqual(["site-data.yml"]);
  });
});

describe("the reader of the condition", () => {
  it("finds the old filter on the event", () => {
    const old = [
      "jobs:",
      "  snapshot:",
      "    if: >-",
      "      github.ref == 'refs/heads/main' && (github.event_name == 'workflow_dispatch' ||",
      "      (github.event.workflow_run.event == 'schedule' && github.event.workflow_run.conclusion != 'cancelled'))",
      "    runs-on: ubuntu-latest",
      "",
    ].join("\n");
    expect(snapshotCondition(old)).toMatch(/workflow_run\.event == 'schedule'/);
  });

  it("refuses a job with no condition", () => {
    expect(() => snapshotCondition("jobs:\n  snapshot:\n    runs-on: ubuntu-latest\n")).toThrow(/no condition/);
  });
});
