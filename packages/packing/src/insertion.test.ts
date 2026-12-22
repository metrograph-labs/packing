// The greedy insertion (roadmap item k30): the kept tree, the hard rules, and the movement against a fresh pack.

import { expect, test } from "vitest";
import { checkHard, insertionPack, insertionRefusal, measureChange, mulberry32, type Item, type LayoutTree, type PackInput } from "@mark1russell7/packing";

function drawn(seed: number, count: number, w = 150): PackInput {
  const random = mulberry32(seed);
  return { container: { fixed: "width", w }, items: Array.from({ length: count }, (_, i): Item => ({ id: `i${i}`, w: 5 + Math.floor(random() * 30), h: 5 + Math.floor(random() * 30) })) };
}
const right = (input: PackInput, output: Parameters<typeof checkHard>[1]): void => expect(Object.values(checkHard(input, output)).every((v) => v === 0)).toBe(true);

test("an input that does not change keeps its layout, also after a trip through JSON", () => {
  const input = drawn(1, 40);
  const first = insertionPack(input);
  right(input, first.output);
  const again = insertionPack(input, JSON.parse(JSON.stringify(first.tree)) as LayoutTree);
  expect(again.output.placements).toEqual(first.output.placements);
  expect(again.output.trace?.[0]?.measures).toEqual({ "pack.insertion.kept": 40, "pack.insertion.inserted": 0 });
});

test("a box takes the free cell next to a low box", () => {
  const items: Item[] = [{ id: "a", w: 6, h: 8 }, { id: "b", w: 4, h: 3 }, { id: "c", w: 4, h: 5 }];
  const { output, height } = insertionPack({ container: { fixed: "width", w: 10 }, items });
  expect(output.placements).toEqual([{ id: "a", x: 0, y: 0 }, { id: "b", x: 6, y: 0 }, { id: "c", x: 6, y: 3 }]);
  expect(height).toBe(8);
});

test("many changes in turn keep the hard rules, and the boxes move less than in a fresh pack", () => {
  let kept = 0;
  let fresh = 0;
  for (let seed = 1; seed <= 25; seed += 1) {
    const random = mulberry32(1000 + seed);
    let input = drawn(seed, 40);
    let last = insertionPack(input);
    for (let step = 0; step < 6; step += 1) {
      const at = Math.floor(random() * input.items.length);
      const kind = step % 3;
      const items = kind === 0 ? input.items.filter((_, i) => i !== at) : kind === 1 ? [...input.items, { id: `n${step}`, w: 20, h: 15 }] : input.items.map((item, i) => (i === at ? { ...item, w: 140 - item.w, h: item.h + 4 } : item));
      const next: PackInput = { ...input, items };
      const result = insertionPack(next, last.tree);
      right(next, result.output);
      kept += measureChange(input, last.output, next, result.output)["pack.stability.mean"];
      fresh += measureChange(input, last.output, next, insertionPack(next).output)["pack.stability.mean"];
      input = next;
      last = result;
    }
  }
  expect(kept).toBeLessThan(fresh / 2);
});

test("a narrower strip, an empty input and a refused input", () => {
  const input = drawn(4, 30);
  const { tree } = insertionPack(input);
  const narrow: PackInput = { ...input, container: { fixed: "width", w: 40 } };
  right(narrow, insertionPack(narrow, tree).output);
  expect(insertionPack({ ...input, items: [] }, tree)).toMatchObject({ height: 0, tree: undefined });
  expect(insertionRefusal(input)).toBeNull();
  expect(() => insertionPack({ ...input, gap: 1 })).toThrow(/^insertionPack: /);
});
