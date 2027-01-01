// The picture check: a page starts with a saved picture, and the live run replaces it at a later time. The two pictures must be the same.
// The render check (`render-check.ts`) reads the two pictures of each page of `SAVED_PICTURES` in a browser, and it fails when they are different.
import type { Page as PlaywrightPage } from "playwright";

/** The element that holds the pictures of a page, and the attribute with the state of its pictures. */
export interface SavedPicture {
  readonly host: string;
  readonly attribute: string;
  /** The value of the attribute while the page shows its saved picture */
  readonly saved: string;
  /** The value of the attribute after the live run */
  readonly live: string;
}

/** The pages that start with a saved picture. */
export const SAVED_PICTURES: Readonly<Record<string, SavedPicture>> = {
  "index.html": { host: "#stages", attribute: "data-packers", saved: "loading", live: "ready" },
  "compare/index.html": { host: "#cards", attribute: "data-runs", saved: "saved", live: "live" },
  "explorer/index.html": { host: "#explorer", attribute: "data-explorer", saved: "first", live: "live" },
};

/** The longest time for the live runs of a page. */
const LIVE_LIMIT_MS = 60_000;

/** The parts of the window that the script of the tab fills. */
interface PictureWindow {
  /** The pictures that a person sees in the element now: the markup of each visible `svg` */
  picturesNow?: () => string[];
  savedPictures?: string[];
}

/**
 * This function makes a tab keep the saved picture of a page. Call it before the tab opens the page. On the home page the live run comes
 * a short time after the start, so an observer reads each change of the page while the saved picture is there.
 */
export async function watchSavedPicture(tab: PlaywrightPage, picture: SavedPicture): Promise<void> {
  await tab.addInitScript(({ host, attribute, saved }) => {
    const target = window as unknown as PictureWindow;
    target.picturesNow = () => [...document.querySelectorAll(`${host} svg`)].filter((svg) => svg.getClientRects().length > 0).map((svg) => svg.outerHTML);
    const observer = new MutationObserver(() => {
      if (document.querySelector(host)?.getAttribute(attribute) === saved) target.savedPictures = target.picturesNow!();
    });
    observer.observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: [attribute] });
  }, picture);
}

/** This function gives the saved pictures of a tab. Call it before the first action. */
export async function readSavedPicture(tab: PlaywrightPage, picture: SavedPicture): Promise<string[]> {
  return tab.evaluate(({ host, attribute, saved }) => {
    const target = window as unknown as PictureWindow;
    // A style that loads late changes which picture is visible, and the observer does not see it. So a page that still has its saved picture gives it now.
    const now = document.querySelector(host)?.getAttribute(attribute) === saved;
    return now ? target.picturesNow!() : (target.savedPictures ?? []);
  }, picture);
}

/** This function waits for the live run of a page and gives its pictures. It throws when the live run does not come. */
export async function readLivePicture(tab: PlaywrightPage, picture: SavedPicture): Promise<string[]> {
  await tab.waitForSelector(`${picture.host}[${picture.attribute}="${picture.live}"]`, { timeout: LIVE_LIMIT_MS });
  return tab.evaluate(() => (window as unknown as PictureWindow).picturesNow!());
}

/** The explorer gives each chart new ids for its clip and its gradient. The number is not a part of the picture. */
const plain = (svg: string): string => svg.replaceAll(/\b(rx-[a-z]+)-\d+/g, "$1");

/**
 * This function compares the saved pictures of a page with the pictures of the live run. It gives the text of the first difference, or
 * `undefined` when they are the same. A page with no saved picture is a difference, so the check fails closed.
 */
export function pictureDifference(saved: readonly string[], live: readonly string[]): string | undefined {
  if (saved.length === 0) return "the page has no saved picture at its start";
  if (saved.length !== live.length) return `the page starts with ${saved.length} pictures, and the live run gives ${live.length}`;
  for (const [i, svg] of saved.entries()) {
    const a = plain(svg);
    const b = plain(live[i]!);
    if (a === b) continue;
    let at = 0;
    while (a[at] === b[at]) at += 1;
    const near = (text: string): string => text.slice(Math.max(0, at - 40), at + 40);
    return `picture ${i + 1} of ${saved.length} is different from the live run: "${near(a)}" at the start, "${near(b)}" after the run`;
  }
  return undefined;
}
