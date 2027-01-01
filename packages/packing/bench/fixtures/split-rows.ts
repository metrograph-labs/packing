// The rows of the tests of `splitRead`. Row 0 ends only after another thread takes a later row, so one thread alone cannot read it.

import { threadId, workerData } from "node:worker_threads";
import type { RowReader, SplitWorkerData } from "../split-read.ts";

/** The longest wait of row 0, in milliseconds. */
const WAIT_MS = 10_000;

/** One row of the fixture. */
export interface FixtureRow {
  readonly index: number;
  readonly thread: number;
}

/** This function gives the reader of the fixture. A read of five rows or more has an error in row 4. */
export const rowReader: RowReader<FixtureRow> = () => {
  const { count, next } = workerData as SplitWorkerData;
  return (index) => {
    if (count > 4 && index === 4) throw new RangeError("Row 4 has a fault.");
    const end = Date.now() + WAIT_MS;
    while (index === 0 && Atomics.load(next, 0) < 2) {
      if (Date.now() > end) throw new Error("No other thread took a row.");
      Atomics.wait(next, 0, Atomics.load(next, 0), 5);
    }
    return { index, thread: threadId };
  };
};
