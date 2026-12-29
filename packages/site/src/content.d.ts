/** The HTML of a Markdown file. `scripts/markdown-html.ts` makes it at the build, so no page loads a Markdown parser. */
declare module "*.md?html" {
  const html: string;
  export default html;
}

/** The addresses of the records of the strategy cards, one for each group: a `CardRecord` as JSON. `scripts/card-record.ts` makes it at the build. */
declare module "virtual:card-record" {
  const addresses: Readonly<Record<import("./card-places.ts").CardGroup, string>>;
  export default addresses;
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
