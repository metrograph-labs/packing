// The first picture of the explorer page. The build mounts the explorer of `@mark1russell7/site-pages` on the committed record with a small document,
// and it writes the HTML into the page. So the page shows its first picture with no script and no record. The live explorer draws with the same code.

import { mountExplorer } from "@mark1russell7/site-pages/explorer";
import type { ResponseRecord } from "@mark1russell7/rigor-statistics";
import { EXPLORER_START } from "../src/explorer-start.ts";
import { esc } from "../src/format.ts";

/**
 * The widths of the chart in pixels: at the phone window and at the desktop window of the render check. A container query of `src/explorer.css` shows one of them.
 * The live explorer draws at the width of its box, so the picture stays the same at these two windows.
 */
export const PICTURE_WIDTHS = { narrow: 324, wide: 678 } as const;

/** The elements of HTML with no end tag that the explorer uses. */
const VOID_TAGS = new Set(["input", "br"]);

/** An element that knows only its tag, its attributes and its children. It has the parts of the DOM that `mountExplorer` uses before the first event. */
class TextElement {
  readonly tag: string;
  readonly #attributes = new Map<string, string>();
  #children: (TextElement | string)[] = [];
  readonly dataset: Record<string, string> = {};
  /** The width of the box. Only the box of the charts reads it. */
  readonly clientWidth: number;

  constructor(tag: string, width: number) {
    this.tag = tag;
    this.clientWidth = width;
  }

  set className(value: string) {
    this.setAttribute("class", value);
  }
  setAttribute(name: string, value: string): void {
    this.#attributes.set(name, value);
  }
  append(...children: readonly (TextElement | string)[]): void {
    this.#children.push(...children);
  }
  replaceChildren(...children: readonly (TextElement | string)[]): void {
    this.#children = [...children];
  }
  set textContent(value: string) {
    this.replaceChildren(value);
  }
  querySelectorAll(): never[] {
    return [];
  }
  /** The live explorer has the events. An element of the build has none. */
  addEventListener(): void {}

  /** This function gives the HTML of the children. */
  get innerHTML(): string {
    return this.#children.map((child) => (typeof child === "string" ? esc(child) : child.outerHTML)).join("");
  }
  /** This function gives the HTML of the element. */
  get outerHTML(): string {
    const attributes = [...this.#attributes].map(([name, value]) => (value === "" ? ` ${name}` : ` ${name}="${esc(value)}"`)).join("");
    return VOID_TAGS.has(this.tag) ? `<${this.tag}${attributes}>` : `<${this.tag}${attributes}>${this.innerHTML}</${this.tag}>`;
  }
}

/** This function gives the HTML of the explorer at its start, with its chart at one width. The globals of the document exist only during the call. */
export function explorerHtml(record: ResponseRecord, width: number): string {
  const globals = globalThis as Record<string, unknown>;
  const before = { document: globals["document"], HTMLElement: globals["HTMLElement"] };
  const make = (tag: string): TextElement => new TextElement(tag, width);
  globals["document"] = { createElement: make, createElementNS: (_space: string, tag: string) => make(tag), activeElement: null };
  globals["HTMLElement"] = TextElement;
  try {
    const host = make("div");
    mountExplorer(host as unknown as HTMLElement, record, { initial: EXPLORER_START, now: () => 0 });
    return host.innerHTML;
  } finally {
    for (const [name, value] of Object.entries(before)) {
      if (value === undefined) delete globals[name];
      else globals[name] = value;
    }
  }
}

/** The start of the figure of the one chart that the explorer shows at its start. */
const FIGURE = '<figure class="rx-panel">';

/** This function gives the figure of the chart in the HTML of an explorer. It throws when the HTML does not have one figure. */
function figureOf(html: string): string {
  const [, figure, ...more] = html.split(FIGURE);
  if (figure === undefined || more.length > 0) throw new Error("The start of the explorer needs one chart.");
  return `${FIGURE}${figure.slice(0, figure.indexOf("</figure>"))}</figure>`;
}

/** This function gives the HTML of the first picture: the explorer at its start, with the same chart at each width of `PICTURE_WIDTHS`. */
export function explorerPicture(record: ResponseRecord): string {
  const narrow = figureOf(explorerHtml(record, PICTURE_WIDTHS.narrow));
  const html = explorerHtml(record, PICTURE_WIDTHS.wide);
  const wide = figureOf(html);
  const named = (figure: string, name: string): string => figure.replace('class="rx-panel"', `class="rx-panel first-${name}"`);
  return html.replace(wide, () => `${named(narrow, "narrow")}${named(wide, "wide")}`);
}
