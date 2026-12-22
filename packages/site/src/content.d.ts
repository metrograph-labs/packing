/** The HTML of a Markdown file. `scripts/markdown-html.ts` makes it at the build, so no page loads a Markdown parser. */
declare module "*.md?html" {
  const html: string;
  export default html;
}
