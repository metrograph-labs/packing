/** The HTML of a Markdown file. `scripts/markdown-html.ts` makes it at the build, so no page loads a Markdown parser. */
declare module "*.md?html" {
  const html: string;
  export default html;
}

/** The baseline and the entries of each strategy snapshot. `scripts/strategy-cards.ts` reads them at the build, so the page loads no snapshot. */
declare module "virtual:verdict-corpora" {
  const corpora: readonly import("./verdicts.ts").VerdictCorpus[];
  export default corpora;
}
