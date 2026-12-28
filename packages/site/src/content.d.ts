/** The HTML of a Markdown file. `scripts/markdown-html.ts` makes it at the build, so no page loads a Markdown parser. */
declare module "*.md?html" {
  const html: string;
  export default html;
}

/** The address of the record of the strategy cards: a `CardRecord` as JSON. `scripts/card-record.ts` makes it at the build. */
declare module "virtual:card-record" {
  const url: string;
  export default url;
}

/** The HTML of the solved regions. `scripts/solved-regions.ts` makes it at the build, so the page loads no snapshot and no parser. */
declare module "virtual:solved-regions" {
  const html: string;
  export default html;
}

/** The baseline and the entries of each strategy snapshot. `scripts/strategy-cards.ts` reads them at the build, so the page loads no snapshot. */
declare module "virtual:verdict-corpora" {
  const corpora: readonly import("./verdicts.ts").VerdictCorpus[];
  export default corpora;
}

/** The ids of the strategies of the response record, the best first, and the text of the rule. `scripts/explorer-record.ts` ranks them at the build, so the page loads no objective code. */
declare module "virtual:record-rank" {
  const ids: readonly string[];
  export default ids;
  export const rule: string;
}
