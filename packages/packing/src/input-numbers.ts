// The check of the numbers of an input. Each strategy and each entry point uses it before it packs. A NaN compares as false
// with each number, so without this check a packer gives an output with no error.

import type { LayoutContainer, Margin, PackInput, Region } from "./contract.ts";
import type { Rect } from "./rect.ts";

/** This function throws the error of one field. */
function refuse(field: string, value: unknown, rule: string): never {
  throw new RangeError(`The input has the value ${String(value)} in ${field}. The value must be ${rule}.`);
}

/** The rule of a size, in the text of an error. */
const SIZE_RULE = "a finite number of 0 or more";

/** The rule of a position, a margin or a gap, in the text of an error. */
const FINITE_RULE = "a finite number";

/** This function tells if a number is finite and 0 or more. */
const isSize = (n: number): boolean => n >= 0 && n < Infinity;

/** This function tells if a margin has a number that is not finite. */
function badMargin(margin: Margin): boolean {
  if (typeof margin === "number") return !Number.isFinite(margin);
  return !(Number.isFinite(margin.top) && Number.isFinite(margin.right) && Number.isFinite(margin.bottom) && Number.isFinite(margin.left));
}

/** This function tells if a region has a coordinate that is not finite, or a size or a radius that is not a size. */
function badRegion(region: Region): boolean {
  switch (region.kind) {
    case "rect":
      return !(Number.isFinite(region.x) && Number.isFinite(region.y) && isSize(region.w) && isSize(region.h));
    case "circle":
      return !(Number.isFinite(region.cx) && Number.isFinite(region.cy) && isSize(region.r));
    case "ellipse":
      return !(Number.isFinite(region.cx) && Number.isFinite(region.cy) && isSize(region.rx) && isSize(region.ry));
    case "polygon":
      return [region.points, ...(region.holes ?? [])].some((ring) => ring.some(([x, y]) => !(Number.isFinite(x) && Number.isFinite(y))));
  }
}

/** This function throws a `RangeError` for a bad number of a container. A free side has no size, so its number is not read. */
function assertContainer(container: LayoutContainer): void {
  const { fixed, w, h, inset, aspect, aspectWeight, shape } = container;
  if ((fixed === "size" || fixed === "width") && w !== undefined && !isSize(w)) refuse("container.w", w, SIZE_RULE);
  if ((fixed === "size" || fixed === "height") && h !== undefined && !isSize(h)) refuse("container.h", h, SIZE_RULE);
  if (inset !== undefined && !Number.isFinite(inset)) refuse("container.inset", inset, FINITE_RULE);
  if (aspect !== undefined && !(aspect > 0 && aspect < Infinity)) refuse("container.aspect", aspect, "a finite number above 0");
  if (aspectWeight !== undefined && !isSize(aspectWeight)) refuse("container.aspectWeight", aspectWeight, SIZE_RULE);
  if (shape !== undefined && badRegion(shape)) refuse("container.shape", JSON.stringify(shape), "a region with finite numbers");
}

/**
 * This function throws a `RangeError` for the first number of an input that a packer cannot use. The error names the field.
 *
 * - A size is finite and 0 or more. An item with a size of 0 is legal here, and `checkInput` of the contract reports it.
 * - A position, a margin, an orbit, a gap, an inset, a rank and a link weight are finite. The `aspect` is above 0.
 * - The function does not examine the ids and the references. `checkInput` examines them.
 */
export function assertInputNumbers(input: PackInput): void {
  assertContainer(input.container);
  if (input.gap !== undefined && !Number.isFinite(input.gap)) refuse("gap", input.gap, FINITE_RULE);
  for (const item of input.items) {
    // The path of a good item has no text and no new object
    if (!isSize(item.w)) refuse(`w of the item "${item.id}"`, item.w, SIZE_RULE);
    if (!isSize(item.h)) refuse(`h of the item "${item.id}"`, item.h, SIZE_RULE);
    if (item.x !== undefined && !Number.isFinite(item.x)) refuse(`x of the item "${item.id}"`, item.x, FINITE_RULE);
    if (item.y !== undefined && !Number.isFinite(item.y)) refuse(`y of the item "${item.id}"`, item.y, FINITE_RULE);
    if (item.rank !== undefined && !Number.isFinite(item.rank)) refuse(`rank of the item "${item.id}"`, item.rank, FINITE_RULE);
    if (item.margin !== undefined && badMargin(item.margin)) refuse(`margin of the item "${item.id}"`, JSON.stringify(item.margin), FINITE_RULE);
    if (item.orbit !== undefined && badMargin(item.orbit)) refuse(`orbit of the item "${item.id}"`, JSON.stringify(item.orbit), FINITE_RULE);
    if (item.shape !== undefined && badRegion(item.shape)) refuse(`shape of the item "${item.id}"`, JSON.stringify(item.shape), "a region with finite numbers");
  }
  for (const o of input.obstacles ?? []) {
    if (badRegion(o.region)) refuse(`region of the obstacle "${o.id}"`, JSON.stringify(o.region), "a region with finite numbers");
    if (o.move !== undefined && !Number.isFinite(o.move.cost)) refuse(`move.cost of the obstacle "${o.id}"`, o.move.cost, FINITE_RULE);
  }
  for (const p of input.pairGaps ?? []) if (!Number.isFinite(p.gap)) refuse(`gap of the pair "${p.a}", "${p.b}"`, p.gap, FINITE_RULE);
  for (const l of input.links ?? []) if (l.weight !== undefined && !Number.isFinite(l.weight)) refuse(`weight of the link ${l.a}, ${l.b}`, l.weight, FINITE_RULE);
}

/**
 * This function throws a `RangeError` for a rectangle of `pack` with a size that is not finite or is below 0.
 * It also throws for a locked rectangle with a position that is not finite. The outer rectangle can have a size of `Infinity`, but not NaN.
 */
export function assertRectNumbers(rects: readonly Rect<unknown>[], outer: Rect<unknown>): void {
  if (!(outer.size.x >= 0 && outer.size.y >= 0)) refuse("the size of the outer rectangle", `${outer.size.x} by ${outer.size.y}`, "2 numbers of 0 or more");
  for (let i = 0; i < rects.length; i++) {
    const r = rects[i]!;
    if (!(isSize(r.size.x) && isSize(r.size.y))) refuse(`the size of the rectangle ${i}`, `${r.size.x} by ${r.size.y}`, "2 finite numbers of 0 or more");
    if (r.locked && !(Number.isFinite(r.position.x) && Number.isFinite(r.position.y))) refuse(`the position of the locked rectangle ${i}`, `${r.position.x}, ${r.position.y}`, "2 finite numbers");
  }
}
