import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { armOrder } from "@mark1russell7/rigor-bench";
import { describe, expect, it } from "vitest";
import { ORDER_MARKS, ORDER_READ_GATES, orderRow, orderSummary, orderTable, readKept, readRuns, withRotatedOrders, type OrderRow } from "./order-read.ts";
import type { PairedReport } from "./paired-time.ts";
import { withTables } from "./scaling.ts";
import { parseRunFacts, type TimeGate } from "./time-gate.ts";

const GATE = { ...readKept("k66-time").gate, base: "a", arm: "b" } satisfies TimeGate;
const ARMS = ["a", "b", "a~aa"];

/** This function makes a report where the arm `b` takes `ratio` times the base, and `slow` times more when it starts after the base. */
function report(ratio: number, slow: number, rounds: number, over: object = {}): PairedReport {
  const inputs = Array.from({ length: 12 }, (_, i) => {
    const orders = Array.from({ length: rounds }, (_, round) => [...armOrder([...ARMS.slice(i % 3), ...ARMS.slice(0, i % 3)], round)]);
    const b = orders.map((order) => 10 * ratio * (order.indexOf("a") < order.indexOf("b") ? slow : 1));
    return { id: `${GATE.corpus}/i${i}`, ms: { a: orders.map(() => 10), b, "a~aa": orders.map(() => 10) }, median: {}, ratio: {}, orders };
  });
  return { schema: "paired-time/4", mode: "fresh", env: { cpu: "Test CPU" }, base: "a", arms: ARMS, inputs, ratios: {}, noiseFloor: null, ...over } as unknown as PairedReport;
}

describe("orderRow", () => {
  it("reads an injected order effect, and gives both orders of an input the same weight", () => {
    const row = orderRow("1", GATE, report(1.5, 1.2, 3));
    expect(row.effect).toBeCloseTo(-Math.log(1.2), 5);
    // The two orders are 1.5 and 1.8, so their middle on a log scale is the value with no better place
    expect(row.balanced).toBeCloseTo(1.5 * Math.sqrt(1.2), 5);
    // The median of 3 rounds is one of the two orders, so the gate reads a better or a worse place
    expect(Math.abs(row.value - row.balanced)).toBeGreaterThan(0.1);
    expect(row.baseFirst + row.armFirst).toBe(36);
  });

  it("reads no effect when the order does not move the time", () => {
    const row = orderRow("1", GATE, report(1.5, 1, 4));
    expect([row.effect, row.value, row.plain, row.balanced, row.baseFirst, row.armFirst]).toEqual([0, 1.5, 1.5, 1.5, 24, 24]);
  });

  it("refuses a run that has only one order of each input", () => {
    expect(() => orderRow("7", GATE, report(1.5, 1.2, 1))).toThrow("The run 7 has no input with both orders");
  });
});

describe("a run with other settings than its gate", () => {
  // The bug: a dispatch with another corpus or filter gets a row, and it moves the order effect of the gate
  it.each([
    ["the mode", { mode: "process" }, GATE, "the mode is process"],
    ["the base", { base: "b" }, GATE, "the base is b"],
    ["the passes", { passes: 1 }, { ...GATE, passes: 200 }, "the timed passes are 1, not 200"],
    ["the filter", {}, { ...GATE, only: ".fixed." }, "12 inputs are not inputs of the gate"],
    ["the corpus", {}, { ...GATE, corpus: "other" }, "12 inputs are not inputs of the gate"],
  ])("gives no row for another value of %s", (_name, over, gate, reason) => {
    expect(() => orderRow("7", gate, report(1.5, 1.2, 3, over))).toThrow(reason);
  });
});

describe("readRuns", () => {
  it("reads each run of a folder, and refuses an empty folder, a run without a report and two orders", () => {
    const dir = mkdtempSync(join(tmpdir(), "order-read-"));
    const add = (run: string, r?: object): void => {
      mkdirSync(join(dir, run));
      if (r !== undefined) writeFileSync(join(dir, run, "paired-time.json"), JSON.stringify(r));
    };
    try {
      expect(() => readRuns(GATE, dir)).toThrow("has no run");
      add("2", report(1.5, 1.2, 3));
      add("1", report(1.5, 1, 3));
      const read = readRuns(GATE, dir);
      expect([read.order, read.rows.map((r) => r.run)]).toEqual(["mirrored", ["1", "2"]]);
      writeFileSync(join(dir, "2", "run.json"), JSON.stringify({ warmup: 2 }));
      expect(() => readRuns({ ...GATE, warmup: 5000 }, dir)).toThrow("refuses the run 1: the warm-up is undefined, not 5000");
      writeFileSync(join(dir, "1", "run.json"), JSON.stringify({ warmup: 5000 }));
      expect(() => readRuns({ ...GATE, warmup: 5000 }, dir)).toThrow("refuses the run 2: the warm-up is 2, not 5000");
      add("3", { ...report(1, 1, 3), schema: "paired-time/2" });
      expect(() => readRuns(GATE, dir)).toThrow("These runs have the old order, and the others do not: 3.");
      add("4");
      expect(() => readRuns(GATE, dir)).toThrow("These runs have no paired-time.json: 4.");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe("withRotatedOrders", () => {
  it("gives the plain rotation of schema 2, where one arm goes first in 2 of 3 rounds", () => {
    const old = withRotatedOrders({ ...report(1, 1, 3), schema: "paired-time/2" });
    expect(old.inputs[4]!.orders).toEqual([["a", "b", "a~aa"], ["b", "a~aa", "a"], ["a~aa", "a", "b"]]);
    const row = orderRow("1", GATE, old);
    expect([row.baseFirst, row.armFirst]).toEqual([24, 12]);
  });

  it("refuses a report of another schema or mode", () => {
    expect(() => withRotatedOrders(report(1, 1, 3))).toThrow("not of paired-time/4");
    expect(() => withRotatedOrders({ ...report(1, 1, 3), schema: "paired-time/2", mode: "process" })).toThrow("in mode process");
  });
});

describe("orderSummary", () => {
  const row = (over: Partial<OrderRow>): OrderRow => ({ run: "1", cpu: "c", baseFirst: 2, armFirst: 1, effect: 0.01, value: 1.5, plain: 1.5, balanced: 1.5, noise: 0.01, ...over });
  const max = GATE.checks[0]!.max;

  it("names each quiet run whose verdict changes with the same weight of the orders", () => {
    const over = { value: max - 0.01, plain: 1.5, balanced: 1.52 };
    const rows = [row({}), row({ run: "2", ...over }), row({ run: "3", ...over, noise: 1 }), row({ run: "4", value: max + 0.01, balanced: 1.4, effect: -0.02 })];
    const s = orderSummary(rows, GATE);
    expect(s.moved).toEqual(["2", "4"]);
    expect([s.runs, s.above, s.below]).toEqual([4, 3, 1]);
    expect(s.shift).toBeCloseTo(Math.log(1.5 / 1.4), 12);
  });
});

describe("the kept runs", () => {
  const kept = ORDER_READ_GATES.map((g) => readKept(g));

  it("have the values of the facts lines and of the derivations of their gates", () => {
    const [k130, k66] = kept as [(typeof kept)[0], (typeof kept)[0]];
    const text = readFileSync(join(import.meta.dirname, "gates", "k130-time.facts.txt"), "utf8");
    const ids = [...text.matchAll(/^run (\d+) /gm)].map((m) => m[1]!);
    const rows = new Map(k130.read.rows.map((r) => [r.run, r]));
    const facts = parseRunFacts(k130.gate, text);
    expect(ids.map((id) => [rows.get(id)!.value, rows.get(id)!.noise, rows.get(id)!.cpu])).toEqual(facts.map((f) => [f.checks[0], f.aa.noise, f.cpu]));
    expect(k66.read.rows.map((r) => r.value)).toEqual(k66.gate.checks[0]!.derivation.values);
  });

  it("are in the order that the file names: the mirrored order gives each run the same counts", () => {
    expect(kept.map((k) => k.read.order)).toEqual(["mirrored", "rotated"]);
    for (const { read } of kept) {
      expect(new Set(read.rows.map((r) => r.run)).size).toBe(read.rows.length);
      expect(new Set(read.rows.map((r) => `${r.baseFirst}/${r.armFirst}`)).size).toBe(1);
    }
  });

  it("change no verdict when both orders get the same weight, and each quiet run is at most the limit", () => {
    for (const { gate, read } of kept) {
      expect(orderSummary(read.rows, gate).moved, gate.id).toEqual([]);
      for (const r of read.rows.filter((x) => x.noise <= gate.noise.cap)) expect(r.value, r.run).toBeLessThanOrEqual(gate.checks[0]!.max);
    }
  });

  it("give the table of docs/BENCH.md", () => {
    const doc = readFileSync(new URL("../../../docs/BENCH.md", import.meta.url), "utf8");
    expect(withTables(doc, orderTable(kept), ORDER_MARKS)).toBe(doc);
  });
});
