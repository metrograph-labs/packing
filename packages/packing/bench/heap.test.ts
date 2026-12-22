import { describe, expect, it } from "vitest";
import { packWith } from "@mark1russell7/packing";
import { allocatedBytes, allocOfPass, HEAP_MAX_PASSES, HEAP_WINDOW_BYTES } from "./heap.ts";
import { isMeasured, parseCorpus, runBench, type BenchEnv, type BenchOptions } from "./run.ts";

const MIB = 1024 * 1024;

/** This function gives a pass that allocates `bytes` on a false heap, the counter of that heap and the count of the passes. */
function fakeHeap(bytes: number) {
  let total = 1000;
  let passes = 0;
  return {
    pass: () => {
      total += bytes;
      passes++;
    },
    read: () => total,
    passes: () => passes,
  };
}

describe("allocOfPass", () => {
  it("gives the bytes of one pass for each size of a pass", () => {
    for (const bytes of [0, 100, 40_000, MIB, 20 * MIB]) {
      const heap = fakeHeap(bytes);
      expect(allocOfPass(heap.pass, 0, heap.read), String(bytes)).toBe(bytes);
    }
  });

  it("stops at the first window with enough bytes", () => {
    const heap = fakeHeap(HEAP_WINDOW_BYTES / 4);
    allocOfPass(heap.pass, 0, heap.read);
    // The windows have 1, 2 and 4 passes
    expect(heap.passes()).toBe(7);
  });

  it("stops at the largest count of passes for a pass that allocates nothing", () => {
    const heap = fakeHeap(0);
    allocOfPass(heap.pass, 0, heap.read);
    expect(heap.passes()).toBe(2 * HEAP_MAX_PASSES - 1);
  });

  it("does one pass for a pass over the time of a window, and few passes for a slow pass", () => {
    const slow = fakeHeap(10);
    allocOfPass(slow.pass, 501, slow.read);
    expect(slow.passes()).toBe(1);
    const some = fakeHeap(10);
    allocOfPass(some.pass, 100, some.read);
    // The windows have 1, 2, 4 and 5 passes
    expect(some.passes()).toBe(12);
  });

  it("counts the real bytes of an array", () => {
    let kept: unknown;
    const pass = (): void => {
      kept = Array.from({ length: 10_000 }, (_, i) => ({ i }));
    };
    for (let i = 0; i < 20; i++) pass();
    // Each object has 16 bytes or more, and a noisy window adds much less than the 10 MB of the limit
    const bytes = allocOfPass(pass, 1);
    expect(kept).toHaveLength(10_000);
    expect(bytes).toBeGreaterThan(160_000);
    expect(bytes).toBeLessThan(10 * MIB);
    expect(allocatedBytes()).toBeGreaterThan(bytes);
  });
});

describe("the memory of a run", () => {
  const ENV: BenchEnv = { node: "v0.0.0", os: "test", arch: "test", runner: "test", cpu: "test", cpus: 1 };
  const spec = (count: number): object => ({ generator: "rect-grid", version: 1, params: { count }, seeds: [1] });
  const small = parseCorpus(JSON.stringify({ schema: "layout-corpus/1", corpus: "heap-v1", specs: [spec(10), spec(80)] }), "heap-v1");
  const run = (more: Partial<BenchOptions>) => runBench({ corpus: small, prediction: "p-test", strategies: ["rows"], repeats: 1, warmup: 0, env: ENV, ...more }).records.filter(isMeasured);

  it("gives no field without the option, and one field with it", () => {
    expect(run({}).some((r) => "allocBytes" in r)).toBe(false);
    let total = 0;
    const [first] = run({ heap: () => (total += 9 * MIB) });
    expect(first!.allocBytes).toBe(9 * MIB);
  });

  it("changes no other field of a record except the times", () => {
    const keep = ({ ms: _ms, msRuns: _runs, allocBytes: _bytes, measures, ...rest }: ReturnType<typeof run>[number]): object => ({ ...rest, measures: { ...measures, "pack.search.ms": 0 } });
    expect(run({ heap: true }).map(keep)).toEqual(run({}).map(keep));
  });

  it("gives more bytes for more items", () => {
    // The first packs compile the code, and the compiler allocates too
    for (let i = 0; i < 50; i++) packWith("rows", { items: [{ id: "a", w: 1, h: 1 }], container: { fixed: "none" } });
    const [few, many] = run({ heap: true });
    expect(many!.allocBytes!).toBeGreaterThan(few!.allocBytes!);
  });
});
