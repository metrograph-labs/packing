import { describe, expect, it } from "vitest";
import { packWith } from "@mark1russell7/packing";
import { largeStrip } from "./global-place.ts";
import { BASE_ORDERS, ORDER_FAMILIES, ORDER_PACKERS, orderLines, orderTable } from "./graph-order.ts";

describe("the bench of the graph order", () => {
  it("gives a tree with one link for each item but the first", () => {
    const { links } = largeStrip("tree", 2, 40);
    expect(links).toHaveLength(39);
    // Each item is in one component: the walk from the first link reaches the 40 items.
    const seen = new Set([links![0]!.a]);
    for (let k = 0; k < 40; k++) for (const { a, b } of links!) if (seen.has(a) || seen.has(b)) seen.add(a).add(b);
    expect(seen.size).toBe(40);
  });

  // The gate of the gain: a change that loses the effect of the graph order on the wires fails here.
  it("makes the wires shorter than each order without links, for each packer and each family", () => {
    for (const family of ORDER_FAMILIES) {
      const lines = orderLines(family, 100, 20);
      expect(lines).toHaveLength(ORDER_PACKERS.length * BASE_ORDERS.length);
      for (const l of lines) {
        const at = `${family} ${l.packer} ${l.base}`;
        expect(l.breaks, at).toBe(0);
        expect(l.wire.high, at).toBeLessThan(0.9);
        expect(l.wire.low, at).toBeLessThanOrEqual(l.wire.ratio);
      }
      // The price of the shorter wires: at most 15 % more height than the sort by area.
      for (const l of lines) expect(l.height.high, `${family} ${l.packer} ${l.base}`).toBeLessThan(1.15);
    }
  });

  it("gives the same lines for the same seeds, and one row for each line", () => {
    const lines = orderLines("clusters", 30, 5);
    expect(orderLines("clusters", 30, 5)).toEqual(lines);
    expect(orderTable(lines).split("\n")).toHaveLength(lines.length + 2);
  });

  it("gives the layout of area-desc without links, so an entry of the corpora would tell nothing", () => {
    const input = largeStrip("none", 1, 40);
    for (const p of ORDER_PACKERS) {
      const pack = (sortOrder: string): unknown => packWith(p.strategy, input, { ...p.options, sortOrder }).placements;
      expect(pack("graph-bfs"), p.id).toEqual(pack("area-desc"));
    }
  });
});
