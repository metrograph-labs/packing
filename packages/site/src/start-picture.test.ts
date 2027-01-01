import { expect, it } from "vitest";
import { pictureDifference } from "../scripts/start-picture.ts";

const svg = (x: number, id = 1): string => `<svg><clipPath id="rx-band-${id}"></clipPath><rect x="${x}" width="8"></rect></svg>`;

it("accepts a live run with the same pictures, also with new ids", () => {
  expect(pictureDifference([svg(1, 1), svg(2, 2)], [svg(1, 7), svg(2, 8)])).toBeUndefined();
});

it("gives the place of the first difference", () => {
  expect(pictureDifference([svg(1), svg(2)], [svg(1), svg(3)])).toMatch(/^picture 2 of 2 is different from the live run: .*x="2".* at the start, .*x="3".* after the run$/);
  expect(pictureDifference(["<svg></svg>"], ["<svg></svg><!-- more -->"])).toMatch(/^picture 1 of 1/);
});

it("fails closed when a picture is not there", () => {
  expect(pictureDifference([], [svg(1)])).toBe("the page has no saved picture at its start");
  expect(pictureDifference([svg(1)], [])).toBe("the page starts with 1 pictures, and the live run gives 0");
});
