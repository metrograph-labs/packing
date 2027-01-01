// A read of independent rows in some threads. Each thread takes the next row from one shared counter, so a slow row holds only its own
// thread. The rows come back in their order, so the output has the same bytes for each count of threads.
// The module of the rows exports `rowReader`. The worker calls it one time with the input of the read, and then one time for each row.

import { availableParallelism } from "node:os";
import { Worker } from "node:worker_threads";

/** The largest count of threads: the count of cores of a CI runner. */
export const MAX_THREADS = 4;

/** This function gives the function that reads one row by its index. The module of the rows exports it with the name `rowReader`. Its input is a copy of the input of `splitRead`. */
export type RowReader<Row, Input = void> = (input: Input) => (index: number) => Row;

/** The data that a worker gets at its start. */
export interface SplitWorkerData {
  /** The address of the module of the rows. */
  readonly module: string;
  /** The count of the rows. */
  readonly count: number;
  /** One shared number: the index of the next row that no thread has. */
  readonly next: Int32Array;
  /** The input of the reader of the rows. */
  readonly input?: unknown;
}

/** One row with its index. */
export interface SplitRow {
  readonly index: number;
  readonly row: unknown;
}

/** This function gives the count of threads for some rows: one for each core, up to `MAX_THREADS` and up to the count of rows. */
export const threadCount = (rows: number, cores: number = availableParallelism()): number => Math.max(1, Math.min(rows, cores, MAX_THREADS));

/**
 * This function reads the rows from 0 to `count - 1` of a module in some threads, and gives them in their order.
 * An error of one row stops all threads and rejects the promise. Each thread gets its own copy of `input`, so keep it small.
 */
export async function splitRead<Row>(module: URL, count: number, threads: number = threadCount(count), input?: unknown): Promise<Row[]> {
  const rows = new Map<number, Row>();
  const workerData: SplitWorkerData = { module: module.href, count, next: new Int32Array(new SharedArrayBuffer(4)), input };
  const workers = Array.from({ length: threads }, () => new Worker(new URL("./split-read-worker.ts", import.meta.url), { workerData }));
  try {
    await Promise.all(
      workers.map(
        (worker) =>
          new Promise<void>((resolve, reject) => {
            worker.on("message", ({ index, row }: SplitRow) => rows.set(index, row as Row));
            worker.on("error", reject);
            worker.on("exit", (code) => (code === 0 ? resolve() : reject(new Error(`A thread of the read stopped with the exit code ${code}.`))));
          }),
      ),
    );
  } finally {
    await Promise.all(workers.map((worker) => worker.terminate()));
  }
  return Array.from({ length: count }, (_, index) => {
    if (!rows.has(index)) throw new Error(`The read has no row ${index} of ${count}.`);
    return rows.get(index)!;
  });
}
