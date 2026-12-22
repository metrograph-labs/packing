// The map of the cells of `docs/research/CATALOG.md` (roadmap item k36) against the `supports` of each strategy.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { allStrategies, standaloneStrategies, type Supports } from "./index.ts";

const text = readFileSync(new URL("../../../docs/research/CATALOG.md", import.meta.url), "utf8");
const section = (title: string): string => text.split(`\n## ${title}\n`)[1]!.split("\n## ")[0]!;
const rows = (part: string): string[][] =>
  part
    .split("\n")
    .filter((line) => line.startsWith("| `") && !line.startsWith("| `id`"))
    .map((line) => line.split("|").slice(1, -1).map((cell) => cell.trim()));
const codes = (cell: string): string[] => [...cell.matchAll(/`([^`]+)`/g)].map((m) => m[1]!);

const strategies = new Map<string, Supports>([...allStrategies, ...standaloneStrategies].map(({ id, supports }) => [id, supports]));
const map = rows(section("The map of the cells").split("\n|---")[1]!);

describe("the map of the cells", () => {
  it("has 16 cells, and no cell two times", () => {
    expect(map).toHaveLength(16);
    expect(new Set(map.map((row) => row.slice(0, 4).join())).size).toBe(16);
  });

  it.each(map.map((row) => [codes(row.slice(0, 4).join()).join(" "), row] as const))("names each strategy of the cell %s", (_, row) => {
    const [items, container, size, obstacles] = row.slice(0, 4).map((cell) => codes(cell)[0]!);
    const has = (list: readonly string[], value: string): boolean => list.includes(value);
    const expected = [...strategies].filter(
      ([, s]) => has(s.itemShape, items!) && has(s.containerShape, container!) && has(s.containerSize, size!) && (obstacles === "none" || has(s.obstacleMove, obstacles!)),
    );
    expect(codes(row[4]!).sort()).toEqual(expected.map(([id]) => id).sort());
    expect(expected.length).toBeGreaterThan(0);
  });

  it("names only methods that a table of the catalog has", () => {
    const ids = new Set(rows(text).map((row) => codes(row[0]!)[0]!));
    for (const row of map) for (const id of codes(row[5]!)) expect(ids.has(id), id).toBe(true);
  });

  it("counts the rows of its three families", () => {
    for (const title of ["Containers of other shapes", "Obstacles, holes and defects", "Enclosing rectangles for shapes"]) {
      const line = text.split("\n").find((l) => l.startsWith(`| [${title}]`))!;
      expect(Number(line.split("|")[3])).toBe(rows(section(title)).length);
    }
  });

  it("has a source in the bibliography for each method of its three families", () => {
    const keys = new Set([...text.matchAll(/^- \*\*(.+?)\.\*\* /gm)].map((m) => m[1]!));
    for (const title of ["Containers of other shapes", "Obstacles, holes and defects", "Enclosing rectangles for shapes"]) {
      for (const row of rows(section(title))) for (const key of row[3]!.match(/\p{Lu}\p{L}+(?:-\p{L}+)? \d{4}[a-z]?/gu) ?? []) expect(keys.has(key), key).toBe(true);
    }
  });
});
