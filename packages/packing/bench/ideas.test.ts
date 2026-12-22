// The read of the new ideas of roadmap item k31. Each test uses made-up inputs.

import { expect, test } from "vitest";
import { IDEA_FAMILIES, ideaItems, ideasRead, linkLength } from "./ideas.ts";

test("the read has each idea on each family, and it gives the same values again", () => {
  const read = ideasRead(3, 24);
  expect(read.length).toBe(7 * IDEA_FAMILIES.length);
  expect(ideasRead(3, 24)).toEqual(read);
  const row = read.find((r) => r.idea === "new-port-aware" && r.family === "mixed")!;
  expect(Object.keys(row.mean)).toEqual(["pack.whitespace", "pack.links.length"]);
  expect(row.mean["pack.links.length"]!.idea).toBeLessThan(row.mean["pack.links.length"]!.against);
});

test("the length of a link is the distance of the two centers on the two axes", () => {
  const items = [{ id: "a", w: 2, h: 2 }, { id: "b", w: 4, h: 4 }];
  const output = { placements: [{ id: "a", x: 0, y: 0 }, { id: "b", x: 5, y: 5 }], overflow: [], size: { w: 9, h: 9 }, moved: [] };
  expect(linkLength({ container: { fixed: "none" }, items, links: [{ a: 0, b: 1 }] }, output)).toBe(12);
  expect(ideaItems("cards", 1, 9).map((i) => i.group).at(-1)).toBe("g1");
});
