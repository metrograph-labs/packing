// The hard stop of the first pack of a pair. A pack is synchronous, so a clock in the same thread reads its time only after its end.
// Thus a pack with no end held a whole sample until the limit of its CI job, and the job kept no record.
// The guard packs the pair in a worker thread first. The caller waits for the worker until the cap, and then it stops the worker.

import { MessageChannel, receiveMessageOnPort, Worker, type MessagePort } from "node:worker_threads";
import type { PackInput } from "@mark1russell7/packing";
import type { StrategyConfig } from "@mark1russell7/layout-contract";

/** The time for the start of a worker, in milliseconds. The start is not a part of the cap of a pack. */
const START_MS = 60_000;

/** The pair that the guard gives to its worker. */
export interface GuardJob {
  readonly input: PackInput;
  readonly config: StrategyConfig;
  readonly seed: number;
}

/** The answer of the worker: the reason of a pair that goes back, the message of an error, or neither. */
export interface GuardAnswer {
  readonly reason?: string;
  readonly error?: string;
}

/** The data that the worker gets at its start: the port of the jobs, and the signal that wakes the caller. */
export interface GuardWorkerData {
  readonly port: MessagePort;
  readonly signal: SharedArrayBuffer;
}

/** The end of a guarded pack: it finished before the cap, or the guard stopped it. */
export type GuardEnd = { readonly kind: "done"; readonly answer: GuardAnswer } | { readonly kind: "stopped" };

/** A running worker with its port and its signal. */
interface Running {
  readonly worker: Worker;
  readonly port: MessagePort;
  readonly signal: Int32Array;
}

/** This guard packs one pair at a time in a worker, with a hard time limit. A stopped worker does not come back: the next pack starts a new one. */
export class PackGuard {
  readonly #module: URL;
  #running: Running | undefined;

  /** The default module packs a config of the pack space. A test gives its own module. */
  constructor(module: URL = new URL("./pack-guard-worker.ts", import.meta.url)) {
    this.#module = module;
  }

  /** This function packs a pair in the worker. It gives `stopped` when the pack has no end after `capMs` milliseconds. */
  run(job: GuardJob, capMs: number): GuardEnd {
    const running = (this.#running ??= this.#start());
    Atomics.store(running.signal, 0, 0);
    running.port.postMessage(job);
    if (Atomics.wait(running.signal, 0, 0, capMs) === "timed-out") {
      this.close();
      return { kind: "stopped" };
    }
    return { kind: "done", answer: receiveMessageOnPort(running.port)!.message as GuardAnswer };
  }

  /** This function stops the worker. A guard with no worker does nothing. */
  close(): void {
    const running = this.#running;
    this.#running = undefined;
    running?.port.close();
    void running?.worker.terminate();
  }

  /** This function starts a worker and waits until it is ready. A worker that does not start throws an `Error`. */
  #start(): Running {
    const { port1, port2 } = new MessageChannel();
    const shared = new SharedArrayBuffer(4);
    const data: GuardWorkerData = { port: port2, signal: shared };
    const worker = new Worker(this.#module, { workerData: data, transferList: [port2] });
    // The worker does not keep the process alive after the last pair
    worker.unref();
    const signal = new Int32Array(shared);
    if (Atomics.wait(signal, 0, 0, START_MS) === "timed-out") {
      void worker.terminate();
      throw new Error(`The worker of the guard did not start in ${START_MS / 1000} seconds.`);
    }
    return { worker, port: port1, signal };
  }
}
