// The start of the explorer page: its first view, and the choices that a person makes before the record is on the page.

import type { ResponseRecord } from "@mark1russell7/rigor-statistics";

/** The first view of the explorer: each measure over the count of the boxes. The build paints it, and the live explorer starts with it. */
export const EXPLORER_START = { x: "count" } as const;

/** The state that a person wants, in the form of the option `initial` of the explorer. */
export interface WantedState {
  readonly measure?: string;
  readonly x?: string;
  readonly y?: string | null;
  readonly facet?: string | null;
  readonly series?: string | null;
  readonly hold?: Readonly<Record<string, string | number>>;
}

/**
 * This function gives the first state of the live explorer from the choices on the painted controls. A choice has the key of its control and its value.
 * A group of buttons has the place of the button in its key (`measure:2`). A list of levels has the place as its value.
 * A choice that the record does not have changes nothing.
 */
export function wantedState(record: Pick<ResponseRecord, "measures" | "dimensions">, choices: ReadonlyMap<string, string>): WantedState {
  const wanted: { -readonly [K in keyof WantedState]: WantedState[K] } = { ...EXPLORER_START };
  const hold: Record<string, string | number> = {};
  for (const [key, value] of choices) {
    const [name, ...rest] = key.split(":");
    if (name === "measure") {
      const id = record.measures[Number(rest[0])]?.id;
      if (id !== undefined) wanted.measure = id;
    } else if (name === "x") wanted.x = value;
    else if (name === "y" || name === "facet" || name === "series") wanted[name] = value === "" ? null : value;
    else if (name === "hold") {
      const dimension = record.dimensions.find((d) => d.id === rest[0]);
      const level = dimension !== undefined && "levels" in dimension ? dimension.levels[Number(rest[1] ?? value)] : undefined;
      if (level !== undefined) hold[rest[0]!] = level;
    }
  }
  return Object.keys(hold).length === 0 ? wanted : { ...wanted, hold };
}
