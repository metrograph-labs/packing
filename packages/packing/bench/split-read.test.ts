import { expect, it } from "vitest";
import type { OutputHashes } from "@mark1russell7/strategy-space";
import type { FixtureRow } from "./fixtures/split-rows.ts";
import { rowReader as responseRow, type OperatorResponse } from "./param-response.ts";
import { MAX_THREADS, splitRead, threadCount } from "./split-read.ts";
import { rowReader as variantRow } from "./variants.ts";

const FIXTURE = new URL("./fixtures/split-rows.ts", import.meta.url);

it("reads rows in more than one thread at the same time, and gives them in their order", async () => {
  // Row 0 has an error when no other thread takes a row before its end
  const rows = await splitRead<FixtureRow>(FIXTURE, 4, 2);
  expect(rows.map((r) => r.index)).toEqual([0, 1, 2, 3]);
  expect(new Set(rows.map((r) => r.thread)).size).toBe(2);
}, 30_000);

it("rejects when one row has an error", async () => {
  await expect(splitRead(FIXTURE, 5, 2)).rejects.toThrow("Row 4 has a fault.");
}, 30_000);

it("has one thread for each core, up to the limit and up to the count of rows", () => {
  expect(threadCount(100, 2)).toBe(2);
  expect(threadCount(100, 64)).toBe(MAX_THREADS);
  expect(threadCount(1, 64)).toBe(1);
  expect(threadCount(0, 64)).toBe(1);
});

it("gives the same rows as one thread for the two scripts", async () => {
  const variants = await splitRead<OutputHashes>(new URL("./variants.ts", import.meta.url), 3, 2);
  expect(variants).toEqual([0, 1, 2].map(variantRow()));
  const responses = await splitRead<OperatorResponse | undefined>(new URL("./param-response.ts", import.meta.url), 3, 2);
  expect(responses).toEqual([0, 1, 2].map(responseRow()));
}, 60_000);
