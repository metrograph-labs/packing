/** The HTML of a Markdown file. `scripts/markdown-html.ts` makes it at the build, so no page loads a Markdown parser. */
declare module "*.md?html" {
  const html: string;
  export default html;
}

/** The measured response of each entry of the record. `scripts/entry-responses.ts` makes it at the build. */
declare module "virtual:entry-responses" {
  const responses: readonly import("./card-response.ts").EntryResponse[];
  export default responses;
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
