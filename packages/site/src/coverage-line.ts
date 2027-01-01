// The line of the explorer page about the coverage number of `kpi.json`. The page loads this file with no fact of the record.

/** The words of the page when the site has no coverage number with a weekly trend. The measure is in `kpi.json`. */
export const NO_COVERAGE_LINE = "The site shows no coverage number with a weekly trend yet: the measure coverage-shown of kpi.json reads 0.";

/** This function gives the line about the coverage number from the bytes of `kpi.json`. It gives an empty line when the measure is not 0. */
export function coverageLine(kpiText: string): string {
  const file = JSON.parse(kpiText) as { measures?: readonly { id: string; value: number }[] };
  return file.measures?.find((m) => m.id === "coverage-shown")?.value === 0 ? NO_COVERAGE_LINE : "";
}
