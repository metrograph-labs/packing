// The gate of the import graph: no module of `src` imports itself through other modules. A cycle through `registry.ts`
// ties the strategies together. Then the build cannot keep one file for each module, and a consumer gets each strategy.

import fs from "node:fs";
import path from "node:path";
import { stronglyConnectedComponents } from "@mark1russell7/collections/graph";
import { describe, expect, it } from "vitest";

const src = import.meta.dirname;

/** This function gives the relative imports and re-exports of a text, the type imports included. */
function importsOf(text: string): string[] {
  return [...text.matchAll(/(?:^|\n)\s*(?:import|export)\s[^;"]*?from\s+"(\.\.?\/[^"]+)"/g)].map((m) => m[1]!);
}

/** This function gives the import graph of the source: each file, and the files that it imports. The tests are not in it. */
function importGraph(): Map<string, string[]> {
  const files = fs.readdirSync(src, { recursive: true, encoding: "utf8" }).filter((f) => f.endsWith(".ts") && !f.endsWith(".test.ts"));
  return new Map(files.map((f) => [f.replaceAll("\\", "/"), importsOf(fs.readFileSync(path.join(src, f), "utf8")).map((to) => path.posix.join(path.posix.dirname(f.replaceAll("\\", "/")), to))]));
}

/** This function gives each group of modules that import each other. */
function cyclesOf(graph: ReadonlyMap<string, readonly string[]>): string[][] {
  return stronglyConnectedComponents(graph.keys(), (f) => graph.get(f) ?? []).filter((c) => c.length > 1 || graph.get(c[0]!)?.includes(c[0]!) === true);
}

describe("the import graph of the source", () => {
  it("has each module and its imports", () => {
    const graph = importGraph();
    expect(graph.size).toBeGreaterThan(80);
    expect(graph.get("registry.ts")).toContain("relax.ts");
    for (const [file, list] of graph) for (const to of list) expect(graph.has(to), `${file} imports ${to}`).toBe(true);
  });

  it("finds a cycle", () => {
    expect(cyclesOf(new Map([["a.ts", ["b.ts"]], ["b.ts", ["a.ts"]], ["c.ts", ["a.ts"]]])).map((c) => c.toSorted())).toEqual([["a.ts", "b.ts"]]);
  });

  it("has no cycle, also with the type imports", () => {
    expect(cyclesOf(importGraph())).toEqual([]);
  });
});
