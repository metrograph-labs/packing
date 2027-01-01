// The filter of the solved regions by their state. The rows are in the HTML of the build, so a filter only hides rows.

/** The parts of an element that the filter uses: a button or a row with a state, or the row of an empty state. */
export interface AtlasPart {
  readonly tagName: string;
  readonly dataset: { readonly [name: string]: string | undefined };
  hidden: boolean;
  setAttribute(name: string, value: string): void;
}

/** This function shows the rows of one state, or each row for `all`. It marks the button of the state. The row with no state shows only when no other row does. */
export function showState(parts: readonly AtlasPart[], state: string): void {
  let shown = 0;
  for (const part of parts) {
    const own = part.dataset["state"];
    if (own === undefined) continue;
    if (part.tagName === "BUTTON") part.setAttribute("aria-checked", String(own === state));
    else {
      part.hidden = state !== "all" && own !== state;
      if (!part.hidden) shown += 1;
    }
  }
  for (const part of parts) if (part.dataset["state"] === undefined) part.hidden = shown > 0;
}
