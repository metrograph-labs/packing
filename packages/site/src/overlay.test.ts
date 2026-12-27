import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";
import { isLater, originTime } from "@mark1russell7/site-pages/served-data";
import { overlayChoices, readDataBranch, withPointsOf, type GitResult } from "./overlay.ts";

const KNOWN = "gaps-pack-known-v1.json";
const known = readFileSync(new URL(`../data/${KNOWN}`, import.meta.url), "utf8");

/** This function gives the known file of `main` with no field `atMargin` and the same origin: the old file of the branch. */
function oldKnown(): string {
  const value = JSON.parse(known) as { strategies: { cells: { atMargin?: unknown }[] }[] };
  for (const s of value.strategies) for (const c of s.cells) delete c.atMargin;
  return JSON.stringify(value);
}

const record = (...origin: unknown[]): string => JSON.stringify({ origin });
const at = (date: string, run: number | null): { date: string; run: number | null } => ({ date, run });

describe("the time of a record", () => {
  it("reads the latest run of the origin", () => {
    expect(originTime(record(at("2026-10-28", 5), at("2026-10-28", 9), at("2026-10-27", 12)))).toEqual({ date: "2026-10-28", run: 9 });
    expect(originTime(record(at("2026-10-28", null)))).toEqual({ date: "2026-10-28", run: 0 });
  });

  it.each([
    ["no origin", "{}"],
    ["an empty origin", record()],
    ["an origin that is not a list", '{"origin":"2026-10-28"}'],
    ["no date", record({ run: 1 })],
    ["a date that does not read", record(at("2026-13-45", 1))],
    ["a time in place of a day", record(at("2026-10-28T10:00:00Z", 1))],
    ["a run that is text", record({ date: "2026-10-28", run: "1" })],
    ["a null entry", record(null)],
    ["JSON that is null", "null"],
    ["text that is not JSON", "{"],
  ])("does not read %s", (_name, text) => {
    expect(originTime(text)).toBeUndefined();
  });

  it("reads an entry with no run as the run 0, so it does not replace a record of the same day", () => {
    const bare = record({ date: "2026-10-28" });
    expect(originTime(bare)).toEqual({ date: "2026-10-28", run: 0 });
    expect(overlayChoices(new Map([["a.json", bare]]), new Map([["a.json", record(at("2026-10-28", 5))]])).take.size).toBe(0);
  });

  it("orders by the date, then by the run, and equal times are not later", () => {
    expect(isLater({ date: "2026-11-05", run: 1 }, { date: "2026-10-28", run: 9 })).toBe(true);
    expect(isLater({ date: "2026-10-28", run: 9 }, { date: "2026-10-28", run: 5 })).toBe(true);
    expect(isLater({ date: "2026-10-28", run: 5 }, { date: "2026-10-28", run: 5 })).toBe(false);
    expect(isLater({ date: "2026-10-27", run: 9 }, { date: "2026-10-28", run: 5 })).toBe(false);
  });
});

describe("the choice of each file", () => {
  const one = (branch: string, main?: string): ReturnType<typeof overlayChoices> =>
    overlayChoices(new Map([["a.json", branch]]), new Map(main === undefined ? [] : [["a.json", main]]));

  it("serves the file of main on a tie: the old known file has the same run and no margin", () => {
    expect(oldKnown()).not.toContain("atMargin");
    expect(originTime(oldKnown())).toEqual(originTime(known));
    const choices = overlayChoices(new Map([[KNOWN, oldKnown()]]), new Map([[KNOWN, known]]));
    expect(choices.take.size).toBe(0);
    expect(choices.faults).toEqual([]);
    expect(choices.lines[0]).toContain(`${KNOWN}: from main`);
  });

  it("takes a later file of the branch, by the date and by the run of one day", () => {
    expect(one(record(at("2026-11-05", 1)), record(at("2026-10-28", 9))).take.keys().toArray()).toEqual(["a.json"]);
    expect(one(record(at("2026-10-28", 9)), record(at("2026-10-28", 5))).take.keys().toArray()).toEqual(["a.json"]);
  });

  it("keeps a file of main that is later", () => {
    expect(one(record(at("2026-10-28", 5)), record(at("2026-11-05", 1))).take.size).toBe(0);
  });

  it("takes a file of the branch that is not on main", () => {
    expect(one(record(at("2026-10-28", 5))).take.keys().toArray()).toEqual(["a.json"]);
  });

  it("names the file and its side when a time does not read, and takes nothing of it", () => {
    const good = record(at("2026-10-28", 5));
    expect(one("{", good)).toMatchObject({ take: new Map(), faults: ["a.json: the file of the branch has no readable time in its origin."] });
    expect(one(good, "{}")).toMatchObject({ take: new Map(), faults: ["a.json: the file of main has no readable time in its origin."] });
  });

  it("does not read a later file as a pass of the data gate: a later file can lack a field", () => {
    const later = JSON.parse(oldKnown()) as { origin: { run: number; date: string }[] };
    later.origin[0]!.date = "2027-01-01";
    const choices = overlayChoices(new Map([[KNOWN, JSON.stringify(later)]]), new Map([[KNOWN, known]]));
    expect([...choices.take.keys()]).toEqual([KNOWN]);
  });

  it("gives one line for each file of the branch, in name order", () => {
    const good = record(at("2026-10-28", 5));
    const choices = overlayChoices(new Map([["b.json", good], ["a.json", good]]), new Map([["b.json", good]]));
    expect(choices.lines.map((l) => l.split(":")[0])).toEqual(["a.json", "b.json"]);
  });
});

describe("the points of a trend", () => {
  const point = (date: string, run: number | null): { date: string; run: number | null; corpus: string } => ({ date, run, corpus: "c" });
  const file = (last: ReturnType<typeof at>, ...trend: unknown[]): string => JSON.stringify({ origin: [last], latest: last, trend });
  const runs = (text: string | undefined): unknown[] => (JSON.parse(text!) as { trend: { run: unknown }[] }).trend.map((p) => p.run);
  const [a, b, c] = [point("2026-11-05", 1), point("2026-11-09", 2), point("2026-12-21", 3)];

  it("gives a later file of the branch the points that only main has, in the order of the dates", () => {
    const choices = overlayChoices(new Map([["t.json", file(at("2026-12-21", 3), a, c)]]), new Map([["t.json", file(at("2026-11-09", 2), a, b)]]));
    expect(runs(choices.take.get("t.json"))).toEqual([1, 2, 3]);
    expect(JSON.parse(choices.take.get("t.json")!)).toMatchObject({ latest: { run: 3 } });
    expect(choices.lines[0]).toMatch(/only main has: 1\.$/);
  });

  it("gives a later file of main the points that only the branch has", () => {
    const choices = overlayChoices(new Map([["t.json", file(at("2026-11-09", 2), a, b)]]), new Map([["t.json", file(at("2026-12-21", 3), a, c)]]));
    expect(runs(choices.take.get("t.json"))).toEqual([1, 2, 3]);
    expect(JSON.parse(choices.take.get("t.json")!)).toMatchObject({ latest: { run: 3 } });
  });

  it("keeps the point of the chosen file for a run of both, and keeps its text when no point lacks", () => {
    const text = file(at("2026-12-21", 3), { ...a, mark: "own" }, c);
    expect(withPointsOf(text, file(at("2026-11-05", 1), { ...a, mark: "other" }))).toEqual({ text, added: 0 });
  });

  it("counts a point with no run by its date and corpus, and changes no file without a trend", () => {
    const old = point("2026-10-28", null);
    expect(withPointsOf(file(at("2026-12-21", 3), old, c), file(at("2026-10-28", null), old)).added).toBe(0);
    expect(runs(withPointsOf(file(at("2026-12-21", 3), c), file(at("2026-10-28", null), old)).text)).toEqual([null, 3]);
    expect(withPointsOf("{}", file(at("2026-11-05", 1), a))).toEqual({ text: "{}", added: 0 });
  });
});

describe("the read of the branch", () => {
  const ok = (stdout = ""): GitResult => ({ status: 0, stdout, stderr: "" });
  const refused: GitResult = { status: 128, stdout: "", stderr: "fatal: unable to access: The requested URL returned error: 403" };
  /** This function gives a git that answers `fetch` and `ls-remote` from the lists, and the waits of the read. */
  const remote = (heads: GitResult[], fetches: GitResult[]): { git: (args: readonly string[]) => GitResult; waits: number[]; wait: (ms: number) => Promise<void> } => {
    const waits: number[] = [];
    const git = (args: readonly string[]): GitResult => {
      if (args[0] === "ls-remote") return heads.shift()!;
      if (args[0] === "fetch") return fetches.shift()!;
      return args[0] === "ls-tree" ? ok("a.json\0b.json\0") : ok(`text of ${args[1]}`);
    };
    return { git, waits, wait: async (ms) => { waits.push(ms); } };
  };

  it("reads each file after a refused fetch, so one 403 does not hide the branch", async () => {
    const r = remote([ok("x"), ok("x")], [refused, ok()]);
    expect(await readDataBranch(r)).toEqual(new Map([["a.json", "text of FETCH_HEAD:a.json"], ["b.json", "text of FETCH_HEAD:b.json"]]));
    expect(r.waits).toEqual([5000]);
  });

  it("throws after the last try, and never reads a refusal as no branch", async () => {
    const r = remote([refused, refused, refused], []);
    await expect(readDataBranch({ ...r, tries: 3 })).rejects.toThrow(/did not read in 3 tries: fatal: .*403/);
    expect(r.waits).toEqual([5000, 10000]);
  });

  it("gives no branch only when the remote answers that it has none", async () => {
    expect(await readDataBranch(remote([{ status: 2, stdout: "", stderr: "" }], []))).toBeUndefined();
  });

  it("throws when a file of the fetched branch does not read", async () => {
    const r = remote([ok("x")], [ok()]);
    const git = (args: readonly string[]): GitResult => (args[0] === "show" ? refused : r.git(args));
    await expect(readDataBranch({ ...r, git })).rejects.toThrow(/git show FETCH_HEAD:a\.json failed/);
  });
});

describe("the command", () => {
  const script = fileURLToPath(new URL("../scripts/overlay.ts", import.meta.url));
  const folders: string[] = [];
  const folder = (files: Readonly<Record<string, string>>): string => {
    const path = mkdtempSync(join(tmpdir(), "overlay-"));
    folders.push(path);
    for (const [name, text] of Object.entries(files)) writeFileSync(join(path, name), text);
    return path;
  };
  afterEach(() => {
    for (const path of folders.splice(0)) rmSync(path, { recursive: true, force: true });
  });

  it("copies only the later files, and prints a line for each file", () => {
    const old = record(at("2026-10-28", 5));
    const late = record(at("2026-11-05", 7));
    const data = folder({ "a.json": old, "b.json": late, "own.json": "not read" });
    const out = execFileSync(process.execPath, ["--no-warnings", script, folder({ "a.json": late, "b.json": old, "c.json": late }), data], { encoding: "utf8" });
    expect(readFileSync(join(data, "a.json"), "utf8")).toBe(late);
    expect(readFileSync(join(data, "b.json"), "utf8")).toBe(late);
    expect(readFileSync(join(data, "c.json"), "utf8")).toBe(late);
    expect(readFileSync(join(data, "own.json"), "utf8")).toBe("not read");
    expect(out.trim().split("\n")).toHaveLength(3);
  });

  it("exits with 1, names the file and copies nothing when a time does not read", () => {
    const good = record(at("2026-11-05", 7));
    const data = folder({ "a.json": record(at("2026-10-28", 5)) });
    const done = spawnSync(process.execPath, ["--no-warnings", script, folder({ "a.json": good, "bad.json": "{}" }), data], { encoding: "utf8" });
    expect(done.status).toBe(1);
    expect(done.stderr).toContain("bad.json");
    expect(readFileSync(join(data, "a.json"), "utf8")).not.toBe(good);
    expect(existsSync(join(data, "bad.json"))).toBe(false);
  });
});

describe("the command with --fetch", () => {
  const script = fileURLToPath(new URL("../scripts/overlay.ts", import.meta.url));
  const run = (cwd: string, ...args: string[]): string => execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.invalid", ...args], { cwd, encoding: "utf8" });

  it("reads the branch of the remote, and a remote with no branch leaves the files of main", () => {
    const root = mkdtempSync(join(tmpdir(), "overlay-fetch-"));
    try {
      const [origin, clone] = [join(root, "origin"), join(root, "clone")];
      run(root, "init", "-q", "-b", "site-data", origin);
      const late = record(at("2026-11-05", 7));
      writeFileSync(join(origin, "a.json"), late);
      run(origin, "add", "-A");
      run(origin, "commit", "-q", "-m", "data");
      run(root, "clone", "-q", origin, clone);
      const start = (): string => execFileSync(process.execPath, ["--no-warnings", script, "--fetch", clone], { cwd: clone, encoding: "utf8" });
      writeFileSync(join(clone, "a.json"), record(at("2026-10-28", 5)));
      expect(start()).toContain("a.json: from the branch, run 7");
      expect(readFileSync(join(clone, "a.json"), "utf8")).toBe(late);
      run(origin, "branch", "-m", "other");
      expect(start()).toContain("has no branch site-data");
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});

describe("each build that reads the branch", () => {
  const config = new URL("../../../.github/site.json", import.meta.url);
  // The build of the Pages workflow can be in the site config of the template (.github/site.json, field build).
  const workflow = (name: string): string => {
    const text = readFileSync(new URL(`../../../.github/workflows/${name}`, import.meta.url), "utf8");
    if (name !== "pages.yml" || !existsSync(config)) return text;
    const { build } = JSON.parse(readFileSync(config, "utf8")) as { build?: string };
    return `${text}\n${build ?? ""}`;
  };

  it.each(["pages.yml", "site-data.yml", "site-check.yml"])("uses the overlay in %s, and no direct copy over the data", (name) => {
    const text = workflow(name);
    expect(text).toContain("packages/site/scripts/overlay.ts");
    expect(text).not.toMatch(/tar -x -C (?:packages\/site\/data|"\$data")/);
  });

  // GitHub refused one fetch with a 403. The line `if git fetch` read it as a remote with no branch, so the earlier points were lost.
  it.each(["pages.yml", "site-data.yml", "site-check.yml"])("reads the branch in %s with the script, so a refused fetch is a failure", (name) => {
    expect(workflow(name)).toContain("overlay.ts --fetch");
    expect(workflow(name)).not.toMatch(/if git fetch/);
  });
});
