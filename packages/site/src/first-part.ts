// The place of the first part of `main` (the name, the lead and the links), as the render check reads it in a browser.

/** The edges of an element on the page, in CSS pixels */
export interface Edges {
  readonly left: number;
  readonly top: number;
  readonly bottom: number;
}

/**
 * This function gives the fault of the place of the first part, or undefined for a correct place. The part is above the
 * next part of `main`, and the two parts start at the same left edge. A difference of 1 pixel is a rounding. A page with no
 * first part, or with no part after it, is a fault too.
 */
export function firstPartFault(first: Edges | undefined, next: Edges | undefined): string | undefined {
  if (first === undefined) return "<main> has no first part: no child with the class top";
  if (next === undefined) return "<main> has no part after its first part";
  if (first.bottom > next.top + 1) return `the first part of <main> ends at ${first.bottom}, and the next part starts at ${next.top}`;
  if (Math.abs(first.left - next.left) > 1) return `the first part of <main> starts at the left edge ${first.left}, and the next part at ${next.left}`;
  return undefined;
}
