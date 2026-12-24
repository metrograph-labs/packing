// The worker of `splitRead`. It takes rows from the shared counter until no row is left, and it sends each row with its index.

import { parentPort, workerData } from "node:worker_threads";
import type { RowReader, SplitRow, SplitWorkerData } from "./split-read.ts";

const { module, count, next, input } = workerData as SplitWorkerData;
const { rowReader } = (await import(module)) as { readonly rowReader: RowReader<unknown, unknown> };
const read = rowReader(input);
for (let index = Atomics.add(next, 0, 1); index < count; index = Atomics.add(next, 0, 1)) {
  parentPort!.postMessage({ index, row: read(index) } satisfies SplitRow);
}
