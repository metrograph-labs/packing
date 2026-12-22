// The worker of `PackGuard`. It packs one pair for each message, and it tells the end through the shared signal.

import { workerData } from "node:worker_threads";
import type { GuardAnswer, GuardJob, GuardWorkerData } from "./pack-guard.ts";
import { firstPack } from "./sample-space.ts";

const { port, signal } = workerData as GuardWorkerData;
const flag = new Int32Array(signal);

/** This function wakes the caller, which waits for the value 1. */
function wake(): void {
  Atomics.store(flag, 0, 1);
  Atomics.notify(flag, 0);
}

/** This function packs a pair and gives the reason that it goes back, or the message of its error. */
function answerOf({ input, config, seed }: GuardJob): GuardAnswer {
  try {
    const first = firstPack(input, config, seed);
    return typeof first === "string" ? { reason: first } : {};
  } catch (error) {
    return { error: error instanceof Error ? error.message : String(error) };
  }
}

port.on("message", (job: GuardJob) => {
  port.postMessage(answerOf(job));
  wake();
});
wake();
