import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { checkHard, checkInput, DEFAULT_TOLERANCE, hashInput, packWith, strategy, toPackInput, type GeneratedInput } from "@mark1russell7/packing";
import { ADVERSARY_MAX_COUNT, ADVERSARY_PAIRS, BEST, ORIGINS, type Loss } from "./adversary.ts";
import {
  ADVERSARY_V2_CORPUS,
  ADVERSARY_V2_FILE,
  adversaryV2Text,
  CELL_BUDGET,
  foundHashV2,
  foundLineV2,
  keptRowFaults,
  movedRowsV2,
  originOf,
  pairOptionsV2,
  pairWorst,
  POOL_OUT,
  POOL_V2,
  POOL_V3,
  readAdversaryV2,
  searchCell,
  searchCells,
  SEARCH_V2,
  SEARCH_V3,
  SEARCH_VERSIONS,
  searchPair,
  storedRowsFaultV2,
  type CellResult,
} from "./adversary-v2.ts";
import { ENTRIES, entry, isComposite } from "./entries.ts";
import { random } from "@mark1russell7/rigor-generators";

// Versions 2 and 3 of the adversarial search and their corpora. The tests read no time.

/** The options of a short search of the pair with the index 2, for the tests that start a search. */
const short = { ...pairOptionsV2(ADVERSARY_PAIRS[2]!), budget: 12 };

/** This function packs an input with an entry, as the runner does. */
function packEntry(id: string, file: GeneratedInput) {
  const e = entry(id);
  const s = strategy(e.strategy);
  const given = Object.keys(e.options).length === 0 ? undefined : { ...(s.defaults as Record<string, unknown>), ...e.options };
  const input = toPackInput(file);
  return { input, output: packWith(e.strategy, input, given, file.seed) };
}

describe("the cells of version 2", () => {
  it("has one cell for each form of each generator, and one cell for a generator with no form", () => {
    const keys = searchCells().map((c) => c.key);
    expect(keys).toHaveLength(17);
    for (const name of ["tall-row", "skyline-gap", "bl-trap", "half-wide"]) expect(keys.filter((k) => k.startsWith(`${name}.`))).toEqual([`${name}.fixed`, `${name}.freeHeight`]);
    expect(keys).toContain("ladder");
    for (const name of ["berkey-wang", "martello-vigo"]) {
      expect(keys.filter((k) => k.startsWith(`${name}.`))).toEqual(["fixed", "freeHeight", "freeAspect", "freeArea"].map((f) => `${name}.${f}`));
    }
    expect(new Set(searchCells().map((c) => c.generator))).toEqual(new Set(ORIGINS));
  });

  it("gives each origin the form of its cell", () => {
    for (const cell of searchCells()) {
      const origin = originOf(cell, ADVERSARY_MAX_COUNT, random(`test:${cell.key}`));
      expect(origin.generator).toBe(cell.generator);
      if (cell.form !== undefined) expect(origin.params["containerSize"]).toBe(cell.form);
    }
  });

  it("keeps the rows of the other cells byte-equal when a cell is added, removed or moved", () => {
    const cells = searchCells();
    const some = [cells[0]!, cells[5]!, cells[11]!];
    const before = searchPair(short, some).map(foundLineV2);
    const added = searchPair(short, [cells[16]!, ...some, cells[9]!]).map(foundLineV2);
    expect(added.slice(1, 4)).toEqual(before);
    const reversed = searchPair(short, [...some].reverse()).map(foundLineV2);
    expect(reversed.reverse()).toEqual(before);
    expect(searchPair(short, [some[1]!]).map(foundLineV2)).toEqual([before[1]]);
  }, 60_000);

  it("gives each cell its own budget, and the same row twice", () => {
    const cell = searchCells()[3]!;
    const one = searchCell(short, cell);
    expect(one.evaluations).toBe(short.budget);
    expect(foundLineV2(searchCell(short, cell))).toBe(foundLineV2(one));
    expect(CELL_BUDGET).toBe(400);
  }, 60_000);

  it("refuses a budget or a count that is not a whole number of 1 or more", () => {
    const cell = searchCells()[0]!;
    expect(() => searchCell({ ...short, budget: 0 }, cell)).toThrow(RangeError);
    expect(() => searchCell({ ...short, maxCount: 1.5 }, cell)).toThrow(RangeError);
  });
});

describe("the pool of best", () => {
  it("has each entry that is not composite in the pool or in the list of the entries out, and in no other place", () => {
    const singles = ENTRIES.filter((e) => !isComposite(e.id)).map((e) => e.id);
    const out = Object.keys(POOL_OUT);
    const neither = singles.filter((id) => !POOL_V3.includes(id) && !out.includes(id));
    expect(neither, `Put each new entry in the pool of a new version or in POOL_OUT of bench/adversary-v2.ts: ${neither.join(", ")}`).toEqual([]);
    expect(POOL_V3.filter((id) => out.includes(id))).toEqual([]);
    expect([...POOL_V3, ...out].filter((id) => !singles.includes(id))).toEqual([]);
    for (const pool of [POOL_V2, POOL_V3]) expect(pool).toEqual(singles.filter((id) => pool.includes(id)));
    expect(new Set(POOL_V3).size).toBe(POOL_V3.length);
  });

  it("adds the 8 entries that came after the rows of version 2 to the pool of version 3, and removes none", () => {
    expect(POOL_V2).toHaveLength(32);
    expect(POOL_V2.filter((id) => !POOL_V3.includes(id))).toEqual([]);
    expect(POOL_V3.filter((id) => !POOL_V2.includes(id))).toEqual(["shelf-breaks", "shelf-online", "shelf-split-fit", "shelf-floor-ceiling", "shelf-knapsack", "treemap-pivot-middle", "treemap-pivot-size", "treemap-spiral"]);
  });

  it("gives the stamp, the pool and the pairs of its version to a search, and keeps the origins of version 2", () => {
    expect(SEARCH_VERSIONS.map((v) => [v.version, v.corpus, v.pairs.length])).toEqual([[2, "pack-adversary-v2", 6], [3, "pack-adversary-v3", 1]]);
    expect(SEARCH_V3.pairs).toEqual([["select-rows-bl", BEST]]);
    const cell = searchCells().find((c) => c.key === "berkey-wang.freeHeight")!;
    const [two, three] = SEARCH_VERSIONS.map((v) => searchCell({ ...pairOptionsV2(["select-rows-bl", BEST], v), budget: 1 }, cell));
    expect(three!.worst!.origin).toEqual(two!.worst!.origin);
    expect(three!.worst!.input).toMatchObject({ set: "pack-adversary-v3", generator: { version: 3 } });
    expect(three!.worst!.input.id).toBe(two!.worst!.input.id.replace("-v2/", "-v3/"));
    expect(two!.worst!.input.generator!.version).toBe(2);
  }, 60_000);

  it("reads only the entries of the pool", () => {
    const cell = searchCells()[0]!;
    const res = searchCell({ ...pairOptionsV2(["rows", BEST]), budget: 6, pool: ["skyline"] }, cell);
    expect(res.worst?.score.winner).toBe("skyline");
  }, 60_000);
});

describe("the worst row of a pair", () => {
  const made = (key: string, measure: Loss["measure"] | undefined, loss: number): CellResult => ({
    options: short,
    cell: { generator: key, key },
    evaluations: 1,
    valid: measure === undefined ? 0 : 1,
    starts: 1,
    worst: measure === undefined ? null : ({ score: { measure, loss } } as CellResult["worst"]),
    path: [],
  });

  it("keeps the largest loss of each measure, and the first cell of a tie", () => {
    const worst = pairWorst([made("a", "fill", 0.1), made("b", "gap", 0.3), made("c", "fill", 0.4), made("d", undefined, 0), made("e", "fill", 0.4), made("f", "gap", 0.2)]);
    expect(worst.fill?.cell.key).toBe("c");
    expect(worst.gap?.cell.key).toBe("b");
    expect(pairWorst([made("d", undefined, 0)])).toEqual({});
  });
});

describe.each(SEARCH_VERSIONS)("the corpus $corpus", (search) => {
  const text = readFileSync(search.file, "utf8");
  const file = readAdversaryV2(text);
  const cells = searchCells().map((c) => c.key);

  it("has one row for each cell of each pair, with the pool and the cells of the search", () => {
    expect(file.schema).toBe("layout-corpus/1");
    expect(file.corpus).toBe(search.corpus);
    expect(file.search.cells).toEqual(cells);
    expect(file.search.pool).toEqual(search.pool);
    expect(createHash("sha256").update(text).digest("hex")).toBe(search.sha256);
    expect(file.search.budget).toBe(CELL_BUDGET);
    expect(file.found.map((f) => `${String(f["a"])}>${String(f["b"])}>${String(f["cell"])}`)).toEqual(search.pairs.flatMap(([a, b]) => cells.map((c) => `${a}>${b}>${c}`)));
  });

  it("has valid inputs with their hashes, and a winner with no break of a hard rule", () => {
    const rows = file.found.filter((f) => f["input"] !== null);
    expect(file.inputs).toHaveLength(rows.length);
    for (const [i, input] of file.inputs.entries()) {
      const found = rows[i]!;
      expect(checkInput(input)).toEqual([]);
      expect(input.boxes.length).toBeGreaterThanOrEqual(1);
      expect(input.boxes.length).toBeLessThanOrEqual(ADVERSARY_MAX_COUNT);
      expect(input.hash).toBe(hashInput(input));
      expect(input.generator?.version).toBe(search.version);
      expect(input.id).toBe(found["input"]);
      expect(input.hash).toBe(found["hash"]);
      expect(input.set).toBe(search.corpus);
      expect(input.generator!.params).toMatchObject({ a: found["a"], b: found["b"], cell: found["cell"], seed: 1, budget: CELL_BUDGET });
      const { input: packed, output } = packEntry(found["winner"] as string, input);
      const breaks = Object.entries(checkHard(packed, output, DEFAULT_TOLERANCE)).filter(([, n]) => n > 0);
      expect(breaks, `${String(found["a"])} to ${String(found["b"])} in ${String(found["cell"])}: the winner breaks a hard rule`).toEqual([]);
    }
  });

});

describe("the rows of version 2", () => {
  const text = readFileSync(ADVERSARY_V2_FILE, "utf8");
  const file = readAdversaryV2(text);

  it("finds a loss above 0 of skyline to maxrects-bl in a free form that version 1 does not search", () => {
    const free = file.found.filter((f) => f["a"] === "skyline" && f["b"] === "maxrects-bl" && /\.(freeAspect|freeArea)$/.test(String(f["cell"])));
    expect(free.length).toBe(4);
    expect(Math.max(...free.map((f) => Number(f["loss"] ?? 0)))).toBeGreaterThan(0);
  });

  describe("the checks", () => {
    const run = (...args: readonly string[]) => spawnSync(process.execPath, ["--no-warnings", "bench/adversary-v2.ts", ...args], { encoding: "utf8" });
    const hash = file.found.find((f) => f["input"] !== null)!["hash"] as string;
    const other = text.replace(`"hash": "${hash}"`, `"hash": "${"0".repeat(hash.length)}"`);

    it("holds the stored rows: one changed value is a fault, and the search does not start", () => {
      expect(createHash("sha256").update(text).digest("hex")).toBe(SEARCH_V2.sha256);
      expect(other).not.toBe(text);
      expect(storedRowsFaultV2(text)).toBeUndefined();
      expect(storedRowsFaultV2(other)).toContain(ADVERSARY_V2_CORPUS);
      const folder = mkdtempSync(join(tmpdir(), "adversary-v2-"));
      try {
        const changed = join(folder, "changed.json");
        writeFileSync(changed, other);
        for (const v of SEARCH_VERSIONS) expect(run("--rows", "--version", String(v.version)).status).toBe(0);
        // The rows of one version are not the rows of the other version
        expect(run("--rows", "--version", "3", "--file", ADVERSARY_V2_FILE).status).toBe(1);
        expect(run("--rows", "--version", "9").status).not.toBe(0);
        expect(run("--rows").status).toBe(0);
        expect(run("--rows", "--file", changed).status).toBe(1);
      } finally {
        rmSync(folder, { recursive: true, force: true });
      }
    }, 60_000);

    it("gives a line for a result that the text does not hold, and no line for one that it holds", () => {
      const result = searchCell(short, searchCells()[0]!);
      expect(movedRowsV2(adversaryV2Text([result]), [result])).toEqual([]);
      expect(movedRowsV2(`{"found": [], "inputs": []}`, [result])[0]).toContain("rows to maxrects-bl in tall-row.fixed: the search does not find the stored row.");
    }, 60_000);

    it("accepts a moved row only with a record of the exact new line, and refuses a record that is out of date", () => {
      const result = searchCell(short, searchCells()[0]!);
      const none = `{"found": [], "inputs": []}`;
      const record = { a: "rows", b: "maxrects-bl", cell: "tall-row.fixed", line: foundHashV2(result), date: "2026-12-22", reason: "A test." };
      expect(movedRowsV2(none, [result], [record])).toEqual([]);
      expect(keptRowFaults(none, [result], [record])).toEqual([]);
      // A change of the draws gives a third line, and a repair of the strategy gives the stored line again
      expect(keptRowFaults(none, [result], [{ ...record, line: "0".repeat(64) }])).toHaveLength(1);
      expect(keptRowFaults(adversaryV2Text([result]), [result], [record])).toHaveLength(1);
      expect(movedRowsV2(none, [result], [{ ...record, cell: "ladder" }])).toHaveLength(1);
    }, 60_000);

    it("has a date, a reason and a stored row for each record of a kept row", () => {
      for (const search of SEARCH_VERSIONS) {
        const found = readAdversaryV2(readFileSync(search.file, "utf8")).found;
        for (const k of search.kept) {
          expect(k.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
          expect(k.reason.length).toBeGreaterThan(40);
          expect(k.line).toMatch(/^[0-9a-f]{64}$/);
          expect(found.filter((f) => f["a"] === k.a && f["b"] === k.b && f["cell"] === k.cell)).toHaveLength(1);
        }
      }
    });
  });
});
