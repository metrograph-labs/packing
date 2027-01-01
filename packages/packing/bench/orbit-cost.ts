// The table of "The orbit of a box" in docs/PACKER.md: what the soft cost of the orbits gives and what it takes, for each rule of `maxrects`.
// Start it with `node bench/orbit-cost.ts`. It has no clock, so each run prints the same table.

import { structureMeasures, withOrbits } from "@mark1russell7/layout-contract";
import { MAXRECTS_RULES, packWith, rectGrid, toPackInput, type MaxRectsRule, type PackInput, type PackLayoutOptions } from "../src/index.ts";

/** The gap of an input, as a share of the mean short side of its boxes, and the orbit as a multiple of the gap. */
const GAP = 0.15;
const ORBIT = 2;

const mean = (values: readonly number[]): number => values.reduce((a, b) => a + b, 0) / values.length;

/** This function packs an input and gives the share of the rings that other boxes cover, and the area of the hull of the boxes. */
function read(input: PackInput, options: Pick<PackLayoutOptions, "orbitCost"> & { rule: MaxRectsRule }, seed: number): { cover: number; area: number } {
  const at = new Map(packWith("maxrects", input, options, seed).placements.map((p) => [p.id, p]));
  const boxes = input.items.map(({ id, w, h, orbit }) => ({ id, w, h, x: at.get(id)!.x, y: at.get(id)!.y, ...(orbit === undefined ? {} : { orbit }) }));
  const width = Math.max(...boxes.map((b) => b.x + b.w)) - Math.min(...boxes.map((b) => b.x));
  const height = Math.max(...boxes.map((b) => b.y + b.h)) - Math.min(...boxes.map((b) => b.y));
  return { cover: structureMeasures({ boxes, edges: [] })["structure.orbit.boxes"]!, area: width * height };
}

const percent = (share: number): string => `${(100 * share).toFixed(1)}%`;
const lines = ["| Rule | Cover, no cost | Cover, cost 2 | Area, cost 2 | Area, wide gap |", "|---|---:|---:|---:|---:|"];
for (const rule of MAXRECTS_RULES) {
  const rows = (["freeHeight", "freeWidth", "freeAspect", "freeArea"] as const).flatMap((containerSize) =>
    [1, 2, 3, 4, 5].map((seed) => {
      const file = rectGrid.generate(seed, { containerShape: "rect", containerSize, obstacles: "none", sizes: "uniform", count: 24 });
      const gap = GAP * mean(file.boxes.map((b) => Math.min(b.w, b.h)));
      const input = toPackInput({ ...withOrbits(file, ORBIT * gap), gap });
      const plain = read(input, { rule, orbitCost: 0 }, seed);
      const soft = read(input, { rule }, seed);
      const wide = read({ ...input, gap: ORBIT * gap }, { rule, orbitCost: 0 }, seed);
      return { plain: plain.cover, soft: soft.cover, area: soft.area / plain.area - 1, wide: wide.area / plain.area - 1 };
    }),
  );
  lines.push(`| \`${rule}\` | ${percent(mean(rows.map((r) => r.plain)))} | ${percent(mean(rows.map((r) => r.soft)))} | +${percent(mean(rows.map((r) => r.area)))} | +${percent(mean(rows.map((r) => r.wide)))} |`);
}
process.stdout.write(`${lines.join("\n")}\n`);
