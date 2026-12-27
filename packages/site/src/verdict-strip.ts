// The verdict strip of an entry on the strategy page: one row for each corpus, one cell for each measure. The page draws the strips
// from the record of the cards (`scripts/card-record.ts`), so this file imports no packer and no reader of a data file.

import type { Label } from "./data.ts";
import { esc, LABEL_LOOK } from "./format.ts";
import { CORPUS_LABELS, MEASURE_LABELS } from "./labels.ts";

/** The state of one verdict of a strip: a label of the snapshot, or `baseline` for the baseline of the corpus */
export type StripLabel = Label | "baseline";

/** One verdict of a strip. A cell of the baseline or with no verdict has no summary, because its text comes from its label. */
export interface StripCell {
  readonly label: StripLabel;
  readonly summary: string | null;
}

/** The verdicts of one entry on one corpus, with a cell for each measure of `STRIP_MEASURES` */
export interface CorpusStrip {
  readonly corpus: string;
  readonly cells: readonly StripCell[];
}

/** The measures of a verdict strip, in order: fill, order, aspect, overflow */
export const STRIP_MEASURES: readonly string[] = Object.keys(MEASURE_LABELS);

/** The look of each state of a verdict strip */
export const STRIP_LOOK: Readonly<Record<StripLabel, { mark: string; word: string; cls: string }>> = {
  ...LABEL_LOOK,
  baseline: { mark: "◎", word: "Baseline", cls: "base" },
};

/** This function gives the summary of a cell. */
export function summaryOf(cell: StripCell, corpus: string): string {
  if (cell.summary !== null) return cell.summary;
  return cell.label === "baseline" ? `The baseline of the verdicts of ${corpus}.` : `The snapshot of ${corpus} has no verdict of this entry.`;
}

/** This function gives the HTML of the verdict strip of an entry: one row for each corpus, one cell for each measure. An entry with no corpus gets a sentence. */
export function stripHtml(entry: string, strip: readonly CorpusStrip[]): string {
  if (strip.length === 0) return `<p class="hint">The record has no verdict of ${esc(entry)}.</p>`;
  const names = STRIP_MEASURES.map((m) => MEASURE_LABELS[m]?.label ?? m);
  const head = names.map((name) => `<th scope="col">${esc(name)}</th>`).join("");
  const rows = strip
    .map((r) => {
      const corpus = CORPUS_LABELS[r.corpus]?.label ?? r.corpus;
      const cells = r.cells
        .map((x, i) => {
          const look = STRIP_LOOK[x.label];
          const name = names[i]!;
          return `<td class="sc-v ${look.cls}" title="${esc(`${name}: ${look.word}. ${summaryOf(x, corpus)}`)}"><span aria-hidden="true">${look.mark}</span><span class="sr">${esc(name)}: ${esc(look.word)}</span></td>`;
        })
        .join("");
      return `<tr><th scope="row" title="${esc(CORPUS_LABELS[r.corpus]?.note ?? r.corpus)}">${esc(corpus)}</th>${cells}</tr>`;
    })
    .join("");
  return `<table class="sc-strip"><caption class="sr">The verdicts of ${esc(entry)} against rows on each corpus</caption><thead><tr><th scope="col"><span class="sr">Corpus</span></th>${head}</tr></thead><tbody>${rows}</tbody></table>`;
}
