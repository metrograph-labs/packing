// A worker for the test of `PackGuard`. It answers a job with the seed 0, and it has no end for another seed.

import { workerData } from "node:worker_threads";
import type { GuardJob, GuardWorkerData } from "../pack-guard.ts";

const { port, signal } = workerData as GuardWorkerData;
const flag = new Int32Array(signal);
const wake = (): void => {
  Atomics.store(flag, 0, 1);
  Atomics.notify(flag, 0);
};

port.on("message", (job: GuardJob) => {
  // A busy loop: only a stop from outside ends it, as with a pack that has no end
  while (job.seed !== 0) Math.sqrt(job.seed);
  port.postMessage({ reason: "answered" });
  wake();
});
wake();
