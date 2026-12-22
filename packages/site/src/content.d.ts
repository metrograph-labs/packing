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
