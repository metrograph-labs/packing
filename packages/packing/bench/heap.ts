// The memory of one pass (roadmap item k13): the bytes that one pack allocates on the heap. `docs/BENCH.md` ("The memory") tells the rules.
// The value counts each allocated byte, also a byte that the garbage collector takes back. It is not the peak of the live heap.
import { getHeapStatistics } from "node:v8";

/** The least count of bytes of a window. The counter moves in steps, so a window of a small pass alone is mostly noise. */
export const HEAP_WINDOW_BYTES = 8 * 1024 * 1024;

/** The largest count of passes of a window. */
export const HEAP_MAX_PASSES = 64;

/** The time of the passes of a window, in milliseconds. A slow pass allocates much, so it needs few passes. */
export const HEAP_WINDOW_MS = 500;

/** This function gives the count of all the bytes that this process allocated on its heap since its start. */
export function allocatedBytes(): number {
  const total = (getHeapStatistics() as { total_allocated_bytes?: number }).total_allocated_bytes;
  if (total === undefined) throw new Error("This version of Node.js does not count the allocated bytes. The option heap needs Node.js 26.");
  return total;
}

/**
 * This function gives the bytes that one pass allocates: the bytes of a window, over the count of its passes.
 *
 * - A window starts with 1 pass. The count doubles until the window has `HEAP_WINDOW_BYTES`, or `HEAP_MAX_PASSES` passes.
 * - `ms` is the time of one pass. The count stops at the passes of `HEAP_WINDOW_MS`, and a pass over that time gets a window of 1 pass.
 * - The caller packs the pair before this function, so the code of the pass is warm.
 */
export function allocOfPass(pass: () => unknown, ms: number, read: () => number = allocatedBytes): number {
  const most = Math.max(1, Math.min(HEAP_MAX_PASSES, ms > 0 ? Math.floor(HEAP_WINDOW_MS / ms) : HEAP_MAX_PASSES));
  for (let passes = 1; ; passes = Math.min(most, passes * 2)) {
    const start = read();
    for (let i = 0; i < passes; i++) pass();
    const bytes = read() - start;
    if (bytes >= HEAP_WINDOW_BYTES || passes >= most) return Math.round(bytes / passes);
  }
}
